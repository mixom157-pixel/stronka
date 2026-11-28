/* Radio jak w GTA – logika aplikacji (UI, odtwarzanie, import plików). */
'use strict';

const S = window.RadioSchedule;
const $ = (sel, el = document) => el.querySelector(sel);

// [nazwa, kolor, krótka etykieta na gęstym kole]
const DEFAULT_STATIONS = [
  ['Cocoteo FM', '#ff3d9a', 'COCO'],
  ['Back Country Radio', '#f2a33a', 'BCR'],
  ['AfroBank FM', '#2ee6a0', 'AFRO'],
  ['The Chamber 106.6', '#a45cff', '106.6'],
  ['Flash FM', '#28d7ff', 'FLASH'],
  ['Dirty South Classics', '#ff6a2b', 'DSC'],
  // Pozostałe stacje z gry (dodane w wersji 2)
  ['CircoLoco Records Radio', '#ff4fd8', 'CIRCO'],
  ['Emotion 98.3', '#ff7ab6', '98.3'],
  ['Gloriana Blues Radio', '#3d7bff', 'BLUES'],
  ['Honey FM', '#ffc93c', 'HONEY'],
  ['Kaleidoscope FM', '#b06bff', 'KFM'],
  ['Leonida Jazz Radio', '#d9a55b', 'JAZZ'],
  ['Radio La Ola', '#00c2b8', 'OLA'],
  ['Radio On-U', '#7dff6a', 'ON-U'],
  ['Stockyard FM', '#c8763a', 'STOCK'],
  ['Symphony FM', '#e8e3f0', 'SYM'],
  ['The Sniper of La Perle', '#ff4d4d', 'SNIPER'],
  ['The Vault Radio', '#9aa0b4', 'VAULT'],
  ['V-Rock', '#ff3b3b', 'V ROCK'],
  ['VCRR', '#ff9f1c', 'VCRR'],
  ['Vice City FM', '#ff5ec4', 'VC FM'],
  ['Worldwide FM', '#ffe14d', 'WW FM'],
  ['WKTT', '#9db4c0', 'WKTT'],
  ['The Wipe', '#5cffd6', 'WIPE']
];
const DEFAULTS_VERSION = 2;
const SHORT_LABELS = new Map(DEFAULT_STATIONS.map(([n, , s]) => [n.toLowerCase(), s]));
const PALETTE = ['#ff3d9a', '#ff2e4d', '#ff6a2b', '#f2a33a', '#ffe14d', '#9dff4d', '#2ee6a0', '#28d7ff', '#3d7bff', '#a45cff', '#ff5cf0', '#ffffff'];
const LS_KEY = 'gtaRadio.state';

const state = {
  stations: [],          // posortowane wg `order`
  files: new Map(),      // id -> metadane pliku
  schedCache: new Map(), // stationId -> { key, schedule }
  logoUrls: new Map(),   // stationId -> objectURL logo
  currentId: null,       // wybrana stacja
  on: false,             // radio włączone
  paused: false,         // wstrzymane z zewnątrz (ekran blokady, połączenie)
  playing: null,         // { stationId, itemId, kind, startedAt, duration, seekPending }
  objectUrl: null,
  hoverSlot: null,       // podgląd podczas przeciągania po kole
  needsGesture: false,
  panel: null            // null | { view: 'list' } | { view: 'edit', id }
};

const audio = $('#player');
let tuneToken = 0;
let internalChange = false;

/* ========================== Narzędzia ========================== */

