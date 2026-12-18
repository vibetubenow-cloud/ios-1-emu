// iPhone OS 1.0 lock screen: clock panel + "slide to unlock" bar, drawn with the
// original SpringBoard/TelephonyUI artwork recovered from the firmware.
import { HELV } from './ui.js';

export function createLockScreen({ ctx, W, art, onUnlock, getWallpaper, getBatteryLevel }) {
  const BAR_Y = 384, WELL_X = 19, WELL_W = W - 38, KNOB_W = 71, KNOB_H = 47;
  const KNOB_Y = BAR_Y + 24.5, MAX = WELL_W - KNOB_W - 4;
  let knobX = 0, dragging = false, dragStart = 0, knobStart = 0, springRaf = 0;

  function panel(y, rows) {
    const im = art.lockBar;
    if (im) ctx.drawImage(im, 0, 0, 1, rows, 0, y, W, rows);
  }
  function bar(y) {
    const im = art.lockBar;
    if (!im) return;
    ctx.drawImage(im, 0, 0, 39, 96, 0, y, 39, 96);
    ctx.drawImage(im, 39, 0, 1, 96, 39, y, W - 79, 96);
    ctx.drawImage(im, 39, 0, 40, 96, W - 40, y, 40, 96);
  }

  // out: 0 = lock screen in place; 1 = fully unlocked (clock panel slid up, slider slid down,
  // wallpaper faded to show what's underneath).
  function draw(now = performance.now(), out = 0) {
    const d = new Date();
    const wall = getWallpaper();
    ctx.save(); ctx.globalAlpha = 1 - out;
    if (wall) ctx.drawImage(wall, 0, 0, W, 480);
    else { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, 480); drawBattery(); }
    ctx.restore();

    ctx.save(); ctx.translate(0, -116 * out);
    panel(20, 96);
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff';
    ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowOffsetY = -1;
    const h = d.getHours() % 12 || 12, m = String(d.getMinutes()).padStart(2, '0');
    ctx.font = '66px LockClock,' + HELV;
    ctx.fillText(h + ':' + m, W / 2, 62);
    ctx.font = '400 15px ' + HELV;
    ctx.fillText(d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), W / 2, 101);
    ctx.restore();
    ctx.restore();

    ctx.save(); ctx.translate(0, 96 * out);
    bar(BAR_Y);
    const alpha = Math.max(0, 1 - knobX / 90);
    if (alpha > 0) {
      const cx = WELL_X + KNOB_W + (WELL_W - KNOB_W) / 2, cy = BAR_Y + 48;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '400 22px ' + HELV;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const tw = ctx.measureText('slide to unlock').width, x0 = cx - tw / 2;
      const p = ((now % 2600) / 2600) * 1.6 - 0.3;
      const g = ctx.createLinearGradient(x0, 0, x0 + tw, 0);
      const base = '#6f6f6f', clamp = v => Math.min(1, Math.max(0, v));
      g.addColorStop(0, base);
      g.addColorStop(clamp(p - 0.14), base);
      g.addColorStop(clamp(p), '#ffffff');
      g.addColorStop(clamp(p + 0.14), base);
      g.addColorStop(1, base);
      ctx.fillStyle = g;
      ctx.fillText('slide to unlock', cx, cy);
      ctx.restore();
    }
    if (art.lockKnob) ctx.drawImage(art.lockKnob, WELL_X + 2 + knobX, KNOB_Y, KNOB_W, KNOB_H);
    ctx.restore();
  }

  // No wallpaper: show the battery like iPhone OS 1.0 does, using the 17 original fill-level frames.
  function drawBattery() {
    const frame = Math.max(1, Math.min(17, Math.round(getBatteryLevel() * 16) + 1));
    const im = art['batteryframe' + frame];
    if (!im) return;
    const x = (W - 264) / 2, y = 168;
    ctx.drawImage(im, x, y, 264, 129);
    ctx.save();
    ctx.translate(0, y * 2 + 258);
    ctx.scale(1, -1);
    ctx.globalAlpha = 0.28;
    ctx.drawImage(im, 0, 64, 264, 65, x, y + 64, 264, 65);
    ctx.restore();
    const fade = ctx.createLinearGradient(0, y + 129, 0, y + 194);
    fade.addColorStop(0, 'rgba(0,0,0,0.35)');
    fade.addColorStop(1, '#000');
    ctx.fillStyle = fade;
    ctx.fillRect(0, y + 129, W, 66);
  }

  function down(x, y) {
    const kx = WELL_X + 2 + knobX;
    if (x >= kx - 8 && x <= kx + KNOB_W + 8 && y >= KNOB_Y - 10 && y <= KNOB_Y + KNOB_H + 10) {
      cancelAnimationFrame(springRaf);
      dragging = true; dragStart = x; knobStart = knobX;
      return true;
    }
    return false;
  }
  function move(x) {
    if (dragging) knobX = Math.min(MAX, Math.max(0, knobStart + x - dragStart));
  }
  function up() {
    if (!dragging) return;
    dragging = false;
    if (knobX >= MAX - 6) { knobX = MAX; onUnlock(); return; }  // knob stays at the end while the bars slide away
    const spring = () => {
      knobX = knobX < 1 ? 0 : knobX * 0.78;
      if (knobX > 0) springRaf = requestAnimationFrame(spring);
    };
    springRaf = requestAnimationFrame(spring);
  }
  function reset() { cancelAnimationFrame(springRaf); dragging = false; knobX = 0; }

  return { draw, down, move, up, reset };
}
