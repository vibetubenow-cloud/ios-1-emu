import { fill, text, roundRect, ui, showAlert, load, save } from '../ui.js';
import { addVideo } from './video-roll.js';

const ROOT = new URL('../iphone-os/talking-tom/', import.meta.url).href;
const COLUMNS = 4;
const SEQUENCES = {
  Cat_Angry: 26,
  Cat_Blink: 3,
  Cat_Drink: 81,
  Cat_Foot_Left: 30,
  Cat_Foot_Right: 30,
  Cat_Happy: 29,
  Cat_Happy_Simple: 25,
  Cat_Knockout: 81,
  Cat_Listen: 12,
  Cat_Scratch: 56,
  Cat_Sneeze: 14,
  Cat_Stomach: 34,
  Cat_Talk: 16,
  Cat_Zeh: 31,
};
const SOUNDS = [
  'angry', 'fall', 'p_belly1', 'p_belly2', 'p_drink_milk', 'p_foot3', 'p_foot4', 'p_meuu', 'p_noo',
  'p_sneeze', 'p_stars2s', 'p_yawn2_11a', 'p_yawn3_11a', 'pour_milk', 'purr',
  'slap1', 'slap2', 'slap3', 'slap4', 'slap5', 'slap6', 'tafel_kratzen',
];
const BUTTONS = {
  milk: 'controls/button_milk.png',
  info: 'controls/infobtn.png',
  mic: 'controls/mic.png',
  micOn: 'controls/mic_on.png',
  record: 'controls/rec0.png',
  stop: 'controls/stop.png',
};
const HELP = [
  'Talk and Tom repeats you.',
  'Stroke his head or belly.',
  'Poke his head, belly or feet.',
  'Pull his tail.',
  'Give him milk.',
  'Film a clip, up to 30 seconds.',
].join('\n');

// ---------- images: everything is fetched and decoded up front so nothing pops in late ----------
const images = new Map();
function loadImage(path) {
  let img = images.get(path);
  if (img) return img;
  img = new Image();
  img.decoding = 'async';
  img.ready = false;
  img.onload = () => { img.decode().catch(() => {}).finally(() => { img.ready = true; }); };
  img.src = ROOT + path;
  images.set(path, img);
  return img;
}
const atlas = name => loadImage(`sprites/${name}.webp`);
const ready = img => img?.ready && img.naturalWidth > 0;

// The room, Tom standing still and the buttons load with the phone, so the app opens fully drawn.
const room = loadImage('room.png');
atlas('Cat_Blink');
Object.values(BUTTONS).forEach(loadImage);
function preloadAll() {
  for (const name of Object.keys(SEQUENCES)) atlas(name);
}

// ---------- sound: decoded once, played through Web Audio (no per-tap loading) ----------
let audio = null;
let master = null;
let clipDestination = null;
const buffers = new Map();
let soundsRequested = false;
function audioContext() {
  if (!audio) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audio = new AC();
    master = audio.createGain();
    master.connect(audio.destination);
  }
  if (audio.state !== 'running') audio.resume().catch(() => {});
  return audio;
}
function preloadSounds() {
  if (soundsRequested || !audioContext()) return;
  soundsRequested = true;
  for (const name of SOUNDS) {
    fetch(`${ROOT}sounds/${name}_11025.wav`)
      .then(r => r.arrayBuffer())
      .then(data => new Promise((ok, fail) => audio.decodeAudioData(data, ok, fail)))
      .then(buf => buffers.set(name, buf))
      .catch(() => {});
  }
}
function playBuffer(buf, rate = 1, volume = 1) {
  const ac = audioContext();
  if (!ac || !buf) return null;
  const src = ac.createBufferSource();
  const gain = ac.createGain();
  src.buffer = buf;
  src.playbackRate.value = rate;
  gain.gain.value = volume;
  src.connect(gain);
  gain.connect(master);
  src.start();
  return src;
}

