// Passcode pad: four boxes and the firmware's number keypad. Used by the lock screen
// ("Enter Passcode") and by Settings › General › Passcode Lock (set / change / turn off).
import { ui, W, H, fill, text, gradient, groupBg, topBar, barHit, recoveredImage, drawRecovered, playSound, settings } from './ui.js';

const PREF = 'Applications/Preferences.app/', KIT = 'System/Library/Frameworks/UIKit.framework/';
const PAD_Y = H - 216, KEY_W = W / 3, KEY_H = 54, BOX_Y = 150, BOX_X = [18, 92, 166, 240];
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'cancel', '0', 'back'];

// style: 'lock' (dark, over the lock screen) or 'settings' (grouped background, nav bar).
// onCode(code) is called with each full 4-digit entry; it returns nothing to accept, or a
// message to clear the boxes and show (e.g. 'Wrong Passcode'). onCancel() leaves the pad.
export function createPasscodePad({ style = 'lock', title = 'Enter Passcode', prompt = '', onCode, onCancel }) {
  let code = '', message = '', shakeAt = -1e9, pressed = -1, pressUntil = 0, doneAt = 0;
  const pad = {
    title, prompt,
    setPrompt(p, msg = '') { pad.prompt = p; message = msg; code = ''; },
    draw() {
      const c = ui.ctx, now = performance.now();
      if (style === 'lock') {
        fill(gradient(0, H, [[0, '#2a2f38'], [.5, '#14171c'], [1, '#050607']]));
        c.save(); c.shadowColor = 'rgba(0,0,0,.6)'; c.shadowOffsetY = -1;
        text(pad.title, 160, 100, 20, '#fff', 'center', '700'); c.restore();
        if (message) text(message, 160, 222, 14, '#ff8b84', 'center', '700');
      } else {
        groupBg(); topBar(pad.title, { left: 'Cancel' });
        text(pad.prompt, 160, 112, 16, '#4c566c', 'center', '700', 300);
        if (message) text(message, 160, 224, 14, '#b3261e', 'center', '700', 300);
      }
      const dt = now - shakeAt, shake = dt < 400 ? Math.sin(dt / 400 * Math.PI * 6) * 10 * (1 - dt / 400) : 0;
      const box = recoveredImage(KIT + 'UIPasscodeFieldBackground.png');
      BOX_X.forEach((x, i) => {
        x += shake;
        if (box) c.drawImage(box, x, BOX_Y, 62, 52); else { fill('#fff', x, BOX_Y, 62, 52); }
        if (i < code.length) { c.beginPath(); c.arc(x + 31, BOX_Y + 26, 8, 0, Math.PI * 2); c.fillStyle = '#000'; c.fill(); }
      });
      drawRecovered(PREF + 'keypad-normal.png', 0, PAD_Y, W, 216);
      if (pressed >= 0 && now < pressUntil) {
        const im = recoveredImage(PREF + 'keypad-press.png');
        if (im) { const cx = pressed % 3, r = Math.floor(pressed / 3), k = im.width / W; c.drawImage(im, cx * KEY_W * k, r * KEY_H * k, KEY_W * k, KEY_H * k, cx * KEY_W, PAD_Y + r * KEY_H, KEY_W, KEY_H); }
      }
      if (onCancel && style === 'lock') text('Cancel', KEY_W / 2, PAD_Y + KEY_H * 3.5, 17, '#fff', 'center', '700');
    },
    tap(x, y) {
      if (performance.now() < doneAt) return;
      if (style === 'settings' && barHit(x, y) === 'left') { onCancel?.(); return; }
      if (y < PAD_Y) return;
      const i = Math.min(3, Math.floor((y - PAD_Y) / KEY_H)) * 3 + Math.min(2, Math.floor(x / KEY_W));
      pressed = i; pressUntil = performance.now() + 120;
      pad.press(KEYS[i]);
    },
    press(k) {
      if (k === 'cancel') { if (onCancel && style === 'lock') onCancel(); return; }
      if (settings.keyClicks) playSound('Tock', { volume: .3 });
      if (k === 'back') { code = code.slice(0, -1); return; }
      if (code.length >= 4) return;
      code += k; message = '';
      if (code.length === 4) {
        const entered = code;
        doneAt = performance.now() + 180;   // let the fourth dot show before acting
        setTimeout(() => {
          const err = onCode?.(entered);
          if (err) { message = err; shakeAt = performance.now(); }
          code = '';
        }, 180);
      }
    },
    key(e) {
      if (/^[0-9]$/.test(e.key)) { pad.press(e.key); return true; }
      if (e.key === 'Backspace') { pad.press('back'); return true; }
      return false;
    },
  };
  return pad;
}
