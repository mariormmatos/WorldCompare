// ══════════════════════════════════════════════════
// WorldCompare — app.js
// ══════════════════════════════════════════════════

// Persistent state
const LS_KEY = 'wc.state.v2';
const defaults = {
  view: 'compare',
  area: 'eco',
  ind: 'NY.GDP.MKTP.CD',
  ctrs: ['PRT','ESP','DEU','FRA'],
  rankInd: 'NY.GDP.PCAP.CD',
  vsA: 'PRT',
  vsB: 'ESP',
};
let S = load();
function load() {
  try { return {...defaults, ...JSON.parse(localStorage.getItem(LS_KEY) || '{}')}; }
  catch { return {...defaults}; }
}
function save() { try { localStorage.setItem(LS_KEY, JSON.stringify(S)); } catch {} }

// Palette for country series (accent-aware via theme)
function getPalette() {
  const acc = TWEAKS.accent;
  if (acc === 'mono') return ['#e8e4db','#b8b2a6','#8a8578','#5d594e','#3a372f','#f5f0e3','#d4cfc1','#6e6b63'];
  // harmonious palette that complements current accent
  const base = {
    amber: ['#d4b97a','#7fa6b5','#c38b6e','#8ba578','#a87db5','#d1846d','#6b9ba8','#c2a55e'],
    cyan:  ['#4dd9e8','#d4b97a','#c38b6e','#8ba578','#a87db5','#e47070','#6b9ba8','#c2a55e'],
    red:   ['#e47070','#d4b97a','#7fa6b5','#8ba578','#a87db5','#c38b6e','#6b9ba8','#c2a55e'],
  }[acc] || ['#d4b97a','#7fa6b5','#c38b6e','#8ba578','#a87db5','#d1846d','#6b9ba8','#c2a55e'];
  return base;
}
function accentHex() {
  const v = getComputedStyle(document.body).getPropertyValue('--accent').trim();
  return v || '#d4b97a';
}
function hexAlpha(hex, a) {
  if (hex.startsWith('rgba') || hex.startsWith('rgb')) return hex;
  const r=parseInt(hex.slice(1,3),16), g=parseInt(hex.slice(3,5),16), b=parseInt(hex.slice(5,7),16);
  return `rgba(${r},${g},${b},${a})`;
}

// ══════════════════════════════════════════════════
// CHART.JS GLOBAL DEFAULTS
// ══════════════════════════════════════════════════
Chart.register(ChartDataLabels);
try {
  const bgP = Chart.registry.plugins.get('backgroundColor');
  if (bgP) Chart.unregister(bgP);
} catch {}

function chartBaseFont() {
  const cs = getComputedStyle(document.body);
  return cs.getPropertyValue('--ui-font').trim() || 'Inter, sans-serif';
}
function chartTextColor() { return getComputedStyle(document.body).getPropertyValue('--text2').trim() || '#9a9488'; }
function chartGrid() { return getComputedStyle(document.body).getPropertyValue('--grid').trim() || 'rgba(255,255,255,0.04)'; }

// ══════════════════════════════════════════════════
// ROUTER
// ══════════════════════════════════════════════════
let currentDrill = null;

function nav(v) {
  if (currentDrill) { currentDrill = null; document.getElementById('backBtn').hidden = true; }
  S.view = v; save();
  document.querySelectorAll('.bn-item').forEach(b => b.classList.toggle('active', b.dataset.view === v));
  render();
}

function goBack() {
  currentDrill = null;
  document.getElementById('backBtn').hidden = true;
  render();
}
document.getElementById('backBtn').addEventListener('click', goBack);

// ══════════════════════════════════════════════════
// RENDER (top-level dispatch)
// ══════════════════════════════════════════════════
let chartInstances = [];
function destroyCharts() {
  chartInstances.forEach(c => { try { c.destroy(); } catch {} });
  chartInstances = [];
}
function rerenderAll() { destroyCharts(); render(); }

function render() {
  destroyCharts();
  if (currentDrill) { renderDrill(); return; }
  if (S.view === 'compare') renderCompare();
  else if (S.view === 'ranking') renderRanking();
  else if (S.view === 'versus') renderVersus();
}

