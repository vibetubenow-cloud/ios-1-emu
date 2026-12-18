// iPhone OS 1.0 simulator core: startup, lock screen, Home Screen, app switching and input.
import { ui, art, W, H, base, settings, playSound, showAlert, load, save, text, image, fill, statusBar, drawAlert, alertTap, font } from './ui.js';
import { createLockScreen } from './lockscreen.js';
import { createPowerMenu, drawSpinner } from './power.js';
import { drawSheet, sheetTap } from './sheet.js';
import { createPasscodePad } from './passcode.js';
import { recoveredImage } from './ui.js';
import { commitWeb } from './webview.js';
import { hasAccount, drawAccountSetup, accountTap, accountKey, onSignOut } from './account.js';
import messages from './apps/messages.js';
import notes from './apps/notes.js';
import settingsApp, { wallpapers } from './apps/settings.js';
import clock, { clockTick } from './apps/clock.js';
import calendar from './apps/calendar.js';
import camera, { setOpenPhotos } from './apps/camera.js';
import photos, { setWallpapers } from './apps/photos.js';
import mail from './apps/mail.js';
import safari from './apps/safari.js';
import ipod from './apps/ipod.js';
import phone from './apps/phone.js';
import calculator from './apps/calculator.js';
import { stocks, weather } from './apps/more-apps.js';
import { maps } from './apps/maps.js';
import { youtube } from './apps/youtube.js';
import appStore from './apps/appstore.js';
import cydia from './apps/cydia.js';
import theApp from './apps/the.js';
import cookieClicker from './apps/cookie-clicker.js';
import talkingTom from './apps/talking-tom.js';
import hatsuneMiku from './apps/hatsune-miku.js';
import bartSimpson from './apps/bart-simpson.js';
import baldisBasics from './apps/baldis-basics.js';
import stickmanApp from './apps/stickman.js';
import roblox from './apps/roblox.js';
import { stickmanFrame, stickmanHides } from './stickman.js';
import { installedApps } from './apps/installed.js';

const screenCanvas = document.createElement('canvas');
screenCanvas.width = W * 2; screenCanvas.height = H * 2;
const ctx = screenCanvas.getContext('2d'); ctx.scale(2, 2);
ui.ctx = ctx;
// Offscreen layers for the open/close zoom: the opening app is drawn live into appLayer,
// the closing app is a snapshot of the last frame.
const appLayer = document.createElement('canvas'), appCtx = appLayer.getContext('2d');
const snapLayer = document.createElement('canvas'), snapCtx = snapLayer.getContext('2d');

const paths = {
  Text: 'icons/text.png', Calendar: 'icons/calendar.png', Photos: 'icons/photos.png', Camera: 'icons/camera.png',
  YouTube: 'icons/youtube.png', Stocks: 'icons/stocks.png', Maps: 'icons/maps.png', Weather: 'icons/weather.png',
  Clock: 'icons/clock.png', Calculator: 'icons/calculator.png', Notes: 'icons/notes.png', Settings: 'icons/settings.png', 'App Store': 'icons/appstore.png', Cydia: 'icons/cydia.png', The: 'icons/the.png', 'Cookie Clicker': 'icons/cookieclicker.png', 'Talking Tom Cat': 'icons/talkingtom.png', 'Hatsune Miku': 'icons/hatsunemiku.png', 'Bart Simpson': 'icons/bartsimpson.png', "Baldi's Basics": 'icons/baldisbasics.png', Stickman: 'icons/stickman.png', Roblox: 'icons/roblox.png',
  Phone: 'icons/phone.png', Mail: 'icons/mail.png', Safari: 'icons/safari.png', iPod: 'icons/ipod.png',
  dock: 'ui/dock.png', bars: 'ui/status/bars.png', wifi: 'ui/status/wifi.png', battery: 'ui/status/battery.png', batteryFill: 'ui/status/battery-fill.png', batteryLow: 'ui/status/battery-low.png', batteryCharging: 'boot/fso_batterycharging.png', batteryCharged: 'boot/fso_batterycharged.png', carrier: 'ui/status/att.png', airplane: 'ui/status/airplane.png', statusBg: 'ui/status/bg.png',
  calcFace: 'ui/calculator-background.png', phonePad: 'ui/phone-keypad.png', phonePadPressed: 'ui/phone-keypad-pressed.png', phoneDelete: 'ui/phone-delete.png',
  kbLetters: 'ui/kb/letters.png', kbLettersBlank: 'ui/kb/letters-blank.png', kbNumbers: 'ui/kb/numbers.png', kbSymbols: 'ui/kb/symbols.png',
  applelogo: 'boot/applelogo.png', lockBar: 'ui/lock/bar.png', lockKnob: 'ui/lock/knob.png', knobRed: 'ui/lock/knob-red.png', lockIcon: 'ui/lock/lockicon.png', wallLock: 'wallpapers/lock.jpg',
};
const wallpaperIds = ['01', '02', '03', '05', '06', '07', '08', '09', '10', '11', '13', '14', '16', '17', '18', '19', '20', '21', '22'];
for (const id of wallpaperIds) paths['wall' + id] = 'wallpapers/' + id + '.png';
for (let i = 1; i <= 17; i++) paths['batteryframe' + i] = 'boot/batterybg_' + i + '.png';

