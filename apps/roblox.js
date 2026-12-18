import { ui, fill, text } from '../ui.js';
import { createRobloxScene } from './roblox-scene.js';

let scene = null;
let loading = false;
let failed = false;
let generation = 0;
let lastFrame = 0;
let closeTimer = null;
let pendingScene = null;
let pointer = null;
let stick = { x: 0, y: 0 };
let jumpQueued = false;
const keys = new Set();

function startScene() {
  if (loading || scene || failed) return;
  loading = true;
  failed = false;
  const request = generation;
  createRobloxScene().then(next => {
    if (request !== generation) { next.dispose(); return; }
    scene = next;
    loading = false;
  }).catch(error => {
    if (request !== generation) return;
    console.error('Roblox 3D scene could not start:', error);
    loading = false;
    failed = true;
  });
}

function jump() {
  if (scene) scene.jump();
  else jumpQueued = true;
}

function drawControls() {
  const c = ui.ctx;
  c.save();
  c.fillStyle = 'rgba(10,18,28,.32)';
  c.fillRect(0, 366, 320, 114);

  const cx = 53 + stick.x * 13, cy = 416 + stick.y * 13;
  c.beginPath(); c.arc(53, 416, 31, 0, Math.PI * 2);
  c.fillStyle = 'rgba(16,28,42,.36)'; c.fill();
  c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,255,255,.54)'; c.stroke();
  c.beginPath(); c.arc(cx, cy, 14, 0, Math.PI * 2);
  c.fillStyle = 'rgba(244,248,255,.8)'; c.fill();
  c.lineWidth = 1; c.strokeStyle = 'rgba(14,25,40,.35)'; c.stroke();

  c.beginPath(); c.arc(267, 416, 31, 0, Math.PI * 2);
  c.fillStyle = 'rgba(43,116,220,.78)'; c.fill();
  c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,255,255,.72)'; c.stroke();
  c.beginPath();
  c.moveTo(267, 397); c.lineTo(256, 410); c.lineTo(263, 410);
  c.lineTo(263, 426); c.lineTo(271, 426); c.lineTo(271, 410);
  c.lineTo(278, 410); c.closePath();
  c.fillStyle = '#fff'; c.fill();
  text('MOVE', 53, 458, 9, 'rgba(255,255,255,.86)', 'center', '700');
  text('JUMP', 267, 458, 9, 'rgba(255,255,255,.92)', 'center', '700');
  c.restore();
}

function movement() {
  let x = stick.x, z = -stick.y;
  if (keys.has('ArrowLeft') || keys.has('KeyA')) x -= 1;
  if (keys.has('ArrowRight') || keys.has('KeyD')) x += 1;
  if (keys.has('ArrowUp') || keys.has('KeyW')) z += 1;
  if (keys.has('ArrowDown') || keys.has('KeyS')) z -= 1;
  const length = Math.hypot(x, z);
  if (length > 1) { x /= length; z /= length; }
  return { x, z };
}

export default {
  open() {
    generation++;
    clearTimeout(closeTimer);
    closeTimer = null;
    pendingScene?.dispose();
    pendingScene = null;
    scene?.dispose();
    scene = null;
    loading = false;
    failed = false;
    pointer = null;
    stick = { x: 0, y: 0 };
    jumpQueued = false;
    keys.clear();
    lastFrame = 0;
    startScene();
  },
  close() {
    generation++;
    clearTimeout(closeTimer);
    pendingScene?.dispose();
    pendingScene = scene;
    scene = null;
    if (pendingScene) {
      const closing = pendingScene;
      closeTimer = setTimeout(() => {
        if (pendingScene === closing) {
          closing.dispose();
          pendingScene = null;
        }
      }, 460);
    }
    pointer = null;
    stick = { x: 0, y: 0 };
    keys.clear();
  },
  draw() {
    if (!scene) {
      startScene();
      fill('#78b8e8');
      if (failed) {
        fill('#f2f3f5');
        text('3D view unavailable', 160, 232, 17, '#313942', 'center', '700');
        text('This browser could not start WebGL.', 160, 257, 12, '#69727c', 'center');
      } else {
        fill('#3979c7');
        text('ROBLOX', 160, 217, 29, '#fff', 'center', '700');
        text('Loading classic place…', 160, 254, 13, 'rgba(255,255,255,.9)', 'center');
      }
      return;
    }
    const now = performance.now();
    const dt = lastFrame ? Math.min(.05, (now - lastFrame) / 1000) : 0;
    lastFrame = now;
    scene.step(dt, movement());
    if (jumpQueued) { scene.jump(); jumpQueued = false; }
    scene.render();
    ui.ctx.clearRect(0, 0, 320, 480);
    drawControls();
  },
  tap(x, y) {
    if (x > 226 && y > 375) jump();
  },
  press(x, y) {
    if (x < 105 && y > 365) {
      pointer = { mode: 'stick', x0: 53, y0: 416 };
      stick = { x: 0, y: 0 };
      return true;
    }
    if (x > 226 && y > 375) {
      pointer = { mode: 'jump' };
      jump();
      return true;
    }
    if (y > 20 && y < 366) {
      pointer = { mode: 'camera', x, y };
      return true;
    }
    return false;
  },
  move(x, y) {
    if (!pointer) return;
    if (pointer.mode === 'stick') {
      stick.x = Math.max(-1, Math.min(1, (x - pointer.x0) / 28));
      stick.y = Math.max(-1, Math.min(1, (y - pointer.y0) / 28));
    } else if (pointer.mode === 'camera' && scene) {
      scene.orbit(x - pointer.x, y - pointer.y);
      pointer.x = x;
      pointer.y = y;
    }
  },
  release() {
    pointer = null;
    stick = { x: 0, y: 0 };
  },
  key(event) {
    const code = event.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(code)) {
      keys.add(code);
      return true;
    }
    if (code === 'Space') {
      if (!keys.has(code)) jump();
      keys.add(code);
      return true;
    }
    return false;
  },
  keyUp(event) {
    keys.delete(event.code);
    return ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].includes(event.code);
  },
};
