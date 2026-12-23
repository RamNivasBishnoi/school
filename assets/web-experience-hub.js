// VidyaTrack Web Experience Hub:
// 1. Persistent Android Browser App Open / APK Download FAB
// 2. Teacher Login Self-Attendance Popup + Persistent Side FAB (strictly hidden if Admin/Standard saved)
// 3. Unified 3-Tier Web Notification Center (Inbox + Broadcast + Auto-Activity Toggles + Admin Default Alerts)

import {
  PRIMARY_RTDB_URL,
  ANDROID_APK_DOWNLOAD_URL,
  rtdbGet,
  rtdbPut,
  rtdbPatch,
  resolveSchoolPath,
  emitLiveSignal,
  fetchSchoolEntity,
  allocateNextEntityId,
  saveTeacherAttendanceItem,
  computeAttendanceTimeWindow,
  evaluateWebTeacherDayStatus,
  isTeacherRecordLockedByManagement,
  isWithinSchoolPeriodHoursWeb,
  TEACHER_ATT_REMARKS,
  getLocalIsoDate,
  getWebTrustedDate,
  getWebTrustedTodayIso,
  isWebAdminRole,
  getDisplayRoleLabel,
  ackLiveNotifLocal,
  dismissWebTaskAlert,
  logWebActivity,
  showToast,
  escapeHtml
} from "./vidyatrack-core.js";

const ANDROID_PACKAGE_ID = "com.vidyatrack.school";
const ANDROID_DEEP_LINK = "vidyatrack://open";
const ANDROID_FAB_POS_KEY = "vt_android_fab_pos_v1";
const NOTIF_SEEN_KEY = "vt_web_notif_seen_ids_v1";
const NOTIF_READ_KEY = "vt_web_notif_read_ids_v1";
const TEACHER_POPUP_DISMISSED_KEY = "vt_teacher_self_att_popup_dismissed_v1";

function getHubUserScope(session) {
  if (!session) return "guest";
  return `${session.nodeName || "S"}_${session.sessionKey || "Y"}_${session.teacherId || session.username || "guest"}`
    .replace(/[^a-zA-Z0-9_.-]/g, "_");
}

// ==================== DEFAULT NOTIFICATION CONFIG (SHARED WITH ANDROID) ====================
export function getDefaultNotificationConfig() {
  return {
    updatedAt: 0,
    defaultNotifications: {
      morningAttendance: {
        enabled: true,
        time: "08:30",
        title: "📋 सुबह की हाजिरी अनुस्मारक",
        message: "कृपया आज की शिक्षक एवं विद्यार्थी उपस्थिति समय पर दर्ज करें।"
      },
      homeworkCheck: {
        enabled: true,
        time: "12:30",
        title: "📚 गृहकार्य जांच अनुस्मारक",
        message: "कृपया अपनी कक्षाओं के विद्यार्थियों का गृहकार्य चेक करके ऐप/वेब में सेव करें।"
      },
      feeDueReminder: {
        enabled: true,
        time: "10:00",
        title: "💳 बकाया फीस अनुस्मारक",
        message: "प्रिय अभिभावक, कृपया विद्यालय की बकाया फीस समय पर जमा कराएं।"
      },
      examReminder: {
        enabled: true,
        time: "09:00",
        title: "📝 परीक्षा एवं अंक प्रविष्टि अलर्ट",
        message: "परीक्षा कार्यक्रम व अंक प्रविष्टि की स्थिति जांचें।"
      },
      holidayAlert: {
        enabled: true,
        time: "07:30",
        title: "🏖️ विद्यालय अवकाश सूचना",
        message: "आज विद्यालय में घोषित अवकाश है।"
      },
      busAlert: {
        enabled: true,
        time: "07:15",
        title: "🚌 स्कूल बस समय सूचना",
        message: "कृपया स्कूल बस के निर्धारित समय व रूट की जांच करें।"
      }
    },
    activityTriggers: {
      homeworkCheckToParent: true,
      studentAttendanceToParent: true,
      feePaymentToParent: true,
      teacherAttendanceByMgmtToTeacher: true,
      salarySlipToTeacher: true,
      busUpdateToParentAndDriver: true,
      examResultToParent: true,
      parentFeedbackToAdminAndParent: true
    }
  };
}

function mergeNotificationConfig(raw) {
  const def = getDefaultNotificationConfig();
  if (!raw || typeof raw !== "object") return def;
  const merged = {
    updatedAt: Number(raw.updatedAt || 0),
    defaultNotifications: { ...def.defaultNotifications },
    activityTriggers: { ...def.activityTriggers }
  };
  if (raw.defaultNotifications && typeof raw.defaultNotifications === "object") {
    for (const k of Object.keys(def.defaultNotifications)) {
      if (raw.defaultNotifications[k] && typeof raw.defaultNotifications[k] === "object") {
        merged.defaultNotifications[k] = {
          ...def.defaultNotifications[k],
          ...raw.defaultNotifications[k],
          enabled: raw.defaultNotifications[k].enabled !== false
        };
      }
    }
  }
  if (raw.activityTriggers && typeof raw.activityTriggers === "object") {
    for (const k of Object.keys(def.activityTriggers)) {
      if (typeof raw.activityTriggers[k] === "boolean") {
        merged.activityTriggers[k] = raw.activityTriggers[k];
      }
    }
  }
  return merged;
}

// ==================== SHARED HUB STYLES ====================
function ensureHubStyles() {
  if (document.getElementById("vtExperienceHubStyles")) return;
  const st = document.createElement("style");
  st.id = "vtExperienceHubStyles";
  st.textContent = `
    .vt-android-app-fab {
      position: fixed;
      left: 14px;
      bottom: 76px;
      z-index: 9400;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 10px 14px;
      border-radius: 999px;
      border: 1.5px solid rgba(255,255,255,0.45);
      background: linear-gradient(135deg, #0f766e, #0d9488);
      color: #ffffff;
      font-weight: 800;
      font-size: 12.5px;
      font-family: inherit;
      box-shadow: 0 10px 24px rgba(15, 118, 110, 0.36);
      cursor: grab;
      touch-action: none;
      user-select: none;
      -webkit-user-select: none;
      min-height: 44px;
      transition: transform 0.16s ease, box-shadow 0.16s ease;
    }
    .vt-android-app-fab.dragging { cursor: grabbing; transition: none; transform: scale(1.03); }
    .vt-android-app-fab:active { transform: scale(0.96); }
    @media (min-width: 900px) {
      .vt-android-app-fab { bottom: 20px; }
    }

    .vt-teacher-att-side-fab {
      position: fixed;
      right: 12px;
      bottom: 82px;
      z-index: 9450;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 11px 15px;
      border-radius: 999px;
      border: 2px solid #ffffff;
      color: #ffffff;
      font-weight: 800;
      font-size: 13px;
      font-family: inherit;
      box-shadow: 0 10px 26px rgba(180, 83, 9, 0.42);
      cursor: pointer;
      min-height: 48px;
      animation: vtFabPulse 2.4s infinite;
    }
    .vt-teacher-att-side-fab.leave { background: linear-gradient(135deg, #d97706, #b45309); }
    .vt-teacher-att-side-fab.absent { background: linear-gradient(135deg, #dc2626, #991b1b); }
    @keyframes vtFabPulse {
      0%, 100% { box-shadow: 0 8px 22px rgba(220, 38, 38, 0.34); }
      50% { box-shadow: 0 10px 28px rgba(245, 158, 11, 0.58); }
    }

    .vt-hub-modal-backdrop {
      position: fixed;
      inset: 0;
      z-index: 9990;
      background: rgba(15, 23, 42, 0.62);
      backdrop-filter: blur(3px);
      display: none;
      align-items: center;
      justify-content: center;
      padding: 14px;
    }
    .vt-hub-modal-backdrop.open { display: flex; }
    .vt-hub-modal-card {
      width: min(560px, 96vw);
      max-height: 88vh;
      background: #ffffff;
      color: #0f172a;
      border-radius: 18px;
      box-shadow: 0 24px 64px rgba(15, 23, 42, 0.35);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      border: 1px solid #cbd5e1;
    }
    .vt-hub-modal-head {
      padding: 14px 16px;
      background: linear-gradient(135deg, #123666, #1d4ed8);
      color: #ffffff;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .vt-hub-modal-head h3 { margin: 0; font-size: 15.5px; font-weight: 800; color: #ffffff; }
    .vt-hub-modal-body {
      padding: 14px 16px;
      overflow-y: auto;
      flex: 1 1 auto;
    }
    .vt-hub-tabs {
      display: flex;
      gap: 6px;
      flex-wrap: wrap;
      padding: 10px 14px 8px;
      background: #f8fafc;
      border-bottom: 1px solid #e2e8f0;
    }
    .vt-hub-tab {
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #334155;
      padding: 7px 11px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
    }
    .vt-hub-tab.active {
      background: #1d4ed8;
      color: #ffffff;
      border-color: #1d4ed8;
    }
    .vt-notif-item {
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 11px 12px;
      margin-bottom: 9px;
      background: #ffffff;
    }
    .vt-notif-item.unread {
      border-color: #93c5fd;
      background: #eff6ff;
    }
    .vt-notif-badge {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 18px;
      height: 18px;
      padding: 0 5px;
      border-radius: 999px;
      background: #dc2626;
      color: #ffffff;
      font-size: 10.5px;
      font-weight: 900;
      margin-left: 4px;
    }
    .vt-toggle-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 10px 12px;
      border-radius: 10px;
      border: 1px solid #e2e8f0;
      background: #f8fafc;
      margin-bottom: 8px;
    }
    .vt-att-choice-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
      margin: 12px 0;
    }
    .vt-att-choice-btn {
      border: 2px solid #cbd5e1;
      border-radius: 12px;
      padding: 12px 8px;
      background: #ffffff;
      color: #0f172a;
      font-weight: 800;
      font-size: 13px;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      min-height: 68px;
    }
    .vt-att-choice-btn.sel-p { border-color: #15803d; background: #dcfce7; color: #14532d; }
    .vt-att-choice-btn.sel-l { border-color: #d97706; background: #fef3c7; color: #78350f; }
    .vt-att-choice-btn.sel-a { border-color: #dc2626; background: #fee2e2; color: #7f1d1d; }
  `;
  document.head.appendChild(st);
}

