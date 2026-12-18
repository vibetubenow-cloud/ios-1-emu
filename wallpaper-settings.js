// Settings › Wallpaper: a "Wallpaper" row (the built-in pictures) and a "Camera Roll" row (your photos),
// each opening a grid. Lock screen and Home Screen can have different wallpapers.
// "None" leaves the Home Screen black and makes the lock screen show the battery.
// A Camera Roll photo is stored as 'photo:<data URL>'.
const STORE = 'iphoneos-wallpapers';

export function createWallpaperSettings({ ctx, W, art, wallpaperIds, helpers }) {
  const { topBar, text, roundRect, groupBg, groupRows, rollPhotos } = helpers;
  const options = ['none', 'wallLock', ...wallpaperIds.map(id => 'wall' + id)];
  const saved = (() => { try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; } })();
  const valid = k => typeof k === 'string' && (options.includes(k) || k.startsWith('photo:'));
  const state = {
    lock: valid(saved.lock) ? saved.lock : 'wallLock',
    home: valid(saved.home) ? saved.home : 'wall02',
  };
  let target = 'lock', view = 'menu';   // 'menu' | 'builtin' | 'roll'

  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(state)); } catch {} };
  const photoCache = new Map();
  function imageFor(key) {
    if (!key || key === 'none') return null;
    if (key.startsWith('photo:')) {
      let im = photoCache.get(key);
      if (!im) { im = new Image(); im.src = key.slice(6); photoCache.set(key, im); }
      return im.complete && im.naturalWidth ? im : null;
    }
    return art[key] || null;
  }
  const rollKeys = () => rollPhotos().map(src => 'photo:' + src);

  const COLS = 5, TW = 56, TH = 66, GAP_X = 7, GRID_X = (W - (COLS * TW + (COLS - 1) * GAP_X)) / 2, GRID_Y = 116, ROW_H = 72;
  const MENU_Y = 80, MENU_ROW = 70;

  function cover(im, x, y, w, h) {
    const s = Math.max(w / im.naturalWidth, h / im.naturalHeight), sw = w / s, sh = h / s;
    ctx.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
  }
  function thumbIcon(key) {
    return (x, y) => {
      const im = imageFor(key);
      if (im) cover(im, x - 3, y - 18, 56, 64); else { ctx.fillStyle = '#000'; ctx.fillRect(x - 3, y - 18, 56, 64); }
    };
  }

  function drawMenu() {
    groupBg(); topBar('Wallpaper');
    // Row icons are 56 x 64 previews; groupRows leaves room for a 29px icon, so the title is shifted by hand.
    ctx.save(); ctx.beginPath(); ctx.roundRect(9, MENU_Y, W - 18, MENU_ROW, 9); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#a9abad'; ctx.stroke(); ctx.clip();
    const cur = imageFor(state.lock);
    if (cur) cover(cur, 10, MENU_Y + 1, 62, MENU_ROW - 2); else { ctx.fillStyle = '#000'; ctx.fillRect(10, MENU_Y + 1, 62, MENU_ROW - 2); }
    ctx.restore();
    text('Wallpaper', 86, MENU_Y + MENU_ROW / 2, 17, '#000', 'left', '700');
    text('›', W - 19, MENU_Y + MENU_ROW / 2, 24, '#9a9a9a', 'right', '300');
    const y2 = MENU_Y + MENU_ROW + 22;
    groupRows(y2, [{ title: 'Camera Roll', chevron: true, detail: String(rollPhotos().length), icon: (x, y) => drawCameraGlyph(x, y) }]);
  }
  function drawCameraGlyph(x, y) {
    ctx.save(); ctx.fillStyle = '#8e939a';
    ctx.beginPath(); ctx.roundRect(x + 2, y + 9, 25, 16, 3); ctx.fill();
    ctx.fillRect(x + 9, y + 6, 10, 4);
    ctx.beginPath(); ctx.arc(x + 14.5, y + 17, 5, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.beginPath(); ctx.arc(x + 14.5, y + 17, 3, 0, Math.PI * 2); ctx.fillStyle = '#8e939a'; ctx.fill();
    ctx.restore();
  }
  function drawGrid(keys, title) {
    ctx.fillStyle = '#e8e8ed'; ctx.fillRect(0, 0, W, 480);
    topBar(title);
    // Lock Screen | Home Screen segmented control
    ['lock', 'home'].forEach((t, i) => {
      const x = 12 + i * 148, on = target === t;
      roundRect(ctx, x, 72, 148, 32, i ? [0, 7, 7, 0] : [7, 0, 0, 7], on ? '#3c6fb4' : '#fff', '#8a9db5');
      text(t === 'lock' ? 'Lock Screen' : 'Home Screen', x + 74, 88, 13, on ? '#fff' : '#3c6fb4', 'center', '700');
    });
    if (!keys.length) text('No Photos', W / 2, 220, 17, '#999', 'center', '700');
    keys.forEach((key, i) => {
      const col = i % COLS, row = Math.floor(i / COLS);
      const x = GRID_X + col * (TW + GAP_X), y = GRID_Y + row * ROW_H;
      if (y > 480) return;
      const im = imageFor(key);
      if (im) cover(im, x, y, TW, TH);
      else {
        ctx.fillStyle = '#000'; ctx.fillRect(x, y, TW, TH);
        if (key === 'none') text('None', x + TW / 2, y + TH / 2, 11, '#bbb', 'center', '700');
      }
      if (state[target] === key) {
        ctx.strokeStyle = '#2f7bf5'; ctx.lineWidth = 3; ctx.strokeRect(x + 1.5, y + 1.5, TW - 3, TH - 3);
      } else {
        ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1; ctx.strokeRect(x + .5, y + .5, TW - 1, TH - 1);
      }
    });
  }
  function draw() {
    if (view === 'menu') drawMenu();
    else if (view === 'builtin') drawGrid(options, 'Wallpaper');
    else drawGrid(rollKeys(), 'Camera Roll');
  }

  // Returns 'back' when the back button on the first page was tapped, otherwise handles the tap itself.
  function tap(x, y) {
    if (y >= 20 && y < 64 && x < 100) { if (view === 'menu') return 'back'; view = 'menu'; return; }
    if (view === 'menu') {
      if (y >= MENU_Y && y < MENU_Y + MENU_ROW) view = 'builtin';
      else if (y >= MENU_Y + MENU_ROW + 22 && y < MENU_Y + MENU_ROW + 66) view = 'roll';
      return;
    }
    if (y >= 72 && y < 104 && x >= 12 && x < 308) { target = x < 160 ? 'lock' : 'home'; return; }
    const col = Math.floor((x - GRID_X) / (TW + GAP_X)), row = Math.floor((y - GRID_Y) / ROW_H);
    if (col < 0 || col >= COLS || row < 0 || y < GRID_Y) return;
    const keys = view === 'builtin' ? options : rollKeys(), k = keys[row * COLS + col];
    if (k) { state[target] = k; save(); }
  }

  return {
    draw, tap,
    backLabel: () => view === 'menu' ? 'Settings' : 'Wallpaper',
    lockImage: () => imageFor(state.lock),
    homeImage: () => imageFor(state.home),
    // Photos › Use As Wallpaper. which: 'lock' | 'home' | 'both'; key: 'wallXX' or 'photo:<data URL>'.
    use(key, which) { if (which !== 'home') state.lock = key; if (which !== 'lock') state.home = key; save(); },
    resetAll() { state.lock = 'wallLock'; state.home = 'wall02'; save(); },
    reset() { target = 'lock'; view = 'menu'; },
  };
}
