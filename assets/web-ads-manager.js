// VidyaTrack Web — Unified AdMob / Google AdSense Remote Control & Smart Ad Engine
// Shares Firebase RTDB node `Admin_Settings/AdMob_Config` with the Android App.
// Enforces: Master/Web ON-OFF, Dummy vs Live AdSense mode, rolling 1-hour & 24-hour caps,
// minimum cooldown interval (minutes), global & per-role ad-type controls, and Super Admin UI.

import { PRIMARY_RTDB_URL } from "./firebase-config.js";
import { rtdbGet, escapeHtml, showToast, isMandatoryPasswordChangeActive } from "./vidyatrack-core.js";

const STORAGE_CFG_KEY = "vt_admob_config_cache_v1";
const STORAGE_IMP_KEY = "vt_admob_web_impressions_v1";
const ONE_HOUR_MS = 60 * 60 * 1000;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

const ORDERED_ROLES = [
  { key: "STANDARD_USER", label: "Standard User (विद्यालय प्रभारी)" },
  { key: "TEACHER", label: "Teacher (अध्यापक)" },
  { key: "PARENTS", label: "Parents (अभिभावक)" }
];

const DEFAULT_CONFIG = {
  masterEnabled: true,
  appAdsEnabled: true,
  webAdsEnabled: true,
  dummyModeEnabled: true,
  androidAppId: "ca-app-pub-3940256099942544~3347511713",
  androidBannerUnitId: "ca-app-pub-3940256099942544/6300978111",
  androidInterstitialUnitId: "ca-app-pub-3940256099942544/1033173712",
  androidNativeUnitId: "ca-app-pub-3940256099942544/2247696110",
  webAdSenseClientId: "",
  webBannerSlotId: "",
  webInterstitialSlotId: "",
  webNativeSlotId: "",
  maxAdsPerHour: 6,
  maxAdsPer24Hours: 24,
  minIntervalMinutes: 10,
  bannerRefreshSeconds: 60,
  allowBannerAds: true,
  allowInterstitialAds: false,
  allowNativeCardAds: true,
  roleRules: {
    STANDARD_USER: { enabled: true, maxPerHour: 4, maxPer24Hours: 16, allowBanner: true, allowInterstitial: false, allowNativeCard: true },
    TEACHER: { enabled: true, maxPerHour: 6, maxPer24Hours: 24, allowBanner: true, allowInterstitial: true, allowNativeCard: true },
    PARENTS: { enabled: true, maxPerHour: 6, maxPer24Hours: 24, allowBanner: true, allowInterstitial: true, allowNativeCard: true }
  },
  updatedAt: 0,
  updatedBy: ""
};

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function normalizeConfig(raw) {
  const src = (raw && typeof raw === "object") ? raw : {};
  const roleRules = {};
  ORDERED_ROLES.forEach(({ key }) => {
    const def = DEFAULT_CONFIG.roleRules[key];
    const r = src.roleRules?.[key] || {};
    roleRules[key] = {
      enabled: typeof r.enabled === "boolean" ? r.enabled : def.enabled,
      maxPerHour: clampInt(r.maxPerHour, 0, 60, def.maxPerHour),
      maxPer24Hours: clampInt(r.maxPer24Hours, 0, 300, def.maxPer24Hours),
      allowBanner: typeof r.allowBanner === "boolean" ? r.allowBanner : def.allowBanner,
      allowInterstitial: typeof r.allowInterstitial === "boolean" ? r.allowInterstitial : def.allowInterstitial,
      allowNativeCard: typeof r.allowNativeCard === "boolean" ? r.allowNativeCard : def.allowNativeCard
    };
  });

  return {
    masterEnabled: typeof src.masterEnabled === "boolean" ? src.masterEnabled : DEFAULT_CONFIG.masterEnabled,
    appAdsEnabled: typeof src.appAdsEnabled === "boolean" ? src.appAdsEnabled : DEFAULT_CONFIG.appAdsEnabled,
    webAdsEnabled: typeof src.webAdsEnabled === "boolean" ? src.webAdsEnabled : DEFAULT_CONFIG.webAdsEnabled,
    dummyModeEnabled: typeof src.dummyModeEnabled === "boolean" ? src.dummyModeEnabled : DEFAULT_CONFIG.dummyModeEnabled,
    androidAppId: String(src.androidAppId ?? DEFAULT_CONFIG.androidAppId).trim(),
    androidBannerUnitId: String(src.androidBannerUnitId ?? DEFAULT_CONFIG.androidBannerUnitId).trim(),
    androidInterstitialUnitId: String(src.androidInterstitialUnitId ?? DEFAULT_CONFIG.androidInterstitialUnitId).trim(),
    androidNativeUnitId: String(src.androidNativeUnitId ?? DEFAULT_CONFIG.androidNativeUnitId).trim(),
    webAdSenseClientId: String(src.webAdSenseClientId ?? "").trim(),
    webBannerSlotId: String(src.webBannerSlotId ?? "").trim(),
    webInterstitialSlotId: String(src.webInterstitialSlotId ?? "").trim(),
    webNativeSlotId: String(src.webNativeSlotId ?? "").trim(),
    maxAdsPerHour: clampInt(src.maxAdsPerHour, 0, 60, DEFAULT_CONFIG.maxAdsPerHour),
    maxAdsPer24Hours: clampInt(src.maxAdsPer24Hours, 0, 300, DEFAULT_CONFIG.maxAdsPer24Hours),
    minIntervalMinutes: clampInt(src.minIntervalMinutes, 0, 240, DEFAULT_CONFIG.minIntervalMinutes),
    bannerRefreshSeconds: clampInt(src.bannerRefreshSeconds, 20, 600, DEFAULT_CONFIG.bannerRefreshSeconds),
    allowBannerAds: typeof src.allowBannerAds === "boolean" ? src.allowBannerAds : DEFAULT_CONFIG.allowBannerAds,
    allowInterstitialAds: typeof src.allowInterstitialAds === "boolean" ? src.allowInterstitialAds : DEFAULT_CONFIG.allowInterstitialAds,
    allowNativeCardAds: typeof src.allowNativeCardAds === "boolean" ? src.allowNativeCardAds : DEFAULT_CONFIG.allowNativeCardAds,
    roleRules,
    updatedAt: Number(src.updatedAt || 0),
    updatedBy: String(src.updatedBy || "")
  };
}

