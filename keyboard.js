// On-screen keyboard drawn with the original iPhone OS 1.0 UIKit keyboard artwork
// (kb-std-sms / kb-std-alt / kb-std-alt-shift). Taps map onto the same key grid.
import { ui, art, W, H, settings, playSound, fill, gradient, text } from './ui.js';

export const KB_H = 216, KB_Y = H - KB_H;
let mode = 'letters', shift = true, flash = null, flashUntil = 0, variant = 'text';
// Safari's address keyboard swaps the bottom row for: @123 | . | / | .com | Go
const URL_ROW = [['mode', 0, 64], ['.', 66, 50], ['/', 118, 50], ['.com', 170, 66], ['return', 238, 82]];

// Letter order is a setting (General > Keyboard > Layout): QWERTY or alphabetical. Both use the same 10/9/7 key grid.
const LETTERS = { qwerty: ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'], abc: ['abcdefghij', 'klmnopqrs', 'tuvwxyz'] };
const ROWS = {
  get letters() { return LETTERS[settings.kbLayout] || LETTERS.qwerty; },
  numbers: ['1234567890', '-/:;()$&@"', ".,?!'"],
  symbols: ['[]{}#%^*+=', '_\\|~<>€£¥•', ".,?!'"],
};

export function resetKeyboard(capitalize = true, kind = 'text') { mode = 'letters'; shift = capitalize && settings.autoCap; variant = kind; }

// Returns { key, rect } for a point inside the keyboard (yy relative to the keyboard top).
function keyAt(x, yy) {
  const r = Math.min(3, Math.max(0, Math.floor(yy / 54))), top = r * 54;
  const rows = ROWS[mode];
  if (r === 0) { const i = Math.min(9, Math.max(0, Math.floor(x / 32))); return { key: rows[0][i], rect: [i * 32, top, 32, 54] }; }
  if (r === 1) {
    if (mode === 'letters') { const i = Math.min(8, Math.max(0, Math.floor((x - 16) / 32))); return { key: rows[1][i], rect: [16 + i * 32, top, 32, 54] }; }
    const i = Math.min(9, Math.max(0, Math.floor(x / 32))); return { key: rows[1][i], rect: [i * 32, top, 32, 54] };
  }
  if (r === 2) {
    if (x < 44) return { key: 'shift', rect: [0, top, 44, 54] };
    if (x >= 276) return { key: 'back', rect: [276, top, 44, 54] };
    if (mode === 'letters') { const i = Math.min(6, Math.max(0, Math.floor((x - 48) / 32))); return { key: rows[2][i], rect: [48 + i * 32, top, 32, 54] }; }
    const i = Math.min(4, Math.max(0, Math.floor((x - 48) / 46))); return { key: rows[2][i], rect: [48 + i * 46, top, 46, 54] };
  }
  if (variant === 'url') { const k = URL_ROW.find(([, kx, kw]) => x < kx + kw) || URL_ROW[4]; return { key: k[0], rect: [k[1], top, k[2], 54] }; }
  if (x < 80) return { key: 'mode', rect: [0, top, 80, 54] };
  if (x >= 240) return { key: 'return', rect: [240, top, 80, 54] };
  return { key: ' ', rect: [80, top, 160, 54] };
}

export function drawKeyboard(y = KB_Y) {
  const c = ui.ctx;
  if (mode === 'letters') {
    if (settings.kbLayout === 'abc' && art.kbLettersBlank) {   // firmware keys with the letters wiped, relabelled in order
      c.drawImage(art.kbLettersBlank, 0, y, W, KB_H);
      ROWS.letters.forEach((row, r) => [...row].forEach((ch, i) => {
        const x = (r === 0 ? 0 : r === 1 ? 16 : 48) + i * 32 + 16;
        text(ch.toUpperCase(), x, y + r * 54 + 31, 20, '#000', 'center', '700');
      }));
    } else if (art.kbLetters) c.drawImage(art.kbLetters, 0, y, W, KB_H); else fill('#7d8796', 0, y, W, KB_H);
    if (shift) { c.save(); c.globalAlpha = .55; c.fillStyle = '#fff'; c.beginPath(); c.roundRect(4, y + 116, 36, 38, 5); c.fill(); c.restore(); }
  } else {
    fill(gradient(y, y + KB_H, [[0, '#3a3d42'], [.006, '#8e96a1'], [1, '#454f5d']]), 0, y, W, KB_H);
    const im = mode === 'numbers' ? art.kbNumbers : art.kbSymbols;
    if (im) c.drawImage(im, 0, y, W, KB_H);
  }
  if (variant === 'url') drawUrlRow(y + 162);
  if (flash && performance.now() < flashUntil) {
    const [fx, fy, fw, fh] = flash; c.save(); c.globalAlpha = .28; c.fillStyle = '#123'; c.beginPath(); c.roundRect(fx + 2, y + fy + 4, fw - 4, fh - 10, 5); c.fill(); c.restore();
  }
}

function drawUrlRow(y) {
  const c = ui.ctx;
  fill(gradient(y, y + 54, [[0, '#7c8592'], [1, '#5b6470']]), 0, y, W, 54);
  for (const [k, x, w] of URL_ROW) {
    const kind = k === 'return' ? 'go' : k === 'mode' ? 'dark' : 'light';
    const g = kind === 'go' ? gradient(y + 6, y + 48, [[0, '#6f9cf3'], [1, '#2a62d6']]) : kind === 'dark' ? gradient(y + 6, y + 48, [[0, '#8d95a1'], [1, '#666e7a']]) : gradient(y + 6, y + 48, [[0, '#ffffff'], [1, '#dcdcdc']]);
    c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowOffsetY = 1;
    c.beginPath(); c.roundRect(x + 3, y + 7, w - 6, 40, 5); c.fillStyle = g; c.fill(); c.restore();
    const label = k === 'return' ? 'Go' : k === 'mode' ? (mode === 'letters' ? '@123' : 'ABC') : k;
    text(label, x + w / 2, y + 28, k === '.' || k === '/' ? 22 : 17, kind === 'light' ? '#000' : '#fff', 'center', '700');
  }
}

// Returns an action: { char } | 'back' | 'return' | true (consumed) | null (outside the keyboard)
export function keyboardTap(x, y, top = KB_Y) {
  if (y < top) return null;
  const { key, rect } = keyAt(x, y - top);
  flash = rect; flashUntil = performance.now() + 110;
  if (settings.keyClicks) playSound('Tock', { volume: .3 });
  if (key === 'shift') { if (mode === 'letters') shift = !shift; else mode = mode === 'numbers' ? 'symbols' : 'numbers'; return true; }
  if (key === 'mode') { mode = mode === 'letters' ? 'numbers' : 'letters'; return true; }
  if (key === 'back') return 'back';
  if (key === 'return') { shift = settings.autoCap; return 'return'; }
  let ch = key;
  if (mode === 'letters' && shift && ch.length === 1 && /[a-z]/.test(ch)) { ch = ch.toUpperCase(); shift = false; }
  if (ch === ' ' && mode !== 'letters') mode = 'letters';
  if (ch === "'" && mode !== 'letters') mode = 'letters';
  return { char: ch };
}

// After a character is typed, decide auto-capitalisation for the next one.
export function afterType(value) {
  if (!settings.autoCap || mode !== 'letters') return;
  if (/(^|[.!?]\s+|\n)$/.test(value)) shift = true;
}

// Map a physical KeyboardEvent to the same actions.
export function keyAction(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (e.key === 'Backspace') return 'back';
  if (e.key === 'Enter') return 'return';
  if (e.key.length === 1) { shift = false; return { char: e.key }; }
  return null;
}

// Apply an action to a string value.
// Numbers layout (General > Keyboard > Layout): the keys stay QWERTY, but each letter types its
// place in the alphabet (a = 1 … z = 26). Letters are separated by one space, so the space key
// between words makes two.
const numbersLayout = () => settings.kbLayout === 'numbers';
export function applyAction(value, action, { multiline = true } = {}) {
  if (action === 'back') {
    if (numbersLayout() && /\d$/.test(value)) return value.replace(/ ?\d+$/, '');   // a whole letter-number at once
    return value.slice(0, -1);
  }
  if (action?.char && numbersLayout() && /^[a-z]$/i.test(action.char)) {
    const n = action.char.toLowerCase().charCodeAt(0) - 96;
    const sep = value && !value.endsWith('\n') ? ' ' : '';
    const v = value + sep + n; afterType(v); return v;
  }
  if (action === 'return') return multiline ? value + '\n' : value;
  if (action && action.char) { const v = value + action.char; afterType(v); return v; }
  return value;
}
