// The firmware's recovered files live in a few big pack files (iphone-os/recovered-packs/)
// instead of ~1,700 loose files. index.json maps each original path to [pack, offset, length];
// a file is read with an HTTP Range request for just its bytes.
const DIR = 'iphone-os/recovered-packs/';
const PREFIX = 'iphone-os/recovered/';
const MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', mp3: 'audio/mpeg', m4a: 'audio/mp4', m4r: 'audio/mp4',
  mp4: 'video/mp4', m4v: 'video/mp4', pdf: 'application/pdf', ttf: 'font/ttf', json: 'application/json', txt: 'text/plain; charset=utf-8',
  xml: 'text/xml', plist: 'text/xml', strings: 'text/plain; charset=utf-8', conf: 'text/plain; charset=utf-8', html: 'text/html', css: 'text/css',
};
let indexP = null;
const index = () => indexP ||= fetch(DIR + 'index.json').then(r => r.json());
const key = path => path.startsWith(PREFIX) ? path.slice(PREFIX.length) : path;
const mimeOf = path => MIME[path.split('.').pop().toLowerCase()] || 'application/octet-stream';
const wholePacks = {};   // only used if the host ignores Range requests

export const isPacked = path => path.startsWith(PREFIX);

// Bytes [start, end] (inclusive, relative to the file) of a recovered file, as a Blob.
export async function packedBlob(path, start = 0, end = Infinity) {
  const { packs, files } = await index();
  const entry = files[key(path)];
  if (!entry) throw new Error('Not in recovered packs: ' + path);
  const [k, off, len] = entry;
  if (!len || start >= len) return new Blob([], { type: mimeOf(path) });
  const a = off + start, b = off + Math.min(len - 1, end);
  const url = DIR + packs[k];
  let buf;
  if (wholePacks[k]) buf = (await wholePacks[k]).slice(a, b + 1);
  else {
    const res = await fetch(url, { headers: { Range: `bytes=${a}-${b}` } });
    if (res.status === 206) buf = await res.arrayBuffer();
    else if (res.ok) { wholePacks[k] = res.arrayBuffer(); buf = (await wholePacks[k]).slice(a, b + 1); }
    else throw new Error('HTTP ' + res.status + ' for ' + url);
  }
  return new Blob([buf], { type: mimeOf(path) });
}

const urls = {};
// A blob: URL for a whole recovered file (cached).
export function packedUrl(path) {
  return urls[key(path)] ||= packedBlob(path).then(b => URL.createObjectURL(b));
}

// An <img> whose src fills in once its bytes arrive. Until then it is not `naturalWidth`-ready.
export function packedImage(path) {
  const im = new Image();
  packedUrl(path).then(u => { im.src = u; }, () => {});
  return im;
}