function resolveSessionAdRole(session) {
  if (!session) return "STANDARD_USER";
  const r = String(session.role || "").trim().toUpperCase();
  if (r === "TEACHER") return "TEACHER";
  if (r === "PARENTS" || r === "PARENT") return "PARENTS";
  return "STANDARD_USER";
}

function readImpStore() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_IMP_KEY) || "{}");
    return (parsed && typeof parsed === "object") ? parsed : {};
  } catch (_) {
    return {};
  }
}

function writeImpStore(obj) {
  try {
    localStorage.setItem(STORAGE_IMP_KEY, JSON.stringify(obj));
  } catch (_) {}
}

function getRoleImpressionStats(roleKey) {
  const now = Date.now();
  const store = readImpStore();
  const rawList = Array.isArray(store[roleKey]?.ts) ? store[roleKey].ts : [];
  const valid24 = rawList.filter((t) => Number.isFinite(t) && (now - t) <= TWENTY_FOUR_HOURS_MS);
  const valid1h = valid24.filter((t) => (now - t) <= ONE_HOUR_MS);
  return {
    lastHour: valid1h.length,
    last24h: valid24.length,
    lastByType: store[roleKey]?.lastByType || {}
  };
}

function recordWebImpression(roleKey, slotType) {
  const now = Date.now();
  const store = readImpStore();
  if (!store[roleKey]) store[roleKey] = { ts: [], lastByType: {} };
  const prevShown = Number(store[roleKey].lastByType?.[slotType] || 0);
  if (slotType === "BANNER" && (now - prevShown) < 45_000) return;

  const pruned = (Array.isArray(store[roleKey].ts) ? store[roleKey].ts : [])
    .filter((t) => Number.isFinite(t) && (now - t) <= TWENTY_FOUR_HOURS_MS);
  pruned.push(now);
  store[roleKey].ts = pruned.slice(-400);
  store[roleKey].lastByType = { ...(store[roleKey].lastByType || {}), [slotType]: now };
  writeImpStore(store);
}

