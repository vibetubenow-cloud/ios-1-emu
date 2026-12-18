// Full-screen YouTube player, turned sideways like the original iPhone: the video fills the screen in
// landscape, with the firmware's movie controls (MoviePlayerUI artwork) drawn over it.
// The video is YouTube's embed with its own controls off; our buttons drive it through the IFrame API.
import { ui, art, W, H, fill, text, rr, gradient, image, clockText, settings } from '../ui.js';
import { packedImage } from '../packs.js';
import { showWeb, webWindow } from '../webview.js';

const LW = H, LH = W;                       // landscape size: 480 x 320
const VIDEO_Y = 25, VIDEO_H = 270;          // 16:9 band across the middle
const MP = 'System/Library/Frameworks/MoviePlayerUI.framework/';
const img = {};
for (const n of ['MovieTransportBackground', 'play', 'pause', 'prevtrack', 'nexttrack', 'addbookmark', 'email', 'MusicVolumeKnob', 'VolumeBlueCap', 'VolumeBlueFill', 'VolumeWhiteMusicCap', 'VolumeWhiteMusicFill']) img[n] = packedImage(MP + n + '.png');
const bug = packedImage('Applications/YouTube.app/YouTubeBug.png');
const ready = im => im && im.complete && im.naturalWidth;

// Transport panel (314 x 93) and the controls inside it, in landscape coordinates.
const PX = (LW - 314) / 2, PY = LH - 93 - 10;
const BTN_Y = PY + 34, VOL_Y = PY + 68, VOL_X0 = PX + 40, VOL_X1 = PX + 274;
const BUTTONS = [['bookmark', PX + 36], ['prev', PX + 96], ['play', PX + 157], ['next', PX + 218], ['email', PX + 278]];
const BAR_H = 44, TRACK_X0 = 112, TRACK_X1 = 380, HIDE_MS = 4000;

let video = null, startedAt = 0, handlers = {}, playing = true, time = 0, duration = 0, volume = 1, controlsUntil = 0, sliding = null, lastListen = 0;

