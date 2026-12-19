/* Scorebug (formerly dot sports) — web app, v0.1 (bones)
   Home (your teams) · Scores (six leagues) · Game page.
   All data comes straight from ESPN's public API. */
'use strict';

// Version check: when you open the app (or every few minutes), ask the site which version is current.
// If it's newer than what's running, reload so changes show up without closing the app.
const APP_VERSION = '19';
// Light / dark follows the phone. Screens redraw when it changes.
const LIGHT = () => window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches;
if (window.matchMedia) matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
  for (const k in stacks) for (const sc of stacks[k]) sc.refresh && sc.refresh();
});
async function checkForUpdate() {
  try {
    const r = await fetch('version.txt?t=' + Date.now(), { cache: 'no-store' });
    const v = (await r.text()).trim();
    if (v && v !== APP_VERSION && sessionStorage.getItem('reloadedFor') !== v) { sessionStorage.setItem('reloadedFor', v); const u = new URL(location.href); u.searchParams.set('r', Date.now()); location.replace(u.href); }
  } catch (e) {}
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); });
setInterval(checkForUpdate, 5 * 60 * 1000);
setTimeout(checkForUpdate, 3000);

const API = 'https://site.api.espn.com/apis/site/v2/sports';

const LEAGUES = [
  { key: 'nfl', name: 'NFL', path: 'football/nfl', mode: 'week', logo: 'teamlogos/leagues/500/nfl.png' },
  { key: 'cfb', name: 'CFB', path: 'football/college-football', mode: 'week', groups: 80, college: true, sport: 'football', logo: 'espn/misc_logos/500/ncaa.png' },
  { key: 'nba', name: 'NBA', path: 'basketball/nba', mode: 'day', logo: 'teamlogos/leagues/500/nba.png' },
  { key: 'cbb', name: 'CBB', path: 'basketball/mens-college-basketball', mode: 'day', groups: 50, college: true, sport: 'basketball', logo: 'espn/misc_logos/500/ncaa.png' },
  { key: 'mlb', name: 'MLB', path: 'baseball/mlb', mode: 'day', logo: 'teamlogos/leagues/500/mlb.png' },
  { key: 'ufc', name: 'UFC', path: 'mma/ufc', mode: 'event', logo: 'teamlogos/leagues/500/ufc.png' },
];
const lgLogo = l => `https://a.espncdn.com/combiner/i?img=/i/${l.logo}&w=80&h=80`;

// Small sport badge for college teams (football vs basketball), like ESPN's favorites row.
const SPORT_ICON = {
  football: `<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="12" rx="10" ry="6.2" transform="rotate(-35 12 12)" fill="#8b4a22"/><g stroke="#fff" stroke-width="1.6" stroke-linecap="round" transform="rotate(-35 12 12)"><path d="M8.2 12h7.6"/><path d="M10 10.6v2.8M12 10.6v2.8M14 10.6v2.8"/><path d="M4.3 9.6v4.8M19.7 9.6v4.8" stroke-width="1.2"/></g></svg>`,
  basketball: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#e8742b"/><g fill="none" stroke="#2a1608" stroke-width="1.3"><path d="M2 12h20M12 2v20"/><path d="M5.2 4.8c3 2.2 3 12.2 0 14.4M18.8 4.8c-3 2.2-3 12.2 0 14.4"/></g></svg>`,
};
const sportBadge = lg => lg && lg.sport ? `<i class="sbadge" title="${lg.sport === 'football' ? 'Football' : 'Basketball'}">${SPORT_ICON[lg.sport]}</i>` : '';
const LG = Object.fromEntries(LEAGUES.map(l => [l.key, l]));

// Favorites: "league:teamID". Saved on the phone.
const DEFAULT_FAVS = ['cbb:150', 'cfb:150', 'cfb:2', 'cfb:2335', 'cbb:2335', 'nfl:33', 'mlb:10'];
function loadFavs() {
  try { const v = JSON.parse(localStorage.getItem('favs')); if (Array.isArray(v)) return v; } catch (e) {}
  return DEFAULT_FAVS.slice();
}
let FAVS = loadFavs();
const isFav = (lg, id) => FAVS.includes(`${lg}:${id}`);