// ==================== 1. ANDROID BROWSER PERSISTENT APP OPEN / DOWNLOAD FAB ====================
let _cachedLatestApkUrl = "";

async function resolveLatestApkDownloadUrl() {
  if (_cachedLatestApkUrl) return _cachedLatestApkUrl;
  let resolved = ANDROID_APK_DOWNLOAD_URL;
  try {
    const cfg = await rtdbGet(PRIMARY_RTDB_URL, "Admin_Settings/app_update").catch(() => null);
    const candidate = String(cfg?.apkDownloadUrl || cfg?.apkUrl || cfg?.downloadUrl || "").trim();
    if (candidate && /^https?:\/\//i.test(candidate)) {
      resolved = candidate;
    }
  } catch (_) {}
  _cachedLatestApkUrl = resolved;
  return resolved;
}

export function launchInstalledAppOrDownloadApk(apkUrl) {
  const safeApk = String(apkUrl || ANDROID_APK_DOWNLOAD_URL).trim();
  const ua = String(navigator.userAgent || "");
  const isChromiumAndroid = /Android/i.test(ua) && /(Chrome|EdgA|Brave|OPR|SamsungBrowser)/i.test(ua) && !/Firefox/i.test(ua);

  if (isChromiumAndroid) {
    // Native Android Intent URI: directly opens com.vidyatrack.school if installed,
    // otherwise Android browser automatically navigates to S.browser_fallback_url (APK download)!
    const intentUri =
      `intent://open#Intent;scheme=vidyatrack;package=${ANDROID_PACKAGE_ID};` +
      `S.browser_fallback_url=${encodeURIComponent(safeApk)};end`;
    window.location.href = intentUri;
    return;
  }

  // Fallback for Firefox / WebView / other Android browsers:
  let appOpened = false;
  const onVis = () => {
    if (document.hidden || document.visibilityState === "hidden") appOpened = true;
  };
  document.addEventListener("visibilitychange", onVis);
  window.addEventListener("blur", () => { appOpened = true; }, { once: true });

  window.location.href = ANDROID_DEEP_LINK;
  setTimeout(() => {
    document.removeEventListener("visibilitychange", onVis);
    if (!appOpened && document.visibilityState !== "hidden") {
      window.location.href = safeApk;
    }
  }, 1450);
}

export function initAndroidBrowserAppFab() {
  try {
    const ua = String(navigator.userAgent || "");
    if (!/Android/i.test(ua)) return;
    if (document.getElementById("vtAndroidAppOpenFab")) return;
    ensureHubStyles();

    const btn = document.createElement("button");
    btn.type = "button";
    btn.id = "vtAndroidAppOpenFab";
    btn.className = "vt-android-app-fab";
    btn.setAttribute("aria-label", "VidyaTrack Android ऐप खोलें या डाउनलोड करें (खींचकर कहीं भी रखें)");
    btn.innerHTML = `<span style="font-size:15px;">📱</span><span>VidyaTrack ऐप खोलें</span>`;
    document.body.appendChild(btn);

    const clampAndApplyPos = (leftPx, topPx, persist = false) => {
      const rect = btn.getBoundingClientRect();
      const w = Math.max(rect.width || 150, 48);
      const h = Math.max(rect.height || 44, 44);
      const minX = 8;
      const minY = 8;
      const maxX = Math.max(minX, window.innerWidth - w - 8);
      const maxY = Math.max(minY, window.innerHeight - h - 8);
      const clampedX = Math.round(Math.max(minX, Math.min(maxX, leftPx)));
      const clampedY = Math.round(Math.max(minY, Math.min(maxY, topPx)));
      btn.style.left = `${clampedX}px`;
      btn.style.top = `${clampedY}px`;
      btn.style.right = "auto";
      btn.style.bottom = "auto";
      if (persist) {
        try {
          localStorage.setItem(ANDROID_FAB_POS_KEY, JSON.stringify({ left: clampedX, top: clampedY }));
        } catch (_) {}
      }
    };

    try {
      const savedPos = JSON.parse(localStorage.getItem(ANDROID_FAB_POS_KEY) || "null");
      if (savedPos && Number.isFinite(Number(savedPos.left)) && Number.isFinite(Number(savedPos.top))) {
        clampAndApplyPos(Number(savedPos.left), Number(savedPos.top), false);
      }
    } catch (_) {}

    window.addEventListener("resize", () => {
      if (btn.style.left && btn.style.top && btn.style.left !== "auto") {
        clampAndApplyPos(parseFloat(btn.style.left), parseFloat(btn.style.top), true);
      }
    });

    let dragging = false;
    let movedDuringDrag = false;
    let startClientX = 0;
    let startClientY = 0;
    let origLeft = 0;
    let origTop = 0;
    let suppressClickUntil = 0;

    btn.addEventListener("pointerdown", (e) => {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === "mouse") return;
      const rect = btn.getBoundingClientRect();
      dragging = true;
      movedDuringDrag = false;
      startClientX = e.clientX;
      startClientY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      btn.classList.add("dragging");
      try { btn.setPointerCapture(e.pointerId); } catch (_) {}
    });

    btn.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - startClientX;
      const dy = e.clientY - startClientY;
      if (!movedDuringDrag && Math.hypot(dx, dy) > 6) {
        movedDuringDrag = true;
      }
      if (movedDuringDrag) {
        e.preventDefault();
        clampAndApplyPos(origLeft + dx, origTop + dy, false);
      }
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      btn.classList.remove("dragging");
      try { btn.releasePointerCapture(e.pointerId); } catch (_) {}
      if (movedDuringDrag) {
        suppressClickUntil = Date.now() + 260;
        const rect = btn.getBoundingClientRect();
        clampAndApplyPos(rect.left, rect.top, true);
      }
    };
    btn.addEventListener("pointerup", endDrag);
    btn.addEventListener("pointercancel", endDrag);

    // Pre-fetch latest APK link quietly
    resolveLatestApkDownloadUrl().catch(() => {});

    btn.addEventListener("click", async (e) => {
      if (Date.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      const apkUrl = await resolveLatestApkDownloadUrl();
      launchInstalledAppOrDownloadApk(apkUrl);
    });
  } catch (_) {}
}

// ==================== 2. TEACHER LOGIN SELF-ATTENDANCE POPUP + PERSISTENT SIDE FAB ====================
function isDateHolidayOrSunday(dateIso, holidaysList) {
  const dt = new Date(`${dateIso}T12:00:00`);
  if (!Number.isNaN(dt.getTime()) && dt.getDay() === 0) return true;
  for (const h of holidaysList || []) {
    const start = String(h.startDate || h.date || "").slice(0, 10);
    const end = String(h.endDate || start).slice(0, 10);
    if (start && dateIso >= start && dateIso <= (end || start)) return true;
  }
  return false;
}

function isSelfMarkedAbsentOrLeave(todayRec, evalRes) {
  if (!todayRec || !evalRes || !evalRes.isMarked) return false;
  // STRICT RULE: Never show side FAB if Admin or Standard User saved or updated this attendance!
  if (evalRes.isLockedByAdmin || isTeacherRecordLockedByManagement(todayRec)) return false;
  const rem = String(todayRec.remarks || "").trim().toLowerCase();
  const isExplicitSelf =
    rem.includes("db saved") ||
    rem.includes("hw saved") ||
    rem.includes("self saved") ||
    rem.includes("web self") ||
    rem === "self";
  if (!isExplicitSelf) return false;
  const m1 = evalRes.m1;
  const m2 = evalRes.m2;
  const hasAbsent = m1 === "ABSENT" || m2 === "ABSENT";
  const hasLeave = m1 === "LEAVE" || m2 === "LEAVE";
  return !evalRes.isEffectivePresentNow && (hasAbsent || hasLeave);
}

