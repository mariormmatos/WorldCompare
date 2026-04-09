# WorldCompare v2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform WorldCompare from an API-dependent app to an instant-loading app with embedded data, chart labels, data correctness handling, and multi-country drill-down.

**Architecture:** Single HTML file with all World Bank data embedded as a JS constant. A Node.js build script generates the data. Chart.js datalabels plugin adds visible values. Drill-down reworked to show all selected countries simultaneously.

**Tech Stack:** HTML/CSS/JS (vanilla), Chart.js 4.4, chartjs-plugin-datalabels 2.2, Node.js (build script only)

---

### Task 1: Create the Build Script to Fetch and Embed World Bank Data

**Files:**
- Create: `build/generate-data.js`
- Create: `build/package.json`

This is the foundation — it produces the `DATA` object that the entire app relies on.

- [ ] **Step 1: Create `build/package.json`**

```json
{
  "name": "worldcompare-build",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "generate": "node generate-data.js"
  }
}
```

- [ ] **Step 2: Create `build/generate-data.js` — constants and helpers**

```js
// build/generate-data.js
// Fetches all World Bank data and outputs a JS file with embedded DATA constant.

const WB = 'https://api.worldbank.org/v2';

const INDICATORS = [
  'NY.GDP.MKTP.CD','NY.GDP.MKTP.PP.CD','NY.GDP.PCAP.CD','NY.GDP.MKTP.KD.ZG',
  'FP.CPI.TOTL.ZG','GC.DOD.TOTL.GD.ZS','NE.EXP.GNFS.ZS',
  'SL.UEM.TOTL.ZS','SL.UEM.1524.ZS','SL.TLF.CACT.ZS','NY.GNP.PCAP.CD',
  'SP.POP.TOTL','SP.POP.GROW','SP.URB.TOTL.IN.ZS','SP.DYN.TFRT.IN','SM.POP.NETM',
  'SP.DYN.LE00.IN','SP.DYN.IMRT.IN','SE.ADT.LITR.ZS','SE.XPD.TOTL.GD.ZS',
  'SH.XPD.CHEX.GD.ZS','SI.POV.GINI',
  'EG.ELC.ACCS.ZS','EG.FEC.RNEW.ZS','EN.ATM.CO2E.PC',
  'IT.NET.USER.ZS','IT.CEL.SETS.P2','GB.XPD.RSDV.GD.ZS',
];

async function wbFetch(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  const j = await r.json();
  return (Array.isArray(j) && Array.isArray(j[1])) ? j[1] : [];
}

function sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
```

- [ ] **Step 3: Add `fetchCountries()` function**

Append to `build/generate-data.js`:

```js
async function fetchCountries() {
  // WB paginates at 50 by default; request all at once
  const rows = await wbFetch(`${WB}/country?format=json&per_page=400`);
  // Filter out aggregate regions (region.id === 'NA' means it's an aggregate)
  return rows
    .filter(c => c.region && c.region.id !== 'NA')
    .map(c => ({ code: c.id, name: c.name }));
}
```

- [ ] **Step 4: Add `fetchIndicatorForAllCountries()` function**

Append to `build/generate-data.js`:

```js
async function fetchIndicatorForAllCountries(indId, countryCodes) {
  // Fetch series data (2005-2025) for ALL countries in one call using "all" endpoint
  // WB supports semicolon-separated country codes, but "all" + filter is simpler for 200 countries
  const perPage = 20000; // enough for ~200 countries × 21 years
  const url = `${WB}/country/all/indicator/${indId}?format=json&date=2005:2025&per_page=${perPage}`;
  console.log(`  Fetching ${indId}...`);
  const rows = await wbFetch(url);

  // Group by country code
  const byCountry = {};
  const validCodes = new Set(countryCodes);
  for (const r of rows) {
    if (!validCodes.has(r.countryiso3code)) continue;
    const code = r.countryiso3code;
    if (!byCountry[code]) byCountry[code] = [];
    if (r.value != null) {
      byCountry[code].push({ y: parseInt(r.date), v: r.value });
    }
  }

  // Build result for each country
  const result = {};
  for (const code of countryCodes) {
    const series = (byCountry[code] || []).sort((a, b) => a.y - b.y);
    // Latest = most recent year with data
    const latest = series.length > 0
      ? { value: series[series.length - 1].v, year: String(series[series.length - 1].y) }
      : { value: null, year: null };
    result[code] = { latest, series };
  }
  return result;
}
```

