/* dot sports — game page
   Before the game: Matchup. During/after: Gamecast · Box Score · Plays · Team Stats. */
'use strict';

function GameScreen(id, lg) {
  const s = stdScreen('game');
  const el = s.el;
  let d = null, tab = null, boxSide = 'away', playPeriod = null, chart = 'wp', shotTeam = 'all', shotPeriod = 'all', fiveSide = 'away';
  const openDrives = new Set();
  el.innerHTML = `${backBtn}<div class="spin" style="margin-top:120px">LOADING</div>`;

  el.addEventListener('click', e => {
    const b = e.target.closest('button,[data-drive]'); if (!b) return;
    const ds = b.dataset;
    if (ds.gtab) tab = ds.gtab;
    else if (ds.box) boxSide = ds.box;
    else if (ds.per) playPeriod = ds.per;
    else if (ds.chart) chart = ds.chart;
    else if (ds.shot) shotTeam = ds.shot;
    else if (ds.shotper) shotPeriod = ds.shotper;
    else if (ds.five) fiveSide = ds.five;
    else if (ds.drive) { openDrives.has(ds.drive) ? openDrives.delete(ds.drive) : openDrives.add(ds.drive); }
    else return;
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
    if (c.homeAway === 'home' && near(rawColor(away), rawColor(home))) return '#f2f2f2';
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
    let h = header() + tabsBar(tabs, tab, 'data-gtab');
    if (tab === 'gamecast') h += gamecast();
    if (tab === 'box') h += boxScore();
    if (tab === 'plays') h += plays();
    if (tab === 'stats') h += teamStats(false);
    if (tab === 'matchup') h += matchup();
    h += `<div class="updated">Updated ${time(new Date())}</div>`;
    const y = el.scrollTop; el.innerHTML = h; el.scrollTop = y;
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
      <div class="gtop">${backBtn}</div>
      ${d.header.gameNote ? `<div class="gh-note">${esc(d.header.gameNote)}</div>` : ''}
      <div class="gh">${logo(away)}${score(away, home)}${mid}${score(home, away, true)}${logo(home)}</div>${under}</div>`;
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
    let h = lineScore();
    const c = comp(), sit = c.situation;
    // what's happening now
    const lastPlay = (d.plays && d.plays.length) ? d.plays[d.plays.length - 1] : null;
    if (s.live) {
      let now = '';
      if (isFootball && sit) now = `<div class="big">${esc(sit.downDistanceText || '')}</div>`;
      if (isMLB && sit) {
        const bases = `<svg viewBox="0 0 60 44" class="bases"><rect x="24" y="2" width="12" height="12" transform="rotate(45 30 8)" class="${sit.onSecond ? 'on' : ''}"/><rect x="42" y="20" width="12" height="12" transform="rotate(45 48 26)" class="${sit.onFirst ? 'on' : ''}"/><rect x="6" y="20" width="12" height="12" transform="rotate(45 12 26)" class="${sit.onThird ? 'on' : ''}"/></svg>`;
        now = `<div class="mlbnow">${bases}<div><div class="big">${sit.balls ?? 0}-${sit.strikes ?? 0}</div><div class="ts">${sit.outs ?? 0} out${sit.outs === 1 ? '' : 's'}</div></div></div>`;
        const who = (p, label) => p && p.athlete ? `<div class="who" data-player="${esc(p.athlete.id)}" data-league="${lg.key}">${imgTag(p.athlete.headshot ? p.athlete.headshot.href || p.athlete.headshot : headshot(lg, p.athlete.id))}<div><small>${label}</small><div>${esc(p.athlete.displayName || p.athlete.shortName)}</div><small>${esc(p.summary || '')}</small></div></div>` : '';
        now += `<div class="matchup2">${who(sit.batter, 'At bat')}${who(sit.pitcher, 'Pitching')}</div>`;
      }
      const lp = (c.situation && c.situation.lastPlay && c.situation.lastPlay.text) || (lastPlay && lastPlay.text) || '';
      h += `<div class="card"><h3>Now</h3>${now}${lp ? `<div class="lastplay">${esc(lp)}</div>` : ''}</div>`;
    }
    if (isHoops) h += shotChart();
    if (isFootball) h += footballDrives(true);
    h += probChart();
    h += leaders(false);
    if (isFootball || isMLB) h += scoring();
    h += teamStats(true);
    h += gameInfo();
    return h;
  }

  /* ---------- win probability + game flow (SVG) ---------- */
  function probChart() {
    const wp = d.winprobability || [];
    const plays = d.plays || [];
    const canFlow = (isHoops || isFootball) && plays.some(p => p.homeScore != null);
    if (!wp.length && !canFlow) return '';
    if (!wp.length) chart = 'flow';
    const away = side('away'), home = side('home');
    const W = 340, H = 150, ca = teamColor(away), chh = teamColor(home);
    let body = '', head = '';
    if (chart === 'wp' && wp.length) {
      const pts = wp.map((p, i) => [i / Math.max(1, wp.length - 1) * W, H - p.homeWinPercentage * H]);
      const line = pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ');
      const last = wp[wp.length - 1].homeWinPercentage;
      head = `<div class="srow" style="border:0"><span>${esc(away.team.abbreviation)} ${(100 - last * 100).toFixed(1)}%</span><em>Win probability</em><span>${esc(home.team.abbreviation)} ${(last * 100).toFixed(1)}%</span></div>`;
      body = `<polygon points="0,${H / 2} ${line} ${W},${H / 2}" fill="${chh}" opacity=".25" clip-path="url(#top)"/>
        <polygon points="0,${H / 2} ${line} ${W},${H / 2}" fill="${ca}" opacity=".25" clip-path="url(#bot)"/>
        <polyline points="${line}" fill="none" stroke="#f2f2f2" stroke-width="1.5"/>
        <defs><clipPath id="top"><rect x="0" y="0" width="${W}" height="${H / 2}"/></clipPath><clipPath id="bot"><rect x="0" y="${H / 2}" width="${W}" height="${H / 2}"/></clipPath></defs>
        <line x1="0" x2="${W}" y1="${H / 2}" y2="${H / 2}" stroke="#444" stroke-dasharray="2 3"/>
        <text x="2" y="12" class="axl">${esc(home.team.abbreviation)}</text><text x="2" y="${H - 4}" class="axl">${esc(away.team.abbreviation)}</text>`;
    } else {
      const sp = plays.filter(p => p.homeScore != null);
      const max = Math.max(1, ...sp.map(p => Math.max(p.homeScore, p.awayScore)));
      const pl = k => sp.map((p, i) => `${(i / Math.max(1, sp.length - 1) * W).toFixed(1)},${(H - p[k] / max * H).toFixed(1)}`).join(' ');
      let changes = 0, lead = 0;
      sp.forEach(p => { const l = Math.sign(p.homeScore - p.awayScore); if (l && lead && l !== lead) changes++; if (l) lead = l; });
      head = `<div class="srow" style="border:0"><span style="color:${ca}">${esc(away.team.abbreviation)} ${esc(away.score)}</span><em>${changes} lead changes</em><span style="color:${chh}">${esc(home.team.abbreviation)} ${esc(home.score)}</span></div>`;
      body = `<polyline points="${pl('awayScore')}" fill="none" stroke="${ca}" stroke-width="2"/><polyline points="${pl('homeScore')}" fill="none" stroke="${chh}" stroke-width="2"/>`;
    }
    const toggle = canFlow && wp.length ? seg2([['wp', 'Win Probability'], ['flow', 'Game Flow']], chart, 'data-chart') : '';
    return `<div class="card"><h3>Probabilities &amp; game flow</h3>${toggle}${head}<svg viewBox="0 0 ${W} ${H}" class="chart">${body}</svg></div>`;
  }

  /* ---------- basketball shot chart ---------- */
  function shotChart() {
    const shots = (d.plays || []).filter(p => p.shootingPlay && p.coordinate && p.coordinate.x > -1000 && !/free throw/i.test(p.type && p.type.text || ''));
    if (!shots.length) return '';
    const away = side('away'), home = side('home');
    const college = lg.key === 'cbb', r3 = college ? 22.15 : 23.75, lane = college ? 12 : 16;
    const periods = [...new Set(shots.map(p => p.period.number))];
    const vis = shots.filter(p => (shotTeam === 'all' || p.team.id === (shotTeam === 'away' ? away.team.id : home.team.id)) && (shotPeriod === 'all' || String(p.period.number) === shotPeriod));
    const dot = p => {
      const isAway = p.team.id === away.team.id, x = p.coordinate.x, y = p.coordinate.y;
      const cx = isAway ? 5.25 + y : 94 - 5.25 - y, cy = isAway ? x : 50 - x;
      const col = teamColor(isAway ? away : home);
      return p.scoringPlay ? `<circle cx="${cx}" cy="${cy}" r=".9" fill="${col}" stroke="#fff" stroke-width=".25"/>` : `<circle cx="${cx}" cy="${cy}" r=".75" fill="none" stroke="${col}" stroke-width=".45"/>`;
    };
    const end = (bx, flip) => {
      const s = flip ? -1 : 1, x0 = flip ? 94 : 0;
      return `<rect x="${flip ? 94 - 19 : 0}" y="${25 - lane / 2}" width="19" height="${lane}" class="cl"/>
        <circle cx="${x0 + s * 19}" cy="25" r="6" class="cl"/>
        <path d="M ${x0} ${25 - (college ? 21.65 : 22)} L ${x0 + s * 14} ${25 - (college ? 21.65 : 22)} A ${r3} ${r3} 0 0 ${flip ? 0 : 1} ${x0 + s * 14} ${25 + (college ? 21.65 : 22)} L ${x0} ${25 + (college ? 21.65 : 22)}" class="cl"/>
        <circle cx="${x0 + s * 5.25}" cy="25" r=".75" class="cl"/>`;
    };
    const pchips = [['all', 'All']].concat(periods.map(n => [String(n), n <= (college ? 2 : 4) ? (college ? ['1st', '2nd'][n - 1] : `Q${n}`) : 'OT']));
    const made = t => vis.filter(p => p.team.id === t.team.id && p.scoringPlay).length, att = t => vis.filter(p => p.team.id === t.team.id).length;
    return `<div class="card"><h3>Shot chart</h3>
      ${chips([['all', 'Both'], ['away', esc(away.team.abbreviation)], ['home', esc(home.team.abbreviation)]], shotTeam, 'data-shot')}
      ${chips(pchips, shotPeriod, 'data-shotper')}
      <svg viewBox="0 0 94 50" class="court"><rect x="0" y="0" width="94" height="50" class="cl"/><line x1="47" y1="0" x2="47" y2="50" class="cl"/><circle cx="47" cy="25" r="6" class="cl"/>${end(0, false)}${end(0, true)}${vis.map(dot).join('')}</svg>
      <div class="srow wide" style="border:0"><span>${esc(away.team.abbreviation)} ${made(away)}-${att(away)}</span><em>● made · ○ missed</em><span>${made(home)}-${att(home)} ${esc(home.team.abbreviation)}</span></div></div>`;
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
    return rows ? `<div class="card"><h3>${season ? 'Season leaders' : 'Game leaders'}</h3>${rows}</div>` : '';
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
