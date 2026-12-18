// An in-screen web page (iframe) laid over part of the iPhone screen, so Safari, YouTube and
// Maps show pages inside the phone instead of opening a new tab.
// Apps call showWeb(url, x, y, w, h) from their draw() (screen coordinates, 320x480) each frame;
// the core calls commitWeb() after drawing. Anything that doesn't ask for it this frame hides it
// (and unloads it, so videos stop when you leave).
// Options: rotate (degrees; x/y/w/h is then the box on the portrait screen the turned page fills),
// input: false (taps go to the screen instead of the page), overlay(ctx) (draws above the page,
// in screen coordinates, e.g. video controls), pixel: true (the page is laid out at the phone's own
// 320x480 pixels and scaled up, so it matches the screen's resolution).
import { W, H, ui } from './ui.js';

const frame = document.createElement('iframe');
frame.className = 'webview';
frame.setAttribute('allow', 'autoplay; encrypted-media; fullscreen; picture-in-picture');
frame.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
frame.style.display = 'none';
document.body.appendChild(frame);
const overlay = document.createElement('canvas');
overlay.className = 'webview-overlay';
overlay.width = W * 2; overlay.height = H * 2;
overlay.style.display = 'none';
document.body.appendChild(overlay);
const octx = overlay.getContext('2d');
export const webWindow = () => frame.contentWindow;

let want = null, shownUrl = '', loadedUrl = '';
// The page stays invisible until it has loaded, so the app's own loading screen shows meanwhile.
frame.addEventListener('load', () => { if (shownUrl && frame.src !== 'about:blank') { loadedUrl = shownUrl; frame.style.visibility = 'visible'; } });
export function showWeb(url, x, y, w, h, opts = {}) { want = { url, x, y, w, h, ...opts }; }
export const webLoaded = url => loadedUrl === url;

export function commitWeb(canvas, allowed) {
  const req = allowed ? want : null; want = null;
  if (!req) {
    overlay.style.display = 'none';
    if (shownUrl) { frame.style.display = 'none'; frame.src = 'about:blank'; shownUrl = loadedUrl = ''; }
    return;
  }
  if (req.url !== shownUrl) { frame.style.visibility = 'hidden'; loadedUrl = ''; frame.src = req.url; shownUrl = req.url; }
  const r = canvas.getBoundingClientRect(), kx = r.width / W, ky = r.height / H;
  const s = frame.style;
  s.display = 'block';
  if (ui.rotated && req.fill) {   // the phone is turned sideways: the page fills the turned screen, upright
    const k = req.pixel ? r.width / H : 1;
    Object.assign(s, { left: r.left + 'px', top: r.top + 'px', width: r.width / k + 'px', height: r.height / k + 'px', transformOrigin: '0 0', transform: k !== 1 ? 'scale(' + k + ')' : '', pointerEvents: '', background: req.background || '' });
    overlay.style.display = 'none';
    return;
  }
  if (req.pixel) {   // laid out in phone pixels, scaled up to the screen
    Object.assign(s, { left: r.left + req.x * kx + 'px', top: r.top + req.y * ky + 'px', width: req.w + 'px', height: req.h + 'px', transformOrigin: '0 0', transform: 'scale(' + kx + ',' + ky + ')', pointerEvents: req.input === false ? 'none' : '', background: req.background || '' });
    overlay.style.display = 'none';
    return;
  }
  const turned = req.rotate && req.rotate % 180 !== 0;
  const ew = (turned ? req.h * ky : req.w * kx), eh = (turned ? req.w * kx : req.h * ky);
  const cx = r.left + (req.x + req.w / 2) * kx, cy = r.top + (req.y + req.h / 2) * ky;
  s.left = (cx - ew / 2) + 'px'; s.top = (cy - eh / 2) + 'px';
  s.width = ew + 'px'; s.height = eh + 'px';
  s.transformOrigin = '';
  s.transform = req.rotate ? 'rotate(' + req.rotate + 'deg)' : '';
  s.pointerEvents = req.input === false ? 'none' : '';
  s.background = req.background || '';
  if (req.overlay) {
    const o = overlay.style;
    o.display = 'block'; o.left = r.left + 'px'; o.top = r.top + 'px'; o.width = r.width + 'px'; o.height = r.height + 'px';
    o.filter = canvas.style.filter;
    octx.setTransform(1, 0, 0, 1, 0, 0); octx.clearRect(0, 0, overlay.width, overlay.height); octx.setTransform(2, 0, 0, 2, 0, 0);
    const prev = ui.ctx; ui.ctx = octx;
    try { req.overlay(octx); } finally { ui.ctx = prev; }
  } else overlay.style.display = 'none';
}