- [ ] **Step 5: Add `main()` function and file output**

Append to `build/generate-data.js`:

```js
import { writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

async function main() {
  console.log('Fetching country list...');
  const countries = await fetchCountries();
  const codes = countries.map(c => c.code);
  console.log(`Found ${codes.length} countries.`);

  const data = {
    meta: { updated: new Date().toISOString() },
    countries: {},
  };

  // Initialize all countries
  for (const c of countries) {
    data.countries[c.code] = { _name: c.name };
  }

  // Fetch each indicator for all countries at once
  for (let i = 0; i < INDICATORS.length; i++) {
    const indId = INDICATORS[i];
    console.log(`[${i + 1}/${INDICATORS.length}] ${indId}`);
    try {
      const result = await fetchIndicatorForAllCountries(indId, codes);
      for (const code of codes) {
        data.countries[code][indId] = result[code];
      }
    } catch (e) {
      console.error(`  FAILED: ${e.message}`);
      // Mark all countries as null for this indicator
      for (const code of codes) {
        data.countries[code][indId] = { latest: { value: null, year: null }, series: [] };
      }
    }
    // Rate limit: small delay between requests
    if (i < INDICATORS.length - 1) await sleep(500);
  }

  // Write the JS constant file
  const jsContent = `// Auto-generated by build/generate-data.js on ${new Date().toISOString()}\n// Do not edit manually.\nconst DATA = ${JSON.stringify(data)};\n`;
  const outPath = join(__dirname, '..', 'data.js');
  writeFileSync(outPath, jsContent, 'utf8');
  console.log(`\nDone! Written to ${outPath} (${(jsContent.length / 1024 / 1024).toFixed(2)} MB)`);
}

