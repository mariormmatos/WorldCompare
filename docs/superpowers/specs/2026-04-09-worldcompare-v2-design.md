# WorldCompare v2 — Design Spec

## Overview

WorldCompare is a single-page HTML app (hosted on GitHub Pages) that compares country-level indicators using World Bank data. This spec covers 4 improvements: local data embedding for instant loading, data correctness, chart labels, and multi-country drill-down.

**Repository:** `mariormmatos/WorldCompare`
**Stack:** Single HTML file, Chart.js 4.4, vanilla JS
**Hosting:** GitHub Pages (static)

---

## 1. Local Data Embedding

### Problem
The app fetches data from the World Bank API on every interaction, causing noticeable loading delays.

### Solution
Embed all data inline in the HTML as a JS object. Zero API calls during normal use.

### Data Structure
```js
const DATA = {
  meta: { updated: "2026-04-09T14:30:00Z" },
  countries: {
    "PRT": {
      "NY.GDP.MKTP.CD": {
        latest: { value: 287000000000, year: "2024" },
        series: [{ y: 2005, v: 192000000000 }, { y: 2006, v: ... }, ...]
      },
      "SL.UEM.TOTL.ZS": { ... },
      ...
    },
    "ESP": { ... },
    ...
  }
}
```

### Scope
- ~200 countries x 26 indicators x ~20 years of historical data
- Estimated file size: ~1-2MB (acceptable for static hosting)
- Country list sourced from World Bank API (excluding aggregate regions)

### Data Update Mechanism
- **"Atualizar dados" button** in the UI: fetches fresh data from World Bank API, rebuilds `DATA` in memory, and replaces the in-memory dataset for the current session
- **"Exportar dados" button**: downloads the current `DATA` object as a JSON file so the user can regenerate the HTML with fresh data
- A **build script** (Node.js) generates the initial embedded dataset by fetching all data from the World Bank API

### Build Script
- Iterates over all 26 indicators and all countries
- For each country/indicator pair, fetches latest value and 2005-2025 series
- Applies fallback: if `mrv=5` returns no data, tries `mrv=10`
- Outputs the `DATA` object as a JS constant to be embedded in the HTML
- Can be run manually to refresh the static dataset before deploying

---

## 2. Data Correctness

### Problem
Some country/indicator combinations return empty sets, showing as zero or missing bars.

### Solution

**At build time (script):**
- Fallback fetch strategy: `mrv=5` first, then `mrv=10` if empty
- Explicitly mark missing data as `null` (not `0` or omitted)

**At runtime (UI):**
- Bars for countries with `null` data are **omitted** from the comparison chart
- A note appears below the chart: "Sem dados disponíveis para: [flag] [country name]"
- In the drill-down, lines with no data for a country are omitted from that country's series (gaps handled by `spanGaps: true`)
- Formatted display shows "N/D" (não disponível) wherever a value is null

---

## 3. Chart Labels

### Problem
Charts only show values on hover (tooltips). Users want to see concrete numbers at a glance.

### Solution
Use the Chart.js `chartjs-plugin-datalabels` plugin.

**Comparison view (horizontal bars):**
- Each bar shows its formatted value outside the bar (to the right)
- When a bar exceeds ~80% of the chart width, the label moves **inside** the bar (right-aligned, white/light text) to avoid being cut off
- Label color matches the country's palette color (when outside)

**Drill-down view (line chart):**
- Labels shown only on the **first and last data point** of each line
- This provides start/end context without visual clutter across 20 years x N countries
- Intermediate values remain accessible via tooltips on hover

### Implementation
- Add `chartjs-plugin-datalabels` CDN script
- Configure `datalabels.anchor` and `datalabels.align` dynamically based on bar width percentage
- For line charts, use a custom `formatter` + `display` function that only shows labels at index 0 and last index

---

## 4. Drill-Down Multi-Country

### Problem
Currently, clicking a bar opens drill-down for a single country, with manual option to add one more. User expects to see all compared countries' evolution together.

### Solution
Completely rework the drill-down to show **all selected countries** simultaneously.

**New behavior:**
- Clicking any bar in the comparison view opens the drill with ALL currently selected countries
- The drill shows a multi-line chart with one line per country, using the same color palette as the comparison bars
- Title changes to: "[Indicator name] — Evolução" (e.g., "PIB — Evolução")
- The info card at the top shows: indicator name, period covered, number of countries
- The "Comparar com outro país" picker is **removed** (no longer needed)
- Back button returns to comparison view with the same state (same countries, same indicator)

**What gets removed:**
- `dC1`, `dC2` single/dual country drill state
- `openDrill(c, latest)` single-country signature
- Country picker (`cpicker`, `renderChips`, `selC2`, `togglePicker`)
- Single-country info card (`dCountry`, `dVal`, `dYear`)

**What gets added:**
- `openDrill()` takes no arguments — uses current `ctrs` and `ind` state
- Drill info card shows: indicator icon + name, "2005–2024", "N países"
- `loadDrill()` fetches series for all countries in `ctrs`
- `drawDrill(seriesMap)` renders N lines with the same palette used in comparison
- Labels on first/last points per line (as per Section 3)

---

## Technical Notes

### Dependencies
- Chart.js 4.4 (existing, via CDN)
- chartjs-plugin-datalabels (new, via CDN)
- Node.js build script for data generation (new)

### File Structure (after changes)
```
WorldCompare/
  index.html          — main app with embedded DATA
  build/
    generate-data.js  — Node.js script to fetch and embed World Bank data
    package.json      — minimal, just for the build script
```

### Backward Compatibility
- No backward compatibility concerns — single static file, no users depend on API structure
- The app URL and hosting remain unchanged