function resetWebImpressions() {
  try {
    localStorage.removeItem(STORAGE_IMP_KEY);
  } catch (_) {}
}

function canShowWebAd(cfg, roleKey, slotType, checkCooldown = true) {
  if (!cfg.masterEnabled || !cfg.webAdsEnabled) return false;
  if (slotType === "BANNER" && !cfg.allowBannerAds) return false;
  if (slotType === "INTERSTITIAL" && !cfg.allowInterstitialAds) return false;
  if (slotType === "NATIVE_CARD" && !cfg.allowNativeCardAds) return false;

  const rule = cfg.roleRules[roleKey] || DEFAULT_CONFIG.roleRules.STANDARD_USER;
  if (!rule.enabled) return false;
  if (slotType === "BANNER" && !rule.allowBanner) return false;
  if (slotType === "INTERSTITIAL" && !rule.allowInterstitial) return false;
  if (slotType === "NATIVE_CARD" && !rule.allowNativeCard) return false;

  const maxHour = Math.min(cfg.maxAdsPerHour, rule.maxPerHour);
  const max24 = Math.min(cfg.maxAdsPer24Hours, rule.maxPer24Hours);
  const stats = getRoleImpressionStats(roleKey);
  if (maxHour <= 0 || stats.lastHour >= maxHour) return false;
  if (max24 <= 0 || stats.last24h >= max24) return false;

  if (checkCooldown && cfg.minIntervalMinutes > 0 && slotType !== "BANNER") {
    const prev = Number(stats.lastByType?.[slotType] || 0);
    if (prev > 0 && (Date.now() - prev) < cfg.minIntervalMinutes * 60_000) {
      return false;
    }
  }
  return true;
}

function ensureAdSenseScriptLoaded(clientId) {
  const clean = String(clientId || "").trim();
  if (!clean.startsWith("ca-pub-")) return false;
  if (document.querySelector(`script[data-vt-adsense="${clean}"]`)) return true;
  const s = document.createElement("script");
  s.async = true;
  s.crossOrigin = "anonymous";
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clean)}`;
  s.setAttribute("data-vt-adsense", clean);
  document.head.appendChild(s);
  return true;
}

function renderAdSenseInsHtml(clientId, slotId, format = "auto") {
  return `
    <ins class="adsbygoogle"
         style="display:block;width:100%;"
         data-ad-client="${escapeHtml(clientId)}"
         data-ad-slot="${escapeHtml(slotId)}"
         data-ad-format="${escapeHtml(format)}"
         data-full-width-responsive="true"></ins>
  `;
}

function pushAdSenseSlot() {
  try {
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  } catch (_) {}
}

async function fetchAdMobConfig() {
  let cached = null;
  try {
    const raw = localStorage.getItem(STORAGE_CFG_KEY);
    if (raw) cached = normalizeConfig(JSON.parse(raw));
  } catch (_) {}

  try {
    const cloud = await rtdbGet(PRIMARY_RTDB_URL, "Admin_Settings/AdMob_Config");
    if (cloud && typeof cloud === "object") {
      const normalized = normalizeConfig(cloud);
      try { localStorage.setItem(STORAGE_CFG_KEY, JSON.stringify(normalized)); } catch (_) {}
      return normalized;
    }
  } catch (_) {}

  return cached || normalizeConfig(DEFAULT_CONFIG);
}

function mountWebBannerSlot(cfg, roleKey) {
  if (!canShowWebAd(cfg, roleKey, "BANNER", false)) return;
  const container = document.querySelector("main.page-container") || document.body;
  if (!container || document.getElementById("vtWebBannerAdSlot")) return;

  recordWebImpression(roleKey, "BANNER");
  const isLive = !cfg.dummyModeEnabled && cfg.webAdSenseClientId.startsWith("ca-pub-") && cfg.webBannerSlotId.length >= 4;

  const wrap = document.createElement("div");
  wrap.id = "vtWebBannerAdSlot";
  wrap.style.cssText = "margin:14px 0 8px 0;";

  if (isLive && ensureAdSenseScriptLoaded(cfg.webAdSenseClientId)) {
    wrap.innerHTML = `
      <div style="background:#ffffff;border:1px solid #cbd5e1;border-radius:12px;padding:6px;text-align:center;">
        <div style="font-size:10px;color:#64748b;text-align:right;margin-bottom:2px;">Advertisement</div>
        ${renderAdSenseInsHtml(cfg.webAdSenseClientId, cfg.webBannerSlotId, "horizontal")}
      </div>
    `;
    container.appendChild(wrap);
    pushAdSenseSlot();
  } else {
    wrap.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 13px;border-radius:12px;border:1px solid #cbd5e1;background:linear-gradient(90deg,#f8fafc 0%,#eff6ff 100%);color:#0f172a;">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
          <span style="padding:2px 7px;border-radius:5px;background:#e2e8f0;color:#334155;font-size:10px;font-weight:800;letter-spacing:0.3px;flex-shrink:0;">Sponsored</span>
          <div style="min-width:0;">
            <div style="font-size:13px;font-weight:800;color:#0f172a;">स्मार्ट डिजिटल शिक्षा व ऑनलाइन स्कूल प्रबंधन</div>
            <div style="font-size:11.5px;color:#475569;">त्वरित उपस्थिति, ऑनलाइन परीक्षा रिपोर्ट, सुरक्षित क्लाउड डेटा व अभिभावक संवाद।</div>
          </div>
        </div>
        <button type="button" id="vtCloseWebBannerBtn" aria-label="बंद करें" style="border:none;background:transparent;color:#475569;font-size:16px;font-weight:800;cursor:pointer;min-width:34px;min-height:34px;">✕</button>
      </div>
    `;
    container.appendChild(wrap);
    document.getElementById("vtCloseWebBannerBtn")?.addEventListener("click", () => wrap.remove());
  }
}