export async function initTeacherSelfAttendanceAssistant(session, onRefresh = null) {
  if (!session || session.role !== "TEACHER" || session.isAdminModeOn) return;
  const teacherId = Number(session.teacherId || 0);
  if (teacherId <= 0) return;

  ensureHubStyles();
  const userScope = getHubUserScope(session);

  let state = {
    todayIso: getLocalIsoDate(),
    todayRec: null,
    timingNode: null,
    isHoliday: false,
    evalRes: null
  };

  const removeSideFab = () => {
    document.getElementById("vtTeacherAttSideFab")?.remove();
  };

  const refreshState = async (force = false) => {
    const [timingNode, holidays] = await Promise.all([
      fetchSchoolEntity(session, "School_Timing", force).catch(() => null),
      fetchSchoolEntity(session, "holidays", force).catch(() => [])
    ]);
    const trustedNow = getWebTrustedDate(timingNode);
    const todayIso = getWebTrustedTodayIso(timingNode) || getLocalIsoDate();
    const isHoliday = isDateHolidayOrSunday(todayIso, holidays);

    let todayRec = null;
    try {
      const directPath = resolveSchoolPath(session, `attendance/teacher_attendance/TEACHER_${teacherId}_${todayIso}`);
      const directObj = await rtdbGet(session.dataUrl, directPath, session.webApiKey).catch(() => null);
      if (directObj && typeof directObj === "object") {
        todayRec = directObj;
      }
    } catch (_) {}

    if (!todayRec) {
      const allAtt = await fetchSchoolEntity(session, "attendance", force).catch(() => []);
      todayRec = (allAtt || []).find(
        (a) =>
          String(a.targetType || "").toUpperCase() === "TEACHER" &&
          Number(a.targetId || a.teacherId) === teacherId &&
          String(a.date || "").slice(0, 10) === todayIso
      ) || null;
    }

    const evalRes = evaluateWebTeacherDayStatus(todayRec, timingNode, isHoliday, trustedNow);
    state = { todayIso, todayRec, timingNode, isHoliday, evalRes };
    syncSideFabUi();
    return state;
  };

  const openSelfAttendanceModal = (isUpdateMode = false) => {
    if (state.isHoliday) {
      showToast("आज अवकाश है — उपस्थिति दर्ज करने की आवश्यकता नहीं है।");
      return;
    }
    if (state.todayRec && isTeacherRecordLockedByManagement(state.todayRec)) {
      showToast("आपकी आज की उपस्थिति विद्यालय प्रबंधन द्वारा लॉक की जा चुकी है।", true);
      removeSideFab();
      return;
    }

    let modal = document.getElementById("vtTeacherSelfAttModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "vtTeacherSelfAttModal";
      modal.className = "vt-hub-modal-backdrop";
      modal.innerHTML = `
        <div class="vt-hub-modal-card" role="dialog" aria-modal="true" aria-labelledby="vtSelfAttTitle">
          <div class="vt-hub-modal-head">
            <h3 id="vtSelfAttTitle">📋 आज की स्वयं उपस्थिति (Self Attendance)</h3>
            <button type="button" class="icon-btn" id="vtSelfAttCloseBtn" aria-label="बंद करें" style="background:rgba(255,255,255,0.18);color:#fff;border:none;">✕</button>
          </div>
          <div class="vt-hub-modal-body" id="vtSelfAttBody"></div>
        </div>
      `;
      document.body.appendChild(modal);
      modal.addEventListener("click", (e) => {
        if (e.target === modal) {
          modal.classList.remove("open");
          try { sessionStorage.setItem(`${TEACHER_POPUP_DISMISSED_KEY}_${state.todayIso}`, "1"); } catch (_) {}
        }
      });
      modal.querySelector("#vtSelfAttCloseBtn")?.addEventListener("click", () => {
        modal.classList.remove("open");
        try { sessionStorage.setItem(`${TEACHER_POPUP_DISMISSED_KEY}_${state.todayIso}`, "1"); } catch (_) {}
      });
    }

    const curM1 = state.evalRes?.m1 || "PRESENT";
    let selectedStatus = isUpdateMode ? "PRESENT" : (curM1 === "ABSENT" || curM1 === "LEAVE" ? curM1 : "PRESENT");
    let halfDayMode = "FULL"; // FULL | M1_ONLY | M2_ONLY

    const bodyEl = modal.querySelector("#vtSelfAttBody");
    const renderBody = () => {
      const liveWin = computeAttendanceTimeWindow(state.timingNode, getWebTrustedDate(state.timingNode));
      const isAllowedNow = Boolean(liveWin.isAllowedNow);
      const customSuffix = liveWin.isCustomCutoff ? " (कस्टम समय)" : "";
      const windowBannerHtml = isAllowedNow
        ? `<div style="background:#f0fdf4;border:1px solid #16a34a;border-radius:10px;padding:8px 11px;margin-bottom:10px;font-size:12px;color:#14532d;font-weight:700;line-height:1.45;">
            🕒 हाजिरी समय चालू (${escapeHtml(liveWin.profileHindiName)}): ${escapeHtml(liveWin.startFormatted)} – ${escapeHtml(liveWin.effectiveEndFormatted)}${customSuffix}
          </div>`
        : `<div style="background:#fef2f2;border:1px solid #dc2626;border-radius:10px;padding:9px 11px;margin-bottom:10px;font-size:12px;color:#991b1b;font-weight:700;line-height:1.45;">
            🔒 ${escapeHtml(liveWin.blockedHindiMessage)}
          </div>`;

      bodyEl.innerHTML = `
        <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:10px 12px;margin-bottom:10px;font-size:13px;color:#1e3a8a;font-weight:700;">
          👤 ${escapeHtml(session.displayName || session.username)} • दिनांक: <strong>${escapeHtml(state.todayIso)}</strong>
          ${isUpdateMode && state.evalRes?.statusLabel ? `<br>वर्तमान स्थिति: <span style="color:#b45309;">${escapeHtml(state.evalRes.statusLabel)}</span>` : ""}
        </div>
        ${windowBannerHtml}
        <div style="font-size:12.5px;color:#334155;font-weight:700;margin-bottom:6px;">
          अपनी आज की उपस्थिति स्थिति चुनें:
        </div>
        <div class="vt-att-choice-grid">
          <button type="button" class="vt-att-choice-btn ${selectedStatus === "PRESENT" ? "sel-p" : ""}" data-st="PRESENT" ${!isAllowedNow ? "disabled style=\"opacity:0.55;cursor:not-allowed;\"" : ""}>
            <span style="font-size:20px;">✅</span><span>उपस्थित (P)</span>
          </button>
          <button type="button" class="vt-att-choice-btn ${selectedStatus === "LEAVE" ? "sel-l" : ""}" data-st="LEAVE" ${!isAllowedNow ? "disabled style=\"opacity:0.55;cursor:not-allowed;\"" : ""}>
            <span style="font-size:20px;">🟡</span><span>अवकाश (CL)</span>
          </button>
          <button type="button" class="vt-att-choice-btn ${selectedStatus === "ABSENT" ? "sel-a" : ""}" data-st="ABSENT" ${!isAllowedNow ? "disabled style=\"opacity:0.55;cursor:not-allowed;\"" : ""}>
            <span style="font-size:20px;">❌</span><span>अनुपस्थित (A)</span>
          </button>
        </div>
        ${selectedStatus === "PRESENT" ? `
          <div style="margin:8px 0 12px;">
            <label for="vtSelfHalfMode" style="display:block;font-size:12px;font-weight:700;color:#334155;margin-bottom:4px;">अवधि (Meeting 1 व 2):</label>
            <select id="vtSelfHalfMode" class="form-control" style="width:100%;" ${!isAllowedNow ? "disabled" : ""}>
              <option value="FULL" ${halfDayMode === "FULL" ? "selected" : ""}>पूर्ण दिवस (दोनों मीटिंग उपस्थित)</option>
              <option value="M1_ONLY" ${halfDayMode === "M1_ONLY" ? "selected" : ""}>प्रथम अर्ध-दिवस (M1: उपस्थित, M2: अवकाश)</option>
              <option value="M2_ONLY" ${halfDayMode === "M2_ONLY" ? "selected" : ""}>द्वितीय अर्ध-दिवस (M1: अवकाश, M2: उपस्थित)</option>
            </select>
          </div>
        ` : `
          <div style="background:#fef3c7;border:1px solid #fcd34d;border-radius:10px;padding:9px 11px;font-size:12px;color:#78350f;margin-bottom:12px;line-height:1.45;">
            ℹ️ यदि आप स्वयं <strong>${selectedStatus === "LEAVE" ? "अवकाश" : "अनुपस्थित"}</strong> सेव करते हैं, तो स्क्रीन के किनारे एक त्वरित बटन दिखेगा जिससे आप निर्धारित हाजिरी समय के भीतर उपस्थिति बदल सकेंगे (जब तक प्रबंधन इसे लॉक न करे)।
          </div>
        `}
        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:8px;">
          <button type="button" class="btn btn-outline btn-sm" id="vtSelfAttCancelBtn">बाद में</button>
          <button type="button" class="btn btn-primary btn-sm" id="vtSelfAttSaveBtn" ${!isAllowedNow ? "disabled" : ""} style="min-width:130px;font-weight:800;${!isAllowedNow ? "opacity:0.6;cursor:not-allowed;" : ""}">
            ${isAllowedNow ? "💾 उपस्थिति सेव करें" : "🔒 समय सीमा बंद"}
          </button>
        </div>
      `;

      bodyEl.querySelectorAll(".vt-att-choice-btn").forEach((b) => {
        b.addEventListener("click", () => {
          if (!isAllowedNow) return;
          selectedStatus = b.getAttribute("data-st") || "PRESENT";
          renderBody();
        });
      });
      bodyEl.querySelector("#vtSelfHalfMode")?.addEventListener("change", (e) => {
        halfDayMode = e.target.value || "FULL";
      });
      bodyEl.querySelector("#vtSelfAttCancelBtn")?.addEventListener("click", () => {
        modal.classList.remove("open");
        try { sessionStorage.setItem(`${TEACHER_POPUP_DISMISSED_KEY}_${userScope}_${state.todayIso}`, "1"); } catch (_) {}
      });
      bodyEl.querySelector("#vtSelfAttSaveBtn")?.addEventListener("click", async () => {
        const saveBtn = bodyEl.querySelector("#vtSelfAttSaveBtn");
        saveBtn.disabled = true;
        saveBtn.textContent = "जाँच हो रही है...";
        try {
          // Re-verify live School_Timing & attendance time window before writing!
          const latestTiming = await fetchSchoolEntity(session, "School_Timing", true).catch(() => state.timingNode);
          if (latestTiming && typeof latestTiming === "object") {
            state.timingNode = latestTiming;
          }
          const liveSaveWin = computeAttendanceTimeWindow(state.timingNode, getWebTrustedDate(state.timingNode));
          if (state.isHoliday) {
            showToast("आज अवकाश है — उपस्थिति दर्ज करने की आवश्यकता नहीं है।", true);
            modal.classList.remove("open");
            return;
          }
          if (!liveSaveWin.isAllowedNow) {
            showToast(liveSaveWin.blockedHindiMessage, true);
            renderBody();
            return;
          }

          saveBtn.textContent = "सेव हो रहा है...";
          // Re-verify latest server record before overwriting so Admin lock is strictly honored!
          const latestDirect = await rtdbGet(
            session.dataUrl,
            resolveSchoolPath(session, `attendance/teacher_attendance/TEACHER_${teacherId}_${state.todayIso}`),
            session.webApiKey
          ).catch(() => null);
          if (latestDirect && isTeacherRecordLockedByManagement(latestDirect)) {
            showToast("आपकी उपस्थिति विद्यालय प्रबंधन द्वारा अपडेट व लॉक कर दी गई है।", true);
            modal.classList.remove("open");
            await refreshState(true);
            return;
          }

          let m1 = selectedStatus;
          let m2 = selectedStatus;
          if (selectedStatus === "PRESENT") {
            if (halfDayMode === "M1_ONLY") { m1 = "PRESENT"; m2 = "LEAVE"; }
            else if (halfDayMode === "M2_ONLY") { m1 = "LEAVE"; m2 = "PRESENT"; }
          }

          const allAtt = await fetchSchoolEntity(session, "attendance", false).catch(() => []);
          const existingId = Number(latestDirect?.id || state.todayRec?.id || 0);
          const recId = existingId > 0 ? existingId : await allocateNextEntityId(session, "maxAttendanceId", allAtt || []);
          const payload = {
            id: recId,
            date: state.todayIso,
            sessionId: Number(session.activeSessionId || 1),
            currentSessionId: Number(session.activeSessionId || 1),
            targetType: "TEACHER",
            targetId: teacherId,
            classId: -1,
            meeting1Status: m1,
            meeting2Status: m2,
            remarks: TEACHER_ATT_REMARKS.DB_SELF,
            updatedAt: Date.now()
          };
          await saveTeacherAttendanceItem(session, payload);
          logWebActivity(
            session,
            "TEACHER_SELF_ATTENDANCE",
            `${session.displayName || session.username} ने स्वयं की उपस्थिति दर्ज/अपडेट की (${m1}/${m2})`,
            `Date: ${state.todayIso} • Remarks: ${TEACHER_ATT_REMARKS.DB_SELF}`
          ).catch(() => {});

          modal.classList.remove("open");
          showToast("आपकी आज की उपस्थिति सफलतापूर्वक सेव हो गई ✓");
          await refreshState(true);
          if (typeof onRefresh === "function") {
            try { onRefresh(); } catch (_) {}
          }
        } catch (err) {
          showToast(`उपस्थिति सेव करने में त्रुटि: ${err?.message || err}`, true);
          saveBtn.disabled = false;
          saveBtn.textContent = "💾 उपस्थिति सेव करें";
        }
      });
    };

    renderBody();
    modal.classList.add("open");
  };

  const syncSideFabUi = () => {
    if (state.isHoliday || !isSelfMarkedAbsentOrLeave(state.todayRec, state.evalRes)) {
      removeSideFab();
      return;
    }
    const isLeave = state.evalRes.m1 === "LEAVE" || state.evalRes.m2 === "LEAVE";
    let fab = document.getElementById("vtTeacherAttSideFab");
    if (!fab) {
      fab = document.createElement("button");
      fab.type = "button";
      fab.id = "vtTeacherAttSideFab";
      document.body.appendChild(fab);
      fab.addEventListener("click", () => openSelfAttendanceModal(true));
    }
    fab.className = `vt-teacher-att-side-fab ${isLeave ? "leave" : "absent"}`;
    fab.setAttribute("aria-label", "आज की स्वयं उपस्थिति बदलें");
    fab.innerHTML = isLeave
      ? `<span>🟡</span><span>अवकाश • बदलें</span>`
      : `<span>🔴</span><span>अनुपस्थित • बदलें</span>`;
  };

  try {
    await refreshState(false);
    // On login / working day when self-attendance is not yet marked: show popup automatically ONLY within attendance time window
    const loginTimeWin = computeAttendanceTimeWindow(state.timingNode, getWebTrustedDate(state.timingNode));
    if (!state.isHoliday && state.evalRes && !state.evalRes.isMarked && loginTimeWin.isAllowedNow) {
      const dismissed = sessionStorage.getItem(`${TEACHER_POPUP_DISMISSED_KEY}_${userScope}_${state.todayIso}`);
      if (!dismissed) {
        setTimeout(() => openSelfAttendanceModal(false), 650);
      }
    }
    // Re-check periodically (every 45s) so if Admin/Standard updates teacher attendance, Side FAB disappears cleanly!
    setInterval(() => {
      if (document.visibilityState === "visible") {
        refreshState(true).catch(() => {});
      }
    }, 45000);
  } catch (_) {}
}

