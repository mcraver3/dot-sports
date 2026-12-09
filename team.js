/* dot sports — team page and player page */
'use strict';

// Which season stats to show in team tables, per stat group. [statName, column label]
const STATCOLS = {
  game: [['gamesPlayed', 'GP'], ['avgMinutes', 'MIN'], ['avgPoints', 'PTS'], ['avgRebounds', 'REB'], ['avgAssists', 'AST'], ['avgSteals', 'STL'], ['avgBlocks', 'BLK'], ['fieldGoalPct', 'FG%'], ['threePointFieldGoalPct', '3P%'], ['freeThrowPct', 'FT%']],
  passing: [['completions', 'CMP'], ['passingAttempts', 'ATT'], ['passingYards', 'YDS'], ['completionPct', 'CMP%'], ['passingTouchdowns', 'TD'], ['interceptions', 'INT'], ['QBRating', 'RTG']],
  rushing: [['rushingAttempts', 'CAR'], ['rushingYards', 'YDS'], ['yardsPerRushAttempt', 'AVG'], ['rushingTouchdowns', 'TD'], ['longRushing', 'LNG']],
  receiving: [['receptions', 'REC'], ['receivingTargets', 'TGT'], ['receivingYards', 'YDS'], ['yardsPerReception', 'AVG'], ['receivingTouchdowns', 'TD'], ['longReception', 'LNG']],
  defensive: [['totalTackles', 'TOT'], ['soloTackles', 'SOLO'], ['tacklesForLoss', 'TFL'], ['sacks', 'SACK'], ['passesDefended', 'PD'], ['interceptions', 'INT']],
  kicking: [['fieldGoalsMade', 'FGM'], ['fieldGoalAttempts', 'FGA'], ['fieldGoalPct', 'FG%'], ['longFieldGoalMade', 'LNG'], ['extraPointsMade', 'XPM'], ['totalKickingPoints', 'PTS']],
  punting: [['punts', 'P'], ['puntYards', 'YDS'], ['grossAvgPuntYards', 'AVG'], ['netAvgPuntYards', 'NET'], ['puntsInside20', 'IN20']],
  returning: [['kickReturns', 'KR'], ['kickReturnYards', 'KR YDS'], ['puntReturns', 'PR'], ['puntReturnYards', 'PR YDS']],
  scoring: [['totalTouchdowns', 'TD'], ['rushingTouchdowns', 'RUSH'], ['receivingTouchdowns', 'REC'], ['fieldGoals', 'FG'], ['kickExtraPoints', 'PAT'], ['totalPoints', 'PTS']],
  batting: [['gamesPlayed', 'GP'], ['atBats', 'AB'], ['runs', 'R'], ['hits', 'H'], ['homeRuns', 'HR'], ['RBIs', 'RBI'], ['stolenBases', 'SB'], ['avg', 'AVG'], ['onBasePct', 'OBP'], ['OPS', 'OPS']],
  pitching: [['gamesPlayed', 'GP'], ['gamesStarted', 'GS'], ['wins', 'W'], ['losses', 'L'], ['saves', 'SV'], ['innings', 'IP'], ['strikeouts', 'K'], ['ERA', 'ERA'], ['WHIP', 'WHIP']],
};
// Team leader cards: [group, stat, label, lowerIsBetter]
const LEADERCARDS = {
  basketball: [['game', 'avgPoints', 'Points'], ['game', 'avgRebounds', 'Rebounds'], ['game', 'avgAssists', 'Assists']],
  football: [['passing', 'passingYards', 'Passing yards'], ['rushing', 'rushingYards', 'Rushing yards'], ['receiving', 'receivingYards', 'Receiving yards'], ['defensive', 'totalTackles', 'Tackles'], ['defensive', 'sacks', 'Sacks']],
  baseball: [['batting', 'avg', 'Batting avg'], ['batting', 'homeRuns', 'Home runs'], ['batting', 'RBIs', 'RBIs'], ['pitching', 'ERA', 'ERA', true], ['pitching', 'strikeouts', 'Strikeouts']],
};
const GROUPNAME = { game: 'Per game stats', passing: 'Passing', rushing: 'Rushing', receiving: 'Receiving', defensive: 'Defense', kicking: 'Kicking', punting: 'Punting', returning: 'Returns', scoring: 'Scoring', batting: 'Batting', pitching: 'Pitching', fielding: 'Fielding' };