// ══════════════════════════════════════════════════
// COMPARE VIEW
// ══════════════════════════════════════════════════
function renderCompare() {
  const area = AREAS.find(a => a.id === S.area) || AREAS[0];
  const ind = area.inds.find(i => i.id === S.ind) || area.inds[0];
  S.area = area.id; S.ind = ind.id; save();

  const app = document.getElementById('app');
  app.innerHTML = `
    <section class="view active" id="vCompare">
      <div class="slabel"><span>Indicador</span></div>
      <div class="area-tabs" id="areaTabs">
        ${AREAS.map(a => `
          <button class="area-tab ${a.id===S.area?'on':''}" onclick="selArea('${a.id}')">
            <span class="ai">${a.icon}</span>${a.label}
          </button>`).join('')}
      </div>
      <div class="ind-list" id="indList">
        ${area.inds.map((i, idx) => `
          <div class="ind-item ${i.id===S.ind?'on':''}" onclick="selInd('${i.id}')">
            <div class="ind-left">
              <span class="ind-num">${String(idx+1).padStart(2,'0')}</span>
              <div class="ind-info">
                <div class="ind-name">${i.name}</div>
                <div class="ind-desc">${i.desc}</div>
              </div>
            </div>
            <div class="ind-check"></div>
          </div>`).join('')}
      </div>

      <div class="slabel"><span>Países</span><span class="count">${S.ctrs.length} / 8</span></div>
      <div class="search-wrap">
        <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/></svg>
        <input class="search-input" id="searchInput" type="text" placeholder="Pesquisar país..."
          autocomplete="off" autocorrect="off" spellcheck="false">
      </div>
      <div class="search-results" id="searchResults"></div>
      <div class="ctrs-wrap" id="ctrsWrap"></div>
      <div class="presets">
        <button class="preset" onclick="loadPreset('eu5')">UE-5</button>
        <button class="preset" onclick="loadPreset('g7')">G7</button>
        <button class="preset" onclick="loadPreset('brics')">BRICS</button>
        <button class="preset" onclick="loadPreset('iberia')">Ibéria+</button>
        <button class="preset" onclick="loadPreset('nordic')">Nórdicos</button>
      </div>

      <div class="hero" id="heroCard">
        <div class="hero-head">
          <div>
            <div class="hero-sub">${area.icon} ${area.label.toUpperCase()} · ${ind.unit.toUpperCase()}</div>
            <h1 class="hero-title">${ind.name}</h1>
          </div>
          <span class="hero-year" id="heroYear">—</span>
        </div>
        <div class="chart-wrap" id="cWrap"><canvas id="cChart"></canvas></div>
        <div class="chart-nodata" id="cNoData" hidden></div>
        <div class="chart-hint">Toca numa barra para ver a evolução histórica</div>
      </div>

      <div class="meta-row">
        <span>Fonte: World Bank · ${new Date(DATA.meta.updated).toLocaleDateString('pt-PT')}</span>
        <div class="btns">
          <button class="mini-btn" onclick="exportJSON()">↓ Exp</button>
          <button class="mini-btn" onclick="refreshData(this)">↻ Atual</button>
        </div>
      </div>
    </section>
  `;

  renderCTags();
  wireSearch();
  drawCompare();
}

function selArea(id) { S.area = id; save(); renderCompare(); }
function selInd(id) {
  for (const a of AREAS) {
    const i = a.inds.find(x => x.id === id);
    if (i) { S.ind = id; S.area = a.id; break; }
  }
  save(); renderCompare();
}

function wireSearch() {
  const input = document.getElementById('searchInput');
  let stimer;
  input.addEventListener('input', () => {
    clearTimeout(stimer);
    stimer = setTimeout(() => {
      const q = input.value.trim();
      if (q.length < 2) { closeSearch(); return; }
      renderSR(searchC(q));
    }, 120);
  });
  input.addEventListener('focus', () => {
    if (input.value.trim().length >= 2) document.getElementById('searchResults').classList.add('on');
  });
  input.addEventListener('blur', () => setTimeout(closeSearch, 180));
}
function closeSearch() { document.getElementById('searchResults')?.classList.remove('on'); }
function renderSR(list) {
  const el = document.getElementById('searchResults');
  if (!list.length) { el.classList.remove('on'); return; }
  el.innerHTML = list.map(c =>
    `<div class="sr-item" onmousedown="addC('${c.code}')"><span class="sr-flag">${c.flag}</span><span>${c.name}</span></div>`
  ).join('');
  el.classList.add('on');
}

