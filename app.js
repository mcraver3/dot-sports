/* dot sports — web app, v0.1 (bones)
   Home (your teams) · Scores (six leagues) · Game page.
   All data comes straight from ESPN's public API. */
'use strict';

const API = 'https://site.api.espn.com/apis/site/v2/sports';

const LEAGUES = [
  { key: 'nfl', name: 'NFL', path: 'football/nfl', mode: 'week' },
  { key: 'cfb', name: 'CFB', path: 'football/college-football', mode: 'week', groups: 80, college: true },
  { key: 'nba', name: 'NBA', path: 'basketball/nba', mode: 'day' },
  { key: 'cbb', name: 'CBB', path: 'basketball/mens-college-basketball', mode: 'day', groups: 50, college: true },
  { key: 'mlb', name: 'MLB', path: 'baseball/mlb', mode: 'day' },
  { key: 'ufc', name: 'UFC', path: 'mma/ufc', mode: 'event' },
];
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

/* ---------------- navigation: one stack per tab ---------------- */
const stacks = { home: [], scores: [] };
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
  if (prev.dirty) prev.refresh();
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
  if (s && Date.now() - (s.last || 0) > 15000) s.refresh();
}
document.getElementById('tabbar').addEventListener('click', e => {
  const b = e.target.closest('button'); if (b) switchTab(b.dataset.tab);
});