/* ---------------- helpers ---------------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const sameDay = (a, b) => ymd(a) === ymd(b);
const time = d => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

async function api(url) {
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}
function scoreboardURL(lg, q = '') {
  let u = `${API}/${lg.path}/scoreboard?${q}`;
  if (lg.groups) u += `&groups=${lg.groups}&limit=300`;
  return u;
}

/* ---------------- game-day summaries (dims empty days on the Scores date strip) ----------------
   For each league + day (or week) we keep a tiny list of its games: [team1, team2, conf1, conf2, ranked].
   Saved on the phone, so it's only downloaded once; finished days never reload, upcoming ones every 6 hours. */
const DAYSUM_KEY = 'daysum1';
let DAYSUM = (() => { try { return JSON.parse(localStorage.getItem(DAYSUM_KEY)) || {}; } catch (e) { return {}; } })();
function saveDaySum() {
  const keys = Object.keys(DAYSUM);
  if (keys.length > 500) keys.sort((a, b) => DAYSUM[a].at - DAYSUM[b].at).slice(0, keys.length - 500).forEach(k => delete DAYSUM[k]);
  try { localStorage.setItem(DAYSUM_KEY, JSON.stringify(DAYSUM)); } catch (e) {}
}
function putDaySum(lg, key, events, past) {
  const g = (events || []).map(ev => {
    const cs = ev.competitions[0].competitors;
    return [cs[0] && cs[0].team && cs[0].team.id, cs[1] && cs[1].team && cs[1].team.id,
      cs[0] && cs[0].team && cs[0].team.conferenceId, cs[1] && cs[1].team && cs[1].team.conferenceId,
      cs.some(c => c.curatedRank && c.curatedRank.current <= 25) ? 1 : 0];
  });
  const done = past || (g.length > 0 && (events || []).every(ev => ev.competitions[0].status.type.state === 'post'));
  DAYSUM[`${lg.key}|${key}`] = { at: Date.now(), done, g };
}
const daySumStale = (lg, key) => { const e = DAYSUM[`${lg.key}|${key}`]; return !e || (!e.done && Date.now() - e.at > 6 * 3600000); };
// Same rule as the Scores list: your teams always show; otherwise the chosen group (All / Top 25 / a conference).
function sumGameShows(g, lg, group) {
  if (isFav(lg.key, g[0]) || isFav(lg.key, g[1])) return true;
  if (!lg.college || group === 'all') return true;
  if (group === 'top25') return !!g[4];
  return String(g[2]) === group || String(g[3]) === group;
}
// true = has games, false = none, null = not known yet
function dayHasGames(lg, key, group) {
  const e = DAYSUM[`${lg.key}|${key}`];
  return e ? e.g.some(g => sumGameShows(g, lg, group)) : null;
}

/* ---------------- navigation: one stack per tab ---------------- */
const stacks = { home: [], scores: [], standings: [], search: [] };
let activeTab = 'home';

function push(tab, screen, animate = true) {
  const host = document.getElementById('tab-' + tab);
  const stack = stacks[tab];
  const prev = stack[stack.length - 1];
  screen.el.classList.add('screen');
  if (animate && prev) screen.el.classList.add('enter');
  host.appendChild(screen.el);
  stack.push(screen);
  if (animate && prev) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      screen.el.classList.remove('enter');
      prev.el.classList.add('under');
    }));
  }
  screen.refresh && screen.refresh();
}
function pop(tab = activeTab) {
  const stack = stacks[tab];
  if (stack.length < 2) return;
  const top = stack.pop();
  const prev = stack[stack.length - 1];
  top.el.classList.remove('dragging');
  top.el.style.transform = '';
  prev.el.classList.remove('dragging');
  prev.el.style.transform = '';
  top.el.classList.add('enter');
  prev.el.classList.remove('under');
  setTimeout(() => top.el.remove(), 300);
  if (prev.dirty) { prev.dirty = false; prev.refresh(); }
}
const topScreen = (tab = activeTab) => stacks[tab][stacks[tab].length - 1];

function switchTab(tab) {
  if (tab === activeTab) {
    // tapping the current tab: back to its first screen, scroll to top, refresh
    while (stacks[tab].length > 1) pop(tab);
    const s = topScreen(tab);
    s.el.scrollTo({ top: 0, behavior: 'smooth' });
    s.refresh && s.refresh();
    return;
  }
  activeTab = tab;
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.id === 'tab-' + tab));
  document.querySelectorAll('#tabbar button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
  const s = topScreen(tab);
  if (s && s.onShow) s.onShow();
  if (s && (s.dirty || Date.now() - (s.last || 0) > 15000)) { s.dirty = false; s.refresh(); }
}
document.getElementById('tabbar').addEventListener('click', e => {
  const b = e.target.closest('button'); if (b) switchTab(b.dataset.tab);
});

