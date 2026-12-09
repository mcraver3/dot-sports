/* dot sports — college brackets (College Football Playoff, NCAA men's tournament).
   Shown in the Standings tab only once the bracket is out (real teams in the first round). */
'use strict';

async function loadBracket(lg) {
  if (lg.key === 'cfb') return loadCFP(lg);
  if (lg.key === 'cbb') return loadNCAA(lg);
  return null;
}

/* ---------- College Football Playoff (12 teams) ---------- */
async function loadCFP(lg) {
  const [sb, rk] = await Promise.all([
    api(`${API}/${lg.path}/scoreboard?seasontype=3&week=1&groups=80&limit=300`),
    api(`${API}/${lg.path}/rankings`).catch(() => null)]);
  const games = (sb.events || []).filter(e => /College Football Playoff/i.test(note(e)));
  const r1 = games.filter(e => /First Round/i.test(note(e)));
  if (r1.length < 4 || r1.some(e => e.competitions[0].competitors.every(c => isTBDTeam(c)))) return null;
  const seeds = {};
  const sr = rk && (rk.rankings || []).find(r => /Seed/i.test(r.name));
  if (sr) sr.ranks.forEach(r => { seeds[r.team.id] = r.current; });
  const seedOf = c => seeds[c.team.id] || (c.curatedRank && c.curatedRank.current < 99 ? c.curatedRank.current : null);
  const byRound = re => games.filter(e => re.test(note(e)));
  const place = (list, n, slotOf) => {
    const out = Array(n).fill(null), rest = [];
    for (const e of list) { const k = slotOf(e); if (k != null && out[k] == null) out[k] = e; else rest.push(e); }
    for (const e of rest) { const i = out.indexOf(null); if (i >= 0) out[i] = e; }
    return out;
  };
  const seedsIn = e => e.competitions[0].competitors.map(seedOf).filter(Boolean);
  const R1 = { 8: 0, 9: 0, 5: 1, 12: 1, 6: 2, 11: 2, 7: 3, 10: 3 }, QF = { 1: 0, 4: 1, 3: 2, 2: 3 };
  const r1p = place(r1, 4, e => { const s = seedsIn(e).find(x => x in R1); return s ? R1[s] : null; });
  const qf = place(byRound(/Quarterfinal/i), 4, e => { const s = seedsIn(e).find(x => x in QF); return s ? QF[s] : null; });
  const half = e => { const s = seedsIn(e); if (s.some(x => [1, 4, 5, 8, 9, 12].includes(x))) return 0; if (s.some(x => [2, 3, 6, 7, 10, 11].includes(x))) return 1; return null; };
  const sf = place(byRound(/Semifinal/i), 2, half);
  const ch = place(byRound(/National Championship/i), 1, () => 0);
  return {
    title: 'College Football Playoff',
    pages: [{ key: 'cfp', name: 'Bracket', cols: [['First Round', r1p], ['Quarterfinals', qf], ['Semifinals', sf], ['Championship', ch]] }],
    seedOf, lg, short: e => note(e).replace(/College Football Playoff\s*/i, '').replace(/^(First Round Game|Quarterfinal|Semifinal)\s*(at the\s*)?/i, '').replace(/Presented by.*$/i, '').trim(),
  };
}