let opened = false;
let animation = null;
let pending = null;
let nextIdleAt = 0;
let hitCount = 0;
let rubCount = 0;
let gesture = null;
let effect = null;
let effectEndsAt = 0;
let soundTimeout = null;
let voice = null;

function now() { return performance.now(); }
// Messages use the phone's own alert, like any iPhone OS app.
function notify(message) {
  if (!ui.alert) showAlert(message, '', ['OK']);
}
function stopEffect() {
  clearTimeout(soundTimeout);
  soundTimeout = null;
  try { effect?.stop(); } catch {}
  effect = null;
  effectEndsAt = Math.min(effectEndsAt, now());
}
function playEffect(name, volume = 0.85) {
  stopEffect();
  const buf = buffers.get(name);
  const src = playBuffer(buf, 1, volume);
  if (!src) return;
  effect = src;
  effectEndsAt = now() + buf.duration * 1000;
  src.onended = () => { if (effect === src) effect = null; };
}
function stopVoicePlayback() {
  try { voice?.stop(); } catch {}
  voice = null;
}
function scheduleIdle(t = now()) {
  nextIdleAt = t + 7200 + Math.random() * 2600;
}
function playSequence(name, { loop = false, fps = 16, holdAt = null, from = 0 } = {}) {
  const t = now();
  scheduleIdle(t);
  animation = { name, start: t - from * 1000 / fps, loop, fps, holdAt };
}
// Animation and sound start together; if the frames aren't decoded yet, both wait for them.
function action(name, sound, options, after) {
  stopVoicePlayback();
  dropSpeech();
  clearTimeout(replyTimer); replyTimer = null; replyingUntil = 0;
  pending = { name, sound, options, after, at: now() };
  startPending();
}
function startPending() {
  if (!pending) return;
  const late = now() - pending.at > 1500;   // never hang on a file that failed to load
  if (!late && (!ready(atlas(pending.name)) || (pending.sound && !buffers.has(pending.sound)))) return;
  const { name, sound, options, after } = pending;
  pending = null;
  if (sound) playEffect(sound);
  playSequence(name, options);
  after?.();
}
function randomSlap() { return `slap${1 + Math.floor(Math.random() * 6)}`; }

function drawCat(c, t) {
  let name = 'Cat_Blink', frame = 0;
  if (animation) {
    const count = SEQUENCES[animation.name] || 1;
    let index = Math.floor(Math.max(0, t - animation.start) * animation.fps / 1000);
    if (animation.holdAt != null) index = Math.min(index, animation.holdAt);
    if (animation.loop) index %= count;
    else if (index >= count) {
      animation = null;
      scheduleIdle(t);
    }
    if (animation) { name = animation.name; frame = index; }
  }
  if (animation?.mouth && name === 'Cat_Talk') {
    const m = animation.mouth, i = Math.floor((t - m.start) / 1000 * m.perSecond);
    const open = Math.min(1, (m.levels[Math.min(i, m.levels.length - 1)] || 0) / (m.peak * .7));
    const target = Math.round(open * (SEQUENCES.Cat_Talk - 1));
    m.shown = Math.round((m.shown ?? 0) + (target - (m.shown ?? 0)) * .5);   // ease, so the mouth doesn't flicker
    frame = m.shown;
  }
  if (name === 'Cat_Blink') {
    const phase = Math.floor((t % 5100) / 130);
    frame = phase < 3 ? phase : 0;
  }
  let img = atlas(name);
  if (!ready(img)) { img = atlas('Cat_Blink'); frame = 0; }
  if (!ready(img)) return;
  const sx = (frame % COLUMNS) * 240;
  const sy = Math.floor(frame / COLUMNS) * 360;
  c.drawImage(img, sx, sy, 240, 360, 0, 0, 320, 480);
}

