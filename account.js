// Apple Account: "Create Account" or "Sign In", shown after boot until someone is signed in.
// Accounts are saved on this device; until one is signed in the iPhone can't be used.
import { ui, W, H, fill, text, rr, gradient, topBar, groupBg, textField, load, save, showAlert } from './ui.js';
import { KB_Y, drawKeyboard, keyboardTap, keyAction, applyAction, resetKeyboard } from './keyboard.js';

let account = load('account', null);              // the signed-in account
let accounts = load('accounts', account ? [account] : []);
let user = '', pass = '', focus = 'user', mode = accounts.length && !account ? 'signin' : 'create';
const ROW_X = 10, ROW_W = W - 20, SEG_Y = 72, USER_Y = 124, PASS_Y = 168, BTN_Y = 224;

// The signed-in account is also kept on the project's backend for the websim user, so it stays
// signed in even after this browser's storage is cleared or on another browser.
const remote = (method, body) => fetch('/api/account', { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body) });
function remember(a) {
  account = a; save('account', a);
  if (!accounts.some(x => x.username.toLowerCase() === a.username.toLowerCase())) { accounts.push(a); save('accounts', accounts); }
  remote('PUT', { account: a }).catch(() => {});
}
if (account) remote('PUT', { account }).catch(() => {});
else remote('GET').then(r => r.json()).then(({ account: a }) => {
  if (a && !account) { remember(a); user = pass = ''; focus = 'user'; resetKeyboard(false); }
}).catch(() => {});

export const hasAccount = () => !!account;
export const accountName = () => account?.username || '';
let signedOut = () => {};
export function onSignOut(fn) { signedOut = fn; }
export function signOut() {
  account = null; save('account', null);
  remote('DELETE').catch(() => {});
  user = pass = ''; focus = 'user'; mode = 'signin'; resetKeyboard(false);
  signedOut();
}

export function drawAccountSetup() {
  groupBg(); topBar('Apple Account');
  // segmented control: Create Account | Sign In
  const half = ROW_W / 2;
  rr(ROW_X, SEG_Y, ROW_W, 30, 7, gradient(SEG_Y, SEG_Y + 30, [[0, '#fdfdfd'], [1, '#d9dde3']]), '#8f97a3');
  const sx = mode === 'create' ? ROW_X : ROW_X + half;
  rr(sx, SEG_Y, half, 30, 7, gradient(SEG_Y, SEG_Y + 30, [[0, '#7fa6e6'], [.5, '#4a7fd6'], [.51, '#3a70cb'], [1, '#3f78d4']]), '#2f5aa0');
  text('Create Account', ROW_X + half / 2, SEG_Y + 15, 13, mode === 'create' ? '#fff' : '#4c566c', 'center', '700');
  text('Sign In', ROW_X + half * 1.5, SEG_Y + 15, 13, mode === 'signin' ? '#fff' : '#4c566c', 'center', '700');
  text(mode === 'create' ? 'Create an Apple account to use your iPhone.' : 'Sign in with your Apple account.', 160, SEG_Y + 40, 12, '#4c566c', 'center', '700', 300);
  rr(ROW_X, USER_Y - 6, ROW_W, 88, 9, '#fff', '#a9abad');
  fill('#d9d9d9', ROW_X, USER_Y + 38, ROW_W, 1);
  text('Username', ROW_X + 12, USER_Y + 16, 15, '#000', 'left', '700');
  text('Password', ROW_X + 12, PASS_Y + 16, 15, '#000', 'left', '700');
  textField(110, USER_Y + 1, 190, 30, user, 'Required', focus === 'user', { radius: 5 });
  textField(110, PASS_Y + 1, 190, 30, '•'.repeat(pass.length), 'Required', focus === 'pass', { radius: 5 });
  const ok = mode === 'create' ? user.trim().length >= 3 && pass.length >= 4 : user.trim() && pass;
  rr(ROW_X, BTN_Y, ROW_W, 40, 9, ok ? gradient(BTN_Y, BTN_Y + 40, [[0, '#6f9cf3'], [.5, '#3874e4'], [1, '#2a62d6']]) : '#9aa6b8', 'rgba(0,0,0,.3)');
  text(mode === 'create' ? 'Create Account' : 'Sign In', 160, BTN_Y + 20, 16, '#fff', 'center', '700');
  drawKeyboard();
}

function signIn() {
  const u = user.trim().toLowerCase();
  const found = accounts.find(a => a.username.toLowerCase() === u && a.password === pass);
  if (!found) {
    showAlert('Sign In Failed', accounts.some(a => a.username.toLowerCase() === u) ? 'The password is incorrect.' : 'There is no Apple account named “' + user.trim() + '” on this iPhone.');
    pass = ''; focus = 'pass'; return false;
  }
  remember(found);
  user = pass = ''; focus = 'user';
  showAlert('Welcome Back', 'Signed in as ' + found.username + '.');
  return true;
}
function submit() { return mode === 'create' ? create() : signIn(); }
function create() {
  const u = user.trim();
  if (accounts.some(a => a.username.toLowerCase() === u.toLowerCase())) { showAlert('Username Taken', 'An Apple account named “' + u + '” already exists. Sign in instead.'); return false; }
  if (u.length < 3) { showAlert('Username Too Short', 'Your username needs at least 3 characters.'); focus = 'user'; return false; }
  if (pass.length < 4) { showAlert('Password Too Short', 'Your password needs at least 4 characters.'); focus = 'pass'; return false; }
  remember({ username: u, password: pass, created: Date.now() });
  user = pass = ''; focus = 'user';
  showAlert('Welcome, ' + u, 'Your Apple account is ready.');
  return true;
}
function type(a) {
  if (!a || a === true) return false;
  if (a === 'return') { if (focus === 'user') { focus = 'pass'; resetKeyboard(false); return false; } return submit(); }
  if (focus === 'user') user = applyAction(user, a, { multiline: false }).slice(0, 32);
  else pass = applyAction(pass, a, { multiline: false }).slice(0, 32);
  return false;
}
// Each returns true once the account was created.
export function accountTap(x, y) {
  if (y >= KB_Y) return type(keyboardTap(x, y));
  if (y >= SEG_Y && y < SEG_Y + 30) { const m = x < 160 ? 'create' : 'signin'; if (m !== mode) { mode = m; pass = ''; focus = 'user'; resetKeyboard(false); } return false; }
  if (y >= BTN_Y && y < BTN_Y + 40) return submit();
  if (y >= USER_Y - 6 && y < USER_Y + 38) { focus = 'user'; resetKeyboard(false); }
  else if (y >= PASS_Y - 6 && y < PASS_Y + 38) { focus = 'pass'; resetKeyboard(false); }
  return false;
}
export function accountKey(e) { const a = keyAction(e); if (!a) return null; return type(a); }
resetKeyboard(false);