const fmt = s => { s = Math.max(0, Math.floor(s)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const lenSeconds = len => String(len || '').split(':').reduce((a, b) => a * 60 + (+b || 0), 0);
function command(func, args = []) { webWindow()?.postMessage(JSON.stringify({ event: 'command', func, args, id: 'iphone', channel: 'widget' }), '*'); }
addEventListener('message', e => {
  if (!video || e.source !== webWindow()) return;
  let m; try { m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
  const info = m?.info; if (!info) return;
  if (typeof info.currentTime === 'number') time = info.currentTime;
  if (info.duration) duration = info.duration;
  if (typeof info.playerState === 'number') playing = info.playerState === 1 || info.playerState === 3 || (info.playerState === -1 && playing);
  if (info.playerState === 0 && performance.now() - startedAt > 3000) { startedAt = performance.now(); handlers.next?.(); }   // finished: on to the next video
});

// Screen (portrait) point -> landscape point. The phone is turned with its Home button on the right.
const toLand = (x, y) => [y, W - x];
const showControls = () => { controlsUntil = performance.now() + HIDE_MS; };

export const player = {
  get open() { return !!video; },
  start(v, h) { video = v; startedAt = performance.now(); handlers = h; playing = true; time = 0; duration = lenSeconds(v[3]); lastListen = 0; showControls(); },
  stop() { video = null; sliding = null; },
  draw() {
    ui.landscape = true;
    const c = ui.ctx, now = performance.now();
    fill('#000');
    // Loading: the YouTube logo, sideways, until the video page shows over it.
    c.save(); c.translate(W, 0); c.rotate(Math.PI / 2);
    if (ready(bug)) c.drawImage(bug, LW / 2 - 70, LH / 2 - 26, 141, 52);
    c.restore();
    // Ask the player for time updates until it answers (it may still be loading).
    if (now - lastListen > 1000 && (!time || !playing)) { lastListen = now; webWindow()?.postMessage(JSON.stringify({ event: 'listening', id: 'iphone', channel: 'widget' }), '*'); }
    const url = 'https://www.youtube.com/embed/' + video[2] + '?autoplay=1&playsinline=1&controls=0&rel=0&modestbranding=1&iv_load_policy=3&fs=0&enablejsapi=1&origin='
      + encodeURIComponent(location.origin) + '&widget_referrer=' + encodeURIComponent(location.origin + '/');
    showWeb(url, W - VIDEO_Y - VIDEO_H, 0, VIDEO_H, H, { rotate: 90, input: false, background: '#000', overlay: drawControls });
  },
  tap(x, y) {
    const [lx, ly] = toLand(x, y);
    if (performance.now() > controlsUntil) { showControls(); return; }
    showControls();
    if (ly < 20 + BAR_H) {
      if (lx < 70 && ly > 20) { handlers.done?.(); return; }
      if (lx >= TRACK_X0 - 6 && lx <= TRACK_X1 + 6) seek(lx);
      return;
    }
    if (lx >= PX && lx <= PX + 314 && ly >= PY && ly <= PY + 93) {
      if (ly > VOL_Y - 14) { setVolume(lx); return; }
      const b = BUTTONS.find(([, bx]) => Math.abs(lx - bx) < 28);
      if (!b) return;
      if (b[0] === 'play') { playing = !playing; command(playing ? 'playVideo' : 'pauseVideo'); }
      else if (b[0] === 'prev') { time = 0; command('seekTo', [0, true]); }
      else if (b[0] === 'next') handlers.next?.();
      else if (b[0] === 'bookmark') handlers.bookmark?.();
      else if (b[0] === 'email') handlers.share?.();
      return;
    }
    controlsUntil = 0;   // tapping the picture hides the controls
  },
  press(x, y) {
    if (performance.now() > controlsUntil) return false;
    const [lx, ly] = toLand(x, y);
    if (ly > VOL_Y - 14 && ly < VOL_Y + 14 && lx >= VOL_X0 - 10 && lx <= VOL_X1 + 10) sliding = 'volume';
    else if (ly > 20 && ly < 20 + BAR_H && lx >= TRACK_X0 - 6 && lx <= TRACK_X1 + 6) sliding = 'track';
    else return false;
    player.move(x, y); return true;
  },
  move(x, y) {
    const [lx] = toLand(x, y); showControls();
    if (sliding === 'volume') setVolume(lx); else if (sliding === 'track') seek(lx);
  },
};
function seek(lx) {
  if (!duration) return;
  time = Math.max(0, Math.min(1, (lx - TRACK_X0) / (TRACK_X1 - TRACK_X0))) * duration;
  command('seekTo', [time, true]);
}
function setVolume(lx) {
  volume = Math.max(0, Math.min(1, (lx - VOL_X0) / (VOL_X1 - VOL_X0)));
  command('setVolume', [Math.round(volume * 100)]); if (volume > 0) command('unMute');
}

function drawControls(c) {
  if (performance.now() > controlsUntil && !sliding) return;
  c.save(); c.translate(W, 0); c.rotate(Math.PI / 2);
  // status bar
  fill('rgba(0,0,0,.55)', 0, 0, LW, 20);
  if (settings.airplane) image('airplane', 3, 0, 16, 20); else { image('bars', 2, 0, 19, 20); image('carrier', 22, 0, 31, 20); }
  text(clockText(), LW / 2, 10, 12, '#fff', 'center', '700');
  image('battery', LW - 23, 0, 21, 20);
  const level = Math.max(0, Math.min(1, ui.batteryLevel));
  if (art.batteryFill) c.drawImage(level <= .2 && art.batteryLow ? art.batteryLow : art.batteryFill, LW - 21, 5, Math.max(1, Math.round(15 * level)), 7);
  // top bar: Done, elapsed, scrubber, remaining
  fill(gradient(20, 20 + BAR_H, [[0, 'rgba(70,70,70,.8)'], [.5, 'rgba(35,35,35,.8)'], [.51, 'rgba(15,15,15,.8)'], [1, 'rgba(5,5,5,.8)']]), 0, 20, LW, BAR_H);
  rr(8, 27, 52, 30, 5, gradient(27, 57, [[0, '#6f9cf3'], [.5, '#3874e4'], [1, '#2a62d6']]), 'rgba(0,0,0,.8)');
  text('Done', 34, 42.5, 13, '#fff', 'center', '700');
  const dur = duration || 0, t = Math.min(time, dur || time);
  text(fmt(t), TRACK_X0 - 10, 42, 12, '#fff', 'right', '700');
  text('-' + fmt(dur - t), TRACK_X1 + 10, 42, 12, '#fff', 'left', '700');
  rr(TRACK_X0, 40, TRACK_X1 - TRACK_X0, 4, 2, 'rgba(255,255,255,.25)', 'rgba(255,255,255,.7)');
  const kx = TRACK_X0 + (dur ? t / dur : 0) * (TRACK_X1 - TRACK_X0);
  rr(TRACK_X0, 40, Math.max(0, kx - TRACK_X0), 4, 2, '#fff');
  c.beginPath(); c.arc(kx, 42, 6, 0, Math.PI * 2); c.fillStyle = gradient(36, 48, [[0, '#fff'], [1, '#b9b9b9']]); c.fill();
  // transport panel
  if (ready(img.MovieTransportBackground)) c.drawImage(img.MovieTransportBackground, PX, PY);
  else rr(PX, PY, 314, 93, 10, 'rgba(30,30,30,.8)', 'rgba(255,255,255,.4)');
  for (const [name, bx] of BUTTONS) {
    const im = img[name === 'bookmark' ? 'addbookmark' : name === 'prev' ? 'prevtrack' : name === 'next' ? 'nexttrack' : name === 'play' ? (playing ? 'pause' : 'play') : 'email'];
    if (ready(im)) c.drawImage(im, Math.round(bx - im.naturalWidth / 2), Math.round(BTN_Y - im.naturalHeight / 2));
  }
  // volume: blue on the left of the knob, white on the right
  const vx = VOL_X0 + volume * (VOL_X1 - VOL_X0), vy = VOL_Y - 4.5;
  if (ready(img.VolumeBlueFill) && ready(img.VolumeWhiteMusicFill)) {
    c.drawImage(img.VolumeBlueCap, VOL_X0 - 5, vy); c.drawImage(img.VolumeBlueFill, VOL_X0, vy, vx - VOL_X0, 9);
    c.drawImage(img.VolumeWhiteMusicFill, vx, vy, VOL_X1 - vx, 9);
    c.save(); c.translate(VOL_X1 + 5, vy); c.scale(-1, 1); c.drawImage(img.VolumeWhiteMusicCap, 0, 0); c.restore();
  }
  if (ready(img.MusicVolumeKnob)) c.drawImage(img.MusicVolumeKnob, Math.round(vx - 11), Math.round(VOL_Y - 12));
  c.restore();
}
