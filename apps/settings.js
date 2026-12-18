// Settings (Preferences.app): every row opens a page or flips a real setting.
import { ui, W, H, art, fill, text, topBar, barHit, groupBg, groupRows, settings, saveSettings, SETTING_DEFAULTS, playSound, stopSound, showAlert, load, save, roundRect, statusBar, rr, gradient, line, drawRecovered } from '../ui.js';
import { createWallpaperSettings } from '../wallpaper-settings.js';
import { createPasscodePad } from '../passcode.js';
import { showSheet } from '../sheet.js';
import { RINGTONES } from './ringtones.js';
import { rollSources } from './camera-roll.js';
import { rollVideos } from './video-roll.js';
import { accountName, signOut } from '../account.js';

const meta = { version: '1.0 (1A543a)', model: 'MA712', product: 'iPhone1,1' };
fetch('restore-metadata.json').then(r => r.json()).then(m => { meta.version = m.ProductVersion + ' (' + m.ProductBuildVersion + ')'; meta.product = m.ProductType; }).catch(() => {});
const started = Date.now();

// This iPhone's own serial number and hardware addresses: made up once, then kept.
const ids = load('device-ids', null) || (() => {
  const pick = (set, n) => Array.from({ length: n }, () => set[Math.floor(Math.random() * set.length)]).join('');
  const hex = () => pick('0123456789ABCDEF', 2);
  const mac = () => '00:1B:63:' + hex() + ':' + hex() + ':' + hex();
  const imei = '01 ' + pick('0123456789', 6) + ' ' + pick('0123456789', 6) + ' ' + pick('0123456789', 1);
  const v = { serial: pick('0123456789', 1) + pick('ABCDEFGHJKLMNPQRSTUVWXYZ0123456789', 10), wifi: mac(), bt: mac(), imei };
  save('device-ids', v); return v;
})();
// Space used by this iPhone's saved data (photos, mail, notes…), for About › Available.
function usedBytes() { let n = 0; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('iphoneos-')) n += (localStorage.getItem(k) || '').length; } } catch {} return n; }

let walls = null;
export function wallpapers(wallpaperIds) {
  if (!walls) walls = createWallpaperSettings({ ctx: ui.ctx, W, art, wallpaperIds, helpers: { statusBar, topBar: (t) => topBar(t, { left: '‹ ' + walls.backLabel() }), text, roundRect, groupBg, groupRows, rollPhotos: rollSources } });
  return walls;
}

const KB_LAYOUTS = { qwerty: 'QWERTY', abc: 'ABCDEF', numbers: 'Numbers' };
const AUTOLOCK = [[60, '1 Minute'], [120, '2 Minutes'], [180, '3 Minutes'], [240, '4 Minutes'], [300, '5 Minutes'], [-1, 'Never']];
const set = (k, v) => { settings[k] = v; saveSettings(); };
const toggle = (title, k, after) => ({ title, toggle: true, on: () => settings[k], act: () => { set(k, !settings[k]); after?.(); } });
const mins = () => { const m = Math.floor((Date.now() - started) / 60000); return m < 60 ? m + ' Minutes' : Math.floor(m / 60) + ' Hours ' + (m % 60) + ' Minutes'; };
const onOff = k => () => settings[k] ? 'On' : 'Off';
const PREF = 'Applications/Preferences.app/';

