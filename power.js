// "slide to power off" screen and the shut-down spinner, using the firmware's bar and red knob art.
import { ui, art, W, H, fill, text, rr, gradient, font } from './ui.js';

const TOP_Y = 20, WELL_X = 19, WELL_W = W - 38, KNOB_W = 70, KNOB_H = 47, KNOB_Y = TOP_Y + 24.5, MAX = WELL_W - KNOB_W - 4;
const CANCEL = [60, H - 70, 200, 46];

export function createPowerMenu({ onPowerOff, onCancel }) {
  let knobX = 0, dragging = false, dragStart = 0, knobStart = 0, spring = 0, openedAt = 0;

  function bar(y) {
    const im = art.lockBar; if (!im) return;
    const c = ui.ctx;
    c.drawImage(im, 0, 0, 39, 96, 0, y, 39, 96);
    c.drawImage(im, 39, 0, 1, 96, 39, y, W - 79, 96);
    c.drawImage(im, 39, 0, 40, 96, W - 40, y, 40, 96);
  }
  function draw(now = performance.now()) {
    const c = ui.ctx, t = Math.min(1, (now - openedAt) / 250);
    c.save(); c.globalAlpha = t;
    fill('rgba(0,0,0,.62)');
    bar(TOP_Y);
    const alpha = Math.max(0, 1 - knobX / 90);
    if (alpha > 0) {
      const cx = WELL_X + KNOB_W + (WELL_W - KNOB_W) / 2, cy = TOP_Y + 48;
      c.save(); c.globalAlpha = t * alpha; c.font = font(20); c.textAlign = 'center'; c.textBaseline = 'middle';
      const tw = c.measureText('slide to power off').width, x0 = cx - tw / 2, p = ((now % 2600) / 2600) * 1.6 - .3;
      const g = c.createLinearGradient(x0, 0, x0 + tw, 0), cl = v => Math.min(1, Math.max(0, v));
      g.addColorStop(0, '#6f6f6f'); g.addColorStop(cl(p - .14), '#6f6f6f'); g.addColorStop(cl(p), '#fff'); g.addColorStop(cl(p + .14), '#6f6f6f'); g.addColorStop(1, '#6f6f6f');
      c.fillStyle = g; c.fillText('slide to power off', cx, cy); c.restore();
    }
    if (art.knobRed) c.drawImage(art.knobRed, WELL_X + 2 + knobX, KNOB_Y, KNOB_W, KNOB_H);
    bar(H - 96);
    const [bx, by, bw, bh] = CANCEL;
    rr(bx, by, bw, bh, 8, gradient(by, by + bh, [[0, '#7a7a7a'], [.5, '#4a4a4a'], [.51, '#333'], [1, '#2a2a2a']]), 'rgba(255,255,255,.35)');
    text('Cancel', 160, by + bh / 2, 18, '#fff', 'center', '700');
    c.restore();
  }
  function open() { knobX = 0; dragging = false; openedAt = performance.now(); }
  function down(x, y) {
    const kx = WELL_X + 2 + knobX;
    if (x >= kx - 8 && x <= kx + KNOB_W + 8 && y >= KNOB_Y - 10 && y <= KNOB_Y + KNOB_H + 10) { cancelAnimationFrame(spring); dragging = true; dragStart = x; knobStart = knobX; return true; }
    return false;
  }
  function move(x) { if (dragging) knobX = Math.min(MAX, Math.max(0, knobStart + x - dragStart)); }
  function up() {
    if (!dragging) return; dragging = false;
    if (knobX >= MAX - 6) { onPowerOff(); return; }
    const back = () => { knobX = knobX < 1 ? 0 : knobX * .78; if (knobX > 0) spring = requestAnimationFrame(back); };
    spring = requestAnimationFrame(back);
  }
  function tap(x, y) { const [bx, by, bw, bh] = CANCEL; if (x >= bx && x <= bx + bw && y >= by && y <= by + bh) onCancel(); }
  return { draw, open, down, move, up, tap };
}

// The spinning "busy" wheel shown while shutting down.
export function drawSpinner(cx, cy, r = 14) {
  const c = ui.ctx, step = Math.floor(performance.now() / 85) % 12;
  c.save(); c.lineCap = 'round'; c.lineWidth = r * .22;
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6, k = (i - step + 12) % 12;
    c.strokeStyle = 'rgba(255,255,255,' + (0.25 + 0.75 * (k / 11)) + ')';
    c.beginPath(); c.moveTo(cx + Math.sin(a) * r * .5, cy - Math.cos(a) * r * .5); c.lineTo(cx + Math.sin(a) * r, cy - Math.cos(a) * r); c.stroke();
  }
  c.restore();
}