function mountWebNativeCardSlot(cfg, roleKey, activeKey) {
  const safeNativePages = ["dashboard", "teacherPortal", "parentsPortal"];
  if (!safeNativePages.includes(String(activeKey || ""))) return;
  if (!canShowWebAd(cfg, roleKey, "NATIVE_CARD", false)) return;
  const container = document.querySelector("main.page-container");
  if (!container || document.getElementById("vtWebNativeAdSlot")) return;

  recordWebImpression(roleKey, "NATIVE_CARD");
  const isLive = !cfg.dummyModeEnabled && cfg.webAdSenseClientId.startsWith("ca-pub-") && (cfg.webNativeSlotId || cfg.webBannerSlotId).length >= 4;

  const card = document.createElement("section");
  card.id = "vtWebNativeAdSlot";
  card.className = "card";
  card.style.cssText = "border:1.5px solid #fcd34d;background:#fffbeb;padding:12px 14px;";

  if (isLive && ensureAdSenseScriptLoaded(cfg.webAdSenseClientId)) {
    card.style.background = "#ffffff";
    card.style.borderColor = "#cbd5e1";
    card.innerHTML = `
      <div style="font-size:10.5px;color:#64748b;margin-bottom:4px;">Sponsored</div>
      ${renderAdSenseInsHtml(cfg.webAdSenseClientId, cfg.webNativeSlotId || cfg.webBannerSlotId, "fluid")}
    `;
    container.appendChild(card);
    pushAdSenseSlot();
  } else {
    card.style.background = "#f8fafc";
    card.style.borderColor = "#cbd5e1";
    card.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">
        <div style="min-width:0;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:3px;">
            <span style="padding:2px 7px;border-radius:5px;background:#e2e8f0;color:#334155;font-size:10px;font-weight:800;">Sponsored</span>
            <strong style="font-size:13px;color:#0f172a;">शिक्षण संसाधन एवं डिजिटल कैम्पस समाधान</strong>
          </div>
          <div style="font-size:12px;color:#475569;line-height:1.45;">
            विद्यार्थियों की प्रगति, दैनिक गृहकार्य, परीक्षा परिणाम और फीस रसीद — सब कुछ एक सुरक्षित मंच पर।
          </div>
        </div>
        <button type="button" id="vtCloseWebNativeBtn" aria-label="बंद करें" style="border:none;background:transparent;color:#475569;font-size:16px;font-weight:800;cursor:pointer;min-width:34px;min-height:34px;">✕</button>
      </div>
    `;
    container.appendChild(card);
    document.getElementById("vtCloseWebNativeBtn")?.addEventListener("click", () => card.remove());
  }
}

function maybeShowWebInterstitialModal(cfg, roleKey, activeKey) {
  if (isMandatoryPasswordChangeActive()) return;
  const blockedPages = ["money", "userProfile", "studentEdit", "teacherEdit"];
  if (blockedPages.includes(String(activeKey || ""))) return;
  if (!canShowWebAd(cfg, roleKey, "INTERSTITIAL", true)) return;
  if (document.getElementById("vtWebInterstitialBackdrop")) return;

  recordWebImpression(roleKey, "INTERSTITIAL");
  const isLive = !cfg.dummyModeEnabled && cfg.webAdSenseClientId.startsWith("ca-pub-") && (cfg.webInterstitialSlotId || cfg.webBannerSlotId).length >= 4;

  const overlay = document.createElement("div");
  overlay.id = "vtWebInterstitialBackdrop";
  overlay.style.cssText = "position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,0.72);display:flex;align-items:center;justify-content:center;padding:16px;";
  overlay.innerHTML = `
    <div style="width:100%;max-width:460px;background:#ffffff;border-radius:18px;border:1.5px solid #cbd5e1;padding:18px;box-shadow:0 20px 50px rgba(0,0,0,0.35);">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
        <span style="padding:3px 9px;border-radius:6px;background:#e2e8f0;color:#334155;font-size:11px;font-weight:800;">Sponsored</span>
        <span id="vtInterstitialTimer" style="font-size:12px;font-weight:800;color:#475569;">3s...</span>
      </div>
      <div id="vtInterstitialContent" style="border-radius:12px;background:#f8fafc;border:1px solid #cbd5e1;padding:22px 14px;text-align:center;margin-bottom:14px;">
        ${isLive
          ? renderAdSenseInsHtml(cfg.webAdSenseClientId, cfg.webInterstitialSlotId || cfg.webBannerSlotId, "rectangle")
          : `
            <div style="font-size:32px;margin-bottom:6px;">🎓</div>
            <div style="font-size:15.5px;font-weight:800;color:#0f172a;margin-bottom:6px;">डिजिटल विद्यालय एवं स्मार्ट शिक्षा नेटवर्क</div>
            <div style="font-size:12.5px;color:#334155;line-height:1.5;">
              त्वरित शैक्षणिक रिपोर्ट, उपस्थिति विश्लेषण और पेपरलेस विद्यालय प्रबंधन के साथ समय बचाएं।
            </div>
          `}
      </div>
      <button type="button" id="vtCloseInterstitialBtn" disabled class="btn btn-primary btn-block" style="min-height:46px;font-weight:800;">
        कृपया प्रतीक्षा करें (3s)
      </button>
    </div>
  `;
  document.body.appendChild(overlay);
  if (isLive && ensureAdSenseScriptLoaded(cfg.webAdSenseClientId)) {
    pushAdSenseSlot();
  }

  let remain = 3;
  const timerEl = document.getElementById("vtInterstitialTimer");
  const closeBtn = document.getElementById("vtCloseInterstitialBtn");
  const iv = setInterval(() => {
    remain--;
    if (remain > 0) {
      if (timerEl) timerEl.textContent = `${remain}s...`;
      if (closeBtn) closeBtn.textContent = `कृपया प्रतीक्षा करें (${remain}s)`;
    } else {
      clearInterval(iv);
      if (timerEl) timerEl.textContent = "तैयार ✓";
      if (closeBtn) {
        closeBtn.disabled = false;
        closeBtn.textContent = "✕ विज्ञापन बंद करें और आगे बढ़ें";
      }
    }
  }, 1000);

  closeBtn?.addEventListener("click", () => {
    clearInterval(iv);
    overlay.remove();
  });
}

export async function initWebAdsForSession(session, activeKey) {
  if (!session) return;
  if (isMandatoryPasswordChangeActive(session)) return;

  const cfg = await fetchAdMobConfig();
  const roleKey = resolveSessionAdRole(session);

  mountWebNativeCardSlot(cfg, roleKey, activeKey);
  mountWebBannerSlot(cfg, roleKey);
  setTimeout(() => {
    if (!isMandatoryPasswordChangeActive(session)) {
      maybeShowWebInterstitialModal(cfg, roleKey, activeKey);
    }
  }, 1500);
}