// ---------- microphone: tap, talk, tap; Tom repeats it ----------
// The microphone is only open while you talk. On iPhone an open microphone puts Safari in "call"
// audio, which turns every other sound down to the earpiece; closing it before Tom replies keeps
// his voice and the phone's sounds on the loudspeaker.
const MIC_KEY = 'talking-tom-mic';   // null = not asked yet, 'on' (allowed), 'off'
const MAX_TALK_MS = 10000;
const LISTEN_HOLD = 6;     // Cat_Listen frame with his paw at his ear
const VOICE_RATE = 1.45;   // higher and quicker
let micStarting = false;
let micSession = 0;
let speech = null;         // { rec, stream, chunks, start }
let replyTimer = null;
let replyingUntil = 0;

function micButtonOn() { return !!speech || micStarting; }

function talkButton() {
  if (speech) finishSpeech();
  else if (!micStarting) startTalking();
}

function askForMicrophone() {
  if (ui.alert) return;
  showAlert('Microphone Access', '"Talking Tom Cat" would like to use the microphone so Tom can repeat what you say.', ["Don't Allow", 'Allow'], (_, i) => {
    if (i !== 1) { save(MIC_KEY, 'off'); return; }
    // Let Safari ask now, then let go of the microphone until you tap it.
    openMicrophone().then(stream => { closeMicrophone(stream); save(MIC_KEY, 'on'); }).catch(microphoneBlocked);
  });
}

function setAudioSession(type) {
  try { if (navigator.audioSession) navigator.audioSession.type = type; } catch {}
}

// The phone keeps Safari's audio on 'playback' (ui.js), which refuses recording.
async function openMicrophone() {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no getUserMedia'), { name: 'NotFoundError' });
  setAudioSession('play-and-record');
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) {
    setAudioSession('playback');
    throw err;
  }
}

function closeMicrophone(stream) {
  stream?.getTracks().forEach(track => track.stop());
  setAudioSession('playback');
  wakeAudio();
}

function microphoneBlocked(err) {
  console.warn('Talking Tom microphone:', err);
  save(MIC_KEY, 'off');
  const blocked = err?.name === 'NotAllowedError' || err?.name === 'SecurityError';
  const retry = (_, i) => { if (i === 1) talkButton(); };
  if (blocked) {
    // Safari remembers a "Don't Allow" until the page reloads, so say where to change it.
    showAlert('Microphone Off', 'Tom can\'t hear you. Reload the page and tap Allow, or turn on the microphone in Settings > Safari.', ['OK', 'Try Again'], retry);
  } else if (err?.name === 'NotFoundError') {
    showAlert('No Microphone', 'This device doesn\'t have a microphone Tom can use.', ['OK']);
  } else if (err?.name === 'NotReadableError' || err?.name === 'AbortError') {
    showAlert('Microphone In Use', 'Another app is using the microphone. Close it and try again.', ['OK', 'Try Again'], retry);
  } else {
    showAlert('Microphone Unavailable', 'Tom can\'t use the microphone right now.', ['OK', 'Try Again'], retry);
  }
}

function recorderType() {
  return ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg']
    .find(type => window.MediaRecorder?.isTypeSupported?.(type)) || '';
}

async function startTalking() {
  audioContext();   // unlock Tom's speaker now, during the tap, for the reply later
  if (!window.MediaRecorder) { notify('Recording isn\'t supported here'); return; }
  const session = ++micSession;
  micStarting = true;
  let stream;
  try {
    stream = await openMicrophone();
  } catch (err) {
    micStarting = false;
    if (session === micSession) microphoneBlocked(err);
    return;
  }
  micStarting = false;
  if (!opened || session !== micSession) { closeMicrophone(stream); return; }
  let rec;
  try {
    const type = recorderType();
    rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
  } catch (err) {
    console.warn('Talking Tom recorder:', err);
    closeMicrophone(stream);
    notify('Recording isn\'t supported here');
    return;
  }
  save(MIC_KEY, 'on');
  const chunks = [];
  rec.addEventListener('dataavailable', e => { if (e.data.size) chunks.push(e.data); });
  speech = { rec, stream, chunks, start: now() };
  rec.start();
  stopEffect();
  stopVoicePlayback();
  playSequence('Cat_Listen', { fps: 13, holdAt: LISTEN_HOLD });   // paw up to his ear, held while you talk
}