function loadImage(name, path) {
  return new Promise(resolve => { const im = new Image(); im.onload = () => { art[name] = im; resolve(); }; im.onerror = () => resolve(); im.src = base + path; });
}
const APPS = {
  Text: messages, Calendar: calendar, Photos: photos, Camera: camera, YouTube: youtube, Stocks: stocks, Maps: maps, Weather: weather,
  Clock: clock, Calculator: calculator, Notes: notes, Settings: settingsApp, Phone: phone, Mail: mail, Safari: safari, iPod: ipod, 'App Store': appStore, Cydia: cydia, The: theApp, 'Cookie Clicker': cookieClicker, 'Talking Tom Cat': talkingTom, 'Hatsune Miku': hatsuneMiku, 'Bart Simpson': bartSimpson, "Baldi's Basics": baldisBasics, Stickman: stickmanApp, Roblox: roblox,
};
const HOME = ['Text', 'Calendar', 'Photos', 'Camera', 'YouTube', 'Stocks', 'Maps', 'Weather', 'Clock', 'Calculator', 'Notes', 'Settings', 'App Store'];
// System apps, then anything installed from the App Store.
const homeApps = () => [...HOME, ...installedApps()];
const DOCK = ['Phone', 'Mail', 'Safari', 'iPod'];
// Home Screen pages: 16 icons each; swipe sideways (or tap the dots) to move between them.
const PER_PAGE = 16;
const pageCount = () => Math.max(1, Math.ceil(homeApps().length / PER_PAGE));
let page = 0, pageX = 0, pageDrag = 0, lastPageTick = 0;   // pageX: where the view sits, in px (page * W when settled)
function setPage(p) { page = Math.max(0, Math.min(pageCount() - 1, p)); }
function pageTick(now) {
  const dt = Math.min(.05, (now - (lastPageTick || now)) / 1000); lastPageTick = now;
  if (page > pageCount() - 1) page = pageCount() - 1;
  pageX += (page * W - pageX) * Math.min(1, dt * 14);
  if (Math.abs(page * W - pageX) < .3) pageX = page * W;
}
const viewX = () => pageX - pageDrag;

// Load what startup, lock and Home need first; the rest streams in.
const first = ['applelogo', 'lockBar', 'lockKnob', 'lockIcon', 'wallLock', 'wall02', 'dock', 'bars', 'wifi', 'battery', 'batteryFill', 'batteryLow', 'batteryCharging', 'batteryCharged', 'carrier', 'airplane', 'statusBg', ...HOME, 'Cydia', 'The', 'Cookie Clicker', 'Talking Tom Cat', 'Hatsune Miku', 'Bart Simpson', "Baldi's Basics", 'Stickman', 'Roblox', ...DOCK];
await Promise.all(first.map(n => loadImage(n, paths[n])));
Promise.all(Object.keys(paths).filter(n => !first.includes(n)).map(n => loadImage(n, paths[n])));

const walls = wallpapers(wallpaperIds);
setWallpapers(wallpaperIds);
setOpenPhotos(() => launch('Photos', 'roll'));

