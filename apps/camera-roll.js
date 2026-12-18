// Photos taken with the Camera app, kept in the browser (newest first).
import { load, save } from '../ui.js';

let shots = load('camera-roll', []);
const cache = new Map();
const img = src => { let im = cache.get(src); if (!im) { im = new Image(); im.src = src; cache.set(src, im); } return im; };

export function rollImages() { return shots.map(img); }
export function rollSources() { return shots; }   // the photos' data URLs, newest first
export function addShot(dataUrl) {
  shots.unshift(dataUrl); shots = shots.slice(0, 30);
  while (shots.length) { try { localStorage.setItem('iphoneos-camera-roll', JSON.stringify(shots)); break; } catch { shots.pop(); } }
}
export function deleteShot(i) { shots.splice(i, 1); save('camera-roll', shots); }