function uid(prefix) {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function hexToRgba(hex, a) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
  const n = m ? parseInt(m[1], 16) : 0xff2e97;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(sec % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
function fmtClock(ms) {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
function fmtBytes(b) {
  if (b > 1e9) return (b / 1e9).toFixed(1).replace('.', ',') + ' GB';
  if (b > 1e6) return Math.round(b / 1e6) + ' MB';
  return Math.round(b / 1e3) + ' kB';
}
function plural(n, one, few, many) {
  if (n === 1) return one;
  const d = n % 10, dd = n % 100;
  return d >= 2 && d <= 4 && (dd < 12 || dd > 14) ? few : many;
}
function cleanName(filename) {
  return filename.replace(/\.[a-z0-9]{2,4}$/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Bez tytułu';
}
function guessType(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  const map = { mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', caf: 'audio/x-caf', ogg: 'audio/ogg' };
  return map[ext] || file.type || 'audio/mpeg';
}
/** Krótka etykieta na małą ikonę: z listy domyślnych albo wyliczona z nazwy. */
function shortLabel(name) {
  const known = SHORT_LABELS.get(name.toLowerCase());
  if (known) return known;
  const words = name.replace(/^(the|radio)\s+/i, '').replace(/\s+(fm|radio)$/i, '').split(/\s+/).filter(Boolean);
  if (!words.length) return name.slice(0, 5).toUpperCase();
  if (words.length === 1) return words[0].slice(0, 6).toUpperCase();
  return words.map(w => w[0]).join('').slice(0, 4).toUpperCase(); // inicjały
}

let toastTimer = null;
function toast(msg, action) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>`;
  if (action) {
    const b = document.createElement('button');
    b.textContent = action.label;
    b.onclick = () => { el.hidden = true; action.fn(); };
    el.appendChild(b);
  }
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, action ? 12000 : 3200);
}

function saveLocal() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify({ currentId: state.currentId }));
  } catch (e) { /* tryb prywatny */ }
}
function loadLocal() {
  try { return JSON.parse(localStorage.getItem(LS_KEY)) || {}; } catch (e) { return {}; }
}

/* ========================== Dane ========================== */

function station(id) { return state.stations.find(s => s.id === id) || null; }
function filesOf(stationId, kind) {
  const out = [];
  for (const f of state.files.values()) if (f.stationId === stationId && (!kind || f.kind === kind)) out.push(f);
  return out.sort((a, b) => a.addedAt - b.addedAt || (a.id < b.id ? -1 : 1));
}

function scheduleFor(st) {
  if (!st) return null;
  const tracks = filesOf(st.id, 'track');
  const jingles = filesOf(st.id, 'jingle');
  const key = st.seed + '|' + tracks.map(f => f.id + ':' + f.duration).join(',') + '|' + jingles.map(f => f.id + ':' + f.duration).join(',');
  const cached = state.schedCache.get(st.id);
  if (cached && cached.key === key) return cached.schedule;
  const schedule = S.buildSchedule({ seed: st.seed, tracks, jingles });
  state.schedCache.set(st.id, { key, schedule });
  return schedule;
}
function livePos(st, now = Date.now()) {
  const sch = scheduleFor(st);
  return sch ? S.positionAt(sch, st.epoch, now) : null;
}
function hasPlayable(st) { return !!scheduleFor(st); }

function newStation(name, color, order) {
  return {
    id: uid('s'),
    name,
    color,
    order,
    seed: (Math.random() * 4294967296) >>> 0,
    epoch: Date.now() - Math.floor(Math.random() * 86400000),
    logo: null,
    createdAt: Date.now()
  };
}

async function saveStation(st) {
  await DB.putStation(st);
  state.stations.sort((a, b) => a.order - b.order);
}

function logoUrl(st) {
  if (!st.logo) return null;
  let u = state.logoUrls.get(st.id);
  if (!u || u.blob !== st.logo) {
    if (u) URL.revokeObjectURL(u.url);
    u = { blob: st.logo, url: URL.createObjectURL(st.logo) };
    state.logoUrls.set(st.id, u);
  }
  return u.url;
}

/* ========================== Dźwięk: szum radiowy ========================== */

let actx = null;
let noiseBuf = null;
function getCtx() {
  if (!actx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try { actx = new AC(); } catch (e) { return null; }
  }
  return actx;
}
function makeNoiseBuffer(ctx) {
  const len = Math.floor(ctx.sampleRate * 2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let brown = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    brown = (brown + 0.02 * w) / 1.02;
    let v = w * 0.65 + brown * 3.0;
    if (Math.random() < 0.0015) v *= 3.5; // trzaski
    d[i] = v * 0.5;
  }
  return buf;
}
function playStatic(duration = 0.6) {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    if (ctx.state !== 'running') ctx.resume();
    if (!noiseBuf) noiseBuf = makeNoiseBuffer(ctx);
    const t = ctx.currentTime + 0.01;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, t);
    bp.frequency.exponentialRampToValueAtTime(900, t + duration);
    bp.Q.value = 0.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.03);
    g.gain.setValueAtTime(0.28, t + duration * 0.6);
    g.gain.linearRampToValueAtTime(0, t + duration);
    src.connect(bp).connect(g).connect(ctx.destination);
    src.start(t, Math.random() * 1.2, duration + 0.05);

    // Cichy „gwizd” strojenia
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(600 + Math.random() * 600, t);
    osc.frequency.exponentialRampToValueAtTime(2600 + Math.random() * 1200, t + duration * 0.8);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0, t);
    og.gain.linearRampToValueAtTime(0.025, t + 0.08);
    og.gain.linearRampToValueAtTime(0, t + duration * 0.85);
    osc.connect(og).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration);
  } catch (e) { /* bez szumu też zadziała */ }
}

/* Krótki cichy WAV – odblokowuje element <audio> w geście użytkownika (iOS). */
const SILENT_URL = (() => {
  const rate = 8000, n = 800;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
})();
let audioUnlocked = false;
function unlockAudio() {
  const ctx = getCtx();
  if (ctx && ctx.state !== 'running') { try { ctx.resume(); } catch (e) { /* */ } }
  if (audioUnlocked) return;
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
  } catch (e) { /* starsze iOS */ }
  if (!audio.src || audio.paused) {
    audio.src = SILENT_URL;
    const p = audio.play();
    if (p && p.then) p.then(() => { audioUnlocked = true; }, () => {});
  }
}

/* ========================== Odtwarzanie ========================== */

function setSrc(url) {
  const old = state.objectUrl;
  state.objectUrl = url;
  audio.src = url || '';
  if (!url) { audio.removeAttribute('src'); audio.load(); }
  if (old) setTimeout(() => URL.revokeObjectURL(old), 1000);
}

async function tune(id, { user = false, noise = true } = {}) {
  const st = station(id);
  if (!st) return;
  if (user) unlockAudio();
  const changed = state.currentId !== id || !state.on;
  if (!changed && !state.paused && !state.needsGesture && state.playing) return; // już gra
  state.currentId = id;
  state.on = true;
  state.paused = false;
  saveLocal();
  if (noise && changed) playStatic();
  renderAll();
  await playLive();
}

async function playLive() {
  const st = station(state.currentId);
  const pos = livePos(st);
  if (!pos) {
    ++tuneToken;
    stopAudioOnly();
    state.playing = null;
    updateMediaSession();
    renderCenter();
    return;
  }
  await playPos(st, pos);
}

async function playPos(st, pos) {
  const token = ++tuneToken;
  let blob = null;
  try { blob = await DB.getBlob(pos.item.id); } catch (e) { console.error(e); }
  if (token !== tuneToken || !state.on) return;
  if (!blob) {
    toast('Brak pliku w pamięci – pomijam.');
    const sch = scheduleFor(st);
    if (sch) setTimeout(() => token === tuneToken && playPos(st, S.nextPosition(sch, st.epoch, pos)), 300);
    return;
  }
  state.playing = {
    stationId: st.id,
    itemId: pos.item.id,
    kind: pos.item.kind,
    startedAt: pos.startedAt,
    duration: pos.item.duration,
    seekPending: true
  };
  internalChange = true;
  setSrc(URL.createObjectURL(blob));
  updateMediaSession();
  renderCenter();
  try {
    await audio.play();
    state.needsGesture = false;
    audioUnlocked = true;
  } catch (e) {
    if (token === tuneToken && e && e.name === 'NotAllowedError') {
      state.needsGesture = true;
      renderCenter();
    }
  } finally {
    if (token === tuneToken) internalChange = false;
  }
}

function seekToLive() {
  const p = state.playing;
  if (!p) return;
  const off = (Date.now() - p.startedAt) / 1000;
  const dur = isFinite(audio.duration) ? audio.duration : p.duration / 1000;
  if (off > 0.25) {
    try { audio.currentTime = Math.min(off, Math.max(0, dur - 0.25)); } catch (e) { /* */ }
  }
  p.seekPending = false;
  updatePositionState();
}

function stopAudioOnly() {
  internalChange = true;
  audio.pause();
  setSrc(null);
  internalChange = false;
}

function radioOff() {
  ++tuneToken;
  if (state.on) playStatic(0.35);
  state.on = false;
  state.paused = false;
  state.playing = null;
  stopAudioOnly();
  if ('mediaSession' in navigator) {
    try { navigator.mediaSession.playbackState = 'none'; navigator.mediaSession.metadata = null; } catch (e) { /* */ }
  }
  saveLocal();
  renderAll();
}

function turnOn(user) {
  let id = state.currentId;
  if (!station(id)) id = (state.stations.find(hasPlayable) || state.stations[0] || {}).id;
  if (id) tune(id, { user });
}

function stepStation(dir, { user = false, onlyPlayable = false } = {}) {
  const list = state.stations;
  const n = list.length;
  if (!n) return;
  let idx = list.findIndex(s => s.id === state.currentId);
  if (idx < 0) idx = dir > 0 ? -1 : 0;
  const anyPlayable = list.some(hasPlayable);
  for (let k = 1; k <= n; k++) {
    const st = list[(((idx + dir * k) % n) + n) % n];
    if (!onlyPlayable || !anyPlayable || hasPlayable(st)) return tune(st.id, { user });
  }
}

/** Gdy utwór się kończy – kolejny element z harmonogramu. */
function advance() {
  if (!state.on || !state.playing) return;
  const st = station(state.playing.stationId);
  const sch = scheduleFor(st);
  if (!sch) { playLive(); return; }
  let pos = S.positionAt(sch, st.epoch, Date.now() + 300);
  if (pos.item.id === state.playing.itemId && pos.startedAt === state.playing.startedAt) {
    // Plik skończył się odrobinę przed czasem z harmonogramu – bierzemy następny od początku.
    pos = S.nextPosition(sch, st.epoch, pos);
  }
  playPos(st, pos);
}

/** Po wznowieniu (np. z ekranu blokady) – dogoń „antenę”. */
function resyncAfterResume() {
  const st = station(state.currentId);
  const pos = livePos(st);
  const p = state.playing;
  if (!pos) return;
  if (p && p.itemId === pos.item.id && p.startedAt === pos.startedAt) seekToLive();
  else playPos(st, pos);
}

/* Poprawka długości, jeśli przeglądarka zmierzyła inaczej niż przy imporcie. */
function maybeFixDuration(p, realSec) {
  const f = state.files.get(p.itemId);
  if (!f || !isFinite(realSec) || realSec <= 0) return;
  if (Math.abs(f.duration - realSec) > 1.5) {
    f.duration = realSec;
    DB.putFileMeta(f).catch(() => {});
  }
}

audio.addEventListener('loadedmetadata', () => {
  const p = state.playing;
  if (!p || audio.src === SILENT_URL) return;
  maybeFixDuration(p, audio.duration);
  if (p.seekPending) seekToLive();
});
audio.addEventListener('playing', () => {
  const p = state.playing;
  if (p && p.seekPending && audio.readyState >= 1) seekToLive();
  if ('mediaSession' in navigator && state.on) try { navigator.mediaSession.playbackState = 'playing'; } catch (e) { /* */ }
});
audio.addEventListener('ended', () => {
  if (audio.src === SILENT_URL) return;
  advance();
});
audio.addEventListener('pause', () => {
  if (internalChange || audio.ended || !state.on || audio.src === SILENT_URL) return;
  if (!state.playing || state.playing.seekPending) return; // zmiana źródła, nie pauza
  state.paused = true;
  if ('mediaSession' in navigator) try { navigator.mediaSession.playbackState = 'paused'; } catch (e) { /* */ }
  renderCenter();
});
audio.addEventListener('play', () => {
  if (state.paused && state.on) {
    state.paused = false;
    resyncAfterResume();
    renderCenter();
  }
});
audio.addEventListener('error', () => {
  if (!state.on || !state.playing || audio.src === SILENT_URL || !audio.src) return;
  const f = state.files.get(state.playing.itemId);
  toast(`Nie można odtworzyć: ${f ? f.name : 'plik'}`);
  const st = station(state.playing.stationId);
  const sch = scheduleFor(st);
  const pos = sch && S.positionAt(sch, st.epoch, Date.now());
  if (pos) setTimeout(() => state.on && playPos(st, S.nextPosition(sch, st.epoch, pos)), 800);
});

/* Co kilka sekund: jeśli coś mocno się rozjechało (np. iOS uśpił aplikację), dogoń antenę. */
setInterval(() => {
  const p = state.playing;
  if (!state.on || state.paused || state.needsGesture || !p || p.seekPending) return;
  if (audio.ended) { advance(); return; } // zgubione zdarzenie „ended” (np. w tle)
  if (audio.paused) return;
  const st = station(p.stationId);
  const pos = livePos(st);
  if (pos && pos.item.id === p.itemId && pos.startedAt === p.startedAt) {
    const drift = audio.currentTime - pos.offset / 1000;
    if (Math.abs(drift) > 8) seekToLive();
  }
}, 4000);

/* ========================== Media Session ========================== */

const artCache = new Map();
function artworkFor(st) {
  const key = st.id + '|' + st.color + '|' + st.name + '|' + (st.logo ? st.logo.size : 0);
  const c = artCache.get(st.id);
  if (c && c.key === key) return Promise.resolve(c.url);
  return new Promise(resolve => {
    const size = 512;
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const g = cv.getContext('2d');
    const draw = img => {
      const grd = g.createRadialGradient(size / 2, size / 2, 40, size / 2, size / 2, size * 0.7);
      grd.addColorStop(0, '#2a0f4a');
      grd.addColorStop(1, '#0b0614');
      g.fillStyle = grd;
      g.fillRect(0, 0, size, size);
      g.save();
      g.beginPath();
      g.arc(size / 2, size / 2, size * 0.4, 0, Math.PI * 2);
      g.closePath();
      g.shadowColor = st.color;
      g.shadowBlur = 40;
      g.lineWidth = 16;
      g.strokeStyle = st.color;
      g.stroke();
      g.clip();
      if (img) {
        g.drawImage(img, size * 0.1, size * 0.1, size * 0.8, size * 0.8);
      } else {
        g.fillStyle = st.color;
        g.font = 'italic 900 64px -apple-system, Helvetica, Arial, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const words = st.name.toUpperCase().split(/\s+/);
        const lines = [];
        let line = '';
        for (const w of words) {
          const t = line ? line + ' ' + w : w;
          if (g.measureText(t).width > size * 0.66 && line) { lines.push(line); line = w; } else line = t;
        }
        if (line) lines.push(line);
        const lh = 70;
        lines.slice(0, 4).forEach((l, i, arr) => g.fillText(l, size / 2, size / 2 + (i - (arr.length - 1) / 2) * lh, size * 0.7));
      }
      g.restore();
      cv.toBlob(b => {
        if (!b) return resolve(null);
        if (c) URL.revokeObjectURL(c.url);
        const url = URL.createObjectURL(b);
        artCache.set(st.id, { key, url });
        resolve(url);
      }, 'image/png');
    };
    const lu = logoUrl(st);
    if (lu) {
      const img = new Image();
      img.onload = () => draw(img);
      img.onerror = () => draw(null);
      img.src = lu;
    } else draw(null);
  });
}

function nowTitle() {
  const p = state.playing;
  if (!p) return null;
  const f = state.files.get(p.itemId);
  if (p.kind === 'jingle') return f ? `${f.name}` : 'Przerywnik';
  return f ? f.name : '—';
}

async function updateMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const st = station(state.currentId);
  if (!state.on || !st) return;
  const title = nowTitle() || 'Brak utworów';
  const base = new URL('icons/icon-512.png', location.href).href;
  const meta = { title, artist: st.name, album: 'Radio GTA', artwork: [{ src: base, sizes: '512x512', type: 'image/png' }] };
  try { navigator.mediaSession.metadata = new MediaMetadata(meta); } catch (e) { /* */ }
  const art = await artworkFor(st).catch(() => null);
  if (art && state.currentId === st.id && state.on) {
    meta.artwork = [{ src: art, sizes: '512x512', type: 'image/png' }, { src: base, sizes: '512x512', type: 'image/png' }];
    try { navigator.mediaSession.metadata = new MediaMetadata(meta); } catch (e) { /* */ }
  }
  updatePositionState();
}

function updatePositionState() {
  if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
  const p = state.playing;
  try {
    if (!p) { navigator.mediaSession.setPositionState(); return; }
    const duration = p.duration / 1000;
    const position = Math.min(duration, Math.max(0, (Date.now() - p.startedAt) / 1000));
    navigator.mediaSession.setPositionState({ duration, position, playbackRate: 1 });
  } catch (e) { /* */ }
}

function setupMediaSession() {
  if (!('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;
  const set = (action, fn) => { try { ms.setActionHandler(action, fn); } catch (e) { /* nieobsługiwana akcja */ } };
  set('play', () => {
    if (!state.on) turnOn(false);
    else { audio.play().catch(() => {}); }
  });
  set('pause', () => { audio.pause(); });
  set('stop', () => radioOff());
  // Przyciski następny / poprzedni przełączają STACJE (jak w grze).
  set('nexttrack', () => stepStation(1, { onlyPlayable: true }));
  set('previoustrack', () => stepStation(-1, { onlyPlayable: true }));
  // Wyłączamy przewijanie – radio na żywo.
  set('seekbackward', null);
  set('seekforward', null);
  set('seekto', null);
}

/* ========================== Koło stacji ========================== */

const wheel = $('#wheel');
function slots() {
  // Slot 0 = „Wyłącz radio” (na górze, jak w grze), dalej stacje.
  return [{ off: true }].concat(state.stations.map(st => ({ st })));
}

/*
 * Koło w stylu gry: jeden ciemny pierścień podzielony na segmenty,
 * w każdym płaski, kolorowy znak stacji. Wybrany segment świeci.
 * Wymiary to ułamki średnicy koła (W).
 */
const RING_IN = 0.255;   // wewnętrzny promień pierścienia
const RING_OUT = 0.5;    // zewnętrzny
const LABEL_R = 0.38;    // promień, na którym stoją znaki stacji

function wheelLayout(n) {
  const step = 360 / n;
  return { step, pos: i => ({ angle: i * step }) };
}

function renderWheelLines(n) {
  let svg = $('#wheel-lines');
  if (!svg) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.id = 'wheel-lines';
    svg.setAttribute('class', 'wheel-lines');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('aria-hidden', 'true');
    wheel.insertBefore(svg, $('#wheel-items'));
  }
  const step = 360 / n;
  let lines = '';
  for (let i = 0; i < n; i++) {
    const a = ((i * step - step / 2) * Math.PI) / 180;
    const x1 = 50 + Math.sin(a) * RING_IN * 100, y1 = 50 - Math.cos(a) * RING_IN * 100;
    const x2 = 50 + Math.sin(a) * (RING_OUT - 0.012) * 100, y2 = 50 - Math.cos(a) * (RING_OUT - 0.012) * 100;
    lines += `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" />`;
  }
  svg.innerHTML = `<circle cx="50" cy="50" r="${RING_IN * 100}" class="rim-in" /><circle cx="50" cy="50" r="${(RING_OUT - 0.006) * 100}" class="rim-out" />${lines}`;
}

function renderWheel() {
  const list = slots();
  const n = list.length;
  const box = $('#wheel-items');
  const W = wheel.clientWidth || 360;
  const L = wheelLayout(n);
  const arc = (2 * Math.PI * LABEL_R * W) / n;          // szerokość segmentu na promieniu znaku
  const depth = (RING_OUT - RING_IN) * W;               // głębokość pierścienia
  const s = Math.max(26, Math.min(arc * 0.9, depth * 0.72, 110));
  const compact = n > 9;                                // przy wielu stacjach: krótkie znaki
  const activeIdx = state.on ? list.findIndex(x => x.st && x.st.id === state.currentId) : 0;
  renderWheelLines(n);
  box.innerHTML = list.map((x, i) => {
    const a = (L.pos(i).angle * Math.PI) / 180;
    const left = 50 + Math.sin(a) * LABEL_R * 100;
    const top = 50 - Math.cos(a) * LABEL_R * 100;
    const color = x.off ? '#f4efff' : x.st.color;
    const cls = ['slot', x.off ? 'off' : '', i === activeIdx ? 'active' : '', i === state.hoverSlot ? 'hover' : '', x.st && !hasPlayable(x.st) ? 'empty' : ''].join(' ');
    let inner;
    if (x.off) inner = '<svg viewBox="0 0 24 24"><path d="M12 3v8M6.3 6.8a8 8 0 1 0 11.4 0" /></svg>';
    else {
      const lu = logoUrl(x.st);
      const text = (compact ? shortLabel(x.st.name) : x.st.name).replace(/-/g, '\u2011'); // twardy łącznik
      const words = text.split(/\s+/);
      // Jednakowa wielkość dla znaków do 5 liter; dłuższe słowa lekko się zmniejszają.
      const longest = Math.max(compact ? 5 : 2, ...words.map(w => w.replace(/[.\u2011]/g, '').length + (w.match(/[.\u2011]/g) || []).length * 0.4));
      const lines = Math.min(words.length, compact ? 2 : 3);
      const fs = Math.min(s * (compact ? 0.42 : 0.22), (s * 1.12) / (longest * 0.68), (s * 0.9) / (lines * 1.02));
      inner = lu ? `<img src="${lu}" alt="">` : `<span class="abbr" style="font-size:${fs.toFixed(1)}px">${esc(text)}</span>`;
    }
    const label = x.off ? 'Wyłącz radio' : x.st.name;
    return `<div class="${cls}" role="option" aria-label="${esc(label)}" aria-selected="${i === activeIdx}" style="--x:${left}%;--y:${top}%;--s:${s}px;--c:${color};--cs:${hexToRgba(color, 0.55)}">${inner}</div>`;
  }).join('');
  renderHighlight();
}

function renderHighlight() {
  const list = slots();
  const L = wheelLayout(list.length);
  const idx = state.hoverSlot != null ? state.hoverSlot : state.on ? list.findIndex(x => x.st && x.st.id === state.currentId) : 0;
  const hl = $('#wheel-hl');
  if (idx < 0) { hl.style.opacity = 0; return; }
  const x = list[idx];
  const color = x.off ? '#ffffff' : x.st.color;
  const span = L.step;
  const from = L.pos(idx).angle - span / 2;
  hl.style.opacity = 1;
  hl.style.background =
    `conic-gradient(from ${from}deg, ${hexToRgba(color, 0.5)} 0deg, ${hexToRgba(color, 0.22)} ${span}deg, transparent ${span}deg 360deg)`;
}

function slotFromPoint(clientX, clientY) {
  const r = wheel.getBoundingClientRect();
  const dx = clientX - (r.left + r.width / 2);
  const dy = clientY - (r.top + r.height / 2);
  const dist = Math.hypot(dx, dy) / r.width; // ułamek średnicy
  if (dist < RING_IN - 0.02) return null;   // środek koła
  const n = slots().length;
  let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  if (deg < 0) deg += 360;
  return Math.round(deg / (360 / n)) % n;
}

let drag = null;
wheel.addEventListener('pointerdown', e => {
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
  try { wheel.setPointerCapture(e.pointerId); } catch (err) { /* */ }
  setHover(slotFromPoint(e.clientX, e.clientY));
});
wheel.addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 10) drag.moved = true;
  setHover(slotFromPoint(e.clientX, e.clientY));
});
wheel.addEventListener('pointerup', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const moved = drag.moved;
  drag = null;
  const slot = slotFromPoint(e.clientX, e.clientY);
  setHover(null);
  unlockAudio();
  if (slot === null) {
    if (moved) return; // przeciągnięcie zakończone w środku = anuluj
    if (!state.on || state.paused || state.needsGesture) turnOn(true);
    return;
  }
  chooseSlot(slot);
});
wheel.addEventListener('pointercancel', () => { drag = null; setHover(null); });
wheel.addEventListener('touchmove', e => e.preventDefault(), { passive: false });

