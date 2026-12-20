// VidyaTrack Web Multi-Level Interactive Rajasthan Map Engine
// Level 1 (Default): Full Rajasthan State Map (41 Districts)
// Level 2: Enlarged District Map (Subdistricts / Tehsils)
// Level 3: Enlarged Subdistrict Map (2011 Census Villages + Schools + Roads)
// Level 4: Enlarged Single Village Map (Selected Village + Mapped Schools + Change Request)
// Includes unrestricted free Pan (Left/Right/Up/Down anywhere) & focal-point Zoom,
// top Back-Navigation Breadcrumbs, and All-User School Village/Tehsil Verification Requests
// (local browser-only preview until Admin approves in Android Verification Queue).

import {
  rtdbGet,
  rtdbPut,
  showToast,
  escapeHtml,
  logWebActivity,
  openBrandedPrintDocument,
  RESULT_VERIFICATION_RTDB_URL,
  RESULT_VERIFICATION_ROOT,
  RAJASTHAN_2011_GEOJSON_BASE,
  RAJASTHAN_2011_TREE_API
} from "./vidyatrack-core.js";

export const RBSE_DISTRICTS = {
  "101": "Ajmer", "102": "Alwar", "103": "Banswara", "104": "Barmer",
  "105": "Bharatpur", "106": "Bhilwara", "107": "Bikaner", "108": "Bundi",
  "109": "Chhittorgarh", "110": "Churu", "111": "Dungarpur", "112": "Jaipur",
  "113": "Jaisalmer", "114": "Jalore", "115": "Jhunjhunu", "116": "Jhalawar",
  "117": "Jodhpur", "118": "Kota", "119": "Nagaur", "120": "Pali",
  "121": "SawaiMadhopur", "122": "Sikar", "123": "Sirohi", "124": "ShriGanganagar",
  "125": "Tonk", "126": "Udaipur", "127": "Dholpur", "128": "Dausa",
  "129": "Baran", "130": "Rajsamand", "131": "Hanumangarh", "132": "Karauli",
  "133": "Pratapgarh", "134": "Balotra", "135": "Beawar", "136": "Deeg",
  "137": "Deedwana-Kuchaman", "138": "Khairthal-Tijara", "139": "Kotputli-Behror",
  "140": "Phalodi", "141": "Salumber"
};

const DISTRICT_TO_REPO_SLOTS = {
  "101": ["Ajmer", "Kekri"],
  "102": ["Alwar"],
  "103": ["Banswara"],
  "104": ["Barmer", "Balotra"],
  "105": ["Bharatpur"],
  "106": ["Bhilwara", "Shahpura"],
  "107": ["Bikaner"],
  "108": ["Bundi"],
  "109": ["Chittorgarh"],
  "110": ["Churu"],
  "111": ["Dungarpur"],
  "112": ["Jaipur", "Dudu"],
  "113": ["Jaisalmer"],
  "114": ["Jalore", "Sanchore"],
  "115": ["Jhunjhunu"],
  "116": ["Jhalawar"],
  "117": ["Jodhpur"],
  "118": ["Kota"],
  "119": ["Nagaur"],
  "120": ["Pali"],
  "121": ["Sawai Madhopur", "Gangapur City"],
  "122": ["Sikar", "Neem Ka Thana"],
  "123": ["Sirohi"],
  "124": ["Sri Ganganagar", "Anupgarh"],
  "125": ["Tonk"],
  "126": ["Udaipur"],
  "127": ["Dholpur"],
  "128": ["Dausa"],
  "129": ["Baran"],
  "130": ["Rajsamand"],
  "131": ["Hanumangarh"],
  "132": ["Karauli"],
  "133": ["Pratapgarh"],
  "134": ["Balotra"],
  "135": ["Beawar", "Ajmer"],
  "136": ["Deeg", "Bharatpur"],
  "137": ["Didwana-Kuchaman", "Nagaur"],
  "138": ["Khairthal-Tijara", "Alwar"],
  "139": ["Kotputli-Behror", "Jaipur"],
  "140": ["Phalodi", "Jodhpur"],
  "141": ["Salumber", "Udaipur"]
};

const TREE_CACHE_KEY = "vt_raj_2011_tree_v1";
const PENDING_SCHOOL_OVERRIDES_KEY = "vt_pending_school_vt_overrides_v1";
const INDIA_50_CACHE_KEY = "vt_india_50_raj_districts_v3";
const INDIA_RAW_BASE = "https://raw.githubusercontent.com/itsmeramtheboss/India/main/";

// Exact 50 Rajasthan District GeoJSON specs from India repo (41 Official + 9 Cancelled inheriting parent fill color)
const INDIA_50_DISTRICT_SPECS = [
  { file: "AJMER.geojson", code: "101", name: "Ajmer", official: true },
  { file: "ALWAR.geojson", code: "102", name: "Alwar", official: true },
  { file: "BALOTRA.geojson", code: "134", name: "Balotra", official: true },
  { file: "BANSWARA.geojson", code: "103", name: "Banswara", official: true },
  { file: "BARAN.geojson", code: "129", name: "Baran", official: true },
  { file: "BARMER.geojson", code: "104", name: "Barmer", official: true },
  { file: "BEAWAR.geojson", code: "135", name: "Beawar", official: true },
  { file: "BHARATPUR.geojson", code: "105", name: "Bharatpur", official: true },
  { file: "BHILWARA.geojson", code: "106", name: "Bhilwara", official: true },
  { file: "BIKANER.geojson", code: "107", name: "Bikaner", official: true },
  { file: "BUNDI.geojson", code: "108", name: "Bundi", official: true },
  { file: "CHITTAURGARH.geojson", code: "109", name: "Chittorgarh", official: true },
  { file: "CHURU.geojson", code: "110", name: "Churu", official: true },
  { file: "DAUSA.geojson", code: "128", name: "Dausa", official: true },
  { file: "DIDWANA-KUCHAMAN.geojson", code: "137", name: "Deedwana-Kuchaman", official: true },
  { file: "DEEG.geojson", code: "136", name: "Deeg", official: true },
  { file: "DHAULPUR.geojson", code: "127", name: "Dholpur", official: true },
  { file: "DUNGARPUR.geojson", code: "111", name: "Dungarpur", official: true },
  { file: "HANUMANGARH.geojson", code: "131", name: "Hanumangarh", official: true },
  { file: "JAIPUR.geojson", code: "112", name: "Jaipur", official: true },
  { file: "JAISALMER.geojson", code: "113", name: "Jaisalmer", official: true },
  { file: "JALOR.geojson", code: "114", name: "Jalore", official: true },
  { file: "JHALAWAR.geojson", code: "116", name: "Jhalawar", official: true },
  { file: "JHUNJHUNUN.geojson", code: "115", name: "Jhunjhunu", official: true },
  { file: "JODHPUR.geojson", code: "117", name: "Jodhpur", official: true },
  { file: "KARAULI.geojson", code: "132", name: "Karauli", official: true },
  { file: "KHAIRTHAL-TIJARA.geojson", code: "138", name: "Khairthal-Tijara", official: true },
  { file: "KOTA.geojson", code: "118", name: "Kota", official: true },
  { file: "KOTPUTLI-BEHROR.geojson", code: "139", name: "Kotputli-Behror", official: true },
  { file: "NAGAUR.geojson", code: "119", name: "Nagaur", official: true },
  { file: "PALI.geojson", code: "120", name: "Pali", official: true },
  { file: "PHALODI.geojson", code: "140", name: "Phalodi", official: true },
  { file: "PRATAPGARH.geojson", code: "133", name: "Pratapgarh", official: true },
  { file: "RAJSAMAND.geojson", code: "130", name: "Rajsamand", official: true },
  { file: "SALUMBAR.geojson", code: "141", name: "Salumber", official: true },
  { file: "SAWAI_MADHOPUR.geojson", code: "121", name: "Sawai Madhopur", official: true },
  { file: "SIKAR.geojson", code: "122", name: "Sikar", official: true },
  { file: "SIROHI.geojson", code: "123", name: "Sirohi", official: true },
  { file: "GANGANAGAR.geojson", code: "124", name: "Sri Ganganagar", official: true },
  { file: "TONK.geojson", code: "125", name: "Tonk", official: true },
  { file: "UDAIPUR.geojson", code: "126", name: "Udaipur", official: true },
  // 9 Cancelled / Non-Official Districts inheriting parent official district color
  { file: "DUDU.geojson", code: "112", name: "Dudu", official: false },
  { file: "KEKRI.geojson", code: "101", name: "Kekri", official: false },
  { file: "SHAHPURA.geojson", code: "106", name: "Shahpura", official: false },
  { file: "NEEM-KA-THANA.geojson", code: "122", name: "Neem Ka Thana", official: false },
  { file: "GANGAPURCITY.geojson", code: "121", name: "Gangapur City", official: false },
  { file: "JAIPUR_GRAMIN.geojson", code: "112", name: "Jaipur Gramin", official: false },
  { file: "JODHPUR_GRAMIN.geojson", code: "117", name: "Jodhpur Gramin", official: false },
  { file: "ANOOPGARH.geojson", code: "124", name: "Anoopgarh", official: false },
  { file: "SANCHORE.geojson", code: "114", name: "Sanchore", official: false }
];

const FALLBACK_REPO_FILES = [
  "Ajmer.geojson", "Alwar.geojson", "Anupgarh.geojson", "Balotra.geojson", "Banswara.geojson",
  "Baran.geojson", "Barmer.geojson", "Beawar.geojson", "Bharatpur.geojson", "Bhilwara.geojson",
  "Bikaner.geojson", "Bundi.geojson", "Chittorgarh.geojson", "Churu.geojson", "Dausa.geojson",
  "Deeg.geojson", "Dholpur.geojson", "Didwana-Kuchaman.geojson", "Dungarpur.geojson",
  "Gangapur City.geojson", "Hanumangarh.geojson", "Jaipur.geojson", "Jaisalmer.geojson",
  "Jalore.geojson", "Jhalawar.geojson", "Jhunjhunu.geojson", "Jodhpur.geojson", "Karauli.geojson",
  "Kekri.geojson", "Khairthal-Tijara.geojson", "Kota.geojson", "Kotputli-Behror.geojson",
  "Nagaur.geojson", "Neem Ka Thana.geojson", "Pali.geojson", "Phalodi.geojson", "Pratapgarh.geojson",
  "Rajsamand.geojson", "Salumber.geojson", "Sanchore.geojson", "Sawai Madhopur.geojson",
  "Shahpura.geojson", "Sikar.geojson", "Sirohi.geojson", "Sri Ganganagar.geojson", "Tonk.geojson",
  "Udaipur.geojson"
];

const PALETTE = ["#fde68a", "#bfdbfe", "#bbf7d0", "#fecdd3", "#ddd6fe", "#fed7aa", "#a5f3fc", "#e9d5ff"];
const DIST_COLORS = [
  "#fde68a", "#bfdbfe", "#bbf7d0", "#fecdd3", "#ddd6fe", "#fed7aa", "#a5f3fc", "#fbcfe8", "#c7d2fe", "#d9f99d"
];

// Calibrated Rajasthan WGS-84 bounds matching Android RajasthanVillageMapManager
const RAJ_MIN_LON = 69.4839;
const RAJ_MAX_LON = 78.2680;
const RAJ_MIN_LAT = 23.0630;
const RAJ_MAX_LAT = 30.1973;
const RAJ_MAP_MARGIN = 28.0;
const RAJ_SCALE_X = (1000.0 - 2.0 * RAJ_MAP_MARGIN) / (RAJ_MAX_LON - RAJ_MIN_LON);
const RAJ_SCALE_Y = (913.8 - 2.0 * RAJ_MAP_MARGIN) / (RAJ_MAX_LAT - RAJ_MIN_LAT);
const ESRI_SATELLITE_TILE_URL = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile";

function lonLatToRajMap(lon, lat) {
  return [
    RAJ_MAP_MARGIN + (lon - RAJ_MIN_LON) * RAJ_SCALE_X,
    RAJ_MAP_MARGIN + (RAJ_MAX_LAT - lat) * RAJ_SCALE_Y
  ];
}

function rajMapToLonLat(mx, my) {
  return [
    RAJ_MIN_LON + (mx - RAJ_MAP_MARGIN) / RAJ_SCALE_X,
    RAJ_MAX_LAT - (my - RAJ_MAP_MARGIN) / RAJ_SCALE_Y
  ];
}

function lonToTileX(lon, z) {
  return ((lon + 180.0) / 360.0) * Math.pow(2, z);
}

function latToTileY(lat, z) {
  const clamped = Math.max(-85.0511, Math.min(85.0511, lat));
  const rad = (clamped * Math.PI) / 180.0;
  return ((1.0 - Math.log(Math.tan(rad) + 1.0 / Math.cos(rad)) / Math.PI) / 2.0) * Math.pow(2, z);
}

function tileXToLon(tx, z) {
  return (tx / Math.pow(2, z)) * 360.0 - 180.0;
}

