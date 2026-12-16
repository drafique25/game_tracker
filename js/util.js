import { PLATFORMS, STATUS, PRIORITY, steamThumb } from './config.js';
import { pixelThumb } from './pixelthumb.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export async function fetchJSON(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.json();
}

export const sum = (arr, fn = (x) => x) => arr.reduce((a, x) => a + (Number(fn(x)) || 0), 0);
export const yearOf = (iso) => (iso ? Number(String(iso).slice(0, 4)) : null);
export const isDone = (g) => !!STATUS[g.status]?.done;

export function fmtNum(n, decimals = 1) {
  if (n == null || Number.isNaN(Number(n))) return '—';
  const f = 10 ** decimals;
  return (Math.round(n * f) / f).toLocaleString('en-US');
}
export const fmtHours = (h) => (h == null ? '—' : `${fmtNum(h)}h`);

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
export function fmtDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = String(iso).split('-');
  if (!m) return y;
  return d ? `${Number(d)} ${MONTHS[m - 1]} ${y}` : `${MONTHS[m - 1]} ${y}`;
}

export const pct = (earned, total) => (total ? Math.round((earned / total) * 100) : 0);

// ---- pixel hearts (score out of 10 -> 5 hearts with halves) ----
const HEART = ['0110110', '1111111', '1111111', '0111110', '0011100', '0001000'];
const heartCache = {};
function heartSVG(kind) {
  if (heartCache[kind]) return heartCache[kind];
  let rects = '';
  HEART.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (c !== '1') return;
      const on = kind === 'full' || (kind === 'half' && x <= 3);
      rects += `<rect x="${x}" y="${y}" width="1" height="1" class="${on ? 'h-on' : 'h-off'}"/>`;
    })
  );
  return (heartCache[kind] = `<svg class="heart" viewBox="0 0 7 6" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`);
}
export function hearts(score, { showNum = true } = {}) {
  if (score == null) return '<span class="dim">NO SCORE</span>';
  const halves = Math.round(Math.max(0, Math.min(10, score)));
  let out = '';
  for (let i = 0; i < 5; i++) {
    const left = halves - i * 2;
    out += heartSVG(left >= 2 ? 'full' : left === 1 ? 'half' : 'empty');
  }
  return `<span class="hearts" role="img" aria-label="${esc(score)} out of 10">${out}${
    showNum ? `<span class="hearts-num">${fmtNum(score)}</span>` : ''
  }</span>`;
}

// ---- segmented progress bar ----
export function progressBar(earned, total, { segments = 20, color = '' } = {}) {
  const p = total ? earned / total : 0;
  let filled = Math.round(p * segments);
  if (earned > 0 && filled === 0) filled = 1;
  if (earned < total && filled === segments) filled = segments - 1;
  let segs = '';
  for (let i = 0; i < segments; i++) segs += `<i class="${i < filled ? 'on' : ''}"></i>`;
  return `<span class="pbar${p >= 1 ? ' full' : ''}" ${color ? `style="--bc:${color}"` : ''} role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${earned}">${segs}</span>`;
}

// ---- tags / badges ----
export function platformTag(id) {
  const p = PLATFORMS[id];
  if (!p) return `<span class="ptag">${esc(id)}</span>`;
  return `<span class="ptag" style="--pc:${p.color}">${esc(p.label)}</span>`;
}
export function statusBadge(status) {
  const s = STATUS[status];
  return `<span class="badge ${s?.cls ?? ''}">${esc(s?.label ?? status ?? '?')}</span>`;
}
export function priorityBadge(p) {
  const pr = PRIORITY[p] ?? PRIORITY.low;
  return `<span class="badge ${pr.cls}">${pr.label}</span>`;
}

// ---- thumbnails: thumb > steamAppId > generated placeholder ----
export function thumbImg(item, cls = 'thumb') {
  const src = item.thumb || (item.steamAppId ? steamThumb(item.steamAppId) : '');
  const title = item.title ?? '?';
  return `<img class="${cls}" src="${esc(src || pixelThumb(title))}" data-ph="${esc(title)}" alt="" loading="lazy" decoding="async">`;
}
// Capture-phase listener: any thumb that fails to load swaps to its placeholder.
export function installThumbFallback() {
  document.addEventListener(
    'error',
    (e) => {
      const img = e.target;
      if (img?.tagName !== 'IMG' || !img.dataset.ph || img.dataset.fell) return;
      img.dataset.fell = '1';
      img.src = pixelThumb(img.dataset.ph);
    },
    true
  );
}

// ---- ordering: beaten games by date, then playing, then dropped ----
const TAIL_RANK = { playing: 0, unfinished: 1, played: 2, dropped: 3 };
export function sortByBeaten(games, order = 'asc') {
  const done = games.filter(isDone);
  const rest = games.filter((g) => !isDone(g));
  const dir = order === 'desc' ? -1 : 1;
  // Undated finishes are the oldest ones in the tracker, so they come first, in tracker order (Game #).
  done.sort((a, b) => {
    if (!a.dateBeaten && !b.dateBeaten) return dir * ((a.order ?? 0) - (b.order ?? 0));
    if (!a.dateBeaten) return -dir;
    if (!b.dateBeaten) return dir;
    return dir * (a.dateBeaten.localeCompare(b.dateBeaten) || (a.order ?? 0) - (b.order ?? 0));
  });
  rest.sort((a, b) => (TAIL_RANK[a.status] ?? 9) - (TAIL_RANK[b.status] ?? 9) || a.title.localeCompare(b.title));
  return { done, rest };
}

export function paragraphs(text) {
  return String(text ?? '')
    .split(/\n\s*\n/)
    .filter((p) => p.trim())
    .map((p) => `<p>${esc(p.trim())}</p>`)
    .join('');
}
