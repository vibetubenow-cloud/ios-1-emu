// Mail (MobileMail): mailboxes, reading, composing and sending (kept locally), trash.
import { ui, W, H, fill, text, line, topBar, barHit, textField, wrapLines, font, load, save, relTime, playSound, gradient, rr, glyph, groupBg, recoveredImage, settings, showAlert } from '../ui.js';
import { KB_Y, drawKeyboard, keyboardTap, keyAction, applyAction, resetKeyboard } from '../keyboard.js';

const BOXES = ['Inbox', 'Drafts', 'Sent', 'Trash'];
let mail = load('mail', [{ box: 'Inbox', from: 'iPhone', to: 'Me', subject: 'Welcome to iPhone', body: 'Your iPhone is ready.\n\nTap the compose button to write a new message. Sent messages appear in Sent, and deleted ones go to Trash.', t: Date.now(), read: false }]);
let view = 'boxes', box = 'Inbox', current = null, draft = null, focus = 'to';
const persist = () => save('mail', mail);
const inBox = b => mail.filter(m => m.box === b).sort((a, c) => c.t - a.t);

// ---------- account setup ("Welcome to Mail") ----------
const MS = 'System/Library/PreferenceBundles/MobileMailSettings.bundle/';
const PROVIDERS = [
  { id: 'yahoo', name: 'Yahoo! Mail', logo: 'yahoo', domain: 'yahoo.com', team: 'Yahoo! Mail' },
  { id: 'gmail', name: 'Gmail', logo: 'gmail', domain: 'gmail.com', team: 'Gmail Team' },
  { id: 'mac', name: '.Mac', logo: 'dotmac', domain: 'mac.com', team: '.Mac' },
  { id: 'aol', name: 'AOL', logo: 'aol', domain: 'aol.com', team: 'AOL Mail' },
  { id: 'other', name: 'Other', domain: '', team: 'Mail' },
];
const WELCOME_ROW = 70, WELCOME_Y = 76, FIELDS = ['name', 'address', 'password', 'description'];
const FIELD_LABELS = { name: 'Name', address: 'Address', password: 'Password', description: 'Description' };
let account = load('mail-account', null), setup = null, setupFocus = 'name';
const attachments = new Map();
function attachmentImage(src) { let im = attachments.get(src); if (!im) { im = new Image(); im.src = src; attachments.set(src, im); } return im.complete && im.naturalWidth ? im : null; }

function drawWelcome() {
  groupBg(); topBar('Welcome to Mail', account ? { left: 'Cancel' } : {});
  const c = ui.ctx, x = 9, w = W - 18;
  rr(x, WELCOME_Y, w, WELCOME_ROW * PROVIDERS.length, 9, '#fff', '#a9abad');
  PROVIDERS.forEach((p, i) => {
    const y = WELCOME_Y + i * WELCOME_ROW;
    if (i) line(x, y + .5, x + w, y + .5, '#d9d9d9');
    const im = p.logo && recoveredImage(MS + p.logo + '.png');
    if (im) { const k = 46 / im.height; c.drawImage(im, 160 - im.width * k / 2, y + (WELCOME_ROW - 46) / 2, im.width * k, 46); }
    else text(p.name, 160, y + WELCOME_ROW / 2, 20, '#000', 'center', '700');
  });
}
function drawSetup() {
  groupBg(); topBar(setup.provider.name, { left: 'Cancel', right: 'Save', rightBlue: true, rightDisabled: !setupReady() });
  rr(9, 76, W - 18, 44 * FIELDS.length, 9, '#fff', '#a9abad');
  FIELDS.forEach((f, i) => {
    const y = 76 + i * 44;
    if (i) line(9, y + .5, W - 9, y + .5, '#d9d9d9');
    text(FIELD_LABELS[f], 20, y + 22, 15, '#000', 'left', '700');
    const v = f === 'password' ? '•'.repeat(setup[f].length) : setup[f];
    textField(112, y + 7, 196, 30, v, f === 'address' ? 'example@' + (setup.provider.domain || 'domain.com') : f === 'name' ? 'John Appleseed' : f === 'password' ? 'Required' : 'My Email Account', setupFocus === f, { radius: 5, size: 14 });
  });
  drawKeyboard();
}
const setupReady = () => /.+@.+\..+/.test(setup.address.trim()) && setup.password.length > 0;
function startSetup(provider) {
  setup = { provider, name: '', address: '', password: '', description: provider.id === 'other' ? '' : provider.name };
  setupFocus = 'name'; view = 'setup'; resetKeyboard(true);
}
function finishSetup() {
  if (!setupReady()) { showAlert('Cannot Save Account', 'Enter your email address and password.'); return; }
  account = { name: setup.name.trim(), address: setup.address.trim(), description: setup.description.trim() || setup.provider.name, provider: setup.provider.id };
  save('mail-account', account);
  const p = setup.provider;
  mail.push({ box: 'Inbox', from: p.team, to: account.address, subject: 'Welcome to ' + (p.id === 'other' ? 'Mail' : p.name) + ' on iPhone',
    body: 'Hi' + (account.name ? ' ' + account.name.split(' ')[0] : '') + ',\n\nYour account ' + account.address + ' is now set up on your iPhone. New messages will appear in your Inbox.\n\nEnjoy!', t: Date.now(), read: false });
  persist(); setup = null; view = 'boxes';
  if (settings.soundNewMail) playSound('new-mail', { volume: .5 });
}
function setupType(a) {
  if (!a || a === true) return;
  if (a === 'return') { const i = FIELDS.indexOf(setupFocus); if (i < FIELDS.length - 1) { setupFocus = FIELDS[i + 1]; resetKeyboard(false); } else finishSetup(); return; }
  setup[setupFocus] = applyAction(setup[setupFocus], a, { multiline: false }).slice(0, 80);
}
function setupTap(x, y) {
  const hit = barHit(x, y);
  if (hit === 'left') { setup = null; view = 'welcome'; return; }
  if (hit === 'right') { finishSetup(); return; }
  if (y >= KB_Y) { setupType(keyboardTap(x, y)); return; }
  const i = Math.floor((y - 76) / 44);
  if (y >= 76 && FIELDS[i]) { setupFocus = FIELDS[i]; resetKeyboard(FIELDS[i] === 'name' || FIELDS[i] === 'description'); }
}