// Swipe from the left edge to go back (our own gesture, so it never leaves the app).
(function edgeSwipe() {
  let sx = 0, sy = 0, dx = 0, on = false, decided = false, top, under;
  document.addEventListener('touchstart', e => {
    const t = e.touches[0];
    if (stacks[activeTab].length < 2 || t.clientX > 28 || (e.target.closest && e.target.closest('.chart.scrub, .bk'))) return;
    on = true; decided = false; sx = t.clientX; sy = t.clientY; dx = 0;
    top = topScreen(); under = stacks[activeTab][stacks[activeTab].length - 2];
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!on) return;
    const t = e.touches[0];
    dx = Math.max(0, t.clientX - sx);
    if (!decided) {
      if (Math.abs(t.clientY - sy) > 12 && Math.abs(t.clientY - sy) > dx) { on = false; return; }
      if (dx > 8) { decided = true; top.el.classList.add('dragging'); under.el.classList.add('dragging'); }
    }
    if (decided) {
      e.preventDefault();
      const w = window.innerWidth;
      top.el.style.transform = `translateX(${dx}px)`;
      under.el.style.transform = `translateX(${-25 + 25 * dx / w}%)`;
    }
  }, { passive: false });
  document.addEventListener('touchend', () => {
    if (!on) return; on = false;
    if (!decided) return;
    top.el.classList.remove('dragging'); under.el.classList.remove('dragging');
    if (dx > window.innerWidth * 0.3) pop();
    else { top.el.style.transform = ''; under.el.style.transform = ''; }
  });
})();

// Tap the iPhone status bar → jump to the top (like native apps).
// iOS only does this for the page itself, so the page is kept 1px scrolled; when iOS scrolls it to 0, we scroll the current screen up.
(function statusBarTap() {
  const spacer = document.createElement('div');
  spacer.style.cssText = 'height:calc(100vh + 60px);width:1px;pointer-events:none';
  document.body.appendChild(spacer);
  const park = () => { if (window.scrollY !== 30) window.scrollTo(0, 30); };
  window.addEventListener('load', () => setTimeout(park, 50));
  setTimeout(park, 300);
  let t = null;
  window.addEventListener('scroll', () => {
    if (window.scrollY < 5) {
      const s = topScreen(); if (s) s.el.scrollTo({ top: 0, behavior: 'smooth' });
    }
    clearTimeout(t); t = setTimeout(park, 400);
  }, { passive: true });
})();

// No pinch zoom, no double-tap zoom.
document.addEventListener('gesturestart', e => e.preventDefault());
document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });

/* ---------------- refresh loop ---------------- */
// Live: every 15 s. Otherwise: every 5 min. Paused while the app is in the background.
setInterval(() => {
  if (document.hidden) return;
  const s = topScreen(); if (!s || !s.refresh || s.loading) return;
  const age = Date.now() - (s.last || 0);
  if ((s.live && age > 15000) || age > 300000) s.refresh();
}, 5000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { const s = topScreen(); if (s && Date.now() - (s.last || 0) > 15000) s.refresh(); }
});

/* ---------------- game cells (ESPN-style stacked rows) ---------------- */
const scoreVal = x => x == null ? '' : (typeof x === 'object' ? (x.displayValue ?? x.value) : x);
function teamRow(c, lg, state, sit, otherScore) {
  const t = c.team || {};
  const rank = c.curatedRank && c.curatedRank.current <= 25 ? c.curatedRank.current : '';
  const recs = c.records || c.record || [];
  const rec = (recs[0] && (recs[0].summary || recs[0].displayValue)) || '';
  const sc = scoreVal(c.score);
  const win = state === 'post' && (c.winner === true || (c.winner == null && Number(sc) > Number(otherScore)));
  const lose = state === 'post' && !win;
  const poss = sit && sit.possession && sit.possession === t.id;
  const right = state === 'pre' ? `<span class="rec">${esc(rec)}</span>` : `<span class="sc">${esc(sc)}</span><span class="arrow">${win ? '◀' : ''}</span>`;
  return `<div class="trow${lose ? ' lose' : ''}">
    <img src="${esc(logoOf(t))}" alt="" loading="lazy">
    <span class="rk">${rank}</span>
    <span class="nm">${esc(lg.college ? (t.location || t.shortDisplayName) : (t.shortDisplayName || t.name))}${isFav(lg.key, t.id) ? '<i class="star">★</i>' : ''}${poss ? '<i class="pos">●</i>' : ''}</span>
    ${right}</div>`;
}

