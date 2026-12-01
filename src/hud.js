import { FINGER, FINGER_NAME, WORLDS } from './levels.js';
import { settings, save } from './settings.js';

const $ = (s) => document.querySelector(s);
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.8 6.1 6.7.7-5 4.5 1.4 6.6L12 17l-5.9 3.4 1.4-6.6-5-4.5 6.7-.7z"/></svg>';

// Finger shapes for a left hand, palm down; the right hand is the mirror image.
const FINGERS_L = [
  { f: 0, x: 30, y: 44, h: 52 },
  { f: 1, x: 60, y: 20, h: 74 },
  { f: 2, x: 90, y: 8, h: 86 },
  { f: 3, x: 120, y: 22, h: 72 },
];
function drawHand(svg, right) {
  const map = right ? [7, 6, 5, 4] : [0, 1, 2, 3];
  const g = right ? '<g transform="translate(200 0) scale(-1 1)">' : '<g>';
  svg.innerHTML = `${g}
    <rect class="palm" x="26" y="70" width="128" height="72" rx="32"/>
    ${FINGERS_L.map((d, i) => `<rect class="finger f${map[i]}" data-f="${map[i]}" x="${d.x}" y="${d.y}" width="28" height="${d.h}" rx="14"/>`).join('')}
    <rect class="finger f8" data-f="8" x="150" y="64" width="28" height="62" rx="14" transform="rotate(38 164 126)"/>
  </g>`;
}

export function makeHud({ onKeyTap }) {
  const keysEl = $('.keys');
  const rows = ['qwertyuiop', 'asdfghjkl;', 'zxcvbnm,./'];
  keysEl.innerHTML = rows.map((r, i) => `<div class="row r${i}">${[...r].map((k) => `<button class="key f${FINGER[k]}" data-k="${k}" tabindex="-1">${k}</button>`).join('')}</div>`).join('') +
    '<div class="row r3"><button class="key space f8" data-k=" " tabindex="-1">space</button></div>';
  keysEl.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.key');
    if (b) { e.preventDefault(); onKeyTap(b.dataset.k); }
  });
  drawHand($('.hand.left'), false);
  drawHand($('.hand.right'), true);
  const keyEl = (k) => keysEl.querySelector(`.key[data-k="${CSS.escape(k)}"]`);

  const relabel = () => keysEl.querySelectorAll('.key').forEach((b) => { if (b.dataset.k !== ' ') b.textContent = settings.capitals ? b.dataset.k.toUpperCase() : b.dataset.k; });
  relabel();
  document.body.classList.toggle('hands-off', !settings.hands);

  const hint = $('.hint');
  let nextK = null;
  const hud = {
    keyEl,
    relabel,
    setNext(k) {
      nextK = k;
      keysEl.querySelectorAll('.key.next').forEach((n) => n.classList.remove('next'));
      document.querySelectorAll('.hand .finger.go').forEach((n) => n.classList.remove('go'));
      if (k == null) { hint.style.visibility = 'hidden'; return; }
      keyEl(k)?.classList.add('next');
      const f = FINGER[k];
      document.querySelectorAll(`.hand .finger[data-f="${f}"]`).forEach((n) => n.classList.add('go'));
      const shown = k === ' ' ? 'space' : settings.capitals ? k.toUpperCase() : k;
      hint.innerHTML = k === ' ' ? 'Press <b>space</b> with your thumb' : `Press <b>${shown}</b> with your ${FINGER_NAME[f]}`;
      hint.style.visibility = 'visible';
    },
    press(k, ok) {
      const el = keyEl(k);
      if (!el) return;
      el.classList.add('down');
      setTimeout(() => el.classList.remove('down'), 120);
      if (!ok) { el.classList.remove('oops'); void el.offsetWidth; el.classList.add('oops'); }
    },
    keyRect: (k) => keyEl(k)?.getBoundingClientRect(),
    help(on) { document.body.classList.toggle('help', on); },
    beads(total, done, colors) {
      const el = $('.beads');
      if (el.children.length !== total) el.innerHTML = Array.from({ length: total }, (_, i) => `<i class="bead" style="--c:${colors[i % colors.length]}"></i>`).join('');
      [...el.children].forEach((b, i) => b.classList.toggle('on', i < done));
    },
    stars(n) { $('.stars .count').textContent = n; },
    where(text) { $('.where').textContent = text; },
    boss(name, step) {
      const bar = $('.boss-bar');
      bar.hidden = !name;
      if (name) { $('.boss-name').textContent = name; $('.boss-step').textContent = step || ''; }
    },
    showDone({ title, stars, sub }) {
      $('.done-title').textContent = title;
      $('.done-sub').textContent = sub;
      const st = $('.done-stars');
      st.innerHTML = STAR + STAR + STAR;
      [...st.children].forEach((s, i) => i < stars && setTimeout(() => s.classList.add('lit'), 250 + i * 220));
      $('.card.done').hidden = false;
    },
    hideDone() { $('.card.done').hidden = true; },
    get nextK() { return nextK; },
  };
  return hud;
}

