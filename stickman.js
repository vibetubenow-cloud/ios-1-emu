// The Stickman: once started from its app he lives on top of the whole screen (Home Screen and
// every app) and keeps himself busy: walking, hopping, climbing the screen edges onto the rows of
// icons, reaching for things he can't get, hopping inside an app icon, or picking one up and throwing it.
// app.js calls stickmanFrame() every frame and skips Home Screen icons that stickmanHides().
import { W, H, art, load, save } from './ui.js';

const FLOOR = H - 3, G = 900, WALK = 42, CLIMB = 46, HELD = 32, THROWN = 36;

const layer = document.createElement('canvas');
layer.className = 'stickman-layer';
layer.style.display = 'none';
document.body.appendChild(layer);
const lctx = layer.getContext('2d');

let on = !!load('stickman', false);
const man = { x: 60, y: FLOOR, vx: 0, vy: 0, f: 1, surf: 'floor', air: false, hold: false, pose: 'idle', ph: 0, t: 0, scale: 1, reach: null, carry: null };
const hidden = new Set();   // icons taken off the Home Screen (held, thrown, or he's inside)
let env = { home: false, icons: [] }, surfs = [], task = null, rest = 1.2, inside = null, flying = [], last = 0;

export const stickmanOn = () => on;
export const stickmanHides = name => on && hidden.has(name);
export function setStickman(v) {
  on = v; save('stickman', v);
  task = null; hidden.clear(); flying = []; inside = null;
  Object.assign(man, { x: W / 2, y: 30, vx: 0, vy: 0, f: 1, surf: 'floor', air: true, hold: false, pose: 'fall', scale: 1, reach: null, carry: null });
  rest = .8;
}

const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

// Where he can stand: the bottom of the screen, plus (on the Home Screen) each row of icons.
function surfaces() {
  const list = [];
  if (env.home) {
    const rows = {};
    for (const i of env.icons) if (i.row >= 0) {
      const r = rows[i.row] ||= { id: 'row' + i.row, y: i.y + 80, x0: 1e9, x1: -1e9 };
      r.x0 = Math.min(r.x0, i.x - 2); r.x1 = Math.max(r.x1, i.x + i.s + 2);
    }
    list.push(...Object.values(rows));
  }
  list.sort((a, b) => a.y - b.y);
  list.push({ id: 'floor', y: FLOOR, x0: -99, x1: W + 99 });
  return list;
}
const surface = () => surfs.find(s => s.id === man.surf);
const nearIcons = () => env.icons.filter(i => !hidden.has(i.name) && art[i.name] && (man.surf === 'floor' ? i.row < 0 : man.surf === 'row' + i.row));

// ---------- steps (generators fed the frame time) ----------
function* wait(sec) { let t = 0; while (t < sec) t += yield; }
function* walkTo(tx) {
  const s = surface();
  tx = clamp(tx, Math.max(8, s ? s.x0 + 4 : 8), Math.min(W - 8, s ? s.x1 - 4 : W - 8));
  while (Math.abs(man.x - tx) > .5) {
    man.pose = 'walk';
    const dt = yield, step = Math.min(WALK * dt, Math.abs(tx - man.x));
    man.f = Math.sign(tx - man.x); man.x += man.f * step; man.ph += step * .23;
  }
  man.pose = 'idle';
}
function* jump(vx, vy) {
  man.air = true; man.vx = vx; man.vy = -vy; man.pose = 'jump';
  while (man.air) yield;
  man.pose = 'idle';
}

