import { asset } from './paths.js';
// The school rebuilt from School.unity: every wall, floor, ceiling, door and poster quad at its
// original transform (school.json, Unity units / 10). Game logic uses Unity's (x, z);
// Three.js gets z negated.
import * as THREE from 'three';

export const key = (c, r) => c + ',' + r;
export const T = z => -z;

function segHit(ax, az, bx, bz, cx, cz, dx, dz) { // proper segment intersection
  const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx);
  if (Math.abs(d) < 1e-9) return false;
  const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d;
  const u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d;
  return t > 1e-4 && t < 1 - 1e-4 && u > -1e-4 && u < 1 + 1e-4;
}

export class Level {
  constructor(data, school, props) {
    this.data = data; this.school = school; this.props = props;
    // Floor cells: horizontal quads at ground level.
    this.floor = new Map();
    for (const q of school.quads) {
      const M = q.slice(1);
      if (Math.abs(M[7]) < 0.05 && Math.abs(M[5]) < 0.01) {
        const name = school.mats[q[0]].t || '';
        this.floor.set(key(Math.floor(M[3]), Math.floor(M[11])), /grass/i.test(name) ? 'grass' : 'tile');
      }
    }
    this.walls = school.walls.map(w => ({ a: [w[0], w[1]], b: [w[2], w[3]] }));
    // Door panels come in In/Out pairs at the same spot.
    this.doorObjs = [];
    this.exits = [];
    for (const d of school.doors) {
      const list = d.kind === 'exit' ? this.exits : this.doorObjs;
      let g = list.find(o => Math.hypot(o.x - d.x, o.z - d.z) < 0.3);
      if (!g) {
        g = { x: d.x, z: d.z, kind: d.kind, quads: [], isOpen: false, open: 0, closed: false, walls: [],
          seg: { a: [d.x - d.ax[0] / 2, d.z - d.ax[1] / 2], b: [d.x + d.ax[0] / 2, d.z + d.ax[1] / 2] } };
        list.push(g);
      }
      g.quads.push(d.q);
    }
    for (const e of school.entrances) {
      const ex = this.exits.reduce((a, b) => Math.hypot(a.x - e.x, a.z - e.z) < Math.hypot(b.x - e.x, b.z - e.z) ? a : b);
      ex.walls.push(e.q);
    }
    this.exitsOpen = false;
    this.lockRoom = null;
    // Static passability between neighbouring cells.
    this.blocked = new Set(); this.doorEdge = new Map(); this.exitEdge = new Map();
    for (const k of this.floor.keys()) {
      const [c, r] = k.split(',').map(Number);
      for (const [dx, dz] of [[1, 0], [0, 1]]) {
        if (!this.floor.has(key(c + dx, r + dz))) continue;
        const e = this.edgeKey(c, r, dx, dz), A = [c + 0.5, r + 0.5], B = [c + dx + 0.5, r + dz + 0.5];
        const hit = s => segHit(A[0], A[1], B[0], B[1], s.a[0], s.a[1], s.b[0], s.b[1]);
        if (this.walls.some(hit)) this.blocked.add(e);
        const door = this.doorObjs.find(d => hit(d.seg)); if (door) this.doorEdge.set(e, door);
        const ex = this.exits.find(d => hit(d.seg)); if (ex) this.exitEdge.set(e, ex);
      }
    }
    // Spatial hash of wall segments for player collision.
    this.hash = new Map();
    const addSeg = s => {
      const x0 = Math.floor(Math.min(s.a[0], s.b[0]) - 0.5), x1 = Math.floor(Math.max(s.a[0], s.b[0]) + 0.5);
      const z0 = Math.floor(Math.min(s.a[1], s.b[1]) - 0.5), z1 = Math.floor(Math.max(s.a[1], s.b[1]) + 0.5);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const k = key(x, z); if (!this.hash.has(k)) this.hash.set(k, []); this.hash.get(k).push(s);
      }
    };
    this.walls.forEach(addSeg);
    this.exits.forEach(ex => { ex.seg.exit = ex; addSeg(ex.seg); });
  }
  edgeKey(c, r, dx, dz) { return dx < 0 || dz < 0 ? key(c + dx, r + dz) + (dx ? 'x' : 'z') : key(c, r) + (dx ? 'x' : 'z'); }
  isFloor(c, r) { return this.floor.has(key(c, r)); }
  allowed(c, r, who) { return this.isFloor(c, r) && !(who === 'player' && this.lockRoom && !this.lockRoom.has(key(c, r))); }
  canPass(c, r, dx, dz, who = 'npc') {
    const nc = c + dx, nr = r + dz;
    if (!this.isFloor(c, r) || !this.allowed(nc, nr, who)) return false;
    const e = this.edgeKey(c, r, dx, dz);
    const ex = this.exitEdge.get(e);
    if (ex) return who === 'player' && this.exitsOpen && !ex.closed;
    if (who === 'sight') { const d = this.doorEdge.get(e); if (d && !d.isOpen) return false; }
    return !this.blocked.has(e);
  }
  // Move a circle of radius rad in small steps, sliding along walls.
  move(x, z, mx, mz, rad, who = 'npc') {
    const steps = Math.max(1, Math.ceil(Math.hypot(mx, mz) / 0.08));
    for (let i = 0; i < steps; i++) {
      let nx = x + mx / steps, nz = z + mz / steps;
      [nx, nz] = this.pushOut(nx, nz, rad, who);
      const oc = Math.floor(x), or = Math.floor(z), cc = Math.floor(nx), cr = Math.floor(nz);
      if ((cc !== oc || cr !== or) && !this.allowed(cc, cr, who)) {
        if (this.allowed(cc, or, who)) nz = z;
        else if (this.allowed(oc, cr, who)) nx = x;
        else { nx = x; nz = z; }
      }
      x = nx; z = nz;
    }
    return [x, z];
  }
  pushOut(x, z, rad, who) {
    const list = this.hash.get(key(Math.floor(x), Math.floor(z))) || [];
    for (const s of list) {
      if (s.exit && who === 'player' && this.exitsOpen && !s.exit.closed) continue;
      const [ax, az] = s.a, [bx, bz] = s.b;
      const vx = bx - ax, vz = bz - az, l2 = vx * vx + vz * vz;
      let t = ((x - ax) * vx + (z - az) * vz) / l2; t = Math.max(0, Math.min(1, t));
      const px = ax + vx * t, pz = az + vz * t, dx = x - px, dz = z - pz, d = Math.hypot(dx, dz);
      if (d < rad && d > 1e-6) { x = px + dx / d * rad; z = pz + dz / d * rad; }
    }
    return [x, z];
  }
  sees(x0, z0, x1, z1, maxD = 60) {
    if (Math.hypot(x1 - x0, z1 - z0) > maxD) return false;
    return this.ray(x0, z0, x1, z1, 'sight');
  }
  // Can a character of radius rad walk straight from one point to the other? (three parallel rays)
  clear(x0, z0, x1, z1, rad = 0.22) {
    const dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz);
    if (d < 1e-6) return true;
    const nx = -dz / d * rad, nz = dx / d * rad;
    for (const k of [0, 1, -1]) {
      const ax = x0 + nx * k, az = z0 + nz * k, bx = x1 + nx * k, bz = z1 + nz * k;
      if (!this.ray(ax, az, bx, bz, 'npc') || this.crossesWall(ax, az, bx, bz)) return false;
    }
    return true;
  }
  crossesWall(x0, z0, x1, z1) {
    const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.5), seen = new Set();
    for (let i = 0; i <= n; i++) {
      const list = this.hash.get(key(Math.floor(x0 + (x1 - x0) * i / n), Math.floor(z0 + (z1 - z0) * i / n)));
      if (!list) continue;
      for (const w of list) {
        if (seen.has(w)) continue; seen.add(w);
        if (segHit(x0, z0, x1, z1, w.a[0], w.a[1], w.b[0], w.b[1])) return true;
      }
    }
    return false;
  }
  ray(x0, z0, x1, z1, who) {
    const dx = x1 - x0, dz = z1 - z0, d = Math.hypot(dx, dz);
    if (who !== 'sight' && !this.isFloor(Math.floor(x0), Math.floor(z0))) return false;
    const n = Math.ceil(d / 0.08);
    let c = Math.floor(x0), r = Math.floor(z0);
    for (let i = 1; i <= n; i++) {
      const nc = Math.floor(x0 + dx * i / n), nr = Math.floor(z0 + dz * i / n);
      if (nc !== c) { if (!this.canPass(c, r, Math.sign(nc - c), 0, who)) return false; c = nc; }
      if (nr !== r) { if (!this.canPass(c, r, 0, Math.sign(nr - r), who)) return false; r = nr; }
    }
    return true;
  }
  path(x, z, tx, tz) {
    const s = [Math.floor(x), Math.floor(z)], g = key(Math.floor(tx), Math.floor(tz));
    if (!this.floor.has(g)) return null;
    const prev = new Map([[key(...s), null]]), q = [s];
    while (q.length) {
      const [c, r] = q.shift(), k = key(c, r);
      if (k === g) break;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nk = key(c + dx, r + dz);
        if (!prev.has(nk) && this.canPass(c, r, dx, dz, 'npc')) { prev.set(nk, k); q.push([c + dx, r + dz]); }
      }
    }
    if (!prev.has(g)) return null;
    const out = [];
    for (let k = g; k; k = prev.get(k)) { const [c, r] = k.split(',').map(Number); out.push([c + 0.5, r + 0.5]); }
    out.reverse(); out.shift();
    if (out.length) out[out.length - 1] = [tx, tz]; else out.push([tx, tz]);
    return out;
  }
  indoorCells() { return [...this.floor].filter(([, t]) => t !== 'grass').map(([k]) => k.split(',').map(Number)); }
  room(c, r) { // cells reachable without going through a door
    const seen = new Set([key(c, r)]), q = [[c, r]];
    while (q.length) {
      const [a, b] = q.shift();
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nk = key(a + dx, b + dz), e = this.edgeKey(a, b, dx, dz);
        if (seen.has(nk) || this.doorEdge.has(e) || this.exitEdge.has(e) || !this.canPass(a, b, dx, dz)) continue;
        seen.add(nk); q.push([a + dx, b + dz]);
      }
    }
    return seen;
  }
}