const PAGES = {
  'Apple Account': { groups: () => [
    { rows: [{ title: 'Username', detail: accountName }] },
    { rows: [{ title: 'Sign Out', center: true, act: signOut }] },
  ] },
  'Wi-Fi': { groups: () => [
    { rows: [toggle('Wi-Fi', 'wifi')] },
    ...(settings.wifi && !settings.airplane ? [{ header: 'Choose a Network…', rows: ['Apple Store', 'linksys', 'Cupertino Free Wi-Fi'].map(n => ({ title: n, check: () => settings.network === n, act: () => set('network', n) })) }] : []),
  ] },
  Usage: { groups: () => [
    { header: 'Time since last full charge', rows: [{ title: 'Usage', detail: mins }, { title: 'Standby', detail: mins }] },
    { header: 'Call Time', rows: [{ title: 'Current Period', detail: () => '0 Minutes' }, { title: 'Lifetime', detail: () => '0 Minutes' }] },
    { rows: [{ title: 'Sent', detail: () => load('messages', []).reduce((s, c) => s + c.msgs.length, 0) + ' SMS Messages' }] },
  ] },
  Sounds: { groups: () => [
    { header: 'Silent', icon: PREF + 'SilentIcon.png', rows: [toggle('Vibrate', 'vibrate', () => settings.vibrate && navigator.vibrate?.(200))] },
    { header: 'Ring', icon: PREF + 'SoundIcon.png', rows: [
      toggle('Vibrate', 'ringVibrate', () => settings.ringVibrate && navigator.vibrate?.(200)),
      { title: '', slider: 'volume' },
      { title: 'Ringtone', detail: () => RINGTONES.find(r => r.id === settings.ringtone)?.name || 'Old Phone', go: 'Ringtone' },
      toggle('New Voicemail', 'soundVoicemail'), toggle('New Text Message', 'soundSMS'), toggle('New Mail', 'soundNewMail'),
      toggle('Sent Mail', 'soundSentMail'), toggle('Calendar Alerts', 'soundCalendar'),
    ] },
    { rows: [toggle('Lock Sounds', 'lockSounds'), toggle('Keyboard Clicks', 'keyClicks')] },
  ] },
  Ringtone: { groups: () => [
    { rows: RINGTONES.map(r => ({ title: r.name, check: () => settings.ringtone === r.id, act: () => { RINGTONES.forEach(o => stopSound(o.path)); set('ringtone', r.id); playSound(r.path, { volume: .5 }); if (settings.ringVibrate) navigator.vibrate?.(400); } })) },
  ] },
  General: { groups: () => [
    { rows: [
      { title: 'About', go: 'About' },
      { title: 'Date & Time', go: 'Date & Time' },
      { title: 'Auto-Lock', detail: () => AUTOLOCK.find(a => a[0] === settings.autoLock)?.[1] || '1 Minute', go: 'Auto-Lock' },
      { title: 'Passcode Lock', detail: () => settings.passcode ? 'On' : 'Off', go: 'Passcode Lock', act: () => settings.passcode ? go('Passcode Lock') : passcodeFlow('on') },
      { title: 'Network', go: 'Network' },
      { title: 'Bluetooth', detail: onOff('bluetooth'), go: 'Bluetooth' },
      { title: 'Keyboard', go: 'Keyboard' },
      { title: 'Reset', go: 'Reset' },
    ] },
  ] },
  About: { groups: () => [
    { rows: [
      { title: 'Network', detail: () => settings.airplane ? 'Off' : 'AT&T' },
      { title: 'Songs', detail: () => '24' },
      { title: 'Videos', detail: () => String(rollVideos().length) },
      { title: 'Photos', detail: () => String(rollSources().length) },
      { title: 'Capacity', detail: () => '7.3 GB' },
      { title: 'Available', detail: () => (7.2 - usedBytes() / 1073741824).toFixed(1) + ' GB' },
      { title: 'Version', detail: () => meta.version },
      { title: 'Serial Number', detail: () => ids.serial },
      { title: 'Model', detail: () => meta.model },
      { title: 'Wi-Fi Address', detail: () => ids.wifi },
      { title: 'Bluetooth', detail: () => ids.bt },
      { title: 'IMEI', detail: () => ids.imei },
      { title: 'Modem Firmware', detail: () => '03.12.08_G' },
    ] },
  ] },
  'Date & Time': { groups: () => [
    { rows: [toggle('24-Hour Time', 'clock24')] },
    { rows: [toggle('Set Automatically', 'setTimeAuto'), { title: 'Time Zone', detail: () => Intl.DateTimeFormat().resolvedOptions().timeZone.split('/').pop().replace(/_/g, ' ') }] },
  ] },
  'Auto-Lock': { groups: () => [
    { rows: AUTOLOCK.map(([v, t]) => ({ title: t, check: () => settings.autoLock === v, act: () => set('autoLock', v) })) },
  ] },
  'Passcode Lock': { groups: () => [
    { rows: [{ title: settings.passcode ? 'Turn Passcode Off' : 'Turn Passcode On', center: true, act: () => passcodeFlow(settings.passcode ? 'off' : 'on') }] },
    ...(settings.passcode ? [{ rows: [{ title: 'Change Passcode', center: true, act: () => passcodeFlow('change') }] }] : []),
    { header: 'Require Passcode', rows: [[0, 'Immediately'], [60, 'After 1 minute']].map(([v, t]) => ({ title: t, check: () => (settings.passcodeGrace || 0) === v, act: () => set('passcodeGrace', v) })) },
  ] },
  Network: { groups: () => [
    { rows: [toggle('VPN', 'vpn')] },
    { rows: [{ title: 'Wi-Fi', detail: () => settings.airplane || !settings.wifi ? 'Off' : settings.network, go: 'Wi-Fi' }] },
  ] },
  Bluetooth: { groups: () => [
    { rows: [toggle('Bluetooth', 'bluetooth')] },
    ...(settings.bluetooth ? [{ header: 'Devices', rows: [{ title: 'Searching…', color: '#777' }] }] : []),
  ] },
  Reset: { groups: () => [
    { rows: [
      { title: 'Reset All Settings', center: true, act: () => confirmReset('This will reset all settings. No data or media will be deleted.', 'Reset All Settings', resetSettings) },
      { title: 'Erase All Content and Settings', center: true, act: () => confirmReset('This will delete all media and data, and reset all settings.', 'Erase iPhone', eraseAll) },
    ] },
    { rows: [{ title: 'Reset Keyboard Dictionary', center: true, act: () => confirmReset('This will delete all custom words you have typed.', 'Reset Dictionary', () => showAlert('Reset Keyboard Dictionary', 'The keyboard dictionary was reset.')) }] },
    { rows: [{ title: 'Reset Network Settings', center: true, act: () => confirmReset('This will delete all network settings, returning them to factory defaults.', 'Reset Network Settings', resetNetwork) }] },
  ] },
  Keyboard: { groups: () => [
    { rows: [toggle('Auto-Capitalization', 'autoCap')] },
    { rows: [{ title: 'Layout', detail: () => KB_LAYOUTS[settings.kbLayout] || 'QWERTY', go: 'Layout' }] },
  ] },
  Layout: { groups: () => [
    { rows: Object.entries(KB_LAYOUTS).map(([id, name]) => ({ title: name, check: () => (settings.kbLayout || 'qwerty') === id, act: () => set('kbLayout', id) })) },
  ] },
  Mail: { groups: () => {
    const acct = load('mail-account', null);
    return [
      { header: 'Accounts', rows: [
        ...(acct ? [{ title: acct.description || acct.address, detail: () => acct.address }] : []),
        { title: 'Add Account…', act: () => ui.launch('Mail', 'setup') },
      ] },
      { rows: [toggle('Ask Before Deleting', 'mailAsk'), toggle('Load Remote Images', 'mailImages')] },
    ];
  } },
  Phone: { groups: () => [
    { rows: [{ title: 'My Number', detail: () => '(408) 555-0100' }] },
    { rows: [toggle('Call Forwarding', 'forwarding'), toggle('Call Waiting', 'waiting'), toggle('Show My Caller ID', 'callerId')] },
  ] },
  Safari: { groups: () => [
    { rows: [{ title: 'Search Engine', detail: () => settings.searchEngine || 'Google', act: () => set('searchEngine', (settings.searchEngine || 'Google') === 'Google' ? 'Yahoo!' : 'Google') }] },
    { header: 'Security', rows: [toggle('JavaScript', 'js'), toggle('Block Pop-ups', 'popups')] },
    { rows: [{ title: 'Clear History', center: true, act: () => showAlert('Clear History', 'Safari history was cleared.') }] },
  ] },
};
for (const k of ['mailAsk', 'js', 'popups', 'callerId', 'waiting']) if (settings[k] === undefined) settings[k] = true;

