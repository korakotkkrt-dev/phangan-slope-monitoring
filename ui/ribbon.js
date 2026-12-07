(function(){
function boot(){
  if (typeof STATIONS === 'undefined' || typeof applyPage !== 'function' || typeof navGroup === 'undefined' || typeof stationBtns === 'undefined') return false;
  const app = document.getElementById('app');
  if (!app || app.style.display === 'none') return false;
  if (document.getElementById('rb')) return true;
  init();
  return true;
}
let tries = 0;
(function wait(){ if (boot() || ++tries > 200) return; setTimeout(wait, 100); })();

function el(tag, cls, txt){ const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
function init(){
  let dataOn = false, G = null;
  const app = document.getElementById('app');
  const pageData = el('div'); pageData.id = 'page-data';
  app.insertBefore(pageData, document.getElementById('charts'));
  const hn = document.querySelector('header .note');
  if (hn){ const d = el('details', 'rb-about'); d.appendChild(el('summary', null, 'About this data: stations, sensors, coverage')); hn.parentNode.insertBefore(d, hn); d.appendChild(hn); }
  const rb = el('div'); rb.id = 'rb';
  const top = el('div', 'rb-top');
  const tabsEl = el('div', 'rb-tabs');
  const msg = el('div', 'rb-msg', '');
  const helpBtn = el('button', 'rb-help-btn', '? Help'); helpBtn.type = 'button'; helpBtn.title = 'a one-minute guide to this page';
  top.append(tabsEl, msg, helpBtn);
  rb.appendChild(top);
  app.insertBefore(rb, app.firstChild);

  let msgT = null;
  function say(t, kind){ msg.textContent = t; msg.className = 'rb-msg ' + (kind || ''); clearTimeout(msgT); msgT = setTimeout(() => { msg.textContent = chartLabel(); msg.className = 'rb-msg'; }, 4500); }

  let hoverChart = null;
  document.addEventListener('pointerover', e => { const c = e.target.closest && e.target.closest('.chart'); if (c && c.offsetParent !== null){ hoverChart = c; if (!msgT) msg.textContent = chartLabel(); } });
  function visibleCharts(){ return [...document.querySelectorAll('#charts .chart')].filter(c => c.offsetParent !== null); }
  function activeChart(){
    if (hoverChart && hoverChart.offsetParent !== null) return hoverChart;
    const v = visibleCharts();
    return v.find(c => { const r = c.getBoundingClientRect(); return r.bottom > 140 && r.top < innerHeight; }) || v[0] || null;
  }
  function chartLabel(){ const c = activeChart(); const h = c && c.querySelector('h3'); const n = h && h.firstChild ? h.firstChild.textContent.trim() : ''; return n ? 'tools apply to: ' + n : ''; }
  function ensureCharts(){ if (dataOn || activePage === 'overview'){ dataOff(); activePage = 'readings'; applyPage(); } }
  // filter / splice only exist on the tilt chart (the rain chart has neither), so they go there instead of "the first chart on the page"
  function toolChart(text){
    if (/^(filter|splice)/.test(text)){
      const w = document.getElementById('chart-' + activeStation + '-pair-tilt');
      if (w && w.offsetParent !== null){ if (w._build && w.classList.contains('chart-placeholder')){ try { w._build(); } catch(e){} } return document.getElementById('chart-' + activeStation + '-pair-tilt') || w; }
    }
    return activeChart();
  }
  function chartTool(text){
    ensureCharts();
    if (!activeChart()) return say('open a chart page first', 'bad');
    const find = () => { const w = toolChart(text); return w && [...w.querySelectorAll('button')].find(x => x.textContent.trim().toLowerCase().indexOf(text) === 0); };
    const go = () => { const b = find(); if (!b) return say('this chart has no "' + text + '" tool - point at another chart', 'bad'); b.click(); };
    if (find()) return go();
    const w0 = toolChart(text) || activeChart();
    if (w0.querySelector('.chart-tool-btn') && !/trendline|draw|measure/.test(text)) return go();
    w0.scrollIntoView({ block: 'center' });
    say('building the chart...', 'ok');
    let n = 0;
    const iv = setInterval(() => { if (find() || ++n > 40){ clearInterval(iv); go(); } }, 150);
  }

  rb.addEventListener('click', e => { if (e.target.closest('button') && !e.target.closest('.rb-tab')) document.querySelectorAll('.cf-popover.show').forEach(p => p.classList.remove('show')); }, true);
  const bodies = {};
  function body(name){ const b = el('div', 'rb-body'); bodies[name] = b; rb.appendChild(b); return b; }
  function grp(parent, label, when){ const g = el('div', 'rb-grp'); g.dataset.when = when || 'any'; const r = el('div', 'rb-row'); g.append(r, el('div', 'rb-lbl', label)); parent.appendChild(g); return r; }
  function refreshGroups(){
    rb.querySelectorAll('.rb-grp').forEach(g => {
      const w = g.dataset.when, r = g.firstChild;
      let show = true;
      if (w === 'charts') show = !dataOn && activePage !== 'overview';
      else if (w === 'nonempty') show = r.querySelector('button') !== null;
      g.style.display = show ? '' : 'none';
    });
  }
  function btn(row, ico, label, fn, tip){ const b = el('button', 'rb-btn'); b.type = 'button'; b.append(el('span', null, label)); if (tip) b.title = tip; b.onclick = fn; row.appendChild(b); return b; }

  const TABS = ['Home', 'Data', 'Clean', 'Analyze', 'Export'];
  let tab = 'Home';
  function showTab(t){
    tab = t;
    if (G && t !== 'Data') G.colsPop.classList.remove('show');
    [...tabsEl.children].forEach(b => b.classList.toggle('on', b.dataset.t === t));
    Object.keys(bodies).forEach(k => bodies[k].classList.toggle('on', k === t));
    refreshGroups();
    if (t === 'Data') dataOn || dataShow(); else if (dataOn && t !== 'Data' && t !== 'Export') { /* keep data page while browsing other ribbon tabs */ }
  }
  const TAB_LABEL = { Home: 'หน้าหลัก', Data: 'ข้อมูล', Clean: 'กรอง / ซ่อม', Analyze: 'วิเคราะห์', Export: 'ส่งออก' };
  TABS.forEach(t => { const b = el('button', 'rb-tab', TAB_LABEL[t] || t); b.type = 'button'; b.dataset.t = t; b.onclick = () => showTab(t); tabsEl.appendChild(b); });

  const homeB = body('Home'), datB = body('Data'), clnB = body('Clean'), anaB = body('Analyze'), expB = body('Export');

  const gPage = grp(homeB, 'เลือกหน้า');
  const pageButtons = {};
  [['overview', 'ค่าปัจจุบัน', 'status of every sensor right now'], ['readings', 'Monitoring', 'a chart of every channel over time'], ['analysis', 'โมเดลวิเคราะห์', 'rain envelope, tilt rate and compare charts']].forEach(([p, l, tip]) => {
    pageButtons[p] = btn(gPage, '', l, () => { dataOff(); activePage = p; applyPage(); syncOn(); showTab('Home'); }, tip);
  });
  pageButtons.data = btn(gPage, '', 'Data table', () => { dataShow(); showTab('Data'); }, 'every channel as a table you can sort, filter and copy to Excel');

  const gSt = grp(homeB, 'สถานี');
  stationBtns.forEach(b => gSt.appendChild(b));
  const gShow = grp(homeB, 'เลือกกราฟ', 'nonempty');
  gShow.append(readingsToggleWrap, categoryTabWrap);
  const gTime = grp(homeB, 'ช่วงเวลา', 'charts');
  gTime.append(back, btn6h, btn24h, home);
  const gSet = grp(homeB, 'Settings');
  gSet.appendChild(settingsBtn);
  const syncBtns = [...navGroup.querySelectorAll('.sync-btn')];
  syncBtns.filter(b => b.textContent.trim() === 'sync').forEach(b => gSet.appendChild(b));

  buildData(datB);

  const gFilter = grp(clnB, 'Hide bad readings');
  btn(gFilter, '', 'Filter', () => chartTool('filter'), 'hide readings flagged as sensor faults, or values outside a min / max - opens on the tilt chart of the selected station');
  btn(gFilter, '', 'Channels', () => chartTool('show'), 'choose which channels are drawn on the chart you point at');
  const gAlign = grp(clnB, 'Sensor swap');
  btn(gAlign, '', 'Shift / Splice', () => chartTool('splice'), 'shift a channel at a step (sensor swap, reinstall, visit) so the line continues; the original data stays visible as a faint dashed line. Offers the sudden steps it finds on the raw samples (view only, the data is not changed)');
  const gGap = grp(clnB, 'Missing data');
  const gl1 = el('label', 'rb-ctl'); const gcb = document.createElement('input'); gcb.type = 'checkbox'; gcb.checked = !!gapCfg.on;
  gl1.append(gcb, document.createTextNode(' red hatched band where there is no data'));
  const gl2 = el('label', 'rb-ctl', 'gap of at least '); const gsel = el('select');
  [10, 30, 60, 120, 360].forEach(m => gsel.add(new Option(m < 60 ? m + ' min' : (m / 60) + ' h', m))); gsel.value = gapCfg.minMin; gl2.appendChild(gsel);
  const gapRedraw = () => { saveGapCfg(); charts.forEach(c => { try { c.u.redraw(); } catch(e){} }); };
  gcb.onchange = () => { gapCfg.on = gcb.checked; gapRedraw(); };
  gsel.onchange = () => { gapCfg.minMin = +gsel.value; gapRedraw(); };
  gGap.append(gl1, gl2);
  const gNote = grp(clnB, 'Notes and names');
  syncBtns.filter(b => b.textContent.trim() !== 'sync').forEach(b => gNote.appendChild(b));
  const gUndo = grp(clnB, 'Undo', 'charts');
  btn(gUndo, '', 'Undo zoom', () => back.click(), 'go back one zoom step (Backspace)');

  const gFit = grp(anaB, 'Fit a line');
  btn(gFit, '', 'Trendline', () => chartTool('trendline'), 'straight line through the window you are looking at (zoom first)');
  btn(gFit, '', 'Draw & fit', () => chartTool('draw'), 'click two points on the chart; the nearest series is fitted');
  btn(gFit, '', 'Measure rate', () => chartTool('measure'), 'rate of change in degrees per hour over the zoomed window');
  const gSlide = grp(anaB, 'Slide method');
  btn(gSlide, '', 'Auto trend lines', () => { if (window.PSWTrendsUI) PSWTrendsUI.open(); }, 'step-corrected daily tilt with trend lines for every stretch, speed classes, a table, and its own Filter and Shift - the same analysis as the slides');
  const gRel = grp(anaB, 'Tilt view');
  const rl = el('label', 'rb-ctl'); const rcb = document.createElement('input'); rcb.type = 'checkbox'; rcb.checked = !!REL_MODE;
  rl.title = 'show every tilt channel the way the slides do: minus its own baseline (mean of the first 3 days from 27 Jun) and with the visit / reset / fault steps removed, so small movements are visible without rescaling. Do not also splice the same steps by hand';
  rl.append(rcb, document.createTextNode(' zeroed, steps removed (like the slides)')); rcb.onchange = () => setRelMode(rcb.checked); gRel.appendChild(rl);
  const gCh = grp(anaB, 'Chart');
  btn(gCh, '', 'Chart height', () => chartTool('size'), 'make the chart under the mouse taller or shorter');

  const gShare = grp(expB, 'Chart');
  btn(gShare, '', 'Save as image', () => chartTool('png'), 'save the chart you point at as a PNG');
  const gTbl = grp(expB, 'Data table');
  btn(gTbl, '', 'Copy cells', () => { dataShow(); showTab('Export'); G.copy(); }, 'copy the selected cells so you can paste them into Excel');
  btn(gTbl, '', 'Download CSV', () => { dataShow(); showTab('Export'); G.csv(); }, 'download the rows shown in the data table');

  function syncOn(){ Object.keys(pageButtons).forEach(p => pageButtons[p].classList.toggle('on', p === 'data' ? dataOn : (!dataOn && p === activePage))); }

  const _ap = applyPage;
  applyPage = function(){ if (dataOn) dataOff(); _ap(); syncOn(); refreshGroups(); };
  const _as = applyStation;
  applyStation = function(){ _as(); if (dataOn) G.rebuild(); };

  function dataShow(){
    dataOn = true;
    ['page-overview', 'hint-overview', 'hint-readings', 'hint-analysis', 'charts'].forEach(id => { const e = document.getElementById(id); if (e) e.dataset.hiddenByGrid = e.style.display || '_', e.style.display = 'none'; });
    pageData.style.display = 'block';
    G.rebuild(); syncOn(); refreshGroups();
    msg.textContent = 'click a cell, shift-click to extend, Ctrl+C to copy';
  }
  function dataOff(){
    if (!dataOn) return;
    dataOn = false;
    if (G) G.colsPop.classList.remove('show');
    pageData.style.display = 'none';
    refreshGroups();
    ['page-overview', 'hint-overview', 'hint-readings', 'hint-analysis', 'charts'].forEach(id => { const e = document.getElementById(id); if (e) e.style.display = ''; });
    syncOn();
  }
  const closeCols = () => G.colsPop.classList.remove('show');
  document.addEventListener('mousedown', e => { if (!e.target.closest('.gd-cols') && !e.target.closest('[data-colsbtn]')) closeCols(); });

  function buildData(dat){
    const ICT = 25200;
    const st = () => STATIONS.find(s => s.id === activeStation);
    const S = { res: 3600, days: 7, cols: [], sortC: null, sortD: 1, filt: false, flt: {}, a: null, f: null, rows: 0, view: null, vals: null, tms: null, names: [], fault: null };
    const RES = [['1 min', 60], ['10 min', 600], ['1 hour', 3600], ['6 hours', 21600], ['1 day', 86400]];
    const RNG = [['last 24 h', 1], ['last 3 days', 3], ['last 7 days', 7], ['last 30 days', 30], ['all data', 0]];

    const gView = grp(dat, 'Rows');
    const c1 = el('label', 'rb-ctl', 'every '); const sRes = el('select'); RES.forEach(r => sRes.add(new Option(r[0], r[1]))); sRes.value = 3600; c1.appendChild(sRes);
    const c2 = el('label', 'rb-ctl', 'show '); const sRng = el('select'); RNG.forEach(r => sRng.add(new Option(r[0], r[1]))); sRng.value = 7; c2.appendChild(sRng);
    gView.append(c1, c2);
    sRes.onchange = () => { S.res = +sRes.value; rebuild(); };
    sRng.onchange = () => { S.days = +sRng.value; rebuild(); };
    const gCols = grp(dat, 'Columns');
    const bCols = btn(gCols, '', 'Pick columns', () => togglePop(bCols), 'choose which channels are columns'); bCols.dataset.colsbtn = '1';
    const gRows = grp(dat, 'Sort and filter');
    const bFilt = btn(gRows, '', 'Filter rows', () => { S.filt = !S.filt; bFilt.classList.toggle('on', S.filt); draw(true); }, 'show a min / max box under each column heading');
    btn(gRows, '', 'Clear sort', () => { S.sortC = null; makeView(); draw(true); }, 'back to time order');
    const gClip = grp(dat, 'Take it out');
    btn(gClip, '', 'Copy', () => copy(), 'copy the selected cells (tab separated, paste into Excel). Ctrl+C also works');
    btn(gClip, '', 'CSV', () => csv(), 'download the rows shown as a CSV file');

    const wrap = el('div', 'gd-wrap');
    const scroll = el('div', 'gd-scroll'); scroll.tabIndex = 0;
    const inner = el('div', 'gd-inner');
    const hrow = el('div', 'gd-hrow'); const frow = el('div', 'gd-frow');
    const rowsEl = el('div');
    inner.append(hrow, frow, rowsEl);
    scroll.appendChild(inner);
    const stat = el('div', 'gd-stat', '');
    wrap.append(scroll, stat);
    pageData.appendChild(wrap);
    const pop = el('div', 'gd-cols'); document.body.appendChild(pop);

    function togglePop(b){
      if (pop.classList.contains('show')) { pop.classList.remove('show'); return; }
      pop.innerHTML = '';
      const s = st();
      const groups = (s.groups || []).map(g => [g[1], g[2].filter(n => s.CH[n])]);
      groups.push(['Rainfall', ['rain_mm']]);
      groups.forEach(([title, names]) => {
        if (!names.length) return;
        pop.appendChild(el('h4', null, title));
        names.forEach(n => { const l = el('label'); const cb = el('input'); cb.type = 'checkbox'; cb.checked = S.cols.indexOf(n) >= 0; cb.onchange = () => { if (cb.checked) S.cols.push(n); else S.cols = S.cols.filter(x => x !== n); rebuild(true); }; l.append(cb, document.createTextNode(n)); pop.appendChild(l); });
      });
      const r = b.getBoundingClientRect(); pop.style.left = Math.max(8, Math.min(innerWidth - 310, r.left)) + 'px'; pop.style.top = (r.bottom + 6) + 'px'; pop.classList.add('show');
    }

    function lb(xs, v, n){ let lo = 0, hi = n; while (lo < hi){ const m = (lo + hi) >> 1; if (xs[m] < v) lo = m + 1; else hi = m; } return lo; }
    function defaults(s){
      const out = []; if (s.CH.rainfall_rate) out.push('rain_mm');
      const tg = (s.groups || []).find(g => g[0] === 'tilt'); if (tg){ const want = ['tilt_5', 'tilt_6', 'tilt_7']; const names = tg[2].filter(n => s.CH[n]); names.sort((a, b) => (want.indexOf(a) < 0 ? 9 : want.indexOf(a)) - (want.indexOf(b) < 0 ? 9 : want.indexOf(b))); names.slice(0, 5).forEach(n => out.push(n)); }
      const sg = (s.groups || []).find(g => g[0] === 'soilm'); if (sg) sg[2].filter(n => s.CH[n]).slice(0, 2).forEach(n => out.push(n));
      return out;
    }
    function rebuild(keepCols){
      const s = st(); if (!s) return;
      if (!keepCols && (!S.cols.length || S.cols.some(n => n !== 'rain_mm' && !s.CH[n]))) S.cols = defaults(s);
      S.cols = S.cols.filter(n => n === 'rain_mm' ? !!s.CH.rainfall_rate : !!s.CH[n]);
      let days = S.days;
      if (S.res === 60 && (days === 0 || days > 14)){ days = 14; say('1-minute rows: showing the last 14 days at most', 'ok'); }
      const xs = s.xs, n = s.n, end = xs[n - 1];
      const t0 = days ? end - days * 86400 : xs[0];
      const i0 = lb(xs, t0, n), res = S.res;
      const b0 = Math.floor((xs[i0] + ICT) / res) * res - ICT, b1 = Math.floor((end + ICT) / res) * res - ICT;
      const M = Math.round((b1 - b0) / res) + 1;
      const names = S.cols.slice(); S.names = names;
      const sums = names.map(() => new Float64Array(M)), cnt = names.map(() => new Int32Array(M)), fl = names.map(() => new Uint8Array(M));
      const src = names.map(nm => nm === 'rain_mm' ? s.CH.rainfall_rate : s.CH[nm]);
      const faultSrc = names.map(nm => (s.FAULT && s.FAULT[nm]) || null);
      for (let i = i0; i < n; i++){
        const k = Math.round((Math.floor((xs[i] + ICT) / res) * res - ICT - b0) / res);
        for (let c = 0; c < names.length; c++){
          const v = src[c][i]; if (v !== v) continue;
          if (names[c] === 'rain_mm'){ if (i === 0) continue; const dt = (xs[i] - xs[i - 1]) / 3600; if (dt > 0 && dt < 1){ sums[c][k] += v * dt; cnt[c][k]++; } }
          else { sums[c][k] += v; cnt[c][k]++; }
          if (faultSrc[c] && faultSrc[c][i]) fl[c][k] = 1;
        }
      }
      S.vals = names.map((nm, c) => { const o = new Float64Array(M); for (let k = 0; k < M; k++) o[k] = cnt[c][k] ? (nm === 'rain_mm' ? sums[c][k] : sums[c][k] / cnt[c][k]) : NaN; return o; });
      S.fault = fl; S.b0 = b0; S.M = M; S.sortC = null; S.a = null; S.f = null; S.flt = {};
      makeView(); draw(true);
    }
    function makeView(){
      const M = S.M; let idx = [];
      for (let k = M - 1; k >= 0; k--){
        let ok = true;
        for (const key in S.flt){ const m = S.flt[key], v = S.vals[+key] && S.vals[+key][k]; if (m.min !== '' && !(v >= +m.min)) { ok = false; break; } if (m.max !== '' && !(v <= +m.max)) { ok = false; break; } }
        if (ok) idx.push(k);
      }
      if (S.sortC !== null){ const c = S.sortC, d = S.sortD, V = S.vals[c]; idx.sort((x, y) => { const p = V[x], q = V[y]; if (p !== p) return 1; if (q !== q) return -1; return d * (p - q); }); }
      S.view = idx; S.rows = idx.length;
    }
    function tfmt(k){
      const t = new Date((S.b0 + k * S.res + ICT) * 1000);
      const p = x => (x < 10 ? '0' : '') + x;
      const day = t.getUTCFullYear() + '-' + p(t.getUTCMonth() + 1) + '-' + p(t.getUTCDate());
      return S.res >= 86400 ? day : day + ' ' + p(t.getUTCHours()) + ':' + p(t.getUTCMinutes());
    }
    function nf(v, nm){ if (v !== v) return ''; const a = Math.abs(v); return nm.indexOf('moisture') >= 0 || nm === 'rain_mm' ? v.toFixed(2) : (a >= 100 ? v.toFixed(1) : v.toFixed(2)); }
    function sel(){ if (!S.a || !S.f) return null; return { r1: Math.min(S.a.p, S.f.p), r2: Math.max(S.a.p, S.f.p), c1: Math.min(S.a.c, S.f.c), c2: Math.max(S.a.c, S.f.c) }; }
    const RH = 25;
    function draw(full){
      if (full){
        hrow.innerHTML = ''; frow.innerHTML = ''; frow.style.display = S.filt ? 'flex' : 'none';
        const t = el('div', 'gd-c gd-t', 'time (ICT)'); t.dataset.sort = 't'; hrow.appendChild(t);
        const ft = el('div', 'gd-c gd-t', ''); frow.appendChild(ft);
        S.names.forEach((nm, c) => {
          const h = el('div', 'gd-c', nm + (S.sortC === c ? (S.sortD > 0 ? ' ▲' : ' ▼') : '')); h.dataset.sort = c; h.title = nm + ' (click to sort, double-click to select the column)'; hrow.appendChild(h);
          const f = el('div', 'gd-c');
          ['min', 'max'].forEach(w => { const i = el('input'); i.placeholder = w; i.value = (S.flt[c] || {})[w] || ''; i.onchange = () => { S.flt[c] = S.flt[c] || { min: '', max: '' }; S.flt[c][w] = i.value; S.a = null; S.f = null; makeView(); draw(true); }; f.appendChild(i); });
          frow.appendChild(f);
        });
        const wpx = 136 + 96 * S.names.length;
        hrow.style.width = wpx + 'px'; frow.style.width = wpx + 'px'; inner.style.width = wpx + 'px';
        inner.style.height = (S.rows * RH + 25 + (S.filt ? 28 : 0)) + 'px';
      }
      const top = S.filt ? 53 : 25;
      const first = Math.max(0, Math.floor(scroll.scrollTop / RH) - 6), cnt = Math.ceil(scroll.clientHeight / RH) + 12;
      const sb = sel(); let h = '';
      for (let p = first; p < Math.min(S.rows, first + cnt); p++){
        const k = S.view[p];
        h += '<div class="gd-row" style="top:' + (top + p * RH) + 'px"><div class="gd-c gd-t" style="background:inherit">' + tfmt(k) + '</div>';
        for (let c = 0; c < S.names.length; c++){
          const v = S.vals[c][k], ins = sb && p >= sb.r1 && p <= sb.r2 && c >= sb.c1 && c <= sb.c2;
          h += '<div class="gd-c' + (ins ? ' sel' : '') + (S.fault[c][k] ? ' flt' : '') + (v !== v ? ' nan' : '') + '" data-p="' + p + '" data-c="' + c + '">' + nf(v, S.names[c]) + '</div>';
        }
        h += '</div>';
      }
      rowsEl.innerHTML = h;
      stats();
    }
    function stats(){
      const sb = sel(); let t = S.rows.toLocaleString() + ' rows x ' + S.names.length + ' columns';
      if (sb){
        let n = 0, sum = 0, mn = Infinity, mx = -Infinity, first = null, last = null;
        for (let p = sb.r1; p <= sb.r2; p++) for (let c = sb.c1; c <= sb.c2; c++){ const v = S.vals[c][S.view[p]]; if (v !== v) continue; n++; sum += v; if (v < mn) mn = v; if (v > mx) mx = v; if (first === null) first = v; last = v; }
        t = n ? '<span>Count <b>' + n + '</b></span><span>Sum <b>' + sum.toFixed(2) + '</b></span><span>Average <b>' + (sum / n).toFixed(2) + '</b></span><span>Min <b>' + mn.toFixed(2) + '</b></span><span>Max <b>' + mx.toFixed(2) + '</b></span><span>Last - first <b>' + (last - first).toFixed(2) + '</b></span>' : '<span>no values in the selection</span>';
        t += '<span>(' + (sb.r2 - sb.r1 + 1) + ' rows x ' + (sb.c2 - sb.c1 + 1) + ' cols)</span>';
      } else t = '<span>' + t + '</span><span>click a cell, shift-click to extend, Ctrl+C to copy, click a heading to sort</span>';
      stat.innerHTML = t;
    }
    function block(){
      const sb = sel(); if (!sb) return null; let lines = [];
      lines.push(['time'].concat(S.names.slice(sb.c1, sb.c2 + 1)).join('\t'));
      for (let p = sb.r1; p <= sb.r2; p++){ const k = S.view[p]; const l = [tfmt(k)]; for (let c = sb.c1; c <= sb.c2; c++){ const v = S.vals[c][k]; l.push(v === v ? String(+v.toFixed(4)) : ''); } lines.push(l.join('\t')); }
      return lines.join('\n');
    }
    function copy(){
      const t = block(); if (!t) return say('select cells first', 'bad');
      const done = () => say('copied ' + (t.split('\n').length - 1) + ' rows - paste into Excel', 'ok');
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, () => fallback());
      else fallback();
      function fallback(){ const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { say('copy was blocked by the browser', 'bad'); } ta.remove(); }
    }
    function csv(){
      const lines = [['time_ict'].concat(S.names).join(',')];
      for (let p = 0; p < S.rows; p++){ const k = S.view[p]; const l = [tfmt(k)]; for (let c = 0; c < S.names.length; c++){ const v = S.vals[c][k]; l.push(v === v ? String(+v.toFixed(5)) : ''); } lines.push(l.join(',')); }
      const blob = new Blob(['﻿' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'phangan_' + activeStation + '_' + S.res + 's.csv'; document.body.appendChild(a); a.click(); a.remove();
      say('CSV with ' + S.rows.toLocaleString() + ' rows downloaded', 'ok');
    }
    scroll.addEventListener('scroll', () => draw(false));
    scroll.addEventListener('click', e => {
      const h = e.target.closest('[data-sort]');
      if (h){ const k = h.dataset.sort; if (k === 't') S.sortC = null; else { const c = +k; if (S.sortC === c) S.sortD = -S.sortD; else { S.sortC = c; S.sortD = 1; } } S.a = null; S.f = null; makeView(); draw(true); return; }
      const td = e.target.closest('[data-p]'); if (!td) return;
      const p = +td.dataset.p, c = +td.dataset.c;
      if (e.shiftKey && S.a) S.f = { p: p, c: c }; else { S.a = { p: p, c: c }; S.f = { p: p, c: c }; }
      draw(false);
    });
    scroll.addEventListener('dblclick', e => { const h = e.target.closest('[data-sort]'); if (h && h.dataset.sort !== 't'){ const c = +h.dataset.sort; S.a = { p: 0, c: c }; S.f = { p: Math.max(0, S.rows - 1), c: c }; draw(false); } });
    scroll.addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c'){ e.preventDefault(); copy(); } });
    new ResizeObserver(() => { if (dataOn) draw(false); }).observe(scroll);
    G = { rebuild: rebuild, copy: copy, csv: csv, colsPop: pop };
  }

  const helpEl = el('div'); helpEl.id = 'rb-help';
  const hbox = el('div', 'rb-help-box');
  hbox.innerHTML = '<h3>Quick start</h3><ol>'
    + '<li><b>See how things are right now</b>: Home, then <i>Overview</i>. Each tile is a live reading; the colored edge is its risk level (green normal, amber watch, red critical).</li>'
    + '<li><b>Look at a sensor over time</b>: Home, then <i>Readings</i>. Drag on a chart to zoom the time, <i>last 24h</i> jumps to recent data, <i>Undo zoom</i> or Backspace goes back.</li>'
    + '<li><b>Get the numbers into Excel</b>: <i>Data</i> tab. Pick the time step and columns, click a cell and shift-click another, then <i>Copy</i> and paste into Excel.</li>'
    + '<li><b>Hide readings you do not trust</b>: <i>Fix data</i> tab, point at a chart, then <i>Filter</i>. The raw data is never changed.</li>'
    + '<li><b>Write down a visit or sensor swap</b>: <i>Fix data</i> tab, then <i>notes</i>.</li>'
    + '</ol><p class="rb-help-tip">Tools in <i>Fix data</i> and <i>Analyze</i> act on the chart under your mouse. The line at the top right says which one.</p>';
  const full = el('details'); full.appendChild(el('summary', null, 'Full reference of the old page hints'));
  ['hint-overview', 'hint-readings', 'hint-analysis'].forEach(id => { const h = document.getElementById(id); if (h){ const c = h.cloneNode(true); c.removeAttribute('id'); c.style.display = 'block'; c.className = 'rb-help-ref'; full.appendChild(c); } });
  const close = el('button', null, 'Close'); close.type = 'button'; close.onclick = () => helpEl.classList.remove('show');
  hbox.append(full, close); helpEl.appendChild(hbox); document.body.appendChild(helpEl);
  helpBtn.onclick = () => helpEl.classList.toggle('show');
  helpEl.addEventListener('click', e => { if (e.target === helpEl) helpEl.classList.remove('show'); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') helpEl.classList.remove('show'); });

  const foldable = n => n.parentElement && n.parentElement.classList.contains('chart') && !/measure-readout|trend-readout|envelope-caption/.test(n.className) && n.textContent.length > 140;
  function foldNotes(){ document.querySelectorAll('#charts .chart > .note').forEach(n => { if (!n.dataset.rbf && foldable(n)){ n.dataset.rbf = '1'; n.classList.add('rb-fold'); } }); }
  new MutationObserver(foldNotes).observe(document.getElementById('charts'), { childList: true, subtree: true });
  document.getElementById('charts').addEventListener('click', e => { const n = e.target.closest('.rb-fold'); if (n) n.classList.toggle('rb-open'); });
  foldNotes();

  showTab('Home');
  syncOn();
  msg.textContent = chartLabel();
}
})();