// ==================== 3. UNIFIED WEB NOTIFICATION HUB (3-TIER) ====================
function loadIdSet(storageKey) {
  try {
    const arr = JSON.parse(localStorage.getItem(storageKey) || "[]");
    return new Set(Array.isArray(arr) ? arr.map(String) : []);
  } catch (_) {
    return new Set();
  }
}

function saveIdSet(storageKey, setObj) {
  try {
    localStorage.setItem(storageKey, JSON.stringify([...setObj].slice(-300)));
  } catch (_) {}
}

function isNotificationRelevantToWebUser(notif, session) {
  if (!notif || !session) return false;
  const role = String(session.role || "").toUpperCase();
  const isAdmin = isWebAdminRole(role, session.username) || Boolean(session.isAdminModeOn);
  const targetRoles = Array.isArray(notif.targetRoles)
    ? notif.targetRoles.map((r) => String(r).toUpperCase())
    : [String(notif.targetRole || "ALL").toUpperCase()];

  if (isAdmin || role === "STANDARD_USER") {
    // Admin/Standard User see all notifications (including issued salary slips)
    return true;
  }

  const usernameLower = String(session.username || "").trim().toLowerCase();
  const category = String(notif.category || "").toUpperCase();
  const triggerType = String(notif.triggerType || "");
  const isSalary = category === "SALARY" || triggerType === "salarySlipToTeacher";
  const hasTeacherTargets = Array.isArray(notif.targetTeacherIds) && notif.targetTeacherIds.length > 0;
  const hasStudentTargets = Array.isArray(notif.targetStudentIds) && notif.targetStudentIds.length > 0;
  const hasParentMobTargets = Array.isArray(notif.targetParentMobiles) && notif.targetParentMobiles.length > 0;
  const hasUsernameTargets = Array.isArray(notif.targetUsernames) && notif.targetUsernames.length > 0;

  if (role === "TEACHER") {
    const tid = Number(session.teacherId || 0);
    if (hasTeacherTargets) return tid > 0 && notif.targetTeacherIds.some((id) => Number(id) === tid);
    if (hasStudentTargets || hasParentMobTargets) return false;
    if (hasUsernameTargets) return Boolean(usernameLower) && notif.targetUsernames.some((u) => String(u).trim().toLowerCase() === usernameLower);
    if (isSalary) return false;
    return targetRoles.includes("ALL") || targetRoles.includes("TEACHER") || targetRoles.includes("TEACHERS");
  }

  if (role === "PARENTS") {
    const myMob = String(session.mobileNumber || session.username || "").replace(/\D/g, "").slice(-10);
    if (hasTeacherTargets || isSalary) return false;
    if (hasParentMobTargets) {
      return Boolean(myMob) && notif.targetParentMobiles.some((m) => String(m).replace(/\D/g, "").slice(-10) === myMob);
    }
    if (hasUsernameTargets) return Boolean(usernameLower) && notif.targetUsernames.some((u) => String(u).trim().toLowerCase() === usernameLower);
    if (hasStudentTargets) return false;
    return targetRoles.includes("ALL") || targetRoles.includes("PARENTS") || targetRoles.includes("PARENT");
  }

  if (role === "BUS_DRIVER") {
    if (hasTeacherTargets || hasStudentTargets || hasParentMobTargets || isSalary) return false;
    if (hasUsernameTargets) return Boolean(usernameLower) && notif.targetUsernames.some((u) => String(u).trim().toLowerCase() === usernameLower);
    return targetRoles.includes("ALL") || targetRoles.includes("BUS_DRIVER") || targetRoles.includes("BUS");
  }

  return false;
}

