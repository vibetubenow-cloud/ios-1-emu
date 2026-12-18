import { asset } from './paths.js';
// Characters from the school scene: Baldi, Principal of the Thing, Playtime, Gotta Sweep,
// It's a Bully and Arts and Crafters. Rules follow the original NPC scripts, simplified.
import * as THREE from 'three';
import { T } from './level.js';
import { play } from './audio.js';

const loader = new THREE.TextureLoader();
const texCache = new Map();
function tex(url) {
  if (!texCache.has(url)) {
    const t = loader.load(asset(url), () => { t.userData.waiting.forEach(f => f()); t.userData.waiting = []; });
    t.userData.waiting = [];
    t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(url, t);
  }
  return texCache.get(url);
}
// Load every character frame up front: switching to a frame that hasn't loaded yet drew nothing.
export const SPRITES = ['baldi', 'baldi1', 'baldi2', 'baldi3', 'baldi4', 'principal', 'playtime', 'playtime-sad',
  'sweep', 'bully', 'crafters', 'crafters-angry', 'bsoda-spray'].map(n => 'tex/' + n + '.png');
SPRITES.forEach(tex);

// Animated sprite sheets (frames from the original clips), cut-out filtering so cells don't bleed.
const SHEETS = { 'tex/baldi-wave-sheet.png': [10, 10, 210, 256], 'tex/playtime-sheet.png': [4, 2, 512, 464] };
const sheetCache = new Map();
function sheetTex(url) {
  if (!sheetCache.has(url)) {
    const [cols, rows] = SHEETS[url], t = loader.load(asset(url));
    t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(1 / cols, 1 / rows);
    t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
    sheetCache.set(url, t);
  }
  return sheetCache.get(url);
}
Object.keys(SHEETS).forEach(sheetTex);

// Y-axis billboard with its feet on the floor.
export class Billboard {
  constructor(scene, url, height) {
    this.height = height;
    // Cut-out (not blended) so sprites never vanish behind windows or each other when depth-sorted.
    this.mat = new THREE.MeshBasicMaterial({ alphaTest: 0.5, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat);
    scene.add(this.mesh);
    this.set(url);
  }
  set(url) {
    if (this.url === url) return;
    this.url = url;
    if (SHEETS[url]) { // a sheet: show one cell at a time with frame(i)
      const [cols, rows, w, h] = SHEETS[url];
      this.cols = cols; this.rows = rows; this.cell = -1;
      this.mat.map = sheetTex(url); this.mat.needsUpdate = true;
      this.mesh.scale.set(this.height * w / h, this.height, 1);
      return this.frame(0);
    }
    const t = tex(url);
    this.mat.map = t; this.mat.needsUpdate = true;
    const fit = () => { const im = t.image; if (im && im.width) { this.mesh.scale.set(this.height * im.width / im.height, this.height, 1); } };
    if (t.image && t.image.width) fit(); else t.userData.waiting.push(() => { if (this.url === url) fit(); });
  }
  frame(i) {
    if (i === this.cell) return;
    this.cell = i;
    this.mat.map.offset.set((i % this.cols) / this.cols, 1 - (Math.floor(i / this.cols) + 1) / this.rows);
  }
  at(x, z, y = 0, yaw = 0) {
    this.mesh.position.set(x, y + this.height / 2, T(z));
    this.mesh.rotation.y = -yaw;
  }
  set visible(v) { this.mesh.visible = v; }
  remove() { this.mesh.removeFromParent(); }
}

class NPC {
  constructor(G, url, h, x, z, speed) {
    this.G = G; this.x = x; this.z = z; this.homeX = x; this.homeZ = z;
    this.speed = speed; this.path = []; this.goal = null;
    this.sprite = new Billboard(G.scene, url, h);
    this.pushX = this.pushZ = this.pushT = 0;
  }
  dist() { return Math.hypot(this.G.player.x - this.x, this.G.player.z - this.z); }
  seesPlayer(maxD = 60) { return this.G.level.sees(this.x, this.z, this.G.player.x, this.G.player.z, maxD); }
  goTo(tx, tz) { this.goal = [tx, tz]; this.path = this.G.level.path(this.x, this.z, tx, tz) || []; }
  wander() {
    const cells = this.G.indoor;
    const [c, r] = cells[Math.floor(Math.random() * cells.length)];
    this.goTo(c + 0.5, r + 0.5);
  }
  step(d) { // walk d along path; returns true when path is done
    const L = this.G.level;
    // Cut corners like the original's navmesh: head straight for the furthest waypoint in clear view.
    while (this.path.length > 1 && L.clear(this.x, this.z, this.path[1][0], this.path[1][1])) this.path.shift();
    while (d > 0 && this.path.length) {
      const [tx, tz] = this.path[0], dx = tx - this.x, dz = tz - this.z, l = Math.hypot(dx, dz);
      if (l <= d) { this.x = tx; this.z = tz; d -= l; this.path.shift(); }
      else { this.x += dx / l * d; this.z += dz / l * d; d = 0; }
    }
    return !this.path.length;
  }
  physics(dt) { // BSODA / Gotta Sweep pushes
    if (this.pushT > 0) {
      this.pushT -= dt;
      [this.x, this.z] = this.G.level.move(this.x, this.z, this.pushX * dt, this.pushZ * dt, 0.2, 'npc');
      this.path = [];
      return true;
    }
    return false;
  }
  draw() { this.sprite.at(this.x, this.z, 0, this.G.player.yaw); }
}

export class Baldi extends NPC {
  constructor(G, x, z) {
    super(G, 'tex/baldi.png', 0.82, x, z, 6.5);
    this.active = false; this.anger = 0; this.temp = 0; this.wait = 3; this.timer = 3;
    this.moveT = 0; this.slapT = 1; this.heard = null; this.heardPri = 0;
    this.sprite.visible = false;
  }
  getAngry(v) {
    this.anger = Math.max(0.5, this.anger + v);
    this.wait = -3 * this.anger / (this.anger + 2 / 0.65) + 3;
  }
  hear(x, z, pri) { if (!this.active || pri < this.heardPri) return; this.heard = [x, z]; this.heardPri = pri; this.goTo(x, z); }
  update(dt) {
    if (!this.active) return;
    this.temp = Math.max(0, this.temp - 0.02 * dt);
    if (this.physics(dt)) return this.draw();
    const sees = this.seesPlayer();
    if (sees) { this.heardPri = 0; this.heard = null; }
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = Math.max(0.15, this.wait - this.temp);
      this.moveT = 0.2; this.slapT = 0;
      const d = this.dist();
      play('baldi-slap', { volume: Math.max(0.05, Math.min(1, 1.6 / (d + 0.6))) });
      if (sees) this.goTo(this.G.player.x, this.G.player.z);
      else if (!this.path.length) { this.heardPri = 0; this.wander(); }
    }
    if (this.moveT > 0) {
      const s = Math.min(dt, this.moveT); this.moveT -= s;
      if (sees) this.goTo(this.G.player.x, this.G.player.z);
      this.step(this.speed * s);
    }
    // Baldi_Slap clip (5 frames, played at half speed: 0.43 s): the ruler hits his hand with each slap,
    // lifts, and is held up until the next one.
    this.slapT += dt;
    const f = Math.min(4, Math.floor(this.slapT / 0.0867));
    this.sprite.set(f ? 'tex/baldi' + f + '.png' : 'tex/baldi.png');
    this.draw();
    if (this.dist() < 0.32 && this.G.canCatch()) this.G.caught();
  }
}

