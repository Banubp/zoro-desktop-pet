const { contextBridge, ipcRenderer } = require('electron');
const fs = require('fs');

/* ---- Load the full English dictionary (~274k words) ---- */
let WORDS = new Set();
try {
  const m = require('word-list');
  const p = m && m.default ? m.default : m;
  WORDS = new Set(fs.readFileSync(p, 'utf8').split('\n').filter(Boolean));
} catch (_e) { /* dictionary optional — falls back to curated list */ }

// Most-frequent words get priority when several corrections tie.
const COMMON = ['the','be','to','of','and','a','in','that','have','it','for','not','on','with',
  'as','you','do','at','this','but','his','by','from','they','we','say','her','she','or','an',
  'will','my','one','all','would','there','their','what','so','up','out','if','about','who','get',
  'which','go','me','when','make','can','like','time','no','just','know','take','people','into',
  'year','your','good','some','could','them','see','other','than','then','now','look','only','come',
  'over','think','also','back','after','use','two','how','our','work','first','well','way','even',
  'new','want','because','any','these','give','day','most','world','message','messages','word',
  'words','name','email','design','designing','code','file','hello','yes','thanks','please','really',
  'something','different','important','should','before','around','between','friend','language',
  'function','beautiful'];
const COMMON_RANK = new Map(COMMON.map((w, i) => [w, i]));
function lcp(a, b) { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i; }

const LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');
function edits1(word) {
  const res = new Set();
  for (let i = 0; i <= word.length; i++) {
    if (i < word.length) res.add(word.slice(0, i) + word.slice(i + 1));                 // delete
    if (i < word.length - 1) res.add(word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2)); // transpose
    for (const c of LETTERS) {
      if (i < word.length) res.add(word.slice(0, i) + c + word.slice(i + 1));            // replace
      res.add(word.slice(0, i) + c + word.slice(i));                                     // insert
    }
  }
  return res;
}
function knownOnes(list) { const r = []; for (const w of list) if (WORDS.has(w)) r.push(w); return r; }

// Returns { known: bool, suggestion: string|null }
function correct(word) {
  const w = (word || '').toLowerCase();
  if (!WORDS.size) return { known: true, suggestion: null };  // no dict → don't flag
  if (WORDS.has(w)) return { known: true, suggestion: null };
  let cands = knownOnes(edits1(w));
  if (!cands.length && w.length <= 8) {                        // bounded edits2 fallback
    const set = new Set();
    let n = 0;
    for (const e of edits1(w)) {
      for (const e2 of edits1(e)) if (WORDS.has(e2)) set.add(e2);
      if (++n > 45) break;
    }
    cands = [...set];
  }
  if (!cands.length) return { known: false, suggestion: null };
  cands.sort((a, b) => {
    const ra = COMMON_RANK.has(a) ? COMMON_RANK.get(a) : 1e6;
    const rb = COMMON_RANK.has(b) ? COMMON_RANK.get(b) : 1e6;
    if (ra !== rb) return ra - rb;                    // prefer common words
    const la = lcp(w, a), lb = lcp(w, b);
    if (la !== lb) return lb - la;                    // then longest shared prefix
    if (a.length !== b.length) return b.length - a.length;
    return a < b ? -1 : 1;
  });
  return { known: false, suggestion: cands[0] };
}

contextBridge.exposeInMainWorld('zoro', {
  onCursor: (cb) => ipcRenderer.on('cursor', (_e, data) => cb(data)),
  dragStart: () => ipcRenderer.send('drag:start'),
  dragEnd: () => ipcRenderer.send('drag:end'),
  contextMenu: () => ipcRenderer.send('context-menu'),
  hotzones: (zones) => ipcRenderer.send('hotzones', zones),
  readClipboard: () => ipcRenderer.invoke('clipboard:read'),
  nap: () => ipcRenderer.send('nap'),
  wake: () => ipcRenderer.send('wake'),
  onAction: (cb) => ipcRenderer.on('action', (_e, name) => cb(name)),
  onForeground: (cb) => ipcRenderer.on('foreground', (_e, name) => cb(name)),
  correct,
  dictSize: WORDS.size,
});