// Stop without replying (leaving the app, or poking Tom mid-sentence).
function dropSpeech() {
  micSession++;
  micStarting = false;
  const done = speech;
  speech = null;
  if (!done) return;
  try { if (done.rec.state !== 'inactive') done.rec.stop(); } catch {}
  closeMicrophone(done.stream);
  if (animation?.name === 'Cat_Listen') animation = null;
}

// Paw down, then he says it back.
function finishSpeech() {
  const done = speech;
  if (!done) return;
  speech = null;
  playSequence('Cat_Listen', { fps: 13, from: LISTEN_HOLD + 1 });
  const lower = (SEQUENCES.Cat_Listen - LISTEN_HOLD - 1) * 1000 / 13;
  const readyAt = now() + lower;
  replyingUntil = readyAt + 3000;
  done.rec.addEventListener('stop', () => {
    closeMicrophone(done.stream);   // back to the loudspeaker before he talks
    if (!opened || !done.chunks.length) {
      replyingUntil = 0;
      if (opened) showAlert('Recording Failed', 'The microphone didn\'t record anything. Try again.', ['OK']);
      scheduleIdle();
      return;
    }
    const blob = new Blob(done.chunks, { type: done.rec.mimeType || done.chunks[0].type || 'audio/mp4' });
    clearTimeout(replyTimer);
    replyTimer = setTimeout(() => { replyTimer = null; if (opened) repeat(blob); }, Math.max(0, readyAt - now()));
  }, { once: true });
  try { done.rec.stop(); } catch { closeMicrophone(done.stream); replyingUntil = 0; }
}

// Run every frame: a take stops by itself at the time limit.
function checkSpeech(t) {
  if (speech && t - speech.start > MAX_TALK_MS) finishSpeech();
}

// iPhone can pause audio (switching the microphone on and off does it); taps wake it back up.
function wakeAudio() {
  if (audio && audio.state !== 'running') audio.resume().catch(() => {});
}

// Tom's reply plays through Web Audio, which was unlocked by your tap, so it can start later
// without another tap. A higher playback rate raises his pitch.
function repeat(blob) {
  const ac = audioContext();
  if (!ac) { replyingUntil = 0; return; }
  blob.arrayBuffer()
    .then(data => new Promise((ok, fail) => ac.decodeAudioData(data, ok, fail)))
    .then(buf => {
      replyingUntil = 0;
      if (!opened) return;
      // Mouth shapes follow his voice: Cat_Talk goes from closed (0) to wide open (15).
      const data = buf.getChannelData(0), step = Math.round(buf.sampleRate / 40), levels = [];
      let peak = 0.001;
      for (let i = 0; i < data.length; i += step) {
        let sum = 0; const end = Math.min(data.length, i + step);
        for (let j = i; j < end; j++) sum += data[j] * data[j];
        const lv = Math.sqrt(sum / (end - i)); levels.push(lv); if (lv > peak) peak = lv;
      }
      stopVoicePlayback();
      // Recordings are quiet next to his sound effects; bring the loudest part up to full.
      const src = playBuffer(buf, VOICE_RATE, Math.min(8, .9 / Math.max(.02, peak * 1.4)));
      if (!src) return;
      voice = src;
      playSequence('Cat_Talk', { loop: true, fps: 18 });
      const talk = animation;
      talk.mouth = { levels, peak, start: now(), perSecond: 40 * VOICE_RATE };
      src.onended = () => {
        if (voice !== src) return;
        voice = null;
        if (animation === talk) animation = null;
        scheduleIdle();
      };
    })
    .catch(err => {
      console.warn('Talking Tom voice:', err);
      replyingUntil = 0;
      notify('Tom couldn\'t play that back');
    });
}

// ---------- video clips ----------
const MAX_CLIP_MS = 30000;
let recorder = null;
let recordStartedAt = 0;
let recordTimeout = null;
let clip = null;         // finished clip being previewed: { url, blob, ext, video, duration }
let clipKeepAlive = null;
const PHOTOS_KEY = 'talking-tom-photos';   // null = not asked yet, 'on', 'off'