// ---------- Reset ----------
function confirmReset(message, button, run) {
  showSheet({ title: message, buttons: [{ label: button, destructive: true }] }, b => { if (b) run(); });
}
function resetSettings() {
  const keep = { passcode: settings.passcode };
  for (const k of Object.keys(settings)) delete settings[k];
  Object.assign(settings, SETTING_DEFAULTS, keep); saveSettings();
  walls?.resetAll();
  showAlert('Reset All Settings', 'All settings were reset.');
}
function resetNetwork() {
  Object.assign(settings, { airplane: false, wifi: true, network: 'Apple Store', vpn: false, bluetooth: false }); saveSettings();
  showAlert('Reset Network Settings', 'Network settings were reset.');
}
function eraseAll() {
  // Everything this iPhone saved, except the Apple account (needed to sign back in).
  const keep = new Set(['iphoneos-account', 'iphoneos-accounts']);
  try { Object.keys(localStorage).filter(k => k.startsWith('iphoneos-') && !keep.has(k)).forEach(k => localStorage.removeItem(k)); } catch {}
  try { indexedDB.deleteDatabase('iphoneos-videos'); } catch {}
  setTimeout(() => location.reload(), 300);
}

// ---------- Passcode Lock ----------
let pad = null;
function passcodeFlow(kind) {
  let step = kind === 'on' ? 'new' : 'old', first = '';
  const title = kind === 'on' ? 'Set Passcode' : kind === 'off' ? 'Turn off Passcode' : 'Change Passcode';
  pad = createPasscodePad({
    style: 'settings', title, prompt: kind === 'change' ? 'Enter your old passcode' : kind === 'off' ? 'Enter your passcode' : 'Enter a passcode',
    onCancel: () => { pad = null; },
    onCode(code) {
      if (step === 'old') {
        if (code !== settings.passcode) return 'Wrong Passcode';
        if (kind === 'off') { set('passcode', ''); pad = null; return; }
        step = 'new'; pad.setPrompt('Enter your new passcode'); return;
      }
      if (step === 'new') { first = code; step = 'again'; pad.setPrompt(kind === 'change' ? 'Re-enter your new passcode' : 'Re-enter your passcode'); return; }
      if (code !== first) { step = 'new'; pad.setPrompt(kind === 'change' ? 'Enter your new passcode' : 'Enter a passcode'); return 'Passcodes did not match. Try again.'; }
      set('passcode', code); pad = null;
      if (page() !== 'Passcode Lock') go('Passcode Lock');
    },
  });
}

