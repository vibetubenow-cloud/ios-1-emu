// Calculator screen around the ported CalculatorController state machine.
import { W, fill, text, image, playSound } from '../ui.js';
import { CalculatorPort } from '../calculator-port.js';

const calc = new CalculatorPort();
const KEYS = [['m+', 'm−', 'mrc', '÷'], ['7', '8', '9', '×'], ['4', '5', '6', '+'], ['1', '2', '3', '−'], ['0', '.', 'C', '=']];
const MAP = { '*': '×', '/': '÷', '-': '−', '+': '+', '=': '=', Enter: '=', '.': '.', c: 'C', C: 'C', Delete: 'C', Escape: null };

function draw() {
  fill('#171a1d'); fill('#131517', 0, 20, W, 73);
  if (calc.hasMemory) text('M', 14, 40, 12, '#aaa', 'left', '700');
  text(calc.display, 302, 70, 40, '#f4f4f5', 'right', '300');
  image('calcFace', 0, 105, 320, 371);
}
function press(k) { if (!k) return; playSound('Tink'); calc.press(k); }
function tap(x, y) {
  const yy = y - 105; if (yy < 0) return;
  const col = Math.max(0, Math.min(3, Math.floor(x / 80))), row = Math.max(0, Math.min(4, Math.floor(yy / (371 / 5))));
  press(KEYS[row][col]);
}
function key(e) { const k = /^[0-9]$/.test(e.key) ? e.key : MAP[e.key]; if (!k) return false; press(k); return true; }

export default { draw, tap, key };