let active = null, booting = !window.websim?.screenshotMode, bootTimer = null, charging = false, batteryFrame = 1, chargeTimer = null;
// Simulated battery: a full charge lasts 2 hours of use, and 1 hour on the charger fills it from empty.
const HOUR = 3600e3;
let batteryLevel = ui.batteryLevel = Math.min(1, Math.max(0, load('battery', 1))), plugged = ui.plugged = !!load('plugged', false), lastBatteryTick = performance.now(), lastBatterySave = 0, lowWarned = batteryLevel <= .2 ? (batteryLevel <= .1 ? 2 : 1) : 0, emptyUntil = 0;
ui.locked = true;
const lock = createLockScreen({
  ctx, W, art,
  onUnlock() {
    // Passcode Lock: ask for it, unless "Require Passcode: After 1 minute" and the screen locked less than a minute ago.
    const grace = settings.passcodeGrace === 60 && performance.now() - lockedAt < 60e3;
    if (settings.passcode && !grace) {
      gate = createPasscodePad({
        style: 'lock', title: 'Enter Passcode',
        onCode: code => { if (code !== settings.passcode) return 'Wrong Passcode'; gate = null; finishUnlock(); },
        onCancel: () => { gate = null; lock.reset(); },
      });
      return;
    }
    finishUnlock();
  },
  getWallpaper: () => walls.lockImage(),
  getBatteryLevel: () => batteryLevel,
});
function batteryTick(now) {
  const dt = Math.min(5000, now - lastBatteryTick); lastBatteryTick = now;
  if (plugged) batteryLevel = Math.min(1, batteryLevel + dt / HOUR);
  else if (power === 'on' || power === 'menu') batteryLevel = Math.max(0, batteryLevel - dt / (2 * HOUR));
  ui.batteryLevel = batteryLevel;
  if (plugged && batteryLevel > .2) lowWarned = 0;
  if (!plugged && power === 'on' && !booting) {
    if (batteryLevel <= 0) { powerOff(); return; }
    const want = batteryLevel <= .1 ? 2 : batteryLevel <= .2 ? 1 : 0;
    if (want > lowWarned) { lowWarned = want; if (!ui.alert) showAlert('Low Battery', (want === 2 ? '10' : '20') + '% of battery remaining', ['OK']); }
  }
  if (now - lastBatterySave > 3000) { lastBatterySave = now; save('battery', batteryLevel); }
}
addEventListener('pagehide', () => save('battery', batteryLevel));

const ANIM_MS = 380, UNLOCK_MS = 520;
// Until an Apple account is created (once), the setup screen replaces the lock screen.
onSignOut(() => { active = null; anim = null; ui.locked = true; lock.reset(); });
const needsAccount = () => !hasAccount() && !window.websim?.screenshotMode;
let unlockAt = -1e9, gate = null, lockedAt = -1e9, lastActivity = performance.now();
function finishUnlock() { ui.locked = false; unlockAt = performance.now(); if (settings.lockSounds) playSound('unlock'); }
for (const ev of ['pointerdown', 'keydown', 'wheel']) addEventListener(ev, () => { lastActivity = performance.now(); }, { capture: true, passive: true });
// Auto-Lock (Settings › General): the screen sleeps after the chosen idle time, unless the open app keeps it awake (video).
function autoLockTick(now) {
  if (power !== 'on' || booting || charging || ui.alert || ui.sheet || needsAccount() || !(settings.autoLock > 0)) { if (power !== 'on') lastActivity = now; return; }
  if (active && APPS[active].keepAwake?.()) { lastActivity = now; return; }
  if (now - lastActivity > settings.autoLock * 1000) sleep();
}
let anim = null;            // { type: 'open' | 'close', start }
let power = 'on', powerAt = 0, wakeAt = 0, shutdownTimer = null;   // 'on' | 'sleep' | 'menu' | 'shutting' | 'off'
const ease = t => 1 - Math.pow(1 - t, 3);