function chooseSlot(i) {
  const x = slots()[i];
  if (!x) return;
  if (x.off) { radioOff(); return; }
  if (navigator.vibrate) try { navigator.vibrate(10); } catch (e) { /* */ }
  tune(x.st.id, { user: true });
}

function setHover(slot) {
  if (state.hoverSlot === slot) return;
  state.hoverSlot = slot;
  const els = $('#wheel-items').children;
  for (let i = 0; i < els.length; i++) els[i].classList.toggle('hover', i === slot);
  renderHighlight();
  renderCenter();
}

/* ========================== Środek koła ========================== */

function setAccent(color) {
  const root = document.documentElement.style;
  root.setProperty('--accent', color);
  root.setProperty('--accent-soft', hexToRgba(color, 0.35));
}

function renderCenter() {
  const center = $('#center');
  const statusEl = $('#c-status');
  const statusText = $('#c-status-text');
  const nameEl = $('#c-name');
  const trackEl = $('#c-track');
  const bar = $('#c-bar');
  const timeEl = $('#c-time');
  const list = slots();
  const hover = state.hoverSlot != null ? list[state.hoverSlot] : null;
  center.classList.toggle('preview', !!hover);

  let st = null;
  let pos = null;
  let status = '';
  let live = false;

  if (hover) {
    if (hover.off) {
      setAccent('#ffffff');
      statusEl.className = 'c-status';
      statusText.textContent = 'PUŚĆ, ABY WYBRAĆ';
      nameEl.textContent = 'Wyłącz radio';
      trackEl.textContent = '';
      bar.style.width = '0';
      timeEl.textContent = '';
      return;
    }
    st = hover.st;
    pos = livePos(st);
    status = 'PODGLĄD';
  } else if (state.on && station(state.currentId)) {
    st = station(state.currentId);
    const p = state.playing;
    pos = livePos(st);
    if (p && pos && p.itemId !== pos.item.id) {
      // Odtwarzamy jeszcze poprzedni element (np. plik minimalnie dłuższy) – pokazujemy to, co faktycznie gra.
      pos = { item: { id: p.itemId, kind: p.kind, duration: p.duration }, startedAt: p.startedAt, offset: Date.now() - p.startedAt };
    }
    if (state.needsGesture) status = 'DOTKNIJ ŚRODKA, ABY GRAĆ';
    else if (state.paused) status = 'WSTRZYMANE';
    else { status = 'NA ŻYWO'; live = true; }
  } else {
    st = station(state.currentId);
    setAccent(st ? st.color : '#ff2e97');
    statusEl.className = 'c-status';
    statusText.textContent = 'RADIO WYŁĄCZONE';
    nameEl.textContent = st ? st.name : 'Radio';
    trackEl.textContent = state.stations.length ? 'Dotknij środka, aby włączyć' : 'Dodaj stację w „Stacje”';
    bar.style.width = '0';
    timeEl.textContent = '';
    return;
  }

  setAccent(st.color);
  statusEl.className = 'c-status' + (live ? ' live' : '');
  statusText.textContent = status;
  nameEl.textContent = st.name;
  if (!pos) {
    statusEl.className = 'c-status';
    if (!hover) statusText.textContent = 'BRAK SYGNAŁU';
    trackEl.textContent = 'Brak utworów – dodaj je w „Stacje”';
    bar.style.width = '0';
    timeEl.textContent = '';
    return;
  }
  const f = state.files.get(pos.item.id);
  const title = f ? f.name : '—';
  trackEl.innerHTML = (pos.item.kind === 'jingle' ? '<span class="kind">Przerywnik</span>' : '') + esc(title);
  let offset = pos.offset;
  if (!hover && state.playing && !audio.paused && isFinite(audio.currentTime) && audio.currentTime > 0) offset = audio.currentTime * 1000;
  const pct = Math.min(100, Math.max(0, (offset / pos.item.duration) * 100));
  bar.style.width = pct.toFixed(2) + '%';
  timeEl.textContent = `${fmtTime(offset / 1000)} / ${fmtTime(pos.item.duration / 1000)}`;
}