// ---------- things to do ----------
function* wander() { yield* walkTo(man.x + rand(-1, 1) * rand(40, 160)); }
function* hop() {
  man.f = Math.random() < .5 ? -1 : 1;
  man.pose = 'crouch'; yield* wait(.2);
  yield* jump(Math.random() < .5 ? 0 : man.f * 55, rand(230, 330));
}
function* climb() {
  const side = man.x < W / 2 ? -1 : 1;
  yield* walkTo(side < 0 ? 8 : W - 8);
  man.f = side; man.hold = true; man.pose = 'climb';
  const shelves = surfs.filter(s => s.id !== 'floor' && (side < 0 ? s.x0 < 30 : s.x1 > W - 30));
  const shelf = shelves.length && Math.random() < .75 ? pick(shelves) : null;
  const ty = shelf ? shelf.y : rand(70, FLOOR - 120);
  while (man.y > ty) { const dt = yield; man.y = Math.max(ty, man.y - CLIMB * dt); man.ph += CLIMB * dt * .35; }
  const s = shelf && surfs.find(x => x.id === shelf.id);
  if (s) {   // pull up onto the row of icons
    man.surf = s.id; man.y = s.y; man.x = side < 0 ? s.x0 + 8 : s.x1 - 8; man.f = -side;
    man.hold = false; man.pose = 'crouch'; yield* wait(.3);
  } else {   // hang on, look around, let go
    man.pose = 'hang'; yield* wait(rand(1, 2.4));
    man.hold = false; man.f = -side; man.air = true; man.vx = -side * 30; man.vy = 0; man.pose = 'fall';
    while (man.air) yield;
  }
}
function* drop() {   // off the end of a row of icons
  const s = surface(); if (!s) return;
  const dir = man.x < (s.x0 + s.x1) / 2 ? -1 : 1;
  yield* walkTo(dir < 0 ? s.x0 : s.x1);
  man.f = dir; man.pose = 'crouch'; yield* wait(.25);
  yield* jump(dir * 70, 170);
}
function* reach() {
  const above = env.home ? env.icons.filter(i => i.row >= 0 && i.y + i.s < man.y - 55 && !hidden.has(i.name)) : [];
  const i = above.length ? pick(above) : null;
  const target = i ? { x: i.x + i.s / 2, y: i.y + i.s / 2 } : { x: rand(30, W - 30), y: rand(10, 40) };
  yield* walkTo(target.x + (Math.random() < .5 ? -1 : 1) * rand(4, 12));
  man.f = target.x >= man.x ? 1 : -1;
  man.reach = target; man.pose = 'reach'; yield* wait(1.2);
  for (let k = 0; k < 2; k++) { yield* jump(0, rand(200, 270)); man.pose = 'reach'; yield* wait(.3); }
  man.reach = null; man.pose = 'shrug'; yield* wait(.9);
}
function* enter() {
  const icon = pick(nearIcons()); if (!icon) return;
  const cx = icon.x + icon.s / 2, cy = icon.y + icon.s / 2;
  yield* walkTo(cx);
  man.pose = 'crouch'; yield* wait(.3);
  man.hold = true; man.pose = 'jump';
  const sx = man.x, sy = man.y; let t = 0;
  while (t < 1) {
    t = Math.min(1, t + (yield) / .45);
    man.x = sx + (cx - sx) * t; man.y = sy + (cy + 14 - sy) * t - Math.sin(t * Math.PI) * 26; man.scale = 1 - t * .95;
  }
  man.pose = 'gone'; hidden.add(icon.name); inside = { icon, t: 0 };
  yield* wait(rand(2.5, 4.5));
  hidden.delete(icon.name); inside = null;
  man.x = cx; man.y = cy + 14; man.scale = .2; man.hold = false;
  man.air = true; man.vx = pick([-1, 1]) * 55; man.vy = -280; man.pose = 'jump'; man.f = Math.sign(man.vx);
  while (man.air) { const dt = yield; man.scale = Math.min(1, man.scale + dt * 3); }
  man.scale = 1; man.pose = 'idle';
}
function* throwIcon() {
  const icon = pick(nearIcons()); if (!icon) return;
  yield* walkTo(icon.x + icon.s / 2);
  man.pose = 'crouch'; yield* wait(.25);
  hidden.add(icon.name);
  man.carry = { icon, lift: 0 }; man.pose = 'idle';
  while (man.carry.lift < 1) man.carry.lift = Math.min(1, man.carry.lift + (yield) / .4);
  yield* walkTo(man.x + (man.x < W / 2 ? 1 : -1) * rand(25, 70));
  man.f = man.x < W / 2 ? 1 : -1;
  man.pose = 'windup'; yield* wait(.4);
  const [x, y] = heldAt(); man.carry = null; man.pose = 'throw';
  flying.push({ icon, x, y, vx: man.f * rand(150, 270), vy: -rand(220, 380), r: 0, vr: man.f * rand(6, 11), t: 0, back: null });
  yield* wait(.45);
  man.pose = 'cheer'; yield* wait(1);
}

