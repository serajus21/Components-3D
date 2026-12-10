// SSD-3D: wiring between the 3D viewer, the levels and the page controls.
import { Viewer } from './engine.js';
import { VARIANT, PARTS as PARTS1, levelInfo as levelInfo1, PCIE } from './data/ssd.js';
import { PARTS2, levelInfo2 } from './data/levels2.js';
import { PARTS3, levelInfo3 } from './data/levels3.js';
import { buildDrive } from './levels/drive.js';
import { buildPackage } from './levels/package.js';
import { buildDie } from './levels/die.js';
import { buildBlock } from './levels/block.js';
import { buildString } from './levels/string.js';
import { buildCell } from './levels/cell.js';
import { buildController } from './levels/controller.js';
import { initJourney } from './journey.js';

const PARTS = { ...PARTS1, ...PARTS2, ...PARTS3 };
const levelInfo = (k, v, st) => levelInfo1(k, v, st) || levelInfo2(k, v, st) || levelInfo3(k, v, st);

// Main path, then the side branch (the controller). Levels without a build function arrive later.
const LEVELS = [
  { key: 'drive', name: 'Drive', build: buildDrive },
  { key: 'package', name: 'NAND package', build: buildPackage },
  { key: 'die', name: 'Die', build: buildDie },
  { key: 'block', name: 'Block', build: buildBlock },
  { key: 'string', name: 'String', build: buildString },
  { key: 'cell', name: 'Cell', build: buildCell },
  { key: 'controller', name: 'Controller', build: buildController, side: true, parent: 'drive' },
];

const $ = (id) => document.getElementById(id);
const state = { variant: VARIANT.p660, level: 'drive', space: false };
const viewer = new Viewer($('canvasHost'), $('labels'));

// ---------- Levels and breadcrumb ----------
function goTo(key, { keepExplode = false } = {}) {
  const L = LEVELS.find((l) => l.key === key);
  if (!L) return;
  if (!L.build) { toast(`The ${L.name.toLowerCase()} level arrives in build step ${L.step}.`); return; }
  viewer.level?.stop?.();
  const prevSel = keepExplode && viewer.selected ? viewer.selected.userData.part.id : null;
  state.level = key;
  levelUI.caption(0);
  viewer.setLevel(L.build(state.variant, state), { keepExplode });
  viewer.level.init?.(levelUI);
  if (!keepExplode && viewer.level.initialExplode) viewer.setExplode(viewer.level.initialExplode, true);
  $('explode').value = Math.round(viewer.explode * 100);
  renderCrumb();
  state.unitMM = levelInfo(key, state.variant, state)?.unitMM || 1;
  document.querySelector('.scale').style.visibility = levelInfo(key, state.variant, state)?.noScale ? 'hidden' : '';
  const again = prevSel && viewer.level.parts.find((p) => p.userData.part.id === prevSel);
  if (again) viewer.select(again); else renderPanel(null);
}

function renderCrumb() {
  const nav = $('crumb');
  nav.innerHTML = '';
  LEVELS.forEach((L, i) => {
    if (L.side && state.level !== L.key) return; // the side branch shows only while it is open
    if (i) { const s = document.createElement('i'); s.textContent = L.side ? '│' : '›'; nav.appendChild(s); }
    const b = document.createElement('button');
    b.textContent = L.name;
    if (L.key === state.level) b.className = 'on';
    if (!L.build) { b.disabled = true; b.title = `Arrives in build step ${L.step}`; }
    b.onclick = () => goTo(L.key);
    nav.appendChild(b);
  });
}

function goUp() {
  const i = LEVELS.findIndex((l) => l.key === state.level);
  if (LEVELS[i].parent) goTo(LEVELS[i].parent); else if (i > 0) goTo(LEVELS[i - 1].key);
}

// ---------- Information panel ----------
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));

