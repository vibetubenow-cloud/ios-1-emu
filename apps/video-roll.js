// Videos saved to the Camera Roll (from Talking Tom's recorder), kept in the browser's IndexedDB
// (too big for localStorage, where photos live). Newest first.
let videos = [];
let dbPromise = null;

function db() {
  if (!dbPromise) dbPromise = new Promise((ok, fail) => {
    const req = indexedDB.open('iphoneos-videos', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('videos', { keyPath: 'id' });
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
  return dbPromise;
}

export const videosReady = db().then(d => new Promise(ok => {
  const q = d.transaction('videos').objectStore('videos').getAll();
  q.onsuccess = () => { videos = (q.result || []).sort((a, b) => b.date - a.date); ok(); };
  q.onerror = () => ok();
})).catch(() => {});

export function rollVideos() { return videos; }

// In-memory extras (poster image, object URL) live in a side map so the stored records stay clean.
const extras = new WeakMap();
function extra(v) { let e = extras.get(v); if (!e) extras.set(v, e = {}); return e; }
export function posterOf(v) {
  const e = extra(v);
  if (!e.img) { e.img = new Image(); e.img.src = v.poster; }
  return e.img;
}
export function videoUrl(v) {
  const e = extra(v);
  return e.url || (e.url = URL.createObjectURL(v.blob));
}

export async function addVideo({ blob, poster, duration }) {
  const v = { id: Date.now() + '-' + Math.random().toString(36).slice(2), date: Date.now(), blob, poster, duration, ext: blob.type.includes('mp4') ? 'mp4' : 'webm' };
  const d = await db();
  await new Promise((ok, fail) => {
    const t = d.transaction('videos', 'readwrite');
    t.objectStore('videos').put(v);
    t.oncomplete = ok;
    t.onerror = () => fail(t.error);
  });
  videos.unshift(v);
  return v;
}

export async function deleteVideo(v) {
  videos = videos.filter(x => x !== v);
  const e = extras.get(v);
  if (e?.url) URL.revokeObjectURL(e.url);
  try { (await db()).transaction('videos', 'readwrite').objectStore('videos').delete(v.id); } catch {}
}

export function durationText(seconds) {
  const s = Math.max(0, Math.round(seconds || 0));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

// Get a saved video out of the pretend phone: the share sheet on phones (Save Video puts it in the
// real Photos), a download elsewhere. Must run from a tap.
export async function exportVideo(v) {
  const name = `talking-tom-${new Date(v.date).toISOString().slice(0, 19).replace(/[:T]/g, '-')}.${v.ext}`;
  const file = new File([v.blob], name, { type: v.blob.type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return 'shared'; }
    catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  const link = document.createElement('a');
  link.href = videoUrl(v);
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  return 'downloaded';
}