/* ---------- NCAA men's tournament (68 teams) ---------- */
async function loadNCAA(lg) {
  const now = new Date();
  const year = new URLSearchParams(location.search).get('bracketYear') || (now.getMonth() >= 7 ? now.getFullYear() + 1 : now.getFullYear());
  const sb = await api(`${API}/${lg.path}/scoreboard?dates=${year}&seasontype=3&groups=100&limit=300`);
  const games = (sb.events || []).filter(e => /Men's Basketball Championship/i.test(note(e)));
  const first = games.filter(e => /Region - 1st Round/i.test(note(e)));
  if (first.length < 32 || first.filter(e => !e.competitions[0].competitors.some(isTBDTeam)).length < 16) return null;   // not released yet
  const seedOf = c => c.curatedRank && c.curatedRank.current < 99 ? c.curatedRank.current : null;
  const ORDER = [1, 16, 8, 9, 5, 12, 4, 13, 6, 11, 3, 14, 7, 10, 2, 15];
  const place = (list, n, r) => {
    const out = Array(n).fill(null), rest = [];
    for (const e of list) {
      const s = e.competitions[0].competitors.map(seedOf).find(x => x && x <= 16);
      const k = s ? Math.floor(ORDER.indexOf(s) / 2 ** r) : null;
      if (k != null && k >= 0 && out[k] == null) out[k] = e; else rest.push(e);
    }
    for (const e of rest) { const i = out.indexOf(null); if (i >= 0) out[i] = e; }
    return out;
  };
  const regions = [...new Set(games.map(e => (note(e).match(/- (\w+) Region -/) || [])[1]).filter(Boolean))];
  const pref = ['East', 'South', 'West', 'Midwest'];
  regions.sort((a, b) => (pref.indexOf(a) + 99) % 99 - (pref.indexOf(b) + 99) % 99);
  const pages = [];
  const ff4 = games.filter(e => /First Four/i.test(note(e)));
  if (ff4.length) pages.push({ key: 'first4', name: 'First Four', cols: [['First Four', ff4]] });
  for (const rg of regions) {
    const inR = re => games.filter(e => note(e).includes(`${rg} Region`) && re.test(note(e)));
    pages.push({ key: rg, name: rg, cols: [
      ['1st Round', place(inR(/1st Round/), 8, 1)], ['2nd Round', place(inR(/2nd Round/), 4, 2)],
      ['Sweet 16', place(inR(/Sweet 16/), 2, 3)], ['Elite 8', place(inR(/Elite 8/), 1, 4)]] });
  }
  pages.push({ key: 'final4', name: 'Final Four', cols: [
    ['Final Four', games.filter(e => /Final Four/i.test(note(e)))], ['Championship', games.filter(e => /National Championship/i.test(note(e)))]] });
  return { title: "NCAA Tournament", pages, seedOf, lg, short: () => '' };
}

function note(e) { const n = e.competitions[0].notes; return (n && n[0] && n[0].headline) || ''; }
function isTBDTeam(c) { return !c || !c.team || c.team.abbreviation === 'TBD' || c.team.displayName === 'TBD'; }

/* ---------- drawing (ESPN-style: round columns you swipe across) ---------- */
function bracketHTML(b, pageKey) {
  const page = b.pages.find(p => p.key === pageKey) || b.pages.find(p => p.key !== 'first4') || b.pages[0];
  const tabs = b.pages.length > 1 ? `<div class="pillrow">${b.pages.map(p => `<button class="pill${p.key === page.key ? ' on' : ''}" data-bpage="${p.key}">${esc(p.name)}</button>`).join('')}</div>` : '';
  const slots = Math.max(...page.cols.map(c => c[1].length), 1);
  const cols = page.cols.map(([name, list], ci) => `
    <div class="bcol${ci === page.cols.length - 1 ? ' last' : ''}"><div class="bh">${esc(name)}</div>
      <div class="bms" style="height:${slots * 124}px">${list.map(e => matchupHTML(e, b)).join('')}</div></div>`).join('');
  return `<div class="section">${esc(b.title)}</div>${tabs}<div class="bk">${cols}</div>`;
}

function matchupHTML(e, b) {
  if (!e) return `<div class="mu empty"><div class="mrow"><span class="ms"></span><span class="mn">TBD</span></div><div class="mrow"><span class="ms"></span><span class="mn">TBD</span></div></div>`;
  const c = e.competitions[0], st = c.status.type, d = new Date(e.date);
  const cs = c.competitors.slice().sort((x, y) => (b.seedOf(x) || 99) - (b.seedOf(y) || 99));
  const tv = c.broadcasts && c.broadcasts[0] && c.broadcasts[0].names ? c.broadcasts[0].names[0] : '';
  const head = st.state === 'pre' ? `${DOW[d.getDay()]}, ${d.getMonth() + 1}/${d.getDate()}${e.timeValid === false ? '' : ' · ' + time(d)}${tv ? ' · ' + esc(tv) : ''}`
    : st.state === 'in' ? `<b class="lv">${esc(st.shortDetail)}</b>` : esc(st.shortDetail) + ` · ${d.getMonth() + 1}/${d.getDate()}`;
  const row = x => {
    if (isTBDTeam(x)) return `<div class="mrow tbd"><span class="ms"></span><span class="mn">TBD</span></div>`;
    const lose = st.state === 'post' && x.winner === false;
    return `<div class="mrow${lose ? ' lose' : ''}"><span class="ms">${b.seedOf(x) || ''}</span>${imgTag(logoOf(x.team), 'xs')}<span class="mn">${esc(x.team.shortDisplayName || x.team.location || x.team.abbreviation)}${isFav(b.lg.key, x.team.id) ? '<i class="star">★</i>' : ''}</span><span class="msc">${st.state === 'pre' ? '' : esc(scoreVal(x.score))}</span></div>`;
  };
  const sub = b.short(e);
  return `<div class="mu" data-game="${esc(e.id)}" data-league="${b.lg.key}"><div class="mh">${sub ? esc(sub) + '<br>' : ''}${head}</div>${row(cs[0])}${row(cs[1])}</div>`;
}
