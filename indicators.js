// ══════════════════════════════════════════════════
// INDICATORS (World Bank codes) + Format helpers
// ══════════════════════════════════════════════════

function fB(v) {
  if (v==null) return 'N/D';
  const a=Math.abs(v);
  if(a>=1e12) return '$'+(v/1e12).toFixed(2)+' Tn';
  if(a>=1e9)  return '$'+(v/1e9).toFixed(1)+' Bn';
  if(a>=1e6)  return '$'+(v/1e6).toFixed(0)+' M';
  return '$'+v.toFixed(0);
}
function fK(v) { return v==null?'N/D':'$'+Math.round(v).toLocaleString('pt-PT'); }
function fM(v) {
  if(v==null) return 'N/D';
  const a=Math.abs(v);
  if(a>=1e9) return (v/1e9).toFixed(2)+' Bn';
  if(a>=1e6) return (v/1e6).toFixed(1)+' M';
  if(a>=1e3) return (v/1e3).toFixed(0)+' K';
  return v.toFixed(0);
}
function fP(v) { return v==null?'N/D':v.toFixed(1)+' %'; }
function fD(v) { return v==null?'N/D':v.toFixed(1); }

// Short format for compact badges (less chars)
function fShort(v, fmt) {
  if (v == null) return '—';
  if (fmt === fB) {
    const a = Math.abs(v);
    if (a >= 1e12) return '$' + (v/1e12).toFixed(1) + 'T';
    if (a >= 1e9)  return '$' + (v/1e9).toFixed(0) + 'B';
    if (a >= 1e6)  return '$' + (v/1e6).toFixed(0) + 'M';
    return '$' + v.toFixed(0);
  }
  if (fmt === fK) {
    if (Math.abs(v) >= 1000) return '$' + (v/1000).toFixed(0) + 'k';
    return '$' + v.toFixed(0);
  }
  if (fmt === fM) {
    const a = Math.abs(v);
    if (a >= 1e9) return (v/1e9).toFixed(1) + 'B';
    if (a >= 1e6) return (v/1e6).toFixed(0) + 'M';
    if (a >= 1e3) return (v/1e3).toFixed(0) + 'k';
    return v.toFixed(0);
  }
  if (fmt === fP) return v.toFixed(1) + '%';
  return v.toFixed(1);
}