function nextTask() {
  const opts = [[wander, 3], [hop, 1.4], [reach, 1.3]];
  opts.push(man.surf === 'floor' ? [climb, 2] : [drop, 2.2]);
  if (env.home && nearIcons().length) opts.push([enter, 1.8], [throwIcon, 1.8]);
  let r = Math.random() * opts.reduce((n, o) => n + o[1], 0);
  for (const [fn, w] of opts) if ((r -= w) < 0) return fn();
  return wander();
}
// Something pulled the ground out from under him (e.g. an app opened while he was on a row of icons).
function interrupt() {
  task?.return(); task = null;
  if (man.carry) { const [x, y] = heldAt(); flying.push({ icon: man.carry.icon, x, y, vx: 0, vy: 0, r: 0, vr: 2, t: 0, back: null }); man.carry = null; }
  if (inside) { hidden.delete(inside.icon.name); inside = null; }
  Object.assign(man, { hold: false, scale: 1, reach: null, pose: 'fall' });
  rest = rand(.4, 1);
}

function physics(dt) {
  if (man.hold) return;
  if (!man.air) {
    const s = surface();
    if (!s || man.x < s.x0 || man.x > s.x1) { man.air = true; man.vy = 0; interrupt(); }
    else { man.y = s.y; return; }
  }
  const py = man.y;
  man.vy += G * dt; man.x += man.vx * dt; man.y += man.vy * dt;
  if (man.x < 6) { man.x = 6; man.vx = Math.abs(man.vx) * .4; }
  if (man.x > W - 6) { man.x = W - 6; man.vx = -Math.abs(man.vx) * .4; }
  if (man.vy > 0) for (const s of surfs) if (py <= s.y && man.y >= s.y && man.x >= s.x0 && man.x <= s.x1) {
    Object.assign(man, { y: s.y, air: false, vx: 0, vy: 0, surf: s.id });
    if (man.pose === 'fall' || man.pose === 'jump') man.pose = 'idle';
    break;
  }
}
function updateFlying(dt) {
  const h = THROWN / 2;
  for (const p of flying) {
    p.t += dt;
    if (!p.back) {
      p.vy += G * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      if (p.x < h) { p.x = h; p.vx = Math.abs(p.vx) * .7; p.vr *= -.7; }
      if (p.x > W - h) { p.x = W - h; p.vx = -Math.abs(p.vx) * .7; p.vr *= -.7; }
      if (p.y < 20 + h) { p.y = 20 + h; p.vy = Math.abs(p.vy) * .5; }
      if (p.y > FLOOR - h) {
        p.y = FLOOR - h; p.vy = Math.abs(p.vy) > 70 ? -Math.abs(p.vy) * .45 : 0;
        p.vx *= 1 - Math.min(1, 4 * dt); p.vr = p.vx / h * .9;
      }
      if (p.t > 2.4) p.back = { t: 0, x: p.x, y: p.y, r: p.r % (Math.PI * 2) };
    } else if ((p.back.t += dt / .6) >= 1) { p.done = true; hidden.delete(p.icon.name); }
  }
  flying = flying.filter(p => !p.done);
}

function update(dt) {
  surfs = surfaces();
  if (task) {
    if (task.next(dt).done) { task = null; rest = rand(.6, 2.2); if (!man.air && !man.hold) man.pose = 'idle'; }
  } else if (!man.air && (rest -= dt) <= 0) task = nextTask();
  physics(dt);
  updateFlying(dt);
  man.t += dt;
}

