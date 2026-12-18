/* Scorebug — game page
   Before the game: Matchup. During/after: Gamecast · Box Score · Plays · Team Stats. */
'use strict';

function GameScreen(id, lg) {
  const s = stdScreen('game');
  const el = s.el;
  let d = null, tab = null, boxSide = 'away', playPeriod = null, chart = 'wp', shotPeriod = 'all', shotType = 'all', shotPlayer = 'all', fiveSide = 'away';
  const openDrives = new Set();
  el.innerHTML = `${backBtn}<div class="spin" style="margin-top:120px">LOADING</div>`;

  el.addEventListener('click', e => {
    const b = e.target.closest('button,[data-drive]'); if (!b) return;
    const ds = b.dataset;
    if (ds.gtab) tab = ds.gtab;
    else if (ds.box) boxSide = ds.box;
    else if (ds.per) playPeriod = ds.per;
    else if (ds.chart) chart = ds.chart;
    else if (ds.five) fiveSide = ds.five;
    else if (ds.drive) { openDrives.has(ds.drive) ? openDrives.delete(ds.drive) : openDrives.add(ds.drive); }
    else return;
    render();
    if (ds.top) el.scrollTop = 0;
  });

  el.addEventListener('change', e => {
    const c = e.target.classList;
    if (c.contains('shp')) shotPeriod = e.target.value; else if (c.contains('sht')) shotType = e.target.value; else if (c.contains('shpl')) shotPlayer = e.target.value; else return;
    render();
  });

  s.refresh = async () => {
    s.loading = true;
    try {
      d = await api(`${API}/${lg.path}/summary?event=${id}`);
      render();
    } catch (e) {
      if (!d) el.innerHTML = `${backBtn}<div class="empty">Couldn't load this game.</div>`;
    }
    s.last = Date.now(); s.loading = false;
  };

  /* ---------- helpers ---------- */
  const comp = () => d.header.competitions[0];
  const side = ha => comp().competitors.find(c => c.homeAway === ha);
  const rawColor = c => (c.team.color && !/^0{6}$|^f{6}$/i.test(c.team.color)) ? c.team.color : '888888';
  const near = (a, b) => { const p = h => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); const x = p(a), y = p(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 120; };
  const teamColor = c => {
    const away = side('away'), home = side('home');
    if (c.homeAway === 'home' && near(rawColor(away), rawColor(home))) return LIGHT() ? '#636366' : '#f2f2f2';
    return '#' + rawColor(c);
  };
  const isFootball = lg.path.startsWith('football'), isHoops = lg.path.startsWith('basketball'), isMLB = lg.key === 'mlb';

  function render() {
    const st = comp().status.type;
    s.live = st.state === 'in';
    const tabs = st.state === 'pre'
      ? [['matchup', 'Gamecast']]
      : [['gamecast', 'Gamecast'], ['box', 'Box Score'], ['plays', 'Play-by-Play'], ['stats', 'Team Stats'], ['matchup', 'Matchup']];
    if (!tab || !tabs.some(t => t[0] === tab)) tab = tabs[0][0];
    s.scrub = null;
    let h = header() + tabsBar(tabs, tab, 'data-gtab');
    if (tab === 'gamecast') h += gamecast();
    if (tab === 'box') h += boxScore();
    if (tab === 'plays') h += plays();
    if (tab === 'stats') h += teamStats(false);
    if (tab === 'matchup') h += matchup();
    h += `<div class="updated">Updated ${time(new Date())}</div>`;
    const y = el.scrollTop; el.innerHTML = h; el.scrollTop = y;
    if (s.scrub) scrubTo(s.scrubKind === s.scrub.kind && s.scrubI != null && !s.live ? s.scrubI : s.scrub.n - 1);
  }

  function header() {
    const c = comp(), st = c.status.type, away = side('away'), home = side('home');
    const pre = st.state === 'pre';
    const lose = (x, o) => st.state === 'post' && Number(x.score) < Number(o.score);
    const rec = x => x.record && x.record[0] ? (x.record[0].summary || x.record[0].displayValue) : '';
    const rank = x => x.rank && x.rank <= 25 ? `<small>${x.rank}</small> ` : '';
    const fav = x => isFav(lg.key, x.team.id) ? '<i class="star">★</i>' : '';
    const poss = x => s.live && c.situation && c.situation.possession === x.team.id ? '<i class="pos">●</i>' : '';
    const logo = x => `<div class="glogo" data-team="${esc(x.team.id)}" data-league="${lg.key}">${imgTag(logoOf(x.team), 'lg')}</div>`;
    const score = (x, o, right) => pre ? `<div class="gname${right ? ' r' : ''}"><b>${rank(x)}${esc(x.team.abbreviation)}</b><span>${esc(rec(x))}</span></div>`
      : `<div class="gscore${lose(x, o) ? ' lose' : ''}${right ? ' r' : ''}">${right ? '' : ''}${esc(x.score)}${!lose(x, o) && st.state === 'post' ? `<i class="arrow">${right ? '▶' : '◀'}</i>` : ''}</div>`;
    let mid;
    if (pre) {
      const dt = new Date(c.date);
      const line = d.pickcenter && d.pickcenter[0] && d.pickcenter[0].details;
      const tv = c.broadcasts && c.broadcasts[0] && c.broadcasts[0].media ? c.broadcasts[0].media.shortName : '';
      mid = `<div class="gmid"><b>${time(dt)}</b>${line ? `<span>${esc(line)}</span>` : ''}${tv ? `<span class="tvb">${esc(tv)}</span>` : ''}</div>`;
    } else mid = `<div class="gmid${s.live ? ' live' : ''}"><b>${esc(st.shortDetail)}</b></div>`;
    const under = pre ? '' : `<div class="gunder"><span>${fav(away)}${rank(away)}${esc(away.team.abbreviation)}${poss(away)}</span><span>${esc(rec(away))}</span><span></span><span>${esc(rec(home))}</span><span>${rank(home)}${esc(home.team.abbreviation)}${fav(home)}${poss(home)}</span></div>`;
    return `<div class="ghead" style="--ca:#${rawColor(away)};--ch:#${rawColor(home)}">
      <div class="gtop">${backBtn}${d.header.gameNote ? `<div class="gh-note">${esc(d.header.gameNote)}</div>` : ''}</div>
      <div class="gcard"><div class="gh">${logo(away)}${score(away, home)}${mid}${score(home, away, true)}${logo(home)}</div>${under}</div></div>`;
  }

  /* ---------- line score ---------- */
  function lineScore() {
    const away = side('away'), home = side('home');
    const n = Math.max((away.linescores || []).length, (home.linescores || []).length);
    if (!n) return '';
    const reg = isMLB ? 99 : (lg.key === 'cbb' ? 2 : 4);
    const label = i => i < reg ? i + 1 : (i === reg ? 'OT' : `${i - reg + 1}OT`);
    const extra = isMLB ? ['H', 'E'] : [];
    const xs = x => isMLB ? [x.hits, x.errors] : [];
    const row = x => `<tr><td>${esc(x.team.abbreviation)}</td>${Array.from({ length: n }, (_, i) => `<td>${esc(x.linescores && x.linescores[i] ? x.linescores[i].displayValue : '')}</td>`).join('')}<td class="t">${esc(x.score)}</td>${xs(x).map(v => `<td>${esc(v ?? '')}</td>`).join('')}</tr>`;
    return `<div class="card"><div class="xscroll"><table class="ls"><tr><th></th>${Array.from({ length: n }, (_, i) => `<th>${label(i)}</th>`).join('')}<th>${isMLB ? 'R' : 'T'}</th>${extra.map(x => `<th>${x}</th>`).join('')}</tr>${row(away)}${row(home)}</table></div></div>`;
  }

  /* ---------- gamecast ---------- */
  function gamecast() {
    let h = '';
    if (isFootball) h += footballField();
    if (isMLB) h += mlbTracker();
    if (isHoops) h += hoopsNow();
    h += lineScore();
    h += leaders(false);
    h += probChart();
    if (isHoops) h += shotChart();
    if (isFootball) h += footballDrives(true);
    if (isFootball || isMLB) h += scoring();
    h += teamStats(true);
    h += odds();
    h += lastFive();
    h += standings();
    h += gameInfo();
    return h;
  }

  // every play in game order (football plays live inside drives)
  function allPlays() {
    if (isFootball) {
      const dr = d.drives || {}; const list = [...(dr.previous || [])];
      if (dr.current && !list.some(x => x.id === dr.current.id)) list.push(dr.current);
      return list.flatMap(x => (x.plays || []).map(p => ({ ...p, _drive: x })));
    }
    return d.plays || [];
  }
  const periodLabel = p => {
    if (!p || !p.period) return '';
    const n = p.period.number;
    if (isMLB) return `${p.period.type === 'Bottom' ? 'Bot' : 'Top'} ${n}`;
    if (lg.key === 'cbb') return n <= 2 ? ['1st', '2nd'][n - 1] : (n === 3 ? 'OT' : `${n - 2}OT`);
    return n <= 4 ? ['1st', '2nd', '3rd', '4th'][n - 1] : (n === 5 ? 'OT' : `${n - 4}OT`);
  };

  /* ---------- basketball: ESPN-style 3D court with the latest shot + recent plays ---------- */
  function hoopsNow() {
    const plays = d.plays || [];
    if (!plays.length) return '';
    const away = side('away'), home = side('home');
    const college = lg.key === 'cbb', r3 = college ? 22.15 : 23.75, laneW = college ? 12 : 16, corner = college ? 21.65 : 22;
    // projection: court x 0–94 (length), y 0–50 (0 = far sideline), z = height in feet
    const P = (x, y, z = 0) => {
      const t = y / 50, s = 0.74 + 0.26 * t;
      return [180 + (x - 47) * 3.72 * s, 46 + t * 128 - z * 2.9 * s];
    };
    const path = pts => pts.map((p, i) => (i ? 'L' : 'M') + P(...p).map(v => v.toFixed(1)).join(' ')).join(' ');
    const circ = (cx, cy, r, a0 = 0, a1 = 360, z = 0) => { const o = []; for (let a = a0; a <= a1 + .01; a += 8) o.push([cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180), z]); return o; };
    const L = (...p) => `<path d="${path(p)}" class="c3l"/>`;
    const end = flip => {
      const X = x => flip ? 94 - x : x;
      const lane = [[X(0), 25 - laneW / 2], [X(19), 25 - laneW / 2], [X(19), 25 + laneW / 2], [X(0), 25 + laneW / 2]];
      const arc = []; arc.push([X(0), 25 - corner], [X(14), 25 - corner]);
      const a0 = Math.asin(corner / r3) * 180 / Math.PI;
      for (let a = -a0; a <= a0; a += 6) arc.push([X(5.25 + r3 * Math.cos(a * Math.PI / 180)), 25 + r3 * Math.sin(a * Math.PI / 180)]);
      arc.push([X(14), 25 + corner], [X(0), 25 + corner]);
      return `<path d="${path(lane)} Z" class="c3paint"/>${L(...lane)}<path d="${path(circ(X(19), 25, 6, flip ? 90 : -90, flip ? 270 : 90))}" class="c3l"/>
        <path d="${path(circ(X(19), 25, 6, flip ? -90 : 90, flip ? 90 : 270))}" class="c3l dash"/><path d="${path(arc)}" class="c3l"/>`;
    };
    const hoop = flip => {
      const X = x => flip ? 94 - x : x;
      const board = [[X(4), 22, 9], [X(4), 28, 9], [X(4), 28, 12.5], [X(4), 22, 12.5]];
      return `<path d="${path([[X(-2), 25, 0], [X(-2), 25, 9], [X(4), 25, 10.5]])}" class="c3pole"/>
        <path d="${path([[X(-3.2), 23.5, 0], [X(-3.2), 26.5, 0], [X(-1), 26.5, 0], [X(-1), 23.5, 0]])} Z" class="c3pad"/>
        <path d="${path([[X(-2), 24, 0], [X(-2), 24, 6], [X(-2), 26, 6], [X(-2), 26, 0]])} Z" class="c3pad"/>
        <path d="${path(board)} Z" class="c3board"/><path d="${path(circ(X(5.25), 25, .75, 0, 360, 10))}" class="c3rim"/>
        <path d="${path([[X(4.6), 24.4, 10], [X(5), 24.6, 8.6], [X(5.5), 25.4, 8.6], [X(5.9), 25.6, 10]])}" class="c3net"/>`;
    };
    // latest shot (free throws use the free-throw line)
    const shots = plays.filter(p => p.shootingPlay);
    const sh = shots[shots.length - 1];
    let shot = '';
    if (sh && sh.team) {
      const isAway = sh.team.id === away.team.id;
      const ft = /free throw/i.test((sh.type && sh.type.text) || sh.text || '');
      let fx, fy;
      if (!ft && sh.coordinate && sh.coordinate.x > -1000) { fx = isAway ? 5.25 + sh.coordinate.y : 94 - 5.25 - sh.coordinate.y; fy = isAway ? sh.coordinate.x : 50 - sh.coordinate.x; }
      else { fx = isAway ? 19 : 75; fy = 25; }
      const rx = isAway ? 5.25 : 88.75, dist = Math.hypot(fx - rx, fy - 25);
      const h = 3 + dist * 0.22, arc = [];
      for (let i = 0; i <= 24; i++) { const t = i / 24; arc.push([fx + (rx - fx) * t, fy + (25 - fy) * t, 3 + 7 * t + 4 * h * t * (1 - t)]); }
      const col = teamColor(isAway ? away : home);
      const fresh = s.lastShot !== sh.id; s.lastShot = sh.id;
      const [bx, by] = P(rx + (sh.scoringPlay ? 0 : (isAway ? 2.2 : -2.2)), 25 + (sh.scoringPlay ? 0 : 1.5), sh.scoringPlay ? 9.4 : 10.8);
      shot = `<path d="${path(circ(fx, fy, 1.3))}" class="c3spot"/><path d="${path(circ(fx, fy, 0.55))}" fill="${col}"/>
        <path d="${path(arc)}" class="c3arc${fresh ? ' anim' : ''}" pathLength="100"/>
        <circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="3.4" class="c3ball${fresh ? ' anim' : ''}"/>`;
    }
    const crowd = `<defs><pattern id="seats" width="9" height="7" patternUnits="userSpaceOnUse"><circle cx="4.5" cy="3.5" r="2.6" fill="#3a3a3c"/></pattern>
      <linearGradient id="arena" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c2c2e"/><stop offset="1" stop-color="#0d0d0e"/></linearGradient></defs>
      <rect x="0" y="0" width="360" height="200" fill="#000"/><path d="M0 4 Q180 -6 360 4 L360 30 L0 30 Z" fill="url(#arena)"/>
      ${[0, 1, 2, 3].map(i => `<path d="M${6 + i * 90} 31 L${92 + i * 90} 31 L${88 + i * 90} 44 L${10 + i * 90} 44 Z" fill="url(#seats)"/>`).join('')}`;
    const floor = [[0, 0], [94, 0], [94, 50], [0, 50]];
    const svg = `<svg viewBox="0 0 360 200" class="court3d">${crowd}
      <path d="${path([[-4, -2], [98, -2], [98, 52], [-4, 52]])} Z" fill="#b9a585"/><path d="${path(floor)} Z" class="c3floor"/>
      <path d="${path([[0, 50], [94, 50], [94, 52.2], [0, 52.2]])} Z" fill="#9c8b6f"/>
      ${L(...floor, [0, 0])}${L([47, 0], [47, 50])}<path d="${path(circ(47, 25, 6))}" class="c3l"/>${end(false)}${end(true)}
      ${shot}${hoop(false)}${hoop(true)}</svg>`;
    // recent plays, newest first
    const head = p => {
      const t = (p.type && p.type.text) || '';
      if (p.scoringPlay) return `+${p.scoreValue || ''} Point${p.scoreValue === 1 ? '' : 's'}`;
      if (p.shootingPlay) return /free throw/i.test(t + p.text) ? 'Missed FT' : (p.pointsAttempted === 3 || /three point/i.test(p.text) ? 'Missed 3PT' : 'Missed Shot');
      if (/rebound/i.test(t)) return 'Rebound';
      if (/foul/i.test(t)) return 'Foul';
      if (/turnover|bad pass|lost ball|traveling/i.test(t)) return 'Turnover';
      if (/timeout/i.test(t)) return 'Timeout';
      if (/substitution/i.test(t)) return 'Substitution';
      return t || 'Play';
    };
    const recent = plays.slice(-4).reverse().map(p => {
      const t = p.team && (p.team.id === away.team.id ? away : p.team.id === home.team.id ? home : null);
      const sc = p.scoringPlay && t;
      return `<div class="rp"><div class="rpl">${t ? imgTag(logoOf(t.team), 'sm') : '<span class="sm"></span>'}<i style="background:${t ? teamColor(t) : '#48484a'}"></i></div>
        <div class="rpb"><div class="rph"><b>${esc(head(p))}</b><span class="rps"><em class="${sc && t === away ? 'on' : ''}">${esc(p.awayScore)}</em><em class="${sc && t === home ? 'on' : ''}">${esc(p.homeScore)}</em></span></div>
        <small>${esc(p.clock ? p.clock.displayValue : '')} - ${esc(periodLabel(p))}</small><div class="rpt">${esc(p.text)}</div></div></div>`;
    }).join('');
    return `<div class="card courtcard">${svg}<div class="rplist">${recent}</div><button class="more" data-gtab="plays">Full Play-By-Play</button></div>`;
  }

  /* ---------- football: the field ---------- */
  function footballField() {
    const plays = allPlays().filter(p => p.end && typeof p.end.yardLine === 'number' && !/timeout|end of|end period|two-minute|kickoff/i.test(p.type ? p.type.text : ''));
    const last = plays[plays.length - 1];
    if (!last) return '';
    const away = side('away'), home = side('home');
    const dr = last._drive;
    const X = y => 10 + (100 - y);                   // home goal line on the right
    const offId = (last.end.team && last.end.team.id) || (dr && dr.team && dr.team.id);
    const off = offId === home.team.id ? home : away;
    const dir = off === away ? 1 : -1;               // away attacks toward the right end zone
    const spot = X(last.end.yardLine);
    const togo = last.end.distance && last.end.down ? spot + dir * last.end.distance : null;
    const st = comp().status.type;
    const dPlays = (dr && dr.plays || []).filter(p => p.end && typeof p.end.yardLine === 'number');
    const startX = dr && dr.start && typeof dr.start.yardLine === 'number' ? X(dr.start.yardLine) : spot;
    const col = teamColor(off);
    let lines = '';
    for (let y = 10; y <= 110; y += 5) lines += `<line x1="${y}" y1="0" x2="${y}" y2="53.3" stroke="rgba(255,255,255,${y % 10 === 0 ? .55 : .25})" stroke-width="${y % 10 === 0 ? .35 : .2}"/>`;
    let nums = '';
    for (let y = 20; y <= 100; y += 10) { const v = y <= 60 ? y - 10 : 110 - y; nums += `<text x="${y}" y="49" class="fnum">${v}</text><text x="${y}" y="7.5" class="fnum">${v}</text>`; }
    const ez = (x, t, flip) => `<rect x="${x}" y="0" width="10" height="53.3" fill="${teamColor(t)}" opacity=".85"/><text x="${x + 5}" y="26.6" class="ez" transform="rotate(${flip ? 90 : -90} ${x + 5} 26.6)">${esc(t.team.abbreviation)}</text>`;
    const marks = dPlays.map(p => `<circle cx="${X(p.end.yardLine)}" cy="26.6" r=".9" fill="#fff" opacity=".7"/>`).join('');
    const drive = `<rect x="${Math.min(startX, spot)}" y="20" width="${Math.abs(spot - startX)}" height="13.3" fill="${col}" opacity=".55" rx="1"/>`;
    const svg = `<svg viewBox="0 0 120 53.3" class="field">
      <rect x="0" y="0" width="120" height="53.3" fill="#1f5130"/>${ez(0, away, false)}${ez(110, home, true)}${lines}${nums}
      ${drive}${marks}
      <line x1="${spot}" y1="0" x2="${spot}" y2="53.3" stroke="#2f7bff" stroke-width=".6"/>
      ${togo && togo > 10 && togo < 110 && st.state === 'in' ? `<line x1="${togo}" y1="0" x2="${togo}" y2="53.3" stroke="#ffd60a" stroke-width=".6"/>` : ''}
      <ellipse cx="${spot}" cy="26.6" rx="1.6" ry="1" fill="#8b4a1c" stroke="#fff" stroke-width=".25"/></svg>`;
    const dd = st.state === 'in' && last.end.downDistanceText ? last.end.downDistanceText : (dr ? (dr.displayResult || dr.result || '') : '');
    const info = dr ? `${(dr.plays || []).length} plays · ${dr.yards ?? 0} yards · ${dr.timeElapsed ? dr.timeElapsed.displayValue : ''}` : '';
    return `<div class="card fieldcard"><div class="fhead">${imgTag(logoOf(off.team), 'sm')}<div><b>${esc(dd)}</b><small>${esc(info)}</small></div></div>${svg}
      <div class="lastplay"><small>${esc(last.clock ? last.clock.displayValue : '')} · ${esc(periodLabel(last))}</small><br>${esc(last.text)}</div></div>`;
  }

  /* ---------- baseball: pitch tracker ---------- */
  function mlbTracker() {
    const plays = d.plays || [];
    if (!plays.length) return '';
    const atBats = [...new Set(plays.filter(p => p.atBatId).map(p => p.atBatId))];
    const cur = atBats[atBats.length - 1];
    const ab = plays.filter(p => p.atBatId === cur);
    const pitches = ab.filter(p => p.summaryType === 'P' && p.pitchCoordinate);
    const res = ab.find(p => p.summaryType === 'N');
    const start = ab.find(p => p.type && p.type.type === 'start-batterpitcher');
    const names = {};
    for (const t of (d.boxscore && d.boxscore.players) || []) for (const c of t.statistics || []) for (const a of c.athletes || []) names[a.athlete.id] = a.athlete;
    const part = res || start || {};
    const who = type => { const x = (part.participants || []).find(q => q.type === type); return x ? names[x.athlete.id] || { id: x.athlete.id, shortName: '' } : null; };
    const batter = who('batter'), pitcher = who('pitcher');
    const sit = d.situation || {};
    const ref = res || [...plays].reverse().find(p => p.outs != null) || {};
    const on = k => !!(sit[k] || ref[k]);
    const outs = sit.outs ?? ref.outs ?? 0;
    const cnt = (res && res.resultCount) || (pitches.length ? pitches[pitches.length - 1].resultCount || pitches[pitches.length - 1].pitchCount : null) || { balls: 0, strikes: 0 };
    const kind = p => { const t = (p.type && p.type.type) || ''; return t === 'ball' || t === 'hit-by-pitch' || t === 'intent-ball' ? 'b' : /strike|foul/.test(t) ? 's' : 'ip'; };
    // strike zone ≈ x 85–148, y 145–195 in ESPN pitch coordinates
    const zx = x => 10 + (x - 60) * (80 / 113), zy = y => 8 + (y - 120) * (100 / 100);
    const dots = pitches.map((p, i) => `<g><circle cx="${zx(p.pitchCoordinate.x)}" cy="${zy(p.pitchCoordinate.y)}" r="6" class="pt ${kind(p)}"/><text x="${zx(p.pitchCoordinate.x)}" y="${zy(p.pitchCoordinate.y) + 3}" class="ptn">${i + 1}</text></g>`).join('');
    const zone = `<svg viewBox="0 0 100 120" class="szone"><rect x="${zx(85)}" y="${zy(145)}" width="${zx(148) - zx(85)}" height="${zy(195) - zy(145)}" class="zr"/>
      ${[1, 2].map(i => `<line x1="${zx(85) + i * (zx(148) - zx(85)) / 3}" y1="${zy(145)}" x2="${zx(85) + i * (zx(148) - zx(85)) / 3}" y2="${zy(195)}" class="zl"/><line x1="${zx(85)}" y1="${zy(145) + i * (zy(195) - zy(145)) / 3}" x2="${zx(148)}" y2="${zy(145) + i * (zy(195) - zy(145)) / 3}" class="zl"/>`).join('')}
      <path d="M38 112 L62 112 L62 116 L50 120 L38 116 Z" class="plate"/>${dots}</svg>`;
    const diamond = `<svg viewBox="0 0 80 64" class="diamond"><rect x="34" y="4" width="12" height="12" transform="rotate(45 40 10)" class="${on('onSecond') ? 'on' : ''}"/><rect x="56" y="26" width="12" height="12" transform="rotate(45 62 32)" class="${on('onFirst') ? 'on' : ''}"/><rect x="12" y="26" width="12" height="12" transform="rotate(45 18 32)" class="${on('onThird') ? 'on' : ''}"/></svg>`;
    const dotsRow = (n, max, cls) => Array.from({ length: max }, (_, i) => `<i class="${i < n ? cls : ''}"></i>`).join('');
    const person = (a, label) => a ? `<div class="who" data-player="${esc(a.id)}" data-league="${lg.key}">${imgTag(a.headshot ? (a.headshot.href || a.headshot) : headshot(lg, a.id))}<div><small>${label}</small>${esc(a.shortName || a.displayName || '')}</div></div>` : '';
    const list = pitches.slice().reverse().map((p, i) => `<div class="prow2"><span class="pn2 ${kind(p)}">${pitches.length - i}</span><span class="pd">${esc((p.type && p.type.text) || '')}<small>${esc(p.pitchType ? p.pitchType.text : '')}${p.pitchVelocity ? ' · ' + p.pitchVelocity + ' mph' : ''}</small></span><span class="pc">${p.pitchCount ? `${p.pitchCount.balls}-${p.pitchCount.strikes}` : ''}</span></div>`).join('');
    return `<div class="card mlbcard"><div class="mlbtop">
        <div class="cnt">${diamond}<div class="bso"><span>B</span>${dotsRow(cnt.balls || 0, 4, 'b')}</div><div class="bso"><span>S</span>${dotsRow(cnt.strikes || 0, 3, 's')}</div><div class="bso"><span>O</span>${dotsRow(outs, 3, 'o')}</div></div>
        ${zone}</div>
      <div class="matchup2">${person(batter, 'At bat')}${person(pitcher, 'Pitching')}</div>
      ${res ? `<div class="lastplay">${esc(res.text)}</div>` : ''}
      ${list ? `<div class="plist">${list}</div>` : ''}
      <div class="legend"><i class="b"></i>Ball <i class="s"></i>Strike <i class="ip"></i>In play</div></div>`;
  }

  /* ---------- win probability + game flow, with finger scrubbing ---------- */
  function chartData() {
    const plays = allPlays();
    const byId = {}; plays.forEach(p => { byId[p.id] = p; });
    const wp = (d.winprobability || []).map(w => ({ w, p: byId[w.playId] })).filter(x => x.p || true);
    const flow = plays.filter(p => p.homeScore != null && p.awayScore != null);
    return { wp, flow };
  }
  function probChart() {
    const { wp, flow } = chartData();
    const canFlow = (isHoops || isFootball) && flow.length > 2;
    if (!wp.length && !canFlow) return '';
    if (!wp.length) chart = 'flow';
    const away = side('away'), home = side('home');
    const W = 340, H = 160, ca = teamColor(away), chh = teamColor(home);
    let body = '', head = '', n;
    // period boundaries for the x axis
    const src = chart === 'wp' ? wp.map(x => x.p) : flow;
    n = src.length;
    const bounds = []; let lastP = null;
    src.forEach((p, i) => { const pn = p && p.period ? p.period.number : null; if (pn != null && pn !== lastP) { bounds.push([i, p]); lastP = pn; } });
    const xOf = i => i / Math.max(1, n - 1) * W;
    const grid = bounds.map(([i, p]) => `<line x1="${xOf(i)}" y1="0" x2="${xOf(i)}" y2="${H}" class="gridv"/><text x="${xOf(i) + 3}" y="${H + 12}" class="axl">${esc(isMLB ? p.period.number : periodLabel(p))}</text>`).join('');
    if (chart === 'wp' && wp.length) {
      const pts = wp.map((x, i) => [xOf(i), x.w.homeWinPercentage * H]);         // away on top: y = home% * H
      const line = pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
      body = `<defs><clipPath id="wtop"><rect x="0" y="0" width="${W}" height="${H / 2}"/></clipPath><clipPath id="wbot"><rect x="0" y="${H / 2}" width="${W}" height="${H / 2}"/></clipPath></defs>
        <polygon points="0,${H / 2} ${line} ${W},${H / 2}" fill="${ca}" opacity=".3" clip-path="url(#wtop)"/>
        <polygon points="0,${H / 2} ${line} ${W},${H / 2}" fill="${chh}" opacity=".3" clip-path="url(#wbot)"/>
        <line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" class="gridh"/>
        <polyline points="${line}" fill="none" stroke="currentColor" stroke-width="1.6"/>`;
      head = `<div class="wphead"><span>${imgTag(logoOf(away.team), 'sm')} ${esc(away.team.abbreviation)}</span><b class="wpa"></b></div>`;
    } else {
      const max = Math.max(1, ...flow.map(p => Math.max(p.homeScore, p.awayScore)));
      const pl = k => flow.map((p, i) => `${xOf(i).toFixed(1)},${(H - p[k] / max * H).toFixed(1)}`).join(' ');
      let changes = 0, lead = 0;
      flow.forEach(p => { const l = Math.sign(p.homeScore - p.awayScore); if (l && lead && l !== lead) changes++; if (l) lead = l; });
      body = `<polyline points="${pl('awayScore')}" fill="none" stroke="${ca}" stroke-width="2" stroke-dasharray="${ca === chh ? '3 2' : ''}"/><polyline points="${pl('homeScore')}" fill="none" stroke="${chh}" stroke-width="2"/>`;
      head = `<div class="flowhead"><span style="color:${ca}">${imgTag(logoOf(away.team), 'sm')} <b>${esc(away.score)}</b> ${esc(away.team.abbreviation)}</span><em><b>${changes}</b> Lead Changes</em><span style="color:${chh}">${esc(home.team.abbreviation)} <b>${esc(home.score)}</b> ${imgTag(logoOf(home.team), 'sm')}</span></div>`;
    }
    const foot = chart === 'wp' ? `<div class="wphead"><span>${imgTag(logoOf(home.team), 'sm')} ${esc(home.team.abbreviation)}</span><b class="wph"></b></div>` : '';
    const toggle = canFlow && wp.length ? seg2([['wp', 'Win Probability'], ['flow', 'Game Flow']], chart, 'data-chart') : '';
    s.scrub = { kind: chart, n, W, H, src: chart === 'wp' ? wp : flow, away, home };
    return `<div class="card"><h3>Probabilities &amp; Game Flow</h3>${toggle}${head}
      <div class="chartwrap"><svg viewBox="0 -2 ${W} ${H + 16}" class="chart scrub">${grid}${body}<g class="cur"></g></svg></div>${foot}
      <div class="scard"></div><div class="note2">Drag across the chart to see any moment${chart === 'wp' ? ' · ESPN Analytics' : ''}</div></div>`;
  }
  // update the cursor + card for index i (no full redraw)
  function scrubTo(i) {
    const sc = s.scrub; if (!sc || !sc.n) return;
    i = Math.max(0, Math.min(sc.n - 1, i)); sc.i = i; s.scrubI = i; s.scrubKind = sc.kind;
    const x = i / Math.max(1, sc.n - 1) * sc.W;
    const item = sc.src[i];
    const p = sc.kind === 'wp' ? item.p : item;
    let y, card;
    const sideName = (t, pct) => `${esc(t.team.abbreviation)} ${pct.toFixed(1)}%`;
    const when = p ? `${p.clock && p.clock.displayValue ? esc(p.clock.displayValue) + ' · ' : ''}${esc(periodLabel(p))}` : '';
    const score = p && p.awayScore != null ? `<div class="sscore"><span>${esc(p.awayScore)}<small>${esc(sc.away.team.abbreviation)}</small></span><span>${esc(p.homeScore)}<small>${esc(sc.home.team.abbreviation)}</small></span></div>` : '';
    if (sc.kind === 'wp') {
      const hp = item.w.homeWinPercentage * 100, apct = 100 - hp;
      y = item.w.homeWinPercentage * sc.H;
      const lead = apct >= 50 ? sideName(sc.away, apct) : sideName(sc.home, hp);
      card = `<div class="srow3"><div><b>${when || 'Start'}</b></div><div class="wpv">${lead}<small>Win %</small></div></div>${score}${p && p.text ? `<div class="stext">${esc(p.text)}</div>` : ''}`;
      const a = $('.wpa', el), h = $('.wph', el); if (a) a.textContent = apct.toFixed(1) + '%'; if (h) h.textContent = hp.toFixed(1) + '%';
    } else {
      const max = Math.max(1, ...sc.src.map(q => Math.max(q.homeScore, q.awayScore)));
      y = sc.H - Math.max(p.homeScore, p.awayScore) / max * sc.H;
      card = `<div class="srow3"><div><b>${when}</b></div>${score}</div>${p.text ? `<div class="stext">${esc(p.text)}</div>` : ''}`;
    }
    const g = $('.chart.scrub .cur', el);
    if (g) g.innerHTML = `<line x1="${x}" y1="0" x2="${x}" y2="${sc.H}" stroke="currentColor" stroke-width="1"/><circle cx="${x}" cy="${y}" r="4" fill="currentColor"/>`;
    const c = $('.scard', el); if (c) c.innerHTML = card;
  }
  function onScrub(e) {
    const svg = e.target.closest && e.target.closest('.chart.scrub'); if (!svg || !s.scrub) return;
    const r = svg.getBoundingClientRect();
    scrubTo(Math.round((e.clientX - r.left) / r.width * (s.scrub.n - 1)));
  }
  el.addEventListener('pointerdown', e => { if (e.target.closest('.chart.scrub')) { s.scrubbing = true; onScrub(e); } });
  el.addEventListener('pointermove', e => { if (s.scrubbing || e.pointerType === 'mouse') onScrub(e); });
  window.addEventListener('pointerup', () => { s.scrubbing = false; });
  window.addEventListener('pointercancel', () => { s.scrubbing = false; });

  /* ---------- basketball shot chart (ESPN-style dropdowns) ---------- */
  function shotChart() {
    const shots = (d.plays || []).filter(p => p.shootingPlay && p.coordinate && p.coordinate.x > -1000 && !/free throw/i.test(p.type && p.type.text || ''));
    if (!shots.length) return '';
    const away = side('away'), home = side('home');
    const college = lg.key === 'cbb', r3 = college ? 22.15 : 23.75, lane = college ? 12 : 16, corner = college ? 21.65 : 22;
    const names = {};
    for (const t of (d.boxscore && d.boxscore.players) || []) for (const c of t.statistics || []) for (const a of c.athletes || []) names[a.athlete.id] = { n: a.athlete.shortName, t: t.team.id };
    const shooter = p => p.participants && p.participants[0] && p.participants[0].athlete && p.participants[0].athlete.id;
    const periods = [...new Set(shots.map(p => p.period.number))];
    const types = [...new Set(shots.map(p => p.type && p.type.text).filter(Boolean))].sort();
    const players = [...new Set(shots.map(shooter).filter(id => names[id]))].sort((a, b) => names[a].n.localeCompare(names[b].n));
    const vis = shots.filter(p => (shotPeriod === 'all' || String(p.period.number) === shotPeriod) && (shotType === 'all' || (p.type && p.type.text) === shotType) && (shotPlayer === 'all' || shooter(p) === shotPlayer));
    const dot = p => {
      const isAway = p.team.id === away.team.id, x = p.coordinate.x, y = p.coordinate.y;
      const cx = isAway ? 5.25 + y : 94 - 5.25 - y, cy = isAway ? x : 50 - x;
      const col = teamColor(isAway ? away : home);
      return p.scoringPlay ? `<circle cx="${cx}" cy="${cy}" r="1" fill="${col}" stroke="#000" stroke-width=".2"/>` : `<circle cx="${cx}" cy="${cy}" r=".8" fill="none" stroke="${col}" stroke-width=".5"/>`;
    };
    const end = flip => {
      const s2 = flip ? -1 : 1, x0 = flip ? 94 : 0;
      return `<rect x="${flip ? 94 - 19 : 0}" y="${25 - lane / 2}" width="19" height="${lane}" class="cl lanef"/>
        <circle cx="${x0 + s2 * 19}" cy="25" r="6" class="cl"/>
        <path d="M ${x0} ${25 - corner} L ${x0 + s2 * 14} ${25 - corner} A ${r3} ${r3} 0 0 ${flip ? 0 : 1} ${x0 + s2 * 14} ${25 + corner} L ${x0} ${25 + corner}" class="cl"/>
        <circle cx="${x0 + s2 * 5.25}" cy="25" r=".75" class="cl"/>`;
    };
    const perName = n => n <= (college ? 2 : 4) ? (college ? ['1st Half', '2nd Half'][n - 1] : ['1st Quarter', '2nd Quarter', '3rd Quarter', '4th Quarter'][n - 1]) : 'Overtime';
    const drop = (cls, val, label, opts) => `<label class="pill drop${val !== 'all' ? ' on' : ''}">${esc(label)} <i>▾</i><select class="${cls}">${opts.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(val) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
    const pOpts = [['all', 'All Periods']].concat(periods.map(n => [String(n), perName(n)]));
    const tOpts = [['all', 'All Play Types']].concat(types.map(t => [t, t]));
    const plOpts = [['all', 'All Players']].concat(players.map(id => [id, names[id].n]));
    const lbl = (opts, v) => (opts.find(o => String(o[0]) === String(v)) || opts[0])[1];
    const made = t => vis.filter(p => p.team.id === t.team.id && p.scoringPlay).length, att = t => vis.filter(p => p.team.id === t.team.id).length;
    const key = t => `<span class="shkey">${imgTag(logoOf(t.team), 'xs')} <i style="background:${teamColor(t)}"></i>Made <i class="ring" style="border-color:${teamColor(t)}"></i>Missed</span>`;
    return `<div class="card"><h3>Shot Chart</h3>
      <div class="pillrow">${drop('shp', shotPeriod, lbl(pOpts, shotPeriod), pOpts)}${drop('sht', shotType, lbl(tOpts, shotType), tOpts)}${drop('shpl', shotPlayer, lbl(plOpts, shotPlayer), plOpts)}</div>
      <svg viewBox="0 0 94 50" class="court"><rect x="0" y="0" width="94" height="50" class="cl"/><line x1="47" y1="0" x2="47" y2="50" class="cl"/><circle cx="47" cy="25" r="6" class="cl"/><image href="${esc(logoOf(home.team))}" x="41" y="19" width="12" height="12" opacity=".9"/>${end(false)}${end(true)}${vis.map(dot).join('')}</svg>
      <div class="shkeys">${key(away)}${key(home)}</div>
      <div class="srow wide" style="border:0"><span>${esc(away.team.abbreviation)} ${made(away)}-${att(away)}</span><em>FG</em><span>${made(home)}-${att(home)} ${esc(home.team.abbreviation)}</span></div>
      <button class="more" data-gtab="plays">Full Play-By-Play</button></div>`;
  }

  /* ---------- leaders (with headshots) ---------- */
  function leaders(season) {
    if (!d.leaders || d.leaders.length !== 2) return '';
    const away = side('away'), home = side('home');
    const L = tid => (d.leaders.find(x => x.team && x.team.id === tid) || {}).leaders || [];
    const la = L(away.team.id), lh = L(home.team.id);
    const rows = la.map((cat, i) => {
      const pa = cat.leaders && cat.leaders[0]; const ch = lh.find(x => x.name === cat.name) || lh[i];
      const ph = ch && ch.leaders && ch.leaders[0];
      if (!pa && !ph) return '';
      const p = (x, r) => x ? `<div class="p${r ? ' r' : ''}" data-player="${esc(x.athlete.id)}" data-league="${lg.key}">
          <div class="lrow">${r ? '' : imgTag(x.athlete.headshot && x.athlete.headshot.href)}<div class="v">${esc(x.mainStat ? x.mainStat.value : x.displayValue)}</div>${r ? imgTag(x.athlete.headshot && x.athlete.headshot.href) : ''}</div>
          <div class="n">${esc(x.athlete.shortName)}${x.athlete.jersey ? ' #' + esc(x.athlete.jersey) : ''}</div><div class="d">${esc(x.summary || '')}</div></div>` : `<div class="p${r ? ' r' : ''}"></div>`;
      return `<div class="leader">${p(pa)}<div class="c">${esc(cat.displayName)}</div>${p(ph, true)}</div>`;
    }).join('');
    const full = !season && comp().status.type.state !== 'pre' ? `<button class="more" data-gtab="box" data-top="1">View Full Stats</button>` : '';
    return rows ? `<div class="card"><h3>${season ? 'Season leaders' : 'Game leaders'}</h3>${rows}${full}</div>` : '';
  }

  /* ---------- team stats ---------- */
  function teamStats(keyOnly) {
    const bt = d.boxscore && d.boxscore.teams;
    if (!bt || bt.length !== 2) return '';
    const away = side('away'), home = side('home');
    const ta = bt.find(t => t.team.id === away.team.id) || bt[0], th = bt.find(t => t.team.id === home.team.id) || bt[1];
    let list = ta.statistics || [];
    if (keyOnly) {
      const keep = isHoops ? ['fieldGoalPct', 'threePointFieldGoalPct', 'freeThrowPct', 'totalTurnovers', 'totalRebounds', 'leadPercentage', 'largestLead']
        : isFootball ? ['totalYards', 'netPassingYards', 'rushingYards', 'firstDowns', 'thirdDownEff', 'turnovers', 'possessionTime'] : null;
      if (keep) { const k = list.filter(x => keep.includes(x.name)); if (k.length >= 3) list = k; else list = list.slice(0, 8); }
      else list = list.slice(0, 8);
    }
    const ca = teamColor(away), chh = teamColor(home);
    const rows = list.map(sa => {
      const sh = (th.statistics || []).find(x => x.name === sa.name && x.label === sa.label);
      if (!sh || sa.displayValue == null) return '';
      const va = parseFloat(sa.displayValue), vh = parseFloat(sh.displayValue);
      const bar = isFinite(va) && isFinite(vh) && va + vh > 0 && !/[-:]/.test(sa.displayValue)
        ? `<div class="bar"><i class="hatch" style="width:${100 * va / (va + vh)}%;--c:${ca}"></i><i style="width:${100 * vh / (va + vh)}%;background:${chh}"></i></div>` : '';
      return `<div class="srow"><span>${esc(sa.displayValue)}</span><em>${esc(sa.label)}</em><span>${esc(sh.displayValue)}</span></div>${bar}`;
    }).join('');
    if (!rows) return '';
    const title = comp().status.type.state === 'pre' ? 'Team stats · season averages' : 'Team stats';
    return `<div class="card"><h3>${title}</h3><div class="tshead">${imgTag(logoOf(away.team), 'sm')}<span class="key hatch" style="--c:${ca}"></span><b>${esc(away.team.abbreviation)}</b><em></em><b>${esc(home.team.abbreviation)}</b><span class="key" style="background:${chh}"></span>${imgTag(logoOf(home.team), 'sm')}</div>${rows}${keyOnly ? `<button class="more" data-gtab="stats">Full team stats ›</button>` : ''}</div>`;
  }

  /* ---------- box score ---------- */
  function boxScore() {
    const bp = d.boxscore && d.boxscore.players;
    if (!bp || !bp.length) return `<div class="empty">No box score yet.</div>`;
    const away = side('away'), home = side('home');
    const t = boxSide === 'home' ? home : away;
    const team = bp.find(x => x.team.id === t.team.id) || bp[0];
    let h = seg2([['away', imgTag(logoOf(away.team), 'xs') + ' ' + esc(away.team.location || away.team.abbreviation)], ['home', imgTag(logoOf(home.team), 'xs') + ' ' + esc(home.team.location || home.team.abbreviation)]], boxSide, 'data-box');
    for (const cat of team.statistics || []) {
      const labels = cat.labels || [];
      const ath = cat.athletes || [];
      if (!ath.length) continue;
      const row = a => `<tr data-player="${esc(a.athlete.id)}" data-league="${lg.key}"><td class="nm">${esc(a.athlete.shortName)} <small>${esc(a.athlete.position ? a.athlete.position.abbreviation : '')}</small></td>${a.didNotPlay || !(a.stats || []).length ? `<td colspan="${labels.length}" class="dnp">${esc(a.reason || (comp().status.type.state === 'in' ? 'Has not played' : 'DNP'))}</td>` : a.stats.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`;
      const groups = isHoops ? [['Starters', ath.filter(a => a.starter)], ['Bench', ath.filter(a => !a.starter)]] : [[cat.text || cat.name || '', ath]];
      h += `<div class="card"><div class="xscroll"><table class="box">`;
      for (const [name, list] of groups) {
        if (!list.length) continue;
        h += `<tr><th class="nm">${esc(name ? name.charAt(0).toUpperCase() + name.slice(1) : '')}</th>${labels.map(l => `<th>${esc(l)}</th>`).join('')}</tr>` + list.map(row).join('');
      }
      if (cat.totals && cat.totals.length) h += `<tr class="tot"><td class="nm">Team</td>${cat.totals.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`;
      h += `</table></div></div>`;
    }
    return h;
  }

  /* ---------- plays ---------- */
  function plays() {
    if (isFootball) return footballDrives(false);
    let list = d.plays || [];
    if (isMLB) list = list.filter(p => p.type && p.type.type !== 'start-batterpitcher' && p.summaryType !== 'P' && p.text);
    if (!list.length) return `<div class="empty">No plays yet.</div>`;
    const key = p => isMLB ? (p.period.displayValue || p.period.number) : String(p.period.number);
    const pers = [...new Set(list.map(key))];
    if (!playPeriod || !pers.includes(playPeriod)) playPeriod = pers[pers.length - 1];
    const lab = k => isMLB ? k : (Number(k) <= (lg.key === 'cbb' ? 2 : 4) ? (lg.key === 'cbb' ? ['1st', '2nd'][k - 1] : `Q${k}`) : 'OT');
    const away = side('away'), home = side('home');
    const rows = list.filter(p => key(p) === playPeriod).slice().reverse().map(p => {
      const t = p.team && (p.team.id === away.team.id ? away : p.team.id === home.team.id ? home : null);
      return `<div class="play${p.scoringPlay ? ' sc' : ''}"><span class="clk">${esc(p.clock ? p.clock.displayValue : '')}</span>${t ? imgTag(logoOf(t.team), 'xs') : '<span class="xs"></span>'}<span class="tx">${esc(p.text)}</span><span class="scr">${esc(p.awayScore)}-${esc(p.homeScore)}</span></div>`;
    }).join('');
    return chips(pers.map(k => [k, lab(k)]), playPeriod, 'data-per') + `<div class="card">${rows}</div>`;
  }

  function footballDrives(currentOnly) {
    const dr = d.drives;
    if (!dr) return currentOnly ? '' : `<div class="empty">No drives yet.</div>`;
    const list = [...(dr.previous || [])];
    if (dr.current && !list.some(x => x.id === dr.current.id)) list.push(dr.current);
    if (!list.length) return '';
    const away = side('away'), home = side('home');
    const one = (x, open) => {
      const t = x.team && (x.team.id === away.team.id ? away : home);
      const ps = (x.plays || []).map(p => `<div class="play${p.scoringPlay ? ' sc' : ''}"><span class="clk">${esc(p.start && p.start.downDistanceText ? p.start.downDistanceText : '')}</span><span class="tx">${esc(p.text)}</span></div>`).join('');
      return `<div class="drive" data-drive="${esc(x.id)}">${t ? imgTag(logoOf(t.team), 'xs') : ''}<div class="dd"><b>${esc(x.displayResult || x.result || 'In progress')}</b><small>${esc(x.description || '')}</small></div><span class="ch">${open ? '−' : '+'}</span></div>${open ? `<div class="dplays">${ps}</div>` : ''}`;
    };
    if (currentOnly) {
      const cur = dr.current || list[list.length - 1];
      return `<div class="card"><h3>${dr.current && s.live ? 'Current drive' : 'Last drive'}</h3>${one(cur, true)}<button class="more" data-gtab="plays">All drives ›</button></div>`;
    }
    return `<div class="card">${list.slice().reverse().map(x => one(x, openDrives.has(x.id))).join('')}</div>`;
  }

  function scoring() {
    let sp = d.scoringPlays;
    if (!sp && isMLB) sp = (d.plays || []).filter(p => p.scoringPlay && p.summaryType !== 'P');
    if (!sp || !sp.length) return '';
    const away = side('away'), home = side('home');
    return `<div class="card"><h3>Scoring summary</h3>${sp.map(p => {
      const t = p.team && (p.team.id === away.team.id ? away : home);
      return `<div class="play sc">${t ? imgTag(logoOf(t.team), 'xs') : ''}<span class="tx"><small>${esc(p.period && (p.period.displayValue || ('Q' + p.period.number)))} ${esc(p.clock ? p.clock.displayValue : '')}</small><br>${esc(p.text)}</span><span class="scr">${esc(p.awayScore)}-${esc(p.homeScore)}</span></div>`;
    }).join('')}</div>`;
  }

  /* ---------- matchup / preview ---------- */
  function matchup() {
    const away = side('away'), home = side('home');
    let h = '';
    if (comp().status.type.state !== 'pre') h += lineScore();
    // predictor ring
    if (d.predictor) {
      const a = parseFloat(d.predictor.awayTeam && d.predictor.awayTeam.gameProjection) || 0;
      const hh = parseFloat(d.predictor.homeTeam && d.predictor.homeTeam.gameProjection) || 0;
      if (a + hh > 0) {
        const C = 2 * Math.PI * 40, fa = a / (a + hh);
        h += `<div class="card"><h3>Matchup predictor</h3><div class="pred">
          <div><div class="big">${a.toFixed(1)}%</div><small>${esc(away.team.abbreviation)}</small></div>
          <svg viewBox="0 0 100 100" class="ring"><circle cx="50" cy="50" r="40" fill="none" stroke="${teamColor(home)}" stroke-width="10"/>
            <circle cx="50" cy="50" r="40" fill="none" stroke="${teamColor(away)}" stroke-width="10" stroke-dasharray="${(fa * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 50 50)"/>
            <image href="${esc(logoOf(away.team))}" x="27" y="35" width="22" height="22"/><image href="${esc(logoOf(home.team))}" x="51" y="35" width="22" height="22"/></svg>
          <div style="text-align:right"><div class="big">${hh.toFixed(1)}%</div><small>${esc(home.team.abbreviation)}</small></div></div><div class="note2">ESPN Analytics</div></div>`;
      }
    }
    h += leaders(comp().status.type.state === 'pre');
    if (comp().status.type.state === 'pre') h += teamStats(false);
    h += odds();
    h += lastFive();
    h += injuries();
    h += standings();
    h += gameInfo();
    return h;
  }

  function odds() {
    const p = d.pickcenter && d.pickcenter[0];
    if (!p) return '';
    const away = side('away'), home = side('home');
    const ml = o => o && o.moneyLine != null ? (o.moneyLine > 0 ? '+' + o.moneyLine : o.moneyLine) : '';
    const sp = o => o && o.spreadOdds != null ? o.spreadOdds : '';
    const spread = p.spread != null ? p.spread : null;
    const r = (t, o, isHome) => `<tr><td>${imgTag(logoOf(t.team), 'xs')} ${esc(t.team.abbreviation)}</td><td>${spread != null ? esc((isHome ? spread : -spread) > 0 ? '+' + (isHome ? spread : -spread) : (isHome ? spread : -spread)) : ''}</td><td>${p.overUnder != null ? (isHome ? 'u' : 'o') + esc(p.overUnder) : ''}</td><td>${esc(ml(o))}</td></tr>`;
    return `<div class="card"><h3>Game odds · ${esc(p.provider ? p.provider.name : '')}</h3><table class="ls"><tr><th></th><th>Spread</th><th>Total</th><th>ML</th></tr>${r(away, p.awayTeamOdds, false)}${r(home, p.homeTeamOdds, true)}</table></div>`;
  }

  function lastFive() {
    const l5 = d.lastFiveGames;
    if (!l5 || !l5.length) return '';
    const away = side('away'), home = side('home');
    const t = fiveSide === 'home' ? home : away;
    const g = l5.find(x => x.team && x.team.id === t.team.id) || l5[0];
    const rows = (g.events || []).map(e => {
      const dt = new Date(e.gameDate);
      return `<tr data-game="${esc(e.id)}" data-league="${lg.key}"><td>${dt.getMonth() + 1}/${dt.getDate()}/${String(dt.getFullYear()).slice(2)}</td><td>${esc(e.atVs)} ${imgTag(e.opponentLogo, 'xs')} ${esc(e.opponent ? e.opponent.abbreviation : '')}</td><td><b class="${e.gameResult === 'W' ? 'w' : 'l'}">${esc(e.gameResult)}</b> ${esc(e.score)}</td></tr>`;
    }).join('');
    return `<div class="card"><h3>Last five games</h3>${seg2([['away', imgTag(logoOf(away.team), 'xs') + ' ' + esc(away.team.location || away.team.abbreviation)], ['home', imgTag(logoOf(home.team), 'xs') + ' ' + esc(home.team.location || home.team.abbreviation)]], fiveSide, 'data-five')}<table class="ls l5">${rows}</table></div>`;
  }

  function injuries() {
    const inj = (d.injuries || []).filter(x => x.injuries && x.injuries.length);
    if (!inj.length) return '';
    return `<div class="card"><h3>Injuries</h3>${inj.map(t => `<div class="ts" style="margin:8px 0 4px">${esc(t.team.displayName)}</div>` + t.injuries.map(i => {
      const a = i.athlete || {};
      return `<div class="prow" data-player="${esc(a.id)}" data-league="${lg.key}">${imgTag(a.headshot && a.headshot.href, 'hs')}<span class="pn">${esc(a.displayName)}<small>${esc(a.position ? a.position.abbreviation : '')} · ${esc(i.status)}${i.details && i.details.type ? ' · ' + esc(i.details.type) : ''}</small></span></div>`;
    }).join('')).join('')}</div>`;
  }

  function standings() {
    const g = d.standings && d.standings.groups;
    if (!g || !g.length) return '';
    return `<div class="card"><h3>${esc(d.standings.header || 'Standings')}</h3>${g.map(grp => {
      const ent = (grp.standings && grp.standings.entries) || [];
      if (!ent.length) return '';
      const cols = (ent[0].stats || []).slice(0, 3);
      return `<div class="ts" style="margin:8px 0 4px">${esc(grp.header || '')}</div><table class="ls st"><tr><th></th>${cols.map(c => `<th>${esc(c.abbreviation || c.shortDisplayName || c.name)}</th>`).join('')}</tr>${ent.map(e => {
        const me = e.id === side('away').team.id || e.id === side('home').team.id;
        return `<tr class="${me ? 'me' : ''}" data-team="${esc(e.id)}" data-league="${lg.key}"><td>${esc(e.team)}</td>${(e.stats || []).slice(0, 3).map(s => `<td>${esc(s.displayValue)}</td>`).join('')}</tr>`;
      }).join('')}</table>`;
    }).join('')}</div>`;
  }

  function gameInfo() {
    const gi = d.gameInfo || {}, v = gi.venue, c = comp();
    const tv = [...new Set((d.broadcasts || []).map(b => b.media && b.media.shortName).filter(Boolean))];
    const refs = (gi.officials || []).map(o => o.displayName);
    const img = v && v.images && v.images[0] ? v.images[0].href : '';
    return `<div class="card info"><h3>Game information</h3>
      <div>${esc(new Date(c.date).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }))}</div>
      ${v ? `<div>${esc(v.fullName)}<br><small>${esc([v.address && v.address.city, v.address && v.address.state].filter(Boolean).join(', '))}</small></div>` : ''}
      ${img ? `<img class="venue" src="${esc(img)}" alt="" loading="lazy">` : ''}
      ${gi.attendance ? `<div><small>Attendance</small> ${Number(gi.attendance).toLocaleString()}</div>` : ''}
      ${tv.length ? `<div><small>Where to watch</small> ${esc(tv.join(', '))}</div>` : ''}
      ${refs.length ? `<div><small>Officials</small> ${esc(refs.join(', '))}</div>` : ''}</div>`;
  }

  return s;
}