function statusHTML(comp, ev, showDate) {
  const st = comp.status.type;
  const d = new Date(ev.date);
  const b = comp.broadcasts && comp.broadcasts[0];
  const tv = b ? ((b.names && b.names[0]) || (b.media && b.media.shortName) || '') : '';
  const day = `${DOW[d.getDay()]}, ${d.getMonth() + 1}/${d.getDate()}`;
  if (st.state === 'pre') {
    if (st.name === 'STATUS_POSTPONED' || st.name === 'STATUS_CANCELED') return `<div class="status"><b>${esc(st.shortDetail)}</b></div>`;
    const when = sameDay(d, new Date()) && !showDate ? '' : `<span>${day}</span>`;
    return `<div class="status"><b>${ev.timeValid === false ? 'TBD' : time(d)}</b>${when}${tv ? `<span>${esc(tv)}</span>` : ''}</div>`;
  }
  if (st.state === 'in') return `<div class="status live"><b>${esc(st.shortDetail)}</b>${tv ? `<span>${esc(tv)}</span>` : ''}</div>`;
  return `<div class="status"><b>${esc(st.shortDetail)}</b>${showDate || !sameDay(d, new Date()) ? `<span>${day}</span>` : ''}</div>`;
}

function situationHTML(comp, lg) {
  const s = comp.situation; if (!s || comp.status.type.state !== 'in') return '';
  if (lg.path.startsWith('football') && s.downDistanceText)
    return `<div class="sit${s.isRedZone ? ' rz' : ''}">${esc(s.downDistanceText)}</div>`;
  if (lg.key === 'mlb') {
    const bases = [s.onFirst && '1st', s.onSecond && '2nd', s.onThird && '3rd'].filter(Boolean);
    return `<div class="sit">${s.balls ?? 0}-${s.strikes ?? 0}, ${s.outs ?? 0} out${s.outs === 1 ? '' : 's'}${bases.length ? ' · on ' + bases.join(' & ') : ''}</div>`;
  }
  return '';
}

function gameCell(ev, lg, showDate) {
  const comp = ev.competitions[0];
  const st = comp.status.type.state;
  const cs = comp.competitors.slice().sort((a, b) => (a.homeAway === 'away' ? -1 : 1));
  const note = comp.notes && comp.notes[0] && comp.notes[0].headline;
  const o = comp.odds && comp.odds[0];
  const odds = st === 'pre' && o && o.details ? `<div class="odds">Spread: <b>${esc(o.details)}</b>${o.overUnder ? ` · Total: <b>${esc(o.overUnder)}</b>` : ''}</div>` : '';
  return `<div class="cell" data-game="${esc(ev.id)}" data-league="${lg.key}">
    <div class="body"><div class="teams">${teamRow(cs[0], lg, st, comp.situation, scoreVal(cs[1].score))}${teamRow(cs[1], lg, st, comp.situation, scoreVal(cs[0].score))}</div>${statusHTML(comp, ev, showDate)}</div>
    ${situationHTML(comp, lg)}${note ? `<div class="note">${esc(note)}</div>` : ''}${odds}</div>`;
}

// UFC: one card per event, bouts listed main event first. (No game page yet.)
function fightCard(ev) {
  const bouts = ev.competitions.slice().reverse();
  return `<div class="section">${esc(ev.name)} · ${DOW[new Date(ev.date).getDay()]} ${new Date(ev.date).getMonth() + 1}/${new Date(ev.date).getDate()}</div>` +
    bouts.map(b => {
      const st = b.status.type;
      const rows = b.competitors.slice().sort((x, y) => x.order - y.order).map(c => {
        const lose = st.state === 'post' && c.winner === false;
        const rec = (c.records && c.records[0] && c.records[0].summary) || '';
        const flag = c.athlete && c.athlete.flag ? c.athlete.flag.href : '';
        return `<div class="trow${lose ? ' lose' : ''}"><img src="${esc(flag)}" alt=""><span class="nm">${esc(c.athlete ? c.athlete.displayName : '')}</span><span class="rec">${esc(rec)}</span></div>`;
      }).join('');
      const status = st.state === 'pre' ? time(new Date(b.date)) : st.shortDetail;
      return `<div class="cell"><div class="note">${esc(b.type && b.type.abbreviation || '')}</div><div class="body"><div class="teams">${rows}</div><div class="status${st.state === 'in' ? ' live' : ''}">${esc(status)}</div></div></div>`;
    }).join('');
}

