// Phone (MobilePhone): keypad port plus Favorites, Recents, Contacts and Voicemail tabs.
import { ui, HELV, W, H, art, fill, text, line, rr, topBar, barHit, tabBar, tabHit, gradient, image, playSound, load, save, relTime, textField, showAlert } from '../ui.js';
import { KB_Y, drawKeyboard, keyboardTap, keyAction, applyAction, resetKeyboard } from '../keyboard.js';
import { PhonePort } from '../phone-port.js';
import { randomPhoneNumber } from '../random.js';

const phone = new PhonePort();
const TABS = ['Favorites', 'Recents', 'Contacts', 'Keypad', 'Voicemail'];
const PAD_Y = 94, PAD_H = 273, ROW_Y = 367;
export const PHONE_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
let tab = 3, pressedKey = -1, pressTimer = null, callStart = 0;
let recents = load('recents', []), contacts = load('contacts', []), voicemails = load('voicemails', []);   // voicemails: [{ name, number, t, text, dur, heard }]
let adding = null, focus = 'name';

function dial(num) { phone.number = num; phone.callState = 'idle'; tab = 3; call(); }
function call() {
  if (phone.callState === 'calling') { phone.endCall(); return; }
  if (phone.callButtonPressed()) { callStart = Date.now(); recents.unshift({ number: phone.number, t: Date.now() }); recents = recents.slice(0, 30); save('recents', recents); }
}
export function phoneKey(key) {
  if (phone.callState === 'calling') return;
  phone.appendString(key);
  playSound(key === '*' ? 'dtmf-star' : key === '#' ? 'dtmf-pound' : 'dtmf-' + key);
  pressedKey = PHONE_KEYS.indexOf(key); clearTimeout(pressTimer); pressTimer = setTimeout(() => { pressedKey = -1; }, 150);
}
function del() { if (phone.number && phone.callState !== 'calling') { phone.deleteLastDigit(); playSound('Tink'); } }
const nameFor = n => contacts.find(c => c.number === n)?.name || recents.find(r => r.number === n && r.name)?.name || n;

// Home Screen badge: missed calls not yet looked at, plus voicemails not yet played.
export function phoneBadge() { return recents.filter(r => r.missed && !r.seen).length + voicemails.filter(v => !v.heard).length; }
function playVoicemail(v) {
  v.heard = true; save('voicemails', voicemails);
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(v.text); u.rate = .95; speechSynthesis.speak(u); } catch {}
}
// Contact pictures (Photos › Assign To Contact), decoded once.
const pics = new Map();
function contactPic(ct) {
  if (!ct?.photo) return null;
  let im = pics.get(ct.photo); if (!im) { im = new Image(); im.src = ct.photo; pics.set(ct.photo, im); }
  return im.complete && im.naturalWidth ? im : null;
}

