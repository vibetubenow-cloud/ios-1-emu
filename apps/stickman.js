// Stickman: one button. Start lets the stickman loose on the screen (he stays after the app closes); Stop takes him away.
import { W, fill, text, rr, gradient } from '../ui.js';
import { stickmanOn, setStickman } from '../stickman.js';

const B = { x: (W - 170) / 2, y: 212, w: 170, h: 56 };

export default {
  draw() {
    fill('#fff');
    const on = stickmanOn();
    const g = on ? [[0, '#f08a80'], [.5, '#d9453a'], [.51, '#c8352b'], [1, '#b02a21']]
      : [[0, '#8fe06e'], [.5, '#4cb32e'], [.51, '#3ea223'], [1, '#2f9119']];
    rr(B.x, B.y, B.w, B.h, 12, gradient(B.y, B.y + B.h, g), on ? '#7d1d16' : '#1f6b10', 1.5);
    text(on ? 'Stop' : 'Start', W / 2, B.y + B.h / 2 + 1, 24, '#fff', 'center', '700');
  },
  tap(x, y) {
    if (x >= B.x && x <= B.x + B.w && y >= B.y && y <= B.y + B.h) setStickman(!stickmanOn());
  },
};
