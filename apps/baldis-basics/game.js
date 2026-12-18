import { asset } from './paths.js';
// Baldi's Basics Classic, browser port: the school from the Unity scene, seven notebooks,
// Baldi's quizzes, the NPCs, items and the four-exit escape.
import * as THREE from 'three';
import { Level, buildScene, T, key } from './level.js';
import { Baldi, Principal, Playtime, Sweep, Bully, Crafters, Billboard } from './npcs.js';
import { runMath } from './math.js';
import { play, unlock, preload } from './audio.js';

const $ = id => document.getElementById(id);
const [data, school, props] = await Promise.all(['scene-data.json', 'school.json', 'props.json'].map(f => fetch(asset(f)).then(r => r.json())));
const level = new Level(data, school, props);

const canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(1);   // one pixel per phone pixel: the phone scales it up with hard edges
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x7ec8ff);
const camera = new THREE.PerspectiveCamera(70, 1, 0.03, 80);
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  // ~60° across in landscape; on tall phones keep the view from stretching (cap 80° up/down).
  camera.fov = Math.min(80, Math.max(62, 2 * Math.atan(Math.tan(Math.PI / 6) / camera.aspect) * 180 / Math.PI));
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
buildScene(level, scene, new THREE.TextureLoader());

const desktop = matchMedia('(hover: hover) and (pointer: fine)').matches;
if (desktop) document.body.classList.add('desktop');

// ---------- game state ----------
const SPAWN = [data.spawn[0] + 0.5, data.spawn[1] + 0.5];
const G = {
  scene, level,
  indoor: level.indoorCells(),
  player: { x: SPAWN[0], z: SPAWN[1], yaw: 0, stamina: 100, pushX: 0, pushZ: 0, pushT: 0 },
  notebooks: 0, spoop: false, items: [null, null, null], sel: 0,
  guilt: { type: '', t: 0 }, bootsT: 0, detention: 0,
  state: 'title', exitsReached: 0,
};
G.busy = () => G.state !== 'play' || mathOpen || ropeGame;
G.canCatch = () => G.state === 'play' && !mathOpen;

const baldi = new Baldi(G, data.baldi[0], data.baldi[1]);
const spawnOf = t => data.npcs.find(n => n.type === t).p;
const principal = new Principal(G, ...spawnOf('principal'));
const playtime = new Playtime(G, ...spawnOf('playtime'));
const sweep = new Sweep(G, ...spawnOf('sweep'));
const bully = new Bully(G);
const crafters = new Crafters(G, ...spawnOf('crafters'));
G.npcs = [baldi, principal, playtime, sweep, bully, crafters];
const office = level.room(Math.floor(principal.x), Math.floor(principal.z));

// Baldi waving at the entrance before the lesson goes wrong.
const tutor = new Billboard(scene, 'tex/baldi-wave-sheet.png', 0.82);
let waveT = 0; // BaldiWave plays once at half speed (100 frames over 3.3 s), then holds its last frame
tutor.at(SPAWN[0], SPAWN[1] + 1.5);

// Notebooks
// Each subject's notebook colour and exact spot from the game's scene.
const NB_COLORS = { Math: 'salmon', Spelling: 'blue', Science: 'black', Geology: 'cyan', English: 'green', Geography: 'yellow', History: 'red' };
const notebooks = data.notebooks.map(n => {
  const b = new Billboard(scene, 'tex/nb-' + NB_COLORS[n.name] + '.png', 0.256);
  return { x: n.p[0], z: n.p[1], b, name: n.name, got: false };
});