main().catch(e => { console.error(e); process.exit(1); });
```

- [ ] **Step 6: Move the `import` statement to the top of the file**

The `import` statements from Step 5 (`writeFileSync`, `join`, `dirname`, `fileURLToPath`) must be at the very top of `build/generate-data.js`, before the `const WB = ...` line. Reorder the file so imports come first:

```js
import { writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const WB = 'https://api.worldbank.org/v2';
// ... rest of the file follows
```

- [ ] **Step 7: Run the build script**

```bash
cd build && npm run generate
```

Expected: Script fetches all data from World Bank API (takes 1-3 minutes), outputs `data.js` in the project root (~1-2MB).

- [ ] **Step 8: Verify the output**

```bash
ls -lh ../data.js
head -c 500 ../data.js
```

Expected: File exists, starts with `// Auto-generated...` comment, followed by `const DATA = {"meta":{"updated":"..."},"countries":{"AFG":{...`.

- [ ] **Step 9: Commit**

```bash
cd .. && git add build/generate-data.js build/package.json data.js
git commit -m "feat: add build script and generated World Bank data"
```

---

### Task 2: Rewire the App to Use Embedded Data Instead of API Calls

**Files:**
- Modify: `index.html` (lines 1-704 — the entire app)

Replace all API-based data loading with lookups from the embedded `DATA` object.

- [ ] **Step 1: Add the `data.js` script tag and datalabels plugin to `<head>`**

In `index.html`, after the Chart.js script tag (line 11), add:

```html
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js"></script>
<script src="data.js"></script>
<script src="https://cdn.jsdelivr.net/npm/chartjs-plugin-datalabels@2.2.0/dist/chartjs-plugin-datalabels.min.js"></script>
```

- [ ] **Step 2: Replace `getLatest()` to use local data**

Replace the existing `getLatest` function (lines 438-448) with:

```js
function getLatest(code, indId) {
  const entry = DATA.countries[code]?.[indId];
  if (!entry || entry.latest.value == null) return { value: null, year: null };
  return { value: entry.latest.value, year: entry.latest.year };
}
```

- [ ] **Step 3: Replace `getSeries()` to use local data**

Replace the existing `getSeries` function (lines 450-462) with:

```js
function getSeries(code, indId) {
  const entry = DATA.countries[code]?.[indId];
  if (!entry) return [];
  return entry.series;
}
```

- [ ] **Step 4: Replace `searchC()` to use local data**

Replace the existing `searchC` function (lines 464-476) with:

```js
function searchC(q) {
  const ql = q.toLowerCase();
  return Object.entries(DATA.countries)
    .filter(([code, c]) => c._name.toLowerCase().includes(ql))
    .slice(0, 12)
    .map(([code, c]) => ({ code, name: c._name, flag: flag(code) }));
}
```

- [ ] **Step 5: Make `loadCompare()` synchronous (no more async fetch)**

Replace the `loadCompare` function (lines 526-541) with:

```js
function loadCompare() {
  cResults = ctrs.map(c => getLatest(c.code, ind.id));
  document.getElementById('lastUpd').textContent = 'Dados: ' + new Date(DATA.meta.updated).toLocaleDateString('pt-PT');
  document.getElementById('cLoading').style.display = 'none';
  document.getElementById('cEmpty').style.display = 'none';
  document.getElementById('cWrap').style.display = 'block';
  document.getElementById('cHint').style.display = 'block';
  drawCompare();
}
```

- [ ] **Step 6: Remove the `wbFetch()` function and the `WB` constant**

Delete lines 371 (`const WB=...`) and lines 427-436 (the `wbFetch` function). They are no longer used.

- [ ] **Step 7: Simplify `onSearch()` — no longer async**

Replace the `onSearch` function (lines 479-486) with:

```js
function onSearch() {
  clearTimeout(stimer);
  stimer = setTimeout(() => {
    const q = document.getElementById('searchInput').value.trim();
    if (q.length < 2) { closeSearch(); return; }
    renderSR(searchC(q));
  }, 150);
}
```

- [ ] **Step 8: Update the `refresh()` function for data update**

Replace the `refresh` function (line 576) with:

```js
async function refresh() {
  const WB = 'https://api.worldbank.org/v2';
  const btn = document.querySelector('.refresh-btn');
  btn.textContent = '⏳ A atualizar...';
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
            DATA.countries[code][indicator.id] = { latest: { value: null, year: null }, series: [] };
          }
          const entry = DATA.countries[code][indicator.id];
          if (row.value != null) {
            const yr = parseInt(row.date);
            const existing = entry.series.find(s => s.y === yr);
            if (existing) existing.v = row.value;
            else entry.series.push({ y: yr, v: row.value });
          }
        }
        // Recalculate latest for each country for this indicator
        for (const code of Object.keys(DATA.countries)) {
          const entry = DATA.countries[code][indicator.id];
          if (!entry) continue;
          entry.series.sort((a, b) => a.y - b.y);
          if (entry.series.length > 0) {
            const last = entry.series[entry.series.length - 1];
            entry.latest = { value: last.v, year: String(last.y) };
          }
        }
      }
    }
    DATA.meta.updated = new Date().toISOString();
    btn.textContent = '✓ Atualizado!';
    setTimeout(() => { btn.textContent = '↻ Atualizar'; btn.disabled = false; }, 2000);
    if (ctrs.length) loadCompare();
    if (view === 'drill') loadDrill();
  } catch (e) {
    btn.textContent = '✗ Erro';
    setTimeout(() => { btn.textContent = '↻ Atualizar'; btn.disabled = false; }, 2000);
  }
}
```

- [ ] **Step 9: Add "Exportar dados" button to the HTML**

In `index.html`, after the refresh button row (around line 269), add a function and update the refresh row:

Replace:
```html
  <div class="refresh-row">
    <span class="last-upd" id="lastUpd"></span>
    <button class="refresh-btn" onclick="refresh()">↻ Atualizar</button>
  </div>
```

With:
```html
  <div class="refresh-row">
    <span class="last-upd" id="lastUpd"></span>
    <button class="refresh-btn" onclick="exportData()">⬇ Exportar</button>
    <button class="refresh-btn" onclick="refresh()">↻ Atualizar</button>
  </div>
```

And add this function in the `<script>` section (after the `refresh` function):

```js
function exportData() {
  const blob = new Blob([JSON.stringify(DATA, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `worldcompare-data-${new Date().toISOString().slice(0,10)}.json`;
  a.click(); URL.revokeObjectURL(url);
}
```

- [ ] **Step 10: Remove the `cache` variable**

Delete `cache={}` from the state variables (line 379) and remove `cache={}` from `goHome()` (line 684). The in-memory cache is no longer needed.

- [ ] **Step 11: Verify the app loads with local data**

Open `index.html` in a browser (via a local server like `npx serve .`). The comparison chart should render instantly with the 4 default countries (PT, ES, DE, FR) without any network requests.

- [ ] **Step 12: Commit**

```bash
git add index.html
git commit -m "feat: rewire app to use embedded local data instead of API calls"
```

---

### Task 3: Add Data Correctness Handling

**Files:**
- Modify: `index.html` (chart rendering functions)

- [ ] **Step 1: Add "no data" note container to HTML**

After the chart hint div (line 276), add:

```html
    <div class="chart-hint" id="cHint" style="display:none">Toca numa barra para ver a evolução histórica</div>
    <div class="chart-nodata" id="cNoData" style="display:none"></div>
```

Add CSS for the no-data note (inside `<style>`):

```css
  .chart-nodata {
    font-size:12px; color:var(--text3); font-style:italic;
    text-align:center; margin-top:8px; padding:0 16px;
  }
```

- [ ] **Step 2: Update `drawCompare()` to filter out null values and show "no data" note**

Replace the `drawCompare` function with:

```js
function drawCompare() {
  const canvas = document.getElementById('cChart');
  if (cChart) { cChart.destroy(); cChart = null; }

  // Separate countries with data from those without
  const withData = [];
  const noData = [];
  ctrs.forEach((c, i) => {
    if (cResults[i].value != null) {
      withData.push({ country: c, result: cResults[i], palIdx: i });
    } else {
      noData.push(c);
    }
  });

  // Show no-data note if any countries lack data
  const ndEl = document.getElementById('cNoData');
  if (noData.length) {
    ndEl.textContent = 'Sem dados disponíveis para: ' + noData.map(c => c.flag + ' ' + c.name).join(', ');
    ndEl.style.display = 'block';
  } else {
    ndEl.style.display = 'none';
  }

  if (!withData.length) {
    document.getElementById('cWrap').style.display = 'none';
    document.getElementById('cEmpty').style.display = 'flex';
    document.getElementById('cEmpty').querySelector('.ei').textContent = '🚫';
    document.getElementById('cEmpty').childNodes[1].textContent = 'Nenhum país tem dados para este indicador';
    return;
  }

  const maxVal = Math.max(...withData.map(d => Math.abs(d.result.value)));

  Chart.defaults.color = '#7a8fa8';
  Chart.defaults.font.family = "-apple-system,BlinkMacSystemFont,'SF Pro Display',sans-serif";
  cChart = new Chart(canvas.getContext('2d'), {
    type: 'bar',
    data: {
      labels: withData.map(d => d.country.flag + ' ' + d.country.name),
      datasets: [{
        data: withData.map(d => d.result.value),
        backgroundColor: withData.map(d => hexAlpha(PAL[d.palIdx % PAL.length], 0.16)),
        borderColor: withData.map(d => PAL[d.palIdx % PAL.length]),
        borderWidth: 2, borderRadius: 8, borderSkipped: false,
      }]
    },
    options: {
      indexAxis: 'y', responsive: true, maintainAspectRatio: false, animation: { duration: 400 },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: { label: c => '  ' + ind.fmt(c.raw) },
          backgroundColor: '#1a2332', borderColor: 'rgba(77,217,232,.2)', borderWidth: 1,
          titleColor: '#e8edf4', bodyColor: '#4dd9e8', padding: 12, cornerRadius: 10,
        },
        datalabels: {
          anchor: function(ctx) {
            const val = Math.abs(ctx.dataset.data[ctx.dataIndex]);
            return (val / maxVal) > 0.8 ? 'center' : 'end';
          },
          align: function(ctx) {
            const val = Math.abs(ctx.dataset.data[ctx.dataIndex]);
            return (val / maxVal) > 0.8 ? 'center' : 'right';
          },
          color: function(ctx) {
            const val = Math.abs(ctx.dataset.data[ctx.dataIndex]);
            if ((val / maxVal) > 0.8) return '#e8edf4';
            return ctx.dataset.borderColor[ctx.dataIndex];
          },
          font: { weight: 'bold', size: 11 },
          formatter: function(value) { return ind.fmt(value); },
        }
      },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,.04)' }, ticks: { callback: v => ind.fmt(v), maxTicksLimit: 5, font: { size: 10 } } },
        y: { grid: { display: false }, ticks: { font: { size: 12 } } }
      },
      onClick: (e, els) => { if (els.length) openDrill(); }
    }
  });
}
```

- [ ] **Step 3: Commit**

```bash
git add index.html
git commit -m "feat: add data correctness handling and no-data notes"
```

---

### Task 4: Rework Drill-Down to Multi-Country View

**Files:**
- Modify: `index.html` (HTML structure + JS drill functions)

- [ ] **Step 1: Replace the drill-down HTML structure**

Replace the entire `<!-- DRILL VIEW -->` section (lines 281-299) with:

```html
<!-- DRILL VIEW -->
<div class="view" id="vDrill">
  <div class="drill-info">
    <div class="d-country" id="dTitle"></div>
    <div class="d-ind" id="dSubtitle"></div>
  </div>
  <div class="chart-card" style="margin-top:10px">
    <div class="chart-loading" id="dLoading"><div class="spinner"></div><span>A carregar histórico...</span></div>
    <div class="chart-wrap" id="dWrap" style="display:none"><canvas id="dChart"></canvas></div>
  </div>
</div>
```

- [ ] **Step 2: Remove old drill CSS**

Remove these CSS rules that are no longer needed (they reference removed elements):

```css
  .d-val     { font-size:30px; font-weight:700; color:var(--green); margin-top:10px; }
  .d-year    { font-size:12px; color:var(--text3); margin-top:2px; }

  .add-btn {
    margin:10px 16px 0; padding:12px 16px;
    background:var(--cyan-dim); border:1px dashed rgba(77,217,232,.35);
    border-radius:var(--rsm); color:var(--cyan);
    font-size:14px; font-weight:600; text-align:center; cursor:pointer;
  }
  .add-btn:active { opacity:.7; }

  .cpicker {
    margin:8px 16px 0; background:var(--card2);
    border:1px solid var(--border); border-radius:var(--rsm);
    padding:12px; display:none;
  }
  .cpicker.open { display:block; }
  .cpicker-title { font-size:11px; color:var(--text3); font-weight:700; letter-spacing:.8px; text-transform:uppercase; margin-bottom:10px; }
  .cpicker-chips { display:flex; flex-wrap:wrap; gap:6px; }
  .cchip {
    padding:7px 13px; border-radius:16px;
    border:1px solid var(--border); background:var(--bg3);
    color:var(--text2); font-size:13px; cursor:pointer; transition:all .15s;
  }
  .cchip.sel { background:var(--cyan-dim); border-color:var(--cyan); color:var(--cyan); }
```

- [ ] **Step 3: Remove old drill state variables and functions**

Remove from the state section:
```js
let dC1=null, dC2=null;   // drill countries
```

Remove these entire functions:
- `renderChips()` (lines 595-599)
- `togglePicker()` (line 601)
- `selC2()` (lines 602-607)

- [ ] **Step 4: Rewrite `openDrill()` — uses all selected countries**

Replace the old `openDrill` function (lines 579-594) with:

```js
function openDrill() {
  view = 'drill';
  document.getElementById('vCompare').classList.remove('active');
  document.getElementById('vDrill').classList.add('active');
  document.getElementById('backBtn').classList.remove('hidden');
  document.getElementById('navTitle').textContent = ind.name + ' — Evolução';
  document.getElementById('dTitle').textContent = ind.icon + ' ' + ind.name + ' — Evolução';
  document.getElementById('dSubtitle').textContent = ctrs.map(c => c.flag).join(' ') + ' · ' + ctrs.length + ' países';
  loadDrill();
}
```

- [ ] **Step 5: Rewrite `loadDrill()` — fetches series for all countries**

Replace the old `loadDrill` function (lines 608-622) with:

```js
function loadDrill() {
  document.getElementById('dLoading').style.display = 'flex';
  document.getElementById('dWrap').style.display = 'none';
  // All data is local, so no async needed
  const seriesMap = {};
  for (const c of ctrs) {
    seriesMap[c.code] = getSeries(c.code, ind.id);
  }
  drawDrill(seriesMap);
  document.getElementById('dLoading').style.display = 'none';
  document.getElementById('dWrap').style.display = 'block';
}
```

- [ ] **Step 6: Rewrite `drawDrill()` — renders N lines with datalabels on first/last points**

Replace the old `drawDrill` function (lines 623-672) with:

```js
function drawDrill(seriesMap) {
  const canvas = document.getElementById('dChart');
  if (dChart) { dChart.destroy(); dChart = null; }

  // Collect all years across all countries
  const allYears = new Set();
  for (const c of ctrs) {
    for (const pt of seriesMap[c.code]) allYears.add(pt.y);
  }
  const labels = [...allYears].sort((a, b) => a - b);

  // Build one dataset per country
  const datasets = ctrs.map((c, i) => {
    const col = PAL[i % PAL.length];
    const map = Object.fromEntries(seriesMap[c.code].map(d => [d.y, d.v]));
    const data = labels.map(y => map[y] ?? null);
    // Find first and last non-null indices for datalabels
    const firstIdx = data.findIndex(v => v != null);
    const lastIdx = data.length - 1 - [...data].reverse().findIndex(v => v != null);
    return {
      label: c.flag + ' ' + c.name,
      data,
      borderColor: col,
      backgroundColor: hexAlpha(col, 0.12),
      borderWidth: 2.5,
      pointRadius: 3,
      pointHoverRadius: 6,
      fill: false,
      tension: 0.35,
      spanGaps: true,
      _firstIdx: firstIdx,
      _lastIdx: lastIdx >= 0 ? lastIdx : -1,
    };
  });

  dChart = new Chart(canvas.getContext('2d'), {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true, maintainAspectRatio: false, animation: { duration: 400 },
      interaction: { mode: 'index', intersect: false },
      plugins: {
        legend: {
          display: true,
          labels: { color: '#7a8fa8', font: { size: 12 }, boxWidth: 20, padding: 16 }
        },
        tooltip: {
          callbacks: { label: c => '  ' + c.dataset.label + ': ' + ind.fmt(c.raw) },
          backgroundColor: '#1a2332', borderColor: 'rgba(77,217,232,.2)', borderWidth: 1,
          titleColor: '#e8edf4', bodyColor: '#4dd9e8', padding: 12, cornerRadius: 10,
        },
        datalabels: {
          display: function(ctx) {
            const ds = ctx.dataset;
            return ctx.dataIndex === ds._firstIdx || ctx.dataIndex === ds._lastIdx;
          },
          anchor: 'end',
          align: function(ctx) {
            return ctx.dataIndex === ctx.dataset._firstIdx ? 'left' : 'right';
          },
          color: function(ctx) { return ctx.dataset.borderColor; },
          font: { weight: 'bold', size: 9 },
          formatter: function(value) { return ind.fmt(value); },
          offset: 4,
        }
      },
      scales: {
        x: { grid: { color: 'rgba(255,255,255,.04)' }, ticks: { maxTicksLimit: 8, font: { size: 10 } } },
        y: { grid: { color: 'rgba(255,255,255,.06)' }, ticks: { callback: v => ind.fmt(v), maxTicksLimit: 6, font: { size: 10 } } }
      }
    }
  });
}
```

- [ ] **Step 7: Update `goBack()` — remove old state cleanup**

Replace the old `goBack` function (lines 675-681) with:

```js
function goBack() {
  view = 'compare';
  document.getElementById('vDrill').classList.remove('active');
  document.getElementById('vCompare').classList.add('active');
  document.getElementById('backBtn').classList.add('hidden');
  document.getElementById('navTitle').textContent = 'WorldCompare';
}
```

- [ ] **Step 8: Update `goHome()` — remove cache and old drill state references**

Replace the old `goHome` function (lines 682-687) with:

```js
function goHome() {
  if (view === 'drill') goBack();
  ctrs = []; ind = AREAS[0].inds[0]; area = AREAS[0]; cResults = [];
  renderAreas(); renderInds(); renderCTags(); updCount(); showEmpty();
  document.getElementById('lastUpd').textContent = '';
}
```

- [ ] **Step 9: Register the datalabels plugin globally**

At the top of the `init()` function, add:

```js
function init() {
  Chart.register(ChartDataLabels);
  // Kill Chart.js built-in white-canvas plugin
  // ... rest of init
```

- [ ] **Step 10: Verify drill-down works end-to-end**

Open the app, select PIB + 4 countries, click any bar. Expected:
- Drill opens showing 4 lines (one per country)
- Title shows "PIB — Evolução"
- Labels visible on first and last points of each line
- Back button returns to comparison with same state

- [ ] **Step 11: Commit**

```bash
git add index.html
git commit -m "feat: rework drill-down to show all selected countries simultaneously"
```

---

### Task 5: Final Cleanup and Verification

**Files:**
- Modify: `index.html` (minor cleanup)

- [ ] **Step 1: Remove the loading spinner from compare view**

Since data is now local and loads instantly, the loading spinner in the compare view is no longer needed for normal operation (only for the "Atualizar" flow). Update `showEmpty()`:

```js
function showEmpty() {
  document.getElementById('cLoading').style.display = 'none';
  document.getElementById('cEmpty').style.display = 'flex';
  document.getElementById('cEmpty').innerHTML = '<span class="ei">📊</span>Seleciona indicador e países';
  document.getElementById('cWrap').style.display = 'none';
  document.getElementById('cHint').style.display = 'none';
  document.getElementById('cNoData').style.display = 'none';
}
```

- [ ] **Step 2: Update the `init()` function to load instantly**

Replace the `init` function with:

```js
function init() {
  Chart.register(ChartDataLabels);
  try {
    const bgP = Chart.registry.plugins.get('backgroundColor');
    if (bgP) Chart.unregister(bgP);
  } catch(e) {}
  renderAreas(); renderInds();
  [
    { code: 'PRT', name: 'Portugal', flag: '🇵🇹' },
    { code: 'ESP', name: 'Espanha', flag: '🇪🇸' },
    { code: 'DEU', name: 'Alemanha', flag: '🇩🇪' },
    { code: 'FRA', name: 'França', flag: '🇫🇷' },
  ].forEach(c => addC(c, false));
  renderCTags(); updCount(); loadCompare();
}
```

- [ ] **Step 3: Full end-to-end verification checklist**

Open `index.html` via a local server (`npx serve .`) and verify:

1. Page loads instantly with 4 default countries and PIB comparison
2. Bar chart shows formatted values on each bar (e.g. "$4.07 Tn" for Germany)
3. Germany's value appears inside the bar (since it's >80% width)
4. Switching indicator updates the chart instantly (no loading spinner)
5. Countries with no data show "Sem dados disponíveis para: ..." note below chart
6. Clicking any bar opens drill-down with ALL 4 countries' evolution lines
7. Drill-down shows labels on first and last points of each line
8. Back button returns to comparison with same state
9. "Atualizar" button fetches fresh data from World Bank API
10. "Exportar" button downloads a JSON file with current data
11. Search for countries works (filters from embedded data, instant results)
12. Adding/removing countries works correctly

- [ ] **Step 4: Commit final cleanup**

```bash
git add index.html
git commit -m "chore: final cleanup and verification"
```

- [ ] **Step 5: Add `.superpowers/` to `.gitignore`**

```bash
echo ".superpowers/" >> .gitignore
git add .gitignore
git commit -m "chore: add .superpowers to gitignore"
```
