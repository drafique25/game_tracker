import { PLATFORMS, PLATFORM_ORDER, ACH_SITES, ACH_SITE_ORDER, PRIORITY, NAV, TIERS, tierOf, FRANCHISES } from './config.js';
import {
  esc, fetchJSON, sum, yearOf, isDone, fmtNum, fmtHours, fmtDate, pct, hearts, progressBar,
  platformTag, priorityBadge, thumbImg, installThumbFallback, sortByBeaten, paragraphs,
} from './util.js';
import { cardGrid, installCardHandlers } from './cards.js';

const app = document.getElementById('app');
let D; // loaded data + derived lookups

// ------------------------------------------------------------------ data
async function loadData() {
  const [site, games, backlog, wrapped, profiles] = await Promise.all(
    ['site', 'games', 'backlog', 'wrapped', 'profiles'].map((f) => fetchJSON(`data/${f}.json`))
  );
  // optional: scraped trophy extras (rarest trophies, milestones, rarity spread)
  const trophies = await fetchJSON('data/trophies.json').catch(() => null);
  // optional: extras from Daniel's workbook (top 10, platinum log)
  const extras = await fetchJSON('data/extras.json').catch(() => ({}));
  // optional: written by tools/fetch_ra.py
  const ra = await fetchJSON('data/retroachievements.json').catch(() => null);
  // optional: written by tools/fetch_steam.py
  const steamAch = await fetchJSON('data/steam_achievements.json').catch(() => null);
  const byId = new Map(games.map((g) => [g.id, g]));

  // #N = global order beaten (stable regardless of filters)
  const beatNo = new Map();
  sortByBeaten(games).done.forEach((g, i) => beatNo.set(g.id, i + 1));
  // review numbers in chronological order
  const reviewNo = new Map();
  games
    .filter((g) => g.review)
    .sort((a, b) => (a.dateBeaten ?? '9999').localeCompare(b.dateBeaten ?? '9999'))
    .forEach((g, i) => reviewNo.set(g.id, i + 1));

  const years = new Set(Object.keys(wrapped).map(Number));
  games.forEach((g) => g.dateBeaten && years.add(yearOf(g.dateBeaten)));
  const allYears = [...years].sort((a, b) => b - a);

  // Steam achievements from the fetch script: attach to matching games, keep the rest as extra rows.
  const steamExtra = [];
  for (const s of steamAch?.games ?? []) {
    if (!s.total) continue;
    // one game per appid only; bundles like Halo MCC (split into several games) stay as one row
    const hits = s.appid ? games.filter((x) => x.steamAppId === s.appid && (!x.achievements || x.achievements.site === 'steam')) : [];
    const a = { site: 'steam', earned: s.earned, total: s.total };
    if (hits.length === 1) hits[0].achievements = a;
    else steamExtra.push({ id: `steam-${s.appid ?? s.title}`, title: s.title, steamAppId: s.appid, thumb: s.thumb, platform: 'steam', achievements: a });
  }

  return { site, games, backlog, wrapped, profiles, trophies, extras, ra, steamAch, steamExtra, byId, ctx: { beatNo, reviewNo }, allYears };
}

// ------------------------------------------------------------------ routing
function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, qs = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  return { parts, query: new URLSearchParams(qs) };
}

function setQuery(key, value) {
  const { parts, query } = parseHash();
  if (!value || value === 'all') query.delete(key);
  else query.set(key, value);
  const qs = query.toString();
  location.hash = `#/${parts.map(encodeURIComponent).join('/')}${qs ? `?${qs}` : ''}`;
}

const ROUTES = {
  '': home,
  wrapped: (p) => wrappedPage(p[1]),
  platforms: (p) => (p[1] ? platformPage(p[1]) : platformsIndex()),
  achievements: achievementsPage,
  backlog: backlogPage,
  reviews: reviewsPage,
  stats: statsPage,
};

let lastPath = null;
function render() {
  const { parts, query } = parseHash();
  const view = ROUTES[parts[0] ?? ''];
  const out = view ? view(parts, query) : notFound();
  if (out?.redirect) {
    location.replace(out.redirect);
    return;
  }
  app.innerHTML = out.html;
  document.title = `${out.title ? `${out.title} · ` : ''}${D.site.siteTitle ?? 'GAME LOG'}`;
  updateNav(parts[0] ?? '', parts[1]);

  const path = parts.join('/');
  if (path !== lastPath) window.scrollTo(0, 0); // filter changes keep scroll
  lastPath = path;
  out.after?.();
}

// ------------------------------------------------------------------ nav
function buildNav() {
  const ul = document.getElementById('nav-list');
  ul.innerHTML = NAV.map((n) => {
    if (!n.dropdown) return `<li><a class="nav-link" data-nav="${n.id}" href="#/${n.id}">${n.label}</a></li>`;
    return `<li class="has-dd">
      <button class="nav-link" data-nav="${n.id}" aria-expanded="false" aria-controls="dd-${n.id}">${n.label} <span aria-hidden="true">▾</span></button>
      <ul class="dropdown" id="dd-${n.id}" hidden>
        <li><a href="#/platforms" data-sub="">ALL PLATFORMS</a></li>
        ${PLATFORM_ORDER.map(
          (id) => `<li><a href="#/platforms/${id}" data-sub="${id}" style="--pc:${PLATFORMS[id].color}"><i class="dot"></i>${esc(PLATFORMS[id].label.toUpperCase())}</a></li>`
        ).join('')}
      </ul></li>`;
  }).join('');

  const menuBtn = document.getElementById('menu-btn');
  const nav = document.getElementById('site-nav');
  const dd = ul.querySelector('.has-dd > button');
  const ddList = ul.querySelector('.dropdown');

  const setDD = (open) => { dd.setAttribute('aria-expanded', String(open)); ddList.hidden = !open; };
  const setMenu = (open) => { menuBtn.setAttribute('aria-expanded', String(open)); nav.classList.toggle('open', open); };

  menuBtn.addEventListener('click', () => setMenu(menuBtn.getAttribute('aria-expanded') !== 'true'));
  dd.addEventListener('click', (e) => { e.stopPropagation(); setDD(ddList.hidden); });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.has-dd')) setDD(false);
    if (e.target.closest('#site-nav a')) { setDD(false); setMenu(false); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { setDD(false); setMenu(false); }
  });
}

