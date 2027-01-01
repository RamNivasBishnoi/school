// VidyaTrack Web — Real-Time Smart Fee, Attendance & Live Bus Alerts + Service Worker Registration
// Strictly scoped to STANDARD_USER, TEACHER, and PARENTS roles.

import { fetchSchoolEntity, normalizeMobile10, rtdbGet, showToast, escapeHtml } from "./vidyatrack-core.js";

const ALERT_DEDUPE_KEY = "vt_smart_alert_seen_v1";
const ALERT_POLL_MS = 3 * 60 * 1000;
let _swReg = null;
let _alertTimer = null;

function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function readSeenMap() {
  try {
    const parsed = JSON.parse(localStorage.getItem(ALERT_DEDUPE_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (_) {
    return {};
  }
}

function markAlertSeen(alertKey) {
  const map = readSeenMap();
  map[alertKey] = Date.now();
  // Prune entries older than 7 days
  const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  Object.keys(map).forEach((k) => {
    if (Number(map[k] || 0) < cutoff) delete map[k];
  });
  try { localStorage.setItem(ALERT_DEDUPE_KEY, JSON.stringify(map)); } catch (_) {}
}

function wasAlertSeen(alertKey) {
  return Boolean(readSeenMap()[alertKey]);
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function dispatchSmartNotification(title, body, tag, url) {
  try {
    if (_swReg && "Notification" in window && Notification.permission === "granted") {
      if (_swReg.active) {
        _swReg.active.postMessage({ type: "SHOW_NOTIFICATION", title, body, tag, url });
        return;
      }
      await _swReg.showNotification(title, {
        body,
        icon: "./assets/app_logo.webp",
        tag,
        data: { url }
      });
      return;
    }
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification(title, { body, icon: "./assets/app_logo.webp", tag });
      return;
    }
  } catch (_) {}
  showToast(`${title}: ${body}`);
}

function mountOfflineStatusBanner() {
  if (document.getElementById("vtOfflineStatusBanner")) return;
  const bar = document.createElement("div");
  bar.id = "vtOfflineStatusBanner";
  bar.style.cssText =
    "position:fixed;bottom:70px;left:12px;right:12px;z-index:9940;background:#991b1b;color:#ffffff;" +
    "padding:9px 14px;border-radius:10px;font-size:12.5px;font-weight:700;text-align:center;" +
    "box-shadow:0 6px 20px rgba(0,0,0,0.28);display:none;";
  bar.textContent = "ऑफ़लाइन मोड: कैश किया गया डेटा दिख रहा है। नेटवर्क आते ही सिंक चालू होगा।";
  document.body.appendChild(bar);

  const syncUi = () => {
    bar.style.display = navigator.onLine ? "none" : "block";
  };
  window.addEventListener("online", () => {
    syncUi();
    showToast("इंटरनेट वापस जुड़ गया ✓");
  });
  window.addEventListener("offline", syncUi);
  syncUi();
}

function mountNotificationOptInChip() {
  if (!("Notification" in window) || Notification.permission !== "default") return;
  if (document.getElementById("vtEnableSmartAlertsBtn")) return;
  const headerPanel = document.getElementById("shellHeaderOverflowPanel");
  if (!headerPanel) return;

  const btn = document.createElement("button");
  btn.type = "button";
  btn.id = "vtEnableSmartAlertsBtn";
  btn.className = "icon-btn";
  btn.style.cssText = "min-height:44px;width:100%;justify-content:flex-start;gap:6px;";
  btn.innerHTML = `<span aria-hidden="true">🔔</span><span>स्मार्ट अलर्ट चालू करें (फीस/हाजिरी/बस)</span>`;
  btn.addEventListener("click", async () => {
    try {
      const perm = await Notification.requestPermission();
      if (perm === "granted") {
        btn.remove();
        showToast("स्मार्ट ब्राउज़र नोटिफिकेशन चालू हो गए ✓");
      } else {
        showToast("ब्राउज़र सेटिंग से नोटिफिकेशन की अनुमति दें।");
      }
    } catch (_) {}
  });
  headerPanel.prepend(btn);
}

async function evaluateSmartAlerts(session) {
  if (!session || !navigator.onLine || document.visibilityState !== "visible") return;
  const role = String(session.role || "").toUpperCase();
  const dateStr = todayIso();

  try {
    if (role === "PARENTS") {
      const mob10 = normalizeMobile10(session.mobileNumber || session.username || "");
      const [students, attendance, feeStructures, feePayments] = await Promise.all([
        fetchSchoolEntity(session, "students", false).catch(() => []),
        fetchSchoolEntity(session, "attendance", false).catch(() => []),
        fetchSchoolEntity(session, "fee_structures", false).catch(() => []),
        fetchSchoolEntity(session, "fee_payments", false).catch(() => [])
      ]);

      const myKids = (students || []).filter((s) => {
        if (!s || s.isActive === false) return false;
        return (
          normalizeMobile10(s.guardianMobile) === mob10 ||
          normalizeMobile10(s.fatherMobile) === mob10 ||
          normalizeMobile10(s.motherMobile) === mob10
        );
      });

      for (const kid of myKids) {
        // 1. Attendance absence alert for today
        const att = (attendance || []).find(
          (a) =>
            String(a.targetType || "").toUpperCase() === "STUDENT" &&
            Number(a.targetId) === Number(kid.id) &&
            String(a.date || "").slice(0, 10) === dateStr
        );
        if (att) {
          const st = String(att.status || "").toUpperCase();
          if (st === "ABSENT" || st === "A") {
            const key = `parent_absent_${kid.id}_${dateStr}`;
            if (!wasAlertSeen(key)) {
              markAlertSeen(key);
              await dispatchSmartNotification(
                "अनुपस्थिति सूचना",
                `${kid.fullName || "विद्यार्थी"} आज (${dateStr}) अनुपस्थित दर्ज है।`,
                key,
                "./parentsPortal.html"
              );
            }
          }
        }

        // 2. Pending fee due alert (once per day)
        const clsFee = (feeStructures || [])
          .filter((f) => Number(f.classId) === Number(kid.classId))
          .reduce((sum, f) => sum + Number(f.amount || 0), 0);
        const totalFee = clsFee + Number(kid.previousDue || 0) - Number(kid.discountAmount || 0);
        const paid = (feePayments || [])
          .filter((p) => Number(p.studentId) === Number(kid.id))
          .reduce((sum, p) => sum + Number(p.amountPaid || 0), 0);
        const due = Math.round(totalFee - paid);
        if (due > 0) {
          const key = `parent_fee_due_${kid.id}_${dateStr}`;
          if (!wasAlertSeen(key)) {
            markAlertSeen(key);
            await dispatchSmartNotification(
              "फीस बकाया रिमाइंडर",
              `${kid.fullName || "विद्यार्थी"} की कुल बकाया फीस ₹${due} है।`,
              key,
              "./parentsPortal.html"
            );
          }
        }

        // 3. Live bus proximity alert if school bus route coordinates exist
        if (Number(kid.busRouteId || 0) > 0 && session.dataUrl && session.nodeName) {
          const busNode = await rtdbGet(
            session.dataUrl,
            `${session.nodeName}/bus_live_locations/${Number(kid.busRouteId)}`,
            session.webApiKey || ""
          ).catch(() => null);
          const bLat = Number(busNode?.latitude || 0);
          const bLng = Number(busNode?.longitude || 0);
          const sLat = Number(kid.stopLatitude || kid.latitude || 0);
          const sLng = Number(kid.stopLongitude || kid.longitude || 0);
          if (bLat && bLng && sLat && sLng) {
            const distKm = haversineKm(bLat, bLng, sLat, sLng);
            if (distKm <= 1.5) {
              const bucket = Math.floor(Date.now() / (20 * 60 * 1000));
              const key = `parent_bus_near_${kid.busRouteId}_${bucket}`;
              if (!wasAlertSeen(key)) {
                markAlertSeen(key);
                await dispatchSmartNotification(
                  "स्कूल बस नज़दीक है",
                  `बस आपके स्टॉप से लगभग ${distKm.toFixed(1)} किमी दूर है।`,
                  key,
                  "./parentsPortal.html"
                );
              }
            }
          }
        }
      }
      return;
    }

    if (role === "TEACHER") {
      const [classes, attendance] = await Promise.all([
        fetchSchoolEntity(session, "classes", false).catch(() => []),
        fetchSchoolEntity(session, "attendance", false).catch(() => [])
      ]);
      const tid = Number(session.teacherId || 0);
      const myClasses = (classes || []).filter((c) => Number(c.classTeacherId) === tid);
      for (const cls of myClasses) {
        const hasTodayAtt = (attendance || []).some(
          (a) =>
            String(a.targetType || "").toUpperCase() === "STUDENT" &&
            Number(a.classId) === Number(cls.id) &&
            String(a.date || "").slice(0, 10) === dateStr
        );
        if (!hasTodayAtt) {
          const hour = new Date().getHours();
          if (hour >= 9 && hour <= 15) {
            const key = `teacher_att_pending_${cls.id}_${dateStr}`;
            if (!wasAlertSeen(key)) {
              markAlertSeen(key);
              const cName = `${cls.className || ""} ${cls.section || ""}`.trim();
              await dispatchSmartNotification(
                "हाजिरी पेंडिंग",
                `कक्षा ${cName} की आज की विद्यार्थी उपस्थिति अभी दर्ज नहीं हुई है।`,
                key,
                "./attendance.html"
              );
            }
          }
        }
      }
      return;
    }

    if (role === "STANDARD_USER") {
      const attendance = await fetchSchoolEntity(session, "attendance", false).catch(() => []);
      const todayAbsent = (attendance || []).filter(
        (a) =>
          String(a.targetType || "").toUpperCase() === "STUDENT" &&
          String(a.date || "").slice(0, 10) === dateStr &&
          ["ABSENT", "A"].includes(String(a.status || "").toUpperCase())
      ).length;
      if (todayAbsent >= 5) {
        const key = `std_high_absent_${dateStr}`;
        if (!wasAlertSeen(key)) {
          markAlertSeen(key);
          await dispatchSmartNotification(
            "दैनिक अनुपस्थिति सारांश",
            `आज ${todayAbsent} विद्यार्थी अनुपस्थित दर्ज किए गए हैं।`,
            key,
            "./attendance.html"
          );
        }
      }
    }
  } catch (_) {}
}

export async function initWebSmartAlerts(session) {
  if (!session) return;
  mountOfflineStatusBanner();
  mountNotificationOptInChip();

  if ("serviceWorker" in navigator) {
    try {
      _swReg = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
    } catch (_) {}
  }

  setTimeout(() => { evaluateSmartAlerts(session); }, 4000);
  if (_alertTimer) clearInterval(_alertTimer);
  _alertTimer = setInterval(() => { evaluateSmartAlerts(session); }, ALERT_POLL_MS);
}