function hasFav(ev, lg) {
  return ev.competitions[0].competitors.some(c => c.team && isFav(lg.key, c.team.id));
}
const isLive = ev => ev.competitions.some(c => c.status.type.state === 'in');

// Taps anywhere: the nearest player / team / game link wins
document.addEventListener('click', e => {
  const t = e.target.closest('[data-player],[data-team],[data-game]'); if (!t) return;
  const lg = LG[t.dataset.league];
  if (t.dataset.player) push(activeTab, PlayerScreen(t.dataset.player, lg));
  else if (t.dataset.team) push(activeTab, TeamScreen(t.dataset.team, lg));
  else push(activeTab, GameScreen(t.dataset.game, lg));
});

/* ---------------- HOME ---------------- */
function HomeScreen() {
  const el = document.createElement('div');
  const s = { el, live: false, last: 0, loading: false, teams: null, teamsAt: 0 };
  el.innerHTML = `<div class="title">Scorebug</div><div class="hbody"><div class="spin">LOADING</div></div>`;

  s.refresh = async () => {
    s.loading = true;
    const now = new Date();
    const favLeagues = [...new Set(FAVS.map(f => f.split(':')[0]))].map(k => LG[k]).filter(Boolean);
    try {
      // 1. today's games (football: this week) for leagues you follow
      const boards = await Promise.all(favLeagues.map(lg =>
        api(scoreboardURL(lg, lg.mode === 'day' ? `dates=${ymd(now)}` : ''))
          .then(d => ({ lg, events: (d.events || []).filter(ev => hasFav(ev, lg)) }))
          .catch(() => ({ lg, events: [] }))));
      // 2. each team's record, standing and next game (every 5 min), from its schedule
      if (!s.teams || Date.now() - s.teamsAt > 300000) {
        const sched = (lg, id, type) => api(`${API}/${lg.path}/teams/${id}/schedule?seasontype=${type}`);
        s.teams = await Promise.all(FAVS.map(async f => {
          const [k, id] = f.split(':'); const lg = LG[k];
          try {
            let d = await sched(lg, id, 2);
            let next = (d.events || []).find(e => e.competitions[0].status.type.state !== 'post');
            if (!next) {                                   // regular season over: look at the postseason
              const p = await sched(lg, id, 3).catch(() => null);
              if (p) next = (p.events || []).find(e => e.competitions[0].status.type.state !== 'post');
            }
            return { lg, t: d.team, next };
          } catch (e) { return null; }
        }));
        s.teamsAt = Date.now();
      }
      const games = boards.flatMap(b => b.events.map(ev => ({ ev, lg: b.lg })))
        .sort((a, b) => new Date(a.ev.date) - new Date(b.ev.date));
      s.live = games.some(g => isLive(g.ev));
      const gameIds = new Set(games.map(g => g.ev.id));

      let html = `<div class="favs">${s.teams.filter(Boolean).map(({ lg, t }) => `<div class="fav" data-team="${esc(t.id)}" data-league="${lg.key}"><span>${imgTag(t.logo, 'fl')}${sportBadge(lg)}</span><small>${esc(t.abbreviation || '')}</small></div>`).join('')}</div>`;
      html += `<div class="section">Your games</div>`;
      html += games.length ? `<div class="list">${games.map(g => gameCell(g.ev, g.lg)).join('')}</div>` : `<div class="empty">No games today.</div>`;
      html += `<div class="section">My teams</div><div class="list">`;
      html += s.teams.filter(Boolean).map(({ lg, t, next: nx }) => {
        let next = '';
        if (nx && gameIds.has(nx.id)) next = `<div class="nx">Today</div>`;
        else if (nx) {
          const c = nx.competitions[0];
          const opp = c.competitors.find(x => x.team && x.team.id !== t.id);
          const d = new Date(nx.date);
          const vs = opp ? `${opp.homeAway === 'home' ? '@' : 'vs'} ${esc(opp.team.abbreviation)}` : '';
          next = `<div class="nx" data-game="${esc(nx.id)}" data-league="${lg.key}">${vs}<br>${DOW[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}</div>`;
        } else next = `<div class="nx">Season over</div>`;
        return `<div class="team" data-team="${esc(t.id)}" data-league="${lg.key}"><img src="${esc(t.logo || '')}" alt=""><div><div class="tn">${esc(t.displayName)}</div><div class="ts">${esc(lg.name)} · ${esc(t.recordSummary || '')}${t.standingSummary ? ' · ' + esc(t.standingSummary) : ''}</div></div>${next}</div>`;
      }).join('') + `</div>`;
      html += `<div class="updated">Updated ${time(new Date())} · version ${APP_VERSION}</div>`;
      $('.hbody', el).innerHTML = html;
    } catch (e) {
      $('.hbody', el).innerHTML = `<div class="empty">Offline. Check your connection.</div>`;
    }
    s.last = Date.now(); s.loading = false;
  };
  return s;
}