function renderControls() {
  const btn = $('#btn-power');
  btn.classList.toggle('is-on', state.on);
  btn.classList.toggle('is-off', !state.on);
  $('#btn-power-label').textContent = state.on ? 'Wyłącz radio' : 'Włącz radio';
  btn.setAttribute('aria-label', state.on ? 'Wyłącz radio' : 'Włącz radio');
}

function renderAll() {
  renderWheel();
  renderCenter();
  renderControls();
  if (state.panel) renderPanel();
}

$('#btn-prev').addEventListener('click', () => stepStation(-1, { user: true }));
$('#btn-next').addEventListener('click', () => stepStation(1, { user: true }));
$('#btn-power').addEventListener('click', () => { if (state.on) radioOff(); else turnOn(true); });
$('#btn-settings').addEventListener('click', () => openPanel({ view: 'list' }));
document.addEventListener('touchend', () => unlockAudio(), { passive: true, once: true });
window.addEventListener('resize', () => renderWheel());
setInterval(() => {
  if (!document.hidden) renderCenter();
  if (state.panel && state.panel.view === 'edit') renderSchedulePreview();
}, 500);

/* ========================== Import plików ========================== */

function measureWithElement(blob) {
  return new Promise(resolve => {
    const a = document.createElement('audio');
    a.preload = 'metadata';
    a.muted = true;
    const url = URL.createObjectURL(blob);
    let done = false;
    const finish = d => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      a.removeAttribute('src');
      try { a.load(); } catch (e) { /* */ }
      URL.revokeObjectURL(url);
      resolve(d && isFinite(d) && d > 0 ? d : null);
    };
    a.addEventListener('loadedmetadata', () => {
      if (isFinite(a.duration) && a.duration > 0) finish(a.duration);
      else {
        a.addEventListener('durationchange', () => { if (isFinite(a.duration)) finish(a.duration); });
        try { a.currentTime = 1e7; } catch (e) { finish(null); }
      }
    });
    a.addEventListener('error', () => finish(null));
    const timer = setTimeout(() => finish(null), 8000);
    a.src = url;
    try { a.load(); } catch (e) { /* */ }
  });
}