// Main list: grouped, each row with its icon. Firmware icons where the Preferences app has them;
// app icons for the app settings; Wi-Fi and the Apple Account are drawn.
const prefIcon = n => (x, y) => drawRecovered(PREF + n + '.png', x, y, 29, 29);
const appIcon = n => (x, y) => { if (art[n]) ui.ctx.drawImage(art[n], x, y, 29, 29); };
function tile(x, y, top, bottom) {
  const c = ui.ctx; c.save(); c.beginPath(); c.roundRect(x, y, 29, 29, 6); c.fillStyle = gradient(y, y + 29, [[0, top], [1, bottom]]); c.fill();
  c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1; c.stroke(); c.restore();
}
function wifiIcon(x, y) {
  tile(x, y, '#a9b1ba', '#4d5660');
  const c = ui.ctx; c.save(); c.strokeStyle = '#fff'; c.lineWidth = 2.2; c.lineCap = 'round';
  for (const r of [4.5, 8.5, 12.5]) { c.beginPath(); c.arc(x + 14.5, y + 22, r, -Math.PI * .78, -Math.PI * .22); c.stroke(); }
  c.beginPath(); c.arc(x + 14.5, y + 22, 1.8, 0, 7); c.fillStyle = '#fff'; c.fill(); c.restore();
}
function accountIcon(x, y) { tile(x, y, '#f6f6f6', '#bfc3c8'); drawRecovered(PREF + 'Apple-Logo.png', x + 4.5, y + 4, 20, 20); }
const MAIN = [
  [{ title: 'Apple Account', detail: accountName, go: 'Apple Account', icon: accountIcon }],
  [{ title: 'Airplane Mode', toggle: true, on: () => settings.airplane, act: () => set('airplane', !settings.airplane), icon: prefIcon('Settings-Air') },
   { title: 'Wi-Fi', detail: () => settings.airplane || !settings.wifi ? 'Off' : settings.network, go: 'Wi-Fi', icon: wifiIcon }],
  [{ title: 'Usage', detail: () => usageShort(), go: 'Usage', icon: prefIcon('Settings-Usage') }],
  [{ title: 'Sounds', go: 'Sounds', icon: prefIcon('Settings-Sound') }, { title: 'Brightness', go: 'Brightness', icon: prefIcon('Settings-Display') },
   { title: 'Wallpaper', go: 'Wallpaper', icon: appIcon('Photos') }],
  [{ title: 'General', go: 'General', icon: prefIcon('Settings') }, { title: 'Mail', go: 'Mail', icon: appIcon('Mail') },
   { title: 'Phone', go: 'Phone', icon: appIcon('Phone') }, { title: 'Safari', go: 'Safari', icon: appIcon('Safari') }],
];
const usageShort = () => { const m = Math.floor((Date.now() - started) / 60000); return m < 60 ? m + 'm' : Math.floor(m / 60) + 'h ' + (m % 60) + 'm'; };
const ROOT = { groups: () => MAIN.map(rows => ({ rows })) };