function addC(code) {
  if (S.ctrs.length >= 8 || S.ctrs.includes(code)) { closeSearch(); document.getElementById('searchInput').value=''; return; }
  S.ctrs.push(code); save();
  document.getElementById('searchInput').value = '';
  closeSearch();
  renderCTags();
  updateCompareHeader();
  drawCompare();
}
function removeC(code) {
  S.ctrs = S.ctrs.filter(c => c !== code); save();
  renderCTags(); updateCompareHeader(); drawCompare();
}
function renderCTags() {
  const pal = getPalette();
  const el = document.getElementById('ctrsWrap');
  if (!el) return;
  el.innerHTML = S.ctrs.map((code, i) => {
    const col = pal[i % pal.length];
    return `<button class="ctag" style="border-color:${hexAlpha(col,0.5)};color:${col};background:${hexAlpha(col,0.08)}" onclick="removeC('${code}')">
      <span>${flag(code)}</span><span>${getCountryName(code)}</span><span class="cx">✕</span>
    </button>`;
  }).join('') + `<button class="ctag-add" onclick="document.getElementById('searchInput').focus()">+ Adicionar</button>`;
}
function updateCompareHeader() {
  const lbl = document.querySelector('#app .slabel .count');
  if (lbl) lbl.textContent = `${S.ctrs.length} / 8`;
}

const PRESETS = {
  eu5:    ['PRT','ESP','FRA','DEU','ITA'],
  g7:     ['USA','GBR','FRA','DEU','ITA','JPN','CAN'],
  brics:  ['BRA','RUS','IND','CHN','ZAF'],
  iberia: ['PRT','ESP','FRA','AND'],
  nordic: ['NOR','SWE','FIN','DNK','ISL'],
};
function loadPreset(k) {
  S.ctrs = PRESETS[k].slice(0, 8); save();
  renderCTags(); updateCompareHeader(); drawCompare();
}

// ── COMPARE CHART ──────────────────────────────────
function drawCompare() {
  const area = AREAS.find(a => a.id === S.area);
  const ind = area.inds.find(i => i.id === S.ind);
  const canvas = document.getElementById('cChart');
  if (!canvas) return;

  const withData = [];
  const noData = [];
  S.ctrs.forEach((code, i) => {
    const r = getLatest(code, ind.id);
    if (r.value != null) withData.push({ code, value: r.value, year: r.year, palIdx: i });
    else noData.push(code);
  });

  const ndEl = document.getElementById('cNoData');
  if (noData.length) {
    ndEl.textContent = 'Sem dados para: ' + noData.map(c => flag(c)+' '+getCountryName(c)).join(', ');
    ndEl.hidden = false;
  } else ndEl.hidden = true;

  // Update year
  const yrEl = document.getElementById('heroYear');
  if (yrEl) {
    const years = [...new Set(withData.map(d => d.year))].sort();
    yrEl.textContent = years.length === 1 ? years[0] : (years.length ? years[0]+'–'+years[years.length-1] : '—');
  }

  if (!withData.length) {
    canvas.parentElement.innerHTML = `<div class="chart-empty"><span class="chart-empty-dot"></span>Sem dados</div>`;
    return;
  }

  const pal = getPalette();
  const maxVal = Math.max(...withData.map(d => Math.abs(d.value)));
  Chart.defaults.color = chartTextColor();
  Chart.defaults.font.family = chartBaseFont();

  const ch = new Chart(canvas.getContext('2d'), {
    type: 'bar',
    data: {
      labels: withData.map(d => flag(d.code) + '  ' + getCountryName(d.code)),
      datasets: [{
        data: withData.map(d => d.value),
        backgroundColor: withData.map(d => hexAlpha(pal[d.palIdx % pal.length], 0.18)),
        borderColor: withData.map(d => pal[d.palIdx % pal.length]),
        borderWidth: 1.5, borderRadius: 4, borderSkipped: false,
        barThickness: 22,
      }]
    },
    options: {
      indexAxis: 'y', responsive: true, maintainAspectRatio: false,
      animation: { duration: 350, easing: 'easeOutQuart' },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: { label: c => '  ' + ind.fmt(c.raw) },
          backgroundColor: getComputedStyle(document.body).getPropertyValue('--card-hi').trim(),
          borderColor: getComputedStyle(document.body).getPropertyValue('--border-hi').trim(),
          borderWidth: 1, titleColor: chartTextColor(),
          bodyColor: accentHex(), padding: 10, cornerRadius: 8,
          titleFont: { family: chartBaseFont(), size: 11 },
          bodyFont: { family: chartBaseFont(), size: 13, weight: '600' },
        },
        datalabels: {
          anchor: ctx => (Math.abs(ctx.dataset.data[ctx.dataIndex])/maxVal) > 0.75 ? 'center' : 'end',
          align:  ctx => (Math.abs(ctx.dataset.data[ctx.dataIndex])/maxVal) > 0.75 ? 'center' : 'right',
          color:  ctx => (Math.abs(ctx.dataset.data[ctx.dataIndex])/maxVal) > 0.75
                          ? getComputedStyle(document.body).getPropertyValue('--text').trim()
                          : ctx.dataset.borderColor[ctx.dataIndex],
          font: { family: chartBaseFont(), weight: '600', size: 11 },
          formatter: v => ind.fmt(v),
          padding: { left: 4, right: 4 },
        }
      },
      scales: {
        x: {
          grid: { color: chartGrid(), drawBorder: false },
          ticks: { callback: v => ind.fmt(v), maxTicksLimit: 4, font: { size: 9, family: chartBaseFont() }, color: getComputedStyle(document.body).getPropertyValue('--text3').trim() },
          border: { display: false },
        },
        y: {
          grid: { display: false },
          ticks: { font: { size: 11, family: chartBaseFont(), weight: '500' }, color: getComputedStyle(document.body).getPropertyValue('--text').trim() },
          border: { display: false },
        },
      },
      onClick: (e, els) => { if (els.length) openDrill(withData[els[0].index].code); },
    }
  });
  chartInstances.push(ch);
}

