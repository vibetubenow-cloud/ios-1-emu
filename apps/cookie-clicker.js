// Run the supplied Cookie Clicker web game inside its own app screen.
import { W, H, fill } from '../ui.js';
import { showWeb } from '../webview.js';

const GAME_URL = 'apps/cookie-clicker/index.html';

export default {
  draw() {
    fill('#000');
    showWeb(GAME_URL, 0, 0, W, H);
  },
};