export async function publishUnifiedAppNotification(session, notifInput) {
  if (!session || !session.dataUrl || !session.nodeName) return false;
  const now = Date.now();
  const id = String(notifInput?.id || `notif_${now}_${Math.random().toString(36).slice(2, 7)}`);
  const triggerKey = String(notifInput?.triggerKey || "").trim();

  // If this is an automatic activity trigger, honor Admin/Standard User ON/OFF toggle!
  if (triggerKey) {
    try {
      const cfgRaw = await rtdbGet(session.dataUrl, `${session.nodeName}/system_config/notification_config`, session.webApiKey).catch(() => null);
      const cfg = mergeNotificationConfig(cfgRaw);
      if (cfg.activityTriggers[triggerKey] === false) return false;
    } catch (_) {}
  }

  const payload = {
    id,
    title: String(notifInput?.title || "VidyaTrack सूचना").trim().slice(0, 140),
    message: String(notifInput?.message || "").trim().slice(0, 600),
    category: String(notifInput?.category || "GENERAL").toUpperCase(),
    triggerType: triggerKey || String(notifInput?.triggerType || "MANUAL").toUpperCase(),
    targetRoles: Array.isArray(notifInput?.targetRoles) ? notifInput.targetRoles : ["ALL"],
    targetUsernames: Array.isArray(notifInput?.targetUsernames) ? notifInput.targetUsernames : [],
    targetTeacherIds: Array.isArray(notifInput?.targetTeacherIds) ? notifInput.targetTeacherIds : [],
    targetStudentIds: Array.isArray(notifInput?.targetStudentIds) ? notifInput.targetStudentIds : [],
    targetClassIds: Array.isArray(notifInput?.targetClassIds) ? notifInput.targetClassIds : [],
    targetParentMobiles: Array.isArray(notifInput?.targetParentMobiles) ? notifInput.targetParentMobiles : [],
    senderName: String(session.displayName || session.username || "VidyaTrack").trim(),
    senderRole: String(session.role || "STANDARD_USER").toUpperCase(),
    sourcePlatform: "WEB",
    createdAtMs: now,
    updatedAt: now
  };
  const path = resolveSchoolPath(session, `app_notifications/${id}`);
  await rtdbPut(session.dataUrl, path, payload, session.webApiKey);
  await emitLiveSignal(session, "app_notifications", `${session.sessionKey}/app_notifications/${id}`).catch(() => {});
  return true;
}