// Navigation: a stack of page names (empty = the main list); each page keeps its scroll position.
let stack = [], scrolls = [], layout = [], sliding = null, scroll = 0, contentEnd = 0;
const page = () => stack[stack.length - 1] || null;
function go(p) {
  scrolls.push(scroll); stack.push(p); scroll = 0;
  if (p === 'Wallpaper') walls.reset();
}
function back() { RINGTONES.forEach(o => stopSound(o.path)); stack.pop(); scroll = scrolls.pop() || 0; }
function open() { stack = []; scrolls = []; scroll = 0; pad = null; }

const SLIDER_X0 = 50, SLIDER_X1 = W - 56;
function drawSlider(y, key) {
  const c = ui.ctx, cy = y + 22;
  drawRecovered(PREF + 'SpeakerMute.png', 22, cy - 10.5);
  drawRecovered(PREF + 'SpeakerMax.png', W - 44, cy - 10.5);
  const v = Math.max(0, Math.min(1, settings[key])), kx = SLIDER_X0 + (SLIDER_X1 - SLIDER_X0) * v;
  rr(SLIDER_X0, cy - 4.5, SLIDER_X1 - SLIDER_X0, 9, 4.5, '#cfd3d8', '#8a8f96');
  rr(SLIDER_X0, cy - 4.5, Math.max(9, kx - SLIDER_X0), 9, 4.5, gradient(cy - 4, cy + 5, [[0, '#6f9cf3'], [1, '#2a62d6']]));
  c.beginPath(); c.arc(kx, cy, 11, 0, Math.PI * 2); c.fillStyle = gradient(cy - 11, cy + 11, [[0, '#fff'], [1, '#d3d3d3']]); c.fill(); c.strokeStyle = '#888'; c.lineWidth = 1; c.stroke();
}
function drawPage(p) {
  groupBg();
  const c = ui.ctx; c.save(); c.beginPath(); c.rect(0, 64, W, H - 64); c.clip();
  let y = 78 - scroll; layout = [];
  for (const g of p.groups()) {
    if (g.header) {
      let tx = 20;
      if (g.icon) { drawRecovered(g.icon, 18, y - 2); tx = 46; }
      text(g.header, tx, y + 10, 16, '#4c566c', 'left', '700'); y += 28;
    }
    const rows = g.rows.map(r => ({ title: r.title, toggle: r.toggle, on: r.on?.(), detail: r.detail?.(), chevron: !!r.go, check: r.check?.(), color: r.color || (r.center ? '#385487' : undefined), icon: r.icon }));
    g.rows.forEach((r, i) => layout.push({ r, y: y + i * 44 }));
    const end = groupRows(y, rows);
    g.rows.forEach((r, i) => { if (r.slider) drawSlider(y + i * 44, r.slider); });
    y = end + 18;
  }
  contentEnd = y + scroll; c.restore();
  if (p === ROOT) topBar('Settings'); else topBar(page(), { left: '‹ ' + (stack[stack.length - 2] || 'Settings') });
}
function drawBrightness() {
  groupBg(); topBar('Brightness', { left: '‹ Settings' });
  rr(9, 90, W - 18, 60, 9, '#fff', '#a9abad');
  drawRecovered(PREF + 'LessBright.png', 20, 112); drawRecovered(PREF + 'MoreBright.png', W - 40, 108);
  const x0 = 50, x1 = W - 50, v = (settings.brightness - .3) / .7, kx = x0 + (x1 - x0) * v;
  rr(x0, 116, x1 - x0, 9, 4.5, '#cfd3d8', '#8a8f96');
  rr(x0, 116, kx - x0, 9, 4.5, gradient(116, 125, [[0, '#6f9cf3'], [1, '#2a62d6']]));
  const c = ui.ctx; c.beginPath(); c.arc(kx, 120.5, 13, 0, Math.PI * 2); c.fillStyle = gradient(107, 133, [[0, '#fff'], [1, '#d3d3d3']]); c.fill(); c.strokeStyle = '#888'; c.stroke();
}
function draw() {
  if (pad) { pad.draw(); return; }
  const p = page();
  if (p === 'Wallpaper') { walls.draw(); return; }
  if (p === 'Brightness') { drawBrightness(); return; }
  drawPage(p ? PAGES[p] : ROOT);
}