function exportJSON() {
  const blob = new Blob([JSON.stringify(DATA, null, 2)], { type:'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `worldcompare-${new Date().toISOString().slice(0,10)}.json`;
  a.click(); URL.revokeObjectURL(url);
}

async function refreshData(btn) {
  const WB = 'https://api.worldbank.org/v2';
  btn.textContent = '⏳';
  btn.disabled = true;
  try {
    for (const a of AREAS) {
      for (const indicator of a.inds) {
        const url = `${WB}/country/all/indicator/${indicator.id}?format=json&date=2005:2025&per_page=20000`;
        const r = await fetch(url);
        if (!r.ok) continue;
        const j = await r.json();
        const rows = (Array.isArray(j) && Array.isArray(j[1])) ? j[1] : [];
        for (const row of rows) {
          const code = row.countryiso3code;
          if (!DATA.countries[code]) continue;
          if (!DATA.countries[code][indicator.id]) {
            DATA.countries[code][indicator.id] = { latest:{value:null,year:null}, series:[] };
          }
          const entry = DATA.countries[code][indicator.id];
          if (row.value != null) {
            const yr = parseInt(row.date);
            const ex = entry.series.find(s => s.y === yr);
            if (ex) ex.v = row.value; else entry.series.push({ y: yr, v: row.value });
          }
        }
        for (const code of Object.keys(DATA.countries)) {
          const entry = DATA.countries[code][indicator.id];
          if (!entry) continue;
          entry.series.sort((a,b) => a.y - b.y);
          if (entry.series.length) {
            const last = entry.series[entry.series.length-1];
            entry.latest = { value: last.v, year: String(last.y) };
          }
        }
      }
    }
    DATA.meta.updated = new Date().toISOString();
    btn.textContent = '✓';
    setTimeout(() => { btn.textContent = '↻ Atual'; btn.disabled = false; render(); }, 1500);
  } catch (e) {
    btn.textContent = '✗';
    setTimeout(() => { btn.textContent = '↻ Atual'; btn.disabled = false; }, 1500);
  }
}

// ══════════════════════════════════════════════════
// DRILL (click bar → evolução histórica)
// ══════════════════════════════════════════════════
function openDrill(focusCode) {
  currentDrill = { focusCode };
  document.getElementById('backBtn').hidden = false;
  render();
}
function renderDrill() {
  const area = AREAS.find(a => a.id === S.area);
  const ind = area.inds.find(i => i.id === S.ind);
  const app = document.getElementById('app');

  app.innerHTML = `
    <section class="view active">
      <div class="hero">
        <div class="hero-head">
          <div>
            <div class="hero-sub">${area.icon} ${area.label.toUpperCase()} · EVOLUÇÃO HISTÓRICA</div>
            <h1 class="hero-title">${ind.name}</h1>
          </div>
          <span class="hero-year">${S.ctrs.length} países</span>
        </div>
        <div class="chart-wrap" style="height:340px"><canvas id="dChart"></canvas></div>
        <div class="chart-hint">Desde 2005 · fonte World Bank</div>
      </div>

      <div class="slabel"><span>Últimos valores</span></div>
      <div class="ind-list">
        ${S.ctrs.map(code => {
          const r = getLatest(code, ind.id);
          const series = getSeries(code, ind.id);
          const first = series.find(s => s.v != null);
          const delta = (first && r.value != null) ? ((r.value - first.v) / Math.abs(first.v) * 100) : null;
          return `<div class="ind-item">
            <div class="ind-left">
              <span class="ind-num">${flag(code)}</span>
              <div class="ind-info">
                <div class="ind-name">${getCountryName(code)}</div>
                <div class="ind-desc">${r.year || '—'} · ${r.value != null ? ind.fmt(r.value) : 'Sem dados'}</div>
              </div>
            </div>
            ${delta != null ? `<span class="ind-num" style="color:${delta>=0?'var(--good)':'var(--bad)'}">${delta>=0?'+':''}${delta.toFixed(0)}%</span>` : ''}
          </div>`;
        }).join('')}
      </div>
    </section>
  `;
  drawDrill();
}

function drawDrill() {
  const area = AREAS.find(a => a.id === S.area);
  const ind = area.inds.find(i => i.id === S.ind);
  const canvas = document.getElementById('dChart');
  if (!canvas) return;

  const seriesMap = {};
  for (const code of S.ctrs) seriesMap[code] = getSeries(code, ind.id);

  const allYears = new Set();
  for (const code of S.ctrs) for (const pt of seriesMap[code]) allYears.add(pt.y);
  const labels = [...allYears].sort((a,b) => a-b);

  const pal = getPalette();
  const datasets = S.ctrs.map((code, i) => {
    const col = pal[i % pal.length];
    const map = Object.fromEntries(seriesMap[code].map(d => [d.y, d.v]));
    const data = labels.map(y => map[y] ?? null);
    return {
      label: flag(code) + ' ' + getCountryName(code),
      data, borderColor: col,
      backgroundColor: hexAlpha(col, 0.1),
      borderWidth: 2, pointRadius: 0, pointHoverRadius: 5,
      tension: 0.3, spanGaps: true, fill: false,
    };
  });

  Chart.defaults.color = chartTextColor();
  Chart.defaults.font.family = chartBaseFont();
  const ch = new Chart(canvas.getContext('2d'), {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true, maintainAspectRatio: false,
      animation: { duration: 500, easing: 'easeOutQuart' },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          display: true, position: 'bottom',
          labels: { color: chartTextColor(), font: { size: 10, family: chartBaseFont() }, boxWidth: 12, boxHeight: 2, padding: 10, usePointStyle: false },
        },
        tooltip: {
          callbacks: { label: c => '  ' + c.dataset.label + ': ' + ind.fmt(c.raw) },
          backgroundColor: getComputedStyle(document.body).getPropertyValue('--card-hi').trim(),
          borderColor: getComputedStyle(document.body).getPropertyValue('--border-hi').trim(),
          borderWidth: 1, titleColor: chartTextColor(),
          bodyColor: chartTextColor(), padding: 10, cornerRadius: 8,
          titleFont: { family: chartBaseFont(), size: 11 },
          bodyFont: { family: chartBaseFont(), size: 12 },
        },
        datalabels: { display: false },
      },
      scales: {
        x: { grid: { color: chartGrid() }, ticks: { maxTicksLimit: 7, font: { size: 10, family: chartBaseFont() } }, border: { display: false } },
        y: { grid: { color: chartGrid() }, ticks: { callback: v => ind.fmt(v), maxTicksLimit: 5, font: { size: 10, family: chartBaseFont() } }, border: { display: false } },
      }
    }
  });
  chartInstances.push(ch);
}