// Swipe from the left edge to go back (our own gesture, so it never leaves the app).
(function edgeSwipe() {
  let sx = 0, sy = 0, dx = 0, on = false, decided = false, top, under;
  document.addEventListener('touchstart', e => {
    const t = e.touches[0];
    if (stacks[activeTab].length < 2 || t.clientX > 28) return;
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

/* ---------------- game cells ---------------- */
function teamRow(c, lg, state, sit) {
  const t = c.team || {};
  const rank = c.curatedRank && c.curatedRank.current <= 25 ? c.curatedRank.current : '';
  const rec = (c.records && c.records[0] && c.records[0].summary) || '';
  const lose = state === 'post' && c.winner === false;
  const poss = sit && sit.possession && sit.possession === t.id;
  const right = state === 'pre' ? `<span class="rec">${esc(rec)}</span>` : `<span class="sc">${esc(c.score ?? '')}</span>`;
  return `<div class="trow${lose ? ' lose' : ''}${isFav(lg.key, t.id) ? ' fav' : ''}">
    <img src="${esc(t.logo || '')}" alt="" loading="lazy">
    <span class="rk">${rank}</span>
    <span class="nm">${esc(lg.college ? (t.location || t.shortDisplayName) : t.shortDisplayName)}${poss ? ' <span class="pos">●</span>' : ''}</span>
    ${right}</div>`;
}

function statusHTML(comp, ev) {
  const st = comp.status.type;
  const d = new Date(ev.date);
  if (st.state === 'pre') {
    const tv = comp.broadcasts && comp.broadcasts[0] && comp.broadcasts[0].names ? comp.broadcasts[0].names[0] : '';
    const day = sameDay(d, new Date()) ? '' : `${DOW[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}<br>`;
    if (st.name === 'STATUS_POSTPONED' || st.name === 'STATUS_CANCELED') return `<div class="status">${esc(st.shortDetail)}</div>`;
    return `<div class="status">${day}${ev.timeValid === false ? 'TBD' : time(d)}${tv ? '<br>' + esc(tv) : ''}</div>`;
  }
  if (st.state === 'in') return `<div class="status live">${esc(st.shortDetail)}</div>`;
  return `<div class="status">${esc(st.shortDetail)}</div>`;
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

function gameCell(ev, lg) {
  const comp = ev.competitions[0];
  const st = comp.status.type.state;
  const cs = comp.competitors.slice().sort((a, b) => (a.homeAway === 'away' ? -1 : 1));
  const note = comp.notes && comp.notes[0] && comp.notes[0].headline;
  const o = comp.odds && comp.odds[0];
  const odds = st === 'pre' && o && o.details ? `<div class="odds">${esc(o.details)}${o.overUnder ? ' · O/U ' + esc(o.overUnder) : ''}</div>` : '';
  return `<button class="cell" data-game="${esc(ev.id)}" data-league="${lg.key}">
    ${note ? `<div class="note">${esc(note)}</div>` : ''}
    <div class="body"><div class="teams">${cs.map(c => teamRow(c, lg, st, comp.situation)).join('')}</div>${statusHTML(comp, ev)}</div>
    ${situationHTML(comp, lg)}${odds}</button>`;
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

// Tap any game cell (anywhere) → game page
document.addEventListener('click', e => {
  const cell = e.target.closest('[data-game]'); if (!cell) return;
  push(activeTab, GameScreen(cell.dataset.game, LG[cell.dataset.league]));
});

/* ---------------- HOME ---------------- */
function HomeScreen() {
  const el = document.createElement('div');
  const s = { el, live: false, last: 0, loading: false, teams: null, teamsAt: 0 };
  el.innerHTML = `<div class="title">dot sports<span class="dot">.</span></div><div class="hbody"><div class="spin">LOADING</div></div>`;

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

      let html = '';
      html += `<div class="section">Your games</div>`;
      html += games.length ? games.map(g => gameCell(g.ev, g.lg)).join('') : `<div class="empty">No games today.</div>`;
      html += `<div class="section">My teams</div>`;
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
        return `<div class="team"><img src="${esc(t.logo || '')}" alt=""><div><div class="tn">${esc(t.displayName)}</div><div class="ts">${esc(lg.name)} · ${esc(t.recordSummary || '')}${t.standingSummary ? ' · ' + esc(t.standingSummary) : ''}</div></div>${next}</div>`;
      }).join('');
      html += `<div class="updated">Updated ${time(new Date())}</div>`;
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
  const st = { lg: LG.cbb, date: new Date(), week: {}, cal: {}, top25: true };

  el.innerHTML = `<div class="title">Scores</div>
    <div class="strip lgs">${LEAGUES.map(l => `<button class="chip" data-lg="${l.key}">${l.name}</button>`).join('')}</div>
    <div class="strip dates" style="margin-top:12px"></div>
    <div class="strip filters"></div>
    <div class="list"><div class="spin">LOADING</div></div>`;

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
        html += `<button class="day${sameDay(d, st.date) ? ' on' : ''}${i === 0 ? ' today' : ''}" data-day="${ymd(d)}">${i === 0 ? 'Today' : DOW[d.getDay()]}<b>${d.getDate()}</b></button>`;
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
      ? `<button class="chip${st.top25 ? ' on' : ''}" data-top="1">Top 25</button><button class="chip${st.top25 ? '' : ' on'}" data-top="0">All</button>` : '';
  }

  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.lg) { st.lg = LG[b.dataset.lg]; st.date = new Date(); drawLeagues(); $('.list', el).innerHTML = '<div class="spin">LOADING</div>'; s.refresh(); }
    else if (b.dataset.day) { const v = b.dataset.day; st.date = new Date(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6)); drawDates(); s.refresh(); }
    else if (b.dataset.week) { st.week[st.lg.key] = { type: b.dataset.type, week: b.dataset.week }; drawDates(); s.refresh(); }
    else if (b.dataset.top) { st.top25 = b.dataset.top === '1'; drawDates(); s.render(); }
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
      drawDates();
      s.render();
    } catch (e) {
      $('.list', el).innerHTML = `<div class="empty">Offline. Check your connection.</div>`;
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
      if (lg.college && st.top25) rest = rest.filter(ev => ev.competitions[0].competitors.some(c => c.curatedRank && c.curatedRank.current <= 25));
      if (mine.length) html += `<div class="section">My teams</div>` + mine.map(ev => gameCell(ev, lg)).join('');
      if (rest.length) html += `<div class="section">${lg.college && st.top25 ? 'Top 25' : 'All games'}</div>` + rest.map(ev => gameCell(ev, lg)).join('');
      if (!html) html = `<div class="empty">No games.</div>`;
    }
    html += `<div class="updated">Updated ${time(new Date())}</div>`;
    $('.list', el).innerHTML = html;
  };

  drawLeagues(); drawDates();
  return s;
}