function flatStats(leader) {           // one player's stats → { statName: {v, d} }
  const m = {};
  for (const g of leader.statistics || []) for (const s of g.stats || []) if (!(s.name in m)) m[s.name] = { v: s.value, d: s.displayValue };
  return m;
}

/* ---------------- TEAM PAGE ---------------- */
function TeamScreen(id, lg0) {
  const s = stdScreen();
  const el = s.el;
  let lg = lg0, view = 'schedule', team = null, sched = null, roster = null, stats = null, stand = null;
  const sortBy = {};
  el.innerHTML = `${backBtn}<div class="tbody"><div class="spin">LOADING</div></div>`;

  el.addEventListener('click', e => {
    const b = e.target.closest('[data-view],[data-fav],[data-sport],[data-sort]'); if (!b) return;
    if (b.dataset.view) { view = b.dataset.view; load(); }
    if (b.dataset.sport) { lg = LG[b.dataset.sport]; team = sched = roster = stats = stand = null; s.scrolled = false; s.refresh(); }
    if (b.dataset.sort) { const [g, k] = b.dataset.sort.split('|'); sortBy[g] = k; draw(); }
    if (b.dataset.fav) {
      const k = `${lg.key}:${id}`;
      FAVS = isFav(lg.key, id) ? FAVS.filter(x => x !== k) : FAVS.concat(k);
      localStorage.setItem('favs', JSON.stringify(FAVS));
      stacks.home[0].teams = null; stacks.home[0].dirty = true;
      draw();
    }
  });

  s.refresh = async () => {
    s.loading = true;
    try {
      const get = t => api(`${API}/${lg.path}/teams/${id}/schedule?seasontype=${t}`).catch(() => null);
      const [reg, post] = await Promise.all([get(2), get(3)]);
      const base = reg || post;
      if (!base) throw new Error('no team');
      team = base.team;
      const seen = new Set();
      sched = [...((reg && reg.events) || []), ...((post && post.events) || [])].filter(ev => !seen.has(ev.id) && seen.add(ev.id));
      s.live = sched.some(ev => ev.competitions[0].status.type.state === 'in');
      draw();
      load();
    } catch (e) { $('.tbody', el).innerHTML = `<div class="empty">Couldn't load this team.</div>`; }
    s.last = Date.now(); s.loading = false;
  };

  async function load() {
    draw();
    try {
      if (view === 'roster' && !roster) { roster = await api(`${API}/${lg.path}/teams/${id}/roster`); draw(); }
      if (view === 'stats' && !stats) {
        const u = `https://site.web.api.espn.com/apis/site/v2/sports/${lg.path}/teams/${id}/athletes/statistics`;
        stats = await api(u);
        if (!(stats.results || []).some(r => r.leaders && r.leaders.length)) stats = await api(u + '?seasontype=2');
        draw();
      }
      if (view === 'standings' && !stand) {
        stand = await api(`https://site.api.espn.com/apis/v2/sports/${lg.path}/standings${lg.key === 'nfl' || lg.key === 'mlb' ? '?level=3' : ''}`);
        draw();
      }
    } catch (e) { if (view !== 'schedule') $('.tview', el).innerHTML = `<div class="empty">Couldn't load this.</div>`; }
  }

  const sc = x => x == null ? '' : (typeof x === 'object' ? x.displayValue : x);
  function scheduleHTML() {
    if (!sched.length) return `<div class="empty">No games.</div>`;
    let html = '', month = '';
    for (const ev of sched) {
      const c = ev.competitions[0], st = c.status.type, d = new Date(ev.date);
      const me = c.competitors.find(x => x.team.id === String(id)), opp = c.competitors.find(x => x.team.id !== String(id));
      if (!me || !opp) continue;
      const m = d.toLocaleDateString([], { month: 'long', year: 'numeric' });
      if (m !== month) { html += `<div class="section">${m}</div>`; month = m; }
      const rk = opp.curatedRank && opp.curatedRank.current <= 25 ? `<small>${opp.curatedRank.current}</small> ` : '';
      let res;
      if (st.state === 'post') {
        res = `<b class="${me.winner ? 'w' : 'l'}">${me.winner ? 'W' : 'L'}</b> ${esc(sc(me.score))}-${esc(sc(opp.score))}${st.shortDetail !== 'Final' ? ' ' + esc(st.shortDetail.replace('Final/', '')) : ''}`;
      } else if (st.state === 'in') res = `<span class="liveTxt">${esc(sc(me.score))}-${esc(sc(opp.score))} · ${esc(st.shortDetail)}</span>`;
      else {
        const tv = c.broadcasts && c.broadcasts[0] && c.broadcasts[0].media ? c.broadcasts[0].media.shortName : '';
        res = `${ev.timeValid === false ? 'TBD' : time(d)}${tv ? ' · ' + esc(tv) : ''}`;
      }
      html += `<div class="srow2${st.state !== 'post' ? ' up' : ''}" data-game="${esc(ev.id)}" data-league="${lg.key}">
        <span class="dt">${DOW[d.getDay()]} ${d.getMonth() + 1}/${d.getDate()}</span>
        <span class="op" data-team="${esc(opp.team.id)}" data-league="${lg.key}">${me.homeAway === 'home' ? 'vs' : '@'} ${imgTag(logoOf(opp.team), 'xs')} ${rk}${esc(opp.team.shortDisplayName || opp.team.abbreviation)}</span>
        <span class="rs">${res}</span></div>`;
    }
    return html;
  }

  function rosterHTML() {
    if (!roster) return `<div class="spin">LOADING</div>`;
    const a = roster.athletes || [];
    const groups = a.length && a[0].items ? a.map(g => ({ name: g.position, items: g.items })) : [{ name: '', items: a }];
    const label = { offense: 'Offense', defense: 'Defense', specialTeam: 'Special teams', injuredReserveOrOut: 'Injured reserve / out', suspended: 'Suspended', practiceSquad: 'Practice squad' };
    return groups.map(g => (g.name ? `<div class="section">${esc(label[g.name] || g.name)}</div>` : '') + g.items.map(p => `
      <div class="prow" data-player="${esc(p.id)}" data-league="${lg.key}">
        <span class="jn">${esc(p.jersey || '')}</span>${imgTag(p.headshot ? p.headshot.href : headshot(lg, p.id))}
        <span class="pn">${esc(p.displayName)}<small>${esc([p.position && p.position.abbreviation, p.displayHeight, p.displayWeight, p.age ? 'Age ' + p.age : '', p.experience && (p.experience.abbreviation || (p.experience.years != null ? p.experience.years + ' yr' : '')), p.college && p.college.shortName].filter(Boolean).join(' · '))}</small></span>
      </div>`).join('')).join('') || `<div class="empty">No roster.</div>`;
  }

  function statsHTML() {
    if (!stats) return `<div class="spin">LOADING</div>`;
    const res = (stats.results || []).filter(r => r.leaders && r.leaders.length);
    if (!res.length) return `<div class="empty">No stats yet this season.</div>`;
    const sport = lg.path.split('/')[0];
    const byGroup = Object.fromEntries(res.map(r => [r.name, r.leaders.map(l => ({ a: l.athlete, m: flatStats(l) }))]));
    // leader cards
    const cards = (LEADERCARDS[sport] || []).map(([g, k, label, low]) => {
      const list = (byGroup[g] || []).filter(p => p.m[k] && p.m[k].v != null && (!low || (p.m.innings && p.m.innings.v >= 10)));
      if (!list.length) return '';
      const best = list.reduce((b, p) => (low ? p.m[k].v < b.m[k].v : p.m[k].v > b.m[k].v) ? p : b);
      return `<div class="lcard" data-player="${esc(best.a.id)}" data-league="${lg.key}"><small>${label}</small>${imgTag(best.a.headshot && best.a.headshot.href, 'hs')}<b>${esc(best.m[k].d)}</b><span>${esc(best.a.shortName)}</span></div>`;
    }).join('');
    let h = `<div class="section">${esc(stats.season ? stats.season.displayName : '')} · team leaders</div><div class="strip lcards">${cards}</div>`;
    for (const r of res) {
      const cols = STATCOLS[r.name];
      if (!cols) continue;
      const have = cols.filter(([k]) => byGroup[r.name].some(p => p.m[k]));
      const key = sortBy[r.name] || (have[2] || have[0])[0];
      const rows = byGroup[r.name].slice().sort((a, b) => ((b.m[key] && b.m[key].v) || 0) - ((a.m[key] && a.m[key].v) || 0));
      h += `<div class="section">${esc(GROUPNAME[r.name] || r.displayName)}</div><div class="card"><div class="xscroll"><table class="box"><tr><th class="nm">Name</th>${have.map(([k, l]) => `<th data-sort="${r.name}|${k}" class="${k === key ? 'sorted' : ''}">${l}</th>`).join('')}</tr>` +
        rows.map(p => `<tr data-player="${esc(p.a.id)}" data-league="${lg.key}"><td class="nm">${esc(p.a.shortName)} <small>${esc(p.a.position ? p.a.position.abbreviation : '')}</small></td>${have.map(([k]) => `<td class="${k === key ? 'sorted' : ''}">${esc(p.m[k] ? p.m[k].d : '')}</td>`).join('')}</tr>`).join('') +
        `</table></div></div>`;
    }
    return h;
  }

  function standingsHTML() {
    if (!stand) return `<div class="spin">LOADING</div>`;
    const groups = standingsGroups(stand);
    const mine = groups.filter(g => g.entries.some(e => e.team.id === String(id)));
    return (mine.length ? mine : groups.slice(0, 1)).map(g => standingsTable(g, lg, id)).join('');
  }

  function draw() {
    if (!team) return;
    const fav = isFav(lg.key, id);
    const sportSwitch = lg.college ? chips([['cbb', 'Basketball'], ['cfb', 'Football']], lg.key, 'data-sport') : '';
    const views = [['schedule', 'Schedule'], ['stats', 'Stats'], ['roster', 'Roster'], ['standings', 'Standings']];
    $('.tbody', el).innerHTML = `
      <div class="thead">${imgTag(team.logo, 'tl')}
        <div><div class="title" style="margin:0">${esc(team.location || team.displayName)}</div>
        <div class="ts">${esc(lg.name)} · ${esc(team.recordSummary || '')}${team.standingSummary ? ' · ' + esc(team.standingSummary) : ''}</div></div>
        <button class="chip${fav ? ' on' : ''}" data-fav="1">${fav ? 'Following' : 'Follow'}</button></div>
      ${sportSwitch}${chips(views, view, 'data-view')}
      <div class="tview">${view === 'schedule' ? scheduleHTML() : view === 'roster' ? rosterHTML() : view === 'stats' ? statsHTML() : standingsHTML()}</div>`;
    if (view === 'schedule' && !s.scrolled) {
      s.scrolled = true;
      const nx = $('.srow2.up', el);
      if (nx) el.scrollTop = nx.offsetTop - 260;
    }
  }
  return s;
}