export class Principal extends NPC {
  constructor(G, x, z) { super(G, 'tex/principal.png', 0.78, x, z, 2.0); this.chasing = false; this.cool = 0; this.sprite.visible = false; this.active = false; }
  update(dt) {
    if (!this.active) return;
    this.cool -= dt;
    if (this.physics(dt)) return this.draw();
    const G = this.G;
    if (!this.chasing && this.cool <= 0 && G.guilt.t > 0 && !G.detention && this.seesPlayer(12)) {
      this.chasing = true; this.rule = G.guilt.type;
      play('whistle', { volume: 0.8 });
    }
    if (this.chasing) {
      this.goTo(G.player.x, G.player.z);
      this.step(4.2 * dt);
      if (this.dist() < 0.35) { this.chasing = false; this.cool = 20; G.sendToDetention(this.rule, this); }
      else if (!this.seesPlayer(14)) this.lost = (this.lost || 0) + dt;
      if (this.lost > 3) { this.chasing = false; this.lost = 0; }
    } else if (this.step(this.speed * dt)) this.wander();
    this.draw();
  }
}

export class Playtime extends NPC {
  constructor(G, x, z) { super(G, 'tex/playtime-sheet.png', 0.5, x, z, 1.5); this.cool = 5; this.chasing = false; this.sprite.visible = false; this.active = false; }
  update(dt) {
    if (!this.active) return;
    this.cool -= dt;
    if (this.physics(dt)) return this.draw();
    const G = this.G;
    // Playtime clip: skipping rope, 7 frames looping every 0.52 s; PlaytimeSad after a game.
    if (this.cool > 0) this.sprite.set('tex/playtime-sad.png');
    else { this.sprite.set('tex/playtime-sheet.png'); this.sprite.frame(Math.floor(performance.now() / 1000 / (0.5167 / 7)) % 7); }
    if (!this.chasing && this.cool <= 0 && !G.busy() && this.dist() < 5 && this.seesPlayer(5)) {
      this.chasing = true; play('pt-letsplay');
    }
    if (this.chasing) {
      if (G.busy()) { this.chasing = false; }
      else {
        this.goTo(G.player.x, G.player.z); this.step(2.6 * dt);
        if (this.dist() < 0.35) { this.chasing = false; G.jumpRope(this); }
        else if (this.dist() > 7) this.chasing = false;
      }
    } else if (this.step(this.speed * dt)) this.wander();
    this.draw();
  }
}

