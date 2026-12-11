/* Scorebug — Standings tab, Search tab, start-up */
'use strict';

/* ---------------- STANDINGS TAB ---------------- */
function StandingsScreen() {
  const s = stdScreen();
  const el = s.el;
  const st = { lg: LG.cbb, view: null, bpage: null, conf: {} };
  const cache = {};
  el.innerHTML = `<div class="title">Standings</div>
    <div class="utabs lgs">${LEAGUES.filter(l => l.key !== 'ufc').map(l => `<button class="ut" data-slg="${l.key}"><img class="lgl" src="${lgLogo(l)}" alt="" onerror="this.remove()">${l.name}</button>`).join('')}</div>
    <div class="sviews"></div><div class="slist"><div class="spin">LOADING</div></div>`;
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-slg],[data-sv],[data-bpage]'); if (!b) return;
    if (b.dataset.bpage) { st.bpage = b.dataset.bpage; $('.slist', el).innerHTML = bracketHTML(cache[st.lg.key].bracket, st.bpage); return; }
    if (b.dataset.slg) { st.lg = LG[b.dataset.slg]; st.view = st.lg.college ? null : 'table'; st.bpage = null; }
    if (b.dataset.sv) st.view = b.dataset.sv;
    if (b.dataset.bpage) st.bpage = b.dataset.bpage;
    s.refresh();
  });
  // conference picker (college): one conference at a time
  el.addEventListener('change', e => {
    if (!e.target.classList.contains('confsel')) return;
    st.conf[st.lg.key] = e.target.value; s.refresh();
  });

  s.refresh = async () => {
    s.loading = true;
    const lg = st.lg;
    el.querySelectorAll('[data-slg]').forEach(b => b.classList.toggle('on', b.dataset.slg === lg.key));
    try {
      const k = lg.key;
      if (!cache[k]) cache[k] = {};
      if (lg.college && !cache[k].polls) cache[k].polls = await api(`${API}/${lg.path}/rankings`);
      // bracket: only once it's released (checked every 10 min)
      if (lg.college && (cache[k].bracketAt || 0) < Date.now() - 600000) {
        cache[k].bracket = await loadBracket(lg).catch(() => null); cache[k].bracketAt = Date.now();
      }
      if (!st.view) st.view = cache[k].bracket ? 'bracket' : 'poll0';     // bracket first while it's out
      if (st.view === 'bracket' && !cache[k].bracket) st.view = 'poll0';
      if ((!lg.college || st.view === 'table') && !cache[k].table)
        cache[k].table = await api(`https://site.api.espn.com/apis/v2/sports/${lg.path}/standings${k === 'nfl' || k === 'mlb' ? '?level=3' : ''}`);
      if (lg !== st.lg) return;
      const polls = (cache[k].polls && cache[k].polls.rankings) || [];
      const bk = cache[k].bracket ? [['bracket', lg.key === 'cfb' ? 'CFP Bracket' : 'Bracket']] : [];
      $('.sviews', el).innerHTML = lg.college ? `<div class="pillrow">${bk.concat(polls.map((p, i) => ['poll' + i, esc(p.shortName || p.name)])).concat([['table', 'Conferences']]).map(([k, l]) => `<button class="pill${k === st.view ? ' on' : ''}" data-sv="${k}">${l}</button>`).join('')}</div>` : '';
      let h = '';
      if (st.view === 'bracket') h = bracketHTML(cache[k].bracket, st.bpage);
      else if (st.view.startsWith('poll')) h = pollHTML(polls[+st.view.slice(4)], lg);
      else {
        let groups = standingsGroups(cache[k].table);
        // your teams' groups first
        groups.sort((a, b) => (b.entries.some(e => isFav(lg.key, e.team.id)) ? 1 : 0) - (a.entries.some(e => isFav(lg.key, e.team.id)) ? 1 : 0));
        if (lg.college && groups.length) {
          // a dropdown instead of every conference in one long list; starts on your team's conference
          let cur = groups.find(g => g.name === st.conf[k]) || groups[0];
          st.conf[k] = cur.name;
          h = `<div class="confpick"><label class="pill drop on">${esc(cur.name)} <i>▾</i><select class="confsel">${groups.map(g => `<option value="${esc(g.name)}"${g === cur ? ' selected' : ''}>${esc(g.name)}</option>`).join('')}</select></label></div>` + standingsTable(cur, lg);
        } else h = groups.map(g => standingsTable(g, lg)).join('');
      }
      $('.slist', el).innerHTML = h || `<div class="empty">No standings.</div>`;
    } catch (e) { $('.slist', el).innerHTML = `<div class="empty">Offline. Check your connection.</div>`; }
    s.last = Date.now(); s.loading = false;
  };

  function pollHTML(p, lg) {
    if (!p) return '';
    const ranks = p.ranks || [];
    const others = (p.others || []).filter(o => o.points > 0);
    const row = r => {
      const prev = r.previous, mv = prev && prev !== r.current ? (prev > r.current ? `<span class="up">▲${prev - r.current}</span>` : `<span class="dn">▼${r.current - prev}</span>`) : (prev ? '' : '<span class="up">NEW</span>');
      return `<tr class="${isFav(lg.key, r.team.id) ? 'me' : ''}" data-team="${esc(r.team.id)}" data-league="${lg.key}"><td class="rkc">${r.current}</td><td class="nm">${imgTag(logoOf(r.team), 'xs')} ${esc(r.team.location || r.team.nickname)} ${mv}</td><td>${esc(r.recordSummary || '')}</td><td>${r.points ? Math.round(r.points) : ''}${r.firstPlaceVotes ? ` <small>(${r.firstPlaceVotes})</small>` : ''}</td></tr>`;
    };
    return `<div class="section">${esc(p.headline || p.name)}</div><div class="card"><table class="box st"><tr><th>#</th><th class="nm">Team</th><th>Rec</th><th>Pts</th></tr>${ranks.map(row).join('')}</table></div>` +
      (others.length ? `<div class="card info"><h3>Others receiving votes</h3><div class="ts">${others.map(o => `${esc(o.team.location || o.team.nickname)} ${Math.round(o.points)}`).join(', ')}</div></div>` : '');
  }
  return s;
}