/* ---------------- standings helpers (shared with the Standings tab) ---------------- */
function standingsGroups(d) {            // flatten conferences/divisions → [{name, entries}]
  const out = [];
  const walk = n => {
    if (n.standings && n.standings.entries) out.push({ name: n.name, short: n.abbreviation, entries: n.standings.entries });
    (n.children || []).forEach(walk);
  };
  walk(d);
  return out;
}
function statMap(e) { const m = {}; for (const s of e.stats || []) { const k = s.name || s.type; if (k && !(k in m)) m[k] = s.displayValue ?? s.summary; } return m; }
function standingsTable(g, lg, hiId) {
  const COLS = {
    nfl: [['wins', 'W'], ['losses', 'L'], ['ties', 'T'], ['winPercent', 'PCT'], ['divisionRecord', 'DIV'], ['pointsFor', 'PF'], ['pointsAgainst', 'PA'], ['streak', 'STRK']],
    nba: [['wins', 'W'], ['losses', 'L'], ['winPercent', 'PCT'], ['gamesBehind', 'GB'], ['streak', 'STRK']],
    mlb: [['wins', 'W'], ['losses', 'L'], ['winPercent', 'PCT'], ['gamesBehind', 'GB'], ['streak', 'STRK']],
    college: [['vsConf', 'CONF'], ['overall', 'OVR'], ['streak', 'STRK']],
  };
  const cols = COLS[lg.college ? 'college' : lg.key] || COLS.nba;
  const rows = g.entries.map(e => {
    const m = statMap(e);
    if (lg.college) {
      m.overall = m.overall || [m.wins, m.losses].join('-');
      m.vsConf = m['vs. Conf.'] || m.vsconf || (m.vsconf_wins != null ? `${m.vsconf_wins}-${m.vsconf_losses}` : (m.leagueWins != null ? `${m.leagueWins}-${m.leagueLosses}` : ''));
    }
    const logo = logoOf(e.team);
    return `<tr class="${e.team.id === String(hiId) || isFav(lg.key, e.team.id) ? 'me' : ''}" data-team="${esc(e.team.id)}" data-league="${lg.key}"><td class="nm">${imgTag(logo, 'xs')} ${esc(e.team.shortDisplayName || e.team.displayName)}</td>${cols.map(([k]) => `<td>${esc(m[k] ?? '')}</td>`).join('')}</tr>`;
  }).join('');
  return `<div class="section">${esc(g.name)}</div><div class="card"><div class="xscroll"><table class="box st"><tr><th class="nm"></th>${cols.map(c => `<th>${c[1]}</th>`).join('')}</tr>${rows}</table></div></div>`;
}