function updateNav(section, sub) {
  document.querySelectorAll('[data-nav]').forEach((el) => {
    const on = el.dataset.nav === section;
    el.classList.toggle('active', on);
    if (on && el.tagName === 'A') el.setAttribute('aria-current', 'page');
    else el.removeAttribute('aria-current');
  });
  document.querySelectorAll('[data-sub]').forEach((el) => {
    const on = section === 'platforms' && el.dataset.sub === (sub ?? '');
    el.classList.toggle('active', on);
    on ? el.setAttribute('aria-current', 'page') : el.removeAttribute('aria-current');
  });
}

// ------------------------------------------------------------------ shared bits
const tile = (label, value, extra = '', cls = '') =>
  `<div class="tile px-box ${cls}"><div class="tile-label">${label}</div><div class="tile-value">${value}</div>${extra ? `<div class="tile-extra">${extra}</div>` : ''}</div>`;

const pageHead = (title, sub = '', style = '') =>
  `<header class="page-head"${style ? ` style="${style}"` : ''}><h1 class="h1">${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</header>`;

const empty = (msg) => `<div class="empty px-box"><p>${msg}</p></div>`;

const avg = (arr) => (arr.length ? sum(arr) / arr.length : null);
const scored = (games) => games.map((g) => g.score).filter((s) => s != null);

function select(name, current, options) {
  return `<label class="ctl"><span>${name.toUpperCase()}</span>
    <select data-q="${name}">${options
      .map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(current) ? ' selected' : ''}>${esc(l)}</option>`)
      .join('')}</select></label>`;
}
const toggleBtn = (key, value, label, active) =>
  `<button class="chip${active ? ' active' : ''}" data-q="${key}" data-v="${esc(value)}" aria-pressed="${active}">${label}</button>`;

// ------------------------------------------------------------------ HOME
function home() {
  const { games, backlog, allYears, site } = D;
  const beaten = games.filter(isDone);
  const ach = sum(games, (g) => g.achievements?.earned);
  const playing = games.filter((g) => g.status === 'playing');
  const recent = sortByBeaten(games, 'desc').done.slice(0, 4);
  return {
    title: 'PRESS START',
    html: `
<section class="title-screen">
  <p class="pre">${esc(site.ownerName ?? 'PLAYER 1')}'S</p>
  <h1 class="logo-big">GAME<br>LOG</h1>
  <a class="press-start" href="#/wrapped/${allYears[0] ?? ''}">▶ PRESS START</a>
  <p class="copy dim">© ${new Date().getFullYear()} · ${games.length} SAVE FILES FOUND</p>
</section>
<div class="tiles">
  ${tile('GAMES PLAYED', games.length)}
  ${tile('BEATEN', beaten.length)}
  ${tile('HOURS LOGGED', fmtNum(sum(games, (g) => g.playtimeHours), 0))}
  ${tile('ACHIEVEMENTS', fmtNum(ach, 0))}
  ${tile('REVIEWS', games.filter((g) => g.review).length)}
  ${tile('BACKLOG', backlog.length)}
</div>
${topTen()}
${playing.length ? `<h2 class="h2">NOW PLAYING<span class="blink">_</span></h2>
<ul class="mini-list">${playing.map((g) => `<li class="px-box">${thumbImg(g, 'mini-thumb')}<span class="mini-title">${esc(g.title)}</span>${platformTag(g.platform)}<span class="dim">${fmtHours(g.playtimeHours)}</span></li>`).join('')}</ul>` : ''}
<h2 class="h2">LAST BEATEN</h2>
${recent.length ? cardGrid(recent, D.ctx) : empty('NOTHING BEATEN YET.')}
<p class="more"><a class="btn" href="#/stats">ALL GAMES ▶</a></p>`,
  };
}

function topTen() {
  const t = D.extras.top10;
  if (!t?.games?.length) return '';
  return `<h2 class="h2">ALL-TIME TOP 10 <small class="dim">${t.updated ? `UPDATED ${fmtDate(t.updated)}` : ''}</small></h2>
<ol class="top-list top10">${t.games.map((e) => {
    const g = D.byId.get(e.game) ?? { title: e.title };
    return `<li class="px-box" style="--pc:${PLATFORMS[g.platform]?.color ?? '#fff'}">
    <span class="rank">${e.rank}</span>${thumbImg(g, 'top-thumb')}
    <span class="top-info"><span class="top-title">${esc(e.title)}</span><span class="tags">${g.platform ? platformTag(g.platform) : ''}<span class="dim">${fmtHours(e.hours ?? g.playtimeHours)}</span></span></span>
    <span class="top-score">${hearts(g.score)}</span></li>`;
  }).join('')}</ol>