function measureWithDecode(blob) {
  const ctx = getCtx();
  if (!ctx || blob.size > 60e6) return Promise.resolve(null);
  return blob.arrayBuffer().then(buf => new Promise(resolve => {
    try {
      const p = ctx.decodeAudioData(buf, b => resolve(b.duration), () => resolve(null));
      if (p && p.catch) p.catch(() => resolve(null));
    } catch (e) { resolve(null); }
  }));
}

async function measureDuration(blob) {
  return (await measureWithElement(blob)) || (await measureWithDecode(blob)) || 0;
}

let importing = false;
async function importFiles(stationId, kind, fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  if (importing) { toast('Poczekaj, trwa dodawanie plików…'); return; }
  importing = true;
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  const wasEmpty = !hasPlayable(station(stationId));
  let ok = 0, bad = 0;
  try {
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const note = $('#import-note');
      if (note) note.textContent = `Dodawanie ${i + 1}/${files.length}: ${file.name}`;
      try {
        const type = guessType(file);
        const blob = new Blob([await file.arrayBuffer()], { type });
        const duration = await measureDuration(blob);
        const meta = { id: uid('f'), stationId, kind, name: cleanName(file.name), duration, type, size: blob.size, addedAt: Date.now() + i };
        await DB.addFile(meta, blob);
        state.files.set(meta.id, meta);
        if (duration > 0) ok++; else bad++;
      } catch (e) {
        console.error(e);
        bad++;
        if (e && e.name === 'QuotaExceededError') { toast('Brak miejsca w pamięci aplikacji.'); break; }
      }
    }
  } finally {
    importing = false;
    const note = $('#import-note');
    if (note) note.textContent = '';
  }
  toast(`Dodano: ${ok}` + (bad ? ` · bez długości / błąd: ${bad}` : ''));
  renderAll();
  // Jeśli stacja była cicha, a teraz ma muzykę i jest wybrana – startujemy.
  if (state.on && state.currentId === stationId && wasEmpty) playLive();
}