function launch(name, arg) {
  if (active && APPS[active]) APPS[active].close?.();
  active = name; APPS[name].open?.(arg);
  anim = { type: 'open', start: performance.now() };
}
ui.launch = (name, arg) => { if (APPS[name] && power === 'on' && !ui.locked) { ui.sheet = null; launch(name, arg); } };
function goHome() {
  if (power === 'sleep') { wake(); return; }
  if (ui.sheet) { ui.sheet = null; return; }
  if (gate) { gate = null; lock.reset(); return; }
  if (power === 'menu') { power = 'on'; return; }
  if (power !== 'on') return;
  if (booting) { booting = false; clearTimeout(bootTimer); return; }
  if (charging) { stopCharging(); return; }
  if (!ui.locked && !ui.alert && !active) { setPage(0); return; }   // Home on the Home Screen: back to the first page
  if (ui.locked || ui.alert || !active) return;
  snapCtx.setTransform(1, 0, 0, 1, 0, 0); snapCtx.clearRect(0, 0, snapLayer.width, snapLayer.height); snapCtx.drawImage(screenCanvas, 0, 0);
  APPS[active].close?.();
  active = null;
  anim = { type: 'close', start: performance.now() };
}

// ---------- power: sleep / wake / power off / boot ----------
const powerMenu = createPowerMenu({ onPowerOff: powerOff, onCancel: () => { power = 'on'; } });
function sleep() {
  if (settings.lockSounds) playSound('lock');
  if (active === 'Camera') { APPS.Camera.close(); active = null; }
  power = 'sleep'; powerAt = performance.now(); anim = null; gate = null; ui.sheet = null;
  if (!ui.locked) lockedAt = performance.now();
}
function wake() {
  power = 'on'; wakeAt = performance.now();
  ui.locked = true; lock.reset(); stopCharging();
}
function powerOff() {
  power = 'shutting'; powerAt = performance.now();
  if (active) APPS[active].close?.();
  active = null; anim = null; ui.alert = null; ui.sheet = null; gate = null; stopCharging();
  clearTimeout(shutdownTimer); shutdownTimer = setTimeout(() => { power = 'off'; }, 2200);
}
function boot() {
  power = 'on'; booting = true; ui.locked = true; lock.reset(); active = null; anim = null; wakeAt = 0;
  clearTimeout(bootTimer); bootTimer = setTimeout(() => { booting = false; }, 2600);
}
function tryBoot() { if (batteryLevel < .01) { emptyUntil = performance.now() + 2000; return; } boot(); }
function powerShortPress() {
  if (power === 'off') tryBoot();
  else if (power === 'sleep') wake();
  else if (power === 'menu') power = 'on';
  else if (power === 'on' && !booting) sleep();
}
function powerLongPress() {
  if (power === 'on' && !booting) { power = 'menu'; powerMenu.open(); }
  else if (power === 'off') tryBoot();
}
const levelFrame = () => Math.max(1, Math.min(17, Math.round(batteryLevel * 16) + 1));
// The big charging battery: fills from the current level to full, over and over (solid once full).
function startCharging() {
  charging = true; batteryFrame = levelFrame(); clearInterval(chargeTimer);
  chargeTimer = setInterval(() => { batteryFrame = batteryLevel >= .995 ? 17 : batteryFrame >= 17 ? levelFrame() : batteryFrame + 1; }, 180);
}
function stopCharging() { charging = false; clearInterval(chargeTimer); }
function syncCharge() { ui.plugged = plugged; save('plugged', plugged); document.getElementById('chargeButton')?.classList.toggle('on', plugged); }
function toggleCharger() {
  plugged = !plugged; syncCharge();
  if (power === 'off' || power === 'shutting') return;
  if (power === 'sleep') { if (plugged) { wake(); startCharging(); } return; }
  if (plugged) { if (settings.lockSounds) playSound('lock'); if (!booting && (ui.locked || !active)) startCharging(); }
  else stopCharging();
}