export function initWebNotificationHub(session) {
  if (!session || !session.dataUrl || !session.nodeName) return;
  ensureHubStyles();

  const btn = document.getElementById("shellNotifHubBtn");
  const isAdmin = isWebAdminRole(session.role, session.username) || Boolean(session.isAdminModeOn);
  const isAdminOrStd = isAdmin || session.role === "STANDARD_USER";
  const userScope = getHubUserScope(session);
  const scopedSeenKey = `${NOTIF_SEEN_KEY}_${userScope}`;
  const scopedReadKey = `${NOTIF_READ_KEY}_${userScope}`;

  let items = [];
  let config = getDefaultNotificationConfig();
  let classesList = [];
  let activeTab = "inbox";
  const seenIds = loadIdSet(scopedSeenKey);
  const readIds = loadIdSet(scopedReadKey);

  const updateBadge = () => {
    if (!btn) return;
    const unread = items.filter((n) => !readIds.has(String(n.id))).length;
    const badge = btn.querySelector(".vt-notif-badge");
    if (unread > 0) {
      if (badge) badge.textContent = unread > 99 ? "99+" : String(unread);
      else btn.insertAdjacentHTML("beforeend", `<span class="vt-notif-badge">${unread > 99 ? "99+" : unread}</span>`);
    } else if (badge) {
      badge.remove();
    }
  };

  const fireBrowserNotification = (notif) => {
    try {
      if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
      new Notification(notif.title || "VidyaTrack अलर्ट", {
        body: notif.message || "",
        tag: `vt_${notif.id}`,
        icon: "./assets/logo.png"
      });
    } catch (_) {}
  };

  const fetchNotifications = async (notifyNew = false) => {
    try {
      const [rawApp, rawCfg] = await Promise.all([
        rtdbGet(session.dataUrl, resolveSchoolPath(session, "app_notifications"), session.webApiKey).catch(() => null),
        rtdbGet(session.dataUrl, `${session.nodeName}/system_config/notification_config`, session.webApiKey).catch(() => null)
      ]);
      config = mergeNotificationConfig(rawCfg);
      const list = [];
      if (rawApp && typeof rawApp === "object") {
        for (const [k, v] of Object.entries(rawApp)) {
          if (!v || typeof v !== "object" || k === "currentSessionId" || k === "sessionId") continue;
          const item = { ...v, id: String(v.id || k) };
          if (isNotificationRelevantToWebUser(item, session)) list.push(item);
        }
      }
      list.sort((a, b) => Number(b.createdAtMs || b.updatedAt || 0) - Number(a.createdAtMs || a.updatedAt || 0));
      items = list.slice(0, 80);

      if (notifyNew) {
        const recentCutoff = Date.now() - 10 * 60 * 1000;
        for (const it of items) {
          if (!seenIds.has(it.id)) {
            seenIds.add(it.id);
            if (Number(it.createdAtMs || 0) >= recentCutoff && String(it.senderName || "") !== String(session.displayName || "")) {
              fireBrowserNotification(it);
            }
          }
        }
        saveIdSet(scopedSeenKey, seenIds);
      } else {
        items.forEach((it) => seenIds.add(it.id));
        saveIdSet(scopedSeenKey, seenIds);
      }
      updateBadge();
    } catch (_) {}
  };

  const openHubModal = async () => {
    let modal = document.getElementById("vtNotifHubModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "vtNotifHubModal";
      modal.className = "vt-hub-modal-backdrop";
      modal.innerHTML = `
        <div class="vt-hub-modal-card" style="width:min(640px,96vw);" role="dialog" aria-modal="true" aria-labelledby="vtNotifHubTitle">
          <div class="vt-hub-modal-head">
            <h3 id="vtNotifHubTitle">🔔 नोटिफिकेशन कंट्रोल सेंटर (App + Web)</h3>
            <button type="button" class="icon-btn" id="vtNotifHubCloseBtn" aria-label="बंद करें" style="background:rgba(255,255,255,0.18);color:#fff;border:none;">✕</button>
          </div>
          <div class="vt-hub-tabs" id="vtNotifHubTabs"></div>
          <div class="vt-hub-modal-body" id="vtNotifHubBody"></div>
        </div>
      `;
      document.body.appendChild(modal);
      modal.addEventListener("click", (e) => { if (e.target === modal) modal.classList.remove("open"); });
      modal.querySelector("#vtNotifHubCloseBtn")?.addEventListener("click", () => modal.classList.remove("open"));
    }

    const tabsEl = modal.querySelector("#vtNotifHubTabs");
    const bodyEl = modal.querySelector("#vtNotifHubBody");

    const renderTabs = () => {
      const tabs = [{ key: "inbox", label: `📥 सूचनाएँ (${items.length})` }];
      if (isAdminOrStd) {
        tabs.push({ key: "broadcast", label: "📢 कस्टम भेजें" });
        tabs.push({ key: "triggers", label: "⚡ ऑटो अलर्ट" });
      }
      if (isAdmin) {
        tabs.push({ key: "defaults", label: "⏰ डिफ़ॉल्ट अलर्ट (Admin)" });
      }
      tabsEl.innerHTML = tabs
        .map((t) => `<button type="button" class="vt-hub-tab ${activeTab === t.key ? "active" : ""}" data-ntab="${t.key}">${t.label}</button>`)
        .join("");
      tabsEl.querySelectorAll(".vt-hub-tab").forEach((tb) => {
        tb.addEventListener("click", () => {
          activeTab = tb.getAttribute("data-ntab") || "inbox";
          renderTabs();
          renderBody();
        });
      });
    };

    const saveConfigToCloud = async () => {
      config.updatedAt = Date.now();
      await rtdbPut(session.dataUrl, `${session.nodeName}/system_config/notification_config`, config, session.webApiKey);
      await emitLiveSignal(session, "notification_config", "system_config/notification_config").catch(() => {});
      logWebActivity(session, "UPDATE_NOTIFICATION_CONFIG", "नोटिफिकेशन सेटिंग्स अपडेट की गईं", `Role: ${getDisplayRoleLabel(session.role)}`).catch(() => {});
    };

    const renderBody = () => {
      if (activeTab === "inbox") {
        const permSupported = typeof Notification !== "undefined";
        const permState = permSupported ? Notification.permission : "unsupported";
        const resolveInboxHref = (notif) => {
          const cat = String(notif?.category || "").trim().toUpperCase();
          const role = String(session.role || "").toUpperCase();
          const cid = Number(notif?.targetClassId || (Array.isArray(notif?.targetClassIds) ? notif.targetClassIds[0] : 0) || 0);
          let base = "";
          let hash = "";
          if (cat === "ATTENDANCE") base = "./attendance.html";
          else if (cat.startsWith("EXAM")) base = "./exams.html";
          else if (cat === "HOMEWORK") base = "./homework.html";
          else if (cat.startsWith("SALARY")) base = "./teacherPortal.html";
          else if (cat.startsWith("FEE")) {
            if (role === "PARENTS") { base = "./parentsPortal.html"; hash = "#fees"; }
            else base = "./money.html";
          } else if (cat === "STUDENT") base = "./students.html";
          else if (cat === "BUS") base = "./dashBoard.html";
          if (!base) return "";
          const qs = cid > 0 ? `?classId=${encodeURIComponent(cid)}` : "";
          return `${base}${qs}${hash}`;
        };
        bodyEl.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px;padding:10px 12px;border-radius:10px;background:#f8fafc;border:1px solid #cbd5e1;">
            <div style="font-size:12.5px;font-weight:700;color:#1e293b;">
              ब्राउज़र अलर्ट: ${permState === "granted" ? `<span style="color:#15803d;">✅ चालू है</span>` : (permState === "denied" ? `<span style="color:#b91c1c;">❌ ब्लॉक है (ब्राउज़र सेटिंग से अनुमति दें)</span>` : `<span style="color:#b45309;">⚠️ अनुमति लंबित</span>`)}
            </div>
            <div style="display:flex;gap:6px;">
              ${permSupported && permState !== "granted" ? `<button type="button" class="btn btn-primary btn-sm" id="vtReqBrowserPermBtn">🔔 अलर्ट चालू करें</button>` : ""}
              <button type="button" class="btn btn-outline btn-sm" id="vtMarkAllReadBtn">✓ सभी पढ़े गए</button>
            </div>
          </div>
          ${items.length === 0
            ? `<div class="empty-state" style="padding:26px;">अभी कोई सूचना उपलब्ध नहीं है।</div>`
            : items.map((n) => {
                const unread = !readIds.has(String(n.id));
                const dtStr = n.createdAtMs ? new Date(Number(n.createdAtMs)).toLocaleString("hi-IN") : "";
                const href = resolveInboxHref(n);
                return `
                  <div class="vt-notif-item ${unread ? "unread" : ""}" data-nid="${escapeHtml(n.id)}" data-href="${escapeHtml(href)}" style="cursor:pointer;">
                    <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">
                      <strong style="font-size:13.5px;color:#0f172a;">${escapeHtml(n.title || "सूचना")}</strong>
                      <span style="font-size:11px;color:#475569;white-space:nowrap;">${escapeHtml(dtStr)}</span>
                    </div>
                    <div style="font-size:12.5px;color:#334155;margin-top:5px;line-height:1.5;white-space:pre-line;">${escapeHtml(n.message || "")}</div>
                    <div style="font-size:11px;color:#64748b;margin-top:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                      <span>प्रेषक: ${escapeHtml(n.senderName || "VidyaTrack")} • ${escapeHtml(n.category || "GENERAL")}</span>
                      ${href ? `<span style="color:#1d4ed8;font-weight:800;">खोलें →</span>` : ""}
                    </div>
                  </div>
                `;
              }).join("")
          }
        `;
        bodyEl.querySelectorAll(".vt-notif-item").forEach((itemEl) => {
          itemEl.addEventListener("click", () => {
            const nid = itemEl.getAttribute("data-nid") || "";
            const href = itemEl.getAttribute("data-href") || "";
            if (nid) {
              readIds.add(String(nid));
              saveIdSet(scopedReadKey, readIds);
              ackLiveNotifLocal(session, nid);
              dismissWebTaskAlert(session, `LIVE:${nid}`);
              updateBadge();
              itemEl.classList.remove("unread");
            }
            if (href) {
              modal.classList.remove("open");
              window.location.href = href;
            }
          });
        });
        bodyEl.querySelector("#vtReqBrowserPermBtn")?.addEventListener("click", async () => {
          try {
            const res = await Notification.requestPermission();
            if (res === "granted") showToast("ब्राउज़र नोटिफिकेशन अनुमति मिल गई ✓");
            renderBody();
          } catch (_) {}
        });
        bodyEl.querySelector("#vtMarkAllReadBtn")?.addEventListener("click", () => {
          items.forEach((it) => {
            readIds.add(String(it.id));
            ackLiveNotifLocal(session, it.id);
            dismissWebTaskAlert(session, `LIVE:${it.id}`);
          });
          saveIdSet(scopedReadKey, readIds);
          updateBadge();
          renderBody();
        });
        return;
      }

      if (activeTab === "broadcast" && isAdminOrStd) {
        bodyEl.innerHTML = `
          <div style="font-size:12.5px;color:#1e3a8a;background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:9px 12px;margin-bottom:12px;">
            📢 यहाँ से भेजा गया संदेश Android ऐप के Notification Bar (ऐप बंद होने पर भी) तथा वेब पोर्टल दोनों पर तुरंत पहुंचेगा।
          </div>
          <div class="form-group" style="margin-bottom:10px;">
            <label style="font-weight:800;font-size:12.5px;">लक्ष्य प्राप्तकर्ता (Target Audience)</label>
            <select id="vtBcTarget" class="form-control">
              <option value="ALL">🏫 सभी यूज़र्स (All Users)</option>
              <option value="TEACHER">👩‍🏫 सभी अध्यापक (All Teachers)</option>
              <option value="PARENTS">👨‍👩‍👧 सभी अभिभावक (All Parents)</option>
              <option value="BUS_DRIVER">🚌 सभी बस चालक (Bus Drivers)</option>
            </select>
          </div>
          <div class="form-group" style="margin-bottom:10px;">
            <label style="font-weight:800;font-size:12.5px;">शीर्षक (Title) *</label>
            <input type="text" id="vtBcTitle" class="form-control" maxlength="120" placeholder="उदा. महत्वपूर्ण विद्यालय सूचना" />
          </div>
          <div class="form-group" style="margin-bottom:12px;">
            <label style="font-weight:800;font-size:12.5px;">संदेश (Message) *</label>
            <textarea id="vtBcMsg" rows="4" class="form-control" maxlength="500" placeholder="संदेश विस्तार से लिखें..."></textarea>
          </div>
          <div style="display:flex;justify-content:flex-end;">
            <button type="button" class="btn btn-primary btn-sm" id="vtBcSendBtn" style="font-weight:800;min-width:150px;">
              🚀 नोटिफिकेशन भेजें
            </button>
          </div>
        `;
        bodyEl.querySelector("#vtBcSendBtn")?.addEventListener("click", async () => {
          const title = bodyEl.querySelector("#vtBcTitle")?.value?.trim() || "";
          const msg = bodyEl.querySelector("#vtBcMsg")?.value?.trim() || "";
          const target = bodyEl.querySelector("#vtBcTarget")?.value || "ALL";
          if (!title || !msg) {
            showToast("कृपया शीर्षक और संदेश दोनों भरें।", true);
            return;
          }
          const sendBtn = bodyEl.querySelector("#vtBcSendBtn");
          sendBtn.disabled = true;
          sendBtn.textContent = "भेजा जा रहा है...";
          try {
            await publishUnifiedAppNotification(session, {
              title,
              message: msg,
              category: "BROADCAST",
              triggerType: "MANUAL_BROADCAST",
              targetRoles: [target]
            });
            logWebActivity(session, "SEND_NOTIFICATION", `कस्टम नोटिफिकेशन भेजा गया: ${title}`, `Target: ${target}`).catch(() => {});
            showToast("नोटिफिकेशन सफलतापूर्वक भेज दिया गया ✓");
            await fetchNotifications(false);
            activeTab = "inbox";
            renderTabs();
            renderBody();
          } catch (err) {
            showToast(`त्रुटि: ${err?.message || err}`, true);
            sendBtn.disabled = false;
            sendBtn.textContent = "🚀 नोटिफिकेशन भेजें";
          }
        });
        return;
      }

      if (activeTab === "triggers" && isAdminOrStd) {
        const triggerLabels = [
          ["homeworkCheckToParent", "📚 होमवर्क चेक सेव → अभिभावक को अलर्ट"],
          ["studentAttendanceToParent", "✅ विद्यार्थी उपस्थिति सेव → अभिभावक को अलर्ट"],
          ["feePaymentToParent", "💳 फीस रसीद जारी → अभिभावक को अलर्ट"],
          ["teacherAttendanceByMgmtToTeacher", "👩‍🏫 प्रबंधन द्वारा शिक्षक हाजिरी → शिक्षक को अलर्ट"],
          ["salarySlipToTeacher", "💰 सैलरी स्लिप जारी → शिक्षक को अलर्ट"],
          ["busUpdateToParentAndDriver", "🚌 बस हाजिरी / रूट अपडेट → अभिभावक व चालक को अलर्ट"],
          ["examResultToParent", "📝 परीक्षा अंक / परिणाम → अभिभावक को अलर्ट"],
          ["parentFeedbackToAdminAndParent", "💬 अभिभावक फीडबैक → प्रबंधन / अभिभावक को अलर्ट"]
        ];
        bodyEl.innerHTML = `
          <div style="font-size:12.5px;color:#334155;margin-bottom:10px;font-weight:700;">
            प्रत्येक ऑटोमैटिक एक्टिविटी नोटिफिकेशन को अपनी आवश्यकतानुसार ON/OFF करें (ऐप व वेब दोनों में लागू):
          </div>
          ${triggerLabels.map(([k, lbl]) => `
            <label class="vt-toggle-row" style="cursor:pointer;">
              <span style="font-size:13px;font-weight:700;color:#0f172a;">${lbl}</span>
              <input type="checkbox" class="vt-trig-chk" data-tkey="${k}" ${config.activityTriggers[k] !== false ? "checked" : ""} style="width:20px;height:20px;accent-color:#1d4ed8;" />
            </label>
          `).join("")}
          <div style="display:flex;justify-content:flex-end;margin-top:10px;">
            <button type="button" class="btn btn-primary btn-sm" id="vtSaveTriggersBtn">💾 ऑटो अलर्ट सेव करें</button>
          </div>
        `;
        bodyEl.querySelector("#vtSaveTriggersBtn")?.addEventListener("click", async () => {
          bodyEl.querySelectorAll(".vt-trig-chk").forEach((chk) => {
            const k = chk.getAttribute("data-tkey");
            if (k) config.activityTriggers[k] = chk.checked;
          });
          await saveConfigToCloud();
          showToast("ऑटो एक्टिविटी नोटिफिकेशन सेटिंग्स सेव हो गईं ✓");
        });
        return;
      }

      if (activeTab === "defaults" && isAdmin) {
        const defKeys = [
          ["morningAttendance", "📋 सुबह की हाजिरी अनुस्मारक"],
          ["homeworkCheck", "📚 गृहकार्य जांच अनुस्मारक"],
          ["feeDueReminder", "💳 बकाया फीस अनुस्मारक"],
          ["examReminder", "📝 परीक्षा अनुस्मारक"],
          ["holidayAlert", "🏖️ अवकाश सूचना"],
          ["busAlert", "🚌 बस समय सूचना"]
        ];
        bodyEl.innerHTML = `
          <div style="font-size:12.5px;color:#78350f;background:#fef3c7;border:1px solid #fcd34d;border-radius:10px;padding:9px 12px;margin-bottom:10px;font-weight:700;">
            🛡️ केवल Admin नियंत्रण: डिफ़ॉल्ट शेड्यूल नोटिफिकेशन को चालू/बंद करें और समय व संदेश बदलें।
          </div>
          ${defKeys.map(([k, lbl]) => {
            const item = config.defaultNotifications[k] || {};
            return `
              <div style="border:1px solid #cbd5e1;border-radius:12px;padding:10px 12px;margin-bottom:10px;background:#f8fafc;">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
                  <strong style="font-size:13px;color:#0f172a;">${lbl}</strong>
                  <label style="display:flex;align-items:center;gap:6px;font-size:12px;font-weight:800;">
                    <input type="checkbox" class="vt-def-en" data-dkey="${k}" ${item.enabled !== false ? "checked" : ""} style="width:18px;height:18px;accent-color:#0f766e;" />
                    चालू
                  </label>
                </div>
                <div style="display:grid;grid-template-columns:110px 1fr;gap:8px;margin-bottom:6px;">
                  <input type="text" class="form-control vt-def-time" data-dkey="${k}" value="${escapeHtml(item.time || "08:30")}" placeholder="HH:MM" />
                  <input type="text" class="form-control vt-def-title" data-dkey="${k}" value="${escapeHtml(item.title || "")}" placeholder="शीर्षक" />
                </div>
                <input type="text" class="form-control vt-def-msg" data-dkey="${k}" value="${escapeHtml(item.message || "")}" placeholder="संदेश" />
              </div>
            `;
          }).join("")}
          <div style="display:flex;justify-content:flex-end;">
            <button type="button" class="btn btn-primary btn-sm" id="vtSaveDefaultsBtn">💾 डिफ़ॉल्ट अलर्ट सेव करें</button>
          </div>
        `;
        bodyEl.querySelector("#vtSaveDefaultsBtn")?.addEventListener("click", async () => {
          defKeys.forEach(([k]) => {
            const en = bodyEl.querySelector(`.vt-def-en[data-dkey="${k}"]`)?.checked !== false;
            const tm = bodyEl.querySelector(`.vt-def-time[data-dkey="${k}"]`)?.value?.trim() || "08:30";
            const ti = bodyEl.querySelector(`.vt-def-title[data-dkey="${k}"]`)?.value?.trim() || "";
            const ms = bodyEl.querySelector(`.vt-def-msg[data-dkey="${k}"]`)?.value?.trim() || "";
            config.defaultNotifications[k] = { enabled: en, time: tm, title: ti, message: ms };
          });
          await saveConfigToCloud();
          showToast("डिफ़ॉल्ट स्कूल अलर्ट सेटिंग्स सेव हो गईं ✓");
        });
      }
    };

    modal.classList.add("open");
    await fetchNotifications(false);
    renderTabs();
    renderBody();
  };

  btn?.addEventListener("click", () => openHubModal());
  fetchNotifications(false).catch(() => {});
  setInterval(() => {
    if (document.visibilityState === "visible") {
      fetchNotifications(true).catch(() => {});
    }
  }, 30000);
}

// ==================== 4. LIVE TEACHER PERIOD SUBSTITUTION WATCHER ====================
export function formatSubstitutionMessageWithTags(order) {
  const raw = String(order?.customMessage || "").trim() || String(order?.message || "").trim();
  const teacherName = String(order?.substituteTeacherName || "").trim();
  const className = String(order?.className || "").trim();
  const subjectName = String(order?.subjectName || "").trim();
  const periodLabel = order?.periodNumber ? `कालांश ${order.periodNumber}` : "";
  if (!raw) {
    return `${teacherName ? `${teacherName} जी, ` : ""}कृपया ${className || "आवंटित कक्षा"}${subjectName ? ` (${subjectName})` : ""} का ${periodLabel || "आवंटित कालांश"} पढ़ाएं।`;
  }
  return raw
    .replace(/<अध्यापक नाम>|<अध्यापक का नाम>|<शिक्षक नाम>|<शिक्षक>|<Teacher Name>/gi, teacherName)
    .replace(/<कक्षा>|<कक्षा नाम>|<Class>/gi, className)
    .replace(/<विषय>|<विषय नाम>|<Subject>/gi, subjectName)
    .replace(/<कालांश>|<Period>/gi, periodLabel);
}

function speakHindiSubstitution(text, repeatCount = 1) {
  try {
    if (!text || typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const total = Math.max(1, Math.min(3, Number(repeatCount || 1)));
    let remaining = total;
    const pickVoice = () => {
      const voices = window.speechSynthesis.getVoices?.() || [];
      return (
        voices.find((v) => String(v.lang || "").toLowerCase() === "hi-in") ||
        voices.find((v) => String(v.lang || "").toLowerCase().startsWith("hi")) ||
        voices.find((v) => /hindi|lekha|neel/i.test(String(v.name || ""))) ||
        null
      );
    };
    const speakOnce = () => {
      if (remaining <= 0) {
        window.__vtActiveSubUtterance = null;
        return;
      }
      remaining--;
      try {
        window.speechSynthesis.resume?.();
        const utt = new SpeechSynthesisUtterance(text);
        utt.lang = "hi-IN";
        utt.rate = 0.95;
        utt.pitch = 1.0;
        utt.volume = 1.0;
        const hiVoice = pickVoice();
        if (hiVoice) utt.voice = hiVoice;
        window.__vtActiveSubUtterance = utt;
        utt.onend = () => { if (remaining > 0) setTimeout(speakOnce, 250); else window.__vtActiveSubUtterance = null; };
        utt.onerror = () => { window.__vtActiveSubUtterance = null; };
        window.speechSynthesis.speak(utt);
      } catch (_) {}
    };
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
      setTimeout(speakOnce, 80);
    } else {
      speakOnce();
    }
  } catch (_) {}
}

export async function initTeacherPeriodSubstitutionWatcher(session) {
  if (!session || session.role !== "TEACHER" || session.isAdminModeOn) return;
  const myTeacherId = Number(session.teacherId || 0);
  if (myTeacherId <= 0) return;

  ensureHubStyles();
  const userScope = getHubUserScope(session);
  let activeModalOrderId = "";
  let cachedTimingNode = null;

  const ensureSubModal = () => {
    let modal = document.getElementById("vtPeriodSubModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "vtPeriodSubModal";
      modal.className = "vt-hub-modal-backdrop";
      modal.innerHTML = `
        <div class="vt-hub-modal-card" style="width:min(520px,95vw);" role="dialog" aria-modal="true" aria-labelledby="vtPeriodSubTitle">
          <div class="vt-hub-modal-head" style="background:linear-gradient(135deg,#9a3412,#ea580c);">
            <h3 id="vtPeriodSubTitle">📢 कालांश प्रतिस्थापन आदेश</h3>
          </div>
          <div class="vt-hub-modal-body" id="vtPeriodSubBody"></div>
        </div>
      `;
      document.body.appendChild(modal);
    }
    return modal;
  };

  const checkOrders = async () => {
    try {
      const todayIso = getWebTrustedTodayIso(cachedTimingNode) || getLocalIsoDate();
      const [rawOrders, timingNode] = await Promise.all([
        rtdbGet(session.dataUrl, resolveSchoolPath(session, "period_substitutions"), session.webApiKey).catch(() => null),
        fetchSchoolEntity(session, "School_Timing", false).catch(() => null)
      ]);
      cachedTimingNode = timingNode;
      if (!rawOrders || typeof rawOrders !== "object") return;

      const hoursInfo = isWithinSchoolPeriodHoursWeb(timingNode, getWebTrustedDate(timingNode) || new Date());
      const orders = Object.entries(rawOrders)
        .filter(([, v]) => v && typeof v === "object")
        .map(([k, v]) => ({ ...v, id: String(v.id || k) }))
        .filter((o) =>
          String(o.dateYmd || "").slice(0, 10) === todayIso &&
          !o.isDismissed &&
          Number(o.substituteTeacherId) === myTeacherId &&
          Number(o.periodNumber || 0) >= hoursInfo.firstPeriodNo &&
          Number(o.periodNumber || 0) <= hoursInfo.lastPeriodNo
        )
        .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));

      if (orders.length === 0) return;

      const target = orders[0];
      if (activeModalOrderId === target.id) return;

      const dedupeKey = `vt_sub_alerted_${userScope}_${target.id}_${Number(target.createdAtMs || 0)}`;
      const alreadyShownThisOrder = Boolean(localStorage.getItem(dedupeKey));
      if (alreadyShownThisOrder && target.acknowledgedAtMs) return;

      const finalMsg = formatSubstitutionMessageWithTags(target);
      const inHours = hoursInfo.isWithinHours;

      // Record alert timestamp + increment count once per newly received substitution order
      if (!alreadyShownThisOrder) {
        try { localStorage.setItem(dedupeKey, String(Date.now())); } catch (_) {}
        const nextCount = Number(target.announceCount || 0) + 1;
        const nowMs = Date.now();
        await rtdbPatch(
          session.dataUrl,
          resolveSchoolPath(session, `period_substitutions/${target.id}`),
          { announcedAtMs: nowMs, announceCount: nextCount, updatedAt: nowMs },
          session.webApiKey
        ).catch(() => {});
        emitLiveSignal(session, "period_substitutions", `${session.sessionKey}/period_substitutions/${target.id}`).catch(() => {});
        target.announcedAtMs = nowMs;
        target.announceCount = nextCount;
      }

      // Browser notification (both inside and outside school hours)
      try {
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification(`📢 कालांश ${target.periodNumber} प्रतिस्थापन आदेश`, {
            body: `${target.className || ""} (${target.subjectName || ""}) — ${finalMsg}`,
            tag: `vt_sub_${target.id}`
          });
        }
      } catch (_) {}

      // STRICT RULE: Voice announcement ONLY during school hours; outside school hours -> Popup + Notification ONLY!
      if (inHours && !alreadyShownThisOrder) {
        const rep = target.isRepeatAnnouncement ? Math.max(2, Number(target.repeatCount || 2)) : 1;
        speakHindiSubstitution(finalMsg, rep);
      }

      // Interactive OK popup
      activeModalOrderId = target.id;
      const modal = ensureSubModal();
      const bodyEl = modal.querySelector("#vtPeriodSubBody");
      bodyEl.innerHTML = `
        <div style="border-radius:12px;padding:10px 12px;margin-bottom:10px;font-size:12.5px;font-weight:800;${
          inHours
            ? "background:#dcfce7;border:1px solid #86efac;color:#14532d;"
            : "background:#fef3c7;border:1px solid #fcd34d;color:#78350f;"
        }">
          ${inHours
            ? `🔊 विद्यालय समय (${escapeHtml(hoursInfo.rangeLabel)}) में आदेश — घोषणा व सूचना सक्रिय`
            : `🔕 विद्यालय समय (${escapeHtml(hoursInfo.rangeLabel)}) के बाहर — केवल पॉपअप व नोटिफिकेशन (आवाज़ घोषणा बंद)`}
        </div>
        <div style="background:#fff7ed;border:1.5px solid #fdba74;border-radius:12px;padding:12px;margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
            <strong style="font-size:14.5px;color:#9a3412;">कालांश ${escapeHtml(target.periodNumber || "-")} ${target.periodTimeLabel ? `(${escapeHtml(target.periodTimeLabel)})` : ""}</strong>
            <span style="font-size:11.5px;font-weight:800;color:#7c2d12;background:#ffedd5;padding:3px 9px;border-radius:999px;">${escapeHtml(target.className || "-")}</span>
          </div>
          <div style="font-size:13px;font-weight:700;color:#334155;margin-bottom:4px;">विषय: ${escapeHtml(target.subjectName || "-")} ${target.absentTeacherName ? `• मूल शिक्षक: ${escapeHtml(target.absentTeacherName)}` : ""}</div>
          <div style="font-size:13.5px;font-weight:700;color:#0f172a;line-height:1.5;margin-top:8px;padding-top:8px;border-top:1px dashed #fed7aa;">
            ${escapeHtml(finalMsg)}
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <span style="font-size:11.5px;color:#475569;font-weight:600;">जारीकर्ता: ${escapeHtml(target.createdBy || "प्रबंधन")}</span>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-soft btn-sm" id="vtPeriodSubPlayBtn" style="min-height:44px;font-weight:800;">
              ▶ सुनें
            </button>
            <button type="button" class="btn btn-primary btn-sm" id="vtPeriodSubOkBtn" style="min-width:130px;min-height:44px;font-weight:800;background:#15803d;border-color:#15803d;">
              ✓ ठीक है (OK)
            </button>
          </div>
        </div>
      `;
      modal.classList.add("open");

      bodyEl.querySelector("#vtPeriodSubPlayBtn")?.addEventListener("click", () => {
        speakHindiSubstitution(finalMsg, 1);
      });

      bodyEl.querySelector("#vtPeriodSubOkBtn")?.addEventListener("click", async () => {
        const okBtn = bodyEl.querySelector("#vtPeriodSubOkBtn");
        okBtn.disabled = true;
        okBtn.textContent = "पुष्टि हो रही है...";
        try { if ("speechSynthesis" in window) window.speechSynthesis.cancel(); } catch (_) {}
        const ackMs = Date.now();
        const nextAck = Number(target.ackCount || 0) + 1;
        await rtdbPatch(
          session.dataUrl,
          resolveSchoolPath(session, `period_substitutions/${target.id}`),
          {
            isDismissed: true,
            acknowledgedAtMs: ackMs,
            ackCount: nextAck,
            updatedAt: ackMs
          },
          session.webApiKey
        ).catch(() => {});
        emitLiveSignal(session, "period_substitutions", `${session.sessionKey}/period_substitutions/${target.id}`).catch(() => {});
        modal.classList.remove("open");
        activeModalOrderId = "";
        showToast("प्रतिस्थापन आदेश की पुष्टि दर्ज हो गई ✓");
        setTimeout(() => checkOrders().catch(() => {}), 400);
      });
    } catch (_) {}
  };

  setTimeout(() => checkOrders().catch(() => {}), 900);
  setInterval(() => {
    if (document.visibilityState === "visible") checkOrders().catch(() => {});
  }, 15000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") checkOrders().catch(() => {});
  });
}

// ==================== MAIN ENTRYPOINT CALLED BY initAppShell ====================
export function initWebExperienceHub(session, activeKey, onRefresh = null) {
  initAndroidBrowserAppFab();
  if (session) {
    initWebNotificationHub(session);
    initTeacherSelfAttendanceAssistant(session, onRefresh).catch(() => {});
    initTeacherPeriodSubstitutionWatcher(session).catch(() => {});
  }
}
