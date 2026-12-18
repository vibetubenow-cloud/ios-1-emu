// Baldi's Basics: the browser port (apps/baldis-basics/) running full-screen inside the phone.
import { W, H, fill, ui } from '../ui.js';
import { showWeb } from '../webview.js';

const GAME_URL = 'apps/baldis-basics/index.html';

export default {
  landscape: true,   // fills the screen sideways when the phone is rotated (sidebar button)
  draw() {
    fill('#000');
    if (ui.rotated) ui.landscape = true;   // no status bar across the turned screen
    // Below the status bar, at the phone's own pixel resolution like every other app.
    showWeb(GAME_URL, 0, ui.rotated ? 0 : 20, W, ui.rotated ? H : H - 20, { fill: true, pixel: true });
  },
};