// arg: 'setup' (Settings › Mail › Add Account) or { compose: { subject, body, attachment } } (Photos, Safari).
function open(arg) {
  view = account ? 'boxes' : 'welcome';
  if (arg === 'setup') view = 'welcome';
  else if (arg?.compose) { compose('', arg.compose.subject || '', arg.compose.body || '', arg.compose.attachment); }
}
function draw() {
  const c = ui.ctx;
  if (view === 'welcome') { drawWelcome(); return; }
  if (view === 'setup') { drawSetup(); return; }
  if (view === 'boxes') {
    fill('#fff'); topBar('Mailboxes', { right: '✎' });
    BOXES.forEach((b, i) => {
      const y = 64 + i * 45, unread = inBox(b).filter(m => !m.read).length;
      text(b, 14, y + 22, 18, '#000', 'left', '700');
      if (unread) { rr(W - 60, y + 12, 26, 21, 10, '#8c99b0'); text(String(unread), W - 47, y + 23, 13, '#fff', 'center', '700'); }
      text('›', W - 12, y + 22, 26, '#9a9a9a', 'right', '300'); line(0, y + 44.5, W, y + 44.5, '#d9d9d9');
    });
    return;
  }
  if (view === 'list') {
    fill('#fff'); topBar(box, { left: '‹ Mailboxes', right: '✎' });
    const list = inBox(box);
    if (!list.length) text('No Mail', 160, 200, 17, '#999', 'center', '700');
    list.forEach((m, i) => {
      const y = 64 + i * 72; if (y > H) return;
      if (!m.read) { c.beginPath(); c.arc(9, y + 18, 4.5, 0, Math.PI * 2); c.fillStyle = '#3d82e8'; c.fill(); }
      text(box === 'Sent' || box === 'Drafts' ? (m.to || 'No Recipient') : m.from, 20, y + 18, 16, '#000', 'left', '700', 200);
      text(relTime(m.t), W - 12, y + 18, 13, '#385487', 'right', '700');
      text(m.subject || '(No Subject)', 20, y + 38, 14, '#000', 'left', '400', 280);
      text(m.body.replace(/\n/g, ' '), 20, y + 56, 13, '#777', 'left', '400', 280);
      line(0, y + 71.5, W, y + 71.5, '#d9d9d9');
    });
    return;
  }
  if (view === 'message') {
    fill('#fff'); topBar('', { left: '‹ ' + box });
    text('From: ' + current.from, 12, 80, 14, '#555'); text('To: ' + current.to, 12, 98, 14, '#555');
    line(0, 110.5, W, 110.5, '#ddd');
    text(current.subject || '(No Subject)', 12, 128, 17, '#000', 'left', '700', 296);
    text(new Date(current.t).toLocaleString('en-US', { month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }), 12, 147, 12, '#777');
    line(0, 160.5, W, 160.5, '#ddd');
    const bodyLines = wrapLines(current.body, 296, font(15)).slice(0, 13);
    bodyLines.forEach((l, i) => text(l, 12, 180 + i * 20, 15, '#000'));
    const att = current.attachment && attachmentImage(current.attachment);
    if (att) { const top = 170 + bodyLines.length * 20, maxH = H - 54 - top, k = Math.min(296 / att.naturalWidth, maxH / att.naturalHeight); if (k > 0) c.drawImage(att, 12, top, att.naturalWidth * k, att.naturalHeight * k); }
    fill(gradient(H - 44, H, [[0, '#8a9fb9'], [1, '#56708f']]), 0, H - 44, W, 44);
    rr(140, H - 38, 40, 32, 5, 'rgba(255,255,255,.15)', 'rgba(0,0,0,.35)'); glyph('trash', 160, H - 22, 18, '#fff');
    if (current.box !== 'Sent') { rr(W - 60, H - 38, 50, 32, 5, 'rgba(255,255,255,.15)', 'rgba(0,0,0,.35)'); glyph('reply', W - 35, H - 22, 18, '#fff'); }
    return;
  }
  // compose
  fill('#fff'); topBar('New Message', { left: 'Cancel', right: 'Send', rightBlue: true, rightDisabled: !draft.to.trim() });
  text('To:', 10, 84, 15, '#777'); textField(40, 70, 272, 28, draft.to, '', focus === 'to', { radius: 4 }); line(0, 105.5, W, 105.5, '#ccc');
  text('Subject:', 10, 124, 15, '#777'); textField(74, 110, 238, 28, draft.subject, '', focus === 'subject', { radius: 4 }); line(0, 145.5, W, 145.5, '#ccc');
  const att = draft.attachment && attachmentImage(draft.attachment);
  if (att) { const k = Math.min(70 / att.naturalWidth, 96 / att.naturalHeight); c.drawImage(att, W - 10 - att.naturalWidth * k, 152, att.naturalWidth * k, att.naturalHeight * k); }
  const lines = wrapLines(draft.body, att ? 220 : 296, font(15)); const vis = lines.slice(-5);
  vis.forEach((l, i) => text(l, 12, 164 + i * 20, 15, '#000'));
  if (focus === 'body' && Math.floor(performance.now() / 530) % 2 === 0) { c.font = font(15); fill('#3a78e0', 13 + c.measureText(vis[vis.length - 1] || '').width, 155 + (vis.length - 1) * 20, 2, 18); }
  drawKeyboard();
}