/* ---------------- SEARCH TAB ---------------- */
const SLUG2LG = { 'nfl': 'nfl', 'college-football': 'cfb', 'nba': 'nba', 'mens-college-basketball': 'cbb', 'mlb': 'mlb' };
function SearchScreen() {
  const s = stdScreen();
  const el = s.el;
  el.innerHTML = `<div class="title">Search</div>
    <input class="search" type="search" placeholder="Teams and players" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="search">
    <div class="sres"><div class="empty">Search any team or player in your six leagues.</div></div>`;
  const input = $('.search', el);
  let timer = null, seq = 0;
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 300); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { input.blur(); } });
  s.refresh = () => { s.last = Date.now(); };

  async function run() {
    const q = input.value.trim(); const my = ++seq;
    if (q.length < 2) { $('.sres', el).innerHTML = ''; return; }
    try {
      const d = await api(`https://site.web.api.espn.com/apis/search/v2?query=${encodeURIComponent(q)}&limit=20`);
      if (my !== seq) return;
      const items = [];
      for (const r of d.results || []) {
        if (r.type !== 'team' && r.type !== 'player') continue;
        for (const c of r.contents || []) {
          const slug = c.defaultLeagueSlug || (c.link && c.link.web && (c.link.web.match(/espn\.com\/([a-z-]+)\//) || [])[1]);
          const lk = SLUG2LG[slug] || (/mma|ufc/i.test(c.description || '') ? null : null);
          if (!lk) continue;
          const m = (c.uid || '').match(/~(a|t):(\d+)/); if (!m) continue;
          const img = c.image && (c.image.default || c.image.defaultDark) || (c.images && c.images[0] && c.images[0].url) || '';
          items.push({ type: r.type, id: m[2], lk, name: c.displayName, sub: r.type === 'team' ? LG[lk].name : [c.subtitle, LG[lk].name].filter(Boolean).join(' · '), img });
        }
      }
      items.sort((a, b) => (a.type === 'team' ? 0 : 1) - (b.type === 'team' ? 0 : 1));   // teams first
      // college teams: offer both sports
      const out = [];
      for (const it of items) {
        if (out.some(x => x.type === it.type && x.id === it.id && x.lk === it.lk)) continue;
        out.push(it);
        if (it.type === 'team' && LG[it.lk].college) {
          const other = it.lk === 'cbb' ? 'cfb' : 'cbb';
          if (!items.some(x => x.type === 'team' && x.id === it.id && x.lk === other) && !out.some(x => x.type === 'team' && x.id === it.id && x.lk === other)) out.push({ ...it, lk: other, sub: LG[other].name });
        }
      }
      $('.sres', el).innerHTML = out.length ? out.map(it => `<div class="prow" ${it.type === 'team' ? 'data-team' : 'data-player'}="${esc(it.id)}" data-league="${it.lk}">${imgTag(it.img, it.type === 'team' ? 'hs logo' : 'hs')}<span class="pn">${esc(it.name)}<small>${esc(it.sub)}</small></span></div>`).join('') : `<div class="empty">Nothing found.</div>`;
    } catch (e) { $('.sres', el).innerHTML = `<div class="empty">Offline. Check your connection.</div>`; }
  }
  return s;
}

/* ---------------- start ---------------- */
push('home', HomeScreen(), false);
push('scores', ScoresScreen(), false);
push('standings', StandingsScreen(), false);
push('search', SearchScreen(), false);

// No service worker: remove any old one. Freshness comes from the version check in app.js.
if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistrations().then(rs => rs.forEach(r => r.unregister())).catch(() => {});
