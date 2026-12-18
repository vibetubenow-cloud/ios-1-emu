import { asset } from './paths.js';
// "You Can Think Pad": Baldi's three-problem quiz from MathGameScript.cs.
import { Queue, play } from './audio.js';

const $ = id => document.getElementById(id);
const voice = new Queue();
const rnd = n => Math.floor(Math.random() * n);
// Load every talking frame up front so the mouth never blanks while a new frame downloads.
const TALK = Array.from({ length: 24 }, (_, i) => asset('tex/talk' + i + '.png'));
// Baldi_Frown clip (played at half speed: 2.4 s, every other frame here) when he gets angry.
const FROWN = Array.from({ length: 36 }, (_, i) => asset('tex/frown/' + i + '.png'));
[...TALK, ...FROWN].forEach(src => { new Image().src = src; });

export function runMath(notebooks, { onWrong, spoop }) {
  return new Promise(done => {
    const el = $('math'), face = $('mathFace'), text = $('mathText'), ans = $('mathAnswer');
    const marks = [...el.querySelectorAll('.mark')];
    marks.forEach(m => (m.className = 'mark'));
    el.hidden = false;
    let problem = 0, solution = 0, impossible = false, wrong = 0, input = '', finished = false;
    if (notebooks === 1 && !spoop) voice.add('bal-intro');

    let frownAt = spoop ? -Infinity : null; // already angry: he keeps the finished frown
    const talk = setInterval(() => {
      const now = performance.now();
      // Baldi_Talk clip: 24 frames looping every 0.4 s while he speaks; Baldi_Frown once he's angry.
      const src = frownAt !== null ? FROWN[Math.min(35, Math.floor((now - frownAt) / 1000 * 15))]
        : TALK[voice.talking ? Math.floor(now / 1000 * 60) % 24 : 0];
      if (face.src !== src) face.src = src;
    }, 1000 / 60);

    function next() {
      problem++; input = ''; ans.textContent = '';
      if (problem > 3) {
        finished = true;
        text.textContent = wrong ? 'I GET ANGRIER FOR EVERY PROBLEM YOU GET WRONG' : 'WOW! YOU EXIST!';
        setTimeout(() => { clearInterval(talk); voice.clear(); el.hidden = true; done(wrong); }, wrong ? 2200 : 1400);
        return;
      }
      if (!spoop) voice.add('question-' + problem);
      impossible = problem === 3 && notebooks > 1;
      if (!impossible) {
        const a = rnd(10), b = rnd(10), plus = Math.random() < 0.5;
        solution = plus ? a + b : a - b;
        text.textContent = `SOLVE MATH Q${problem}:\n${a} ${plus ? '+' : '-'} ${b} =`;
        if (!spoop) voice.add('n' + a, plus ? 'plus' : 'minus', 'n' + b, 'equals');
      } else {
        const f = () => (Math.random() * 9999).toFixed(0);
        text.textContent = `SOLVE MATH Q${problem}:\n(${f()}${Math.random() < 0.5 ? '+' : '-'}${f()})×${f()}${'+'}${f()}=`;
        text.classList.add('glitch');
      }
      if (!impossible) text.classList.remove('glitch');
    }

    function check() {
      if (finished || problem > 3 || input === '' || input === '-') return;
      const ok = !impossible && Number(input) === solution;
      marks[problem - 1].classList.add(ok ? 'ok' : 'bad');
      voice.clear();
      if (ok) { if (!spoop) voice.add('praise-' + (1 + rnd(5))); }
      else { wrong++; spoop = true; if (frownAt === null) frownAt = performance.now(); onWrong(problem); }
      next();
    }

    const press = v => {
      if (finished) return;
      if (v === 'ok') return check();
      if (v === 'c') input = '';
      else if (v === '-') input = input.startsWith('-') ? input.slice(1) : '-' + input;
      else if (input.replace('-', '').length < 6) input += v;
      ans.textContent = input;
    };
    const onKey = e => {
      if (el.hidden) return;
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === '-') press('-');
      else if (e.key === 'Backspace') { input = input.slice(0, -1); ans.textContent = input; }
      else if (e.key === 'Enter') press('ok');
    };
    const pad = el.querySelector('.pad');
    const onPad = e => { const b = e.target.closest('button'); if (b) { e.preventDefault(); press(b.dataset.v); } };
    pad.addEventListener('pointerdown', onPad);
    window.addEventListener('keydown', onKey);
    const cleanup = () => { pad.removeEventListener('pointerdown', onPad); window.removeEventListener('keydown', onKey); };
    const origDone = done; done = w => { cleanup(); origDone(w); };
    next();
  });
}
export const stopVoice = () => voice.clear();
export { play };