async function deleteFile(id) {
  const f = state.files.get(id);
  if (!f) return;
  await DB.deleteFiles([id]);
  state.files.delete(id);
  if (state.playing && state.playing.itemId === id) {
    playStatic(0.3);
    playLive();
  }
  renderAll();
}

async function processLogo(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = url;
    });
    const size = 256;
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const g = cv.getContext('2d');
    const sc = Math.max(size / img.naturalWidth, size / img.naturalHeight);
    const w = img.naturalWidth * sc, h = img.naturalHeight * sc;
    g.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
    return await new Promise(r => cv.toBlob(r, 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* ========================== Panel stacji ========================== */

const panel = $('#panel');
function openPanel(view) {
  state.panel = view;
  panel.hidden = false;
  renderPanel();
}
function closePanel() {
  state.panel = null;
  panel.hidden = true;
  renderAll();
}
$('#panel-close').addEventListener('click', closePanel);
$('#panel-back').addEventListener('click', () => openPanel({ view: 'list' }));

function logoDot(st, big) {
  const lu = logoUrl(st);
  return `<div class="logo-dot${big ? ' big' : ''}" style="--c:${st.color};--cs:${hexToRgba(st.color, 0.45)}">${lu ? `<img src="${lu}" alt="">` : esc(st.name.split(/\s+/).map(w => w[0]).join('').slice(0, 3))}</div>`;
}

function stationSummary(st) {
  const t = filesOf(st.id, 'track');
  const j = filesOf(st.id, 'jingle');
  const sch = scheduleFor(st);
  let s = `${t.length} ${plural(t.length, 'utwór', 'utwory', 'utworów')}`;
  if (j.length) s += ` · ${j.length} ${plural(j.length, 'wstawka', 'wstawki', 'wstawek')}`;
  if (sch) s += ` · ${fmtTime(sch.total / 1000)}`;
  return s;
}

function renderPanel() {
  const v = state.panel;
  if (!v) return;
  const body = $('#panel-body');
  const scroll = body.scrollTop;
  if (v.view === 'list') {
    $('#panel-title').textContent = 'Stacje';
    $('#panel-back').hidden = true;
    body.innerHTML = `
      <div class="section-title">Twoje stacje (${state.stations.length})</div>
      <div class="card">
        ${state.stations.map(st => `
          <div class="row tap" data-edit="${st.id}">
            ${logoDot(st)}
            <div class="grow">
              <div class="title">${esc(st.name)}</div>
              <div class="sub">${esc(stationSummary(st))}</div>
            </div>
            <div class="chev">›</div>
          </div>`).join('') || '<div class="empty-note">Brak stacji. Dodaj pierwszą poniżej.</div>'}
      </div>
      <div style="height:14px"></div>
      <button class="btn primary block" id="add-station" type="button">+ Nowa stacja</button>
      <div class="foot" id="storage-info"></div>
      <div class="foot">Stacje grają cały czas według własnego harmonogramu – przełączając, trafiasz w środek utworu, jak w grze. Pliki są przechowywane tylko na tym urządzeniu.</div>`;
    body.querySelectorAll('[data-edit]').forEach(el => el.addEventListener('click', () => openPanel({ view: 'edit', id: el.dataset.edit })));
    $('#add-station').addEventListener('click', async () => {
      const name = (prompt('Nazwa nowej stacji:', '') || '').trim();
      if (!name) return;
      const order = state.stations.reduce((m, s) => Math.max(m, s.order), -1) + 1;
      const st = newStation(name, PALETTE[(state.stations.length * 5) % PALETTE.length], order);
      state.stations.push(st);
      await saveStation(st);
      renderWheel();
      openPanel({ view: 'edit', id: st.id });
    });
    renderStorageInfo();
  } else if (v.view === 'edit') {
    const st = station(v.id);
    if (!st) { openPanel({ view: 'list' }); return; }
    $('#panel-title').textContent = st.name;
    $('#panel-back').hidden = false;
    const tracks = filesOf(st.id, 'track');
    const jingles = filesOf(st.id, 'jingle');
    const fileRows = list => list.map(f => `
      <div class="row">
        <div class="grow">
          <div class="title">${esc(f.name)}</div>
          <div class="sub">${f.duration > 0 ? fmtTime(f.duration) : '<span class="badge warn">nieznana długość – pomijany</span>'} · ${fmtBytes(f.size)}</div>
        </div>
        <button class="icon-btn" type="button" data-rename="${f.id}" aria-label="Zmień nazwę">✎</button>
        <button class="icon-btn del" type="button" data-del="${f.id}" aria-label="Usuń">✕</button>
      </div>`).join('');
    const idx = state.stations.indexOf(st);
    body.innerHTML = `
      <div class="card">
        <div class="field">
          <label for="st-name">Nazwa stacji</label>
          <input id="st-name" class="text-input" type="text" value="${esc(st.name)}" maxlength="40" autocomplete="off" enterkeyhint="done">
        </div>
        <div class="field" style="padding-top:0">
          <label>Kolor</label>
          <div class="color-row">
            ${PALETTE.map(c => `<button type="button" class="swatch${c.toLowerCase() === st.color.toLowerCase() ? ' sel' : ''}" data-color="${c}" style="background:${c}" aria-label="Kolor ${c}"></button>`).join('')}
            <input type="color" id="st-color" value="${esc(st.color)}" aria-label="Własny kolor">
          </div>
        </div>
        <div class="logo-edit">
          ${logoDot(st, true)}
          <div class="btn-row">
            <label class="btn">Wybierz logo<input type="file" id="st-logo" accept="image/*"></label>
            ${st.logo ? '<button class="btn" type="button" id="st-logo-del">Usuń logo</button>' : ''}
          </div>
        </div>
      </div>

      <div class="section-title">Na antenie</div>
      <div class="card sched" id="ed-schedule"></div>
      <div style="height:10px"></div>
      <button class="btn block" type="button" id="st-listen">▶ Słuchaj tej stacji</button>

      <div class="section-title">Utwory (${tracks.length})</div>
      <label class="btn primary block">+ Dodaj utwory (MP3 / M4A)<input type="file" id="add-tracks" multiple accept="audio/*,.mp3,.m4a,.aac,.wav"></label>
      <div class="progress-note" id="import-note"></div>
      <div class="card">${fileRows(tracks) || '<div class="empty-note">Brak utworów. Wybierz pliki z aplikacji Pliki – możesz zaznaczyć wiele naraz.</div>'}</div>

      <div class="section-title">Jingle i wstawki DJ-a (${jingles.length})</div>
      <label class="btn block">+ Dodaj jingle / wstawki<input type="file" id="add-jingles" multiple accept="audio/*,.mp3,.m4a,.aac,.wav"></label>
      <div style="height:10px"></div>
      <div class="card">${fileRows(jingles) || '<div class="empty-note">Opcjonalne. Wstawki lecą automatycznie co 2–3 utwory.</div>'}</div>

      <div class="section-title">Kolejność na kole</div>
      <div class="btn-row">
        <button class="btn" type="button" id="st-up" ${idx <= 0 ? 'disabled' : ''}>← Wcześniej</button>
        <button class="btn" type="button" id="st-down" ${idx >= state.stations.length - 1 ? 'disabled' : ''}>Później →</button>
      </div>

      <div class="section-title">Strefa niebezpieczna</div>
      <button class="btn danger block" type="button" id="st-delete">Usuń stację i jej pliki</button>
      <div class="foot">Kolejność utworów jest stała (seed stacji). Dodanie lub usunięcie pliku zmienia harmonogram – obecny utwór zagra do końca.</div>`;

    const nameInput = $('#st-name');
    const commitName = async () => {
      const name = nameInput.value.trim();
      if (!name || name === st.name) { nameInput.value = st.name; return; }
      st.name = name;
      await saveStation(st);
      $('#panel-title').textContent = name;
      renderWheel(); renderCenter(); updateMediaSession();
    };
    nameInput.addEventListener('change', commitName);
    nameInput.addEventListener('keydown', e => { if (e.key === 'Enter') nameInput.blur(); });

    const setColor = async c => {
      st.color = c;
      await saveStation(st);
      renderAll();
      updateMediaSession();
    };
    body.querySelectorAll('[data-color]').forEach(b => b.addEventListener('click', () => setColor(b.dataset.color)));
    $('#st-color').addEventListener('change', e => setColor(e.target.value));

    $('#st-logo').addEventListener('change', async e => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        st.logo = await processLogo(file);
        await saveStation(st);
        renderAll();
        updateMediaSession();
      } catch (err) { toast('Nie udało się wczytać obrazka.'); }
    });
    const delLogo = $('#st-logo-del');
    if (delLogo) delLogo.addEventListener('click', async () => {
      st.logo = null;
      await saveStation(st);
      renderAll();
      updateMediaSession();
    });

    $('#st-listen').addEventListener('click', () => { tune(st.id, { user: true }); closePanel(); });
    $('#add-tracks').addEventListener('change', e => { importFiles(st.id, 'track', e.target.files); e.target.value = ''; });
    $('#add-jingles').addEventListener('change', e => { importFiles(st.id, 'jingle', e.target.files); e.target.value = ''; });

    body.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
      const f = state.files.get(b.dataset.del);
      if (f && confirm(`Usunąć „${f.name}”?`)) deleteFile(f.id);
    }));
    body.querySelectorAll('[data-rename]').forEach(b => b.addEventListener('click', async () => {
      const f = state.files.get(b.dataset.rename);
      if (!f) return;
      const name = (prompt('Tytuł (np. Wykonawca – Tytuł):', f.name) || '').trim();
      if (!name || name === f.name) return;
      f.name = name;
      await DB.putFileMeta(f);
      renderAll();
      if (state.playing && state.playing.itemId === f.id) updateMediaSession();
    }));

    const move = async dir => {
      const i = state.stations.indexOf(st);
      const j = i + dir;
      if (j < 0 || j >= state.stations.length) return;
      const other = state.stations[j];
      [st.order, other.order] = [other.order, st.order];
      await DB.putStations([st, other]);
      state.stations.sort((a, b) => a.order - b.order);
      renderAll();
    };
    $('#st-up').addEventListener('click', () => move(-1));
    $('#st-down').addEventListener('click', () => move(1));

    $('#st-delete').addEventListener('click', async () => {
      if (!confirm(`Usunąć stację „${st.name}” razem z ${filesOf(st.id).length} plikami?`)) return;
      const ids = filesOf(st.id).map(f => f.id);
      const wasCurrent = state.currentId === st.id;
      await DB.deleteStation(st.id, ids);
      ids.forEach(id => state.files.delete(id));
      state.stations = state.stations.filter(s => s !== st);
      state.schedCache.delete(st.id);
      if (wasCurrent) {
        const on = state.on;
        radioOff();
        state.currentId = state.stations[0] ? state.stations[0].id : null;
        saveLocal();
        if (on && state.currentId) tune(state.currentId);
      }
      openPanel({ view: 'list' });
      renderAll();
    });

    renderSchedulePreview();
  }
  body.scrollTop = scroll;
}