export class Sweep extends NPC {
  constructor(G, x, z) {
    super(G, 'tex/sweep.png', 0.75, x, z, 3.2);
    this.out = false; this.timer = 25 + Math.random() * 25; this.sprite.visible = false; this.active = false; this.vx = this.vz = 0;
  }
  update(dt) {
    if (!this.active) return;
    this.timer -= dt;
    const G = this.G;
    if (!this.out && this.timer <= 0) {
      this.out = true; this.timer = 20; this.sprite.visible = true; play('gs-intro', { volume: 0.5 }); this.wander();
    } else if (this.out && this.timer <= 0 && !this.returning) { this.returning = true; this.goTo(this.homeX, this.homeZ); }
    if (!this.out) return;
    const px = this.x, pz = this.z;
    if (this.step(this.speed * dt)) {
      if (this.returning) { this.out = this.returning = false; this.timer = 40 + Math.random() * 30; this.sprite.visible = false; return; }
      this.wander();
    }
    this.vx = (this.x - px) / dt; this.vz = (this.z - pz) / dt;
    // Sweep everyone it touches along with it.
    for (const who of [G.player, ...G.npcs.filter(n => n !== this)]) {
      if (who === G.player && (G.bootsT > 0 || G.busy())) continue;
      if (who.sprite && who.sprite.mesh && !who.sprite.mesh.visible) continue;
      if (Math.hypot(who.x - this.x, who.z - this.z) < 0.4) {
        if (!who.pushT || who.pushT <= 0) { if (who === G.player) play('gs-sweep', { volume: 0.7 }); }
        who.pushX = this.vx; who.pushZ = this.vz; who.pushT = 0.15;
      }
    }
    this.draw();
  }
}

export class Bully extends NPC {
  constructor(G) { super(G, 'tex/bully.png', 0.55, 0, 0, 0); this.timer = 30 + Math.random() * 30; this.here = false; this.sprite.visible = false; this.active = false; this.talkCool = 0; }
  update(dt) {
    if (!this.active) return;
    const G = this.G;
    this.timer -= dt; this.talkCool -= dt;
    if (!this.here && this.timer <= 0) {
      // Pick a hallway spot away from the player.
      if (!G.halls) { const big = G.level.room(0, 0); G.halls = G.indoor.filter(([c, r]) => big.has(c + ',' + r)); }
      const halls = G.halls.filter(([c, r]) => Math.hypot(c + 0.5 - G.player.x, r + 0.5 - G.player.z) > 6);
      const [c, r] = halls[Math.floor(Math.random() * halls.length)] || G.indoor[0];
      this.x = c + 0.5; this.z = r + 0.5; this.here = true; this.timer = 40; this.sprite.visible = true;
    } else if (this.here && this.timer <= 0) { this.leave(); }
    if (!this.here) return;
    if (this.dist() < 0.55 && !G.busy()) {
      const held = G.items.map((it, i) => it ? i : -1).filter(i => i >= 0);
      if (held.length) {
        const i = held[Math.floor(Math.random() * held.length)];
        G.items[i] = null; G.updateItems();
        play(Math.random() < 0.5 ? 'b-thanks' : 'b-donation');
        G.guilt.type = 'bullying'; G.guilt.t = 0.5;
        this.leave();
      } else if (this.talkCool <= 0) { play('b-noitems'); this.talkCool = 4; }
    }
    this.draw();
  }
  leave() { this.here = false; this.timer = 60 + Math.random() * 40; this.sprite.visible = false; }
  blocks() { return this.here; }
}

export class Crafters extends NPC {
  constructor(G, x, z) { super(G, 'tex/crafters.png', 0.62, x, z, 0); this.angry = false; this.cool = 0; this.sprite.visible = false; this.active = false; }
  update(dt) {
    if (!this.active) return;
    const G = this.G;
    this.cool -= dt;
    if (!this.angry && this.cool <= 0 && G.notebooks >= 5 && this.dist() < 8 && this.seesPlayer(8)) {
      this.angry = true; this.sprite.set('tex/crafters-angry.png'); this.loop = play('cft-loop', { loop: true, volume: 0.8 });
    }
    if (this.angry) {
      this.goTo(G.player.x, G.player.z); this.step(6 * dt);
      if (this.dist() < 0.4 && !G.busy()) {
        this.angry = false; this.cool = 30; this.loop && this.loop.stop();
        this.sprite.set('tex/crafters.png'); this.x = this.homeX; this.z = this.homeZ;
        G.craftersTeleport();
      }
    }
    this.draw();
  }
}