/* ---------------- SCORES ---------------- */
function ScoresScreen() {
  const el = document.createElement('div');
  const s = { el, live: false, last: 0, loading: false };
  const st = { lg: LG[(() => { try { return localStorage.getItem('scoresLg'); } catch (e) {} })()] || LG.cbb, date: new Date(), week: {}, cal: {}, group: { cbb: 'top25', cfb: 'top25' } };
  // College conference filter (ESPN conference ids; power conferences first, like ESPN)
  const CONFS = {
    cbb: [['2', 'ACC'], ['8', 'Big 12'], ['4', 'Big East'], ['7', 'Big Ten'], ['23', 'SEC'], ['1', 'America East'], ['62', 'American'], ['3', 'Atlantic 10'], ['46', 'ASUN'], ['5', 'Big Sky'], ['6', 'Big South'], ['9', 'Big West'], ['10', 'CAA'], ['11', 'CUSA'], ['45', 'Horizon'], ['12', 'Ivy League'], ['13', 'MAAC'], ['14', 'MAC'], ['16', 'MEAC'], ['18', 'Missouri Valley'], ['44', 'Mountain West'], ['19', 'NEC'], ['20', 'OVC'], ['21', 'Pac-12'], ['22', 'Patriot League'], ['24', 'SoCon'], ['25', 'Southland'], ['26', 'SWAC'], ['49', 'Summit League'], ['27', 'Sun Belt'], ['30', 'UAC'], ['29', 'WCC']],
    cfb: [['1', 'ACC'], ['4', 'Big 12'], ['5', 'Big Ten'], ['8', 'SEC'], ['151', 'American'], ['12', 'CUSA'], ['18', 'FBS Independents'], ['15', 'MAC'], ['17', 'Mountain West'], ['9', 'Pac-12'], ['37', 'Sun Belt']],
  };
  const groupName = k => k === 'top25' ? 'Top 25' : k === 'all' ? 'All Games' : ((CONFS[st.lg.key] || []).find(c => c[0] === k) || [, 'Conference'])[1];

  el.innerHTML = `<div class="title">Scores</div>
    <div class="utabs lgs">${LEAGUES.map(l => `<button class="ut" data-lg="${l.key}"><img class="lgl" src="${lgLogo(l)}" alt="" onerror="this.remove()">${l.name}</button>`).join('')}</div>
    <div class="strip dates" style="margin-top:12px"></div>
    <div class="strip filters"></div>
    <div class="sclist"><div class="spin">LOADING</div></div>`;

  function drawLeagues() {
    el.querySelectorAll('[data-lg]').forEach(b => b.classList.toggle('on', b.dataset.lg === st.lg.key));
  }
  function center() {                              // keep the chosen day/week in the middle of its strip
    const strip = $('.dates', el), on = $('.on', strip);
    if (on && strip.clientWidth) strip.scrollLeft = on.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + on.clientWidth / 2;
  }
  s.onShow = center;
  function drawDates() {
    const strip = $('.dates', el);
    if (st.lg.mode === 'day') {
      const today = new Date(); let html = '';
      for (let i = -14; i <= 21; i++) {
        const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
        html += `<button class="day${sameDay(d, st.date) ? ' on' : ''}${i === 0 ? ' today' : ''}" data-day="${ymd(d)}">${i === 0 ? 'TODAY' : DOW[d.getDay()].toUpperCase()}<b>${d.toLocaleDateString([], { month: 'short' }).toUpperCase()} ${d.getDate()}</b></button>`;
      }
      strip.innerHTML = html;
    } else if (st.lg.mode === 'week') {
      const cal = st.cal[st.lg.key] || [];
      const cur = st.week[st.lg.key] || {};
      strip.innerHTML = cal.flatMap(type => type.entries.map(w =>
        `<button class="week${String(type.value) === String(cur.type) && String(w.value) === String(cur.week) ? ' on' : ''}" data-type="${type.value}" data-week="${w.value}">${esc(w.label)}<small>${esc(w.detail || '')}</small></button>`)).join('');
    } else strip.innerHTML = '';
    strip.style.display = strip.innerHTML ? '' : 'none';
    center();
    $('.filters', el).innerHTML = st.lg.college
      ? `<label class="pill drop on">${esc(groupName(st.group[st.lg.key]))} <i>▾</i><select class="grp">
          <option value="top25">Top 25</option><option value="all">All Games</option>
          <optgroup label="Conferences">${CONFS[st.lg.key].map(([id, n]) => `<option value="${id}">${esc(n)}</option>`).join('')}</optgroup>
        </select></label>` : '';
    const sel = $('.grp', el); if (sel) sel.value = st.group[st.lg.key];
    markDates();
  }

  // Dim the days (or weeks) with no games for the chosen league + group.
  function markDates() {
    const lg = st.lg, g = lg.college ? st.group[lg.key] : 'all';
    $('.dates', el).querySelectorAll('button').forEach(b => {
      const key = b.dataset.day || `${b.dataset.type}-${b.dataset.week}`;
      b.classList.toggle('off', dayHasGames(lg, key, g) === false);
    });
  }
  // Load the strip's days in the background (3 at a time): from the chosen day forward, then back.
  let sumRun = 0, sumAt = 0;
  async function loadSums() {
    const lg = st.lg, my = ++sumRun; sumAt = Date.now();
    const btns = [...$('.dates', el).querySelectorAll('button')];
    const at = Math.max(0, btns.findIndex(b => b.classList.contains('on')));
    const order = btns.slice(at).concat(btns.slice(0, at).reverse());
    const today = ymd(new Date());
    const todo = order.map(b => b.dataset.day
      ? { key: b.dataset.day, q: `dates=${b.dataset.day}`, past: b.dataset.day < today }
      : { key: `${b.dataset.type}-${b.dataset.week}`, q: `seasontype=${b.dataset.type}&week=${b.dataset.week}` })
      .filter(t => daySumStale(lg, t.key));
    let i = 0, n = 0;
    const worker = async () => {
      while (i < todo.length && my === sumRun) {
        const t = todo[i++];
        try {
          const d = await api(scoreboardURL(lg, t.q));
          putDaySum(lg, t.key, d.events, t.past);
          if (lg === st.lg) markDates();
          if (++n % 6 === 0) saveDaySum();
        } catch (e) {}
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    saveDaySum();
  }
  let sumFor = null;

  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.lg) { st.lg = LG[b.dataset.lg]; try { localStorage.setItem('scoresLg', st.lg.key); } catch (e) {} st.date = new Date(); drawLeagues(); $('.sclist', el).innerHTML = '<div class="spin">LOADING</div>'; s.refresh(); }
    else if (b.dataset.day) { const v = b.dataset.day; st.date = new Date(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6)); drawDates(); s.refresh(); }
    else if (b.dataset.week) { st.week[st.lg.key] = { type: b.dataset.type, week: b.dataset.week }; drawDates(); s.refresh(); }

  });

  el.addEventListener('change', e => {
    if (!e.target.classList.contains('grp')) return;
    st.group[st.lg.key] = e.target.value; drawDates(); s.render();
  });

  let lastData = null;
  s.refresh = async () => {
    s.loading = true;
    const lg = st.lg;
    try {
      let q = '';
      if (lg.mode === 'day') q = `dates=${ymd(st.date)}`;
      if (lg.mode === 'week') {
        if (!st.cal[lg.key]) {                     // first visit: learn the season's weeks and the current one
          const d0 = await api(scoreboardURL(lg));
          st.cal[lg.key] = (d0.leagues[0].calendar || []).filter(t => t.entries);
          st.week[lg.key] = { type: String(d0.season.type), week: String(d0.week ? d0.week.number : 1) };
        }
        const w = st.week[lg.key];
        q = `seasontype=${w.type}&week=${w.week}`;
      }
      const d = await api(scoreboardURL(lg, q));
      if (lg !== st.lg) return;                    // league changed while loading
      lastData = d;
      if (lg.mode === 'day') putDaySum(lg, ymd(st.date), d.events, ymd(st.date) < ymd(new Date()));
      if (lg.mode === 'week') putDaySum(lg, `${st.week[lg.key].type}-${st.week[lg.key].week}`, d.events);
      drawDates();
      s.render();
      if (lg.mode !== 'event' && (sumFor !== lg.key || Date.now() - sumAt > 3600000)) { sumFor = lg.key; loadSums(); }
    } catch (e) {
      $('.sclist', el).innerHTML = `<div class="empty">Offline. Check your connection.</div>`;
    } finally { s.last = Date.now(); s.loading = false; }
  };

  s.render = () => {
    const lg = st.lg; const evs = (lastData && lastData.events) || [];
    s.live = evs.some(isLive);
    let html = '';
    if (lg.mode === 'event') {
      html = evs.length ? evs.map(fightCard).join('') : `<div class="empty">No fights scheduled.</div>`;
    } else {
      const mine = evs.filter(ev => hasFav(ev, lg));
      let rest = evs.filter(ev => !hasFav(ev, lg));
      const g = lg.college ? st.group[lg.key] : 'all';
      if (g === 'top25') rest = rest.filter(ev => ev.competitions[0].competitors.some(c => c.curatedRank && c.curatedRank.current <= 25));
      else if (g !== 'all') rest = rest.filter(ev => ev.competitions[0].competitors.some(c => c.team && String(c.team.conferenceId) === g));
      if (mine.length) html += `<div class="section">My Teams</div><div class="list">` + mine.map(ev => gameCell(ev, lg)).join('') + `</div>`;
      if (rest.length) html += `<div class="section">${esc(groupName(g))}</div><div class="list">` + rest.map(ev => gameCell(ev, lg)).join('') + `</div>`;
      if (!rest.length) html += `<div class="empty">No ${g === 'top25' ? 'Top 25 ' : g !== 'all' ? esc(groupName(g)) + ' ' : ''}games${g === 'top25' || g === 'all' ? '' : ' on this ' + (lg.mode === 'week' ? 'week' : 'day')}.</div>`;
    }
    html += `<div class="updated">Updated ${time(new Date())}</div>`;
    $('.sclist', el).innerHTML = html;
  };

  drawLeagues(); drawDates();
  return s;
}