${t.note ? `<p class="note dim">${esc(t.note.toUpperCase())}.</p>` : ''}`;
}

// ------------------------------------------------------------------ WRAPPED
function wrappedStats(year) {
  const w = D.wrapped[year] ?? {};
  const beaten = D.games.filter((g) => isDone(g) && yearOf(g.dateBeaten) === year);

  const computedPH = {};
  beaten.forEach((g) => (computedPH[g.platform] = (computedPH[g.platform] ?? 0) + (g.playtimeHours ?? 0)));
  const manualPH = w.platformHours && Object.keys(w.platformHours).length;
  const platformHours = manualPH ? w.platformHours : computedPH;

  const totalHours = w.totalHours ?? (manualPH ? sum(Object.values(platformHours)) : sum(beaten, (g) => g.playtimeHours));
  const topPlatformId = w.topPlatform ?? Object.entries(platformHours).sort((a, b) => b[1] - a[1])[0]?.[0];
  const mostPlayedRaw = w.mostPlayed ?? [...beaten].sort((a, b) => (b.playtimeHours ?? 0) - (a.playtimeHours ?? 0))[0]?.id;
  const mostPlayed = D.byId.get(mostPlayedRaw) ?? (mostPlayedRaw ? { title: mostPlayedRaw } : null);

  const ranked = [...beaten].sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || (b.playtimeHours ?? 0) - (a.playtimeHours ?? 0));
  const topGames = (w.topGames ?? ranked.slice(0, 5).map((g) => g.id)).map((id) => D.byId.get(id)).filter(Boolean);
  const goty = D.byId.get(w.gameOfTheYear ?? ranked[0]?.id);

  return {
    w, beaten, platformHours, manualPH, totalHours, mostPlayed, topGames, goty,
    topPlatform: PLATFORMS[topPlatformId]?.label ?? topPlatformId,
    gamesBeaten: w.gamesBeaten ?? beaten.length,
    avgScore: w.avgScore ?? avg(scored(beaten)),
    achievementsEarned: w.achievementsEarned ?? sum(beaten, (g) => g.achievements?.earned),
  };
}

function wrappedPage(yearStr) {
  if (!yearStr) return { redirect: `#/wrapped/${D.allYears[0] ?? new Date().getFullYear()}` };
  const year = Number(yearStr);
  const s = wrappedStats(year);
  const years = `<nav class="year-pick" aria-label="Year">${D.allYears
    .map((y) => `<a class="chip${y === year ? ' active' : ''}" href="#/wrapped/${y}"${y === year ? ' aria-current="page"' : ''}>${y}</a>`)
    .join('')}</nav>`;

  if (!D.wrapped[year] && !s.beaten.length) {
    return { title: `WRAPPED ${year}`, html: `<div class="wrapped">${years}${empty(`NO SAVE DATA FOR ${year}.`)}</div>` };
  }

  const maxPH = Math.max(1, ...Object.values(s.platformHours));
  const phRows = PLATFORM_ORDER.filter((id) => s.platformHours[id] != null)
    .concat(Object.keys(s.platformHours).filter((id) => !PLATFORMS[id]))
    .map((id) => {
      const h = s.platformHours[id];
      const segs = Math.round((h / maxPH) * 30);
      return `<div class="ph-row" style="--pc:${PLATFORMS[id]?.color ?? '#fff'}">
        <span class="ph-label">${esc(PLATFORMS[id]?.label ?? id)}</span>
        <span class="ph-bar">${'<i></i>'.repeat(Math.max(h > 0 ? 1 : 0, segs))}</span>
        <span class="ph-val">${fmtNum(h, 0)}h</span></div>`;
    })
    .join('');

  const g = s.goty;
  return {
    title: `WRAPPED ${year}`,
    html: `
<div class="wrapped">
  ${years}
  <section class="w-hero">
    <p class="w-kicker">PLAYER RECAP</p>
    <h1 class="w-title"><span>${year}</span> WRAPPED</h1>
    ${s.w.tagline ? `<p class="w-tagline">${esc(s.w.tagline)}</p>` : ''}
  </section>

  <section class="w-tiles">
    ${tile('TOTAL HOURS', fmtNum(s.totalHours, 0), '', 'c1')}
    ${tile('GAMES BEATEN', s.gamesBeaten, '', 'c2')}
    ${tile('MOST PLAYED', esc(s.mostPlayed?.title ?? '—'), s.mostPlayed?.playtimeHours ? fmtHours(s.mostPlayed.playtimeHours) : '', 'c3 wide-text')}
    ${tile('TOP PLATFORM', esc(s.topPlatform ?? '—'), '', 'c4')}
    ${tile('AVG SCORE', s.avgScore != null ? fmtNum(s.avgScore) : '—', s.avgScore != null ? hearts(s.avgScore, { showNum: false }) : '', 'c5')}
    ${tile('ACHIEVEMENTS', fmtNum(s.achievementsEarned, 0), '', 'c6')}
  </section>

  <section class="w-section">
    <h2 class="h2">HOURS BY PLATFORM</h2>
    <div class="ph px-box">${phRows || '<p class="dim">NO DATA</p>'}</div>
    <p class="note dim">${s.manualPH ? 'From Steam Replay / PS Wrap-Up / emulator totals (includes unfinished games).' : 'Computed from games beaten this year.'}</p>
  </section>

  ${s.topGames.length ? `<section class="w-section">
    <h2 class="h2">TOP GAMES</h2>
    <ol class="top-list">${s.topGames.map((t, i) => `<li class="px-box" style="--pc:${PLATFORMS[t.platform]?.color}">
      <span class="rank">${i + 1}</span>${thumbImg(t, 'top-thumb')}
      <span class="top-info"><span class="top-title">${esc(t.title)}</span><span class="tags">${platformTag(t.platform)}<span class="dim">${fmtHours(t.playtimeHours)}</span></span></span>
      <span class="top-score">${hearts(t.score)}</span></li>`).join('')}</ol>
  </section>` : ''}

  ${g ? `<section class="w-section">
    <h2 class="h2">GAME OF THE YEAR</h2>
    <div class="goty px-box" style="--pc:${PLATFORMS[g.platform]?.color}">
      <div class="goty-art">${thumbImg(g, 'goty-thumb')}<span class="goty-trophy" aria-hidden="true">🏆</span></div>
      <div class="goty-info">
        <p class="w-kicker">★ GOTY ${year} ★</p>
        <h3 class="goty-title">${esc(g.title)}</h3>
        <div class="tags">${platformTag(g.platform)}<span class="dim">${esc(g.genre ?? '')}</span></div>
        <div>${hearts(g.score)}</div>
        ${g.review ? `<blockquote>${esc(g.review.split(/\n\s*\n/)[0])}</blockquote><a class="btn sm" href="#/reviews/${encodeURIComponent(g.id)}">FULL REVIEW ▶</a>` : ''}
      </div>
    </div>
  </section>` : ''}

  ${s.w.highlights?.length ? `<section class="w-section">
    <h2 class="h2">HIGHLIGHTS</h2>
    <div class="hl-grid">${s.w.highlights.map((h, i) => `<div class="hl px-box c${(i % 6) + 1}">
      ${h.gif ? `<img class="hl-gif" src="${esc(h.gif)}" alt="" loading="lazy">` : ''}
      <div class="tile-label">${esc(h.label)}</div><div class="hl-value">${esc(h.value)}</div>
      ${h.detail ? `<p class="hl-detail">${esc(h.detail)}</p>` : ''}</div>`).join('')}</div>
  </section>` : ''}

  ${s.w.funFacts?.length ? `<section class="w-section">
    <h2 class="h2">FUN FACTS</h2>
    <ul class="facts px-box">${s.w.funFacts.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>
  </section>` : ''}
</div>`,
  };
}