function renderPanel(part) {
  const info = part ? PARTS[part.userData.part.info](state.variant, part.userData.part.extra) : levelInfo(state.level, state.variant, state);
  if (!info) { $('panel').innerHTML = ''; return; }
  const drill = part?.userData.part.drill;
  const drillL = drill && LEVELS.find((l) => l.key === drill);
  $('panel').innerHTML = `
    <h2>${esc(info.title)}</h2>
    <div class="sub">${esc(info.subtitle || '')}</div>
    <span class="badge ${info.badge}">${info.badge}</span>
    <h3>What it is</h3><p>${esc(info.what)}</p>
    <h3>Why it exists</h3><p>${esc(info.why)}</p>
    ${info.html || ''}
    ${info.deeper?.length ? `<h3>Going deeper</h3><ul>${info.deeper.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}
    ${info.facts?.length ? `<h3>Figures</h3><table>${info.facts.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>` : ''}
    ${info.bars?.length ? `<h3>${esc(info.barsTitle || 'Bandwidth')}</h3>${bars(info.bars)}` : ''}
    ${state.space && info.space ? `<div class="space"><h3>✦ In space</h3><p>${esc(info.space)}</p><small>Background knowledge about space hardware, not a property of your 660p.</small></div>` : ''}
    ${drill ? `<button class="open" id="openBtn">Open the ${esc(drillL.name.toLowerCase())} ›${drillL.build ? '' : ` <span style="font-weight:normal">(step ${drillL.step})</span>`}</button>` : ''}
    ${!part && info.hint ? `<div class="hint">${esc(info.hint)}</div>` : ''}
    ${!part && info.actions ? `<div class="actions">${info.actions.map(([id, l]) => `<button class="act" data-act="${id}">${esc(l)}</button>`).join('')}</div>` : ''}
    ${!part ? `<div class="keys">
      Mouse: left-drag turns the view, right-drag pans, wheel zooms. Click a part to read about it; double-click to go inside.<br>
      Keys: <kbd>E</kbd> explode · <kbd>F</kbd> flip · <kbd>X</kbd> X-ray · <kbd>S</kbd> section · <kbd>L</kbd> labels · <kbd>P</kbd> space notes · <kbd>R</kbd> reset ·
      <kbd>I</kbd> inspect · <kbd>M</kbd> move · <kbd>T</kbd> rotate · <kbd>Esc</kbd> deselect · <kbd>Backspace</kbd> up a level
    </div>` : ''}`;
  const ob = $('openBtn');
  if (ob) ob.onclick = () => goTo(drill);
  document.querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => {
    const id = b.dataset.act;
        viewer.level?.act?.(id, levelUI);
  }; });
}

function bars(list) {
  const max = Math.max(...list.map((b) => b[1]));
  return `<div class="bars">${list.map(([n, v, c]) => `<div class="bar"><div class="bl"><span>${esc(n)}</span><b>${v}</b></div><div class="bt"><div style="width:${Math.max(0.6, v / max * 100).toFixed(1)}%;background:${c}"></div></div></div>`).join('')}</div>`;
}

viewer.addEventListener('select', (e) => {
  if (e.detail?.userData.onPick && viewer.mode === 'inspect') e.detail.userData.onPick(levelUI);
  renderPanel(e.detail);
});
viewer.addEventListener('drill', (e) => {
  const d = e.detail.userData.part.drill;
  if (d) goTo(d); else viewer.select(e.detail);
});

// ---------- What a level may use: toast, explode, caption ----------
const levelUI = {
  toast: (m) => toast(m),
  refresh: () => renderPanel(viewer.selected),
  reload: () => goTo(state.level, { keepExplode: true }),
  act: (id) => viewer.level?.act?.(id, levelUI),
  setExplode: (v) => viewer.setExplode(v, true),
  caption(i, n, text, badge) {
    const c = $('caption');
    if (!i) { c.classList.add('hidden'); return; }
    const tag = n === null ? `Cycle ${i}` : n < 0 ? '' : `${i} / ${n}`;
    c.innerHTML = `${tag ? `<span class="step">${tag}</span>` : ''}${esc(text)}${badge ? ` <span class="badge ${badge}">${badge}</span>` : ''}`;
    c.classList.remove('hidden');
  },
};

// ---------- Tooltip, toast, scale bar ----------
const tip = $('tooltip');
viewer.addEventListener('hover', (e) => {
  const { part, ev } = e.detail;
  if (!part || !ev) { tip.classList.add('hidden'); return; }
  const p = part.userData.part;
  const hint = viewer.mode === 'move' ? 'Drag to move it' : p.drill ? 'Double-click to open' : 'Click for details';
  tip.innerHTML = `<b>${esc(p.name)}</b>${hint}`;
  const r = $('view').getBoundingClientRect();
  tip.style.left = `${ev.clientX - r.left + 16}px`;
  tip.style.top = `${ev.clientY - r.top + 14}px`;
  tip.classList.remove('hidden');
});

let toastTimer = 0;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 2600);
}

const NICE = [0.00001, 0.00002, 0.00005, 0.0001, 0.0002, 0.0005, 0.001, 0.002, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];
viewer.addEventListener('frame', () => {
  const mmpp = viewer.mmPerPixel() * (state.unitMM || 1);
  let len = NICE[0];
  for (const v of NICE) if (v / mmpp <= 120) len = v;
  $('scaleBar').style.width = `${len / mmpp}px`;
  $('scaleText').textContent = len >= 1 ? `${len} mm` : len >= 0.001 ? `${+(len * 1000).toPrecision(3)} µm` : `${+(len * 1e6).toPrecision(3)} nm`;
});

// ---------- Toolbar ----------
$('explode').addEventListener('input', (e) => viewer.setExplode(e.target.value / 100, false));
viewer.addEventListener('explode', (e) => { $('explode').value = Math.round(e.detail * 100); });

function setMode(m) {
  viewer.setMode(m);
  document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
  if (m === 'rotate' && !viewer.selected) toast('Click a part, then turn it with the coloured rings.');
  if (m === 'move') toast('Drag any part to move it. Reset puts it back.');
}
document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

$('flip').onclick = () => viewer.flip();
$('reset').onclick = () => viewer.reset();
function toggleSection() {
  const on = !viewer.section.on;
  viewer.setSection(on, $('sectionPos').value / 100);
  $('section').classList.toggle('on', on);
  $('sectionPos').classList.toggle('hidden', !on);
}
$('section').onclick = toggleSection;
$('sectionPos').addEventListener('input', (e) => viewer.setSection(true, e.target.value / 100));
function toggleXray() { viewer.setXray(!viewer.xray); $('xray').classList.toggle('on', viewer.xray); }
$('xray').onclick = toggleXray;
function toggleLabels() { viewer.setLabels(!viewer.labelsOn); $('labelsBtn').classList.toggle('on', viewer.labelsOn); }
$('labelsBtn').onclick = toggleLabels;
function toggleSpace() {
  state.space = !state.space;
  $('spaceBtn').classList.toggle('on', state.space);
  renderPanel(viewer.selected);
  toast(state.space ? 'Space notes on: they appear at the foot of the side panel.' : 'Space notes off.');
}
$('spaceBtn').onclick = toggleSpace;

document.querySelectorAll('#varSwitch button').forEach((b) => b.addEventListener('click', () => {
  state.variant = VARIANT[b.dataset.var];
  document.querySelectorAll('#varSwitch button').forEach((x) => x.classList.toggle('on', x === b));
  goTo(state.level, { keepExplode: true });
  const v = state.variant;
  toast(v.dram ? 'Your Intel 660p: QLC flash, its own 256 MB DRAM, PCIe x2 in your laptop.' : 'Comparison: a DRAM-less TLC drive that keeps its map in your RAM (HMB).');
}));

window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' && e.target.type !== 'range') return;
  const k = e.key.toLowerCase();
  if (k === 'backspace') { e.preventDefault(); goUp(); }
  else if (k === 'escape') viewer.select(null);
  else if (k === 'e') viewer.setExplode(viewer.explodeTarget > 0.5 ? 0 : 1, true);
  else if (k === 'f') viewer.flip();
  else if (k === 'x') toggleXray();
  else if (k === 's') toggleSection();
  else if (k === 'l') toggleLabels();
  else if (k === 'p') toggleSpace();
  else if (k === 'r') viewer.reset();
  else if (k === 'i') setMode('inspect');
  else if (k === 'm') setMode('move');
  else if (k === 't') setMode('rotate');
});

// The "Read a file" journey and the guided tour (build step 5).
const journey = initJourney({ viewer, goTo, state, $, levelUI });
$('journeyBtn').onclick = () => journey.journey();
$('tourBtn').onclick = () => journey.tour();

goTo('drive');
window.ssd3d = { viewer, goTo, state, PCIE, journey }; // handy for experiments in the browser console