// ---------- drawing ----------
function drawIcon(name, x, y, size = 58) {
  if (stickmanHides(name)) return;   // the stickman has it (holding, thrown, or he's inside)
  image(name, x, y, size, size);
  const badge = APPS[name]?.badge?.();
  if (badge) drawBadge(x + size + 4, y - 6, String(badge));
  if (name === 'Calendar') {
    const d = new Date();
    text(d.toLocaleDateString('en-US', { weekday: 'long' }), x + size / 2, y + size * .14, 8, '#fff', 'center', '700');
    text(String(d.getDate()), x + size / 2, y + size * .62, 26, '#292929', 'center', '700');
  }
}
// Red SpringBoard badge (the firmware's SBBadgeBG, stretched for long numbers), its right edge at rx.
function drawBadge(rx, y, label) {
  ctx.save(); ctx.font = font(15, '700'); const tw = ctx.measureText(label).width; ctx.restore();
  const w = Math.max(29, Math.ceil(tw) + 17), x = rx - w, im = recoveredImage('System/Library/CoreServices/SpringBoard.app/SBBadgeBG.png');
  if (im) { ctx.drawImage(im, 0, 0, 14, 30, x, y, 14, 30); ctx.drawImage(im, 14, 0, 1, 30, x + 14, y, w - 28, 30); ctx.drawImage(im, 15, 0, 14, 30, x + w - 14, y, 14, 30); }
  else { ctx.beginPath(); ctx.roundRect(x + 2, y + 2, w - 4, 24, 12); ctx.fillStyle = '#d81e17'; ctx.fill(); }
  text(label, x + w / 2, y + 14, 15, '#fff', 'center', '700');
}
// spread 0 = icons in place; 1 = icons flown out to the edges (as when an app opens)
function drawHome(spread = 0) {
  const bg = walls.homeImage();
  if (bg) ctx.drawImage(bg, 0, 0, W, H); else fill('#000');
  ctx.save(); ctx.globalAlpha = 1 - spread;
  const vx = viewX();
  homeApps().forEach((n, i) => {
    const p = Math.floor(i / PER_PAGE), k = i % PER_PAGE;
    let x = 10 + (k % 4) * 77 + p * W - vx, y = 30 + Math.floor(k / 4) * 88;
    if (x < -70 || x > W + 10) return;
    x += (x + 29 - 160) * spread * 1.4; y += (y + 29 - 240) * spread * 1.4;
    drawIcon(n, x, y);
    if (stickmanHides(n)) return;
    ctx.save(); ctx.font = font(11); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(0,0,0,.82)'; ctx.strokeText(n, x + 29, y + 68); ctx.fillStyle = '#fff'; ctx.fillText(n, x + 29, y + 68); ctx.restore();
  });
  const n = pageCount();
  if (n > 1) for (let i = 0; i < n; i++) {   // page dots, just above the dock
    ctx.beginPath(); ctx.arc(160 + (i - (n - 1) / 2) * 16, 380, 3.5, 0, Math.PI * 2);
    ctx.fillStyle = i === page ? '#fff' : 'rgba(255,255,255,.38)'; ctx.fill();
  }
  const dy = 91 * spread;
  image('dock', 0, 389 + dy, 320, 91);
  DOCK.forEach((n, i) => drawIcon(n, 8 + i * 78, 398 + dy, 60));
  ctx.restore();
}
function drawAnim(now) {
  const t = Math.min(1, (now - anim.start) / ANIM_MS), e = ease(t);
  if (anim.type === 'open') {
    drawHome(e);
    appCtx.save(); appCtx.setTransform(1, 0, 0, 1, 0, 0); appCtx.clearRect(0, 0, appLayer.width, appLayer.height); appCtx.restore();
    ui.ctx = appCtx; try { APPS[active].draw(); } finally { ui.ctx = ctx; }
    const sc = .1 + .9 * e;
    ctx.save(); ctx.globalAlpha = Math.min(1, e * 1.4);
    ctx.drawImage(appLayer, 0, 0, appLayer.width, appLayer.height, 160 - W * sc / 2, 240 - H * sc / 2, W * sc, H * sc); ctx.restore();
  } else {
    drawHome(1 - e);
    const sc = 1 - .9 * e;
    ctx.save(); ctx.globalAlpha = 1 - e;
    ctx.drawImage(snapLayer, 0, 0, snapLayer.width, snapLayer.height, 160 - W * sc / 2, 240 - H * sc / 2, W * sc, H * sc); ctx.restore();
  }
  if (t >= 1) anim = null;
}
function render() {
  const now = performance.now();
  ui.landscape = false;   // an app turned sideways (the YouTube player) sets this again while it draws
  if (power === 'off') { fill('#000'); if (now < emptyUntil) image('batteryframe1', 28, 175, 264, 129); return; }
  if (power === 'shutting') {
    fill('#000'); drawSpinner(160, 240, 16);
    const t = (now - powerAt) / 2200; if (t > .8) fill('rgba(0,0,0,' + Math.min(1, (t - .8) / .2) + ')');
    return;
  }
  if (power === 'sleep' && now - powerAt > 260) { fill('#000'); return; }
  if (booting) { fill('#000'); image('applelogo', 124.5, 198, 71, 84); }
  else if (charging) { fill('#000'); image('batteryframe' + batteryFrame, 28, 175, 264, 129); }
  else {
    if (needsAccount()) drawAccountSetup();
    else if (gate) gate.draw();
    else if (ui.locked) lock.draw();
    else if (now - unlockAt < UNLOCK_MS) {   // unlock: bars slide off, wallpaper fades, icons fly in from the edges
      const e = ease((now - unlockAt) / UNLOCK_MS);
      if (active) APPS[active].draw(); else drawHome(1 - e);
      lock.draw(now, e);
    }
    else if (anim) drawAnim(now);
    else if (active) APPS[active].draw();
    else drawHome();
    if (!ui.landscape) statusBar();
    drawSheet();
    drawAlert();
    if (power === 'menu') powerMenu.draw(now);
  }
  if (power === 'sleep') fill('rgba(0,0,0,' + Math.min(1, (now - powerAt) / 250) + ')');      // screen turning off
  else if (now - wakeAt < 250) fill('rgba(0,0,0,' + (1 - (now - wakeAt) / 250) + ')');          // screen turning on
}
// Rotation: the sidebar button turns the phone sideways; apps that support landscape (landscape: true)
// then fill the turned screen, the rest stay upright.
let wantLandscape = !!load('landscape', false), rotated = false;
function syncRotation() {
  const r = wantLandscape && power === 'on' && !booting && !charging && !ui.locked && !ui.alert && !anim && !!active && !!APPS[active]?.landscape;
  if (r === rotated) return;
  rotated = ui.rotated = r;
  fitResolution();
}
function toggleRotation() {
  wantLandscape = !wantLandscape; save('landscape', wantLandscape);
  document.getElementById('rotateButton')?.classList.toggle('on', wantLandscape);
}
let lastBrightness = -1;
function frame() {
  syncRotation();
  try { batteryTick(performance.now()); autoLockTick(performance.now()); clockTick(); pageTick(performance.now()); render(); } catch (err) { console.error(err); }
  // An app's in-screen web page shows only while that app is fully on screen and nothing covers it.
  commitWeb(screenCanvas, power === 'on' && !booting && !charging && !ui.locked && !ui.alert && !anim && !!active && performance.now() - unlockAt >= UNLOCK_MS);
  const manVisible = power === 'on' && !booting && !charging && !ui.locked && !needsAccount() && performance.now() - unlockAt >= UNLOCK_MS;
  stickmanFrame(screenCanvas, manVisible, { home: manVisible && !active && !anim, icons: iconLayout() });
  if (settings.brightness !== lastBrightness) { lastBrightness = settings.brightness; screenCanvas.style.filter = settings.brightness < 1 ? 'brightness(' + settings.brightness + ')' : ''; }
  requestAnimationFrame(frame);
}