const AREAS = [
  { id:'eco', label:'Economia', icon:'💰', inds:[
    { id:'NY.GDP.MKTP.CD',     name:'PIB',              desc:'Produto Interno Bruto (USD)',         unit:'USD',           higherIsBetter:true,  fmt:fB },
    { id:'NY.GDP.MKTP.PP.CD',  name:'PIB (PPP)',         desc:'Paridade de poder de compra',         unit:'USD',           higherIsBetter:true,  fmt:fB },
    { id:'NY.GDP.PCAP.CD',     name:'PIB per capita',   desc:'PIB por habitante (USD)',              unit:'USD',           higherIsBetter:true,  fmt:fK },
    { id:'NY.GDP.MKTP.KD.ZG',  name:'Crescimento PIB',  desc:'Taxa de crescimento real (%)',         unit:'%',             higherIsBetter:true,  fmt:fP },
    { id:'FP.CPI.TOTL.ZG',     name:'Inflação',          desc:'Variação do índice de preços (%)',     unit:'%',             higherIsBetter:false, fmt:fP },
    { id:'GC.DOD.TOTL.GD.ZS',  name:'Dívida pública',   desc:'Em % do PIB',                          unit:'% PIB',         higherIsBetter:false, fmt:fP },
    { id:'NE.EXP.GNFS.ZS',     name:'Exportações',       desc:'Em % do PIB',                          unit:'% PIB',         higherIsBetter:true,  fmt:fP },
  ]},
  { id:'lab', label:'Trabalho', icon:'👷', inds:[
    { id:'SL.UEM.TOTL.ZS',     name:'Desemprego',        desc:'% da força de trabalho',               unit:'%',             higherIsBetter:false, fmt:fP },
    { id:'SL.UEM.1524.ZS',     name:'Desemprego jovem',  desc:'15-24 anos (%)',                       unit:'%',             higherIsBetter:false, fmt:fP },
    { id:'SL.TLF.CACT.ZS',     name:'Taxa de atividade', desc:'% da pop. em idade ativa',             unit:'%',             higherIsBetter:true,  fmt:fP },
    { id:'NY.GNP.PCAP.CD',     name:'RNB per capita',    desc:'Rendimento Nac. Bruto / habitante',    unit:'USD',           higherIsBetter:true,  fmt:fK },
  ]},
  { id:'dem', label:'Demografia', icon:'👥', inds:[
    { id:'SP.POP.TOTL',        name:'População',          desc:'Número total de habitantes',           unit:'pessoas',       higherIsBetter:null,  fmt:fM },
    { id:'SP.POP.GROW',        name:'Crescimento pop.',   desc:'Taxa de crescimento anual (%)',        unit:'%',             higherIsBetter:null,  fmt:fP },
    { id:'SP.URB.TOTL.IN.ZS',  name:'Pop. urbana',        desc:'% da população total',                 unit:'%',             higherIsBetter:null,  fmt:fP },
    { id:'SP.DYN.TFRT.IN',     name:'Fertilidade',        desc:'Filhos por mulher',                    unit:'filhos/mulher', higherIsBetter:null,  fmt:fD },
    { id:'SM.POP.NETM',        name:'Migração líquida',   desc:'Entradas menos saídas',                unit:'pessoas',       higherIsBetter:null,  fmt:fM },
  ]},
  { id:'soc', label:'Social', icon:'❤', inds:[
    { id:'SP.DYN.LE00.IN',     name:'Esperança de vida',  desc:'Anos à nascença',                      unit:'anos',          higherIsBetter:true,  fmt:fD },
    { id:'SP.DYN.IMRT.IN',     name:'Mort. infantil',     desc:'Por 1000 nados vivos',                 unit:'por 1000',      higherIsBetter:false, fmt:fD },
    { id:'SE.ADT.LITR.ZS',     name:'Literacia',          desc:'% adultos que sabem ler/escrever',     unit:'%',             higherIsBetter:true,  fmt:fP },
    { id:'SE.XPD.TOTL.GD.ZS',  name:'Despesa educação',   desc:'% do PIB',                             unit:'% PIB',         higherIsBetter:true,  fmt:fP },
    { id:'SH.XPD.CHEX.GD.ZS',  name:'Despesa saúde',      desc:'% do PIB',                             unit:'% PIB',         higherIsBetter:true,  fmt:fP },
    { id:'SI.POV.GINI',        name:'Índice Gini',        desc:'Desigualdade (0=igual, 100=máx)',      unit:'índice',        higherIsBetter:false, fmt:fD },
  ]},
  { id:'env', label:'Energia', icon:'⚡', inds:[
    { id:'EG.ELC.ACCS.ZS',     name:'Acesso eletricidade',desc:'% pop. com acesso',                    unit:'%',             higherIsBetter:true,  fmt:fP },
    { id:'EG.FEC.RNEW.ZS',     name:'Renováveis',         desc:'% do consumo final',                   unit:'%',             higherIsBetter:true,  fmt:fP },
    { id:'EN.ATM.CO2E.PC',     name:'CO₂ per capita',     desc:'Toneladas por habitante',              unit:'t',             higherIsBetter:false, fmt:fD },
  ]},
  { id:'tec', label:'Tecnologia', icon:'💻', inds:[
    { id:'IT.NET.USER.ZS',     name:'Internet',            desc:'% da população',                      unit:'%',             higherIsBetter:true,  fmt:fP },
    { id:'IT.CEL.SETS.P2',     name:'Telemóveis',          desc:'Por 100 habitantes',                  unit:'por 100',       higherIsBetter:null,  fmt:fD },
    { id:'GB.XPD.RSDV.GD.ZS',  name:'Invest. I&D',         desc:'% do PIB',                            unit:'% PIB',         higherIsBetter:true,  fmt:fP },
  ]},
];

// Find indicator by id
function findInd(id) {
  for (const a of AREAS) { const i = a.inds.find(x => x.id === id); if (i) return { area: a, ind: i }; }
  return null;
}

// ── Data helpers ────────────────────────────────
function getLatest(code, indId) {
  const entry = DATA.countries[code]?.[indId];
  if (!entry || entry.latest.value == null) return { value: null, year: null };
  return { value: entry.latest.value, year: entry.latest.year };
}
function getSeries(code, indId) {
  const entry = DATA.countries[code]?.[indId];
  if (!entry) return [];
  return entry.series;
}
function getCountryName(code) {
  return DATA.countries[code]?._name || code;
}

// ── List of "real" countries (ISO3 that look like countries, not aggregates) ──
// We'll filter by whether they have a reasonable amount of data and exclude
// aggregates. World Bank dataset contains ~200+ real + ~40 aggregates.
const AGGREGATE_CODES = new Set([
  'WLD','EUU','EMU','OED','HIC','LIC','LMC','LMY','MIC','UMC','HPC','FCS','LDC','LTE','PST','SST',
  'ARB','CEB','CSS','EAP','EAR','EAS','ECA','ECS','FIN','HPC','IBB','IBD','IBT','IDA','IDB','IDX',
  'LAC','LCN','LCR','LMC','LMY','MEA','MNA','NAC','OSS','PSS','SAS','SSA','SSF','TEA','TEC','TLA',
  'TMN','TSA','TSS','EAP','LCR','MNA','SAS','SSA','SST','UMC','EUR','AFE','AFW','LTE','PRE','OED'
]);

function getAllCountries() {
  return Object.entries(DATA.countries)
    .filter(([code]) => !AGGREGATE_CODES.has(code) && code.length === 3)
    .map(([code, c]) => ({ code, name: c._name, flag: flag(code) }));
}

function searchC(q) {
  const ql = q.toLowerCase();
  return getAllCountries()
    .filter(c => c.name.toLowerCase().includes(ql))
    .slice(0, 12);
}