function renderSchedulePreview() {
  const el = $('#ed-schedule');
  const v = state.panel;
  if (!el || !v || v.view !== 'edit') return;
  const st = station(v.id);
  const sch = st && scheduleFor(st);
  if (!sch) {
    el.innerHTML = '<div class="empty-note">Cisza w eterze – dodaj utwory, a stacja zacznie nadawać.</div>';
    return;
  }
  const now = Date.now();
  const list = S.upcoming(sch, st.epoch, now, Math.min(6, sch.items.length + 1));
  el.innerHTML = list.map((p, i) => {
    const f = state.files.get(p.item.id);
    const name = f ? f.name : '—';
    const sub = i === 0
      ? `teraz · ${fmtTime((now - p.startedAt) / 1000)} / ${fmtTime(p.item.duration / 1000)}`
      : fmtTime(p.item.duration / 1000);
    return `<div class="row${i === 0 ? ' now' : ''}">
      <div class="time">${i === 0 ? 'TERAZ' : fmtClock(p.startedAt)}</div>
      <div class="grow"><div class="title">${p.item.kind === 'jingle' ? '<span class="badge">wstawka</span>' : ''}${esc(name)}</div><div class="sub">${sub}</div></div>
    </div>`;
  }).join('');
}

async function renderStorageInfo() {
  const el = $('#storage-info');
  if (!el) return;
  let total = 0;
  for (const f of state.files.values()) total += f.size || 0;
  let txt = `Muzyka w aplikacji: ${state.files.size} ${plural(state.files.size, 'plik', 'pliki', 'plików')}, ${fmtBytes(total)}.`;
  try {
    if (navigator.storage && navigator.storage.estimate) {
      const est = await navigator.storage.estimate();
      if (est.quota) txt += ` Dostępne miejsce: ok. ${fmtBytes(Math.max(0, est.quota - (est.usage || 0)))}.`;
    }
  } catch (e) { /* */ }
  el.textContent = txt;
}