// Where each Home Screen and dock icon sits (row -1 = dock), for the stickman.
function iconLayout() {
  const settled = pageDrag === 0 && pageX === page * W;   // mid-swipe, he only has the dock
  const icons = settled ? homeApps().slice(page * PER_PAGE, (page + 1) * PER_PAGE).map((name, i) => ({ name, x: 10 + (i % 4) * 77, y: 30 + Math.floor(i / 4) * 88, s: 58, row: Math.floor(i / 4) })) : [];
  DOCK.forEach((name, i) => icons.push({ name, x: 8 + i * 78, y: 398, s: 60, row: -1 }));
  return icons;
}

// ---------- input ----------
function homeTap(x, y) {
  if (y < 20 && x > 290) { toggleCharger(); return; }
  if (y >= 389) { const n = DOCK[Math.floor(x / 80)]; if (n) launch(n); return; }
  if (y >= 370 && pageCount() > 1) { setPage(page + (x < 160 ? -1 : 1)); return; }   // tap beside the dots
  const col = Math.floor((x - 10) / 77), row = Math.floor((y - 30) / 88), n = homeApps()[page * PER_PAGE + row * 4 + col];
  if (col >= 0 && col < 4 && row >= 0 && row < 4 && n) launch(n);
}
function screenTap(x, y) {
  if (power === 'menu') { powerMenu.tap(x, y); return; }
  if (power !== 'on') return;
  if (booting) { clearTimeout(bootTimer); booting = false; return; }
  if (charging) { stopCharging(); return; }
  if (ui.alert) { alertTap(x, y); return; }
  if (sheetTap(x, y)) return;
  if (needsAccount()) { accountTap(x, y); return; }
  if (gate) { gate.tap(x, y); return; }
  if (ui.locked) return;
  if (!active) homeTap(x, y); else APPS[active].tap?.(x, y);
}
function toScreen(e) {
  const r = screenCanvas.getBoundingClientRect(), u = (e.clientX - r.left) / r.width, v = (e.clientY - r.top) / r.height;
  return rotated ? [(1 - v) * W, u * H] : [u * W, v * H];   // turned a quarter left when rotated
}