function setBrightness(x) { const v = Math.max(0, Math.min(1, (x - 50) / (W - 100))); set('brightness', .3 + v * .7); }
function setSlider(key, x) { settings[key] = Math.max(0, Math.min(1, (x - SLIDER_X0) / (SLIDER_X1 - SLIDER_X0))); }
function tap(x, y) {
  if (pad) { pad.tap(x, y); return; }
  const hit = barHit(x, y), p = page();
  if (p === 'Wallpaper') { if (walls.tap(x, y) === 'back') back(); return; }
  if (p === 'Brightness') { if (hit === 'left') back(); else if (y > 95 && y < 145) setBrightness(x); return; }
  if (p && hit === 'left') { back(); return; }
  const it = y >= 64 && layout.find(l => y >= l.y && y < l.y + 44 && x >= 9 && x <= W - 9);
  if (!it || it.r.slider) return;
  if (it.r.act) it.r.act(); else if (it.r.go) go(it.r.go);
}
function press(x, y) {
  if (pad) return false;
  const p = page();
  if (p === 'Brightness') { sliding = y > 95 && y < 145 ? 'brightness' : null; if (sliding) setBrightness(x); return !!sliding; }
  const it = y >= 64 && layout.find(l => l.r.slider && y >= l.y && y < l.y + 44);
  sliding = it ? it.r.slider : null;
  if (sliding) setSlider(sliding, x);
  return !!sliding;
}
function move(x) { if (sliding === 'brightness') setBrightness(x); else if (sliding) setSlider(sliding, x); }
function release() { if (sliding && sliding !== 'brightness') { saveSettings(); playSound('Tink', { volume: .5 }); } sliding = null; }
function drag(dy) { const p = page(); if (!pad && (!p || PAGES[p])) scroll = Math.max(0, Math.min(scroll - dy, Math.max(0, contentEnd - H + 10))); }
function key(e) { return pad ? pad.key(e) : false; }
function close() { RINGTONES.forEach(o => stopSound(o.path)); pad = null; }

export default { open, draw, tap, press, move, release, drag, key, close };
