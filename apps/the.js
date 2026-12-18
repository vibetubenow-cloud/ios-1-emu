// "The": a free App Store app whose only content is the word "The".
import { H, W, fill, text } from '../ui.js';

export default {
  draw() {
    fill('#fff');
    text('The', W / 2, H / 2, 64, '#000', 'center', '400');
  },
};