function clipType() {
  if (!window.MediaRecorder) return '';
  return ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    .find(type => MediaRecorder.isTypeSupported(type)) || '';
}

function startRecording() {
  const canvas = document.querySelector('#stage canvas');
  if (!canvas?.captureStream || !window.MediaRecorder) {
    notify('Video recording unavailable');
    return;
  }
  try {
    const tracks = canvas.captureStream(30).getVideoTracks();
    const ac = audioContext();
    if (ac?.createMediaStreamDestination) {
      if (ac.state !== 'running') ac.resume().catch(() => {});
      clipDestination = ac.createMediaStreamDestination();
      master.connect(clipDestination);
      // A constant, inaudible tone keeps the clip's sound track flowing between Tom's sounds;
      // Safari's recorder otherwise holds the picture back until the first sound plays.
      try {
        const osc = ac.createOscillator(), quiet = ac.createGain();
        quiet.gain.value = 0.0001;
        osc.connect(quiet).connect(clipDestination);
        osc.start();
        clipKeepAlive = osc;
      } catch {}
      tracks.push(...clipDestination.stream.getAudioTracks());
    }
    const stream = new MediaStream(tracks);
    const type = clipType();
    const rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 2500000 } : undefined);
    const chunks = [];
    rec.keep = false;
    rec.addEventListener('dataavailable', e => { if (e.data.size) chunks.push(e.data); });
    rec.addEventListener('stop', () => {
      stream.getTracks().forEach(track => track.stop());
      endClipAudio();
      if (recorder === rec) recorder = null;
      if (!rec.keep || !chunks.length || !opened) return;
      const mime = rec.mimeType || type || 'video/webm';
      showClip(new Blob(chunks, { type: mime.split(';')[0] }), mime.includes('mp4') ? 'mp4' : 'webm', (rec.stoppedAt - recordStartedAt) / 1000);
    }, { once: true });
    recorder = rec;
    recordStartedAt = now();
    rec.start();   // one piece at the end: Safari's pieces (with a timeslice) only play back in part
    recordTimeout = setTimeout(() => stopRecording(true), MAX_CLIP_MS);
  } catch {
    endClipAudio();
    recorder = null;
    notify('Video recording unavailable');
  }
}

function endClipAudio() {
  try { clipKeepAlive?.stop(); } catch {}
  clipKeepAlive = null;
  if (clipDestination) { try { master?.disconnect(clipDestination); } catch {} clipDestination = null; }
}

function stopRecording(keep) {
  clearTimeout(recordTimeout);
  recordTimeout = null;
  if (recorder && recorder.state !== 'inactive') {
    recorder.keep = keep;
    recorder.stoppedAt = now();
    recorder.stop();
  } else recorder = null;
}

function showClip(blob, ext, duration) {
  closeClip();
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.src = url;
  video.loop = true;
  video.playsInline = true;
  video.play().catch(() => {});
  clip = { url, blob, ext, video, duration };
}

function closeClip() {
  if (!clip) return;
  clip.video.pause();
  clip.video.removeAttribute('src');
  clip.video.load();
  URL.revokeObjectURL(clip.url);
  clip = null;
}

// Save Video puts the clip in the phone's Camera Roll (Photos app), after asking for access once.
function saveClip() {
  if (!clip) return;
  const choice = load(PHOTOS_KEY, null);
  if (choice === 'on') { storeClip(); return; }
  const title = choice === null ? '"Talking Tom Cat" Would Like to Access Your Photos' : 'No Access to Photos';
  const message = choice === null ? 'Videos you save will appear in the Camera Roll.' : 'Allow Talking Tom Cat to save videos to your Photos?';
  showAlert(title, message, ["Don't Allow", 'OK'], (_, i) => {
    save(PHOTOS_KEY, i === 1 ? 'on' : 'off');
    if (i === 1) storeClip();
  });
}