function drawKeypad() {
  const calling = phone.callState === 'calling', c = ui.ctx;
  fill('#0d1520');
  fill(gradient(20, PAD_Y, [[0, '#3b4b61'], [1, '#121b27']]), 0, 20, W, PAD_Y - 20);
  if (calling) { const s = Math.floor((Date.now() - callStart) / 1000); text('Calling…  ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'), 160, 36, 12, '#9fb3c8', 'center'); }
  if (phone.number) {
    c.save(); c.font = '300 ' + (phone.number.length > 12 ? 22 : 30) + 'px ' + HELV; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
    const m = c.measureText(phone.number), shift = m.width > 300 ? (m.width - 300) / 2 : 0;
    c.fillText(calling ? nameFor(phone.number) : phone.number, 160 - shift, calling ? 64 : 57); c.restore();
  }
  const pic = calling && contactPic(contacts.find(ct => ct.number === phone.number));
  if (pic) { c.save(); c.beginPath(); c.roundRect(8, 27, 60, 60, 6); c.clip(); c.drawImage(pic, 8, 27, 60, 60); c.restore(); }
  image('phonePad', 0, PAD_Y, 320, PAD_H);
  if (pressedKey >= 0 && art.phonePadPressed) { const cc = pressedKey % 3, r = Math.floor(pressedKey / 3), cw = 320 / 3, rh = PAD_H / 4; c.drawImage(art.phonePadPressed, cc * cw, r * rh, cw, rh, cc * cw, PAD_Y + r * rh, cw, rh); }
  fill(gradient(ROW_Y, ROW_Y + 64, [[0, '#26303d'], [1, '#0e151f']]), 0, ROW_Y, W, 64);
  rr(113, ROW_Y + 8, 94, 48, 7, calling ? gradient(ROW_Y + 8, ROW_Y + 56, [[0, '#f0706a'], [1, '#c42a22']]) : phone.canCall ? gradient(ROW_Y + 8, ROW_Y + 56, [[0, '#8add8e'], [.5, '#52c85d'], [1, '#35a844']]) : '#3a4452');
  text(calling ? 'End' : 'Call', 160, ROW_Y + 32, 17, phone.canCall || calling ? '#fff' : '#7d8794', 'center', '700');
  if (!calling) { rr(12, ROW_Y + 12, 84, 40, 6, '#2b3645', 'rgba(255,255,255,.15)'); text(phone.number ? '+ Contact' : 'Random #', 54, ROW_Y + 32, 12, '#fff', 'center', '700'); }
  if (phone.number && !calling) image('phoneDelete', 213, ROW_Y, 107, 64);
}
function drawList(title, items, empty, right) {
  fill('#fff'); topBar(title, right ? { right } : {});
  if (!items.length) text(empty, 160, 200, 17, '#999', 'center', '700');
  items.slice(0, 8).forEach((it, i) => {
    const y = 64 + i * 46, pic = contactPic(it.contact);
    if (pic) ui.ctx.drawImage(pic, 6, y + 5, 36, 36);
    text(it.title, pic ? 50 : 14, y + 23, 17, it.color || '#000', 'left', '700', pic ? 170 : 200);
    if (it.detail) text(it.detail, W - 14, y + 23, 13, '#385487', 'right', '700');
    line(0, y + 45.5, W, y + 45.5, '#ddd');
  });
}
function draw() {
  if (adding) {
    fill('#c5ccd4'); topBar('New Contact', { left: 'Cancel', right: 'Save', rightBlue: true });
    text('Name', 14, 88, 14, '#4c566c', 'left', '700'); textField(70, 74, 240, 30, adding.name, 'First Last', focus === 'name');
    text('Phone', 14, 128, 14, '#4c566c', 'left', '700'); textField(70, 114, 240, 30, adding.number, 'Number', focus === 'number');
    drawKeyboard(); return;
  }
  if (tab === 3) drawKeypad();
  else if (tab === 0) drawList('Favorites', contacts.slice(0, 8).map(c => ({ title: c.name, detail: 'mobile', contact: c })), 'No Favorites');
  else if (tab === 1) drawList('Recents', recents.map(r => ({ title: nameFor(r.number), detail: relTime(r.t), color: r.missed ? '#d01f1f' : '#000' })), 'No Recents', recents.length ? 'Clear' : null);
  else if (tab === 2) drawList('All Contacts', contacts.map(c => ({ title: c.name, detail: c.number, contact: c })), 'No Contacts', '+');
  else {
    fill('#fff'); topBar('Voicemail');
    if (!voicemails.length) text('No Voicemail', 160, 170, 17, '#999', 'center', '700');
    voicemails.slice(0, 5).forEach((v, i) => {
      const y = 64 + i * 52, c = ui.ctx;
      if (!v.heard) { c.beginPath(); c.arc(10, y + 26, 5, 0, Math.PI * 2); c.fillStyle = '#3d82e8'; c.fill(); }
      text(v.name || v.number, 22, y + 18, 17, '#000', 'left', '700', 200);
      text(relTime(v.t), 22, y + 38, 13, '#777');
      text('0:' + String(v.dur).padStart(2, '0'), W - 14, y + 26, 14, '#385487', 'right', '700');
      line(0, y + 51.5, W, y + 51.5, '#ddd');
    }); rr(40, 330, 240, 46, 8, gradient(330, 376, [[0, '#8add8e'], [1, '#35a844']]), 'rgba(0,0,0,.4)'); text('Call Voicemail', 160, 353, 17, '#fff', 'center', '700'); }
  tabBar(TABS, tab);
}
function saveContact() {
  if (adding.name.trim() && adding.number.trim()) { contacts.push({ name: adding.name.trim(), number: adding.number.trim() }); contacts.sort((a, b) => a.name.localeCompare(b.name)); save('contacts', contacts); }
  adding = null;
}
function type(a) {
  if (!a || a === true) return;
  if (a === 'return') { if (focus === 'name') focus = 'number'; else saveContact(); return; }
  adding[focus] = applyAction(adding[focus], a, { multiline: false });
}
function tap(x, y) {
  const hit = barHit(x, y);
  if (adding) {
    if (hit === 'left') adding = null; else if (hit === 'right') saveContact();
    else if (y >= KB_Y) type(keyboardTap(x, y)); else if (y >= 70 && y < 108) focus = 'name'; else if (y >= 108 && y < 150) focus = 'number';
    return;
  }
  const t = tabHit(x, y, 5); if (t >= 0) { tab = t; if (t === 1) markSeen(); return; }
  if (tab === 3) {
    if (y >= PAD_Y && y < PAD_Y + PAD_H) { const col = Math.max(0, Math.min(2, Math.floor(x / (320 / 3)))), row = Math.max(0, Math.min(3, Math.floor((y - PAD_Y) / (PAD_H / 4)))); phoneKey(PHONE_KEYS[row * 3 + col]); }
    else if (y >= ROW_Y && y < ROW_Y + 64) { if (x >= 213) del(); else if (x >= 107) call(); else if (phone.callState === 'calling') { /* no-op while calling */ } else if (!phone.number) { phone.number = randomPhoneNumber(); phone.callState = 'idle'; playSound('Tink'); } else { adding = { name: '', number: phone.number }; focus = 'name'; resetKeyboard(); } }
    return;
  }
  if (tab === 4) {
    if (y > 330 && y < 376) { dial('*86'); return; }
    const v = voicemails[Math.floor((y - 64) / 52)];
    if (y >= 64 && y < 64 + 5 * 52 && v) playVoicemail(v);
    return;
  }
  if (tab === 1 && hit === 'right' && recents.length) { recents = []; save('recents', recents); return; }
  if (tab === 2 && hit === 'right') { adding = { name: '', number: '' }; focus = 'name'; resetKeyboard(); return; }
  const i = Math.floor((y - 64) / 46); if (y < 64 || i > 7) return;
  if (tab === 1 && recents[i]) dial(recents[i].number);
  else if ((tab === 0 || tab === 2) && contacts[i]) dial(contacts[i].number);
}
function key(e) {
  if (adding) { const a = keyAction(e); if (!a) return false; type(a); return true; }
  if (tab !== 3) return false;
  if (PHONE_KEYS.includes(e.key)) phoneKey(e.key); else if (e.key === 'Backspace') del(); else if (e.key === 'Enter') call(); else return false;
  return true;
}

function markSeen() { if (recents.some(r => r.missed && !r.seen)) { recents.forEach(r => { r.seen = true; }); save('recents', recents); } }
export default {
  open(arg) { adding = null; contacts = load('contacts', []); if (arg === 'recents') { tab = 1; markSeen(); } else if (arg === 'voicemail') tab = 4; else if (tab === 1) markSeen(); },
  close() { try { speechSynthesis.cancel(); } catch {} },
  draw, tap, key, badge: phoneBadge,
};