function mount() {
  screenCanvas.className = 'fullscreen-screen';
  document.querySelector('#stage').replaceChildren(screenCanvas);
  let press = null;
  screenCanvas.addEventListener('pointerdown', e => {
    const [x, y] = toScreen(e);
    press = { x, y, lastY: y, moved: false, lock: false, captured: false, power: false };
    screenCanvas.setPointerCapture(e.pointerId);
    if (power === 'menu') press.power = powerMenu.down(x, y);
    else if (power !== 'on') return;
    else if (ui.locked && !gate && !booting && !charging && !ui.alert && !needsAccount()) press.lock = lock.down(x, y);
    else if (active && !ui.alert && !ui.sheet && !booting && !charging) press.captured = !!APPS[active].press?.(x, y);
  });
  screenCanvas.addEventListener('pointermove', e => {
    if (!press) return;
    const [x, y] = toScreen(e);
    if (Math.abs(x - press.x) > 8 || Math.abs(y - press.y) > 8) press.moved = true;
    if (press.power) powerMenu.move(x);
    else if (power !== 'on') return;
    else if (press.lock) lock.move(x);
    else if (press.captured) APPS[active]?.move?.(x, y);
    else if (press.moved && active && !ui.alert) APPS[active].drag?.(y - press.lastY);
    else if (press.moved && !active && !anim && !ui.locked && !ui.alert && !needsAccount() && !booting && !charging) {
      let d = x - press.x;
      if ((page === 0 && d > 0) || (page === pageCount() - 1 && d < 0)) d *= .35;   // rubber band at the ends
      pageDrag = d;
    }
    press.lastY = y;
  });
  screenCanvas.addEventListener('pointercancel', () => { if (press?.lock) lock.up(); if (press?.captured) APPS[active]?.release?.(); press = null; pageX -= pageDrag; pageDrag = 0; });
  screenCanvas.addEventListener('pointerup', e => {
    if (!press) return;
    const p = press; press = null;
    if (p.captured) APPS[active]?.release?.();
    if (pageDrag) {   // finish a Home Screen swipe
      const d = pageDrag; pageX -= d; pageDrag = 0;
      if (Math.abs(d) > 50) setPage(page + (d < 0 ? 1 : -1));
      return;
    }
    if (p.power) { powerMenu.up(); return; }
    if (p.lock) { lock.up(); return; }
    const [x, y] = toScreen(e);
    if (power === 'menu') { if (!p.moved) powerMenu.tap(x, y); return; }
    if (p.y > H * .9 && p.y - y > 45) { goHome(); return; } // swipe up from the bottom edge = Home button
    if (p.moved) return; // it was a scroll / pan, not a tap
    screenTap(x, y);
  });
}