function tileYToLat(ty, z) {
  const n = Math.PI - (2.0 * Math.PI * ty) / Math.pow(2, z);
  return (180.0 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

function normKey(s) {
  return String(s || "").trim().toLowerCase().replace(/[^a-z0-9]/g, "");
}

function normalize7DigitCode(raw, distCode = "") {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return String(raw || "").trim();
  if (digits.length === 7 && digits.startsWith("1")) return digits;
  const d = String(distCode || "").replace(/\D/g, "");
  const dist3 = d.length === 3 ? d : (d.length > 0 && Number(d) < 100 ? String(Number(d) + 100) : "");
  if (!dist3) return digits;
  const serial = digits.length > 4 ? digits.slice(-4) : digits.padStart(4, "0");
  return `${dist3}${serial}`;
}

function deriveDistFromCode(code) {
  const digits = String(code || "").replace(/\D/g, "");
  if (digits.length === 7 && digits.startsWith("1")) return digits.slice(0, 3);
  if (digits.length === 5) {
    const p2 = Number(digits.slice(0, 2));
    if (p2 >= 1 && p2 <= 49) return String(p2 + 100);
  }
  return "";
}

function colorForName(str) {
  let h = 0;
  const s = String(str || "");
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return PALETTE[Math.abs(h) % PALETTE.length];
}

const RBSE_ARCHIVE_CONFIG_URL = "https://ramnivasbishnoi.github.io/R29/archive_config.json";
const RBSE_DEFAULT_BASE_URL = "https://ramnivasbishnoi.github.io/R29/";
const DEFAULT_RBSE_REPO_RULES = [
  { year: 2026, cls: 10, repo: "R26-10" }, { year: 2026, cls: 12, repo: "R26-12" },
  { year: 2025, cls: 10, repo: "R25-10" }, { year: 2025, cls: 12, repo: "R25-12" },
  { year: 2024, cls: 10, repo: "R24-10" }, { year: 2024, cls: 12, repo: "R24-12" },
  { year: 2023, cls: 10, repo: "R23-10" }, { year: 2023, cls: 12, repo: "R23-12" },
  { year: 2022, cls: 10, repo: "R22-10" }, { year: 2022, cls: 12, repo: "R22-12" },
  { year: 2021, cls: 10, repo: "R21-10" }, { year: 2021, cls: 12, repo: "R21-12" },
  { year: 2020, cls: 10, repo: "R20-10" }, { year: 2020, cls: 12, repo: "R20-12" },
  { year: 2019, cls: 10, repo: "R19-10" }, { year: 2019, cls: 12, repo: "R19-12" },
  { year: 2018, cls: 10, repo: "R18-10" }, { year: 2018, cls: 12, repo: "R18-12" },
  { year: 2017, cls: 10, repo: "R17-10" }, { year: 2017, cls: 12, repo: "R17-12" },
  { year: 2016, cls: 10, repo: "R16-10" }, { year: 2016, cls: 12, repo: "R16-12" },
  { year: 2015, cls: 10, repo: "R15-10" }, { year: 2015, cls: 12, repo: "R15-12" },
  { year: 2014, cls: 10, repo: "R14-10" }, { year: 2014, cls: 12, repo: "R14-12" },
  { year: 2013, cls: 10, repo: "R13-10" }, { year: 2013, cls: 12, repo: "R13-12" },
  { fromYear: 2001, toYear: 2012, repo: "R01" }
];

let mapSqlJsPromise = null;
let mapArchiveConfigCache = null;
const mapDbBytesCache = new Map();
const mapSubjectsCache = new Map();
const mapMasterTotalsCache = new Map();

async function getMapSqlJs() {
  if (mapSqlJsPromise) return mapSqlJsPromise;
  mapSqlJsPromise = new Promise((resolve, reject) => {
    if (typeof window.initSqlJs === "function") {
      window.initSqlJs({ locateFile: (f) => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/${f}` }).then(resolve, reject);
      return;
    }
    const script = document.createElement("script");
    script.src = "https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/sql-wasm.js";
    script.onload = () => {
      if (typeof window.initSqlJs !== "function") {
        reject(new Error("SQLite इंजन लोड नहीं हो सका।"));
        return;
      }
      window.initSqlJs({ locateFile: (f) => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/${f}` }).then(resolve, reject);
    };
    script.onerror = () => reject(new Error("इंटरनेट से SQLite इंजन लोड नहीं हो सका।"));
    document.head.appendChild(script);
  });
  return mapSqlJsPromise;
}

async function fetchMapArchiveConfig() {
  if (mapArchiveConfigCache) return mapArchiveConfigCache;
  try {
    const res = await fetch(`${RBSE_ARCHIVE_CONFIG_URL}?t=${Date.now()}`);
    if (res.ok) {
      mapArchiveConfigCache = await res.json();
      return mapArchiveConfigCache;
    }
  } catch (_) {}
  mapArchiveConfigCache = {
    githubUser: "ramnivasbishnoi",
    fallbackRepo: "R29",
    subjectsUrl: `${RBSE_DEFAULT_BASE_URL}Subjects.db`,
    repoRules: DEFAULT_RBSE_REPO_RULES
  };
  return mapArchiveConfigCache;
}

function resolveMapArchiveBaseUrl(cfg, year, clsNum) {
  const yr = Number(year);
  const c = Number(clsNum);
  const ghUser = String(cfg?.githubUser || "ramnivasbishnoi").trim();
  const repoRules = (Array.isArray(cfg?.repoRules) && cfg.repoRules.length > 0)
    ? cfg.repoRules
    : DEFAULT_RBSE_REPO_RULES;
  for (const r of repoRules) {
    if (r.year !== undefined && Number(r.year) === yr && (r.cls === undefined || r.cls === null || Number(r.cls) === c)) {
      const repo = String(r.repo || "").trim();
      if (repo) return `https://${ghUser}.github.io/${repo}/`;
    }
    if (r.fromYear !== undefined || r.toYear !== undefined) {
      const fy = Number(r.fromYear ?? 0);
      const ty = Number(r.toYear ?? 9999);
      if (yr >= fy && yr <= ty && (r.cls === undefined || r.cls === null || Number(r.cls) === c)) {
        const repo = String(r.repo || "").trim();
        if (repo) return `https://${ghUser}.github.io/${repo}/`;
      }
    }
  }
  const fallbackRepo = String(cfg?.fallbackRepo || "R29").trim();
  return `https://${ghUser}.github.io/${fallbackRepo}/`;
}

function equivalentSchoolCodeVariants(rawCode, distCode = "") {
  const variants = new Set();
  const raw = String(rawCode || "").trim();
  if (raw) variants.add(raw);
  const digits = raw.replace(/\D/g, "");
  if (digits) {
    variants.add(digits);
    const stripped = digits.replace(/^0+/, "");
    if (stripped) variants.add(stripped);
  }
  const dStr = String(distCode || deriveDistFromCode(raw) || "").replace(/\D/g, "");
  const distInt = Number(dStr || 0);
  const norm7 = normalize7DigitCode(raw, distCode);
  if (norm7) {
    variants.add(norm7);
    const serial = norm7.slice(-4);
    if (distInt >= 101 && distInt <= 199) {
      const legacy2 = String(distInt - 100);
      variants.add(`${legacy2}${serial}`);
      variants.add(`${legacy2.padStart(2, "0")}${serial}`);
    }
  }
  return Array.from(variants).filter(Boolean);
}

function decodeRbseResultLabel(codeRaw) {
  const s = String(codeRaw ?? "").trim().replace(/\.0+$/, "").toUpperCase();
  if (s === "1") {
    return { code: "1", label: "Ist Division", shortLabel: "Ist Div", cls: "badge-success", isPass: true, isFirst: true, isSecond: false, isThird: false, isGrace: false, isSupp: false, isFail: false, isAbs: false };
  }
  if (s === "14") {
    return { code: "14", label: "Ist Division with Grace", shortLabel: "Ist Div + Grace", cls: "badge-success", isPass: true, isFirst: true, isSecond: false, isThird: false, isGrace: true, isSupp: false, isFail: false, isAbs: false };
  }
  if (s === "2") {
    return { code: "2", label: "IInd Division", shortLabel: "IInd Div", cls: "badge-primary", isPass: true, isFirst: false, isSecond: true, isThird: false, isGrace: false, isSupp: false, isFail: false, isAbs: false };
  }
  if (s === "24") {
    return { code: "24", label: "IInd Division with Grace", shortLabel: "IInd Div + Grace", cls: "badge-primary", isPass: true, isFirst: false, isSecond: true, isThird: false, isGrace: true, isSupp: false, isFail: false, isAbs: false };
  }
  if (s === "3") {
    return { code: "3", label: "IIIrd Division", shortLabel: "IIIrd Div", cls: "badge-warn", isPass: true, isFirst: false, isSecond: false, isThird: true, isGrace: false, isSupp: false, isFail: false, isAbs: false };
  }
  if (s === "34") {
    return { code: "34", label: "IIIrd Division with Grace", shortLabel: "IIIrd Div + Grace", cls: "badge-warn", isPass: true, isFirst: false, isSecond: false, isThird: true, isGrace: true, isSupp: false, isFail: false, isAbs: false };
  }
  if (s === "5" || s === "PASS" || s === "P") {
    return { code: "5", label: "PASS", shortLabel: "PASS", cls: "badge-success", isPass: true, isFirst: false, isSecond: false, isThird: false, isGrace: false, isSupp: false, isFail: false, isAbs: false };
  }
  if (s === "6" || s.includes("SUPP")) {
    return { code: "6", label: "SUPP.", shortLabel: "SUPP.", cls: "badge-warn", isPass: false, isFirst: false, isSecond: false, isThird: false, isGrace: false, isSupp: true, isFail: false, isAbs: false };
  }
  if (s === "7" || s.includes("ABS")) {
    return { code: "7", label: "ABSENT", shortLabel: "ABSENT", cls: "badge-danger", isPass: false, isFirst: false, isSecond: false, isThird: false, isGrace: false, isSupp: false, isFail: false, isAbs: true };
  }
  if (s === "0" || s.includes("FAIL")) {
    return { code: "0", label: "FAILED", shortLabel: "FAILED", cls: "badge-danger", isPass: false, isFirst: false, isSecond: false, isThird: false, isGrace: false, isSupp: false, isFail: true, isAbs: false };
  }
  const hasGrace = s.includes("GRACE");
  const isFirst = s.includes("FIRST") || /\bIST\b/.test(s) || s.startsWith("I DIV");
  const isSecond = s.includes("SECOND") || /\bIIND\b/.test(s) || s.includes("II DIV");
  const isThird = s.includes("THIRD") || /\bIIIRD\b/.test(s) || s.includes("III DIV");
  const isPassText = isFirst || isSecond || isThird || s.includes("PASS");
  return {
    code: s,
    label: s || "-",
    shortLabel: s || "-",
    cls: isPassText ? (isThird ? "badge-warn" : (isSecond ? "badge-primary" : "badge-success")) : "badge-danger",
    isPass: isPassText,
    isFirst,
    isSecond,
    isThird,
    isGrace: hasGrace,
    isSupp: false,
    isFail: !isPassText && Boolean(s && s !== "-"),
    isAbs: false
  };
}

async function fetchMapSubjectsLookup(SQL, cfg, baseUrl, clsNum) {
  const key = `${clsNum}_${baseUrl}`;
  if (mapSubjectsCache.has(key)) return mapSubjectsCache.get(key);
  const map = new Map();
  const candidates = [
    String(cfg?.subjectsUrl || "").trim(),
    `${baseUrl}Subjects.db`,
    `${RBSE_DEFAULT_BASE_URL}Subjects.db`
  ].filter(Boolean);
  for (const url of candidates) {
    try {
      const resp = await fetch(url);
      if (!resp.ok) continue;
      const buf = new Uint8Array(await resp.arrayBuffer());
      const sdb = new SQL.Database(buf);
      try {
        const res = sdb.exec("SELECT SubjectID, SubjectName, IsExtra, ClassID FROM subjects");
        const rows = res?.[0]?.values || [];
        rows.forEach(([sid, sname, , scid]) => {
          if (sid !== null && sid !== undefined && sname) {
            if (!scid || Number(scid) === Number(clsNum) || !map.has(Number(sid))) {
              map.set(Number(sid), String(sname).trim());
            }
          }
        });
        if (map.size > 0) break;
      } finally {
        sdb.close();
      }
    } catch (_) {}
  }
  mapSubjectsCache.set(key, map);
  return map;
}

function loadLocalPendingOverrides() {
  try {
    const raw = localStorage.getItem(PENDING_SCHOOL_OVERRIDES_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (_) {
    return {};
  }
}

function saveLocalPendingOverrides(mapObj) {
  try {
    localStorage.setItem(PENDING_SCHOOL_OVERRIDES_KEY, JSON.stringify(mapObj || {}));
  } catch (_) {}
}

async function rvRtdbGet(path) {
  const clean = `${RESULT_VERIFICATION_ROOT}/${path}`.replace(/^\/+/, "");
  try {
    const direct = await fetch(`${RESULT_VERIFICATION_RTDB_URL}/${clean}.json`);
    if (direct.ok) return direct.json();
  } catch (_) {}
  return rtdbGet(RESULT_VERIFICATION_RTDB_URL, clean);
}

async function rvRtdbPut(path, data) {
  const clean = `${RESULT_VERIFICATION_ROOT}/${path}`.replace(/^\/+/, "");
  try {
    const direct = await fetch(`${RESULT_VERIFICATION_RTDB_URL}/${clean}.json`, {
      method: "PUT",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(data)
    });
    if (direct.ok) return direct.json();
  } catch (_) {}
  return rtdbPut(RESULT_VERIFICATION_RTDB_URL, clean, data);
}

function buildCompositeVillageKey(districtCode, subdistrictName, villageName) {
  const d = String(districtCode || "").replace(/[^A-Za-z0-9]/g, "") || "rj";
  const s = normKey(subdistrictName).slice(0, 28) || "sub";
  const v = normKey(villageName).slice(0, 40) || "village";
  return `${d}_${s}_${v}`.toLowerCase();
}

export async function mountInteractiveBoardMap(containerEl, session, options = {}) {
  if (!containerEl) return null;

  containerEl.innerHTML = `
    <div class="vt-map-root">
      <div class="vt-map-breadcrumbs" id="vtMapBreadcrumbs"></div>

      <div class="toolbar no-print" style="margin-bottom:8px;">
        <select id="vtMapDistSel" style="flex:1 1 160px;"></select>
        <select id="vtMapSubSel" style="flex:1 1 155px;" disabled>
          <option value="">-- पहले जिला चुनें --</option>
        </select>
        <select id="vtMapVilSel" style="flex:1 1 155px;" disabled>
          <option value="">-- सभी गाँव --</option>
        </select>
        <select id="vtMapYearSel" style="flex:0 1 130px;" title="बोर्ड परीक्षा वर्ष">
          ${Array.from({ length: 26 }, (_, i) => 2026 - i).map((y) => `<option value="${y}" ${y === 2026 ? "selected" : ""}>सत्र/वर्ष ${y}</option>`).join("")}
        </select>
        <select id="vtMapClassSel" style="flex:0 1 128px;" title="बोर्ड कक्षा">
          <option value="10" selected>कक्षा 10 (RBSE)</option>
          <option value="12">कक्षा 12 (RBSE)</option>
        </select>
        <button type="button" class="btn btn-soft btn-sm" id="vtMapSyncBtn">↻ सिंक</button>
      </div>

      <div id="vtMapStatusBanner" class="alert-box alert-info" style="margin-bottom:8px;">
        राजस्थान का नक्शा लोड हो रहा है... किसी भी जिले पर क्लिक करें या ऊपर से चुनें।
      </div>

      <div class="vt-map-stage" id="vtMapStage" style="height:clamp(390px, 60vh, 660px);touch-action:none;">
        <div class="vt-map-controls">
          <button type="button" class="vt-map-ctrl-btn" id="vtIndiaMapBtn" title="पूरे भारत के जिले इसी नक्शे पर दिखाएं" aria-pressed="false" style="display:none;width:auto;padding:0 10px;font-size:11.5px;font-weight:800;white-space:nowrap;background:#0f172a;color:#ffffff;border-color:#94a3b8;">India</button>
          <button type="button" class="vt-map-ctrl-btn" id="vtSatelliteBtn" title="सेटेलाइट दृश्य चालू/बंद करें" aria-pressed="false" style="width:auto;padding:0 10px;font-size:11.5px;font-weight:800;white-space:nowrap;">🛰️ सेटेलाइट</button>
          <button type="button" class="vt-map-ctrl-btn" id="vtZoomInBtn" title="ज़ूम इन">+</button>
          <button type="button" class="vt-map-ctrl-btn" id="vtZoomOutBtn" title="ज़ूम आउट">−</button>
          <button type="button" class="vt-map-ctrl-btn" id="vtZoomResetBtn" title="रीसेट">⟲</button>
          <button type="button" class="vt-map-ctrl-btn" id="vtFullscreenBtn" title="फुलस्क्रीन">⛶</button>
        </div>
        <svg id="vtMapSvg" width="100%" height="100%" viewBox="0 0 1000 720" preserveAspectRatio="xMidYMid meet" style="display:block;cursor:grab;touch-action:none;user-select:none;">
          <g id="vtMapViewportGroup"></g>
        </svg>
        <div class="vt-map-legend" id="vtMapLegend">राजस्थान नक्शा (डिफ़ॉल्ट) • स्लाइड व ज़ूम करें</div>
        <div id="vtSatAttribution" style="display:none;position:absolute;right:8px;bottom:8px;z-index:6;background:rgba(15,23,42,0.82);color:#e2e8f0;font-size:10.5px;font-weight:700;padding:3px 8px;border-radius:6px;pointer-events:none;border:1px solid rgba(148,163,184,0.35);">© Esri World Imagery</div>
      </div>

      <section class="card" style="margin-top:14px;margin-bottom:0;">
        <div class="card-title">
          <span id="vtSchoolsHeading">🏫 विद्यालय सूची (<span id="vtSchoolsCountBadge">0</span>)</span>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <label id="vtAllDistToggleWrap" style="display:none;align-items:center;gap:5px;font-size:12px;font-weight:700;cursor:pointer;">
              <input type="checkbox" id="vtShowAllDistSchoolsCb" style="width:16px;height:16px;" />
              जिले के सभी विद्यालय दिखाएं
            </label>
          </div>
        </div>
        <div class="toolbar">
          <input type="text" id="vtSchoolSearchInput" class="search-box" placeholder="स्कूल कोड, नाम, गाँव या तहसील खोजें..." />
        </div>
        <div id="vtSchoolsListMount" class="loader-wrap">विद्यालय सूची लोड हो रही है...</div>
      </section>
    </div>

    <!-- Non-Outside-Dismissible School Village & Tehsil Change Request Modal (All Users) -->
    <div class="modal-overlay" id="vtSchoolChangeReqModal" role="dialog" aria-modal="true" style="z-index:220;">
      <div class="modal-box" style="max-width:560px;">
        <div class="modal-header">
          <h3>📍 विद्यालय का गाँव व तहसील बदलने का अनुरोध</h3>
          <button type="button" class="btn btn-sm btn-soft" id="vtCloseReqModalX">✕ बंद करें</button>
        </div>
        <div class="modal-body">
          <div id="vtReqSchoolBanner" class="alert-box alert-info" style="margin-bottom:10px;"></div>
          <div class="alert-box alert-warn" style="margin-bottom:10px;font-size:12.5px;">
            ⏳ <strong>सत्यापन नियम:</strong> आपका बदलाव अनुरोध Admin वेरिफिकेशन के लिए भेजा जाएगा।
            जब तक Admin इसे स्वीकृत (Verify) नहीं करते, तब तक यह बदलाव <strong>केवल आपके ब्राउज़र/डिवाइस</strong> पर दिखाई देगा; मुख्य डेटाबेस Admin की स्वीकृति के बाद ही बदलेगा।
          </div>

          <div class="form-group" style="margin-bottom:10px;">
            <label for="vtReqTehsilSelect">1️⃣ उपखंड / तहसील चुनें</label>
            <select id="vtReqTehsilSelect"></select>
          </div>
          <div class="form-group" style="margin-bottom:10px;">
            <label for="vtReqTehsilCustom">या तहसील का नाम लिखें / संपादित करें</label>
            <input type="text" id="vtReqTehsilCustom" placeholder="जैसे: Chohtan, Dhanau, Sanchore..." />
          </div>

          <div class="form-group" style="margin-bottom:8px;">
            <label for="vtReqVillageSearch">2️⃣ 2011 जनगणना गाँव खोजें (<span id="vtReqVillageCount">0</span>)</label>
            <input type="text" id="vtReqVillageSearch" placeholder="गाँव का नाम लिखें..." />
          </div>
          <div id="vtReqVillageList" style="max-height:190px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;padding:6px;background:var(--surface-alt);margin-bottom:10px;"></div>

          <div class="form-group">
            <label for="vtReqVillageManual">या नया गाँव का नाम सीधे दर्ज करें</label>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <input type="text" id="vtReqVillageManual" placeholder="गाँव का नाम लिखें" style="flex:1 1 200px;" />
              <button type="button" class="btn btn-primary btn-sm" id="vtSubmitReqBtn">📨 बदलाव अनुरोध भेजें</button>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-outline btn-sm" id="vtCloseReqModalBtn">बंद करें</button>
        </div>
      </div>
    </div>

    <!-- Live School Board Result Viewer Modal -->
    <div class="modal-overlay" id="vtSchoolResultModal" role="dialog" aria-modal="true" style="z-index:220;">
      <div class="modal-box" style="max-width:920px;max-height:min(92vh, 92dvh);">
        <div class="modal-header">
          <h3 id="vtResModalTitle">🏫 विद्यालय बोर्ड परिणाम</h3>
          <button type="button" class="btn btn-sm btn-soft" id="vtCloseResModalX">✕</button>
        </div>
        <div class="modal-body" id="vtResModalBody" style="display:block;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;flex:1 1 auto;min-height:0;">
          <div style="display:flex;flex-direction:column;gap:10px;">
            <div id="vtResSchoolBanner" class="alert-box alert-info" style="margin:0;font-size:12.5px;"></div>
            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
              <select id="vtResYearSel" style="flex:0 1 124px;">
                ${Array.from({ length: 26 }, (_, i) => 2026 - i).map((y) => `<option value="${y}">वर्ष ${y}</option>`).join("")}
              </select>
              <select id="vtResClassSel" style="flex:0 1 122px;">
                <option value="10">कक्षा 10वीं</option>
                <option value="12">कक्षा 12वीं</option>
              </select>
              <button type="button" class="btn btn-primary btn-sm" id="vtResReloadBtn">🔍 परिणाम देखें</button>
              <button type="button" class="btn btn-accent btn-sm" id="vtResPdfBtn" disabled>🖨️ पूरा विद्यालय रिजल्ट PDF</button>
              <input type="text" id="vtResSearchInput" placeholder="नाम या रोल नं. खोजें..." style="flex:1 1 160px;" />
              <select id="vtResSortSel" style="flex:0 1 150px;">
                <option value="MARKS_DESC">अंक: उच्च → निम्न</option>
                <option value="ROLL_ASC">रोल नंबर क्रम</option>
                <option value="NAME_ASC">नाम क्रम (A–Z)</option>
              </select>
            </div>
            <div id="vtResKpiRow" class="kpi-grid" style="margin-bottom:2px;display:none;"></div>
            <div id="vtResBodyMount" class="loader-wrap">डेटा लोड करने के लिए तैयार...</div>
          </div>
        </div>
        <div class="modal-footer" style="justify-content:space-between;">
          <button type="button" class="btn btn-accent btn-sm" id="vtResFooterPdfBtn" disabled>🖨️ पूरा विद्यालय रिजल्ट PDF</button>
          <button type="button" class="btn btn-outline btn-sm" id="vtCloseResModalBtn">बंद करें</button>
        </div>
      </div>
    </div>

    <!-- Subject-Wise Marksheet Sub-Modal -->
    <div class="modal-overlay" id="vtStudentMarksheetModal" role="dialog" aria-modal="true" style="z-index:260;">
      <div class="modal-box" style="max-width:680px;max-height:min(92vh, 92dvh);">
        <div class="modal-header">
          <h3 id="vtMsTitle">📄 विद्यार्थी अंकतालिका</h3>
          <button type="button" class="btn btn-sm btn-soft" id="vtCloseMsX">✕</button>
        </div>
        <div class="modal-body" id="vtMsBody" style="display:block;overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;touch-action:pan-y;flex:1 1 auto;min-height:0;"></div>
        <div class="modal-footer" style="justify-content:space-between;">
          <button type="button" class="btn btn-primary btn-sm" id="vtMsPrintBtn">🖨️ अंकतालिका PDF</button>
          <button type="button" class="btn btn-outline btn-sm" id="vtCloseMsBtn">बंद करें</button>
        </div>
      </div>
    </div>
  `;

  const $ = (id) => containerEl.querySelector(`#${id}`);
  const distSel = $("vtMapDistSel");
  const subSel = $("vtMapSubSel");
  const vilSel = $("vtMapVilSel");
  const banner = $("vtMapStatusBanner");
  const crumbsEl = $("vtMapBreadcrumbs");
  const legendEl = $("vtMapLegend");
  const mapRootEl = containerEl.querySelector(".vt-map-root");
  const svgEl = $("vtMapSvg");
  const stageEl = $("vtMapStage");
  const modalEl = $("vtSchoolChangeReqModal");

  // State
  let rajasthanDistrictsData = null; // { w, h, d41, d33 }
  let india50DistrictsList = null;   // Array of 50 India repo districts projected to Rajasthan map space
  let rajasthanSubdistrictsData = null; // { w, h, subs }
  let schoolsRegistry = {};
  let pendingOverrides = loadLocalPendingOverrides();
  let liveRoadsList = [];
  let customVillagesUser = "";
  let customVillagesFiles = [];

  // Map navigation hierarchy: STATE -> DISTRICT -> SUBDISTRICT -> VILLAGE
  let viewLevel = "STATE";
  let selectedDistCode = "";
  let selectedSubdistrict = "";
  let selectedVillageName = "";

  // Cached 2011 village GeoJSON per districtCode
  const districtGeoCache = new Map();
  let loadedDistrictFeatures = [];
  let mapTransform = { scale: 1, tx: 0, ty: 0 };
  let suppressNextPolyClick = false;
  let currentModalSchool = null;
  let satelliteEnabled = false;
  let indiaInlineEnabled = false;
  let indiaStreamingActive = false;
  let indiaStreamFeatures = [];
  let indiaStreamSeen = new Set();
  let currentGeoProjection = null; // { lonLatToSvg(lon, lat), svgToLonLat(sx, sy), minZoom, maxZoom }
  let satTileTimer = null;
  let lastSatTileSig = "";

  function syncSatelliteToggleUi() {
    const satBtn = $("vtSatelliteBtn");
    const indiaBtnEl = $("vtIndiaMapBtn");
    const attrEl = $("vtSatAttribution");
    if (satBtn) {
      satBtn.setAttribute("aria-pressed", satelliteEnabled ? "true" : "false");
      satBtn.textContent = satelliteEnabled ? "🛰️ सेटेलाइट ✓" : "🛰️ सेटेलाइट";
      satBtn.style.background = satelliteEnabled ? "#0284c7" : "";
      satBtn.style.color = satelliteEnabled ? "#ffffff" : "";
      satBtn.style.borderColor = satelliteEnabled ? "#38bdf8" : "";
    }
    // Strictly show "India" button ONLY when Satellite tiles are active
    if (indiaBtnEl) {
      indiaBtnEl.style.display = satelliteEnabled ? "inline-flex" : "none";
      indiaBtnEl.setAttribute("aria-pressed", indiaInlineEnabled ? "true" : "false");
      indiaBtnEl.textContent = indiaInlineEnabled ? "India ✓" : "India";
      indiaBtnEl.style.background = indiaInlineEnabled ? "#0d9488" : "#0f172a";
      indiaBtnEl.style.borderColor = indiaInlineEnabled ? "#99f6e4" : "#94a3b8";
    }
    if (attrEl) {
      attrEl.style.display = satelliteEnabled ? "block" : "none";
    }
    if (stageEl) {
      stageEl.style.background = satelliteEnabled ? "#0f172a" : "";
    }
  }

  function renderSatelliteTilesNow() {
    const satLayer = $("vtSatelliteLayer");
    if (!satLayer) return;
    if (!satelliteEnabled || !currentGeoProjection) {
      if (satLayer.innerHTML) satLayer.innerHTML = "";
      lastSatTileSig = "";
      return;
    }

    const s = Math.max(0.55, mapTransform.scale);
    const visMinX = (0 - mapTransform.tx) / s;
    const visMaxX = (1000 - mapTransform.tx) / s;
    const visMinY = (0 - mapTransform.ty) / s;
    const visMaxY = (720 - mapTransform.ty) / s;

    const [lonTL, latTL] = currentGeoProjection.svgToLonLat(visMinX, visMinY);
    const [lonBR, latBR] = currentGeoProjection.svgToLonLat(visMaxX, visMaxY);

    const minLon = Math.max(-179.9, Math.min(lonTL, lonBR));
    const maxLon = Math.min(179.9, Math.max(lonTL, lonBR));
    const minLat = Math.max(-85.0, Math.min(latTL, latBR));
    const maxLat = Math.min(85.0, Math.max(latTL, latBR));
    const lonSpan = Math.max(1e-5, maxLon - minLon);

    const stagePx = Math.max(360, stageEl?.clientWidth || 800);
    let z = Math.round(Math.log2((360.0 / lonSpan) * (stagePx / 256.0)));
    z = Math.max(currentGeoProjection.minZoom, Math.min(currentGeoProjection.maxZoom, z));

    let maxIdx, xMin, xMax, yMin, yMax;
    while (true) {
      maxIdx = Math.pow(2, z) - 1;
      xMin = Math.max(0, Math.min(maxIdx, Math.floor(lonToTileX(minLon, z))));
      xMax = Math.max(0, Math.min(maxIdx, Math.floor(lonToTileX(maxLon, z))));
      yMin = Math.max(0, Math.min(maxIdx, Math.floor(latToTileY(maxLat, z))));
      yMax = Math.max(0, Math.min(maxIdx, Math.floor(latToTileY(minLat, z))));
      const total = (xMax - xMin + 1) * (yMax - yMin + 1);
      if (total <= 30 || z <= currentGeoProjection.minZoom) break;
      z -= 1;
    }

    const sig = `${viewLevel}|${selectedDistCode}|${selectedSubdistrict}|${selectedVillageName}|${z}|${xMin}:${xMax}|${yMin}:${yMax}`;
    if (sig === lastSatTileSig) return;
    lastSatTileSig = sig;

    const imgs = [];
    for (let tx = xMin; tx <= xMax; tx++) {
      const west = tileXToLon(tx, z);
      const east = tileXToLon(tx + 1, z);
      for (let ty = yMin; ty <= yMax; ty++) {
        const north = tileYToLat(ty, z);
        const south = tileYToLat(ty + 1, z);
        const [sx1, sy1] = currentGeoProjection.lonLatToSvg(west, north);
        const [sx2, sy2] = currentGeoProjection.lonLatToSvg(east, south);
        const x = Math.min(sx1, sx2);
        const y = Math.min(sy1, sy2);
        const w = Math.abs(sx2 - sx1) + 0.4;
        const h = Math.abs(sy2 - sy1) + 0.4;
        if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) continue;
        const url = `${ESRI_SATELLITE_TILE_URL}/${z}/${ty}/${tx}`;
        imgs.push(`<image href="${url}" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" preserveAspectRatio="none" style="pointer-events:none;" />`);
      }
    }
    satLayer.innerHTML = imgs.join("");
  }

  function scheduleSatelliteTileUpdate(delayMs = 130) {
    if (!satelliteEnabled) return;
    if (satTileTimer) clearTimeout(satTileTimer);
    if (delayMs <= 0) {
      satTileTimer = null;
      renderSatelliteTilesNow();
    } else {
      satTileTimer = setTimeout(() => {
        satTileTimer = null;
        renderSatelliteTilesNow();
      }, delayMs);
    }
  }

  // Populate district selector
  distSel.innerHTML = `<option value="">-- राजस्थान (सभी 41 जिले) --</option>` +
    Object.entries(RBSE_DISTRICTS)
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([code, name]) => `<option value="${code}">${escapeHtml(name)} (${code})</option>`)
      .join("");

  // Load static Rajasthan Districts & Subdistricts JSON (copied from Android assets — instant load!)
  async function ensureBaseRajasthanGeo() {
    if (!rajasthanDistrictsData) {
      const res = await fetch("./assets/rajasthan_districts.json");
      if (res.ok) rajasthanDistrictsData = await res.json();
    }
    if (!rajasthanSubdistrictsData) {
      const res = await fetch("./assets/rajasthan_subdistricts.json");
      if (res.ok) rajasthanSubdistrictsData = await res.json();
    }
  }

  function extractProjectedIndiaRings(gj) {
    const feats = Array.isArray(gj?.features) ? gj.features : (gj?.type === "Feature" ? [gj] : []);
    const rings = [];
    let bestArea = 0;
    let bestLbl = [500, 456];
    let totalArea = 0;

    for (const f of feats) {
      const g = f?.geometry;
      if (!g || !g.coordinates) continue;
      const rawPolys = g.type === "Polygon" ? [g.coordinates] : (g.type === "MultiPolygon" ? g.coordinates : []);
      for (const poly of rawPolys) {
        if (!Array.isArray(poly)) continue;
        for (let rIdx = 0; rIdx < poly.length; rIdx++) {
          const ringRaw = poly[rIdx];
          if (!Array.isArray(ringRaw) || ringRaw.length < 3) continue;
          const pts = [];
          let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
          let sumX = 0, sumY = 0;
          // Keep 100% of original GeoJSON vertices (ZERO simplification / point dropping)
          for (let i = 0; i < ringRaw.length; i++) {
            const lon = Number(ringRaw[i][0]);
            const lat = Number(ringRaw[i][1]);
            if (!Number.isFinite(lon) || !Number.isFinite(lat)) continue;
            const [mx, my] = lonLatToRajMap(lon, lat);
            const rx = Math.round(mx * 100) / 100;
            const ry = Math.round(my * 100) / 100;
            pts.push([rx, ry]);
            sumX += rx; sumY += ry;
            if (rx < minX) minX = rx;
            if (rx > maxX) maxX = rx;
            if (ry < minY) minY = ry;
            if (ry > maxY) maxY = ry;
          }
          if (pts.length < 3) continue;
          rings.push(pts);
          // True shoelace area & centroid for outer rings
          if (rIdx === 0) {
            let area2 = 0, cx2 = 0, cy2 = 0;
            for (let i = 0; i < pts.length; i++) {
              const [x0, y0] = pts[i];
              const [x1, y1] = pts[(i + 1) % pts.length];
              const cross = x0 * y1 - x1 * y0;
              area2 += cross;
              cx2 += (x0 + x1) * cross;
              cy2 += (y0 + y1) * cross;
            }
            const polyArea = Math.abs(area2) * 0.5;
            const approxArea = polyArea > 1 ? polyArea : Math.max(1, (maxX - minX) * (maxY - minY));
            totalArea += approxArea;
            if (approxArea > bestArea) {
              bestArea = approxArea;
              if (Math.abs(area2) > 1e-4) {
                bestLbl = [Math.round((cx2 / (3 * area2)) * 100) / 100, Math.round((cy2 / (3 * area2)) * 100) / 100];
              } else {
                bestLbl = [Math.round((sumX / pts.length) * 100) / 100, Math.round((sumY / pts.length) * 100) / 100];
              }
            }
          }
        }
      }
    }
    return rings.length > 0 ? { rings, lbl: bestLbl, area: Math.round(totalArea) } : null;
  }

  async function loadIndia50DistrictsGeoJson() {
    if (Array.isArray(india50DistrictsList) && india50DistrictsList.length >= 40) return india50DistrictsList;
    try {
      const cached = JSON.parse(localStorage.getItem(INDIA_50_CACHE_KEY) || "null");
      if (cached && Date.now() - cached.ts < 24 * 60 * 60 * 1000 && Array.isArray(cached.d50) && cached.d50.length >= 40) {
        india50DistrictsList = cached.d50;
        if (viewLevel === "STATE") renderCurrentMap();
        return india50DistrictsList;
      }
    } catch (_) {}

    const officialColorMap = new Map();
    let colorIdx = 0;
    INDIA_50_DISTRICT_SPECS.forEach((sp) => {
      if (sp.official && !officialColorMap.has(sp.code)) {
        officialColorMap.set(sp.code, colorIdx % DIST_COLORS.length);
        colorIdx++;
      }
    });

    const results = [];
    const batchSize = 10;
    for (let i = 0; i < INDIA_50_DISTRICT_SPECS.length; i += batchSize) {
      const slice = INDIA_50_DISTRICT_SPECS.slice(i, i + batchSize);
      const batch = await Promise.all(slice.map(async (sp) => {
        try {
          const res = await fetch(`${INDIA_RAW_BASE}${encodeURIComponent(sp.file)}`);
          if (!res.ok) return null;
          const gj = await res.json();
          const parsed = extractProjectedIndiaRings(gj);
          if (!parsed) return null;
          return {
            c: sp.code,
            s: sp.name,
            off: sp.official ? 1 : 0,
            col: officialColorMap.get(sp.code) ?? (Number(sp.code) % DIST_COLORS.length),
            r: parsed.rings,
            lbl: parsed.lbl,
            area: parsed.area
          };
        } catch (_) {
          return null;
        }
      }));
      batch.forEach((item) => { if (item) results.push(item); });
    }

    if (results.length >= 40) {
      india50DistrictsList = results;
      try {
        localStorage.setItem(INDIA_50_CACHE_KEY, JSON.stringify({ ts: Date.now(), d50: results }));
      } catch (_) {}
      if (viewLevel === "STATE") {
        renderCurrentMap();
      }
    }
    return india50DistrictsList;
  }

  async function loadCustomVillagesConfigAndRoads() {
    try {
      const cfg = await rvRtdbGet("VillageMapConfig");
      const uname = String(cfg?.githubUsername || "").trim();
      if (/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(uname)) {
        customVillagesUser = uname;
        const tRes = await fetch(`https://api.github.com/repos/${encodeURIComponent(uname)}/villages/git/trees/main?recursive=1`);
        if (tRes.ok) {
          const tree = await tRes.json();
          customVillagesFiles = (tree.tree || [])
            .filter((n) => n.type === "blob" && /\.geojson$/i.test(n.path || ""))
            .map((n) => n.path);
        }
      }
    } catch (_) {}

    try {
      const liveRoot = await rvRtdbGet("VillageMapDetails/Live");
      const parsed = [];
      if (liveRoot && typeof liveRoot === "object") {
        for (const [vKey, vObj] of Object.entries(liveRoot)) {
          if (!vObj || !Array.isArray(vObj.roads)) continue;
          const dCode = String(vKey).split("_")[0] || "";
          for (const rd of vObj.roads) {
            if (!rd || !Array.isArray(rd.points) || rd.points.length < 2) continue;
            parsed.push({
              districtCode: dCode,
              type: String(rd.type || "VR").toUpperCase(),
              number: String(rd.number || "").trim(),
              name: String(rd.name || "").trim(),
              points: rd.points
            });
          }
        }
      }
      liveRoadsList = parsed;
    } catch (_) {}
  }

  function reconcileLocalPendingOverrides() {
    let changed = false;
    for (const [code, ov] of Object.entries(pendingOverrides)) {
      const live = schoolsRegistry[code];
      if (live &&
        normKey(live.villageName) === normKey(ov.villageName) &&
        (!ov.tahasilName || normKey(live.tahasilName) === normKey(ov.tahasilName))
      ) {
        delete pendingOverrides[code];
        changed = true;
      }
    }
    if (changed) saveLocalPendingOverrides(pendingOverrides);
  }

  async function loadSchoolsRegistry(showMsg = false) {
    try {
      const [raw] = await Promise.all([
        rvRtdbGet("Schools"),
        loadCustomVillagesConfigAndRoads()
      ]);
      if (raw && typeof raw === "object") {
        schoolsRegistry = raw;
        reconcileLocalPendingOverrides();
      }
      if (showMsg) {
        showToast(`${Object.keys(schoolsRegistry).length} विद्यालय व ${liveRoadsList.length} सड़क/मार्ग सिंक हुए ✓`);
      }
      renderCurrentMap();
      renderSchoolsList();
    } catch (err) {
      $("vtSchoolsListMount").innerHTML = `<div class="alert-box alert-danger">${escapeHtml(err.message)}</div>`;
    }
  }

  function getSchoolsForDistrict(distCode) {
    const list = [];
    for (const [k, v] of Object.entries(schoolsRegistry || {})) {
      if (!v || typeof v !== "object") continue;
      const entryCode = v.schoolCode || k;
      const canon = normalize7DigitCode(entryCode, v.districtCode || distCode);
      const d = String(v.districtCode || deriveDistFromCode(entryCode) || "");
      if (distCode && d !== distCode) continue;

      const localOv = pendingOverrides[canon] || pendingOverrides[entryCode] || null;
      list.push({
        schoolCode: canon || entryCode,
        schoolName: v.schoolName || `School ${entryCode}`,
        districtCode: d,
        districtName: v.districtName || RBSE_DISTRICTS[d] || "",
        dbTahasilName: String(v.tahasilName || "").trim(),
        dbVillageName: String(v.villageName || "").trim(),
        tahasilName: localOv ? String(localOv.tahasilName || "").trim() : String(v.tahasilName || "").trim(),
        villageName: localOv ? String(localOv.villageName || "").trim() : String(v.villageName || "").trim(),
        hasPendingLocalRequest: Boolean(localOv),
        pendingRequestId: localOv?.requestId || "",
        latitude: Number.isFinite(Number(v.latitude)) ? Number(v.latitude) : null,
        longitude: Number.isFinite(Number(v.longitude)) ? Number(v.longitude) : null
      });
    }
    return list;
  }

  function filterSchoolsBySubAndVillage(allDistSchools, subName, vilName, showAllDist = false) {
    if (showAllDist) return allDistSchools;
    let res = allDistSchools;
    if (subName) {
      const selKey = normKey(subName);
      res = res.filter((s) => {
        if (s.tahasilName) return normKey(s.tahasilName) === selKey;
        return normKey(s.schoolName).includes(selKey);
      });
    }
    if (vilName) {
      const vKey = normKey(vilName);
      res = res.filter((s) => normKey(s.villageName) === vKey);
    }
    return res;
  }

  async function discoverRepoFiles() {
    try {
      const cached = JSON.parse(localStorage.getItem(TREE_CACHE_KEY) || "null");
      if (cached && Date.now() - cached.ts < 3 * 60 * 60 * 1000 && Array.isArray(cached.files) && cached.files.length) {
        return cached.files;
      }
    } catch (_) {}
    try {
      const res = await fetch(RAJASTHAN_2011_TREE_API);
      if (res.ok) {
        const tree = await res.json();
        const files = (tree.tree || [])
          .filter((n) => n.type === "blob" && /\.geojson$/i.test(n.path || ""))
          .map((n) => n.path);
        if (files.length > 0) {
          try { localStorage.setItem(TREE_CACHE_KEY, JSON.stringify({ ts: Date.now(), files })); } catch (_) {}
          return files;
        }
      }
    } catch (_) {}
    return FALLBACK_REPO_FILES;
  }

  function pickProp(props, keys) {
    if (!props) return "";
    for (const k of keys) {
      if (props[k] != null && String(props[k]).trim() !== "") return String(props[k]).trim();
      const low = Object.keys(props).find((pk) => pk.toLowerCase() === k.toLowerCase());
      if (low && props[low] != null && String(props[low]).trim() !== "") return String(props[low]).trim();
    }
    return "";
  }

  function parseGeoJsonFeatures(gj) {
    const feats = Array.isArray(gj?.features) ? gj.features : [];
    const out = [];
    for (const f of feats) {
      const g = f?.geometry;
      if (!g || !g.coordinates) continue;
      const props = f.properties || {};
      const villageName = pickProp(props, ["vilname11", "vilnamsoi", "VILL_NAME", "village", "NAME", "name"]);
      const tehsilName = pickProp(props, ["sdtname", "TEHSIL", "tehsil", "SUB_DIST", "subdistrict", "tahsil", "BLOCK_NAME"]);
      const districtName = pickProp(props, ["dtname", "DISTRICT", "district", "DIST_NAME"]);

      const rawPolys = g.type === "Polygon" ? [g.coordinates] : (g.type === "MultiPolygon" ? g.coordinates : []);
      const rings = [];
      let sumX = 0, sumY = 0, cnt = 0;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const poly of rawPolys) {
        if (!Array.isArray(poly)) continue;
        for (let rIdx = 0; rIdx < poly.length; rIdx++) {
          const ringRaw = poly[rIdx];
          if (!Array.isArray(ringRaw) || ringRaw.length < 3) continue;
          const ringPts = [];
          // Keep 100% of original GeoJSON vertices (ZERO simplification / point dropping)
          for (let i = 0; i < ringRaw.length; i++) {
            const pt = ringRaw[i];
            const x = Number(pt[0]);
            const y = Number(pt[1]);
            if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
            ringPts.push([x, y]);
            if (rIdx === 0) {
              sumX += x; sumY += y; cnt++;
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
          if (ringPts.length >= 3) rings.push(ringPts);
        }
      }
      if (rings.length === 0 || cnt === 0) continue;
      out.push({
        villageName: villageName || "Village",
        tehsilName: tehsilName || "",
        districtName,
        rings,
        cx: sumX / cnt,
        cy: sumY / cnt,
        minX, minY, maxX, maxY
      });
    }
    return out;
  }

  async function ensureDistrict2011VillagesLoaded(distCode) {
    if (!distCode) return [];
    if (districtGeoCache.has(distCode)) {
      loadedDistrictFeatures = districtGeoCache.get(distCode);
      populateSubAndVillageDropdowns();
      return loadedDistrictFeatures;
    }

    const distName = RBSE_DISTRICTS[distCode] || distCode;
    banner.className = "alert-box alert-info";
    banner.textContent = `${distName} की 2011 गाँव सीमाएँ लोड हो रही हैं...`;

    try {
      const allFiles = await discoverRepoFiles();
      const slots = DISTRICT_TO_REPO_SLOTS[distCode] || [distName];
      const chosenPaths = [];
      for (const slot of slots) {
        const target = normKey(slot);
        const match = allFiles.find((p) => {
          const base = p.split("/").pop().replace(/\.geojson$/i, "");
          return normKey(base) === target;
        }) || allFiles.find((p) => normKey(p).includes(target));
        if (match && !chosenPaths.includes(match)) chosenPaths.push(match);
      }

      let combined = [];
      for (let i = 0; i < chosenPaths.length; i++) {
        const fPath = chosenPaths[i];
        const baseName = fPath.split("/").pop();
        const customMatch = customVillagesUser
          ? customVillagesFiles.find((cp) => normKey(cp.split("/").pop()) === normKey(baseName))
          : null;
        let gj = null;
        if (customMatch) {
          try {
            const cUrl = `https://raw.githubusercontent.com/${encodeURIComponent(customVillagesUser)}/villages/main/${customMatch.split("/").map(encodeURIComponent).join("/")}`;
            const cRes = await fetch(cUrl);
            if (cRes.ok) gj = await cRes.json();
          } catch (_) {}
        }
        if (!gj) {
          const url = `${RAJASTHAN_2011_GEOJSON_BASE}/${fPath.split("/").map(encodeURIComponent).join("/")}`;
          const res = await fetch(url);
          if (res.ok) gj = await res.json();
        }
        if (gj) combined = combined.concat(parseGeoJsonFeatures(gj));
      }

      districtGeoCache.set(distCode, combined);
      if (selectedDistCode === distCode) {
        loadedDistrictFeatures = combined;
        populateSubAndVillageDropdowns();
        if (combined.length > 0) {
          banner.className = "alert-box alert-success";
          banner.textContent = `✓ ${distName}: ${combined.length} गाँव लोड हुए — किसी भी उपखंड या गाँव पर क्लिक करें।`;
        }
      }
      return combined;
    } catch (err) {
      banner.className = "alert-box alert-warn";
      banner.textContent = `गाँव नक्शा लोड सूचना: ${err.message}`;
      return [];
    }
  }

  function getSubdistrictListForDistrict(distCode) {
    const names = new Set();
    if (rajasthanSubdistrictsData?.subs) {
      rajasthanSubdistrictsData.subs.forEach((s) => {
        if (String(s.d41) === String(distCode) || String(s.d33) === String(distCode)) {
          if (s.n) names.add(s.n);
        }
      });
    }
    loadedDistrictFeatures.forEach((f) => {
      if (f.tehsilName) names.add(f.tehsilName);
    });
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }

  function populateSubAndVillageDropdowns() {
    if (!selectedDistCode) {
      subSel.disabled = true;
      subSel.innerHTML = `<option value="">-- पहले जिला चुनें --</option>`;
      vilSel.disabled = true;
      vilSel.innerHTML = `<option value="">-- सभी गाँव --</option>`;
      return;
    }
    const subs = getSubdistrictListForDistrict(selectedDistCode);
    subSel.disabled = false;
    subSel.innerHTML = `<option value="">-- सभी उपखंड (${subs.length}) --</option>` +
      subs.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join("");
    if (selectedSubdistrict && subs.some((t) => normKey(t) === normKey(selectedSubdistrict))) {
      const exact = subs.find((t) => normKey(t) === normKey(selectedSubdistrict));
      subSel.value = exact;
    } else {
      subSel.value = "";
    }

    if (selectedSubdistrict && loadedDistrictFeatures.length > 0) {
      const subKey = normKey(selectedSubdistrict);
      const vils = Array.from(new Set(
        loadedDistrictFeatures
          .filter((f) => normKey(f.tehsilName) === subKey)
          .map((f) => f.villageName)
          .filter(Boolean)
      )).sort((a, b) => a.localeCompare(b));
      vilSel.disabled = false;
      vilSel.innerHTML = `<option value="">-- उपखंड के सभी गाँव (${vils.length}) --</option>` +
        vils.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join("");
      vilSel.value = selectedVillageName && vils.includes(selectedVillageName) ? selectedVillageName : "";
    } else {
      vilSel.disabled = true;
      vilSel.innerHTML = `<option value="">-- पहले उपखंड चुनें --</option>`;
    }
  }

  // ==================== NAVIGATION FUNCTIONS (STATE -> DISTRICT -> SUBDISTRICT -> VILLAGE) ====================
  function goToStateLevel() {
    viewLevel = "STATE";
    selectedDistCode = "";
    selectedSubdistrict = "";
    selectedVillageName = "";
    loadedDistrictFeatures = [];
    distSel.value = "";
    mapTransform = { scale: 1, tx: 0, ty: 0 };
    populateSubAndVillageDropdowns();
    renderBreadcrumbs();
    renderCurrentMap();
    renderSchoolsList();
  }

  async function goToDistrictLevel(distCode) {
    if (!distCode) { goToStateLevel(); return; }
    viewLevel = "DISTRICT";
    selectedDistCode = String(distCode);
    selectedSubdistrict = "";
    selectedVillageName = "";
    distSel.value = selectedDistCode;
    mapTransform = { scale: 1, tx: 0, ty: 0 };
    loadedDistrictFeatures = districtGeoCache.get(selectedDistCode) || [];
    populateSubAndVillageDropdowns();
    renderBreadcrumbs();
    renderCurrentMap();
    renderSchoolsList();
    // Auto-preload 2011 villages for this district in background
    if (!districtGeoCache.has(selectedDistCode)) {
      await ensureDistrict2011VillagesLoaded(selectedDistCode);
      if (viewLevel === "DISTRICT" && selectedDistCode === String(distCode)) {
        renderCurrentMap();
      }
    }
  }

  async function goToSubdistrictLevel(subName) {
    if (!selectedDistCode) return;
    if (!subName) { await goToDistrictLevel(selectedDistCode); return; }
    selectedSubdistrict = String(subName).trim();
    selectedVillageName = "";
    viewLevel = "SUBDISTRICT";
    mapTransform = { scale: 1, tx: 0, ty: 0 };
    if (!districtGeoCache.has(selectedDistCode)) {
      renderBreadcrumbs();
      await ensureDistrict2011VillagesLoaded(selectedDistCode);
    } else {
      loadedDistrictFeatures = districtGeoCache.get(selectedDistCode) || [];
    }
    populateSubAndVillageDropdowns();
    renderBreadcrumbs();
    renderCurrentMap();
    renderSchoolsList();
  }

  async function goToVillageLevel(villageName) {
    if (!selectedDistCode || !villageName) return;
    selectedVillageName = String(villageName).trim();
    viewLevel = "VILLAGE";
    mapTransform = { scale: 1, tx: 0, ty: 0 };
    if (!districtGeoCache.has(selectedDistCode)) {
      await ensureDistrict2011VillagesLoaded(selectedDistCode);
    }
    populateSubAndVillageDropdowns();
    renderBreadcrumbs();
    renderCurrentMap();
    renderSchoolsList();
  }

  function renderBreadcrumbs() {
    const distName = RBSE_DISTRICTS[selectedDistCode] || selectedDistCode;
    if (viewLevel === "STATE") {
      crumbsEl.innerHTML = `<span class="vt-crumb-current">🗺️ राजस्थान (41 जिले)</span><span style="font-size:11.5px;color:var(--text-muted);font-weight:600;">किसी भी जिले पर क्लिक करें</span>`;
      return;
    }
    const parts = [];
    if (viewLevel === "VILLAGE") {
      parts.push(`<button type="button" class="vt-crumb-btn" data-nav="back-sub">← उपखंड मैप</button>`);
    } else if (viewLevel === "SUBDISTRICT") {
      parts.push(`<button type="button" class="vt-crumb-btn" data-nav="back-dist">← जिला मैप</button>`);
    } else if (viewLevel === "DISTRICT") {
      parts.push(`<button type="button" class="vt-crumb-btn" data-nav="state">← राजस्थान मैप</button>`);
    }

    parts.push(`<button type="button" class="vt-crumb-btn" data-nav="state">🗺️ राजस्थान</button>`);
    parts.push(`<span>›</span>`);
    if (viewLevel === "DISTRICT") {
      parts.push(`<span class="vt-crumb-current">📍 ${escapeHtml(distName)}</span>`);
    } else {
      parts.push(`<button type="button" class="vt-crumb-btn" data-nav="dist">${escapeHtml(distName)}</button>`);
      parts.push(`<span>›</span>`);
      if (viewLevel === "SUBDISTRICT") {
        parts.push(`<span class="vt-crumb-current">🏛️ ${escapeHtml(selectedSubdistrict)}</span>`);
      } else {
        parts.push(`<button type="button" class="vt-crumb-btn" data-nav="sub">${escapeHtml(selectedSubdistrict)}</button>`);
        parts.push(`<span>›</span>`);
        parts.push(`<span class="vt-crumb-current">🏡 ${escapeHtml(selectedVillageName)}</span>`);
      }
    }
    crumbsEl.innerHTML = parts.join(" ");

    crumbsEl.querySelectorAll("[data-nav]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nav = btn.getAttribute("data-nav");
        if (nav === "state") goToStateLevel();
        else if (nav === "dist" || nav === "back-dist") goToDistrictLevel(selectedDistCode);
        else if (nav === "sub" || nav === "back-sub") goToSubdistrictLevel(selectedSubdistrict);
      });
    });
  }

  // ==================== UNRESTRICTED FREE PAN & FOCAL-POINT ZOOM ====================
  function clampMapTransform() {
    const s = Math.min(30, Math.max(0.55, mapTransform.scale));
    mapTransform.scale = s;
    // Allow sliding ANY corner/edge of the map freely across the viewport (only keep 120px edge on screen!)
    const minTx = 120 - 1000 * s;
    const maxTx = 880;
    const minTy = 100 - 720 * s;
    const maxTy = 620;
    mapTransform.tx = Math.min(Math.max(mapTransform.tx, minTx), maxTx);
    mapTransform.ty = Math.min(Math.max(mapTransform.ty, minTy), maxTy);
  }

  function applySvgViewportTransform() {
    const g = $("vtMapViewportGroup");
    if (!g) return;
    const s = mapTransform.scale;
    g.setAttribute("transform", `translate(${mapTransform.tx.toFixed(2)} ${mapTransform.ty.toFixed(2)}) scale(${s.toFixed(4)})`);

    // Keep village & school names clearly readable on phones & desktops while still scaling smoothly on zoom
    const labelDivisor = s > 1 ? Math.pow(s, 0.84) : Math.pow(Math.max(0.55, s), 0.45);
    const pinDivisor = s > 1 ? Math.pow(s, 0.80) : 1;
    const strokeDivisor = s > 1 ? Math.pow(s, 0.78) : 1;

    g.querySelectorAll(".vt-map-label").forEach((el) => {
      const baseFont = Number(el.getAttribute("data-base-font") || 12);
      const baseSw = Number(el.getAttribute("data-base-sw") || 2.4);
      el.setAttribute("font-size", Math.max(2.2, baseFont / labelDivisor).toFixed(2));
      el.style.strokeWidth = `${Math.max(0.45, baseSw / labelDivisor).toFixed(2)}px`;
      const ay = el.getAttribute("data-anchor-y");
      const dy = el.getAttribute("data-base-dy");
      if (ay !== null && dy !== null) {
        el.setAttribute("y", (Number(ay) + (Number(dy) / pinDivisor)).toFixed(2));
      }
    });

    g.querySelectorAll(".vt-map-pin").forEach((el) => {
      const baseR = Number(el.getAttribute("data-base-r") || 6);
      const baseSw = Number(el.getAttribute("data-base-sw") || 1.5);
      el.setAttribute("r", Math.max(1.1, baseR / pinDivisor).toFixed(2));
      el.setAttribute("stroke-width", Math.max(0.25, baseSw / pinDivisor).toFixed(2));
    });

    g.querySelectorAll(".vt-geo-poly").forEach((el) => {
      const baseSw = Number(el.getAttribute("data-base-sw") || 0.9);
      el.setAttribute("stroke-width", Math.max(0.10, baseSw / strokeDivisor).toFixed(3));
    });

    g.querySelectorAll(".vt-road-line").forEach((el) => {
      const baseSw = Number(el.getAttribute("data-base-sw") || 2.5);
      el.setAttribute("stroke-width", Math.max(0.28, baseSw / Math.pow(Math.max(1, s), 0.72)).toFixed(2));
    });

    g.querySelectorAll(".vt-road-badge").forEach((el) => {
      const cx = Number(el.getAttribute("data-cx") || 0);
      const cy = Number(el.getAttribute("data-cy") || 0);
      const sc = 1 / Math.pow(Math.max(1, s), 0.92);
      el.setAttribute("transform", `translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${sc.toFixed(3)})`);
    });

    if (satelliteEnabled) {
      scheduleSatelliteTileUpdate(130);
    }
  }

  function buildRoadSvg(proj, minX, maxX, minY, maxY, spanX, spanY) {
    const ROAD_STYLES = {
      NH: { core: "#fde047", casing: "#b45309", badgeBg: "#facc15", badgeTxt: "#111827", w: 3.4, dash: "" },
      SH: { core: "#4ade80", casing: "#166534", badgeBg: "#15803d", badgeTxt: "#ffffff", w: 2.8, dash: "" },
      MDR: { core: "#60a5fa", casing: "#1e40af", badgeBg: "#1d4ed8", badgeTxt: "#ffffff", w: 2.3, dash: "" },
      VR: { core: "#fb923c", casing: "#9a3412", badgeBg: "#ea580c", badgeTxt: "#ffffff", w: 1.9, dash: "" },
      BIKE_TRAIL: { core: "#b45309", casing: "#fef3c7", badgeBg: "#78350f", badgeTxt: "#ffffff", w: 1.7, dash: "6,4" },
      PAGDANDI: { core: "#57534e", casing: "#f5f5f4", badgeBg: "#57534e", badgeTxt: "#ffffff", w: 1.4, dash: "2,3" }
    };
    const roadSvg = [];
    const padLon = spanX * 0.25, padLat = spanY * 0.25;
    for (const rd of liveRoadsList) {
      if (rd.districtCode && selectedDistCode && rd.districtCode !== selectedDistCode && rd.type !== "NH") continue;
      const pts = rd.points.filter((p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1])));
      if (pts.length < 2) continue;
      const inView = pts.some(([lon, lat]) => lon >= minX - padLon && lon <= maxX + padLon && lat >= minY - padLat && lat <= maxY + padLat);
      if (!inView) continue;
      const st = ROAD_STYLES[rd.type] || ROAD_STYLES.VR;
      const dLine = "M" + pts.map(([lon, lat]) => {
        const [rx, ry] = proj(Number(lon), Number(lat));
        return `${rx.toFixed(1)},${ry.toFixed(1)}`;
      }).join("L");
      const dashAttr = st.dash ? ` stroke-dasharray="${st.dash}"` : "";
      roadSvg.push(`<path class="vt-road-line" data-base-sw="${(st.w + 1.5).toFixed(1)}" d="${dLine}" fill="none" stroke="${st.casing}" stroke-width="${(st.w + 1.5).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"${dashAttr} style="pointer-events:none;" />`);
      roadSvg.push(`<path class="vt-road-line" data-base-sw="${st.w.toFixed(1)}" d="${dLine}" fill="none" stroke="${st.core}" stroke-width="${st.w.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"${dashAttr} style="pointer-events:none;" />`);
      const mid = pts[Math.floor(pts.length / 2)];
      const [mx, my] = proj(Number(mid[0]), Number(mid[1]));
      const label = escapeHtml((rd.number || rd.type).slice(0, 10));
      roadSvg.push(`<g class="vt-road-badge" data-cx="${mx.toFixed(1)}" data-cy="${my.toFixed(1)}" transform="translate(${mx.toFixed(1)} ${my.toFixed(1)})" style="pointer-events:none;"><rect x="-18" y="-7" width="36" height="14" rx="3" fill="${st.badgeBg}" stroke="${st.casing}" stroke-width="1" /><text x="0" y="3" text-anchor="middle" font-size="8" font-weight="800" fill="${st.badgeTxt}">${label}</text></g>`);
    }
    return roadSvg;
  }

  // ==================== RENDER ALL 4 MAP LEVELS ====================
  function renderCurrentMap() {
    const g = $("vtMapViewportGroup");
    if (!g) return;

    // LEVEL 1: RAJASTHAN STATE MAP (DEFAULT — prefers India Repo 50-District GeoJSON boundaries!)
    if (viewLevel === "STATE") {
      const usingIndia50 = Array.isArray(india50DistrictsList) && india50DistrictsList.length >= 40;
      const dists = usingIndia50
        ? india50DistrictsList
        : (rajasthanDistrictsData?.d41 || rajasthanDistrictsData?.d33 || []);
      if (!dists.length) {
        g.innerHTML = `<text x="500" y="360" text-anchor="middle" fill="#475569" font-size="16" font-weight="700">राजस्थान का नक्शा लोड हो रहा है...</text>`;
        return;
      }
      const mapW = usingIndia50 ? 1000 : Number(rajasthanDistrictsData?.w || 1000);
      const mapH = usingIndia50 ? 913.8 : Number(rajasthanDistrictsData?.h || 913.8);
      const pad = 18;
      const sc = Math.min((1000 - pad * 2) / mapW, (720 - pad * 2) / mapH);
      const ox = (1000 - mapW * sc) / 2;
      const oy = (720 - mapH * sc) / 2;
      const pxy = (x, y) => [ox + x * sc, oy + y * sc];

      currentGeoProjection = {
        lonLatToSvg: (lon, lat) => {
          const [mx, my] = lonLatToRajMap(lon, lat);
          return pxy(mx, my);
        },
        svgToLonLat: (sx, sy) => rajMapToLonLat((sx - ox) / sc, (sy - oy) / sc),
        minZoom: 5,
        maxZoom: 13
      };
      lastSatTileSig = "";
      syncSatelliteToggleUi();

      const parts = [];
      const labels = [];
      const polyOpacity = satelliteEnabled ? "0.16" : "0.90";
      const polyStroke = satelliteEnabled ? "#f8fafc" : "#1e293b";
      const lblFill = satelliteEnabled ? "#ffffff" : "#0f172a";
      const lblHalo = satelliteEnabled ? "#0f172a" : "#ffffff";
      dists.forEach((d, idx) => {
        const dStr = (d.r || []).map((ring) =>
          "M" + ring.map(([x, y]) => {
            const [px, py] = pxy(x, y);
            return `${px.toFixed(1)},${py.toFixed(1)}`;
          }).join("L") + "Z"
        ).join(" ");
        const fill = DIST_COLORS[(Number(d.col ?? idx)) % DIST_COLORS.length];
        parts.push(`<path class="vt-geo-poly" data-base-sw="${satelliteEnabled ? "1.45" : "1.25"}" data-dist="${escapeHtml(d.c)}" d="${dStr}" fill="${fill}" fill-rule="evenodd" fill-opacity="${polyOpacity}" stroke="${polyStroke}" stroke-width="${satelliteEnabled ? "1.45" : "1.25"}" style="cursor:pointer;" />`);
        if (Array.isArray(d.lbl) && d.lbl.length >= 2) {
          const [lx, ly] = pxy(d.lbl[0], d.lbl[1]);
          const fSize = d.area > 14000 ? 15.2 : (d.area > 6000 ? 13.0 : 10.8);
          labels.push(`<text class="vt-map-label" data-base-font="${fSize}" data-base-sw="${satelliteEnabled ? "3.2" : "2.8"}" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-size="${fSize}" font-weight="800" fill="${lblFill}" style="pointer-events:none;paint-order:stroke;stroke:${lblHalo};stroke-width:${satelliteEnabled ? "3.2px" : "2.8px"};">${escapeHtml(d.s || RBSE_DISTRICTS[d.c] || d.c)}</text>`);
        }
      });

      g.innerHTML = `<g id="vtSatelliteLayer"></g><g id="vtIndiaInlineLayer"></g>` + parts.join("") + labels.join("");
      clampMapTransform();
      applySvgViewportTransform();
      if (satelliteEnabled) renderSatelliteTilesNow();
      if (satelliteEnabled && indiaInlineEnabled) renderIndiaInlineLayer();
      banner.className = "alert-box alert-info";
      banner.textContent = "🗺️ राजस्थान के किसी भी जिले पर क्लिक करें — ज़ूम व चारों दिशाओं में स्लाइड करें।";
      legendEl.textContent = usingIndia50
        ? `राजस्थान नक्शा (India 50-जिला सीमा) • क्लिक कर जिला नक्शा खोलें`
        : `राजस्थान नक्शा • ${dists.length} जिले • क्लिक कर जिला नक्शा खोलें`;

      g.querySelectorAll(".vt-geo-poly[data-dist]").forEach((el) => {
        el.addEventListener("click", () => {
          if (suppressNextPolyClick) { suppressNextPolyClick = false; return; }
          goToDistrictLevel(el.getAttribute("data-dist"));
        });
      });
      return;
    }

    // LEVEL 2: ENLARGED DISTRICT SUBDISTRICTS MAP
    if (viewLevel === "DISTRICT") {
      const distName = RBSE_DISTRICTS[selectedDistCode] || selectedDistCode;
      const allSubs = (rajasthanSubdistrictsData?.subs || []).filter(
        (s) => String(s.d41) === String(selectedDistCode) || String(s.d33) === String(selectedDistCode)
      );

      // Prefer authentic district subdistrict polygons (instant & clean); fallback to 2011 features grouped by tehsil
      if (allSubs.length > 0) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        allSubs.forEach((s) => (s.r || []).forEach((ring) => ring.forEach(([x, y]) => {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        })));
        const spanX = Math.max(1, maxX - minX);
        const spanY = Math.max(1, maxY - minY);
        const pad = 28;
        const sc = Math.min((1000 - pad * 2) / spanX, (720 - pad * 2) / spanY);
        const ox = pad + ((1000 - pad * 2) - spanX * sc) / 2;
        const oy = pad + ((720 - pad * 2) - spanY * sc) / 2;
        const pxy = (x, y) => [ox + (x - minX) * sc, oy + (y - minY) * sc];

        currentGeoProjection = {
          lonLatToSvg: (lon, lat) => {
            const [mx, my] = lonLatToRajMap(lon, lat);
            return pxy(mx, my);
          },
          svgToLonLat: (sx, sy) => rajMapToLonLat(minX + (sx - ox) / sc, minY + (sy - oy) / sc),
          minZoom: 7,
          maxZoom: 16
        };
        lastSatTileSig = "";
        syncSatelliteToggleUi();

        const distSchools = getSchoolsForDistrict(selectedDistCode);
        const parts = [];
        const labels = [];
        const schoolPins = [];
        const subOpacity = satelliteEnabled ? "0.18" : "0.88";
        const subStroke = satelliteEnabled ? "#f8fafc" : "#1e293b";
        const subLblFill = satelliteEnabled ? "#ffffff" : "#0f172a";
        const subLblHalo = satelliteEnabled ? "#0f172a" : "#ffffff";
        const subCentroidByKey = new Map();

        allSubs.forEach((s) => {
          const dStr = (s.r || []).map((ring) =>
            "M" + ring.map(([x, y]) => {
              const [px, py] = pxy(x, y);
              return `${px.toFixed(1)},${py.toFixed(1)}`;
            }).join("L") + "Z"
          ).join(" ");
          const fill = colorForName(s.n);
          const subSchCount = filterSchoolsBySubAndVillage(distSchools, s.n, "").length;
          parts.push(`<path class="vt-geo-poly" data-base-sw="${satelliteEnabled ? "1.8" : "1.5"}" data-sub="${escapeHtml(s.n)}" d="${dStr}" fill="${fill}" fill-opacity="${subOpacity}" stroke="${subStroke}" stroke-width="${satelliteEnabled ? "1.8" : "1.5"}" style="cursor:pointer;" />`);
          if (Array.isArray(s.lbl) && s.lbl.length >= 2) {
            const [lx, ly] = pxy(s.lbl[0], s.lbl[1]);
            subCentroidByKey.set(normKey(s.n), [lx, ly]);
            labels.push(`<text class="vt-map-label" data-base-font="15.5" data-base-sw="${satelliteEnabled ? "3.6" : "3.2"}" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-size="15.5" font-weight="800" fill="${subLblFill}" style="pointer-events:none;paint-order:stroke;stroke:${subLblHalo};stroke-width:${satelliteEnabled ? "3.6px" : "3.2px"};">${escapeHtml(s.n)}${subSchCount > 0 ? ` (${subSchCount})` : ""}</text>`);
          }
        });

        // Plot linked schools directly on District map even when Village GeoJSON is NOT downloaded
        const linkedDistSchools = distSchools.filter((sch) => String(sch.villageName || "").trim().length > 0);
        const placedCountBySub = new Map();
        linkedDistSchools.forEach((sch) => {
          const lat = Number(sch.latitude);
          const lon = Number(sch.longitude);
          let sx = null;
          let sy = null;
          if (Number.isFinite(lat) && Number.isFinite(lon) && lat >= 22 && lat <= 31 && lon >= 68 && lon <= 79) {
            const [mx, my] = lonLatToRajMap(lon, lat);
            [sx, sy] = pxy(mx, my);
          } else {
            const subK = normKey(sch.tahasilName || sch.subdistrictName || sch.tehsilName || "");
            const basePt = subCentroidByKey.get(subK);
            if (basePt) {
              const idx = placedCountBySub.get(subK) || 0;
              placedCountBySub.set(subK, idx + 1);
              const angle = (idx * 2.39996);
              const rad = 16 + Math.min(44, Math.floor(idx / 5) * 14);
              sx = basePt[0] + Math.cos(angle) * rad;
              sy = basePt[1] + 18 + Math.sin(angle) * (rad * 0.72);
            }
          }
          if (sx !== null && sy !== null && Number.isFinite(sx) && Number.isFinite(sy)) {
            const sName = String(sch.schoolName || sch.name || sch.schoolCode || "School").trim();
            const vName = String(sch.villageName || "").trim();
            const shortName = sName.length > 26 ? `${sName.slice(0, 25)}…` : sName;
            const pinLabel = vName ? `${shortName} (${vName})` : shortName;
            schoolPins.push(
              `<g class="vt-dist-school-pin" data-code="${escapeHtml(sch.schoolCode)}" style="pointer-events:auto;cursor:pointer;">` +
              `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="6" fill="#15803d" stroke="#ffffff" stroke-width="2" />` +
              `<text class="vt-map-label" data-base-font="10.5" data-base-sw="2.8" x="${sx.toFixed(1)}" y="${(sy - 9).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#14532d" style="paint-order:stroke;stroke:#ffffff;stroke-width:2.8px;">${escapeHtml(pinLabel)}</text>` +
              `</g>`
            );
          }
        });

        g.innerHTML = `<g id="vtSatelliteLayer"></g>` + parts.join("") + labels.join("") + schoolPins.join("");
        clampMapTransform();
        applySvgViewportTransform();
        if (satelliteEnabled) renderSatelliteTilesNow();
        const pinSummary = schoolPins.length > 0 ? ` • 🏫 ${schoolPins.length} विद्यालय पिन (क्लिक कर रिजल्ट देखें)` : "";
        legendEl.textContent = `जिला: ${distName} • ${allSubs.length} उपखंड${pinSummary} • किसी भी उपखंड पर क्लिक कर गाँव नक्शा खोलें`;
        g.querySelectorAll(".vt-dist-school-pin[data-code]").forEach((pinEl) => {
          pinEl.addEventListener("click", (e) => {
            e.stopPropagation();
            if (suppressNextPolyClick) { suppressNextPolyClick = false; return; }
            const code = pinEl.getAttribute("data-code");
            const sch = distSchools.find((x) => x.schoolCode === code);
            if (sch) openSchoolResultModal(sch);
          });
        });
        g.querySelectorAll(".vt-geo-poly[data-sub]").forEach((el) => {
          el.addEventListener("click", () => {
            if (suppressNextPolyClick) { suppressNextPolyClick = false; return; }
            goToSubdistrictLevel(el.getAttribute("data-sub"));
          });
        });
        return;
      }

      // Fallback if district subdistricts weren't in bundled JSON: render loaded 2011 district polygons directly
      if (loadedDistrictFeatures.length > 0) {
        renderVillagePolygonsSet(g, loadedDistrictFeatures, null, false);
      } else {
        g.innerHTML = `<text x="500" y="360" text-anchor="middle" fill="#475569" font-size="16" font-weight="700">${escapeHtml(distName)} का नक्शा लोड हो रहा है...</text>`;
      }
      return;
    }

    // LEVEL 3: ENLARGED SUBDISTRICT VILLAGES MAP
    if (viewLevel === "SUBDISTRICT") {
      if (!loadedDistrictFeatures.length) {
        g.innerHTML = `<text x="500" y="360" text-anchor="middle" fill="#475569" font-size="16" font-weight="700">${escapeHtml(selectedSubdistrict)} के गाँव लोड हो रहे हैं...</text>`;
        return;
      }
      const subKey = normKey(selectedSubdistrict);
      const subFeats = loadedDistrictFeatures.filter((f) => normKey(f.tehsilName) === subKey);
      const feats = subFeats.length ? subFeats : loadedDistrictFeatures;
      renderVillagePolygonsSet(g, feats, null, false);
      return;
    }

    // LEVEL 4: ENLARGED SINGLE VILLAGE MAP
    if (viewLevel === "VILLAGE") {
      if (!loadedDistrictFeatures.length) {
        g.innerHTML = `<text x="500" y="360" text-anchor="middle" fill="#475569" font-size="16" font-weight="700">${escapeHtml(selectedVillageName)} का नक्शा लोड हो रहा है...</text>`;
        return;
      }
      const vKey = normKey(selectedVillageName);
      const subKey = normKey(selectedSubdistrict);
      const targetFeat = loadedDistrictFeatures.find((f) =>
        normKey(f.villageName) === vKey && (!subKey || normKey(f.tehsilName) === subKey)
      ) || loadedDistrictFeatures.find((f) => normKey(f.villageName) === vKey);

      if (!targetFeat) {
        goToSubdistrictLevel(selectedSubdistrict);
        return;
      }
      // Show target village zoomed huge + immediate neighbor outlines for context
      const padLon = Math.max(0.015, (targetFeat.maxX - targetFeat.minX) * 0.45);
      const padLat = Math.max(0.015, (targetFeat.maxY - targetFeat.minY) * 0.45);
      const neighbors = loadedDistrictFeatures.filter((f) =>
        f !== targetFeat &&
        f.maxX >= targetFeat.minX - padLon && f.minX <= targetFeat.maxX + padLon &&
        f.maxY >= targetFeat.minY - padLat && f.minY <= targetFeat.maxY + padLat
      );
      renderVillagePolygonsSet(g, [targetFeat], neighbors, true);
    }
  }

  function renderVillagePolygonsSet(g, primaryFeats, neighborFeats = null, isSingleVillage = false) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    primaryFeats.forEach((f) => {
      if (f.minX < minX) minX = f.minX;
      if (f.maxX > maxX) maxX = f.maxX;
      if (f.minY < minY) minY = f.minY;
      if (f.maxY > maxY) maxY = f.maxY;
    });
    const spanX = Math.max(0.005, maxX - minX);
    const spanY = Math.max(0.005, maxY - minY);
    const pad = isSingleVillage ? 56 : 26;
    const boxW = 1000 - pad * 2;
    const boxH = 720 - pad * 2;
    const scaleFit = Math.min(boxW / spanX, boxH / spanY);
    const offX = pad + (boxW - spanX * scaleFit) / 2;
    const offY = pad + (boxH - spanY * scaleFit) / 2;
    const proj = (lon, lat) => [offX + (lon - minX) * scaleFit, offY + (maxY - lat) * scaleFit];

    currentGeoProjection = {
      lonLatToSvg: proj,
      svgToLonLat: (sx, sy) => [minX + (sx - offX) / scaleFit, maxY - (sy - offY) / scaleFit],
      minZoom: isSingleVillage ? 12 : 9,
      maxZoom: 18
    };
    lastSatTileSig = "";
    syncSatelliteToggleUi();

    const distSchools = getSchoolsForDistrict(selectedDistCode);
    const scopedSchools = filterSchoolsBySubAndVillage(distSchools, selectedSubdistrict, isSingleVillage ? selectedVillageName : "");
    const villageSchoolsMap = new Map();
    scopedSchools.forEach((s) => {
      if (!s.villageName) return;
      const vk = normKey(s.villageName);
      if (!villageSchoolsMap.has(vk)) villageSchoolsMap.set(vk, []);
      villageSchoolsMap.get(vk).push(s);
    });

    const parts = [];
    const labels = [];
    const satHalo = satelliteEnabled ? "#0f172a" : "#ffffff";

    // Subtle neighboring villages in single-village view
    if (isSingleVillage && Array.isArray(neighborFeats)) {
      for (const nf of neighborFeats) {
        const dStr = nf.rings.map((ring) =>
          "M" + ring.map(([x, y]) => {
            const [px, py] = proj(x, y);
            return `${px.toFixed(1)},${py.toFixed(1)}`;
          }).join("L") + "Z"
        ).join(" ");
        parts.push(`<path class="vt-geo-poly" data-base-sw="${satelliteEnabled ? "0.95" : "0.7"}" data-vil="${escapeHtml(nf.villageName)}" data-teh="${escapeHtml(nf.tehsilName)}" d="${dStr}" fill="${satelliteEnabled ? "#0f172a" : "#f1f5f9"}" fill-rule="evenodd" fill-opacity="${satelliteEnabled ? "0.10" : "0.75"}" stroke="${satelliteEnabled ? "#cbd5e1" : "#94a3b8"}" stroke-width="${satelliteEnabled ? "0.95" : "0.7"}" style="cursor:pointer;" />`);
        const [nlx, nly] = proj(nf.cx, nf.cy);
        labels.push(`<text class="vt-map-label" data-base-font="12.5" data-base-sw="2.8" x="${nlx.toFixed(1)}" y="${nly.toFixed(1)}" text-anchor="middle" font-size="12.5" font-weight="700" fill="${satelliteEnabled ? "#e2e8f0" : "#475569"}" style="pointer-events:none;paint-order:stroke;stroke:${satHalo};stroke-width:2.8px;">${escapeHtml(nf.villageName)}</text>`);
      }
    }

    for (const f of primaryFeats) {
      const dStr = f.rings.map((ring) =>
        "M" + ring.map(([x, y]) => {
          const [px, py] = proj(x, y);
          return `${px.toFixed(1)},${py.toFixed(1)}`;
        }).join("L") + "Z"
      ).join(" ");

      const vKey = normKey(f.villageName);
      const linkedList = villageSchoolsMap.get(vKey) || [];
      const hasSchool = linkedList.length > 0;
      const fill = isSingleVillage ? "#fef9c3" : (hasSchool ? "#fde047" : colorForName(f.tehsilName || f.villageName));
      const stroke = satelliteEnabled
        ? (isSingleVillage ? "#38bdf8" : (hasSchool ? "#facc15" : "#e2e8f0"))
        : (isSingleVillage ? "#1d4ed8" : (hasSchool ? "#b91c1c" : "#334155"));
      const sw = isSingleVillage ? (satelliteEnabled ? "2.8" : "2.4") : (hasSchool ? "1.7" : (satelliteEnabled ? "0.95" : "0.75"));
      const fOpacity = satelliteEnabled ? (isSingleVillage ? "0.12" : "0.18") : "0.90";
      parts.push(`<path class="vt-geo-poly" data-base-sw="${sw}" data-vil="${escapeHtml(f.villageName)}" data-teh="${escapeHtml(f.tehsilName)}" d="${dStr}" fill="${fill}" fill-rule="evenodd" fill-opacity="${fOpacity}" stroke="${stroke}" stroke-width="${sw}" style="cursor:pointer;" />`);

      const [lx, ly] = proj(f.cx, f.cy);
      if (isSingleVillage) {
        labels.push(`<text class="vt-map-label" data-base-font="21" data-base-sw="4.2" x="${lx.toFixed(1)}" y="${(ly - 26).toFixed(1)}" text-anchor="middle" font-size="21" font-weight="800" fill="${satelliteEnabled ? "#fef08a" : "#0f2f5c"}" style="pointer-events:none;paint-order:stroke;stroke:${satHalo};stroke-width:4.2px;">🏡 ${escapeHtml(f.villageName)}</text>`);
        linkedList.forEach((sc, idx) => {
          let sx, sy;
          if (sc.latitude && sc.longitude && sc.latitude >= 20 && sc.latitude <= 35 && sc.longitude >= 65 && sc.longitude <= 85) {
            [sx, sy] = proj(sc.longitude, sc.latitude);
          } else {
            const angle = (idx / Math.max(1, linkedList.length)) * Math.PI * 2;
            const radius = linkedList.length > 1 ? 56 : 0;
            sx = lx + Math.cos(angle) * radius;
            sy = ly + 22 + Math.sin(angle) * (radius * 0.72);
          }
          const pinCol = sc.hasPendingLocalRequest ? "#d97706" : "#15803d";
          labels.push(`<circle class="vt-map-pin vt-school-pin-hit" data-code="${escapeHtml(sc.schoolCode)}" data-base-r="8.5" data-base-sw="2.2" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="8.5" fill="${pinCol}" stroke="#ffffff" stroke-width="2.2" style="cursor:pointer;" />`);
          labels.push(`<text class="vt-map-label vt-school-label vt-school-pin-hit" data-code="${escapeHtml(sc.schoolCode)}" data-base-font="15.5" data-base-sw="3.5" data-anchor-y="${sy.toFixed(1)}" data-base-dy="-14" x="${sx.toFixed(1)}" y="${(sy - 14).toFixed(1)}" text-anchor="middle" font-size="15.5" font-weight="800" fill="${satelliteEnabled ? "#86efac" : "#14532d"}" style="cursor:pointer;paint-order:stroke;stroke:${satHalo};stroke-width:3.5px;">🏫 ${idx + 1}. ${escapeHtml(sc.schoolName.slice(0, 38))}</text>`);
        });
      } else if (hasSchool) {
        const coordSchools = linkedList.filter((s) => s.latitude && s.longitude && s.latitude >= 20 && s.latitude <= 35 && s.longitude >= 65 && s.longitude <= 85);
        if (coordSchools.length > 0) {
          coordSchools.forEach((sc) => {
            const [sx, sy] = proj(sc.longitude, sc.latitude);
            labels.push(`<circle class="vt-map-pin vt-school-pin-hit" data-code="${escapeHtml(sc.schoolCode)}" data-base-r="6.2" data-base-sw="1.6" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="6.2" fill="${sc.hasPendingLocalRequest ? "#d97706" : "#15803d"}" stroke="#ffffff" stroke-width="1.6" style="cursor:pointer;" />`);
            labels.push(`<text class="vt-map-label vt-school-label vt-school-pin-hit" data-code="${escapeHtml(sc.schoolCode)}" data-base-font="12.5" data-base-sw="3.0" data-anchor-y="${sy.toFixed(1)}" data-base-dy="-9.5" x="${sx.toFixed(1)}" y="${(sy - 9.5).toFixed(1)}" text-anchor="middle" font-size="12.5" font-weight="800" fill="${satelliteEnabled ? "#86efac" : "#14532d"}" style="cursor:pointer;paint-order:stroke;stroke:${satHalo};stroke-width:3.0px;">🏫 ${escapeHtml(sc.schoolName.slice(0, 28))}</text>`);
          });
        } else {
          const firstSch = linkedList[0];
          const schLabel = linkedList.length === 1
            ? firstSch.schoolName.slice(0, 32)
            : `${firstSch.schoolName.slice(0, 24)} (+${linkedList.length - 1})`;
          labels.push(`<circle class="vt-map-pin vt-school-pin-hit" data-code="${escapeHtml(firstSch.schoolCode)}" data-base-r="6.0" data-base-sw="1.5" cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="6.0" fill="#dc2626" stroke="#ffffff" stroke-width="1.5" style="cursor:pointer;" />`);
          labels.push(`<text class="vt-map-label vt-school-label vt-school-pin-hit" data-code="${escapeHtml(firstSch.schoolCode)}" data-base-font="12.5" data-base-sw="3.1" data-anchor-y="${ly.toFixed(1)}" data-base-dy="-9.5" x="${lx.toFixed(1)}" y="${(ly - 9.5).toFixed(1)}" text-anchor="middle" font-size="12.5" font-weight="800" fill="${satelliteEnabled ? "#fef08a" : "#7f1d1d"}" style="cursor:pointer;paint-order:stroke;stroke:${satHalo};stroke-width:3.1px;">🏫 ${escapeHtml(schLabel)}</text>`);
        }
      } else if (primaryFeats.length <= 240) {
        labels.push(`<text class="vt-map-label vt-village-label" data-base-font="11.2" data-base-sw="${satelliteEnabled ? "2.8" : "2.4"}" x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="middle" font-size="11.2" font-weight="700" fill="${satelliteEnabled ? "#ffffff" : "#0f172a"}" style="pointer-events:none;paint-order:stroke;stroke:${satHalo};stroke-width:${satelliteEnabled ? "2.8px" : "2.4px"};">${escapeHtml(f.villageName)}</text>`);
      }
    }

    const roadSvg = buildRoadSvg(proj, minX, maxX, minY, maxY, spanX, spanY);
    g.innerHTML = `<g id="vtSatelliteLayer"></g>` + parts.join("") + roadSvg.join("") + labels.join("");
    clampMapTransform();
    applySvgViewportTransform();
    if (satelliteEnabled) renderSatelliteTilesNow();

    if (isSingleVillage) {
      legendEl.textContent = `🏡 गाँव: ${selectedVillageName} (${selectedSubdistrict}) • ${scopedSchools.length} विद्यालय (नाम/पिन पर क्लिक कर रिजल्ट देखें)`;
    } else {
      legendEl.textContent = `${selectedSubdistrict ? selectedSubdistrict + " • " : ""}${primaryFeats.length} गाँव • गाँव पर क्लिक कर ज़ूम करें या स्कूल पिन पर क्लिक कर रिजल्ट देखें`;
    }

    g.querySelectorAll(".vt-school-pin-hit[data-code]").forEach((hitEl) => {
      hitEl.addEventListener("click", (e) => {
        e.stopPropagation();
        if (suppressNextPolyClick) { suppressNextPolyClick = false; return; }
        const code = hitEl.getAttribute("data-code");
        const sch = distSchools.find((x) => x.schoolCode === code);
        if (sch) openSchoolResultModal(sch);
      });
    });

    g.querySelectorAll(".vt-geo-poly[data-vil]").forEach((el) => {
      el.addEventListener("click", () => {
        if (suppressNextPolyClick) { suppressNextPolyClick = false; return; }
        const vName = el.getAttribute("data-vil");
        const tName = el.getAttribute("data-teh");
        if (viewLevel === "DISTRICT" && tName) {
          goToSubdistrictLevel(tName);
        } else if (vName) {
          if (tName && !selectedSubdistrict) selectedSubdistrict = tName;
          goToVillageLevel(vName);
        }
      });
    });
  }

  // ==================== SCHOOLS LIST & ALL-USER VILLAGE/TEHSIL REQUEST MODAL ====================
  function renderSchoolsList() {
    const mount = $("vtSchoolsListMount");
    const countBadge = $("vtSchoolsCountBadge");
    const headingEl = $("vtSchoolsHeading");
    const toggleWrap = $("vtAllDistToggleWrap");
    const showAllDistCb = $("vtShowAllDistSchoolsCb");

    toggleWrap.style.display = (viewLevel === "VILLAGE" || viewLevel === "SUBDISTRICT") ? "inline-flex" : "none";
    const showAllDist = Boolean(showAllDistCb?.checked);

    if (!selectedDistCode) {
      countBadge.textContent = "0";
      headingEl.innerHTML = `🏫 विद्यालय सूची (<span id="vtSchoolsCountBadge">0</span>)`;
      mount.innerHTML = `<div class="empty-state">विद्यालय सूची देखने व गाँव/तहसील बदलाव का अनुरोध भेजने के लिए ऊपर राजस्थान के नक्शे से कोई जिला चुनें।</div>`;
      return;
    }

    const distName = RBSE_DISTRICTS[selectedDistCode] || selectedDistCode;
    const distSchools = getSchoolsForDistrict(selectedDistCode);
    const q = String($("vtSchoolSearchInput").value || "").trim().toLowerCase();
    let filtered = filterSchoolsBySubAndVillage(
      distSchools,
      viewLevel === "SUBDISTRICT" || viewLevel === "VILLAGE" ? selectedSubdistrict : "",
      viewLevel === "VILLAGE" ? selectedVillageName : "",
      showAllDist
    );
    if (q) {
      filtered = filtered.filter((s) =>
        s.schoolCode.toLowerCase().includes(q) ||
        s.schoolName.toLowerCase().includes(q) ||
        s.villageName.toLowerCase().includes(q) ||
        s.tahasilName.toLowerCase().includes(q)
      );
    }
    filtered.sort((a, b) => a.schoolName.localeCompare(b.schoolName));

    const scopeTitle = showAllDist
      ? `जिला ${distName} के सभी विद्यालय`
      : (viewLevel === "VILLAGE"
        ? `गाँव ${selectedVillageName} के विद्यालय`
        : (viewLevel === "SUBDISTRICT" ? `उपखंड ${selectedSubdistrict} के विद्यालय` : `जिला ${distName} के विद्यालय`));

    headingEl.innerHTML = `🏫 ${escapeHtml(scopeTitle)} (<span id="vtSchoolsCountBadge">${filtered.length}</span>)`;

    if (filtered.length === 0) {
      mount.innerHTML = `
        <div class="empty-state">
          इस चयन में अभी कोई विद्यालय लिंक नहीं है।
          ${viewLevel === "VILLAGE" || viewLevel === "SUBDISTRICT" ? `<br><small>किसी अन्य विद्यालय को इस गाँव/तहसील में जोड़ने का अनुरोध भेजने के लिए ऊपर <strong>"जिले के सभी विद्यालय दिखाएं"</strong> पर टिक करें।</small>` : ""}
        </div>
      `;
      return;
    }

    mount.innerHTML = filtered.slice(0, 180).map((s) => `
      <div class="vt-school-card" style="margin-bottom:9px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
          <div style="flex:1 1 240px;min-width:0;">
            <div class="vt-school-result-link" data-code="${escapeHtml(s.schoolCode)}" style="font-weight:800;font-size:14.5px;color:#123666;cursor:pointer;">
              🏫 ${escapeHtml(s.schoolName)}
            </div>
            <div style="font-size:12px;color:var(--text-muted);margin-top:3px;">
              कोड: <strong>${escapeHtml(s.schoolCode)}</strong>
              ${s.tahasilName ? ` • तहसील: <strong>${escapeHtml(s.tahasilName)}</strong>` : ""}
              ${s.villageName ? ` • गाँव: <span class="badge badge-success">📍 ${escapeHtml(s.villageName)}</span>` : ` • <span class="badge badge-warn">गाँव लिंक नहीं</span>`}
            </div>
            ${s.hasPendingLocalRequest ? `
              <div style="margin-top:4px;font-size:11.5px;font-weight:700;color:#b45309;background:#fef3c7;border:1px solid #fcd34d;display:inline-block;padding:2px 8px;border-radius:6px;">
                ⏳ बदलाव अनुरोध लंबित (Admin वेरिफिकेशन तक केवल आपके डिवाइस पर दृश्यमान)
              </div>
            ` : ""}
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <button type="button" class="btn btn-primary btn-sm vt-view-result-btn" data-code="${escapeHtml(s.schoolCode)}">
              📊 बोर्ड रिजल्ट
            </button>
            <button type="button" class="btn btn-soft btn-sm vt-req-change-btn" data-code="${escapeHtml(s.schoolCode)}">
              📍 गाँव व तहसील बदलें
            </button>
          </div>
        </div>
      </div>
    `).join("");

    mount.querySelectorAll(".vt-view-result-btn, .vt-school-result-link").forEach((el) => {
      el.addEventListener("click", () => {
        const code = el.getAttribute("data-code");
        const school = distSchools.find((x) => x.schoolCode === code);
        if (school) openSchoolResultModal(school);
      });
    });

    mount.querySelectorAll(".vt-req-change-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const code = btn.getAttribute("data-code");
        const school = distSchools.find((x) => x.schoolCode === code);
        if (school) openChangeRequestModal(school);
      });
    });
  }

  // ==================== SCHOOL BOARD RESULT MODAL & SUBJECT MARKSHEET ====================
  const resModalEl = $("vtSchoolResultModal");
  const msModalEl = $("vtStudentMarksheetModal");
  let activeResultSchool = null;
  let activeResultRows = [];
  let activeResultCols = [];
  let activeSubjectsLookup = new Map();
  let activeStudentRowForMs = null;
  let activeFallbackSchoolRanks = new Map();
  let activeRankStats = {
    year: 2026,
    clsNum: 10,
    distName: "",
    centreCode: "",
    resultDate: "-",
    globalTotal: 0,
    globalStreamTotals: {},
    districtTotal: 0,
    districtStreamTotals: {},
    centreTotal: 0,
    centreStreamTotals: {},
    schoolTotal: 0,
    schoolStreamTotals: {}
  };

  $("vtCloseResModalX").addEventListener("click", () => resModalEl.classList.remove("open"));
  $("vtCloseResModalBtn").addEventListener("click", () => resModalEl.classList.remove("open"));
  $("vtCloseMsX").addEventListener("click", () => msModalEl.classList.remove("open"));
  $("vtCloseMsBtn").addEventListener("click", () => msModalEl.classList.remove("open"));
  msModalEl.addEventListener("click", (e) => { if (e.target === msModalEl) msModalEl.classList.remove("open"); });

  function pickRowVal(row, cols, ...candidates) {
    for (const cName of candidates) {
      const hit = cols.find((c) => c.toLowerCase() === cName.toLowerCase());
      if (hit && row[hit] !== null && row[hit] !== undefined && String(row[hit]).trim() !== "") {
        return String(row[hit]).trim();
      }
    }
    return "";
  }

  function decodeStreamCode(raw) {
    const s = String(raw ?? "").trim().replace(/\.0+$/, "").toUpperCase();
    if (s === "1" || s === "ARTS") return { code: "1", name: "ARTS", short: "ARTS", prefix: "ART" };
    if (s === "2" || s === "COMMERCE" || s === "COMM") return { code: "2", name: "COMMERCE", short: "COMM", prefix: "COM" };
    if (s === "3" || s === "SCIENCE" || s === "SCI") return { code: "3", name: "SCIENCE", short: "SCI", prefix: "SCI" };
    return { code: "", name: s && s !== "0" && s !== "NONE" ? s : "", short: s && s !== "0" && s !== "NONE" ? s : "", prefix: "" };
  }

  function decodeRegTypeCode(raw) {
    const s = String(raw ?? "").trim().replace(/\.0+$/, "").toUpperCase();
    if (s === "1") return "Regular";
    if (s === "2") return "Private";
    return s && s !== "NONE" ? s : "";
  }

  function decodeGenderCode(raw) {
    const s = String(raw ?? "").trim().replace(/\.0+$/, "").toUpperCase();
    if (s === "1" || s === "GIRL" || s === "FEMALE" || s === "F") return "Girl";
    if (s === "2" || s === "BOY" || s === "MALE" || s === "M") return "Boy";
    return "";
  }

  function cleanRankToken(raw) {
    const s = String(raw ?? "").trim();
    if (!s || s === "0" || s === "-" || s.toLowerCase() === "none") return "";
    return s.replace(/^#/, "");
  }

  function formatOutOfNum(n) {
    const num = Number(n || 0);
    if (!Number.isFinite(num) || num <= 0) return "";
    try {
      return num.toLocaleString("en-IN");
    } catch (_) {
      return String(num);
    }
  }

  function computeSchoolFallbackRanks(rows, cols) {
    const out = new Map();
    if (!Array.isArray(rows) || rows.length === 0) return out;
    const items = rows.map((r, idx) => {
      const roll = pickRowVal(r, cols, "Roll", "RollNo", "Roll_No") || `__idx_${idx}`;
      const grand = Number(pickRowVal(r, cols, "GrandTotal", "Total", "Marks") || 0);
      const pct = Number(pickRowVal(r, cols, "PassPercent", "Percent", "Percentage").replace(/%/g, "").trim() || 0);
      const dec = decodeRbseResultLabel(pickRowVal(r, cols, "Result", "Division", "Status"));
      const stInfo = decodeStreamCode(pickRowVal(r, cols, "Stream", "Faculty"));
      const scoreKey = grand > 0 ? Math.round(grand) : Math.round(pct * 100);
      return { roll, scoreKey, pct, isPass: dec.isPass, streamCode: stInfo.code, streamPrefix: stInfo.prefix };
    });

    const assignDense = (list) => {
      const sorted = [...list].sort((a, b) => (b.scoreKey - a.scoreKey) || (b.pct - a.pct));
      const resMap = new Map();
      let rank = 0;
      let prevKey = null;
      sorted.forEach((it) => {
        if (prevKey === null || it.scoreKey < prevKey) {
          rank += 1;
          prevKey = it.scoreKey;
        }
        resMap.set(it.roll, String(rank));
      });
      return resMap;
    };

    const schMap = assignDense(items);
    const streamGroups = new Map();
    items.forEach((it) => {
      if (it.isPass && it.streamCode) {
        if (!streamGroups.has(it.streamCode)) streamGroups.set(it.streamCode, []);
        streamGroups.get(it.streamCode).push(it);
      }
    });
    const schStreamMaps = new Map();
    streamGroups.forEach((grp, code) => schStreamMaps.set(code, assignDense(grp)));

    items.forEach((it) => {
      let schStreamRank = "";
      if (it.streamCode && schStreamMaps.has(it.streamCode)) {
        const sr = schStreamMaps.get(it.streamCode).get(it.roll);
        if (sr) schStreamRank = it.streamPrefix ? `${it.streamPrefix}-${sr}` : sr;
      }
      out.set(it.roll, {
        schoolRank: schMap.get(it.roll) || "",
        schStreamRank
      });
    });
    return out;
  }

  function buildStudentRankEntries(rowObj) {
    const cols = activeResultCols;
    const get = (...n) => pickRowVal(rowObj, cols, ...n);
    const rollKey = get("Roll", "RollNo", "Roll_No");
    const fallback = activeFallbackSchoolRanks.get(rollKey) || {};
    const stInfo = decodeStreamCode(get("Stream", "Faculty"));
    const sName = stInfo.name || "";
    const sShort = stInfo.short || "";
    const dName = activeRankStats.distName || RBSE_DISTRICTS[selectedDistCode] || activeResultSchool?.districtName || "District";

    const rawSchool = cleanRankToken(get("School_Rank", "SchoolRank")) || cleanRankToken(fallback.schoolRank);
    const rawSchStream = cleanRankToken(get("Sch_Stream_Rank", "SchStreamRank", "Stream_School_Rank")) || cleanRankToken(fallback.schStreamRank);
    const rawCentre = cleanRankToken(get("Centre_Rank", "CentreRank"));
    const rawCenStream = cleanRankToken(get("Cen_Stream_Rank", "CenStreamRank", "Stream_Centre_Rank"));
    const rawDistrict = cleanRankToken(get("District_Rank", "DistrictRank", "Dist_Rank"));
    const rawDistStream = cleanRankToken(get("Dist_Stream_Rank", "DistStreamRank", "Stream_District_Rank"));
    const rawGlobal = cleanRankToken(get("Global_Rank", "GlobalRank", "State_Rank", "StateRank"));
    const rawStreamGlobal = cleanRankToken(get("Stream_Rank", "StreamRank", "Stream_Global_Rank"));

    const candidates = [
      {
        key: "SCHOOL_RANK",
        label: "School Rank",
        shortLabel: "School",
        rank: rawSchool,
        outOf: activeRankStats.schoolTotal || activeResultRows.length || 0
      },
      {
        key: "SCH_STREAM_RANK",
        label: sShort ? `School ${sShort} Rank` : "School Stream Rank",
        shortLabel: sShort ? `Sch-${sShort}` : "Sch-Stream",
        rank: rawSchStream,
        outOf: (stInfo.code && activeRankStats.schoolStreamTotals[stInfo.code]) || 0
      },
      {
        key: "CENTRE_RANK",
        label: activeRankStats.centreCode ? `Centre Rank (${activeRankStats.centreCode})` : "Centre Rank",
        shortLabel: "Centre",
        rank: rawCentre,
        outOf: activeRankStats.centreTotal || 0
      },
      {
        key: "CEN_STREAM_RANK",
        label: sShort ? `Centre ${sShort} Rank` : "Centre Stream Rank",
        shortLabel: sShort ? `Cen-${sShort}` : "Cen-Stream",
        rank: rawCenStream,
        outOf: (stInfo.code && activeRankStats.centreStreamTotals[stInfo.code]) || 0
      },
      {
        key: "DISTRICT_RANK",
        label: `${dName} District Rank`,
        shortLabel: "District",
        rank: rawDistrict,
        outOf: activeRankStats.districtTotal || 0
      },
      {
        key: "DIST_STREAM_RANK",
        label: sShort ? `${dName} ${sShort} Rank` : `${dName} Stream Rank`,
        shortLabel: sShort ? `Dist-${sShort}` : "Dist-Stream",
        rank: rawDistStream,
        outOf: (stInfo.code && activeRankStats.districtStreamTotals[stInfo.code]) || 0
      },
      {
        key: "GLOBAL_RANK",
        label: "Rajasthan Rank",
        shortLabel: "Rajasthan",
        rank: rawGlobal,
        outOf: activeRankStats.globalTotal || 0
      },
      {
        key: "STREAM_RANK",
        label: sName ? `Rajasthan ${sName} Rank` : "Rajasthan Stream Rank",
        shortLabel: sShort ? `Raj-${sShort}` : "Raj-Stream",
        rank: rawStreamGlobal,
        outOf: (stInfo.code && activeRankStats.globalStreamTotals[stInfo.code]) || 0
      }
    ];

    return candidates
      .filter((c) => Boolean(c.rank))
      .map((c) => {
        const outStr = formatOutOfNum(c.outOf);
        const fullText = outStr ? `#${c.rank} out of ${outStr}` : `#${c.rank}`;
        const compactText = outStr ? `#${c.rank}/${outStr}` : `#${c.rank}`;
        return { ...c, outOfText: outStr ? `out of ${outStr}` : "", fullText, compactText };
      });
  }

  function renderMarksheetRanksHtml(rowObj) {
    const entries = buildStudentRankEntries(rowObj);
    if (!entries.length) {
      return `<div style="font-size:12px;color:#64748b;padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">इस विद्यार्थी के लिए रैंक डेटा उपलब्ध नहीं है।</div>`;
    }
    return `
      <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:12px;padding:10px 12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
          <div style="font-size:12.5px;font-weight:800;color:#0f2f5c;">🏆 सभी रैंक विवरण (All Ranks)</div>
          <div style="font-size:11px;color:#475569;font-weight:600;">सत्र ${activeRankStats.year} • कक्षा ${activeRankStats.clsNum}वीं</div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(138px,1fr));gap:8px;">
          ${entries.map((rk) => `
            <div style="background:#ffffff;border:1px solid #bfdbfe;border-radius:10px;padding:8px 10px;text-align:center;box-shadow:0 1px 2px rgba(15,23,42,0.04);">
              <div style="font-size:10.5px;font-weight:800;color:#1e40af;text-transform:uppercase;letter-spacing:0.2px;">${escapeHtml(rk.label)}</div>
              <div style="font-size:17px;font-weight:900;color:#0f172a;margin:3px 0 1px 0;">#${escapeHtml(rk.rank)}</div>
              <div style="font-size:11px;font-weight:700;color:#475569;">${rk.outOfText ? escapeHtml(rk.outOfText) : "RANK"}</div>
            </div>
          `).join("")}
        </div>
      </div>
    `;
  }

  function collectSubjectRowsForStudent(rowObj) {
    const cols = activeResultCols;
    const get = (...n) => pickRowVal(rowObj, cols, ...n);
    const subjRows = [];
    for (let i = 1; i <= 7; i++) {
      const sid = Number(get(`S${i}_ID`, `S${i}ID`) || 0);
      const tt = get(`S${i}_TT`, `S${i}TT`);
      const th1 = get(`S${i}_TH`, `S${i}_TH1`, `S${i}TH`);
      const th2 = get(`S${i}_TH2`, `S${i}TH2`);
      const ss = get(`S${i}_SS`, `S${i}SS`);
      const pr = get(`S${i}_PR`, `S${i}PR`);
      if (sid > 0 || tt !== "") {
        const sName = activeSubjectsLookup.get(sid) || (sid > 0 ? `Subject #${sid}` : `Subject ${i}`);
        subjRows.push({ name: sName, th: [th1, th2].filter(Boolean).join(" / ") || "-", ss: ss || "-", pr: pr || "-", tt: tt || "-", extra: false });
      }
    }
    for (let i = 1; i <= 6; i++) {
      const sid = Number(get(`E${i}_ID`, `E${i}ID`) || 0);
      const tt = get(`E${i}_TT`, `E${i}TT`);
      if (sid > 0 || tt !== "") {
        const sName = activeSubjectsLookup.get(sid) || (sid > 0 ? `Extra #${sid}` : `Extra ${i}`);
        subjRows.push({
          name: `${sName} (ऐच्छिक/अतिरिक्त)`,
          th: get(`E${i}_TH`) || "-",
          ss: get(`E${i}_SS`) || "-",
          pr: get(`E${i}_PR`) || "-",
          tt: tt || "-",
          extra: true
        });
      }
    }
    return subjRows;
  }

  function openStudentMarksheetDialog(rowObj) {
    if (!rowObj) return;
    activeStudentRowForMs = rowObj;
    const cols = activeResultCols;
    const get = (...n) => pickRowVal(rowObj, cols, ...n);
    const name = get("Name", "StudentName", "CandidateName", "CNAME") || "-";
    const roll = get("Roll", "RollNo", "Roll_No") || "-";
    const father = get("Father", "FatherName", "FNAME") || "-";
    const mother = get("Mother", "MotherName", "MNAME") || "-";
    const dob = get("DOB", "DateOfBirth") || "-";
    const stInfo = decodeStreamCode(get("Stream", "Faculty"));
    const stream = stInfo.name;
    const regType = decodeRegTypeCode(get("RegType"));
    const genderTxt = decodeGenderCode(get("Gender"));
    const grand = get("GrandTotal", "Total", "Marks") || "-";
    const pct = get("PassPercent", "Percent", "Percentage");
    const resDecoded = decodeRbseResultLabel(get("Result", "Division", "Status"));
    const grace = get("GrMarks", "GRMarks", "Grace") || "";
    const subjRows = collectSubjectRowsForStudent(rowObj);

    $("vtMsTitle").textContent = `📄 अंकतालिका — ${name}`;
    const msBody = $("vtMsBody");
    msBody.innerHTML = `
      <div style="display:flex;flex-direction:column;gap:10px;">
        <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:11px 12px;">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
            <div style="flex:1 1 240px;">
              <div style="font-size:15.5px;font-weight:800;color:#0f172a;">${escapeHtml(name)}</div>
              <div style="font-size:12.5px;color:#334155;margin-top:2px;">
                रोल नंबर: <strong>${escapeHtml(roll)}</strong>${stream ? ` • संकाय: <strong>${escapeHtml(stream)}</strong>` : ""}${regType ? ` • श्रेणी: ${escapeHtml(regType)}` : ""}${genderTxt ? ` • ${escapeHtml(genderTxt)}` : ""}${dob && dob !== "-" && dob !== "0" ? ` • जन्म तिथि: ${escapeHtml(dob)}` : ""}
              </div>
              <div style="font-size:12px;color:#475569;margin-top:2px;">पिता: ${escapeHtml(father)} • माता: ${escapeHtml(mother)}</div>
            </div>
            <span class="badge ${resDecoded.cls}" style="font-size:12.5px;padding:5px 11px;">${escapeHtml(resDecoded.label)}</span>
          </div>
        </div>
        ${subjRows.length > 0 ? `
          <div class="table-wrap" style="overflow-x:auto;overflow-y:visible;touch-action:pan-x pan-y;">
            <table>
              <thead>
                <tr>
                  <th>विषय (Subject)</th>
                  <th>लिखित</th>
                  <th>सत्रांक</th>
                  <th>प्रायोगिक</th>
                  <th>योग</th>
                </tr>
              </thead>
              <tbody>
                ${subjRows.map((sr) => `
                  <tr style="${sr.extra ? "background:#f8fafc;" : ""}">
                    <td><strong>${escapeHtml(sr.name)}</strong></td>
                    <td>${escapeHtml(sr.th)}</td>
                    <td>${escapeHtml(sr.ss)}</td>
                    <td>${escapeHtml(sr.pr)}</td>
                    <td><strong>${escapeHtml(sr.tt)}</strong></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty-state">विषयवार अंक उपलब्ध नहीं हैं।</div>`}
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;background:#f0fdf4;border:1px solid #86efac;border-radius:10px;padding:10px 12px;">
          <div style="font-size:13.5px;font-weight:800;color:#14532d;">कुल प्राप्तांक: ${escapeHtml(grand)}${grace && grace !== "0" ? ` (Grace: ${escapeHtml(grace)})` : ""}</div>
          <div style="font-size:14px;font-weight:800;color:#123666;">${pct ? `प्रतिशत: ${escapeHtml(pct.replace(/%/g, ""))}%` : ""}</div>
        </div>
        <div id="vtMsRanksMount">${renderMarksheetRanksHtml(rowObj)}</div>
      </div>
    `;
    msModalEl.classList.add("open");
    msBody.scrollTop = 0;
  }

  function exportSingleStudentMarksheetPdf(rowObj) {
    if (!rowObj || !activeResultSchool) return;
    const cols = activeResultCols;
    const get = (...n) => pickRowVal(rowObj, cols, ...n);
    const name = get("Name", "StudentName", "CandidateName", "CNAME") || "-";
    const roll = get("Roll", "RollNo", "Roll_No") || "-";
    const father = get("Father", "FatherName", "FNAME") || "-";
    const mother = get("Mother", "MotherName", "MNAME") || "-";
    const dob = get("DOB", "DateOfBirth") || "-";
    const stInfo = decodeStreamCode(get("Stream", "Faculty"));
    const regType = decodeRegTypeCode(get("RegType"));
    const grand = get("GrandTotal", "Total", "Marks") || "-";
    const pct = get("PassPercent", "Percent", "Percentage").replace(/%/g, "").trim();
    const resDecoded = decodeRbseResultLabel(get("Result", "Division", "Status"));
    const grace = get("GrMarks", "GRMarks", "Grace") || "";
    const subjRows = collectSubjectRowsForStudent(rowObj);
    const ranks = buildStudentRankEntries(rowObj);

    const bodyHtml = `
      <div style="border:1.5px solid #1e3a8a;border-radius:8px;padding:10px 12px;background:#eff6ff;margin-bottom:10px;">
        <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:12px;">
          <div><strong>रोल नंबर:</strong> ${escapeHtml(roll)} &nbsp;|&nbsp; <strong>नाम:</strong> ${escapeHtml(name)}</div>
          <div><strong>परिणाम:</strong> <span style="font-weight:900;color:${resDecoded.isPass ? "#15803d" : "#b91c1c"};">${escapeHtml(resDecoded.label)}</span></div>
        </div>
        <div style="margin-top:5px;font-size:11.5px;color:#1e293b;">
          <strong>पिता:</strong> ${escapeHtml(father)} &nbsp;|&nbsp; <strong>माता:</strong> ${escapeHtml(mother)}
          ${dob && dob !== "-" && dob !== "0" ? ` &nbsp;|&nbsp; <strong>जन्म तिथि:</strong> ${escapeHtml(dob)}` : ""}
          ${stInfo.name ? ` &nbsp;|&nbsp; <strong>संकाय:</strong> ${escapeHtml(stInfo.name)}` : ""}
          ${regType ? ` &nbsp;|&nbsp; <strong>प्रकार:</strong> ${escapeHtml(regType)}` : ""}
        </div>
        <div style="margin-top:4px;font-size:11.5px;color:#1e3a8a;font-weight:700;">
          विद्यालय: (${escapeHtml(activeResultSchool.schoolCode)}) ${escapeHtml(activeResultSchool.schoolName)}
          ${activeRankStats.centreCode ? ` • केंद्र: ${escapeHtml(activeRankStats.centreCode)}` : ""}
          • जिला: ${escapeHtml(activeRankStats.distName || "-")}
        </div>
      </div>

      ${subjRows.length > 0 ? `
        <table>
          <thead>
            <tr>
              <th>विषय (Subject)</th>
              <th class="center">लिखित (TH)</th>
              <th class="center">सत्रांक (SS)</th>
              <th class="center">प्रायोगिक (PR)</th>
              <th class="center">कुल योग (Total)</th>
            </tr>
          </thead>
          <tbody>
            ${subjRows.map((sr) => `
              <tr>
                <td><strong>${escapeHtml(sr.name)}</strong></td>
                <td class="center">${escapeHtml(sr.th)}</td>
                <td class="center">${escapeHtml(sr.ss)}</td>
                <td class="center">${escapeHtml(sr.pr)}</td>
                <td class="center"><strong>${escapeHtml(sr.tt)}</strong></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      ` : `<p>विषयवार अंक उपलब्ध नहीं हैं।</p>`}

      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;padding:9px 12px;border:1.5px solid #16a34a;background:#f0fdf4;border-radius:8px;font-weight:800;font-size:12.5px;">
        <span>कुल प्राप्तांक: ${escapeHtml(grand)}${grace && grace !== "0" ? ` (Grace Marks: ${escapeHtml(grace)})` : ""}</span>
        <span>परिणाम: ${escapeHtml(resDecoded.label)}</span>
        <span>${pct ? `प्रतिशत: ${escapeHtml(pct)}%` : ""}</span>
      </div>

      ${ranks.length > 0 ? `
        <div style="margin-top:12px;">
          <div style="font-size:12px;font-weight:800;color:#0f2f5c;margin-bottom:6px;">🏆 सभी रैंक विवरण (All Ranks)</div>
          <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;">
            ${ranks.map((rk) => `
              <div style="border:1px solid #93c5fd;border-radius:8px;padding:7px 8px;text-align:center;background:#f8fafc;">
                <div style="font-size:9.5px;font-weight:800;color:#1e40af;">${escapeHtml(rk.label)}</div>
                <div style="font-size:14px;font-weight:900;color:#0f172a;margin:2px 0;">#${escapeHtml(rk.rank)}</div>
                <div style="font-size:9.5px;font-weight:700;color:#475569;">${rk.outOfText ? escapeHtml(rk.outOfText) : "RANK"}</div>
              </div>
            `).join("")}
          </div>
        </div>
      ` : ""}
    `;

    openBrandedPrintDocument({
      session: {
        ...(session || {}),
        schoolName: activeResultSchool.schoolName,
        schoolCodeNumber: activeResultSchool.schoolCode,
        activeSessionName: String(activeRankStats.year)
      },
      title: `RBSE बोर्ड अंकतालिका — कक्षा ${activeRankStats.clsNum}वीं (${activeRankStats.year})`,
      subtitle: `${name} • रोल नंबर: ${roll}`,
      metaItems: [
        `बोर्ड: RBSE अजमेर`,
        activeRankStats.resultDate && activeRankStats.resultDate !== "-" ? `परिणाम दिनांक: ${activeRankStats.resultDate}` : ""
      ],
      bodyHtml,
      orientation: "portrait",
      activityLabel: `Board Marksheet ${roll}`
    });
  }

  $("vtMsPrintBtn").addEventListener("click", () => {
    if (activeStudentRowForMs) exportSingleStudentMarksheetPdf(activeStudentRowForMs);
  });

  function buildSchoolMappedStudents() {
    const cols = activeResultCols;
    return activeResultRows.map((r) => {
      const roll = pickRowVal(r, cols, "Roll", "RollNo", "Roll_No");
      const name = pickRowVal(r, cols, "Name", "StudentName", "CandidateName", "CNAME") || "-";
      const father = pickRowVal(r, cols, "Father", "FatherName", "FNAME") || "-";
      const mother = pickRowVal(r, cols, "Mother", "MotherName", "MNAME") || "-";
      const grand = Number(pickRowVal(r, cols, "GrandTotal", "Total", "Marks") || 0);
      const pctStr = pickRowVal(r, cols, "PassPercent", "Percent", "Percentage").replace(/%/g, "").trim();
      const pctNum = pctStr ? Number(pctStr) : 0;
      const dec = decodeRbseResultLabel(pickRowVal(r, cols, "Result", "Division", "Status"));
      const stInfo = decodeStreamCode(pickRowVal(r, cols, "Stream", "Faculty"));
      const regType = decodeRegTypeCode(pickRowVal(r, cols, "RegType"));
      const genderTxt = decodeGenderCode(pickRowVal(r, cols, "Gender"));
      const grace = pickRowVal(r, cols, "GrMarks", "GRMarks", "Grace");
      const ranks = buildStudentRankEntries(r);
      return {
        raw: r,
        roll,
        name,
        father,
        mother,
        grand,
        pctStr,
        pctNum,
        dec,
        stream: stInfo.name,
        streamShort: stInfo.short,
        regType,
        genderTxt,
        grace,
        ranks
      };
    });
  }

  function buildSchoolDivisionChartSvg(mapped) {
    const counts = {
      d1: mapped.filter((x) => x.dec.code === "1").length,
      d1g: mapped.filter((x) => x.dec.code === "14").length,
      d2: mapped.filter((x) => x.dec.code === "2").length,
      d2g: mapped.filter((x) => x.dec.code === "24").length,
      d3: mapped.filter((x) => x.dec.code === "3").length,
      d3g: mapped.filter((x) => x.dec.code === "34").length,
      passOth: mapped.filter((x) => x.dec.isPass && !["1", "14", "2", "24", "3", "34"].includes(x.dec.code)).length,
      supp: mapped.filter((x) => x.dec.isSupp).length,
      fail: mapped.filter((x) => x.dec.isFail).length,
      abs: mapped.filter((x) => x.dec.isAbs).length
    };
    const items = [
      { label: "Ist Div", count: counts.d1, color: "#16a34a" },
      { label: "Ist+Grace", count: counts.d1g, color: "#22c55e" },
      { label: "IInd Div", count: counts.d2, color: "#2563eb" },
      { label: "IInd+Grace", count: counts.d2g, color: "#60a5fa" },
      { label: "IIIrd Div", count: counts.d3, color: "#0284c7" },
      { label: "IIIrd+Grace", count: counts.d3g, color: "#eab308" },
      { label: "Pass", count: counts.passOth, color: "#14b8a6" },
      { label: "Supp.", count: counts.supp, color: "#f97316" },
      { label: "Failed", count: counts.fail, color: "#dc2626" },
      { label: "Absent", count: counts.abs, color: "#64748b" }
    ].filter((it) => it.count > 0 || ["Ist Div", "IInd Div", "IIIrd Div", "Supp.", "Failed"].includes(it.label));

    const W = 540;
    const H = 205;
    const padL = 24;
    const padR = 12;
    const baseY = 166;
    const maxH = 126;
    const maxVal = Math.max(1, ...items.map((x) => x.count));
    const slotW = (W - padL - padR) / Math.max(1, items.length);
    const barW = Math.min(36, slotW * 0.62);

    const barsSvg = items.map((it, idx) => {
      const cx = padL + slotW * idx + slotW / 2;
      const bx = cx - barW / 2;
      const bh = it.count > 0 ? Math.max(4, (it.count / maxVal) * maxH) : 0;
      const by = baseY - bh;
      return `
        <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="${it.color}" />
        <text x="${cx.toFixed(1)}" y="${(by - 5).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#0f172a">${it.count}</text>
        <text x="${cx.toFixed(1)}" y="${baseY + 14}" text-anchor="middle" font-size="9" font-weight="700" fill="#334155">${escapeHtml(it.label)}</text>
      `;
    }).join("");

    return `
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="155" xmlns="http://www.w3.org/2000/svg" style="display:block;">
        <line x1="${padL}" y1="${baseY - maxH}" x2="${W - padR}" y2="${baseY - maxH}" stroke="#e2e8f0" stroke-dasharray="3,3" />
        <line x1="${padL}" y1="${baseY - maxH / 2}" x2="${W - padR}" y2="${baseY - maxH / 2}" stroke="#e2e8f0" stroke-dasharray="3,3" />
        <line x1="${padL}" y1="${baseY}" x2="${W - padR}" y2="${baseY}" stroke="#475569" stroke-width="1.2" />
        ${barsSvg}
      </svg>
    `;
  }

  function buildSchoolPercentageChartSvg(mapped) {
    const buckets = [
      { label: "90%+", count: 0, color: "#059669" },
      { label: "75–89%", count: 0, color: "#16a34a" },
      { label: "60–74%", count: 0, color: "#2563eb" },
      { label: "45–59%", count: 0, color: "#0284c7" },
      { label: "33–44%", count: 0, color: "#eab308" },
      { label: "<33%/अन्य", count: 0, color: "#dc2626" }
    ];
    mapped.forEach((m) => {
      if (!m.dec.isPass) buckets[5].count++;
      else if (m.pctNum >= 90) buckets[0].count++;
      else if (m.pctNum >= 75) buckets[1].count++;
      else if (m.pctNum >= 60) buckets[2].count++;
      else if (m.pctNum >= 45) buckets[3].count++;
      else if (m.pctNum >= 33 || m.pctNum > 0) buckets[4].count++;
      else buckets[4].count++;
    });

    const W = 420;
    const H = 205;
    const padL = 20;
    const padR = 12;
    const baseY = 166;
    const maxH = 126;
    const maxVal = Math.max(1, ...buckets.map((x) => x.count));
    const slotW = (W - padL - padR) / buckets.length;
    const barW = Math.min(40, slotW * 0.62);

    const barsSvg = buckets.map((it, idx) => {
      const cx = padL + slotW * idx + slotW / 2;
      const bx = cx - barW / 2;
      const bh = it.count > 0 ? Math.max(4, (it.count / maxVal) * maxH) : 0;
      const by = baseY - bh;
      return `
        <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="3" fill="${it.color}" />
        <text x="${cx.toFixed(1)}" y="${(by - 5).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#0f172a">${it.count}</text>
        <text x="${cx.toFixed(1)}" y="${baseY + 14}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#334155">${escapeHtml(it.label)}</text>
      `;
    }).join("");

    return `
      <svg viewBox="0 0 ${W} ${H}" width="100%" height="155" xmlns="http://www.w3.org/2000/svg" style="display:block;">
        <line x1="${padL}" y1="${baseY - maxH}" x2="${W - padR}" y2="${baseY - maxH}" stroke="#e2e8f0" stroke-dasharray="3,3" />
        <line x1="${padL}" y1="${baseY - maxH / 2}" x2="${W - padR}" y2="${baseY - maxH / 2}" stroke="#e2e8f0" stroke-dasharray="3,3" />
        <line x1="${padL}" y1="${baseY}" x2="${W - padR}" y2="${baseY}" stroke="#475569" stroke-width="1.2" />
        ${barsSvg}
      </svg>
    `;
  }

  function exportSchoolResultPdf() {
    if (!activeResultSchool || !activeResultRows.length) {
      showToast("PDF तैयार करने के लिए पहले विद्यालय का परिणाम लोड करें।");
      return;
    }
    const mapped = buildSchoolMappedStudents();
    const total = mapped.length;
    const passed = mapped.filter((x) => x.dec.isPass).length;
    const firstDivAll = mapped.filter((x) => x.dec.isFirst).length;
    const secondDivAll = mapped.filter((x) => x.dec.isSecond).length;
    const thirdDivAll = mapped.filter((x) => x.dec.isThird).length;
    const graceAll = mapped.filter((x) => x.dec.isGrace).length;
    const suppAll = mapped.filter((x) => x.dec.isSupp).length;
    const failAll = mapped.filter((x) => x.dec.isFail).length;
    const absAll = mapped.filter((x) => x.dec.isAbs).length;
    const passPct = total ? ((passed * 100) / total).toFixed(2) : "0.00";
    const bestPct = mapped.reduce((mx, x) => Math.max(mx, x.pctNum), 0);
    const bestMarks = mapped.reduce((mx, x) => Math.max(mx, x.grand), 0);

    const boys = mapped.filter((x) => x.genderTxt === "Boy");
    const girls = mapped.filter((x) => x.genderTxt === "Girl");
    const boysPass = boys.filter((x) => x.dec.isPass).length;
    const girlsPass = girls.filter((x) => x.dec.isPass).length;

    const sortBy = $("vtResSortSel")?.value || "MARKS_DESC";
    const sortedStudents = [...mapped];
    if (sortBy === "MARKS_DESC") sortedStudents.sort((a, b) => (b.grand - a.grand) || (b.pctNum - a.pctNum) || a.roll.localeCompare(b.roll));
    else if (sortBy === "ROLL_ASC") sortedStudents.sort((a, b) => Number(a.roll || 0) - Number(b.roll || 0));
    else sortedStudents.sort((a, b) => a.name.localeCompare(b.name));

    const toppers = [...mapped]
      .filter((x) => x.dec.isPass || x.grand > 0)
      .sort((a, b) => (b.grand - a.grand) || (b.pctNum - a.pctNum))
      .slice(0, Math.min(5, total));

    // Subject Toppers across school
    const subjectTopMap = new Map();
    mapped.forEach((m) => {
      const sRows = collectSubjectRowsForStudent(m.raw);
      sRows.forEach((sr) => {
        if (sr.extra) return;
        const num = Number(String(sr.tt || "").replace(/[^0-9]/g, "") || 0);
        if (num > 0) {
          const cleanName = sr.name.replace(/T\.\s*L/gi, "").trim();
          const prev = subjectTopMap.get(cleanName);
          if (!prev || num > prev.marks) {
            subjectTopMap.set(cleanName, { subject: cleanName, marks: num, student: m });
          }
        }
      });
    });
    const subjectTopList = Array.from(subjectTopMap.values()).slice(0, 8);

    const renderRankLinesHtml = (ranks) => {
      if (!ranks || !ranks.length) return "-";
      return ranks.map((rk) =>
        `<span style="display:inline-block;margin:1px 2px 1px 0;padding:1px 4px;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;font-size:8.8px;white-space:nowrap;"><strong>${escapeHtml(rk.shortLabel)}:</strong> #${escapeHtml(rk.rank)}${rk.outOfText ? ` ${escapeHtml(rk.outOfText)}` : ""}</span>`
      ).join(" ");
    };

    const genderHtml = (boys.length || girls.length)
      ? `<div style="margin:4px 0 6px 0;padding:4px 10px;border:1px solid #bfdbfe;background:#eff6ff;border-radius:6px;font-size:10px;font-weight:700;color:#1e3a8a;display:flex;justify-content:center;gap:18px;flex-wrap:wrap;">
          <span>👦 छात्र (Boys): ${boys.length} • उत्तीर्ण: ${boysPass} (${boys.length ? ((boysPass * 100) / boys.length).toFixed(1) : "0"}%)</span>
          <span>👧 छात्राएँ (Girls): ${girls.length} • उत्तीर्ण: ${girlsPass} (${girls.length ? ((girlsPass * 100) / girls.length).toFixed(1) : "0"}%)</span>
          <span>श्रेणीवार: Ist: ${firstDivAll} • IInd: ${secondDivAll} • IIIrd: ${thirdDivAll} • Grace: ${graceAll}</span>
        </div>`
      : `<div style="margin:4px 0 6px 0;padding:4px 10px;border:1px solid #bfdbfe;background:#eff6ff;border-radius:6px;font-size:10px;font-weight:700;color:#1e3a8a;text-align:center;">
          श्रेणीवार विवरण: Ist Div: ${firstDivAll} • IInd Div: ${secondDivAll} • IIIrd Div: ${thirdDivAll} • With Grace: ${graceAll} • Supp: ${suppAll} • Failed: ${failAll} • Absent: ${absAll}
        </div>`;

    const extraCss = `
      .pdf-header { padding: 7px 12px !important; margin-bottom: 7px !important; }
      .pdf-school-name { font-size: 16.5px !important; }
      .pdf-doc-title { margin: 4px 0 1px 0 !important; font-size: 12px !important; }
      .pdf-meta-bar { margin-top: 4px !important; padding-top: 4px !important; font-size: 10px !important; }
      .vt-pdf-compact-tbl th, .vt-pdf-compact-tbl td { padding: 3px 5px !important; font-size: 9.2px !important; line-height: 1.24 !important; }
      .vt-pdf-reg-tbl th, .vt-pdf-reg-tbl td { padding: 4px 5px !important; font-size: 9.8px !important; line-height: 1.28 !important; }
    `;

    const bodyHtml = `
      <!-- PAGE 1: KPI Summary, Vector Charts, Top Performers & Subject Toppers -->
      <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:7px;margin-bottom:6px;">
        <div style="border:1.5px solid #cbd5e1;border-radius:7px;padding:5px 7px;background:#f8fafc;text-align:center;">
          <div style="font-size:9.5px;font-weight:700;color:#475569;">कुल परीक्षार्थी</div>
          <div style="font-size:16px;font-weight:900;color:#0f172a;">${total}</div>
        </div>
        <div style="border:1.5px solid #86efac;border-radius:7px;padding:5px 7px;background:#f0fdf4;text-align:center;">
          <div style="font-size:9.5px;font-weight:700;color:#166534;">कुल उत्तीर्ण (Pass %)</div>
          <div style="font-size:16px;font-weight:900;color:#15803d;">${passPct}% <span style="font-size:10px;">(${passed}/${total})</span></div>
        </div>
        <div style="border:1.5px solid #93c5fd;border-radius:7px;padding:5px 7px;background:#eff6ff;text-align:center;">
          <div style="font-size:9.5px;font-weight:700;color:#1e40af;">प्रथम श्रेणी (Ist Div)</div>
          <div style="font-size:16px;font-weight:900;color:#1d4ed8;">${firstDivAll} <span style="font-size:10px;">(${total ? ((firstDivAll * 100) / total).toFixed(1) : "0"}%)</span></div>
        </div>
        <div style="border:1.5px solid #fde68a;border-radius:7px;padding:5px 7px;background:#fffbeb;text-align:center;">
          <div style="font-size:9.5px;font-weight:700;color:#92400e;">Grace / Supp / Fail / AB</div>
          <div style="font-size:12px;font-weight:900;color:#b45309;margin-top:2px;">G:${graceAll} • S:${suppAll} • F:${failAll} • AB:${absAll}</div>
        </div>
        <div style="border:1.5px solid #5eead4;border-radius:7px;padding:5px 7px;background:#f0fdfa;text-align:center;">
          <div style="font-size:9.5px;font-weight:700;color:#0f766e;">सर्वोच्च अंक / %</div>
          <div style="font-size:16px;font-weight:900;color:#0f766e;">${bestPct > 0 ? `${bestPct.toFixed(1)}%` : bestMarks} <span style="font-size:10px;">(${bestMarks})</span></div>
        </div>
      </div>

      ${genderHtml}

      <div style="display:grid;grid-template-columns:1.25fr 1fr;gap:8px;margin-bottom:7px;break-inside:avoid;">
        <div style="border:1px solid #cbd5e1;border-radius:8px;padding:6px 8px;background:#ffffff;">
          <div style="font-size:10.5px;font-weight:800;color:#0f2f5c;margin-bottom:2px;">📊 परिणाम श्रेणीवार ग्राफ़ (Division & Grace Breakdown)</div>
          ${buildSchoolDivisionChartSvg(mapped)}
        </div>
        <div style="border:1px solid #cbd5e1;border-radius:8px;padding:6px 8px;background:#ffffff;">
          <div style="font-size:10.5px;font-weight:800;color:#0f2f5c;margin-bottom:2px;">📈 प्रतिशत स्लैब वितरण (Percentage Distribution)</div>
          ${buildSchoolPercentageChartSvg(mapped)}
        </div>
      </div>

      <div style="display:grid;grid-template-columns:${subjectTopList.length > 0 ? "1.38fr 1fr" : "1fr"};gap:8px;align-items:start;break-inside:avoid;">
        ${toppers.length > 0 ? `
          <div>
            <div style="font-size:10.5px;font-weight:800;color:#0f2f5c;margin-bottom:3px;">🏆 शीर्ष विद्यार्थी (Top ${toppers.length} — सभी रैंक सहित)</div>
            <table class="vt-pdf-compact-tbl">
              <thead>
                <tr>
                  <th class="center" style="width:22px;">#</th>
                  <th style="width:62px;">Roll</th>
                  <th>नाम</th>
                  <th class="center" style="width:42px;">अंक / %</th>
                  <th style="width:104px;">परिणाम</th>
                  <th>रैंक (out of कुल)</th>
                </tr>
              </thead>
              <tbody>
                ${toppers.map((t, i) => `
                  <tr>
                    <td class="center"><strong>${i + 1}</strong></td>
                    <td><strong>${escapeHtml(t.roll)}</strong></td>
                    <td><strong>${escapeHtml(t.name)}</strong>${t.stream ? ` <span style="font-size:8.5px;color:#475569;">(${escapeHtml(t.stream)})</span>` : ""}</td>
                    <td class="center"><strong>${t.grand || "-"}</strong>${t.pctStr ? `<br><span style="font-size:8.5px;">${escapeHtml(t.pctStr)}%</span>` : ""}</td>
                    <td><strong style="color:${t.dec.isPass ? (t.dec.isGrace ? "#b45309" : "#166534") : "#b91c1c"};">${escapeHtml(t.dec.label)}</strong></td>
                    <td>${renderRankLinesHtml(t.ranks)}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        ` : ""}

        ${subjectTopList.length > 0 ? `
          <div>
            <div style="font-size:10.5px;font-weight:800;color:#166534;margin-bottom:3px;">📚 विषयवार सर्वोच्च अंक (Subject Toppers)</div>
            <table class="vt-pdf-compact-tbl">
              <thead>
                <tr>
                  <th>विषय</th>
                  <th>सर्वोच्च अंक प्राप्तकर्ता</th>
                  <th class="center" style="width:40px;">अंक</th>
                </tr>
              </thead>
              <tbody>
                ${subjectTopList.map((st) => `
                  <tr>
                    <td><strong>${escapeHtml(st.subject)}</strong></td>
                    <td><strong>${escapeHtml(st.student.name)}</strong> <span style="font-size:8.5px;color:#475569;">(${escapeHtml(st.student.roll)})</span></td>
                    <td class="center"><strong>${st.marks}</strong></td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        ` : ""}
      </div>

      <!-- PAGE 2+: FULL SCHOOL STUDENT-WISE REGISTER WITH ALL RANKS -->
      <div style="page-break-before:always;break-before:page;">
        <div style="font-size:12.5px;font-weight:900;color:#0f2f5c;margin:0 0 5px 0;padding-bottom:4px;border-bottom:2px solid #1a4d8f;">
          📋 पूर्ण विद्यालय परिणाम व रैंक पंजिका — कुल ${total} विद्यार्थी (RBSE ${activeRankStats.year} • कक्षा ${activeRankStats.clsNum}वीं)
        </div>
        <table class="vt-pdf-reg-tbl">
          <thead>
            <tr>
              <th class="center" style="width:26px;">#</th>
              <th style="width:70px;">Roll No.</th>
              <th style="width:175px;">विद्यार्थी व अभिभावक</th>
              <th class="center" style="width:44px;">अंक</th>
              <th class="center" style="width:46px;">%</th>
              <th style="width:128px;">परिणाम (Result)</th>
              <th>सभी रैंक (School / Centre / District / Rajasthan • out of कुल)</th>
            </tr>
          </thead>
          <tbody>
            ${sortedStudents.map((it, idx) => `
              <tr>
                <td class="center">${idx + 1}</td>
                <td><strong>${escapeHtml(it.roll)}</strong></td>
                <td>
                  <strong>${escapeHtml(it.name)}</strong>
                  <div style="font-size:8.8px;color:#475569;">पिता: ${escapeHtml(it.father)}${it.mother && it.mother !== "-" ? ` • माता: ${escapeHtml(it.mother)}` : ""}</div>
                  ${it.stream || it.regType ? `<div style="font-size:8.5px;color:#1e40af;font-weight:700;">${[it.stream, it.regType, it.genderTxt].filter(Boolean).join(" • ")}</div>` : ""}
                </td>
                <td class="center"><strong>${it.grand || "-"}</strong></td>
                <td class="center">${it.pctStr ? `${escapeHtml(it.pctStr)}%` : "-"}</td>
                <td>
                  <strong style="color:${it.dec.isPass ? (it.dec.isGrace ? "#b45309" : "#166534") : "#b91c1c"};">${escapeHtml(it.dec.label)}</strong>
                  ${it.grace && it.grace !== "0" ? `<div style="font-size:8.5px;color:#92400e;">Grace Marks: ${escapeHtml(it.grace)}</div>` : ""}
                </td>
                <td>${renderRankLinesHtml(it.ranks)}</td>
              </tr>
            `).join("")}
          </tbody>
          <tfoot><tr class="pdf-spacer-foot"><td colspan="7"></td></tr></tfoot>
        </table>
      </div>
    `;

    openBrandedPrintDocument({
      session: {
        ...(session || {}),
        schoolName: activeResultSchool.schoolName,
        schoolCodeNumber: activeResultSchool.schoolCode,
        activeSessionName: String(activeRankStats.year)
      },
      title: `विद्यालय बोर्ड परीक्षा परिणाम रिपोर्ट — कक्षा ${activeRankStats.clsNum}वीं (${activeRankStats.year})`,
      subtitle: `${activeResultSchool.schoolName} (कोड: ${activeResultSchool.schoolCode})`,
      metaItems: [
        `जिला: ${activeRankStats.distName || "-"}`,
        activeResultSchool.tahasilName ? `तहसील: ${activeResultSchool.tahasilName}` : "",
        activeResultSchool.villageName ? `गाँव: ${activeResultSchool.villageName}` : "",
        activeRankStats.centreCode ? `केंद्र कोड: ${activeRankStats.centreCode}` : "",
        activeRankStats.resultDate && activeRankStats.resultDate !== "-" ? `परिणाम दिनांक: ${activeRankStats.resultDate}` : ""
      ],
      bodyHtml,
      orientation: "landscape",
      extraCss,
      activityLabel: `School Board Result PDF (${activeResultSchool.schoolCode})`
    });
  }

  function renderSchoolResultRows() {
    const mount = $("vtResBodyMount");
    const kpiRow = $("vtResKpiRow");
    const pdfBtns = [$("vtResPdfBtn"), $("vtResFooterPdfBtn")].filter(Boolean);
    if (!activeResultRows || activeResultRows.length === 0) {
      pdfBtns.forEach((b) => { b.disabled = true; });
      return;
    }
    pdfBtns.forEach((b) => { b.disabled = false; });

    const mapped = buildSchoolMappedStudents();
    const total = mapped.length;
    const passedCount = mapped.filter((x) => x.dec.isPass).length;
    const firstDivCount = mapped.filter((x) => x.dec.isFirst).length;
    const bestPct = mapped.reduce((mx, x) => Math.max(mx, x.pctNum), 0);
    const bestMarks = mapped.reduce((mx, x) => Math.max(mx, x.grand), 0);

    kpiRow.style.display = "grid";
    kpiRow.innerHTML = `
      <div class="kpi-card"><div class="kpi-label">कुल परीक्षार्थी</div><div class="kpi-value">${total}</div></div>
      <div class="kpi-card"><div class="kpi-label">उत्तीर्ण (Pass %)</div><div class="kpi-value" style="color:#15803d;">${total ? ((passedCount * 100) / total).toFixed(1) : "0.0"}%</div><div class="kpi-sub">${passedCount}/${total} पास</div></div>
      <div class="kpi-card"><div class="kpi-label">प्रथम श्रेणी (1st Div)</div><div class="kpi-value" style="color:#1a4d8f;">${firstDivCount}</div><div class="kpi-sub">${total ? ((firstDivCount * 100) / total).toFixed(1) : "0.0"}%</div></div>
      <div class="kpi-card"><div class="kpi-label">सर्वोच्च अंक / %</div><div class="kpi-value" style="color:#0f766e;">${bestPct > 0 ? `${bestPct.toFixed(1)}%` : bestMarks}</div><div class="kpi-sub">अधिकतम: ${bestMarks}</div></div>
    `;

    const q = String($("vtResSearchInput").value || "").trim().toLowerCase();
    const sortBy = $("vtResSortSel").value;
    let shown = q
      ? mapped.filter((x) => x.name.toLowerCase().includes(q) || x.roll.toLowerCase().includes(q) || x.father.toLowerCase().includes(q))
      : [...mapped];

    if (sortBy === "MARKS_DESC") shown.sort((a, b) => (b.grand - a.grand) || (b.pctNum - a.pctNum) || a.roll.localeCompare(b.roll));
    else if (sortBy === "ROLL_ASC") shown.sort((a, b) => Number(a.roll || 0) - Number(b.roll || 0));
    else shown.sort((a, b) => a.name.localeCompare(b.name));

    mount.innerHTML = `
      <details style="margin-bottom:8px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fafc;padding:7px 10px;">
        <summary style="cursor:pointer;font-size:12.5px;font-weight:800;color:#0f2f5c;outline:none;">📊 परिणाम ग्राफ़ व श्रेणी विश्लेषण देखें (Division & % Graphs)</summary>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px;margin-top:8px;">
          <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;padding:7px;">
            <div style="font-size:11px;font-weight:800;color:#0f2f5c;margin-bottom:3px;">परिणाम श्रेणीवार ग्राफ़</div>
            ${buildSchoolDivisionChartSvg(mapped)}
          </div>
          <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;padding:7px;">
            <div style="font-size:11px;font-weight:800;color:#0f2f5c;margin-bottom:3px;">प्रतिशत स्लैब वितरण</div>
            ${buildSchoolPercentageChartSvg(mapped)}
          </div>
        </div>
      </details>
      <div style="font-size:12px;color:#475569;margin-bottom:6px;font-weight:700;">किसी भी विद्यार्थी की पंक्ति पर क्लिक कर विषयवार अंकतालिका व सभी रैंक देखें (${shown.length} विद्यार्थी)</div>
      <div class="table-wrap" style="overflow-x:auto;overflow-y:visible;touch-action:pan-x pan-y;">
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>रोल नं.</th>
              <th>विद्यार्थी व पिता का नाम</th>
              <th>अंक</th>
              <th>%</th>
              <th>परिणाम</th>
              <th>रैंक (out of कुल)</th>
            </tr>
          </thead>
          <tbody>
            ${shown.slice(0, 1000).map((it, idx) => {
              const rankPills = it.ranks.map((rk) =>
                `<span style="display:inline-block;margin:1px 2px 1px 0;padding:1px 5px;border-radius:5px;background:#f1f5f9;border:1px solid #cbd5e1;font-size:10.5px;color:#0f172a;white-space:nowrap;"><strong>${escapeHtml(rk.shortLabel)}:</strong> #${escapeHtml(rk.rank)}${rk.outOfText ? ` <span style="color:#475569;">(${escapeHtml(rk.outOfText)})</span>` : ""}</span>`
              ).join(" ");
              return `
              <tr class="vt-res-stu-row" data-roll="${escapeHtml(it.roll)}" style="cursor:pointer;">
                <td>${idx + 1}</td>
                <td><strong>${escapeHtml(it.roll)}</strong></td>
                <td>
                  <div style="font-weight:800;color:#123666;">${escapeHtml(it.name)}</div>
                  <div style="font-size:11.5px;color:#475569;">${escapeHtml(it.father)}${it.stream ? ` • ${escapeHtml(it.stream)}` : ""}</div>
                </td>
                <td><strong>${it.grand || "-"}</strong></td>
                <td>${it.pctStr ? `${escapeHtml(it.pctStr)}%` : "-"}</td>
                <td><span class="badge ${it.dec.cls}">${escapeHtml(it.dec.label)}</span></td>
                <td>${rankPills || "-"}</td>
              </tr>`;
            }).join("")}
          </tbody>
        </table>
      </div>
    `;

    mount.querySelectorAll(".vt-res-stu-row").forEach((tr) => {
      tr.addEventListener("click", () => {
        const rNo = tr.getAttribute("data-roll");
        const hit = mapped.find((m) => m.roll === rNo);
        if (hit) openStudentMarksheetDialog(hit.raw);
      });
    });
  }

  async function loadBackgroundMasterStreamTotals(SQL, cfg, year, clsNum, expectedKey) {
    const cacheKey = `${year}_${clsNum}`;
    if (mapMasterTotalsCache.has(cacheKey)) return mapMasterTotalsCache.get(cacheKey);
    const baseUrl = resolveMapArchiveBaseUrl(cfg, year, clsNum);
    const masterUrl = `${baseUrl}AllResult${year}-${clsNum}-master.db`;
    try {
      const resp = await fetch(masterUrl);
      if (!resp.ok) return null;
      const bytes = new Uint8Array(await resp.arrayBuffer());
      const mdb = new SQL.Database(bytes);
      try {
        let globalTotal = 0;
        const cRes = mdb.exec("SELECT COUNT(*) FROM results");
        globalTotal = Number(cRes?.[0]?.values?.[0]?.[0] || 0);
        const globalStreamTotals = {};
        if (clsNum === 12) {
          const info = mdb.exec("PRAGMA table_info(results)");
          const cols = (info?.[0]?.values || []).map((r) => String(r[1] || "").toLowerCase());
          if (cols.includes("stream")) {
            const sRes = mdb.exec("SELECT Stream, COUNT(*) FROM results GROUP BY Stream");
            (sRes?.[0]?.values || []).forEach(([stRaw, cnt]) => {
              const st = decodeStreamCode(stRaw);
              if (st.code) globalStreamTotals[st.code] = (globalStreamTotals[st.code] || 0) + Number(cnt || 0);
            });
          }
        }
        const packed = { globalTotal, globalStreamTotals };
        mapMasterTotalsCache.set(cacheKey, packed);
        if (activeRankStats && `${activeRankStats.year}_${activeRankStats.clsNum}_${activeResultSchool?.schoolCode || ""}` === expectedKey) {
          if (globalTotal > 0) activeRankStats.globalTotal = globalTotal;
          if (Object.keys(globalStreamTotals).length > 0) activeRankStats.globalStreamTotals = globalStreamTotals;
          if (resModalEl.classList.contains("open")) renderSchoolResultRows();
          if (msModalEl.classList.contains("open") && activeStudentRowForMs) {
            const rkMount = $("vtMsRanksMount");
            if (rkMount) rkMount.innerHTML = renderMarksheetRanksHtml(activeStudentRowForMs);
          }
        }
        return packed;
      } finally {
        mdb.close();
      }
    } catch (_) {
      return null;
    }
  }

  async function fetchAndRenderSchoolBoardResult() {
    if (!activeResultSchool) return;
    const year = Number($("vtResYearSel").value || 2026);
    const clsNum = Number($("vtResClassSel").value || 10);
    const mapY = $("vtMapYearSel");
    const mapC = $("vtMapClassSel");
    if (mapY) mapY.value = String(year);
    if (mapC) mapC.value = String(clsNum);

    const mount = $("vtResBodyMount");
    const kpiRow = $("vtResKpiRow");
    const pdfBtns = [$("vtResPdfBtn"), $("vtResFooterPdfBtn")].filter(Boolean);
    pdfBtns.forEach((b) => { b.disabled = true; });
    kpiRow.style.display = "none";
    activeResultRows = [];
    activeFallbackSchoolRanks = new Map();
    mount.innerHTML = `<div class="loader-wrap">RBSE ${year} कक्षा ${clsNum} परिणाम डेटाबेस लोड हो रहा है... (पहली बार कुछ सेकंड लग सकते हैं)</div>`;

    try {
      const [SQL, cfg] = await Promise.all([getMapSqlJs(), fetchMapArchiveConfig()]);
      const baseUrl = resolveMapArchiveBaseUrl(cfg, year, clsNum);
      const dCode = String(selectedDistCode || activeResultSchool.districtCode || deriveDistFromCode(activeResultSchool.schoolCode) || "").trim();
      const dNum = Number(dCode || 0);
      const legacyDist = (dNum >= 101 && dNum <= 199) ? String(dNum - 100) : "";

      const candidates = [];
      if (dCode) candidates.push({ label: `District ${dCode}`, isMaster: false, url: `${baseUrl}AllResult${year}-${clsNum}-${dCode}.db` });
      if (legacyDist) candidates.push({ label: `District ${legacyDist}`, isMaster: false, url: `${baseUrl}AllResult${year}-${clsNum}-${legacyDist}.db` });
      candidates.push({ label: "Master DB", isMaster: true, url: `${baseUrl}AllResult${year}-${clsNum}-master.db` });

      let dbBytes = null;
      let loadedLabel = "";
      let isMasterSource = false;
      for (const target of candidates) {
        if (mapDbBytesCache.has(target.url)) {
          dbBytes = mapDbBytesCache.get(target.url);
          loadedLabel = target.label;
          isMasterSource = target.isMaster;
          break;
        }
        try {
          const resp = await fetch(target.url);
          if (resp.ok) {
            dbBytes = new Uint8Array(await resp.arrayBuffer());
            if (mapDbBytesCache.size >= 4) {
              const firstKey = mapDbBytesCache.keys().next().value;
              mapDbBytesCache.delete(firstKey);
            }
            mapDbBytesCache.set(target.url, dbBytes);
            loadedLabel = target.label;
            isMasterSource = target.isMaster;
            break;
          }
        } catch (_) {}
      }

      if (!dbBytes) {
        mount.innerHTML = `<div class="alert-box alert-warn">RBSE ${year} कक्षा ${clsNum} के लिए जिला (${escapeHtml(dCode || "-")}) का बोर्ड डेटाबेस उपलब्ध नहीं मिला। कृपया अन्य वर्ष या कक्षा चुनकर पुनः प्रयास करें।</div>`;
        return;
      }

      const [subjLookup] = await Promise.all([
        fetchMapSubjectsLookup(SQL, cfg, baseUrl, clsNum).catch(() => new Map())
      ]);
      activeSubjectsLookup = subjLookup;

      const db = new SQL.Database(dbBytes);
      try {
        const tblRes = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND lower(name)='results'");
        const tableName = tblRes?.[0]?.values?.[0]?.[0] || "results";
        const infoRes = db.exec(`PRAGMA table_info(${tableName})`);
        const cols = (infoRes?.[0]?.values || []).map((r) => String(r[1] || ""));
        const colSchool = cols.find((c) => ["school", "schoolcode", "schcode", "school_code"].includes(c.toLowerCase())) || "";
        const colSchoolName = cols.find((c) => ["schoolname", "schname", "school_name"].includes(c.toLowerCase())) || "";
        const colDistrict = cols.find((c) => c.toLowerCase() === "district") || "";
        const colCentre = cols.find((c) => ["centre", "centrecode", "centre_code"].includes(c.toLowerCase())) || "";
        const hasStreamCol = cols.some((c) => c.toLowerCase() === "stream");

        const variants = equivalentSchoolCodeVariants(activeResultSchool.schoolCode, dCode);
        const rows = [];

        if (colSchool && variants.length > 0) {
          const ph = variants.map(() => `CAST(${colSchool} AS TEXT) = ?`).join(" OR ");
          const stmt = db.prepare(`SELECT * FROM ${tableName} WHERE (${ph}) LIMIT 1500`);
          stmt.bind(variants);
          while (stmt.step()) rows.push(stmt.getAsObject());
          stmt.free();
        }

        if (rows.length === 0 && colSchoolName && activeResultSchool.schoolName) {
          const tok = activeResultSchool.schoolName.trim().split(/\s+/).slice(0, 3).join("%").toUpperCase();
          if (tok.length >= 4) {
            const stmt = db.prepare(`SELECT * FROM ${tableName} WHERE UPPER(${colSchoolName}) LIKE ? LIMIT 800`);
            stmt.bind([`%${tok}%`]);
            while (stmt.step()) rows.push(stmt.getAsObject());
            stmt.free();
          }
        }

        // Compute Rank Totals (out of xxx) from loaded SQLite DB
        let resultDate = "-";
        let examInfoTotal = 0;
        try {
          const exTbl = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND lower(name)='exam_info'");
          if (exTbl?.[0]?.values?.length) {
            const ei = db.exec("SELECT ResultDate, TotalStudents FROM exam_info LIMIT 1");
            if (ei?.[0]?.values?.[0]) {
              resultDate = String(ei[0].values[0][0] || "-").trim() || "-";
              examInfoTotal = Number(ei[0].values[0][1] || 0);
            }
          }
        } catch (_) {}

        let districtTotal = 0;
        const districtStreamTotals = {};
        let globalTotal = examInfoTotal;
        const globalStreamTotals = {};

        try {
          if (!isMasterSource) {
            const dCnt = db.exec(`SELECT COUNT(*) FROM ${tableName}`);
            districtTotal = Number(dCnt?.[0]?.values?.[0]?.[0] || 0);
            if (clsNum === 12 && hasStreamCol) {
              const dsRes = db.exec(`SELECT Stream, COUNT(*) FROM ${tableName} GROUP BY Stream`);
              (dsRes?.[0]?.values || []).forEach(([stRaw, cnt]) => {
                const st = decodeStreamCode(stRaw);
                if (st.code) districtStreamTotals[st.code] = (districtStreamTotals[st.code] || 0) + Number(cnt || 0);
              });
            }
          } else {
            const gCnt = db.exec(`SELECT COUNT(*) FROM ${tableName}`);
            globalTotal = Number(gCnt?.[0]?.values?.[0]?.[0] || examInfoTotal || 0);
            if (clsNum === 12 && hasStreamCol) {
              const gsRes = db.exec(`SELECT Stream, COUNT(*) FROM ${tableName} GROUP BY Stream`);
              (gsRes?.[0]?.values || []).forEach(([stRaw, cnt]) => {
                const st = decodeStreamCode(stRaw);
                if (st.code) globalStreamTotals[st.code] = (globalStreamTotals[st.code] || 0) + Number(cnt || 0);
              });
            }
            if (colDistrict && dCode) {
              const dVariants = [dCode, legacyDist].filter(Boolean);
              const dPh = dVariants.map(() => `CAST(${colDistrict} AS TEXT) = ?`).join(" OR ");
              const dStmt = db.prepare(`SELECT COUNT(*) FROM ${tableName} WHERE ${dPh}`);
              dStmt.bind(dVariants);
              if (dStmt.step()) districtTotal = Number(dStmt.get()[0] || 0);
              dStmt.free();
              if (clsNum === 12 && hasStreamCol) {
                const dsStmt = db.prepare(`SELECT Stream, COUNT(*) FROM ${tableName} WHERE ${dPh} GROUP BY Stream`);
                dsStmt.bind(dVariants);
                while (dsStmt.step()) {
                  const [stRaw, cnt] = dsStmt.get();
                  const st = decodeStreamCode(stRaw);
                  if (st.code) districtStreamTotals[st.code] = (districtStreamTotals[st.code] || 0) + Number(cnt || 0);
                }
                dsStmt.free();
              }
            }
          }
        } catch (_) {}

        let centreCode = "";
        let centreTotal = 0;
        const centreStreamTotals = {};
        try {
          const schTbl = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND lower(name)='schools'");
          const hasSchoolsTbl = Boolean(schTbl?.[0]?.values?.length);
          if (colCentre && rows.length > 0) {
            centreCode = pickRowVal(rows[0], cols, colCentre);
          }
          if (!centreCode && hasSchoolsTbl && variants.length > 0) {
            const ph = variants.map(() => "CAST(School AS TEXT) = ?").join(" OR ");
            const cStmt = db.prepare(`SELECT CentreCode FROM schools WHERE (${ph}) AND CentreCode IS NOT NULL AND CAST(CentreCode AS TEXT) != '' LIMIT 1`);
            cStmt.bind(variants);
            if (cStmt.step()) centreCode = String(cStmt.get()[0] || "").trim();
            cStmt.free();
          }
          if (centreCode && colCentre) {
            const ctStmt = db.prepare(`SELECT COUNT(*) FROM ${tableName} WHERE CAST(${colCentre} AS TEXT) = ?`);
            ctStmt.bind([centreCode]);
            if (ctStmt.step()) centreTotal = Number(ctStmt.get()[0] || 0);
            ctStmt.free();
            if (clsNum === 12 && hasStreamCol) {
              const csStmt = db.prepare(`SELECT Stream, COUNT(*) FROM ${tableName} WHERE CAST(${colCentre} AS TEXT) = ? GROUP BY Stream`);
              csStmt.bind([centreCode]);
              while (csStmt.step()) {
                const [stRaw, cnt] = csStmt.get();
                const st = decodeStreamCode(stRaw);
                if (st.code) centreStreamTotals[st.code] = (centreStreamTotals[st.code] || 0) + Number(cnt || 0);
              }
              csStmt.free();
            }
          } else if (centreCode && hasSchoolsTbl && colSchool) {
            const ctStmt = db.prepare(`SELECT COUNT(*) FROM ${tableName} r JOIN schools s ON CAST(r.${colSchool} AS TEXT) = CAST(s.School AS TEXT) WHERE CAST(s.CentreCode AS TEXT) = ?`);
            ctStmt.bind([centreCode]);
            if (ctStmt.step()) centreTotal = Number(ctStmt.get()[0] || 0);
            ctStmt.free();
            if (clsNum === 12 && hasStreamCol) {
              const csStmt = db.prepare(`SELECT r.Stream, COUNT(*) FROM ${tableName} r JOIN schools s ON CAST(r.${colSchool} AS TEXT) = CAST(s.School AS TEXT) WHERE CAST(s.CentreCode AS TEXT) = ? GROUP BY r.Stream`);
              csStmt.bind([centreCode]);
              while (csStmt.step()) {
                const [stRaw, cnt] = csStmt.get();
                const st = decodeStreamCode(stRaw);
                if (st.code) centreStreamTotals[st.code] = (centreStreamTotals[st.code] || 0) + Number(cnt || 0);
              }
              csStmt.free();
            }
          }
        } catch (_) {}

        const schoolStreamTotals = {};
        rows.forEach((r) => {
          const st = decodeStreamCode(pickRowVal(r, cols, "Stream", "Faculty"));
          if (st.code) schoolStreamTotals[st.code] = (schoolStreamTotals[st.code] || 0) + 1;
        });

        const masterCached = mapMasterTotalsCache.get(`${year}_${clsNum}`);
        if (masterCached) {
          if (masterCached.globalTotal > 0) globalTotal = masterCached.globalTotal;
          Object.assign(globalStreamTotals, masterCached.globalStreamTotals || {});
        }

        activeResultCols = cols;
        activeResultRows = rows;
        activeFallbackSchoolRanks = computeSchoolFallbackRanks(rows, cols);
        activeRankStats = {
          year,
          clsNum,
          distName: RBSE_DISTRICTS[dCode] || activeResultSchool.districtName || dCode || "-",
          centreCode,
          resultDate,
          globalTotal: globalTotal >= districtTotal ? globalTotal : 0,
          globalStreamTotals,
          districtTotal,
          districtStreamTotals,
          centreTotal,
          centreStreamTotals,
          schoolTotal: rows.length,
          schoolStreamTotals
        };

        if (rows.length === 0) {
          mount.innerHTML = `
            <div class="alert-box alert-warn">
              <strong>${escapeHtml(activeResultSchool.schoolName)}</strong> (${escapeHtml(activeResultSchool.schoolCode)}) का RBSE ${year} कक्षा ${clsNum} में कोई विद्यार्थी रिकॉर्ड नहीं मिला। (${escapeHtml(loadedLabel)} से जांचा गया — हो सकता है यह विद्यालय माध्यमिक/उच्च माध्यमिक न हो या इस वर्ष परीक्षा केंद्र/कोड भिन्न हो।)
            </div>`;
          return;
        }

        renderSchoolResultRows();

        // If Class 12 has Stream_Rank and master stream totals aren't cached yet, fetch non-blocking in background
        const needsGlobalStream = clsNum === 12 && Object.keys(activeRankStats.globalStreamTotals).length === 0 &&
          rows.some((r) => cleanRankToken(pickRowVal(r, cols, "Stream_Rank", "StreamRank")));
        if (needsGlobalStream && !isMasterSource) {
          const expectedKey = `${year}_${clsNum}_${activeResultSchool.schoolCode}`;
          loadBackgroundMasterStreamTotals(SQL, cfg, year, clsNum, expectedKey).catch(() => {});
        }
      } finally {
        db.close();
      }
    } catch (err) {
      mount.innerHTML = `<div class="alert-box alert-danger">बोर्ड रिजल्ट लोड करने में त्रुटि: ${escapeHtml(err?.message || "अज्ञात त्रुटि")}</div>`;
    }
  }

  function openSchoolResultModal(school) {
    if (!school) return;
    activeResultSchool = school;
    const yr = $("vtMapYearSel")?.value || "2026";
    const cl = $("vtMapClassSel")?.value || "10";
    $("vtResYearSel").value = yr;
    $("vtResClassSel").value = cl;
    $("vtResSearchInput").value = "";
    $("vtResModalTitle").textContent = `🏫 ${school.schoolName}`;
    $("vtResSchoolBanner").innerHTML = `
      <strong>${escapeHtml(school.schoolName)}</strong> (कोड: <strong>${escapeHtml(school.schoolCode)}</strong>)<br>
      <small>जिला: ${escapeHtml(RBSE_DISTRICTS[selectedDistCode] || school.districtName || "-")} • तहसील: ${escapeHtml(school.tahasilName || "-")} • गाँव: ${escapeHtml(school.villageName || "-")}</small>
    `;
    resModalEl.classList.add("open");
    const rb = $("vtResModalBody");
    if (rb) rb.scrollTop = 0;
    fetchAndRenderSchoolBoardResult();
  }

  $("vtResReloadBtn").addEventListener("click", fetchAndRenderSchoolBoardResult);
  $("vtResPdfBtn")?.addEventListener("click", exportSchoolResultPdf);
  $("vtResFooterPdfBtn")?.addEventListener("click", exportSchoolResultPdf);
  $("vtResYearSel").addEventListener("change", fetchAndRenderSchoolBoardResult);
  $("vtResClassSel").addEventListener("change", fetchAndRenderSchoolBoardResult);
  $("vtResSearchInput").addEventListener("input", renderSchoolResultRows);
  $("vtResSortSel").addEventListener("change", renderSchoolResultRows);
  $("vtMapYearSel")?.addEventListener("change", () => {
    if (resModalEl.classList.contains("open") && activeResultSchool) {
      $("vtResYearSel").value = $("vtMapYearSel").value;
      fetchAndRenderSchoolBoardResult();
    }
  });
  $("vtMapClassSel")?.addEventListener("change", () => {
    if (resModalEl.classList.contains("open") && activeResultSchool) {
      $("vtResClassSel").value = $("vtMapClassSel").value;
      fetchAndRenderSchoolBoardResult();
    }
  });

  function renderModalVillageOptions() {
    const tehsil = String($("vtReqTehsilCustom").value || "").trim();
    const search = String($("vtReqVillageSearch").value || "").trim().toLowerCase();
    const pool = loadedDistrictFeatures.filter((f) => !tehsil || normKey(f.tehsilName) === normKey(tehsil));
    const names = Array.from(new Set(pool.map((f) => f.villageName).filter(Boolean))).sort((a, b) => a.localeCompare(b));
    $("vtReqVillageCount").textContent = names.length;
    const shown = search ? names.filter((n) => n.toLowerCase().includes(search)) : names;
    const box = $("vtReqVillageList");
    if (shown.length === 0) {
      box.innerHTML = `<div style="font-size:12.5px;color:var(--text-muted);padding:8px;">इस तहसील की गाँव सूची उपलब्ध नहीं है — आप नीचे सीधे गाँव का नाम दर्ज कर सकते हैं।</div>`;
      return;
    }
    box.innerHTML = shown.slice(0, 120).map((vn) => `
      <button type="button" class="btn btn-outline btn-sm vt-req-vil-pick" data-v="${escapeHtml(vn)}" style="width:100%;justify-content:space-between;margin-bottom:5px;min-height:40px;">
        <span>📍 ${escapeHtml(vn)}</span><span>चुनें →</span>
      </button>
    `).join("");
    box.querySelectorAll(".vt-req-vil-pick").forEach((b) => {
      b.addEventListener("click", () => {
        $("vtReqVillageManual").value = b.getAttribute("data-v") || "";
        showToast(`गाँव '${b.getAttribute("data-v")}' चुना गया — अब 'बदलाव अनुरोध भेजें' दबाएं।`);
      });
    });
  }

  function openChangeRequestModal(school) {
    currentModalSchool = school;
    $("vtReqSchoolBanner").innerHTML = `
      <strong>${escapeHtml(school.schoolCode)}</strong> • ${escapeHtml(school.schoolName)}<br>
      <small>वर्तमान डेटाबेस: तहसील <strong>${escapeHtml(school.dbTahasilName || "-")}</strong> • गाँव <strong>${escapeHtml(school.dbVillageName || "-")}</strong></small>
    `;
    const allTehsils = Array.from(new Set([
      ...getSubdistrictListForDistrict(selectedDistCode),
      ...getSchoolsForDistrict(selectedDistCode).map((s) => s.tahasilName).filter(Boolean),
      selectedSubdistrict,
      school.tahasilName
    ].filter(Boolean))).sort((a, b) => a.localeCompare(b));

    const tSel = $("vtReqTehsilSelect");
    tSel.innerHTML = `<option value="">-- तहसील चुनें --</option>` +
      allTehsils.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join("");
    const initTehsil = selectedSubdistrict || school.tahasilName || "";
    tSel.value = allTehsils.includes(initTehsil) ? initTehsil : "";
    $("vtReqTehsilCustom").value = initTehsil;
    $("vtReqVillageSearch").value = "";
    $("vtReqVillageManual").value = selectedVillageName || school.villageName || "";
    renderModalVillageOptions();
    modalEl.classList.add("open");
  }

  async function submitSchoolVillageTehsilRequest() {
    const cleanV = String($("vtReqVillageManual").value || "").trim();
    const cleanT = String($("vtReqTehsilCustom").value || "").trim();
    if (!currentModalSchool) return;
    if (!cleanV) {
      showToast("कृपया गाँव का नाम चुनें या दर्ज करें।");
      return;
    }
    const canon = normalize7DigitCode(currentModalSchool.schoolCode, selectedDistCode);
    const dCode = selectedDistCode || currentModalSchool.districtCode;
    const dName = RBSE_DISTRICTS[dCode] || currentModalSchool.districtName || "";
    const now = Date.now();
    const reqId = `req_${now}_${Math.floor(1000 + Math.random() * 9000)}`;
    const compositeKey = buildCompositeVillageKey(dCode, cleanT || selectedSubdistrict || "sub", cleanV);

    const payloadObj = {
      schoolCode: canon,
      schoolName: currentModalSchool.schoolName,
      districtCode: dCode,
      districtName: dName,
      oldTahasilName: currentModalSchool.dbTahasilName || "",
      oldVillageName: currentModalSchool.dbVillageName || "",
      newTahasilName: cleanT,
      newVillageName: cleanV
    };

    const requestBody = {
      requestId: reqId,
      status: "PENDING",
      requestType: "SCHOOL_VILLAGE_TEHSIL",
      districtCode: dCode,
      districtName: dName,
      subdistrictName: cleanT,
      villageName: cleanV,
      villageCompositeKey: compositeKey,
      submittedByEmail: String(session?.firebaseEmail || `${session?.username || "web"}@vidyatrack.web`).trim(),
      submittedByName: String(session?.displayName || session?.username || "Web User").trim(),
      submittedAt: now,
      summary: `${currentModalSchool.schoolName.slice(0, 48)} (${canon}): ${cleanV}${cleanT ? ` / ${cleanT}` : ""}`,
      payloadJson: JSON.stringify(payloadObj)
    };

    const btn = $("vtSubmitReqBtn");
    btn.disabled = true;
    try {
      // Write ONLY to PendingRequests (NEVER directly to ResultVerification/Schools!)
      await rvRtdbPut(`VillageMapDetails/PendingRequests/${reqId}`, requestBody);

      // Show immediately ONLY on this user's own browser/device until Admin verifies!
      pendingOverrides[canon] = {
        schoolCode: canon,
        schoolName: currentModalSchool.schoolName,
        districtCode: dCode,
        districtName: dName,
        tahasilName: cleanT,
        villageName: cleanV,
        requestId: reqId,
        submittedAt: now
      };
      saveLocalPendingOverrides(pendingOverrides);

      await logWebActivity(
        session,
        "REQUEST_SCHOOL_VILLAGE_TEHSIL",
        `विद्यालय ${currentModalSchool.schoolName} (${canon}) का गाँव '${cleanV}' व तहसील '${cleanT || "-"}' बदलने का अनुरोध भेजा`,
        `District: ${dName} • ReqId: ${reqId}`
      ).catch(() => {});

      modalEl.classList.remove("open");
      showToast("बदलाव अनुरोध Admin वेरिफिकेशन के लिए भेज दिया गया है! अभी यह केवल आपके ब्राउज़र पर दिखेगा ✓");
      renderCurrentMap();
      renderSchoolsList();
    } catch (err) {
      showToast(`अनुरोध भेजने में त्रुटि: ${err.message}`);
    } finally {
      btn.disabled = false;
    }
  }

  // ==================== WIRE EVENTS & GESTURES ====================
  distSel.addEventListener("change", () => {
    if (!distSel.value) goToStateLevel();
    else goToDistrictLevel(distSel.value);
  });
  subSel.addEventListener("change", () => {
    if (!subSel.value) goToDistrictLevel(selectedDistCode);
    else goToSubdistrictLevel(subSel.value);
  });
  vilSel.addEventListener("change", () => {
    if (!vilSel.value) goToSubdistrictLevel(selectedSubdistrict);
    else goToVillageLevel(vilSel.value);
  });
  $("vtMapSyncBtn").addEventListener("click", () => loadSchoolsRegistry(true));
  $("vtSchoolSearchInput").addEventListener("input", renderSchoolsList);
  $("vtShowAllDistSchoolsCb").addEventListener("change", renderSchoolsList);

  $("vtReqTehsilSelect").addEventListener("change", (e) => {
    if (e.target.value) $("vtReqTehsilCustom").value = e.target.value;
    renderModalVillageOptions();
  });
  $("vtReqTehsilCustom").addEventListener("input", renderModalVillageOptions);
  $("vtReqVillageSearch").addEventListener("input", renderModalVillageOptions);
  $("vtSubmitReqBtn").addEventListener("click", submitSchoolVillageTehsilRequest);
  $("vtCloseReqModalX").addEventListener("click", () => modalEl.classList.remove("open"));
  $("vtCloseReqModalBtn").addEventListener("click", () => modalEl.classList.remove("open"));

  // SVG Pan & Zoom Gestures (Mouse drag, 1-finger drag, 2-finger pinch-zoom, wheel, double-click)
  function getSvgBoxMetrics() {
    const rect = svgEl.getBoundingClientRect();
    const vbW = 1000, vbH = 720;
    const scaleBox = Math.min(rect.width / vbW, rect.height / vbH) || 1;
    const renderedW = vbW * scaleBox;
    const renderedH = vbH * scaleBox;
    return {
      scaleBox,
      offsetX: rect.left + (rect.width - renderedW) / 2,
      offsetY: rect.top + (rect.height - renderedH) / 2
    };
  }

  function clientToSvgPoint(clientX, clientY) {
    const m = getSvgBoxMetrics();
    return {
      x: (clientX - m.offsetX) / m.scaleBox,
      y: (clientY - m.offsetY) / m.scaleBox
    };
  }

  function zoomAroundSvgPoint(factor, cx = 500, cy = 360) {
    const oldScale = mapTransform.scale;
    const newScale = Math.min(30, Math.max(0.55, oldScale * factor));
    if (Math.abs(newScale - oldScale) < 1e-5) return;
    const ratio = newScale / oldScale;
    mapTransform.tx = cx - (cx - mapTransform.tx) * ratio;
    mapTransform.ty = cy - (cy - mapTransform.ty) * ratio;
    mapTransform.scale = newScale;
    clampMapTransform();
    applySvgViewportTransform();
  }

  const indiaBtn = $("vtIndiaMapBtn");
  const INDIA_STATE_PALETTE = ["#dbeafe", "#dcfce7", "#fef3c7", "#fce7f3", "#e0e7ff", "#ffedd5", "#ccfbf1", "#f3e8ff"];

  function computeIndiaBorderPriority(label) {
    const k = normKey(label);
    if (k.includes("rajasthan")) return 0;
    const tier1 = ["gujarat", "madhyapradesh", "uttarpradesh", "haryana", "punjab", "delhi", "banaskantha", "sabarkantha", "kutch", "kachchh", "neemuch", "mandsaur", "ratlam", "jhabua", "sheopur", "morena", "shivpuri", "guna", "rajgarh", "agarmalwa", "mathura", "agra", "sirsa", "fatehabad", "hisar", "bhiwani", "mahendragarh", "rewari", "nuh", "fazilka", "muktsar"];
    if (tier1.some((t) => k.includes(t))) return 1;
    const tier2 = ["maharashtra", "uttarakhand", "himachal", "jammu", "kashmir", "ladakh", "chandigarh", "chhattisgarh", "bihar"];
    if (tier2.some((t) => k.includes(t))) return 2;
    const tier3 = ["jharkhand", "westbengal", "odisha", "orissa", "telangana", "andhrapradesh", "karnataka", "goa"];
    if (tier3.some((t) => k.includes(t))) return 3;
    return 4;
  }

  function showInlineIndiaPopup(distName, stateName) {
    let badge = $("vtIndiaInlinePopup");
    if (!badge) {
      badge = document.createElement("div");
      badge.id = "vtIndiaInlinePopup";
      badge.style.cssText = "position:absolute;left:10px;bottom:10px;z-index:25;background:rgba(15,23,42,0.92);color:#fff;padding:8px 12px;border-radius:10px;display:flex;align-items:center;gap:10px;box-shadow:0 6px 18px rgba(0,0,0,0.35);font-size:12px;";
      stageEl.appendChild(badge);
    }
    badge.style.display = "flex";
    badge.innerHTML = `<div><div style="font-weight:800;">${escapeHtml(distName)}</div><div style="color:#bae6fd;font-size:11px;">राज्य/UT: ${escapeHtml(stateName)}</div></div><button type="button" id="vtIndiaInlinePopClose" style="background:none;border:none;color:#fff;font-weight:800;cursor:pointer;font-size:14px;">✕</button>`;
    badge.querySelector("#vtIndiaInlinePopClose")?.addEventListener("click", () => { badge.style.display = "none"; });
  }

  function buildIndiaFeaturePathHtml(ft, idx) {
    if (!currentGeoProjection || !ft || ft.isRaj) return "";
    const g = ft.geom;
    if (!g) return "";
    const rings = [];
    if (g.type === "Polygon" && Array.isArray(g.coordinates)) {
      g.coordinates.forEach((r) => { if (Array.isArray(r) && r.length >= 3) rings.push(r); });
    } else if (g.type === "MultiPolygon" && Array.isArray(g.coordinates)) {
      g.coordinates.forEach((p) => {
        if (Array.isArray(p)) p.forEach((r) => { if (Array.isArray(r) && r.length >= 3) rings.push(r); });
      });
    }
    if (!rings.length) return "";
    // Keep 100% of original GeoJSON vertices (ZERO simplification / point dropping)
    const dStr = rings.map((r) => "M" + r.map(([lo, la]) => {
      const [px, py] = currentGeoProjection.lonLatToSvg(lo, la);
      return `${px.toFixed(2)},${py.toFixed(2)}`;
    }).join("L") + "Z").join(" ");
    let h = 0; for (const ch of ft.sName) h = (h * 31 + ch.charCodeAt(0)) | 0;
    const fill = INDIA_STATE_PALETTE[Math.abs(h) % INDIA_STATE_PALETTE.length];
    return `<path class="vt-india-inline-poly" data-iidx="${idx}" d="${dStr}" fill="${fill}" fill-rule="evenodd" fill-opacity="0.22" stroke="#e2e8f0" stroke-width="0.95" style="cursor:pointer;" />`;
  }

  function attachIndiaInlineClickHandler(layer) {
    if (!layer || layer.dataset.clickBound === "1") return;
    layer.dataset.clickBound = "1";
    layer.addEventListener("click", (e) => {
      const el = e.target?.closest?.(".vt-india-inline-poly");
      if (!el) return;
      const ft = indiaStreamFeatures[Number(el.getAttribute("data-iidx"))];
      if (!ft) return;
      showInlineIndiaPopup(ft.dName, ft.sName);
    });
  }

  function renderIndiaInlineLayer() {
    const layer = $("vtIndiaInlineLayer");
    if (!layer || !satelliteEnabled || !indiaInlineEnabled || !currentGeoProjection) {
      if (layer) layer.innerHTML = "";
      return;
    }
    attachIndiaInlineClickHandler(layer);
    const paths = [];
    indiaStreamFeatures.forEach((ft, idx) => {
      const html = buildIndiaFeaturePathHtml(ft, idx);
      if (html) paths.push(html);
    });
    layer.innerHTML = paths.join("");
  }

  async function startSequentialIndiaStream() {
    if (indiaStreamingActive) return;
    indiaStreamingActive = true;
    try {
      const rajCodeByKey = {};
      Object.entries(RBSE_DISTRICTS).forEach(([code, name]) => { rajCodeByKey[normKey(name)] = code; });
      INDIA_50_DISTRICT_SPECS.forEach((sp) => { rajCodeByKey[normKey(sp.name)] = sp.code; });

      let files = [];
      try {
        const cRes = await fetch("https://api.github.com/repos/itsmeramtheboss/India/contents/");
        if (cRes.ok) {
          const items = await cRes.json();
          for (const it of (items || [])) {
            if (it.type === "file" && /\.geojson$/i.test(it.name) && it.download_url) {
              files.push({ url: it.download_url, name: it.name.replace(/\.geojson$/i, ""), st: "" });
            } else if (it.type === "dir" && it.url) {
              try {
                const sr = await fetch(it.url);
                if (sr.ok) {
                  const sitems = await sr.json();
                  for (const si of (sitems || [])) {
                    if (si.type === "file" && /\.geojson$/i.test(si.name) && si.download_url) {
                      files.push({ url: si.download_url, name: si.name.replace(/\.geojson$/i, ""), st: it.name.replace(/_/g, " ") });
                    }
                  }
                }
              } catch (_) {}
            }
          }
        }
      } catch (_) {}
      if (files.length === 0) {
        files = INDIA_50_DISTRICT_SPECS.map((sp) => ({
          url: `${INDIA_RAW_BASE}${encodeURIComponent(sp.file)}`, name: sp.name, st: "Rajasthan"
        }));
      }

      // Sort strictly from Rajasthan border outward
      files.sort((a, b) => computeIndiaBorderPriority(`${a.st} ${a.name}`) - computeIndiaBorderPriority(`${b.st} ${b.name}`));
      const capped = files;
      let done = 0;
      for (const f of capped) {
        if (!satelliteEnabled || !indiaInlineEnabled) break;
        const key = `${f.st}|${f.name}`.toLowerCase();
        if (!indiaStreamSeen.has(key)) {
          indiaStreamSeen.add(key);
          try {
            const r = await fetch(f.url);
            if (r.ok) {
              const j = await r.json();
              const list = j.type === "FeatureCollection" ? (j.features || []) : (j.type === "Feature" ? [j] : []);
              const newPaths = [];
              list.forEach((ft) => {
                const p = ft.properties || {};
                const dName = String(p.dtname || p.DISTRICT || p.district || p.NAME_2 || p.name || f.name).replace(/_/g, " ").trim();
                const sName = String(p.stname || p.ST_NM || p.STATE || p.state || p.NAME_1 || f.st || (rajCodeByKey[normKey(dName)] ? "Rajasthan" : "India")).replace(/_/g, " ").trim();
                const isRaj = normKey(sName).includes("rajasthan");
                if (ft.geometry && !isRaj) {
                  const newIdx = indiaStreamFeatures.length;
                  const entry = { dName, sName, isRaj, geom: ft.geometry };
                  indiaStreamFeatures.push(entry);
                  const pathHtml = buildIndiaFeaturePathHtml(entry, newIdx);
                  if (pathHtml) newPaths.push(pathHtml);
                }
              });
              if (newPaths.length > 0 && satelliteEnabled && indiaInlineEnabled) {
                const layer = $("vtIndiaInlineLayer");
                if (layer) {
                  attachIndiaInlineClickHandler(layer);
                  layer.insertAdjacentHTML("beforeend", newPaths.join(""));
                }
              }
            }
          } catch (_) {}
        }
        done++;
        if (legendEl && indiaInlineEnabled) {
          legendEl.textContent = `भारत नक्शा स्ट्रीमिंग: ${done} / ${capped.length} (राजस्थान बॉर्डर से बाहर क्रमशः)`;
        }
      }
      if (legendEl && indiaInlineEnabled) {
        legendEl.textContent = `भारत जिले लोड पूर्ण: ${indiaStreamFeatures.length} (किसी भी जिले पर क्लिक करें)`;
      }
    } finally {
      indiaStreamingActive = false;
    }
  }

  if (indiaBtn) {
    indiaBtn.addEventListener("click", () => {
      if (!satelliteEnabled) return;
      indiaInlineEnabled = !indiaInlineEnabled;
      syncSatelliteToggleUi();
      const pop = $("vtIndiaInlinePopup");
      if (!indiaInlineEnabled && pop) pop.style.display = "none";
      if (indiaInlineEnabled) {
        if (mapTransform.scale > 0.55) zoomAroundSvgPoint(0.48 / mapTransform.scale, 500, 360);
        renderIndiaInlineLayer();
        startSequentialIndiaStream().catch(() => {});
      } else {
        renderIndiaInlineLayer();
        if (mapTransform.scale < 1) { mapTransform = { scale: 1, tx: 0, ty: 0 }; applySvgViewportTransform(); }
      }
    });
  }

  $("vtSatelliteBtn").addEventListener("click", () => {
    satelliteEnabled = !satelliteEnabled;
    if (!satelliteEnabled) {
      indiaInlineEnabled = false;
      const pop = $("vtIndiaInlinePopup");
      if (pop) pop.style.display = "none";
    }
    lastSatTileSig = "";
    syncSatelliteToggleUi();
    renderCurrentMap();
  });
  $("vtZoomInBtn").addEventListener("click", () => zoomAroundSvgPoint(1.42, 500, 360));
  $("vtZoomOutBtn").addEventListener("click", () => zoomAroundSvgPoint(1 / 1.42, 500, 360));
  $("vtZoomResetBtn").addEventListener("click", () => {
    mapTransform = { scale: 1, tx: 0, ty: 0 };
    applySvgViewportTransform();
  });
  $("vtFullscreenBtn").addEventListener("click", () => {
    const isFs = mapRootEl ? mapRootEl.classList.toggle("fullscreen") : stageEl.classList.toggle("fullscreen");
    const fsBtn = $("vtFullscreenBtn");
    if (fsBtn) {
      fsBtn.textContent = isFs ? "✕" : "⛶";
      fsBtn.title = isFs ? "फुलस्क्रीन बंद करें" : "फुलस्क्रीन (नीचे विद्यालय सूची स्क्रॉल करें)";
    }
    if (satelliteEnabled) scheduleSatelliteTileUpdate(100);
  });

  const activePointers = new Map();
  let lastPinchDist = 0;
  let lastPinchMid = null;
  let lastPanPt = null;
  let pointerDragDist = 0;

  svgEl.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    try { svgEl.setPointerCapture(e.pointerId); } catch (_) {}
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 1) {
      lastPanPt = { x: e.clientX, y: e.clientY };
      pointerDragDist = 0;
      svgEl.style.cursor = "grabbing";
    } else if (activePointers.size === 2) {
      const pts = Array.from(activePointers.values());
      lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      lastPinchMid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      suppressNextPolyClick = true;
    }
  });

  svgEl.addEventListener("pointermove", (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.size === 2) {
      e.preventDefault();
      const pts = Array.from(activePointers.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      if (lastPinchDist > 8 && dist > 8 && lastPinchMid) {
        const m = getSvgBoxMetrics();
        const svgMid = clientToSvgPoint(mid.x, mid.y);
        mapTransform.tx += (mid.x - lastPinchMid.x) / m.scaleBox;
        mapTransform.ty += (mid.y - lastPinchMid.y) / m.scaleBox;
        zoomAroundSvgPoint(dist / lastPinchDist, svgMid.x, svgMid.y);
      }
      lastPinchDist = dist;
      lastPinchMid = mid;
      suppressNextPolyClick = true;
    } else if (activePointers.size === 1 && lastPanPt) {
      const dxClient = e.clientX - lastPanPt.x;
      const dyClient = e.clientY - lastPanPt.y;
      pointerDragDist += Math.hypot(dxClient, dyClient);
      if (pointerDragDist > 6) suppressNextPolyClick = true;
      const m = getSvgBoxMetrics();
      mapTransform.tx += dxClient / m.scaleBox;
      mapTransform.ty += dyClient / m.scaleBox;
      lastPanPt = { x: e.clientX, y: e.clientY };
      clampMapTransform();
      applySvgViewportTransform();
    }
  });

  const handlePointerEnd = (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) {
      lastPinchDist = 0;
      lastPinchMid = null;
    }
    if (activePointers.size === 1) {
      const rem = Array.from(activePointers.values())[0];
      lastPanPt = { x: rem.x, y: rem.y };
    } else if (activePointers.size === 0) {
      lastPanPt = null;
      svgEl.style.cursor = "grab";
      if (pointerDragDist <= 6) suppressNextPolyClick = false;
    }
  };

  svgEl.addEventListener("pointerup", handlePointerEnd);
  svgEl.addEventListener("pointercancel", handlePointerEnd);

  svgEl.addEventListener("wheel", (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.24 : (1 / 1.24);
    const svgPt = clientToSvgPoint(e.clientX, e.clientY);
    zoomAroundSvgPoint(factor, svgPt.x, svgPt.y);
  }, { passive: false });

  svgEl.addEventListener("dblclick", (e) => {
    e.preventDefault();
    const svgPt = clientToSvgPoint(e.clientX, e.clientY);
    zoomAroundSvgPoint(1.65, svgPt.x, svgPt.y);
  });

  // Boot default Rajasthan State Map immediately, then upgrade seamlessly with India 50-District GeoJSON!
  await ensureBaseRajasthanGeo();
  renderBreadcrumbs();
  renderCurrentMap();
  loadIndia50DistrictsGeoJson().catch(() => {});
  loadSchoolsRegistry(false);

  return {
    reload: () => loadSchoolsRegistry(true),
    goToStateLevel
  };
}
