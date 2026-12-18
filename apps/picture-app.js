// An App Store app whose only content is one picture (supplied by the project's owner), shown on white.
import { W, H, ui, fill } from '../ui.js';

export function pictureApp(path) {
  const img = new Image();
  img.src = new URL('../iphone-os/' + path, import.meta.url).href;
  return {
    draw() {
      fill('#fff');
      if (!img.complete || !img.naturalWidth) return;
      const top = 20, s = Math.min(W / img.naturalWidth, (H - top) / img.naturalHeight);
      const w = img.naturalWidth * s, h = img.naturalHeight * s;
      ui.ctx.drawImage(img, (W - w) / 2, top + (H - top - h) / 2, w, h);
    },
  };
}