window.addEventListener('keydown', e => {
  if (e.key === 'Escape' || e.key === 'Home') { goHome(); return; }
  if (power !== 'on') return;
  if (ui.alert) {
    if (e.key === 'Enter') { const a = ui.alert; ui.alert = null; a.onDone?.(a.buttons[a.buttons.length - 1], a.buttons.length - 1); e.preventDefault(); }
    return;
  }
  if (ui.sheet) { if (e.key === 'Enter') { const sh = ui.sheet; ui.sheet = null; sh.onDone?.(null); } return; }
  if (!booting && !charging && needsAccount()) { if (accountKey(e) !== null) e.preventDefault(); return; }
  if (gate) { if (gate.key(e)) e.preventDefault(); return; }
  if (booting || charging || ui.locked || !active || e.ctrlKey || e.metaKey || e.altKey) return;
  if (APPS[active].key?.(e)) e.preventDefault();
});
window.addEventListener('keyup', e => {
  if (power === 'on' && active && APPS[active].keyUp?.(e)) e.preventDefault();
});

// Size the screen to the largest 2:3 rectangle that fits the stage, so it's never stretched.
function fitResolution() {
  const stage = document.querySelector('#stage'), r = stage.getBoundingClientRect();
  const k = Math.max(.1, rotated ? Math.min(r.width / H, r.height / W) : Math.min(r.width / W, r.height / H));
  screenCanvas.style.width = Math.floor(W * k) + 'px'; screenCanvas.style.height = Math.floor(H * k) + 'px';
  screenCanvas.style.transform = rotated ? 'rotate(-90deg)' : '';
  const s = 1;   // the original 320×480 screen, scaled up with hard pixel edges (see .fullscreen-screen)
  if (screenCanvas.width === W * s && appLayer.width === W * s) return;
  screenCanvas.width = W * s; screenCanvas.height = H * s; ctx.setTransform(s, 0, 0, s, 0, 0);
  for (const [cv, c2] of [[appLayer, appCtx], [snapLayer, snapCtx]]) { cv.width = W * s; cv.height = H * s; c2.setTransform(s, 0, 0, s, 0, 0); }
}
window.addEventListener('resize', fitResolution);

mount();
fitResolution();
syncCharge();
setupTapButton(document.getElementById('homeButton'), goHome);
setupTapButton(document.getElementById('chargeButton'), toggleCharger);
setupTapButton(document.getElementById('rotateButton'), toggleRotation);
document.getElementById('rotateButton')?.classList.toggle('on', wantLandscape);
function setupTapButton(btn, fn) {
  if (!btn) return;
  btn.addEventListener('pointerdown', e => { e.preventDefault(); btn.classList.add('pressed'); });
  btn.addEventListener('pointerup', () => { if (btn.classList.contains('pressed')) { btn.classList.remove('pressed'); fn(); } });
  btn.addEventListener('pointerleave', () => btn.classList.remove('pressed'));
  btn.addEventListener('pointercancel', () => btn.classList.remove('pressed'));
}
setupPowerButton(document.getElementById('powerButton'));
function setupPowerButton(btn) {
  if (!btn) return;
  let hold = null;
  btn.addEventListener('pointerdown', e => {
    e.preventDefault(); btn.setPointerCapture(e.pointerId); btn.classList.add('pressed');
    hold = setTimeout(() => { hold = 'fired'; powerLongPress(); }, 900);
  });
  const end = () => {
    btn.classList.remove('pressed');
    if (hold && hold !== 'fired') { clearTimeout(hold); powerShortPress(); }
    hold = null;
  };
  btn.addEventListener('pointerup', end);
  btn.addEventListener('pointercancel', () => { if (hold !== 'fired') clearTimeout(hold); hold = null; btn.classList.remove('pressed'); });
  btn.addEventListener('contextmenu', e => e.preventDefault());
}
if (booting) bootTimer = setTimeout(() => { booting = false; window.websim?.screenshotReady?.(); }, 1500);
else window.websim?.screenshotReady?.();
requestAnimationFrame(frame);
