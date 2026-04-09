/**
 * generate-data.js
 * Fetches World Bank indicator data for all countries and writes a
 * self-contained data.js file to the project root.
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const WB = "https://api.worldbank.org/v2";

const INDICATORS = [
  "NY.GDP.MKTP.CD",
  "NY.GDP.MKTP.PP.CD",
  "NY.GDP.PCAP.CD",
  "NY.GDP.MKTP.KD.ZG",
  "FP.CPI.TOTL.ZG",
  "GC.DOD.TOTL.GD.ZS",
  "NE.EXP.GNFS.ZS",
  "SL.UEM.TOTL.ZS",
  "SL.UEM.1524.ZS",
  "SL.TLF.CACT.ZS",
  "NY.GNP.PCAP.CD",
  "SP.POP.TOTL",
  "SP.POP.GROW",
  "SP.URB.TOTL.IN.ZS",
  "SP.DYN.TFRT.IN",
  "SM.POP.NETM",
  "SP.DYN.LE00.IN",
  "SP.DYN.IMRT.IN",
  "SE.ADT.LITR.ZS",
  "SE.XPD.TOTL.GD.ZS",
  "SH.XPD.CHEX.GD.ZS",
  "SI.POV.GINI",
  "EG.ELC.ACCS.ZS",
  "EG.FEC.RNEW.ZS",
  "EN.ATM.CO2E.PC",
  "IT.NET.USER.ZS",
  "IT.CEL.SETS.P2",
  "GB.XPD.RSDV.GD.ZS",
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Fetch JSON from the World Bank API (with retries). */
async function wbFetch(url) {
  const maxRetries = 3;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
      const json = await res.json();
      // World Bank returns [metadata, rows] — rows may be null
      if (!Array.isArray(json) || json.length < 2) {
        return [];
      }
      return json[1] || [];
    } catch (err) {
      console.error(`  [attempt ${attempt}/${maxRetries}] ${err.message}`);
      if (attempt === maxRetries) throw err;
      await sleep(1000 * attempt);
    }
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------------------------------------------------------------------------
// Data fetchers
// ---------------------------------------------------------------------------

/** Fetch all countries, filtering out aggregate/region entries. */
async function fetchCountries() {
  console.log("Fetching country list...");
  const url = `${WB}/country?format=json&per_page=400`;
  const rows = await wbFetch(url);
  // Keep only real countries (region.id !== 'NA' means it IS an aggregate)
  const countries = rows.filter((c) => c.region && c.region.id !== "NA");
  console.log(`  Found ${countries.length} countries`);
  return countries;
}

/**
 * Fetch a single indicator for ALL countries in one request.
 * Returns a map: countryCode -> { latest: {value, year}, series: [{y, v}, ...] }
 */
async function fetchIndicatorForAllCountries(indId, countryCodes) {
  const url = `${WB}/country/all/indicator/${indId}?format=json&date=2005:2025&per_page=20000`;
  const rows = await wbFetch(url);

  // Build a set for quick country-code lookup
  const validCodes = new Set(countryCodes);

  // Group rows by country
  const byCountry = {};
  for (const row of rows) {
    const code = row.countryiso3code || (row.country && row.country.id);
    if (!code || !validCodes.has(code)) continue;
    if (row.value === null || row.value === undefined) continue;

    if (!byCountry[code]) byCountry[code] = [];
    byCountry[code].push({ y: parseInt(row.date, 10), v: row.value });
  }

  // For each country, sort by year and pick the latest value
  const result = {};
  for (const [code, points] of Object.entries(byCountry)) {
    points.sort((a, b) => a.y - b.y);
    const latestPoint = points[points.length - 1];
    result[code] = {
      latest: { value: latestPoint.v, year: String(latestPoint.y) },
      series: points,
    };
  }

  return result;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

async function main() {
  console.log("=== WorldCompare Data Generator ===\n");

  // 1. Fetch country list
  const countries = await fetchCountries();
  const countryCodes = countries.map((c) => c.id);

  // Build country name map
  const countryNames = {};
  for (const c of countries) {
    countryNames[c.id] = c.name;
  }

  // 2. Fetch each indicator
  const indicatorData = {}; // indId -> { code -> { latest, series } }

  for (let i = 0; i < INDICATORS.length; i++) {
    const indId = INDICATORS[i];
    console.log(
      `Fetching indicator ${i + 1}/${INDICATORS.length}: ${indId}...`
    );
    try {
      indicatorData[indId] = await fetchIndicatorForAllCountries(
        indId,
        countryCodes
      );
    } catch (err) {
      console.error(`  ERROR fetching ${indId}: ${err.message}`);
      indicatorData[indId] = {};
    }
    // Rate-limit: wait between requests
    if (i < INDICATORS.length - 1) {
      await sleep(500);
    }
  }

  // 3. Assemble the DATA object
  const DATA = {
    meta: { updated: new Date().toISOString() },
    countries: {},
  };

  for (const code of countryCodes) {
    const entry = { _name: countryNames[code] };

    for (const indId of INDICATORS) {
      const indResult = indicatorData[indId][code];
      if (indResult) {
        entry[indId] = indResult;
      }
    }

    // Only include countries that have at least one indicator
    const indicatorKeys = Object.keys(entry).filter((k) => k !== "_name");
    if (indicatorKeys.length > 0) {
      DATA.countries[code] = entry;
    }
  }

  const countryCount = Object.keys(DATA.countries).length;
  console.log(`\nAssembled data for ${countryCount} countries.`);

  // 4. Write data.js to project root
  const outPath = path.resolve(__dirname, "..", "data.js");
  const content = `// Auto-generated by build/generate-data.js on ${DATA.meta.updated}\n// Do not edit manually — re-run: cd build && npm run generate\nconst DATA = ${JSON.stringify(DATA, null, 0)};\n`;

  fs.writeFileSync(outPath, content, "utf-8");
  console.log(`Wrote ${(Buffer.byteLength(content) / 1024 / 1024).toFixed(2)} MB to ${outPath}`);
  console.log("Done!");
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