// ══════════════════════════════════════════════════
// RANKING VIEW
// ══════════════════════════════════════════════════
function renderRanking() {
  const f = findInd(S.rankInd) || findInd('NY.GDP.PCAP.CD');
  const ind = f.ind; const area = f.area;

  // Build ranking
  const all = getAllCountries();
  const values = all.map(c => ({ ...c, ...getLatest(c.code, ind.id) })).filter(x => x.value != null);
  // Default sort: higher is better for most; higherIsBetter=false => ascending; null => desc
  const descending = ind.higherIsBetter !== false;
  values.sort((a,b) => descending ? b.value - a.value : a.value - b.value);

  const top = values.slice(0, 30);
  const maxAbs = Math.max(...values.map(v => Math.abs(v.value)));
  const userCountries = new Set(S.ctrs);

  // Stats
  const vals = values.map(v => v.value).filter(v => Number.isFinite(v));
  const median = vals.slice().sort((a,b)=>a-b)[Math.floor(vals.length/2)];
  const avg = vals.reduce((s,v)=>s+v,0) / vals.length;

  const app = document.getElementById('app');
  app.innerHTML = `
    <section class="view active">
      <div class="slabel"><span>Indicador</span></div>
      <div class="ind-select" onclick="openIndPicker('rank')">
        <div class="ind-select-info">
          <span class="ind-select-lbl">${area.icon} ${area.label}</span>
          <span class="ind-select-name">${ind.name}</span>
        </div>
        <svg class="chev" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m6 9 6 6 6-6"/></svg>
      </div>

      <div class="rank-stats">
        <div class="rstat"><div class="rstat-lbl">Países</div><div class="rstat-val">${values.length}</div></div>
        <div class="rstat"><div class="rstat-lbl">Mediana</div><div class="rstat-val">${fShort(median, ind.fmt)}</div></div>
        <div class="rstat"><div class="rstat-lbl">Média</div><div class="rstat-val">${fShort(avg, ind.fmt)}</div></div>
      </div>

      <div class="slabel"><span>Ranking ${descending ? '↓ maior' : '↑ menor'}</span><span class="count">Top 30</span></div>
      <div style="display:flex;flex-direction:column;border-radius:var(--r);overflow:hidden;border:1px solid var(--border)">
        ${top.map((c, i) => {
          const frac = Math.abs(c.value) / maxAbs;
          return `<div class="rank-row ${userCountries.has(c.code)?'mine':''}" onclick="pickForVersus('${c.code}')">
            <span class="rk ${i<3?'top':''}">${String(i+1).padStart(2,'0')}</span>
            <span class="rk-flag">${c.flag}</span>
            <span class="rk-name">${c.name}</span>
            <div class="rk-bar-wrap"><div class="rk-bar" style="width:${(frac*100).toFixed(1)}%"></div></div>
            <span class="rk-val">${ind.fmt(c.value)}</span>
          </div>`;
        }).join('')}
      </div>

      ${(() => {
        // Show user countries not in top 30
        const notInTop = S.ctrs.filter(code => !top.find(t => t.code === code));
        if (!notInTop.length) return '';
        return `<div class="slabel"><span>Os teus países</span></div>
          <div style="display:flex;flex-direction:column;border-radius:var(--r);overflow:hidden;border:1px solid var(--border)">
            ${notInTop.map(code => {
              const idx = values.findIndex(v => v.code === code);
              if (idx === -1) return `<div class="rank-row"><span class="rk">—</span><span class="rk-flag">${flag(code)}</span><span class="rk-name">${getCountryName(code)}</span><span class="rk-val">Sem dados</span></div>`;
              const c = values[idx];
              const frac = Math.abs(c.value) / maxAbs;
              return `<div class="rank-row mine">
                <span class="rk top">${String(idx+1).padStart(3,'0')}</span>
                <span class="rk-flag">${c.flag}</span>
                <span class="rk-name">${c.name}</span>
                <div class="rk-bar-wrap"><div class="rk-bar" style="width:${(frac*100).toFixed(1)}%"></div></div>
                <span class="rk-val">${ind.fmt(c.value)}</span>
              </div>`;
            }).join('')}
          </div>`;
      })()}

      <div class="meta-row" style="margin-top:4px">
        <span>${values.length} países · World Bank</span>
        <span>${descending ? 'Decrescente' : 'Crescente'}</span>
      </div>
    </section>
  `;
}