// Items
const ITEM_TEX = { BigBoots: 'BootsIcon', 'WD-3D': 'wd_nosquee' };
const ITEM_NAME = { EnergyFlavoredZestyBar: 'Energy flavored Zesty Bar', YellowDoorLock: 'Yellow Door Lock', SafetyScissors: 'Safety Scissors', BSODA: 'BSODA', AlarmClock: 'Alarm Clock', Quarter: 'Quarter', Key: 'Principal\'s Keys', Tape: 'Baldi Anti Hearing Tape', BigBoots: 'Big Ol\' Boots', 'WD-3D': 'WD-NoSquee' };
const itemIcon = n => 'tex/item-' + (ITEM_TEX[n] || (n === 'AlarmClock' ? 'AlarmClockItem' : n)) + '.png';
const pickups = data.items.map(it => {
  const b = new Billboard(scene, itemIcon(it.name), 0.128);
  return { name: it.name, x: it.p[0], z: it.p[1], b, got: false };
});

// ---------- HUD ----------
const slots = [...document.querySelectorAll('#slots b')];
G.updateItems = () => {
  slots.forEach((s, i) => {
    s.style.backgroundImage = G.items[i] ? `url(${asset(itemIcon(G.items[i]))})` : 'none';
    s.classList.toggle('sel', i === G.sel);
  });
  $('itemName').textContent = G.items[G.sel] ? ITEM_NAME[G.items[G.sel]] || G.items[G.sel] : 'Nothing';
};
slots.forEach((s, i) => s.addEventListener('pointerdown', e => { e.stopPropagation(); G.sel = i; G.updateItems(); }));
let msgT = 0;
function say(text, secs = 2.5) { $('msg').textContent = text; msgT = secs; }
function updateNB() { $('nbCount').textContent = G.notebooks + '/7 Notebooks'; }
const flash = document.createElement('div'); flash.id = 'flash'; document.body.appendChild(flash);

// ---------- music ----------
let music = null;
function setMusic(name, vol = 0.5) { if (music) music.stop(); music = name ? play(name, { loop: true, volume: vol }) : null; }