/* ---------------- PLAYER PAGE ---------------- */
function PlayerScreen(id, lg) {
  const s = stdScreen();
  const el = s.el;
  let view = 'overview', a = null, gl = null, career = null;
  el.innerHTML = `${backBtn}<div class="pbody"><div class="spin">LOADING</div></div>`;
  el.addEventListener('click', e => { const b = e.target.closest('[data-pview]'); if (b) { view = b.dataset.pview; draw(); if (view === 'career' && !career) loadCareer(); } });

  s.refresh = async () => {
    s.loading = true;
    try {
      const base = `https://site.web.api.espn.com/apis/common/v3/sports/${lg.path}/athletes/${id}`;
      const [d, g] = await Promise.all([api(base), api(base + '/gamelog').catch(() => null)]);
      a = d.athlete; gl = g;
      draw();
    } catch (e) { $('.pbody', el).innerHTML = `<div class="empty">Couldn't load this player.</div>`; }
    s.last = Date.now(); s.loading = false;
  };
  async function loadCareer() {
    try { career = await api(`https://site.web.api.espn.com/apis/common/v3/sports/${lg.path}/athletes/${id}/stats`); } catch (e) { career = { categories: [] }; }
    draw();
  }

  function draw() {
    if (!a) return;
    const t = a.team || {};
    const stats = (a.statsSummary && a.statsSummary.statistics) || [];
    let h = `<div class="phead">${imgTag(a.headshot ? a.headshot.href : headshot(lg, id), 'ph')}
      <div><div class="pname">${esc(a.displayName)}</div>
      <div class="ts">${a.jersey ? '#' + esc(a.jersey) + ' · ' : ''}${esc(a.position ? a.position.displayName : '')}</div>
      ${t.id ? `<div class="ts tlink" data-team="${esc(t.id)}" data-league="${lg.key}">${imgTag(logoOf(t), 'xs')} ${esc(t.displayName || '')} ›</div>` : ''}</div></div>`;
    if (stats.length) h += `<div class="card"><h3>${esc(a.statsSummary.displayName || 'Stats')}</h3><div class="stgrid">${stats.map(x =>
      `<div><b>${esc(x.displayValue)}</b><span>${esc(x.abbreviation || x.shortDisplayName)}</span>${x.rankDisplayValue ? `<small>${esc(x.rankDisplayValue)}</small>` : ''}</div>`).join('')}</div></div>`;
    h += chips([['overview', 'Overview'], ['games', 'Game log'], ['career', 'Career']], view, 'data-pview');
    if (view === 'overview') h += gameLog(5) + bio();
    if (view === 'games') h += gameLog(999);
    if (view === 'career') h += careerHTML();
    $('.pbody', el).innerHTML = h;
  }

  function bio() {
    const rows = [
      ['Ht / Wt', [a.displayHeight, a.displayWeight].filter(Boolean).join(', ')],
      ['Age', a.age ? `${a.age}${a.displayDOB ? ' (' + a.displayDOB + ')' : ''}` : ''],
      ['Hometown', a.displayBirthPlace], ['Class / Exp', a.displayExperience],
      ['College', a.college && a.college.name], ['Draft', a.displayDraft],
      ['Status', a.status && a.status.name]].filter(r => r[1]);
    return rows.length ? `<div class="card info"><h3>Bio</h3>${rows.map(r => `<div><small>${r[0]}</small> ${esc(r[1])}</div>`).join('')}</div>` : '';
  }

  function gameLog(n) {
    if (!gl || !gl.seasonTypes || !gl.events) return n > 100 ? `<div class="empty">No games this season.</div>` : '';
    const rows = [];
    for (const stp of gl.seasonTypes) for (const cat of (stp.categories || [])) for (const e of (cat.events || [])) rows.push(e);
    const recent = rows.filter(r => gl.events[r.eventId]).sort((x, y) => new Date(gl.events[y.eventId].gameDate) - new Date(gl.events[x.eventId].gameDate)).slice(0, n);
    if (!recent.length) return '';
    const labels = gl.labels || [];
    const pref = ['PTS', 'REB', 'AST', 'MIN', 'FG', '3PT', 'STL', 'BLK', 'TO'];
    let idx = pref.map(p => labels.indexOf(p)).filter(i => i >= 0);
    if (idx.length < 4 || n > 100) idx = labels.map((_, i) => i);
    if (idx.length < 4) idx = labels.map((_, i) => i);
    return `<div class="card"><h3>${n > 100 ? 'This season' : 'Last ' + recent.length + ' games'}</h3><div class="xscroll"><table class="box"><tr><th class="nm">Date</th><th>Opp</th><th>Result</th>${idx.map(i => `<th>${esc(labels[i])}</th>`).join('')}</tr>` +
      recent.map(r => { const ev = gl.events[r.eventId]; const d = new Date(ev.gameDate);
        return `<tr data-game="${esc(r.eventId)}" data-league="${lg.key}"><td class="nm">${d.getMonth() + 1}/${d.getDate()}</td><td>${esc(ev.atVs || '')} ${esc(ev.opponent ? ev.opponent.abbreviation : '')}</td><td><b class="${ev.gameResult === 'W' ? 'w' : 'l'}">${esc(ev.gameResult || '')}</b> ${esc(ev.score || '')}</td>${idx.map(i => `<td>${esc(r.stats[i] ?? '')}</td>`).join('')}</tr>`; }).join('') +
      `</table></div>${n < 100 ? `<button class="more" data-pview="games">Full game log ›</button>` : ''}</div>`;
  }

  function careerHTML() {
    if (!career) return `<div class="spin">LOADING</div>`;
    const cats = career.categories || [];
    if (!cats.length) return `<div class="empty">No career stats.</div>`;
    return cats.map(c => `<div class="section">${esc(c.displayName)}</div><div class="card"><div class="xscroll"><table class="box"><tr><th class="nm">Season</th>${(c.labels || []).map(l => `<th>${esc(l)}</th>`).join('')}</tr>` +
      (c.statistics || []).slice().reverse().map(r => `<tr><td class="nm">${esc(r.season ? r.season.displayName : '')}</td>${(r.stats || []).map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('') +
      (c.totals ? `<tr class="tot"><td class="nm">Career</td>${c.totals.map(v => `<td>${esc(v)}</td>`).join('')}</tr>` : '') + `</table></div></div>`).join('');
  }
  return s;
}