function pickForVersus(code) {
  S.vsA = code;
  if (S.vsB === code) S.vsB = S.ctrs.find(c => c !== code) || 'ESP';
  save(); nav('versus');
}

// ══════════════════════════════════════════════════
// VERSUS VIEW
// ══════════════════════════════════════════════════
const VS_METRICS = [
  'NY.GDP.MKTP.CD','NY.GDP.PCAP.CD','NY.GDP.MKTP.KD.ZG','FP.CPI.TOTL.ZG','SL.UEM.TOTL.ZS',
  'SP.POP.TOTL','SP.DYN.LE00.IN','SP.URB.TOTL.IN.ZS','IT.NET.USER.ZS','EN.ATM.CO2E.PC','EG.FEC.RNEW.ZS',
];

function renderVersus() {
  const A = S.vsA, B = S.vsB;
  const app = document.getElementById('app');

  const rows = VS_METRICS.map(iid => {
    const f = findInd(iid);
    if (!f) return null;
    const ind = f.ind;
    const a = getLatest(A, iid).value;
    const b = getLatest(B, iid).value;
    let winner = null;
    if (a != null && b != null) {
      if (ind.higherIsBetter === true) winner = a > b ? 'a' : (b > a ? 'b' : null);
      else if (ind.higherIsBetter === false) winner = a < b ? 'a' : (b < a ? 'b' : null);
      else winner = a > b ? 'a' : (b > a ? 'b' : null);
    }
    const maxAbs = Math.max(Math.abs(a||0), Math.abs(b||0)) || 1;
    const aFrac = a!=null ? Math.abs(a)/maxAbs : 0;
    const bFrac = b!=null ? Math.abs(b)/maxAbs : 0;
    let deltaStr = '';
    if (a != null && b != null && a !== 0) {
      const pct = ((b - a) / Math.abs(a)) * 100;
      deltaStr = (pct>=0?'+':'') + pct.toFixed(0) + '%';
    }
    return { ind, area: f.area, a, b, winner, aFrac, bFrac, deltaStr };
  }).filter(Boolean);

  // Win count
  const aWins = rows.filter(r => r.winner === 'a').length;
  const bWins = rows.filter(r => r.winner === 'b').length;

  app.innerHTML = `
    <section class="view active">
      <div class="vs-head">
        <button class="vs-pick" onclick="openCountryPicker('a')">
          <span class="vs-flag">${flag(A)}</span>
          <span class="vs-cname">${getCountryName(A)}</span>
          <span class="vs-code">${A}</span>
        </button>
        <span class="vs-vs">vs</span>
        <button class="vs-pick" onclick="openCountryPicker('b')">
          <span class="vs-flag">${flag(B)}</span>
          <span class="vs-cname">${getCountryName(B)}</span>
          <span class="vs-code">${B}</span>
        </button>
      </div>

      <div class="rank-stats">
        <div class="rstat" style="text-align:center"><div class="rstat-lbl">${getCountryName(A)}</div><div class="rstat-val">${aWins}</div></div>
        <div class="rstat" style="text-align:center"><div class="rstat-lbl">Empate</div><div class="rstat-val">${rows.length - aWins - bWins}</div></div>
        <div class="rstat" style="text-align:center"><div class="rstat-lbl">${getCountryName(B)}</div><div class="rstat-val">${bWins}</div></div>
      </div>

      <div class="slabel"><span>Comparação detalhada</span><span class="count">${rows.length} indicadores</span></div>

      <div style="display:flex;flex-direction:column;border-radius:var(--r);overflow:hidden;border:1px solid var(--border)">
        ${rows.map(r => `
          <div class="vs-metric">
            <div class="vs-metric-lbl">
              <span>${r.ind.name}</span>
              <span class="u">${r.ind.unit}</span>
            </div>
            <div class="vs-metric-row">
              <span class="vs-val l ${r.winner==='a'?'win':r.winner==='b'?'lose':''}">
                ${r.a!=null?r.ind.fmt(r.a):'—'}
                ${r.winner==='a'?'<span class="tri">◆</span>':''}
              </span>
              <span class="vs-delta">${r.deltaStr || '—'}</span>
              <span class="vs-val r ${r.winner==='b'?'win':r.winner==='a'?'lose':''}">
                ${r.winner==='b'?'<span class="tri">◆</span>':''}
                ${r.b!=null?r.ind.fmt(r.b):'—'}
              </span>
            </div>
            <div class="vs-bar-wrap">
              <div class="vs-bar-l ${r.winner==='a'?'win':''}" style="transform:scaleX(${r.aFrac.toFixed(3)})"></div>
              <div class="vs-bar-r ${r.winner==='b'?'win':''}" style="transform:scaleX(${r.bFrac.toFixed(3)})"></div>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="meta-row" style="margin-top:4px">
        <span>◆ = melhor valor</span>
        <span>Fonte: World Bank</span>
      </div>
    </section>
  `;
}

// ══════════════════════════════════════════════════
// MODAL: country picker + indicator picker
// ══════════════════════════════════════════════════
function openCountryPicker(slot) {
  const all = getAllCountries().sort((a,b) => a.name.localeCompare(b.name, 'pt'));
  showModal(`Escolhe país (${slot==='a'?'Esquerda':'Direita'})`, `
    <div class="search-wrap" style="margin-bottom:10px">
      <svg class="search-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.35-4.35"/></svg>
      <input class="search-input" id="modalSearch" placeholder="Pesquisar..." autocomplete="off">
    </div>
    <div id="modalList" style="display:flex;flex-direction:column;gap:1px">
      ${all.map(c => `
        <div class="sr-item" onclick="pickCountry('${slot}','${c.code}')">
          <span class="sr-flag">${c.flag}</span><span>${c.name}</span>
        </div>
      `).join('')}
    </div>
  `);
  setTimeout(() => {
    const inp = document.getElementById('modalSearch');
    inp?.addEventListener('input', () => {
      const q = inp.value.toLowerCase();
      document.querySelectorAll('#modalList .sr-item').forEach(row => {
        row.style.display = row.textContent.toLowerCase().includes(q) ? '' : 'none';
      });
    });
  }, 50);
}
function pickCountry(slot, code) {
  if (slot === 'a') S.vsA = code; else S.vsB = code;
  if (S.vsA === S.vsB) {
    // avoid same-same: pick another
    const others = S.ctrs.filter(c => c !== code);
    if (others.length) { if (slot === 'a') S.vsB = others[0]; else S.vsA = others[0]; }
  }
  save(); closeModal(); renderVersus();
}

function openIndPicker(target) {
  const body = AREAS.map(a => `
    <div style="margin-top:14px">
      <div style="font-family:var(--mono-font);font-size:10px;letter-spacing:0.14em;color:var(--text3);text-transform:uppercase;margin-bottom:6px">
        ${a.icon} ${a.label}
      </div>
      <div class="ind-list" style="gap:1px">
        ${a.inds.map(i => `
          <div class="ind-item ${target==='rank' && S.rankInd===i.id?'on':''}" onclick="pickInd('${target}','${i.id}')">
            <div class="ind-left">
              <div class="ind-info">
                <div class="ind-name">${i.name}</div>
                <div class="ind-desc">${i.desc}</div>
              </div>
            </div>
            <div class="ind-check"></div>
          </div>`).join('')}
      </div>
    </div>
  `).join('');
  showModal('Escolhe indicador', body);
}
function pickInd(target, id) {
  if (target === 'rank') S.rankInd = id;
  save(); closeModal();
  if (target === 'rank') renderRanking();
}

function showModal(title, bodyHTML) {
  let m = document.getElementById('modalBg');
  if (!m) {
    m = document.createElement('div');
    m.id = 'modalBg'; m.className = 'modal-bg';
    m.innerHTML = `<div class="modal">
      <div class="modal-head">
        <span class="modal-title" id="modalTitle"></span>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <div class="modal-body" id="modalBody"></div>
    </div>`;
    document.body.appendChild(m);
    m.addEventListener('click', e => { if (e.target === m) closeModal(); });
  }
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = bodyHTML;
  m.classList.add('on');
}
function closeModal() {
  document.getElementById('modalBg')?.classList.remove('on');
}

// ══════════════════════════════════════════════════
// BOOT
// ══════════════════════════════════════════════════
applyTweaks();
// Sync bottom-nav to loaded view
document.querySelectorAll('.bn-item').forEach(b => b.classList.toggle('active', b.dataset.view === S.view));
render();