// ---------- input ----------
const keys = new Set();
let runToggle = false, stick = { x: 0, y: 0 }, lookId = null, stickId = null, lastLookX = 0;
addEventListener('keydown', e => {
  keys.add(e.code);
  if (G.state !== 'play' || mathOpen) return;
  if (e.code.startsWith('Digit') && +e.key >= 1 && +e.key <= 3) { G.sel = +e.key - 1; G.updateItems(); }
  if (e.code === 'KeyE' || e.code === 'KeyQ') useItem();
  if (e.code === 'Space' && ropeGame) ropeGame.jump();
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('wheel', e => { G.sel = (G.sel + (e.deltaY > 0 ? 1 : 2)) % 3; G.updateItems(); });
canvas.addEventListener('mousedown', e => {
  if (G.state !== 'play' || mathOpen) return;
  if (desktop && document.pointerLockElement !== canvas) canvas.requestPointerLock?.();
  else if (e.button === 2 || e.button === 0 && ropeGame) e.button === 2 ? useItem() : ropeGame.jump();
});
canvas.addEventListener('contextmenu', e => e.preventDefault());
addEventListener('mousemove', e => { if (document.pointerLockElement === canvas && !mathOpen) G.player.yaw += e.movementX * 0.0035; });

const stickEl = $('stick'), knob = stickEl.querySelector('i');
addEventListener('pointerdown', e => {
  if (desktop || e.pointerType === 'mouse' && desktop) return;
  if (G.state !== 'play' || mathOpen || e.target.closest('button,#slots')) return;
  if (e.clientX < innerWidth * 0.45 && stickId === null) { stickId = e.pointerId; moveStick(e); }
  else if (lookId === null) { lookId = e.pointerId; lastLookX = e.clientX; }
});
function moveStick(e) {
  const r = stickEl.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let dx = (e.clientX - cx) / (r.width / 2), dy = (e.clientY - cy) / (r.height / 2);
  const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
  stick = { x: dx, y: dy };
  knob.style.transform = `translate(${dx * 32}px, ${dy * 32}px)`;
}
addEventListener('pointermove', e => {
  if (e.pointerId === stickId) moveStick(e);
  if (e.pointerId === lookId) { G.player.yaw += (e.clientX - lastLookX) * 0.012; lastLookX = e.clientX; }
});
const endTouch = e => {
  if (e.pointerId === stickId) { stickId = null; stick = { x: 0, y: 0 }; knob.style.transform = ''; }
  if (e.pointerId === lookId) lookId = null;
};
addEventListener('pointerup', endTouch); addEventListener('pointercancel', endTouch);
$('runBtn').addEventListener('pointerdown', e => { e.stopPropagation(); runToggle = !runToggle; $('runBtn').classList.toggle('on', runToggle); });
$('useBtn').addEventListener('pointerdown', e => { e.stopPropagation(); useItem(); });

// ---------- items ----------
const sprays = [];
let alarm = null;
function useItem() {
  const it = G.items[G.sel]; if (!it || G.state !== 'play' || mathOpen) return;
  const p = G.player, fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
  const consume = () => { G.items[G.sel] = null; G.updateItems(); };
  switch (it) {
    case 'EnergyFlavoredZestyBar': p.stamina = 200; consume(); break;
    case 'BSODA': {
      const b = new Billboard(scene, 'tex/bsoda-spray.png', 0.5);
      sprays.push({ x: p.x + fx * 0.3, z: p.z + fz * 0.3, vx: fx * 5, vz: fz * 5, t: 3, b });
      play('soda'); G.guilt = { type: 'drinking', t: 1 }; consume(); break;
    }
    case 'Quarter':
      {
        const mc = (level.machines || []).find(m => Math.hypot(m.x - p.x, m.z - p.z) < 1);
        if (mc) { G.items[G.sel] = mc.zesty ? 'EnergyFlavoredZestyBar' : 'BSODA'; G.updateItems(); play('door-open', { volume: 0.4 }); }
        else say('Use it at a vending machine.');
      }
      break;
    case 'AlarmClock': {
      const b = new Billboard(scene, itemIcon('AlarmClock'), 0.2); b.at(p.x, p.z);
      alarm = { x: p.x, z: p.z, t: 15, b, tick: play('tick', { loop: true, volume: 0.4 }) }; consume(); break;
    }
    case 'SafetyScissors':
      if (ropeGame) { ropeGame.end(false); playtime.cool = 15; play('pt-oops'); consume(); }
      else say('Cut a jump rope with these.');
      break;
    case 'BigBoots': G.bootsT = 15; say('Big Ol\' Boots on!'); consume(); break;
    default: say('That can\'t be used here.');
  }
}

// ---------- notebooks & lessons ----------
let mathOpen = false;
async function collectNotebook(nb) {
  nb.got = true; nb.b.visible = false; G.notebooks++; updateNB();
  baldi.hear(nb.x, nb.z, 1);
  if (G.spoop) baldi.getAngry(1);
  mathOpen = true; document.body.classList.add('quiz');
  document.exitPointerLock?.();
  if (!G.spoop) setMusic('learn', 0.45);
  const wrong = await runMath(G.notebooks, {
    spoop: G.spoop,
    onWrong: prob => {
      if (!G.spoop) activateSpoop();
      if (prob === 3) baldi.getAngry(1); else baldi.temp += 0.25;
    },
  });
  mathOpen = false; document.body.classList.remove('quiz');
  G.player.stamina = Math.max(G.player.stamina, 100);
  if (!G.spoop) setMusic('school', 0.4);
  if (G.notebooks === 1 && !wrong) { // tutor rewards a perfect first lesson with a quarter
    if (!G.items.includes(null)) G.items[G.sel] = 'Quarter'; else G.items[G.items.indexOf(null)] = 'Quarter';
    G.updateItems(); say('You got a quarter!');
  }
  if (G.notebooks === 7) {
    play('all-notebooks', { volume: 0.9 });
    level.exitsOpen = true;

    say('Get to the exits!', 4);
  }
}

function activateSpoop() {
  G.spoop = true; setMusic(null);
  play('hang', { volume: 0.7 });
  tutor.visible = false;
  for (const n of G.npcs) { n.active = true; if (n !== sweep && n !== bully) n.sprite.visible = true; }
  baldi.active = true; baldi.getAngry(1); baldi.timer = 2;
  setTimeout(() => G.state === 'play' && (ambience = play('ambience', { loop: true, volume: 0.3 })), 1500);
}
let ambience = null;

// ---------- other NPC events ----------
G.sendToDetention = (rule) => {
  const lines = { running: 'pri-norunning', drinking: 'pri-nodrinking', bullying: 'pri-nobullying', escaping: 'pri-noescaping' };
  play(lines[rule] || 'pri-norunning');
  setTimeout(() => play('pri-15'), 1800);
  G.player.x = principal.homeX + 1.5; G.player.z = principal.homeZ;
  if (!office.has(key(Math.floor(G.player.x), Math.floor(G.player.z)))) { G.player.x = principal.homeX; }
  level.lockRoom = office; G.detention = 15;
  principal.x = principal.homeX; principal.z = principal.homeZ;
  baldi.hear(G.player.x, G.player.z, 2);
  say('Detention! 15 seconds.', 3);
};
G.craftersTeleport = () => {
  play('teleport');
  G.player.x = SPAWN[0]; G.player.z = SPAWN[1] + 1; G.player.yaw = 0;
  const p = level.path(G.player.x, G.player.z, baldi.x, baldi.z);
  if (p && p.length > 3) { baldi.x = p[2][0]; baldi.z = p[2][1]; }
  baldi.goTo(G.player.x, G.player.z);
};

// Playtime's jump rope: the original rope frames swing down over the view; be in the air when
// it reaches the floor, five times in a row.
let ropeGame = null, jumpY = 0;
const ROPE = [...Array(16)].map((_, i) => asset('tex/rope/' + i + '.png'));
ROPE.forEach(src => { new Image().src = src; });
G.jumpRope = () => {
  play('pt-readygo');
  let count = 0, phase = 0, jumpT = 0, done = false, frame = -1;
  const img = $('ropeImg');
  $('rope').hidden = false; $('ropeCount').textContent = '0/5'; document.body.classList.add('rope');
  ropeGame = {
    jump() { if (jumpT <= 0) jumpT = 0.6; },
    end(won) {
      done = true; ropeGame = null; $('rope').hidden = true; jumpY = 0; document.body.classList.remove('rope');
      if (won) { play('pt-congrats'); playtime.cool = 15; }
    },
    update(dt) {
      if (done) return;
      const prev = phase; phase = (phase + dt / 1.4) % 1; jumpT -= dt;
      jumpY = jumpT > 0 ? Math.sin((1 - jumpT / 0.6) * Math.PI) * 0.12 : 0;
      if (phase < prev) { // the rope reached the floor
        if (jumpT > 0) { count++; play('pt-' + Math.min(5, count)); }
        else { play('pt-oops'); count = 0; }
        $('ropeCount').textContent = count + '/5';
        if (count >= 5) return this.end(true);
      }
      // Behind you for the first part of the turn, then down across the view.
      const f = phase < 0.35 ? -1 : Math.min(15, Math.floor((phase - 0.35) / 0.65 * 16));
      if (f !== frame) { frame = f; img.style.visibility = f < 0 ? 'hidden' : 'visible'; if (f >= 0) img.src = ROPE[f]; }
    },
  };
};
$('jumpBtn').addEventListener('pointerdown', e => { e.stopPropagation(); ropeGame && ropeGame.jump(); });

G.caught = () => {
  G.state = 'over';
  setMusic(null); ambience && ambience.stop(); crafters.loop && crafters.loop.stop();
  document.exitPointerLock?.();
  baldi.sprite.set('tex/baldi.png');
  play('baldi-screech');
  // Baldi fills the view for a moment, then the game over screen.
  const p = G.player;
  baldi.x = p.x + Math.sin(p.yaw) * 0.25; baldi.z = p.z + Math.cos(p.yaw) * 0.25; baldi.draw();
  setTimeout(() => showScreen('over', 'Tap to try again'), 1200);
};

function win() {
  G.state = 'won';
  setMusic(null); ambience && ambience.stop();
  document.exitPointerLock?.();
  showScreen('win', 'Tap to play again');
}

function showScreen(cls, text) {
  $('hud').hidden = true; $('rope').hidden = true;
  const s = $('screen'); s.className = cls; s.hidden = false; $('screenText').textContent = text;
}
$('screen').addEventListener('click', () => {
  unlock();
  if (G.state === 'title') {
    $('screen').hidden = true; $('hud').hidden = false; G.state = 'play';
    setMusic('school', 0.4); play('bal-hi');
    if (desktop) canvas.requestPointerLock?.();
  } else location.reload();
});
preload(['baldi-slap', 'school', 'learn', 'question-1', 'n0', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9', 'plus', 'minus', 'equals']);

// ---------- main loop ----------
function update(dt) {
  const p = G.player;
  if (msgT > 0 && (msgT -= dt) <= 0) $('msg').textContent = '';
  if (mathOpen) return;
  // look (keyboard)
  if (keys.has('ArrowLeft')) p.yaw -= 2.4 * dt;
  if (keys.has('ArrowRight')) p.yaw += 2.4 * dt;
  // movement
  let f = 0, s = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
  if (keys.has('KeyD')) s += 1;
  if (keys.has('KeyA')) s -= 1;
  f += -stick.y; s += stick.x;
  const l = Math.hypot(f, s); if (l > 1) { f /= l; s /= l; }
  const moving = l > 0.1 && !ropeGame;
  const wantRun = keys.has('ShiftLeft') || keys.has('ShiftRight') || runToggle;
  const running = moving && wantRun && p.stamina > 0;
  if (running) { p.stamina = Math.max(0, p.stamina - 10 * dt); G.guilt = { type: 'running', t: 0.15 }; }
  else if (p.stamina < 100) p.stamina = Math.min(100, p.stamina + 10 * dt);
  G.guilt.t -= dt;
  const speed = running ? 1.6 : 1.0;
  let mx = 0, mz = 0;
  if (moving) {
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
    mx = (sy * f + cy * s) * speed * dt; mz = (cy * f - sy * s) * speed * dt;
  }
  if (p.pushT > 0) { p.pushT -= dt; mx += p.pushX * dt; mz += p.pushZ * dt; }
  [p.x, p.z] = level.move(p.x, p.z, mx, mz, 0.18, 'player');
  if (bully.blocks()) { // the bully is solid
    const dx = p.x - bully.x, dz = p.z - bully.z, d = Math.hypot(dx, dz);
    if (d < 0.45 && d > 0.001) [p.x, p.z] = level.move(p.x, p.z, dx / d * (0.45 - d), dz / d * (0.45 - d), 0.18, 'player');
  }
  $('stamina').firstChild.style.width = Math.min(100, p.stamina) + '%';
  $('stamina').firstChild.style.background = p.stamina > 100 ? '#4af' : '#2d2';

  // detention
  if (G.detention > 0) {
    G.detention -= dt; $('timer').textContent = Math.ceil(G.detention);
    if (G.detention <= 0) { level.lockRoom = null; $('timer').textContent = ''; }
  }
  if (G.bootsT > 0) G.bootsT -= dt;

  // notebooks
  for (const nb of notebooks) {
    if (nb.got) continue;
    nb.b.at(nb.x, nb.z, 0.372 + Math.sin(performance.now() / 400) * 0.02, p.yaw);
    if (Math.hypot(nb.x - p.x, nb.z - p.z) < 0.5 && !ropeGame && G.state === 'play') { collectNotebook(nb); return; }
  }
  // pickups
  for (const it of pickups) {
    if (it.got) continue;
    it.b.at(it.x, it.z, 0.436 + Math.sin(performance.now() / 400 + 1) * 0.015, p.yaw);
    if (Math.hypot(it.x - p.x, it.z - p.z) < 0.4) {
      let i = G.items.indexOf(null); if (i < 0) i = G.sel;
      G.items[i] = it.name; it.got = true; it.b.visible = false; G.updateItems();
      say(ITEM_NAME[it.name] || it.name, 1.5);
    }
  }
  // doors swing open while someone is close, and shut a second after they leave
  for (const d of [...level.doorObjs, ...(level.exitsOpen ? level.exits.filter(e => !e.closed) : [])]) {
    const near = [p, ...G.npcs.filter(n => n.active && n.sprite.mesh.visible)].some(o => Math.hypot(o.x - d.x, o.z - d.z) < 0.7);
    const vol = Math.max(0.05, 1 - Math.hypot(p.x - d.x, p.z - d.z) / 6);
    if (near) {
      if (!d.isOpen) { d.isOpen = true; play('door-open', { volume: vol }); if (G.spoop) baldi.hear(d.x, d.z, 0.5); }
      d.open = 1;
    } else if (d.isOpen && (d.open -= dt) <= 0) { d.isOpen = false; play('door-close', { volume: vol * 0.6 }); }
    d.meshes.forEach(m => (m.visible = !d.isOpen));
  }
  // BSODA spray pushes characters back
  for (let i = sprays.length - 1; i >= 0; i--) {
    const sp = sprays[i]; sp.t -= dt;
    sp.x += sp.vx * dt; sp.z += sp.vz * dt; sp.b.at(sp.x, sp.z, 0, p.yaw);
    for (const n of G.npcs) if (n.active && Math.hypot(n.x - sp.x, n.z - sp.z) < 0.45) { n.pushX = sp.vx; n.pushZ = sp.vz; n.pushT = 0.1; }
    if (sp.t <= 0 || !level.sees(sp.x - sp.vx * dt, sp.z - sp.vz * dt, sp.x, sp.z)) { sp.b.remove(); sprays.splice(i, 1); }
  }
  // alarm clock
  if (alarm && (alarm.t -= dt) <= 0) {
    alarm.tick.stop(); play('bell'); baldi.hear(alarm.x, alarm.z, 3); alarm.b.remove(); alarm = null;
  }
  // exits
  if (level.exitsOpen) {
    for (const ex of level.exits) {
      if (ex.closed || Math.hypot(ex.x - p.x, ex.z - p.z) > 0.45) continue;
      G.exitsReached++;
      if (G.exitsReached >= 4) return win();
      ex.closed = true; ex.isOpen = false;
      ex.meshes.forEach(m => (m.visible = false)); ex.wallMeshes.forEach(m => (m.visible = true));
      // step back to the indoor side of the now-sealed exit
      const vx = ex.seg.b[0] - ex.seg.a[0], vz = ex.seg.b[1] - ex.seg.a[1], l = Math.hypot(vx, vz);
      const nx = -vz / l, nz = vx / l;
      for (const sgn of [1, -1]) {
        const x = ex.x + nx * sgn * 0.5, z = ex.z + nz * sgn * 0.5;
        if (level.floor.get(key(Math.floor(x), Math.floor(z))) === 'tile') { p.x = x; p.z = z; break; }
      }
      play('door-close'); flash.style.opacity = 0.35 + G.exitsReached * 0.1;
      baldi.hear(p.x, p.z, 4); baldi.getAngry(1);
      say((4 - G.exitsReached) + ' more exit' + (G.exitsReached === 3 ? '' : 's') + '!', 3);
    }
  }
  if (ropeGame) ropeGame.update(dt);
  for (const n of G.npcs) n.update(dt);
  if (!G.spoop) { tutor.at(SPAWN[0], SPAWN[1] + 1.5, 0, p.yaw); waveT += dt; tutor.frame(Math.min(99, Math.floor(waveT * 30))); }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (G.state === 'play') update(dt);
  const p = G.player;
  for (const d of level.decor) if (!d.fixed) d.mesh.rotation.y = -p.yaw;
  camera.position.set(p.x, 0.5 + jumpY, T(p.z));   // eye height of the original camera
  camera.rotation.set(0, -p.yaw, 0);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
updateNB(); G.updateItems();
requestAnimationFrame(frame);