/* ---------------- GAME PAGE ---------------- */
function GameScreen(id, lg) {
  const el = document.createElement('div');
  const s = { el, live: false, last: 0, loading: false };
  el.classList.add('game');
  el.innerHTML = `<div class="spin" style="margin-top:120px">LOADING</div>`;

  s.refresh = async () => {
    s.loading = true;
    try {
      const d = await api(`${API}/${lg.path}/summary?event=${id}`);
      render(d);
    } catch (e) {
      if (!s.last) el.innerHTML = `<button class="back">‹ Back</button><div class="empty">Couldn't load this game.</div>`;
    }
    s.last = Date.now(); s.loading = false;
  };
  el.addEventListener('click', e => { if (e.target.closest('.back')) pop(); });

  function render(d) {
    const comp = d.header.competitions[0];
    const st = comp.status.type;
    s.live = st.state === 'in';
    const away = comp.competitors.find(c => c.homeAway === 'away');
    const home = comp.competitors.find(c => c.homeAway === 'home');
    const side = c => {
      const t = c.team; const rank = c.rank && c.rank <= 25 ? `<small>${c.rank}</small>` : '';
      const rec = c.record && c.record[0] ? c.record[0].summary || c.record[0].displayValue : '';
      const logo = t.logos && t.logos[0] ? t.logos[0].href : t.logo;
      return `<div class="side"><img src="${esc(logo)}" alt=""><div class="ab">${rank}${esc(t.abbreviation)}</div><div class="rec">${esc(rec)}</div></div>`;
    };
    const score = (c, o) => st.state === 'pre' ? '' : `<div class="score${st.state === 'post' && Number(c.score) < Number(o.score) ? ' lose' : ''}">${esc(c.score)}</div>`;
    let mid;
    if (st.state === 'pre') {
      const dt = new Date(comp.date);
      const line = d.pickcenter && d.pickcenter[0] && d.pickcenter[0].details;
      const tv = comp.broadcasts && comp.broadcasts[0] ? (comp.broadcasts[0].media && comp.broadcasts[0].media.shortName) : '';
      mid = `<div class="mid">${DOW[dt.getDay()]} ${dt.getMonth() + 1}/${dt.getDate()}<br><b style="color:var(--text)">${time(dt)}</b>${line ? '<br>' + esc(line) : ''}${tv ? '<br>' + esc(tv) : ''}</div>`;
    } else mid = `<div class="mid${s.live ? ' live' : ''}">${esc(st.shortDetail)}</div>`;

    let h = `<div class="ghead"><button class="back">‹ Back</button>
      ${d.header.gameNote ? `<div class="gh-note">${esc(d.header.gameNote)}</div>` : ''}
      <div class="gh">${side(away)}${score(away, home)}${mid}${score(home, away)}${side(home)}</div></div>`;

    // Line score
    const n = Math.max((away.linescores || []).length, (home.linescores || []).length);
    if (n) {
      const label = i => lg.key === 'mlb' ? i + 1 : (i < (lg.path.includes('college-basketball') ? 2 : 4) ? i + 1 : (i === (lg.path.includes('college-basketball') ? 2 : 4) ? 'OT' : `${i - (lg.path.includes('college-basketball') ? 1 : 3)}OT`));
      const row = c => `<tr><td>${esc(c.team.abbreviation)}</td>${Array.from({ length: n }, (_, i) => `<td>${esc(c.linescores && c.linescores[i] ? c.linescores[i].displayValue : '')}</td>`).join('')}<td class="t">${esc(c.score)}</td></tr>`;
      h += `<div class="card"><table class="ls"><tr><th></th>${Array.from({ length: n }, (_, i) => `<th>${label(i)}</th>`).join('')}<th>T</th></tr>${row(away)}${row(home)}</table></div>`;
    }

    // Matchup predictor (before the game)
    if (st.state === 'pre' && d.predictor) {
      const a = parseFloat(d.predictor.awayTeam && d.predictor.awayTeam.gameProjection) || 0;
      const hh = parseFloat(d.predictor.homeTeam && d.predictor.homeTeam.gameProjection) || 0;
      if (a + hh > 0) h += `<div class="card"><h3>Matchup predictor</h3>
        <div class="srow"><span>${a.toFixed(1)}%</span><em>${esc(away.team.abbreviation)} · ${esc(home.team.abbreviation)}</em><span>${hh.toFixed(1)}%</span></div>
        <div class="bar"><i style="width:${a}%;background:#777"></i><i style="width:${hh}%;background:var(--text)"></i></div></div>`;
    }

    // Leaders (game leaders, or season leaders before the game)
    if (d.leaders && d.leaders.length === 2) {
      const L = id => (d.leaders.find(x => x.team && x.team.id === id) || {}).leaders || [];
      const la = L(away.team.id), lh = L(home.team.id);
      const rows = la.map((cat, i) => {
        const pa = cat.leaders && cat.leaders[0]; const ch = lh.find(x => x.name === cat.name) || lh[i];
        const ph = ch && ch.leaders && ch.leaders[0];
        if (!pa && !ph) return '';
        const p = (x, r) => x ? `<div class="p${r ? ' r' : ''}"><div class="v">${esc(x.mainStat ? x.mainStat.value : x.displayValue)}</div><div class="n">${esc(x.athlete.shortName)}${x.athlete.jersey ? ' #' + esc(x.athlete.jersey) : ''}</div><div class="d">${esc(x.summary || '')}</div></div>` : `<div class="p${r ? ' r' : ''}"></div>`;
        return `<div class="leader">${p(pa)}<div class="c">${esc(cat.displayName)}</div>${p(ph, true)}</div>`;
      }).join('');
      if (rows) h += `<div class="card"><h3>${st.state === 'pre' ? 'Season leaders' : 'Game leaders'}</h3>${rows}</div>`;
    }

    // Team stats (game stats, or season averages before the game)
    const bt = d.boxscore && d.boxscore.teams;
    if (bt && bt.length === 2) {
      const ta = bt.find(t => t.team.id === away.team.id) || bt[0];
      const th = bt.find(t => t.team.id === home.team.id) || bt[1];
      const rows = (ta.statistics || []).map(sa => {
        const sh = (th.statistics || []).find(x => x.name === sa.name && x.label === sa.label);
        if (!sh || sa.displayValue == null) return '';
        const va = parseFloat(sa.displayValue), vh = parseFloat(sh.displayValue);
        const bar = isFinite(va) && isFinite(vh) && va + vh > 0 && !/-/.test(sa.displayValue)
          ? `<div class="bar"><i style="width:${100 * va / (va + vh)}%;background:#777"></i><i style="width:${100 * vh / (va + vh)}%;background:var(--text)"></i></div>` : '';
        return `<div class="srow"><span>${esc(sa.displayValue)}</span><em>${esc(sa.label)}</em><span>${esc(sh.displayValue)}</span></div>${bar}`;
      }).join('');
      if (rows) h += `<div class="card"><h3>Team stats</h3><div class="srow" style="border:0"><span>${esc(away.team.abbreviation)}</span><em></em><span>${esc(home.team.abbreviation)}</span></div>${rows}</div>`;
    }

    // Game information
    const gi = d.gameInfo || {};
    const v = gi.venue;
    const tv = (d.broadcasts || []).map(b => b.media && b.media.shortName).filter(Boolean);
    const refs = (gi.officials || []).map(o => o.displayName);
    h += `<div class="card info"><h3>Game information</h3>
      <div>${esc(new Date(comp.date).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }))}</div>
      ${v ? `<div>${esc(v.fullName)}<br><small>${esc([v.address && v.address.city, v.address && v.address.state].filter(Boolean).join(', '))}</small></div>` : ''}
      ${gi.attendance ? `<div><small>Attendance</small> ${Number(gi.attendance).toLocaleString()}</div>` : ''}
      ${tv.length ? `<div><small>TV</small> ${esc([...new Set(tv)].join(', '))}</div>` : ''}
      ${refs.length ? `<div><small>Officials</small> ${esc(refs.join(', '))}</div>` : ''}</div>`;
    h += `<div class="updated">Updated ${time(new Date())}</div>`;

    const y = el.scrollTop;
    el.innerHTML = h;
    el.scrollTop = y;
  }
  return s;
}

/* ---------------- start ---------------- */
push('home', HomeScreen(), false);
push('scores', ScoresScreen(), false);