/* ========================== Start ========================== */

async function init() {
  setupMediaSession();
  try {
    await DB.open();
    let stations = await DB.getStations();
    const seeded = await DB.getMeta('seeded');
    const version = (await DB.getMeta('defaultsVersion')) || (seeded ? 1 : 0);
    if (!stations.length && !seeded) {
      stations = DEFAULT_STATIONS.map(([name, color], i) => newStation(name, color, i));
      await DB.putStations(stations);
      await DB.setMeta('seeded', true);
    } else if (version < DEFAULTS_VERSION) {
      // Aktualizacja: dopisz nowe stacje z gry (bez duplikatów, nie ruszając istniejących).
      const have = new Set(stations.map(s => s.name.toLowerCase()));
      let order = stations.reduce((m, s) => Math.max(m, s.order), -1) + 1;
      const added = DEFAULT_STATIONS.slice(6)
        .filter(([name]) => !have.has(name.toLowerCase()))
        .map(([name, color]) => newStation(name, color, order++));
      if (added.length) {
        await DB.putStations(added);
        stations = stations.concat(added);
        setTimeout(() => toast(`Dodano ${added.length} nowych stacji z gry.`), 800);
      }
    }
    await DB.setMeta('defaultsVersion', DEFAULTS_VERSION);
    state.stations = stations.sort((a, b) => a.order - b.order);
    const files = await DB.getFiles();
    files.forEach(f => state.files.set(f.id, f));
  } catch (e) {
    console.error(e);
    toast('Nie można otworzyć pamięci aplikacji (IndexedDB).');
  }
  const saved = loadLocal();
  state.currentId = station(saved.currentId) ? saved.currentId : (state.stations.find(hasPlayable) || state.stations[0] || {}).id || null;
  renderAll();
  // Po otwarciu panelu zmienia się rozmiar – przelicz koło, gdy layout się ustabilizuje.
  requestAnimationFrame(() => renderWheel());
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    const hadController = !!navigator.serviceWorker.controller; // pierwsza instalacja ≠ aktualizacja
    navigator.serviceWorker.register('sw.js').then(reg => {
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'activated' && hadController) {
            toast('Nowa wersja aplikacji jest gotowa.', { label: 'Odśwież', fn: () => location.reload() });
          }
        });
      });
    }).catch(err => console.warn('SW:', err));
  });
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) renderCenter();
});

init();