// ------------------------------------------------------------------ PLATFORMS
function platformsIndex() {
  return {
    title: 'PLAYED GAMES',
    html: `${pageHead('PLAYED GAMES', `${D.games.length} GAMES · PICK A PLATFORM`)}
<div class="plat-grid">${PLATFORM_ORDER.map((id) => {
      const p = PLATFORMS[id];
      const gs = D.games.filter((g) => g.platform === id);
      return `<a class="plat-tile px-box" href="#/platforms/${id}" style="--pc:${p.color}">
        <span class="plat-name">${esc(p.label.toUpperCase())}</span>
        <span class="dim">${esc(p.system)}</span>
        <span class="plat-meta">${gs.length} GAMES · ${fmtNum(sum(gs, (g) => g.playtimeHours), 0)}H</span></a>`;
    }).join('')}</div>`,
  };
}

function platformPage(id) {
  const p = PLATFORMS[id];
  if (!p) return notFound();
  const gs = D.games.filter((g) => g.platform === id);
  const done = gs.filter(isDone);
  const ach = gs.filter((g) => g.achievements);
  const ae = sum(ach, (g) => g.achievements.earned), at = sum(ach, (g) => g.achievements.total);
  const a = avg(scored(gs));
  const { done: d, rest } = sortByBeaten(gs);
  return {
    title: p.label.toUpperCase(),
    html: `${pageHead(`<span class="accent">■</span> ${esc(p.label.toUpperCase())}`, esc(p.system), `--pc:${p.color}`)}
<div class="tiles">
  ${tile('GAMES', gs.length)}
  ${tile('HOURS', fmtNum(sum(gs, (g) => g.playtimeHours), 0))}
  ${tile('AVG SCORE', a != null ? fmtNum(a) : '—', a != null ? hearts(a, { showNum: false }) : '')}
  ${tile('COMPLETION', `${pct(done.length, gs.length)}%`, `${done.length}/${gs.length} BEATEN`)}
  ${at ? tile('ACHIEVEMENTS', `${pct(ae, at)}%`, `${ae}/${at}`) : ''}
</div>
${gs.length ? cardGrid([...d, ...rest], D.ctx) : empty(`NO ${esc(p.label.toUpperCase())} GAMES LOGGED YET.`)}`,
  };
}