/* ---------------- shared bits for the other screens ---------------- */
const headshot = (lg, id) => `https://a.espncdn.com/i/headshots/${lg.key === 'cbb' ? 'mens-college-basketball' : lg.key === 'cfb' ? 'college-football' : lg.key}/players/full/${id}.png`;
const imgTag = (src, cls = 'hs') => `<img class="${cls}" src="${esc(src || '')}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`;
const logoOf = t => (t && (t.logo || (t.logos && t.logos[0] && t.logos[0].href))) || '';
const backBtn = `<button class="back">‹ Back</button>`;
// ESPN-style underlined tab row: [['key','Label'], ...]
const tabsBar = (items, on, attr) => `<div class="utabs">${items.map(([k, l]) => `<button class="ut${String(k) === String(on) ? ' on' : ''}" ${attr}="${esc(k)}">${l}</button>`).join('')}</div>`;
// ESPN-style two-way pill toggle
const seg2 = (items, on, attr) => `<div class="seg2">${items.map(([k, l]) => `<button class="${String(k) === String(on) ? 'on' : ''}" ${attr}="${esc(k)}">${l}</button>`).join('')}</div>`;
// small filter pills: [['key','Label'], ...]
const chips = (items, on, attr) => `<div class="strip seg">${items.map(([k, l]) => `<button class="chip${String(k) === String(on) ? ' on' : ''}" ${attr}="${esc(k)}">${l}</button>`).join('')}</div>`;
function stdScreen(cls) {
  const el = document.createElement('div');
  if (cls) el.classList.add(cls);
  el.addEventListener('click', e => { if (e.target.closest('.back')) pop(); });
  return { el, live: false, last: 0, loading: false };
}
