/* =====================================================================
   audio.js  -  background music + Web Audio fallback + ON/OFF button
   ===================================================================== */
(() => {
  const FOLDER = '';
  const DEBUG = true;

  const MUSIC = {
    intro:   'intro.mp3.mpeg',
    forest:  'forest.mp3.mpeg',
    snowman: 'snowman.mp3.mpeg',
    tree:    'tree.mp3.mpeg',
    letter:  'letter.mp3.mpeg',
    gift:    'letter.mp3.mpeg',
    receive: 'letter.mp3.mpeg'
  };

  const SFX = {
    untie: '',
    burst: '',
    tada:  ''
  };
  const HAS_SFX = Object.values(SFX).some(Boolean);
  const MAXVOL = 0.5;

  const log = (...args) => { if (DEBUG) console.log('[audio]', ...args); };
  const warn = (...args) => { if (DEBUG) console.warn('[audio]', ...args); };

  let on = true;
  try { on = localStorage.getItem('xmas-sound') !== 'off'; } catch (e) {}

  let unlocked = false;
  let track = '';
  let fader = 0;
  let mode = 'idle'; // 'mp3' | 'chime' | 'err' | 'off'
  let scene = (typeof window.curName === 'string' && window.curName) || 'intro';

  const bgm = new Audio();
  bgm.loop = true;
  bgm.volume = 0;
  bgm.preload = 'auto';

  /* ---------- Web Audio fallback chime (when MP3 is missing/broken) ---------- */
  let actx = null;
  let chimeTimer = null;
  let chimeStep = 0;
  const NOTES = [523.25, 659.25, 783.99, 659.25, 587.33, 783.99, 659.25, 523.25];

  function ensureAudioCtx() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!actx) actx = new Ctx();
    if (actx.state === 'suspended') actx.resume().catch(() => {});
    return actx;
  }

  function startChime() {
    if (!on || !unlocked) return;
    const ctx = ensureAudioCtx();
    if (!ctx || chimeTimer) return;
    mode = 'chime';
    paint();
    const playNote = () => {
      if (!on || !unlocked || document.hidden || mode !== 'chime') return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(NOTES[chimeStep % NOTES.length], now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.05, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.75);
      chimeStep++;
    };
    playNote();
    chimeTimer = setInterval(playNote, 650);
  }

  function stopChime() {
    clearInterval(chimeTimer);
    chimeTimer = null;
  }

  /* ---------- MP3 fader & sync ---------- */
  function fadeTo(v, ms, done) {
    clearInterval(fader);
    const from = bgm.volume;
    const steps = Math.max(1, Math.round(ms / 40));
    let i = 0;
    fader = setInterval(() => {
      i++;
      bgm.volume = Math.min(1, Math.max(0, from + (v - from) * i / steps));
      if (i >= steps) {
        clearInterval(fader);
        done && done();
      }
    }, 40);
  }

  function sync() {
    if (!unlocked) return;
    if (!on) {
      stopChime();
      fadeTo(0, 250, () => bgm.pause());
      mode = 'off';
      paint();
      return;
    }

    const file = MUSIC[scene];
    if (!file) {
      stopChime();
      fadeTo(0, 250, () => bgm.pause());
      return;
    }

    if (mode === 'mp3' && file === track && !bgm.paused) {
      fadeTo(MAXVOL, 300);
      return;
    }

    const url = FOLDER + file;
    const swap = () => {
      track = file;
      bgm.src = url;
      bgm.currentTime = 0;
      bgm.play()
        .then(() => {
          stopChime();
          mode = 'mp3';
          paint();
          log('playing MP3:', url);
          fadeTo(MAXVOL, 700);
        })
        .catch(err => {
          warn('MP3 play failed for', url, '-> using chime fallback:', err);
          mode = 'err';
          paint();
          startChime();
        });
    };

    (bgm.paused || bgm.volume < 0.02) ? swap() : fadeTo(0, 300, swap);
  }

  bgm.addEventListener('error', () => {
    warn('MP3 load error:', bgm.src, 'code:', bgm.error && bgm.error.code);
    if (on && unlocked) startChime();
  });

  function sfx(name) {
    if (!on || !unlocked || !SFX[name]) return;
    const a = new Audio(FOLDER + SFX[name]);
    a.volume = 0.9;
    a.play().catch(() => {});
  }

  /* ---------- unlock on first gesture ---------- */
  const unlock = () => {
    unlocked = true;
    if (typeof window.curName === 'string' && window.curName) scene = window.curName;
    ensureAudioCtx();
    sync();
  };
  addEventListener('pointerdown', unlock, true);
  addEventListener('keydown', unlock, true);

  /* ---------- hook script.js globals safely ---------- */
  function hookGlobals() {
    if (typeof window.go === 'function' && !window.go._audioHooked) {
      const _go = window.go;
      const wrapped = function (name) {
        scene = name;
        sync();
        return _go.apply(this, arguments);
      };
      wrapped._audioHooked = true;
      window.go = wrapped;
    }
    if (typeof window.reveal === 'function' && !window.reveal._audioHooked) {
      const _reveal = window.reveal;
      const wrapped = function () {
        const before = Boolean(window.opened);
        const r = _reveal.apply(this, arguments);
        if (!before && window.opened && HAS_SFX) {
          fadeTo(0.15, 300);
          sfx('untie');
          setTimeout(() => sfx('burst'), 1200);
          setTimeout(() => { sfx('tada'); fadeTo(MAXVOL, 1500); }, 3300);
        }
        return r;
      };
      wrapped._audioHooked = true;
      window.reveal = wrapped;
    }
  }
  hookGlobals();
  const hookTimer = setInterval(hookGlobals, 250);
  setTimeout(() => clearInterval(hookTimer), 5000);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      bgm.pause();
      stopChime();
    } else if (on && unlocked) {
      sync();
    }
  });

  /* ---------- ON / OFF button ---------- */
  const css = document.createElement('style');
  css.textContent = `
    #sndBtn{position:fixed;top:10px;right:10px;z-index:70;width:38px;height:38px;border-radius:50%;
      display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;color:#9dffbd;
      background:rgba(0,0,0,.55);border:1.5px solid rgba(53,224,111,.7);box-shadow:0 0 10px rgba(53,224,111,.4);
      -webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
    #sndBtn.off{color:#ff8fa0;border-color:rgba(255,45,74,.7);box-shadow:0 0 10px rgba(255,45,74,.4)}
    #sndBtn svg{width:20px;height:20px}`;
  document.head.appendChild(css);

  const btn = document.createElement('button');
  btn.id = 'sndBtn';
  btn.setAttribute('aria-label', 'Sound on or off');
  const SVG = extra => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/>${extra}</svg>`;

  function paint() {
    btn.innerHTML = on
      ? SVG('<path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>')
      : SVG('<path d="M17 9l5 6M22 9l-5 6"/>');
    btn.classList.toggle('off', !on);
    btn.title = on ? `Sound on (${mode})` : 'Sound off';
  }

  btn.onclick = (e) => {
    e.stopPropagation();
    on = !on;
    unlocked = true;
    try { localStorage.setItem('xmas-sound', on ? 'on' : 'off'); } catch (err) {}
    ensureAudioCtx();
    paint();
    sync();
  };

  paint();
  document.body.appendChild(btn);
})();