// ------------------------------------------------------------------ ACHIEVEMENTS
function achievementsPage() {
  const all = [...D.games, ...D.steamExtra].filter((g) => g.achievements);
  const E = sum(all, (g) => g.achievements.earned), T = sum(all, (g) => g.achievements.total);
  const perfect = all.filter((g) => g.achievements.total && g.achievements.earned >= g.achievements.total).length;

  const sections = ACH_SITE_ORDER.map((sid) => {
    if (sid === 'retroachievements' && D.ra) return raPanel();
    const site = ACH_SITES[sid];
    const prof = D.profiles[sid] ?? {};
    const gs = all.filter((g) => g.achievements.site === sid)
      .sort((a, b) => b.achievements.earned / b.achievements.total - a.achievements.earned / a.achievements.total);
    const e = sum(gs, (g) => g.achievements.earned), t = sum(gs, (g) => g.achievements.total);
    const hundred = gs.filter((g) => g.achievements.earned >= g.achievements.total).length;
    const extras = Object.entries(prof).filter(([k, v]) => k !== 'profileUrl' && v != null && v !== '');
    return `<section class="ach-site px-box" style="--pc:${site.color}" id="ach-${sid}">
      <header class="ach-head">
        <h2 class="h2"><span class="accent">■</span> ${esc(site.label.toUpperCase())}</h2>
        ${prof.profileUrl ? `<a class="btn sm" href="${esc(prof.profileUrl)}" target="_blank" rel="noopener noreferrer">PROFILE ↗</a>` : ''}
      </header>
      ${gs.length ? `
      <div class="ach-summary">
        <div class="ach-big">${pct(e, t)}<small>%</small></div>
        <div class="ach-sumtext">
          <div>${fmtNum(e, 0)} / ${fmtNum(t, 0)} ${site.unit.toUpperCase()}</div>
          ${progressBar(e, t, { segments: 30, color: site.color })}
          <div class="dim">${hundred} GAME${hundred === 1 ? '' : 'S'} AT 100% · ${gs.length} TRACKED</div>
        </div>
      </div>` : '<p class="dim">NO GAMES TRACKED YET.</p>'}
      ${sid === 'steam' ? steamMonths() : ''}
      ${extras.length ? `<div class="chips">${extras.map(([k, v]) => `<span class="chip static">${esc(k.toUpperCase())}: ${esc(v)}</span>`).join('')}</div>` : ''}
      ${gs.length ? `<ul class="ach-list">${gs.map((g) => {
        const a = g.achievements; const full = a.earned >= a.total;
        return `<li>${thumbImg(g, 'mini-thumb')}
          <span class="ach-game"><span class="mini-title">${full ? '<span class="star">★</span> ' : ''}${esc(g.title)}</span>${platformTag(g.platform)}</span>
          <span class="ach-bar">${progressBar(a.earned, a.total, { segments: 20, color: site.color })}</span>
          <span class="ach-num">${a.earned}/${a.total}</span></li>`;
      }).join('')}</ul>` : ''}
    </section>`;
  }).join('');

  return {
    title: 'ACHIEVEMENTS',
    html: `${pageHead('ACHIEVEMENTS', 'TROPHY ROOM')}
<div class="tiles">
  ${tile('EARNED', fmtNum(E, 0), `OF ${fmtNum(T, 0)}`)}
  ${tile('OVERALL', `${pct(E, T)}%`)}
  ${tile('100% GAMES', perfect)}
  ${tile('PSN PLATINUMS', esc(D.profiles.psn?.platinums ?? '—'))}
</div>
${trophyRoom()}
${platinumLog()}
<nav class="chips jump">${ACH_SITE_ORDER.map((s) => `<a class="chip" href="#/achievements" data-jump="ach-${s}">${esc(ACH_SITES[s].label.toUpperCase())}</a>`).join('')}</nav>
${sections}`,
  };
}

function trophyRoom() {
  const t = D.trophies;
  if (!t) return '';
  const b = t.breakdown ?? {};
  const rar = Object.entries(t.rarity ?? {});
  const maxR = Math.max(1, ...rar.map(([, n]) => n));
  return `<section class="trophy-room px-box">
  <h2 class="h2">PSN TROPHY CASE</h2>
  <div class="tcase">
    ${[['platinums', 'PLAT', 'tp'], ['gold', 'GOLD', 'tg'], ['silver', 'SILVER', 'ts'], ['bronze', 'BRONZE', 'tb']]
      .map(([k, l, c]) => `<div class="tcup ${c}"><span class="cup" aria-hidden="true"></span><b>${fmtNum(b[k] ?? 0, 0)}</b><span>${l}</span></div>`).join('')}
  </div>
  <div class="tr-cols">
    <div>
      <h3 class="h3">RARITY SPREAD</h3>
      <div class="ph">${rar.map(([k, n]) => `<div class="ph-row" style="--pc:var(--gold)"><span class="ph-label">${esc(k.toUpperCase())}</span>
        <span class="ph-bar">${'<i></i>'.repeat(Math.max(1, Math.round((n / maxR) * 16)))}</span><span class="ph-val">${fmtNum(n, 0)}</span></div>`).join('')}</div>
    </div>
    <div>
      <h3 class="h3">RAREST EARNED</h3>
      <ol class="rare-list">${(t.rarest ?? []).map((r) => `<li><span class="rare-pct">${fmtNum(r.pct)}%</span>
        <span><b>${esc(r.name)}</b><br><span class="dim">${esc(r.game)}</span></span></li>`).join('')}</ol>
    </div>
  </div>
  ${t.milestones?.length ? `<h3 class="h3">MILESTONES</h3>
  <ol class="milestones">${t.milestones.map((m) => `<li><span class="ms-label">${esc(m.label.toUpperCase())}</span>
    <span>${esc(m.game)}</span><span class="dim">${esc(m.date.length > 4 ? fmtDate(m.date) : m.date)}</span></li>`).join('')}</ol>` : ''}
  <p class="note dim">${fmtNum(t.gamesPlayed, 0)} GAMES ON PSN · ${t.trophiesPerDay} TROPHIES/DAY · FROM ${esc(t.source)} ON ${fmtDate(t.updated)}</p>
</section>`;
}

function steamMonths() {
  const s = D.steamAch;
  if (!s?.months?.length) return '';
  const got = new Map(s.months.map((m) => [m.month, m.count]));
  const last = s.year === Number((s.updated ?? '').slice(0, 4)) ? Number(s.updated.slice(5, 7)) : 12;
  const rows = Array.from({ length: last }, (_, i) => {
    const k = `${s.year}-${String(i + 1).padStart(2, '0')}`, n = got.get(k) ?? 0;
    return [new Date(`${k}-15`).toLocaleString('en', { month: 'short' }).toUpperCase(), n, n ? `${n}` : '—'];
  });
  return `<div class="plat-log"><h3 class="h3">${s.year} UNLOCKS BY MONTH</h3>${bars(rows, '#66c0f4')}
  <p class="note dim">UPDATED ${fmtDate(s.updated)} WITH tools/fetch_steam.py</p></div>`;
}