export function stopId(w, s) { return `${WORLDS[w].id}-${s}`; }
export function unlocked(w, s) {
  if (settings.unlockAll) return true;
  if (w === 0 && s === 0) return true;
  const prev = s > 0 ? stopId(w, s - 1) : `${WORLDS[w - 1].id}-boss`;
  return !!settings.progress[prev];
}

export function openMap(onPick) {
  const el = $('.panel.map');
  const worlds = el.querySelector('.worlds');
  worlds.innerHTML = WORLDS.map((w, wi) => `
    <div class="world"><h3>${w.name}<small>${w.keys}</small></h3><div class="stops">
      ${w.stops.map((s, si) => stopBtn(wi, si, s.name, false)).join('')}
      ${stopBtn(wi, 'boss', w.boss.name, true)}
    </div></div>`).join('');
  function stopBtn(wi, si, name, boss) {
    const id = boss ? `${WORLDS[wi].id}-boss` : stopId(wi, si);
    const open = boss ? unlocked(wi, WORLDS[wi].stops.length) : unlocked(wi, si);
    const st = settings.progress[id] || 0;
    return `<button class="stop ${boss ? 'boss' : `f${(wi + (si || 0)) % 8}`}" data-w="${wi}" data-s="${si}" ${open ? '' : 'disabled'}>${name}<span class="s">${[0, 1, 2].map((i) => `<svg class="${i < st ? 'lit' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.8 6.1 6.7.7-5 4.5 1.4 6.6L12 17l-5.9 3.4 1.4-6.6-5-4.5 6.7-.7z"/></svg>`).join('')}</span></button>`;
  }
  worlds.onclick = (e) => {
    const b = e.target.closest('.stop');
    if (!b || b.disabled) return;
    el.hidden = true;
    onPick(+b.dataset.w, b.dataset.s === 'boss' ? 'boss' : +b.dataset.s);
  };
  el.querySelector('.close').onclick = () => (el.hidden = true);
  el.hidden = false;
}

export function openGrown(onChange) {
  const el = $('.panel.grown');
  const opts = [
    ['sound', 'Sound effects', [['On', true], ['Off', false]]],
    ['voice', 'Voice reads letters and words', [['On', true], ['Off', false]]],
    ['music', 'Music box', [['On', true], ['Off', false]]],
    ['speed', 'Boss speed', [['Gentle', 'gentle'], ['Faster', 'normal']]],
    ['capitals', 'Letters', [['abc', false], ['ABC', true]]],
    ['hands', 'Finger guide hands', [['Show', true], ['Hide', false]]],
    ['unlockAll', 'Open every stop', [['No', false], ['Yes', true]]],
  ];
  const draw = () => {
    el.querySelector('.opts').innerHTML = opts.map(([k, label, vals]) => `
      <div class="opt"><span>${label}</span><span class="seg">${vals.map(([t, v]) => `<button data-k="${k}" data-v='${JSON.stringify(v)}' aria-pressed="${(settings[k] ?? false) === v}">${t}</button>`).join('')}</span></div>`).join('') +
      '<div class="opt"><span>Start again from the first stop</span><span class="seg"><button data-reset>Reset</button></span></div>';
  };
  draw();
  el.querySelector('.opts').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-reset')) { settings.progress = {}; save(); onChange('reset'); draw(); return; }
    settings[b.dataset.k] = JSON.parse(b.dataset.v);
    save(); draw(); onChange(b.dataset.k);
  };
  el.querySelector('.close').onclick = () => (el.hidden = true);
  el.hidden = false;
}