async function storeClip() {
  const c = clip;
  if (!c || c.saving) return;
  c.saving = true;
  // A small still for the Camera Roll thumbnail, taken from the preview.
  let poster = '';
  try {
    const v = c.video, cv = document.createElement('canvas');
    const w = v.videoWidth || 320, h = v.videoHeight || 480, s = Math.min(1, 240 / Math.max(w, h));
    cv.width = Math.round(w * s); cv.height = Math.round(h * s);
    cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
    poster = cv.toDataURL('image/jpeg', .8);
  } catch {}
  try {
    await addVideo({ blob: c.blob, poster, duration: c.duration });
    if (clip === c) closeClip();
    scheduleIdle();
    showAlert('Saved to Photos', 'Your video is in the Camera Roll.', ['OK']);
  } catch (err) {
    console.warn('Talking Tom save:', err);
    c.saving = false;
    notify('Couldn\'t save the video');
  }
}

const CLIP_BUTTONS = { discard: [24, 418, 128, 40], save: [168, 418, 128, 40] };
function inRect([x, y, w, h], px, py) { return px >= x && px <= x + w && py >= y && py <= y + h; }

function drawClip(c) {
  fill('#000', 0, 0, 320, 480);
  const v = clip.video;
  const fx = 40, fy = 34, fw = 240, fh = 360;
  if (v.readyState >= 2 && v.videoWidth) {
    const s = Math.min(fw / v.videoWidth, fh / v.videoHeight);
    const w = v.videoWidth * s, h = v.videoHeight * s;
    c.drawImage(v, fx + (fw - w) / 2, fy + (fh - h) / 2, w, h);
  }
  if (v.paused) {
    c.save();
    c.fillStyle = 'rgba(0,0,0,.5)';
    c.beginPath(); c.arc(160, 214, 28, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#fff';
    c.beginPath(); c.moveTo(151, 200); c.lineTo(175, 214); c.lineTo(151, 228); c.closePath(); c.fill();
    c.restore();
  }
  const btn = (r, label, top, bottom) => {
    const g = c.createLinearGradient(0, r[1], 0, r[1] + r[3]);
    g.addColorStop(0, top); g.addColorStop(1, bottom);
    roundRect(c, ...r, 8, g, 'rgba(0,0,0,.7)');
    text(label, r[0] + r[2] / 2, r[1] + r[3] / 2, 16, '#fff', 'center', '700');
  };
  btn(CLIP_BUTTONS.discard, 'Delete', '#e0605a', '#a8231d');
  btn(CLIP_BUTTONS.save, clip.saving ? 'Saving…' : 'Save Video', '#6f93cf', '#2d5aa6');
}

function clipTap(x, y) {
  if (inRect(CLIP_BUTTONS.discard, x, y)) { closeClip(); scheduleIdle(); return; }
  if (inRect(CLIP_BUTTONS.save, x, y)) { saveClip(); return; }
  if (y > 34 && y < 394) {
    const v = clip.video;
    if (v.paused) v.play().catch(() => {}); else v.pause();
  }
}

// ---------- buttons, help, toast ----------
function drawControls(c, t) {
  const y = 407;
  const draw = (file, x) => { const img = loadImage(file); if (ready(img)) c.drawImage(img, x, y, 60, 60); };
  draw(BUTTONS.milk, 10);
  draw(micButtonOn() ? BUTTONS.micOn : BUTTONS.mic, 85);
  draw(BUTTONS.info, 175);
  draw(recorder ? BUTTONS.stop : BUTTONS.record, 250);
  if (recorder) {
    const progress = Math.min(1, (t - recordStartedAt) / MAX_CLIP_MS);
    c.save();
    c.strokeStyle = '#e33'; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.arc(280, 436, 24, -Math.PI / 2, -Math.PI / 2 + progress * Math.PI * 2); c.stroke();
    c.restore();
  }
}


function startIdle() {
  if (animation || pending || speech || voice || recorder || clip || ui.alert) return;
  const sneeze = Math.random() < .27;
  action(sneeze ? 'Cat_Sneeze' : 'Cat_Zeh', sneeze ? 'p_sneeze' : `p_yawn${Math.random() < .5 ? '2' : '3'}_11a`);
}

function zoneAt(x, y) {
  if (x > 224 && y > 300 && y < 425) return 'tail';
  if (y < 248) return 'head';
  if (y < 365) return 'body';
  return 'feet';
}

function buttonAt(x, y) {
  if (y < 407 || y > 467) return null;
  if (x >= 10 && x <= 70) return 'milk';
  if (x >= 85 && x <= 145) return 'microphone';
  if (x >= 175 && x <= 235) return 'info';
  if (x >= 250 && x <= 310) return 'record';
  return null;
}

function interact(x, y) {
  audioContext();
  wakeAudio();
  const button = buttonAt(x, y);
  if (button === 'milk') {
    action('Cat_Drink', 'pour_milk', { fps: 17 }, () => {
      soundTimeout = setTimeout(() => playEffect('p_drink_milk'), 1250);
    });
  } else if (button === 'microphone') {
    talkButton();
  } else if (button === 'info') {
    showAlert('How to Play', HELP, ['OK'], () => scheduleIdle());
  } else if (button === 'record') {
    recorder ? stopRecording(true) : startRecording();
  } else if (y < 248) {
    hitCount++;
    if (hitCount % 4 === 0) action('Cat_Angry', Math.random() < .5 ? 'angry' : 'p_noo');
    else action('Cat_Knockout', randomSlap(), { fps: 18 });
  } else if (y < 365) {
    action('Cat_Stomach', `p_belly${1 + Math.floor(Math.random() * 2)}`);
  } else {
    const left = x < 160;
    action(left ? 'Cat_Foot_Left' : 'Cat_Foot_Right', left ? 'p_foot3' : 'p_foot4');
  }
}

let askTimer = null;

export default {
  open() {
    opened = true;
    gesture = null;
    pending = null;
    scheduleIdle();
    preloadAll();
    preloadSounds();
    clearTimeout(askTimer);
    if (load(MIC_KEY, null) === null) askTimer = setTimeout(() => { if (opened) askForMicrophone(); }, 650);
  },

  close() {
    opened = false;
    gesture = null;
    pending = null;
    clearTimeout(askTimer);
    clearTimeout(replyTimer); replyTimer = null; replyingUntil = 0;
    stopEffect();
    stopVoicePlayback();
    dropSpeech();
    stopRecording(false);
    closeClip();
    animation = null;
  },

  draw() {
    const c = ui.ctx;
    const t = now();
    if (clip) { drawClip(c); return; }
    fill('#372c25');
    if (ready(room)) c.drawImage(room, 0, 0, 320, 480);
    startPending();
    checkSpeech(t);
    if (recorder && audio && audio.state === 'suspended') audio.resume().catch(() => {});   // keep the clip's sound going
    drawCat(c, t);
    drawControls(c, t);
    if (!animation && t >= nextIdleAt) startIdle();
  },

  press(x, y) {
    wakeAudio();
    if (clip || buttonAt(x, y)) return false;
    gesture = { x, y, zone: zoneAt(x, y), triggered: false };
    return true;
  },

  move(x, y) {
    if (!gesture || gesture.triggered) return;
    const dx = x - gesture.x, dy = y - gesture.y;
    if (Math.hypot(dx, dy) < 12) return;
    gesture.triggered = true;
    if (gesture.zone === 'tail' && (dy > 8 || dx > 18)) {
      action('Cat_Knockout', 'fall', { fps: 18 }, () => {
        soundTimeout = setTimeout(() => playEffect('p_stars2s'), 520);
      });
      return;
    }
    rubCount++;
    const sequence = rubCount % 3 === 0 ? 'Cat_Scratch' : rubCount % 2 ? 'Cat_Happy' : 'Cat_Happy_Simple';
    action(sequence, sequence === 'Cat_Scratch' ? 'tafel_kratzen' : 'purr');
  },

  tap(x, y) {
    if (clip) clipTap(x, y);
    else interact(x, y);
  },
};