function raPanel() {
  const r = D.ra;
  if (!r) return '';
  const gs = [...(r.games ?? [])].sort((a, b) => b.earned / (b.total || 1) - a.earned / (a.total || 1));
  const mastered = gs.filter((g) => /mastered|completed|beaten/.test(g.award ?? '')).length;
  const e = sum(gs, (g) => g.earned), t = sum(gs, (g) => g.total);
  // Fill gaps so the chart is a full Jan..last-month timeline, not just active months.
  const got = new Map((r.months ?? []).map((m) => [m.month, m]));
  const last = r.year === Number((r.updated ?? '').slice(0, 4)) ? Number(r.updated.slice(5, 7)) : 12;
  const months = got.size ? Array.from({ length: last }, (_, i) => {
    const k = `${r.year}-${String(i + 1).padStart(2, '0')}`;
    return got.get(k) ?? { month: k, points: 0, count: 0 };
  }) : [];
  const label = (m) => new Date(`${m}-15`).toLocaleString('en', { month: 'short' }).toUpperCase();
  return `<section class="plat-log px-box" id="ach-retroachievements" style="--b:#ffb000">
  <h2 class="h2" style="color:#ffb000">RETROACHIEVEMENTS <small class="dim">${esc(r.user)}</small></h2>
  <div class="tiles">
    ${tile('POINTS', fmtNum(r.points ?? 0, 0), r.truePoints ? `${fmtNum(r.truePoints, 0)} TRUE POINTS` : '')}
    ${tile('SITE RANK', r.rank ? `#${fmtNum(r.rank, 0)}` : '—')}
    ${tile('UNLOCKED', fmtNum(e, 0), `OF ${fmtNum(t, 0)} · ${pct(e, t)}%`)}
    ${tile('BEATEN / MASTERED', mastered, `${gs.length} GAMES`)}
  </div>
  ${months.length ? `<h3 class="h3">${r.year} POINTS BY MONTH</h3>${bars(months.map((m) => [label(m.month), m.points, m.count ? `${fmtNum(m.points, 0)} PTS · ${m.count}` : `—`]), '#ffb000')}` : ''}
  <h3 class="h3">GAMES</h3>
  <ul class="ach-list">${gs.map((g) => `<li>${thumbImg({ title: g.title, thumb: g.icon ?? undefined }, 'mini-thumb')}
    <span class="ach-game"><span class="mini-title">${g.award ? '<span class="star">★</span> ' : ''}${esc(g.title)}</span><span class="dim">${esc(g.console)}</span></span>
    <span class="ach-bar">${progressBar(g.earned, g.total, { segments: 20, color: '#ffb000' })}</span>
    <span class="ach-num">${g.earned}/${g.total}</span></li>`).join('')}</ul>
  <p class="note dim">UPDATED ${fmtDate(r.updated)} WITH tools/fetch_ra.py</p>
</section>`;
}

function platinumLog() {
  const rows = D.extras.platinums ?? [];
  if (!rows.length) return '';
  const num = (k) => rows.filter((r) => typeof r[k] === 'number');
  const ad = avg(num('difficulty').map((r) => r.difficulty)), af = avg(num('fun').map((r) => r.fun));
  const hardest = [...num('difficulty')].sort((a, b) => b.difficulty - a.difficulty)[0];
  const fun = [...num('fun')].sort((a, b) => b.fun - a.fun)[0];
  const targets = D.extras.platTargets ?? [];
  const cell = (v) => (typeof v === 'number' ? fmtNum(v) : v ? esc(v) : '—');
  return `<section class="plat-log px-box">
  <h2 class="h2">PLATINUM LOG</h2>
  <div class="tiles">
    ${tile('PLATINUMS LOGGED', rows.length)}
    ${tile('AVG DIFFICULTY', ad != null ? `${fmtNum(ad)}/10` : '—')}
    ${tile('HARDEST', esc(hardest?.title ?? '—'), hardest ? `${fmtNum(hardest.difficulty)}/10` : '', 'wide-text')}
    ${tile('MOST FUN', esc(fun?.title ?? '—'), fun ? `${fmtNum(fun.fun)}/10` : '', 'wide-text')}
  </div>
  <div class="scroll"><table class="ptable">
    <thead><tr><th>#</th><th>GAME</th><th>DATE</th><th>DIFF</th><th>FUN</th><th>HRS</th></tr></thead>
    <tbody>${[...rows].reverse().map((r) => `<tr><td class="gold">${r.no}</td><td>${esc(r.title)} <span class="dim">${esc(r.console)}</span></td>
      <td>${r.date ? fmtDate(r.date) : '—'}</td><td>${cell(r.difficulty)}</td><td>${cell(r.fun)}</td><td>${cell(r.hours)}</td></tr>`).join('')}</tbody>
  </table></div>
  ${targets.length ? `<h3 class="h3">PLATINUM TARGETS <small class="dim">EST. HOURS · DIFFICULTY</small></h3>
  <ul class="targets">${targets.map((t) => `<li class="${t.done ? 'done' : ''}"><span>${t.done ? '★' : '○'}</span>
    <span>${esc(t.title)}</span><span class="dim">${t.estHours ?? '?'}H · ${t.estDifficulty ?? '?'}/10</span></li>`).join('')}</ul>` : ''}
</section>`;
}

// ------------------------------------------------------------------ BACKLOG
function backlogPage(_p, q) {
  const pri = q.get('priority') ?? 'all';
  const items = D.backlog
    .filter((b) => pri === 'all' || b.priority === pri)
    .sort((a, b) => (PRIORITY[a.priority]?.rank ?? 9) - (PRIORITY[b.priority]?.rank ?? 9) || (a.addedDate ?? '').localeCompare(b.addedDate ?? ''));
  return {
    title: 'BACKLOG',
    html: `${pageHead('BACKLOG', `${D.backlog.length} GAMES WAITING IN THE PILE`)}
<div class="controls">${toggleBtn('priority', 'all', 'ALL', pri === 'all')}${Object.entries(PRIORITY).map(([k, v]) => toggleBtn('priority', k, v.label, pri === k)).join('')}</div>
${items.length ? `<ul class="backlog">${items.map((b) => `<li class="bl-item px-box" style="--pc:${PLATFORMS[b.platform]?.color}">
  ${thumbImg(b, 'bl-thumb')}
  <div class="bl-info">
    <h3 class="bl-title">${esc(b.title)}</h3>
    <div class="tags">${b.platform ? platformTag(b.platform) : ''}${b.demo ? '<span class="chip static demo">DEMO</span>' : ''}${priorityBadge(b.priority)}${b.wantsPlatinum && b.wantsPlatinum !== 'No' ? `<span class="chip static">PLAT? ${esc(b.wantsPlatinum.toUpperCase())}</span>` : ''}</div>
    ${b.progress != null ? `<div class="bl-prog">${progressBar(Math.round(b.progress * 100), 100, { segments: 20 })}<span class="dim">${Math.round(b.progress * 100)}% THROUGH</span></div>` : ''}
    ${b.notes ? `<p class="bl-notes">${esc(b.notes)}</p>` : ''}
    ${b.addedDate ? `<p class="dim">ADDED ${fmtDate(b.addedDate)}</p>` : ''}
  </div></li>`).join('')}</ul>` : empty('BACKLOG CLEAR. (YEAH RIGHT.)')}`,
  };
}

// ------------------------------------------------------------------ REVIEWS
function reviewsPage(p, q) {
  const focus = p[1];
  const sort = q.get('sort') ?? 'date';
  const rs = D.games.filter((g) => g.review).sort((a, b) =>
    sort === 'score'
      ? (b.score ?? -1) - (a.score ?? -1) || (b.dateBeaten ?? '').localeCompare(a.dateBeaten ?? '')
      : (b.dateBeaten ?? '').localeCompare(a.dateBeaten ?? '')
  );
  return {
    title: 'REVIEWS',
    html: `${pageHead('REVIEWS', `${rs.length} WRITTEN`)}
<div class="controls"><span class="ctl-label">SORT</span>${toggleBtn('sort', 'date', 'DATE', sort === 'date')}${toggleBtn('sort', 'score', 'SCORE', sort === 'score')}</div>
${rs.length ? `<div class="reviews">${rs.map((g) => `<article class="review px-box" id="review-${esc(g.id)}" style="--pc:${PLATFORMS[g.platform]?.color}">
  ${thumbImg(g, 'rv-thumb')}
  <div class="rv-body">
    <header><span class="rv-no">#${D.ctx.reviewNo.get(g.id)}</span><h2 class="rv-title">${esc(g.title)}</h2></header>
    <div class="tags">${platformTag(g.platform)}<span class="dim">${fmtDate(g.dateBeaten)}</span><span class="dim">${fmtHours(g.playtimeHours)}</span></div>
    <div class="rv-score">${hearts(g.score)}</div>
    <div class="rv-text">${paragraphs(g.review)}</div>
  </div></article>`).join('')}</div>` : empty('NO REVIEWS YET.')}`,
    after: () => {
      if (!focus) return;
      const el = document.getElementById(`review-${focus}`);
      if (el) { el.classList.add('highlight'); el.scrollIntoView({ block: 'start' }); }
    },
  };
}

// ------------------------------------------------------------------ STATS
function statsPage(_p, q) {
  const year = q.get('year') ?? 'all';
  const plat = q.get('platform') ?? 'all';
  const order = q.get('order') === 'desc' ? 'desc' : 'asc';

  let gs = D.games.filter((g) => plat === 'all' || g.platform === plat);
  if (year !== 'all') gs = gs.filter((g) => isDone(g) && yearOf(g.dateBeaten) === Number(year));
  const { done, rest } = sortByBeaten(gs, order);

  return {
    title: 'STATS',
    html: `${pageHead('STATS', 'EVERY GAME, IN THE ORDER I BEAT THEM')}
<div class="controls">
  ${select('year', year, [['all', 'ALL YEARS'], ...D.allYears.map((y) => [y, y])])}
  ${select('platform', plat, [['all', 'ALL PLATFORMS'], ...PLATFORM_ORDER.map((id) => [id, PLATFORMS[id].label.toUpperCase()])])}
  <button class="chip" data-q="order" data-v="${order === 'asc' ? 'desc' : 'asc'}">ORDER: ${order === 'asc' ? 'OLDEST ▲' : 'NEWEST ▼'}</button>
  <span class="dim count">${done.length} BEATEN · ${fmtNum(sum(gs, (g) => g.playtimeHours), 0)}H</span>
</div>
${insights(gs)}
${done.length ? cardGrid(done, D.ctx) : empty('NO BEATEN GAMES MATCH.')}
${rest.length ? `<h2 class="h2 divider">UNFINISHED / JUST PLAYED</h2>${cardGrid(rest, D.ctx)}` : ''}`,
  };
}

function bars(rows, color = 'var(--green)', segs = 16) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return `<div class="ph">${rows.map(([label, v, val, c]) => `<div class="ph-row" style="--pc:${c ?? color}">
    <span class="ph-label">${label}</span><span class="ph-bar">${'<i></i>'.repeat(v > 0 ? Math.max(1, Math.round((v / max) * segs)) : 0)}</span>
    <span class="ph-val">${val ?? v}</span></div>`).join('')}</div>`;
}

// Analysis of whatever set of games the Stats filters selected
function insights(gs) {
  if (!gs.length) return '';
  const done = gs.filter(isDone);
  const sc = gs.filter((g) => g.score != null);
  const a = avg(sc.map((g) => g.score));
  const tens = sc.filter((g) => g.score >= 10);
  const longest = [...gs].sort((x, y) => (y.playtimeHours ?? 0) - (x.playtimeHours ?? 0))[0];

  const tierRows = TIERS.map((t) => {
    const n = sc.filter((g) => tierOf(g.score) === t).length;
    return [`${t.id} <small class="dim">${esc(t.label.toUpperCase())}</small>`, n];
  });
  const byYear = {};
  done.forEach((g) => g.dateBeaten && (byYear[yearOf(g.dateBeaten)] = (byYear[yearOf(g.dateBeaten)] ?? 0) + 1));
  const yearRows = Object.keys(byYear).sort().map((y) => [y, byYear[y]]);

  const platRows = PLATFORM_ORDER.map((id) => {
    const p = gs.filter((g) => g.platform === id);
    if (!p.length) return null;
    const pa = avg(scored(p));
    return [esc(PLATFORMS[id].label.toUpperCase()), p.length, `${p.length} · ${pct(p.filter(isDone).length, p.length)}% · ${pa != null ? fmtNum(pa) : '—'}`, PLATFORMS[id].color];
  }).filter(Boolean);

  const series = FRANCHISES.map(([name, re]) => {
    const f = gs.filter((g) => re.test(g.title));
    return { name, n: f.length, a: avg(scored(f)) };
  }).filter((f) => f.n >= 2).sort((x, y) => y.n - x.n || (y.a ?? 0) - (x.a ?? 0)).slice(0, 10);
  const bestSeries = [...series].filter((f) => f.n >= 3 && f.a != null).sort((x, y) => y.a - x.a)[0];

  return `<details class="insights px-box" open>
  <summary class="h2">▶ ANALYSIS <small class="dim">(${gs.length} GAMES IN VIEW)</small></summary>
  <div class="tiles">
    ${tile('FINISHED', `${pct(done.length, gs.length)}%`, `${done.length}/${gs.length} GAMES`)}
    ${tile('AVG SCORE', a != null ? fmtNum(a) : '—', a != null ? `TIER ${tierOf(a).id}` : '')}
    ${tile('PERFECT 10s', tens.length, tens.length ? `${pct(tens.length, sc.length)}% OF SCORED` : '')}
    ${tile('PLATINUMS', gs.filter((g) => g.status === 'platinum').length)}
    ${tile('RETRO', gs.filter((g) => g.retro).length, `${gs.filter((g) => g.retro === 'hardware').length} ON ORIGINAL HARDWARE`)}
    ${tile('LONGEST', longest?.playtimeHours ? `${fmtNum(longest.playtimeHours, 0)}H` : '—', esc(longest?.playtimeHours ? longest.title : ''))}
    ${bestSeries ? tile('BEST SERIES', esc(bestSeries.name.toUpperCase()), `AVG ${fmtNum(bestSeries.a)} OVER ${bestSeries.n}`, 'wide-text') : ''}
  </div>
  <div class="ins-grid">
    <div><h3 class="h3">SCORE TIERS</h3>${bars(tierRows, 'var(--gold)')}</div>
    ${yearRows.length > 1 ? `<div><h3 class="h3">BEATEN PER YEAR</h3>${bars(yearRows, 'var(--green)')}</div>` : ''}
    ${platRows.length > 1 ? `<div><h3 class="h3">BY PLATFORM <small class="dim">GAMES · FINISHED · AVG</small></h3>${bars(platRows)}</div>` : ''}
    ${series.length ? `<div><h3 class="h3">FAVOURITE SERIES <small class="dim">GAMES · AVG</small></h3>${bars(series.map((f) => [esc(f.name.toUpperCase()), f.n, `${f.n} · ${f.a != null ? fmtNum(f.a) : '—'}`]), 'var(--cyan)')}</div>` : ''}
  </div>
</details>`;
}

// ------------------------------------------------------------------ 404
function notFound() {
  return {
    title: 'GAME OVER',
    html: `<section class="title-screen"><h1 class="logo-big red">GAME<br>OVER</h1><p>PAGE NOT FOUND.</p><a class="press-start" href="#/">▶ CONTINUE?</a></section>`,
  };
}

// ------------------------------------------------------------------ boot
function installControls() {
  app.addEventListener('change', (e) => {
    const el = e.target.closest('select[data-q]');
    if (el) setQuery(el.dataset.q, el.value);
  });
  app.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-q]');
    if (b) setQuery(b.dataset.q, b.dataset.v);
    const j = e.target.closest('[data-jump]');
    if (j) { e.preventDefault(); document.getElementById(j.dataset.jump)?.scrollIntoView({ behavior: 'smooth' }); }
  });
}

function installCrtToggle() {
  const btn = document.getElementById('crt-btn');
  const apply = (on) => { document.body.classList.toggle('crt', on); btn.setAttribute('aria-pressed', String(on)); btn.textContent = `CRT: ${on ? 'ON' : 'OFF'}`; };
  apply(localStorage.getItem('crt') !== 'off');
  btn.addEventListener('click', () => { const on = !document.body.classList.contains('crt'); localStorage.setItem('crt', on ? 'on' : 'off'); apply(on); });
}

async function boot() {
  buildNav();
  installThumbFallback();
  installCardHandlers(app);
  installControls();
  installCrtToggle();
  try {
    D = await loadData();
  } catch (err) {
    app.innerHTML = `<section class="title-screen"><h1 class="logo-big red">LOAD<br>ERROR</h1>
      <p>${esc(err.message)}</p>
      <p class="dim">Opened via file://? Run <code>python3 -m http.server</code> and visit http://localhost:8000</p></section>`;
    console.error(err);
    return;
  }
  if (D.site.sampleData) document.getElementById('sample-banner').hidden = false;
  if (D.site.updated) document.getElementById('updated').textContent = `UPDATED ${fmtDate(D.site.updated)}`;
  window.addEventListener('hashchange', render);
  render();
}

boot();