function send() {
  if (!draft.to.trim()) return;
  mail.push({ box: 'Sent', from: account?.address || 'Me', to: draft.to.trim(), subject: draft.subject, body: draft.body, attachment: draft.attachment, t: Date.now(), read: true });
  persist(); if (settings.soundSentMail) playSound('mail-sent', { volume: .5 }); draft = null; view = 'list'; box = 'Sent';
}
function compose(to = '', subject = '', body = '', attachment = null) { draft = { to, subject, body, attachment }; focus = to ? 'body' : 'to'; view = 'compose'; resetKeyboard(!to); }
function type(a) {
  if (!a || a === true) return;
  if (focus !== 'body' && a === 'return') { focus = focus === 'to' ? 'subject' : 'body'; resetKeyboard(); return; }
  draft[focus] = applyAction(draft[focus], a, { multiline: focus === 'body' });
}
function tap(x, y) {
  const hit = barHit(x, y);
  if (view === 'welcome') {
    if (account && hit === 'left') { view = 'boxes'; return; }
    const p = PROVIDERS[Math.floor((y - WELCOME_Y) / WELCOME_ROW)];
    if (y >= WELCOME_Y && x >= 9 && x <= W - 9 && p) startSetup(p);
    return;
  }
  if (view === 'setup') { setupTap(x, y); return; }
  if (view === 'boxes') {
    if (hit === 'right') { compose(); return; }
    const i = Math.floor((y - 64) / 45); if (y >= 64 && BOXES[i]) { box = BOXES[i]; view = 'list'; }
    return;
  }
  if (view === 'list') {
    if (hit === 'left') { view = 'boxes'; return; }
    if (hit === 'right') { compose(); return; }
    const m = inBox(box)[Math.floor((y - 64) / 72)];
    if (y >= 64 && m) { current = m; m.read = true; persist(); view = 'message'; }
    return;
  }
  if (view === 'message') {
    if (hit === 'left') { view = 'list'; return; }
    if (y >= H - 44) {
      if (x > 130 && x < 190) { if (current.box === 'Trash') mail = mail.filter(m => m !== current); else current.box = 'Trash'; persist(); view = 'list'; }
      else if (x > W - 64 && current.box !== 'Sent') compose(current.from, 'Re: ' + current.subject);
    }
    return;
  }
  if (hit === 'left') { if (draft.body.trim() || draft.subject.trim()) { mail.push({ box: 'Drafts', from: 'Me', to: draft.to, subject: draft.subject, body: draft.body, t: Date.now(), read: true }); persist(); } draft = null; view = view === 'compose' ? 'boxes' : view; return; }
  if (hit === 'right') { send(); return; }
  if (y >= KB_Y) { type(keyboardTap(x, y)); return; }
  if (y >= 64 && y < 106) focus = 'to'; else if (y >= 106 && y < 146) focus = 'subject'; else if (y >= 146) focus = 'body';
}
function key(e) {
  if (view === 'setup') { const a = keyAction(e); if (!a) return false; setupType(a); return true; }
  if (view !== 'compose') return false; const a = keyAction(e); if (!a) return false; type(a); return true; }

// Home Screen badge: unread messages in the Inbox.
const badge = () => mail.filter(m => m.box === 'Inbox' && !m.read).length;

export default { open, draw, tap, key, badge };
