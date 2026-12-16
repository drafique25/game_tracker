import { PLATFORMS, ACH_SITES, tierOf } from './config.js';
import { esc, fmtNum, fmtDate, fmtHours, hearts, progressBar, platformTag, statusBadge, thumbImg, pct } from './util.js';

/**
 * Flip card for a game. ctx: { beatNo: Map(id -> n), reviewNo: Map(id -> n) }
 * div[role=button] rather than <button> because the back holds block content + a link.
 */
export function gameCard(g, ctx) {
  const p = PLATFORMS[g.platform];
  const n = ctx.beatNo.get(g.id);
  const rn = ctx.reviewNo.get(g.id);
  const a = g.achievements;
  const site = a ? ACH_SITES[a.site] : null;

  return `
<div class="card" role="button" tabindex="0" aria-pressed="false" data-id="${esc(g.id)}"
     aria-label="${esc(g.title)}. Show details" style="--pc:${p?.color ?? '#fff'}">
  <div class="card-inner">
    <div class="card-face card-front">
      <div class="card-thumb">
        ${thumbImg(g)}
        ${n ? `<span class="card-num">#${n}</span>` : ''}
      </div>
      <div class="card-body">
        <h3 class="card-title">${esc(g.title)}</h3>
        <div class="tags">${platformTag(g.platform)}${g.demo ? '<span class="chip static demo">DEMO</span>' : ''}${statusBadge(g.status)}</div>
        <div class="card-stat"><span class="big">${fmtNum(g.playtimeHours)}</span><span class="unit">HRS</span></div>
      </div>
      <span class="flip-hint" aria-hidden="true">↻</span>
    </div>
    <div class="card-face card-back" inert>
      <h3 class="card-title sm">${esc(g.title)}</h3>
      <dl class="kv">
        <dt>BEATEN</dt><dd>${fmtDate(g.dateBeaten)}</dd>
        <dt>PLAYTIME</dt><dd>${fmtHours(g.playtimeHours)}</dd>
        ${g.lastPlayed ? `<dt>LAST PLAYED</dt><dd>${fmtDate(g.lastPlayed)}</dd>` : ''}
        <dt>PLATFORM</dt><dd>${esc(p?.label ?? g.platform)}${p ? ` <span class="dim">· ${esc(p.system)}</span>` : ''}</dd>
        <dt>SCORE</dt><dd>${hearts(g.score)}${tierOf(g.score) ? ` <span class="tier">${tierOf(g.score).id}</span>` : ''}</dd>
        ${rn ? `<dt>REVIEW</dt><dd>#${rn}</dd>` : ''}
        <dt>STATUS</dt><dd>${statusBadge(g.status)}${g.platinum?.no ? ` <span class="dim">#${g.platinum.no}</span>` : ''}</dd>
        ${g.platinum?.difficulty != null ? `<dt>PLAT DIFF</dt><dd>${g.platinum.difficulty}/10${g.platinum.fun != null ? ` <span class="dim">· FUN ${g.platinum.fun}/10</span>` : ''}</dd>` : ''}
        <dt>GENRE</dt><dd>${esc(g.genre ?? '—')}</dd>
      </dl>
      ${
        a
          ? `<div class="card-ach">
              <div class="row"><span>${esc(site?.label ?? a.site)}</span><span>${a.earned}/${a.total} · ${pct(a.earned, a.total)}%</span></div>
              ${progressBar(a.earned, a.total, { segments: 16, color: site?.color })}
            </div>`
          : ''
      }
      ${g.review ? `<a class="btn sm" href="#/reviews/${encodeURIComponent(g.id)}">READ REVIEW ▶</a>` : ''}
    </div>
  </div>
</div>`;
}

export function cardGrid(games, ctx) {
  return `<div class="card-grid">${games.map((g) => gameCard(g, ctx)).join('')}</div>`;
}

function flip(card) {
  const on = card.classList.toggle('flipped');
  // restart the lift animation on every flip
  card.classList.remove('lift');
  void card.offsetWidth;
  card.classList.add('lift');
  card.querySelector('.card-inner').addEventListener('animationend', () => card.classList.remove('lift'), { once: true });
  card.setAttribute('aria-pressed', String(on));
  card.setAttribute('aria-label', `${card.querySelector('.card-front .card-title').textContent}. ${on ? 'Hide' : 'Show'} details`);
  // keep hidden face out of tab order / AT
  card.querySelector('.card-front').inert = on;
  card.querySelector('.card-back').inert = !on;
}

// One delegated listener for every card on every page.
export function installCardHandlers(root) {
  root.addEventListener('click', (e) => {
    if (e.target.closest('a, button, select, input')) return;
    const card = e.target.closest('.card');
    if (card) flip(card);
  });
  root.addEventListener('keydown', (e) => {
    if (!e.target.classList?.contains('card')) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      flip(e.target);
    }
  });
}