// ---------- rendering ----------
function quadCorners(M) {
  // M = 3x4 row-major; columns are the quad's x axis, y axis, z axis and position (Unity space).
  const ax = [M[0], M[4], M[8]], ay = [M[1], M[5], M[9]], az = [M[2], M[6], M[10]], t = [M[3], M[7], M[11]];
  const P = (u, v) => [t[0] + ax[0] * u + ay[0] * v, t[1] + ax[1] * u + ay[1] * v, T(t[2] + ax[2] * u + ay[2] * v)];
  const n = [-az[0], -az[1], az[2]]; // Unity quads face local -Z; z flipped for three
  return { pts: [P(-0.5, -0.5), P(0.5, -0.5), P(0.5, 0.5), P(-0.5, 0.5)], n };
}

export function buildScene(level, scene, loader) {
  const { mats, quads } = level.school;
  const materials = mats.map(m => {
    let map = null;
    if (m.t) {
      map = loader.load(asset('tex/s/' + m.t));
      map.colorSpace = THREE.SRGBColorSpace;
      map.magFilter = THREE.NearestFilter;
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
    }
    return new THREE.MeshBasicMaterial({ map, color: new THREE.Color(...m.c), alphaTest: m.cut ? 0.5 : 0, side: THREE.FrontSide });
  });
  const special = new Set([...level.doorObjs, ...level.exits].flatMap(d => d.quads).concat(level.exits.flatMap(e => e.walls)));
  const quadGeo = (q, B) => {
    const m = mats[q[0]], { pts, n } = quadCorners(q.slice(1));
    const base = B.p.length / 3;
    const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
    pts.forEach((p, k) => { B.p.push(...p); B.uv.push(uvs[k][0] * m.rep[0], uvs[k][1] * m.rep[1]); });
    const [a, b, c] = pts;
    const cr = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])];
    if (cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] > 0) B.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else B.i.push(base, base + 2, base + 1, base, base + 3, base + 2);
  };
  const toMesh = (B, mat) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(B.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(B.uv, 2));
    g.setIndex(B.i);
    return new THREE.Mesh(g, mat);
  };
  // Static quads, batched per material.
  const batches = mats.map(() => ({ p: [], uv: [], i: [] }));
  quads.forEach((q, idx) => { if (!special.has(idx)) quadGeo(q, batches[q[0]]); });
  batches.forEach((B, i) => { if (B.i.length) scene.add(toMesh(B, materials[i])); });
  // Doors, exit doors and exit walls are their own meshes so they can open, hide or appear.
  const single = idx => { const B = { p: [], uv: [], i: [] }; quadGeo(quads[idx], B); const m = toMesh(B, materials[quads[idx][0]]); scene.add(m); return m; };
  for (const d of [...level.doorObjs, ...level.exits]) d.meshes = d.quads.map(single);
  for (const e of level.exits) { e.wallMeshes = e.walls.map(single); e.wallMeshes.forEach(m => (m.visible = false)); }

  // Props: the game's own desk, chair, table, bench and locker meshes at every placement (props.json,
  // exported from the 1.4.3 build), plus its billboard decorations.
  const P = level.props, m4 = new THREE.Matrix4();
  const texOf = url => { const t = loader.load(asset(url)); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  for (const [name, g] of Object.entries(P.meshes)) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(g.uv.map((v, i) => v * g.rep[i % 2]), 2));
    geo.setIndex(g.i);
    const mat = new THREE.MeshBasicMaterial({ map: g.tex ? texOf('tex/s/' + g.tex + '.png') : null, color: new THREE.Color(...g.color), side: THREE.DoubleSide });
    const list = P.inst[name], im = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((e, i) => im.setMatrixAt(i, m4.set(e[0], e[1], e[2], e[3], e[4], e[5], e[6], e[7], e[8], e[9], e[10], e[11], 0, 0, 0, 1)));
    scene.add(im);
  }
  level.decor = P.decor.map(d => {
    const mat = new THREE.MeshBasicMaterial({ map: texOf('tex/decor/' + d.s + '.png'), alphaTest: 0.5, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(d.w, d.h), mat);
    mesh.position.set(d.x, d.y, T(d.z));
    if (d.face) mesh.rotation.y = Math.atan2(d.face[0], -d.face[1]);
    scene.add(mesh);
    return { mesh, fixed: !!d.face };
  });
  // Vending machines (their faces are quads in the scene).
  level.machines = quads.filter(q => /Machine/.test(mats[q[0]].t || '')).map(q => ({ x: q[4], z: q[12], zesty: /Zesty/.test(mats[q[0]].t) }));
}