// ---------- drawing ----------
// Two-bone limb from a to target b (lengths l1, l2); bend picks which side the joint goes.
function limb(a, b, l1, l2, bend) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.max(.001, Math.hypot(dx, dy)), dd = Math.min(d, l1 + l2 - .01);
  const ang = Math.acos(clamp((l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd), -1, 1)), th = Math.atan2(dy, dx) - bend * ang;
  return [[a[0] + l1 * Math.cos(th), a[1] + l1 * Math.sin(th)], [a[0] + dx / d * dd, a[1] + dy / d * dd]];
}
// Joint targets in his own space: feet at the origin, facing +x, y down.
function pose() {
  const t = man.t, ph = man.ph;
  let hip = [0, -17], neck = [0, -33 + Math.sin(t * 2) * .4], fA = [-4, 0], fB = [4, 0], hA = [-3, -16], hB = [4, -16];
  switch (man.pose) {
    case 'walk': {
      const s = Math.sin(ph), c = Math.cos(ph);
      fA = [s * 6, -Math.max(0, c) * 3]; fB = [-s * 6, -Math.max(0, -c) * 3];
      hA = [-s * 6 + 1, -16]; hB = [s * 6 + 1, -16];
      hip = [1, -17 + Math.abs(s) * .8]; neck = [2.5, -33 + Math.abs(s) * .8]; break;
    }
    case 'crouch': hip = [-1, -11]; neck = [3, -26]; hA = [7, -11]; hB = [9, -9]; fA = [-5, 0]; fB = [4, 0]; break;
    case 'jump': fA = [-3, -5]; fB = [4, -3]; hA = [-7, -43]; hB = [7, -44]; break;
    case 'fall':
      hA = [-10 + Math.sin(t * 22) * 3, -40 + Math.cos(t * 22) * 3]; hB = [10 + Math.cos(t * 19) * 3, -41 + Math.sin(t * 19) * 3];
      fA = [-5, -1 + Math.sin(t * 16) * 3]; fB = [5, -1 - Math.sin(t * 16) * 3]; break;
    case 'climb': {
      const c = Math.sin(ph);
      hip = [0, -17]; neck = [1, -33]; hA = [6, -43 + c * 4]; hB = [6, -37 - c * 4]; fA = [5, -3 - c * 3]; fB = [5, -7 + c * 3]; break;
    }
    case 'hang': {
      const sw = Math.sin(t * 2);
      hip = [-1 + sw * 1.5, -16]; neck = [2, -33]; hA = [5, -48]; hB = [-2 + Math.sin(t * 3) * 3, -17];
      fA = [-2 + sw * 2, 0]; fB = [1 + sw * 2, 1]; break;
    }
    case 'reach': hip = [0, -19]; neck = [1, -35]; fA = [-2, 0]; fB = [3, 0]; hA = [-4, -18]; break;
    case 'shrug': neck = [0, -32]; hA = [-9, -28]; hB = [9, -28]; break;
    case 'windup': neck = [-3, -32]; hA = [-10, -44]; hB = [-7, -46]; fA = [-6, 0]; break;
    case 'throw': neck = [4, -31]; hA = [14, -28]; hB = [12, -24]; fB = [7, 0]; break;
    case 'cheer': {
      const b = Math.abs(Math.sin(t * 8)) * 2;
      hip = [0, -17 - b]; neck = [0, -33 - b]; fA = [-4, -b]; fB = [4, -b];
      hA = [-8, -47 - b + Math.sin(t * 14) * 2]; hB = [8, -47 - b - Math.sin(t * 14) * 2]; break;
    }
  }
  if (man.carry && man.pose !== 'windup') { hA = [-5, -45]; hB = [5, -45]; }
  const sh = [neck[0], neck[1] + 2];
  if (man.reach) {   // one straight arm toward what he wants
    const sc = man.scale || 1, lx = (man.reach.x - man.x) * man.f / sc, ly = (man.reach.y - man.y) / sc;
    const d = Math.hypot(lx - sh[0], ly - sh[1]) || 1;
    hB = [sh[0] + (lx - sh[0]) / d * 16, sh[1] + (ly - sh[1]) / d * 16];
  }
  const nl = Math.hypot(neck[0] - hip[0], neck[1] - hip[1]) || 1;
  const head = [neck[0] + (neck[0] - hip[0]) / nl * 7, neck[1] + (neck[1] - hip[1]) / nl * 7];
  return { hip, neck, head, sh, legs: [limb(hip, fA, 9, 9, 1), limb(hip, fB, 9, 9, 1)], arms: [limb(sh, hA, 8, 8, -1), limb(sh, hB, 8, 8, -1)], hands: [hA, hB] };
}
function figure(c, P, color, lw) {
  c.strokeStyle = color; c.lineWidth = lw; c.beginPath();
  c.moveTo(...P.hip); c.lineTo(...P.neck);
  for (const [j, e] of P.legs) { c.moveTo(...P.hip); c.lineTo(...j); c.lineTo(...e); }
  for (const [j, e] of P.arms) { c.moveTo(...P.sh); c.lineTo(...j); c.lineTo(...e); }
  c.stroke();
  c.beginPath(); c.arc(P.head[0], P.head[1], 6, 0, Math.PI * 2); c.stroke();
}
function drawMan(c) {
  if (man.pose === 'gone' || man.scale < .02) return;
  const P = pose();
  c.save(); c.translate(man.x, man.y); c.scale(man.f * man.scale, man.scale);
  c.lineCap = c.lineJoin = 'round';
  figure(c, P, 'rgba(255,255,255,.85)', 4.4);   // light halo so he shows on dark wallpapers
  c.beginPath(); c.arc(P.head[0], P.head[1], 6, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
  figure(c, P, '#111', 2);
  c.restore();
}
// World position of the icon he holds: just above his hands.
function heldAt() {
  const hx = man.pose === 'windup' ? -8.5 : 0, hy = -45 - HELD / 2 + 2;
  return [man.x + hx * man.f * man.scale, man.y + hy * man.scale];
}
function drawIconAt(c, name, x, y, size, rot = 0) {
  const im = art[name]; if (!im) return;
  c.save(); c.translate(x, y); c.rotate(rot); c.drawImage(im, -size / 2, -size / 2, size, size); c.restore();
}
function draw(c) {
  if (inside && env.home) {   // the icon he's in wobbles
    const i = inside.icon, k = Math.sin(man.t * 26) * (Math.sin(man.t * 3) > 0 ? 1 : .15);
    drawIconAt(c, i.name, i.x + i.s / 2, i.y + i.s / 2 + Math.abs(k) * -2, i.s * (1 + Math.abs(k) * .04), k * .09);
  }
  drawMan(c);
  if (man.carry) {
    const { icon: i, lift } = man.carry, e = ease(lift), [hx, hy] = heldAt();
    const sx = i.x + i.s / 2, sy = i.y + i.s / 2;
    drawIconAt(c, i.name, sx + (hx - sx) * e, sy + (hy - sy) * e, i.s + (HELD - i.s) * e, man.pose === 'windup' ? -man.f * .4 : 0);
  }
  for (const p of flying) {
    if (!p.back) { drawIconAt(c, p.icon.name, p.x, p.y, THROWN, p.r); continue; }
    const e = ease(p.back.t), i = p.icon;
    if (!env.home && e > .5) continue;
    drawIconAt(c, i.name, p.back.x + (i.x + i.s / 2 - p.back.x) * e, p.back.y + (i.y + i.s / 2 - p.back.y) * e, THROWN + (i.s - THROWN) * e, p.back.r * (1 - e));
  }
}

// Called by the core every frame. visible: the phone is on and unlocked. e: { home, icons: [{ name, x, y, s, row }] } (row -1 = dock).
export function stickmanFrame(screen, visible, e) {
  if (!on || !visible) { layer.style.display = 'none'; last = 0; return; }
  env = e;
  const now = performance.now(), dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
  update(dt);
  const r = screen.getBoundingClientRect(), s = screen.width / W;
  if (layer.width !== screen.width || layer.height !== screen.height) { layer.width = screen.width; layer.height = screen.height; }
  const st = layer.style;
  st.display = 'block'; st.left = r.left + 'px'; st.top = r.top + 'px'; st.width = r.width + 'px'; st.height = r.height + 'px'; st.filter = screen.style.filter;
  lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.clearRect(0, 0, layer.width, layer.height); lctx.setTransform(s, 0, 0, s, 0, 0);
  draw(lctx);
}

if (on) setStickman(true);
