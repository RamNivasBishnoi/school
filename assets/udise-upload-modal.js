// Standard-User UDISE+ Excel Upload & Status Tracking Modal (Exact Android Standard-User Parity)
// Strictly NO Admin features (no XLSX parsing, no column mapping, no UD- delete, no roll-number class reassignment).

import { PRIMARY_RTDB_URL } from "./firebase-config.js";
import { rtdbGet, rtdbPut, rtdbPatch, rtdbDelete, escapeHtml, showToast } from "./vidyatrack-core.js";

const MAX_FILES = 2;
const MAX_FILE_BYTES = 250 * 1024; // 250 KB
const PROCESS_MIN_HOURS = 18;
const PROCESS_MAX_HOURS = 36;
const REVERT_WINDOW_MS = 48 * 3600 * 1000;
const FILE_VISIBLE_STANDARD_USER_MS = 48 * 3600 * 1000;
const FILE_ADMIN_RETENTION_MS = 7 * 24 * 3600 * 1000;
const SESSION_RE = /(\d{4}-\d{2,4})/;

function sanitizeKey(raw) {
  return String(raw || "active_session").trim().replace(/[.#$\[\]\/]/g, "_");
}

function getStatusMeta(statusRaw, customLabel = "") {
  const s = String(statusRaw || "UPLOADED").trim().toUpperCase();
  const label = String(customLabel || "").trim();
  if (s === "COMPLETED") {
    return { text: label || "पूर्ण ✓", bg: "#e8f5e9", border: "#2e7d32", color: "#14532d", badgeBg: "#2e7d32", badgeColor: "#fff" };
  }
  if (s === "ALMOST_DONE") {
    return { text: label || "Process Almost Done • डेटा सेव हो रहा है", bg: "#f0fdf4", border: "#15803d", color: "#14532d", badgeBg: "#15803d", badgeColor: "#fff" };
  }
  if (s === "IN_PROGRESS") {
    return { text: label || "प्रोसेस चालू है • डेटा मिलान जारी", bg: "#eff6ff", border: "#1d4ed8", color: "#1e3a8a", badgeBg: "#1d4ed8", badgeColor: "#fff" };
  }
  if (s === "PROCESS_STARTED") {
    return { text: label || "Process Started • फ़ाइल डाउनलोड व जाँच शुरू", bg: "#fefce8", border: "#ca8a04", color: "#713f12", badgeBg: "#ca8a04", badgeColor: "#fff" };
  }
  return { text: label || "अपलोड पूर्ण • Admin समीक्षा बाकी", bg: "#fff8e1", border: "#f59e0b", color: "#78350f", badgeBg: "#b45309", badgeColor: "#fff" };
}

function detectSessionFromText(text, fallback = "") {
  const m = String(text || "").match(SESSION_RE);
  if (!m) return fallback;
  const raw = m[1];
  const parts = raw.split("-");
  if (parts.length === 2 && parts[1].length === 2) {
    return `${parts[0]}-${parts[0].slice(0, 2)}${parts[1]}`;
  }
  return raw;
}

const SCHOOL_CODE_MISMATCH_ERROR =
  "ये फाइल किसी अन्य विद्यालय के विद्यार्थी का डाटा वाली है इसलिए इस विद्यालय में इम्पोर्ट नहीं कर सकते और सफल import करने के लिए फाइल के नाम में कोड बदल कर इस विद्यालय का code सेव करके अपलोड करें";

function extractLeadingSchoolCode(fileName) {
  const baseName = String(fileName || "").trim().split(/[\\/]/).pop().replace(/\.[^.]+$/, "");
  const m = baseName.trim().match(/^([A-Za-z0-9]+)/);
  if (!m) return "";
  const candidate = m[1].trim();
  if (!/\d/.test(candidate) || /^\d{4}-\d{2,4}/.test(baseName.trim())) return "";
  return candidate;
}

function validateFileSchoolCode(fileName, profileSchoolCode) {
  const expected = String(profileSchoolCode || "").trim();
  if (!expected) {
    return "विद्यालय प्रोफ़ाइल में विद्यालय कोड (स्कूल कोड) सेट नहीं है। कृपया पहले सेटिंग्स -> विद्यालय प्रोफ़ाइल में स्कूल कोड सेव करें।";
  }
  const fileCode = extractLeadingSchoolCode(fileName);
  if (!fileCode) return SCHOOL_CODE_MISMATCH_ERROR;
  return fileCode.toLowerCase() === expected.toLowerCase() ? null : SCHOOL_CODE_MISMATCH_ERROR;
}

function formatCountdown(remainingMs) {
  const totalSec = Math.max(0, Math.floor(Number(remainingMs || 0) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, "0")}घं ${String(mins).padStart(2, "0")}मि ${String(secs).padStart(2, "0")}से`;
}

function arrayBufferToBase64(buf) {
  const bytes = new Uint8Array(buf);
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function formatDateTime(ms) {
  const n = Number(ms || 0);
  if (!n) return "-";
  try {
    return new Date(n).toLocaleString("en-IN", {
      day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit", hour12: true
    });
  } catch (_) {
    return String(n);
  }
}

export function openUdiseUploadModal(session) {
  if (!session) return;
  document.getElementById("vtUdiseModal")?.remove();

  const dataUrl = String(session.dataUrl || PRIMARY_RTDB_URL).replace(/\/+$/, "");
  const nodeName = String(session.nodeName || "School_Data").trim() || "School_Data";
  const webApiKey = String(session.webApiKey || "").trim();
  const isAdminViewer = String(session.role || "").toUpperCase() === "ADMIN" || Boolean(session.isAdminModeOn);
  let detectedSession = detectSessionFromText(session.activeSessionName || "", session.activeSessionName || "2026-27");
  let profileSchoolCode = String(session.schoolCode || "").trim();
  let selectedFiles = [];
  let showGuide = true;
  let isBusy = false;
  let uploads = [];
  let summary = null;
  let revertBatches = [];
  let classesMap = new Map();
  let expandedBatchId = "";
  let revertFilterMode = "ALL";
  let revertClassIdFilter = "";
  let revertSearchQuery = "";
  let timerId = null;
  let refreshTimerId = null;

  const ensureProfileSchoolCode = async () => {
    try {
      const info = await rtdbGet(dataUrl, `${nodeName}/school_info`, webApiKey);
      if (info && typeof info === "object" && String(info.schoolCode || "").trim()) {
        profileSchoolCode = String(info.schoolCode).trim();
      }
    } catch (_) {}
    return profileSchoolCode;
  };

  const overlay = document.createElement("div");
  overlay.className = "modal-overlay open";
  overlay.id = "vtUdiseModal";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.style.zIndex = "9990";
  overlay.innerHTML = `
    <div class="modal-box" style="max-width:640px;width:95%;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;border-radius:16px;">
      <div class="modal-header" style="background:var(--primary,#1565c0);color:#ffffff;padding:12px 16px;">
        <div>
          <h3 style="margin:0;color:#ffffff;font-size:15.5px;">📄 UDISE+ विद्यार्थी डेटा अपलोड</h3>
          <div id="vtUdiseSubHdr" style="font-size:11.5px;opacity:0.92;margin-top:2px;">सत्र: ${escapeHtml(detectedSession)} • अधिकतम 2 फ़ाइलें (250KB प्रति फ़ाइल)</div>
        </div>
        <div style="display:flex;gap:6px;align-items:center;">
          <button type="button" class="btn btn-sm" id="vtUdiseRefreshBtn" style="min-height:44px;min-width:44px;background:rgba(255,255,255,0.18);color:#fff;border:1px solid rgba(255,255,255,0.35);">↻</button>
          <button type="button" class="btn btn-sm" id="vtUdiseCloseBtn" style="min-height:44px;min-width:44px;background:rgba(255,255,255,0.18);color:#fff;border:1px solid rgba(255,255,255,0.35);">✕</button>
        </div>
      </div>
      <div class="modal-body" style="overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding:14px;">
        <div id="vtUdiseErr" class="alert-box alert-danger" style="display:none;margin:0;font-size:12.5px;"></div>
        <div id="vtUdiseOk" class="alert-box alert-success" style="display:none;margin:0;font-size:12.5px;"></div>
        <div id="vtUdiseProcessingMount"></div>
        <div id="vtUdiseSummaryMount"></div>
        <div id="vtUdiseRevertMount"></div>

        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
            <strong style="font-size:13.5px;color:#1565c0;">UDISE+ से Excel डाउनलोड करने के चरण</strong>
            <button type="button" class="btn btn-soft btn-sm" id="vtUdiseToggleGuideBtn" style="min-height:40px;font-size:12px;">चित्र छुपाएं</button>
          </div>
          <div style="font-size:12px;color:#334155;line-height:1.65;">
            1. UDISE+ पोर्टल (Student Module) में लॉगिन करें।<br>
            2. बाएं मेनू से <strong>'List of All Students' → 'Active Students'</strong> चुनें।<br>
            3. ऊपर दाईं ओर <strong>'Download Excel'</strong> पर क्लिक करके .xlsx फ़ाइल डाउनलोड करें और नीचे अपलोड करें।
          </div>
          <img id="vtUdiseGuideImg" src="./assets/udise_download_guide.webp" alt="UDISE+ Excel डाउनलोड गाइड" style="width:100%;height:auto;border-radius:10px;margin-top:8px;display:block;border:1px solid #cbd5e1;" />
        </div>

        <div style="background:#ffffff;border:1px solid #cbd5e1;border-radius:12px;padding:12px;">
          <div style="font-weight:800;font-size:13.5px;color:#0f172a;margin-bottom:4px;">Excel (.xlsx) फ़ाइल अपलोड करें</div>
          <div style="font-size:11.5px;color:#475569;margin-bottom:10px;">अधिकतम 2 फ़ाइलें • प्रति फ़ाइल अधिकतम 250KB • सत्र फ़ाइल नाम से स्वतः पहचाना जाएगा।</div>
          <input type="file" id="vtUdiseFileInp" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" multiple style="display:none;" />
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-outline btn-sm" id="vtUdisePickBtn" style="flex:1;min-height:48px;font-weight:700;">📁 .xlsx चुनें</button>
            <button type="button" class="btn btn-primary btn-sm" id="vtUdiseUploadBtn" disabled style="flex:1;min-height:48px;font-weight:700;">☁️ अपलोड करें</button>
          </div>
          <div id="vtUdiseSelectedList" style="margin-top:8px;font-size:12px;color:#1565c0;"></div>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const errEl = overlay.querySelector("#vtUdiseErr");
  const okEl = overlay.querySelector("#vtUdiseOk");
  const subHdrEl = overlay.querySelector("#vtUdiseSubHdr");
  const procMount = overlay.querySelector("#vtUdiseProcessingMount");
  const sumMount = overlay.querySelector("#vtUdiseSummaryMount");
  const revertMount = overlay.querySelector("#vtUdiseRevertMount");
  const selListEl = overlay.querySelector("#vtUdiseSelectedList");
  const uploadBtn = overlay.querySelector("#vtUdiseUploadBtn");
  const pickBtn = overlay.querySelector("#vtUdisePickBtn");
  const fileInp = overlay.querySelector("#vtUdiseFileInp");
  const guideImg = overlay.querySelector("#vtUdiseGuideImg");
  const guideToggle = overlay.querySelector("#vtUdiseToggleGuideBtn");

  const showErr = (m) => { errEl.textContent = m; errEl.style.display = "block"; okEl.style.display = "none"; };
  const showOk = (m) => { okEl.textContent = m; okEl.style.display = "block"; errEl.style.display = "none"; };
  const clearAlerts = () => { errEl.style.display = "none"; okEl.style.display = "none"; };

  const updateSubHdr = () => {
    subHdrEl.textContent = `सत्र: ${detectedSession} • अधिकतम 2 फ़ाइलें (250KB प्रति फ़ाइल)`;
  };

  const resolveEntryClassInfo = (entry) => {
    let cid = 0;
    try {
      const afterObj = JSON.parse(entry.afterJson || "{}");
      cid = Number(afterObj.classId || 0);
    } catch (_) {}
    if (!cid) {
      try {
        const beforeObj = JSON.parse(entry.beforeJson || "{}");
        cid = Number(beforeObj.classId || 0);
      } catch (_) {}
    }
    const diffClassNew = (entry.diffs || []).find((d) => d.field === "classId")?.newVal || "";
    const label = classesMap.get(cid) || diffClassNew || (cid > 0 ? `कक्षा #${cid}` : "अन्य");
    return { cid, label };
  };

  const revertBatchOrStudent = async (batch, studentIdFilter = null, subsetIds = null) => {
    if (!isAdminViewer || !batch || !Array.isArray(batch.entries)) return;
    const sessKey = sanitizeKey(batch.sessionName || detectedSession);
    const targets = batch.entries.filter((e) => {
      if (e.reverted) return false;
      if (studentIdFilter != null) return Number(e.studentId) === Number(studentIdFilter);
      if (subsetIds instanceof Set) return subsetIds.has(Number(e.studentId));
      return true;
    });
    if (targets.length === 0) {
      showErr("रिवर्ट करने के लिए कोई बाकी विद्यार्थी नहीं है।");
      return;
    }
    const confirmMsg = studentIdFilter != null
      ? `क्या आप '${targets[0].studentName}' का डाटा पिछले मान पर वापस (Revert) करना चाहते हैं?`
      : subsetIds instanceof Set
        ? `क्या आप फ़िल्टर किए गए ${targets.length} विद्यार्थियों का डाटा पिछले मान पर वापस (Revert) करना चाहते हैं?`
        : `क्या आप इस बैच के सभी ${targets.length} अपडेट किए गए विद्यार्थियों को पिछले डाटा पर वापस (Revert) करना चाहते हैं?`;
    if (!confirm(confirmMsg)) return;

    isBusy = true;
    clearAlerts();
    try {
      const revertedIds = new Set();
      for (const entry of targets) {
        let obj = {};
        try { obj = JSON.parse(entry.beforeJson || "{}"); } catch (_) { continue; }
        if (!obj || typeof obj !== "object" || !entry.studentId) continue;
        await rtdbPut(dataUrl, `${nodeName}/${sessKey}/students/${entry.studentId}`, obj, webApiKey);
        revertedIds.add(Number(entry.studentId));
      }
      const nextEntries = batch.entries.map((e) => (
        revertedIds.has(Number(e.studentId)) ? { ...e, reverted: true } : e
      ));
      const allReverted = nextEntries.every((e) => e.reverted);
      await rtdbPatch(dataUrl, `${nodeName}/${sessKey}/udise_revert_batches/${batch.batchId}`, {
        reverted: allReverted,
        revertedAtMs: Date.now(),
        entries: nextEntries
      }, webApiKey);
      showOk(`${revertedIds.size} विद्यार्थी का डाटा सफलतापूर्वक रिवर्ट हो गया।`);
      showToast("UDISE+ अपडेट रिवर्ट हो गया ✓");
      await fetchStatus();
    } catch (err) {
      showErr(err?.message || "रिवर्ट करने में त्रुटि हुई।");
    } finally {
      isBusy = false;
    }
  };

  const renderRevertPanel = () => {
    if (!isAdminViewer || !revertBatches.length) {
      revertMount.innerHTML = "";
      return;
    }
    const now = Date.now();
    const cardsHtml = revertBatches.map((b) => {
      const remMs = Math.max(0, Number(b.expiresAtMs || 0) - now);
      const pendingEntries = (b.entries || []).filter((e) => !e.reverted);
      const isExp = expandedBatchId === b.batchId;

      let expandedHtml = "";
      if (isExp) {
        const enriched = pendingEntries.map((e) => {
          const meta = resolveEntryClassInfo(e);
          const diffs = Array.isArray(e.diffs) ? e.diffs : [];
          return { entry: e, cid: meta.cid, classLabel: meta.label, diffs };
        });

        const classBucketMap = new Map();
        enriched.forEach((item) => {
          const key = String(item.cid);
          if (!classBucketMap.has(key)) classBucketMap.set(key, { cid: key, label: item.classLabel, count: 0 });
          classBucketMap.get(key).count += 1;
        });
        const classOpts = Array.from(classBucketMap.values()).sort((a, x) => a.label.localeCompare(x.label));

        const classScoped = revertClassIdFilter
          ? enriched.filter((it) => String(it.cid) === String(revertClassIdFilter))
          : enriched;

        const cntSingle = classScoped.filter((it) => it.diffs.length === 1).length;
        const cntMaxCols = classScoped.filter((it) => it.diffs.length > 1).length;
        const maxDiffCols = classScoped.reduce((mx, it) => Math.max(mx, it.diffs.length), 0);
        const cntClassChg = classScoped.filter((it) => it.diffs.some((d) => d.field === "classId")).length;
        const cntAnyName = classScoped.filter((it) => it.diffs.some((d) => d.field === "fullName" || d.field === "fatherName" || d.field === "motherName")).length;
        const cntStuName = classScoped.filter((it) => it.diffs.some((d) => d.field === "fullName")).length;
        const cntFatherName = classScoped.filter((it) => it.diffs.some((d) => d.field === "fatherName")).length;
        const cntMotherName = classScoped.filter((it) => it.diffs.some((d) => d.field === "motherName")).length;

        let modeFiltered = classScoped;
        if (revertFilterMode === "SINGLE_COL") {
          modeFiltered = classScoped.filter((it) => it.diffs.length === 1);
        } else if (revertFilterMode === "MAX_COLS") {
          modeFiltered = classScoped.filter((it) => it.diffs.length > 1).sort((a, z) => z.diffs.length - a.diffs.length);
        } else if (revertFilterMode === "CLASS_CHANGED") {
          modeFiltered = classScoped.filter((it) => it.diffs.some((d) => d.field === "classId"));
        } else if (revertFilterMode === "ANY_NAME") {
          modeFiltered = classScoped.filter((it) => it.diffs.some((d) => d.field === "fullName" || d.field === "fatherName" || d.field === "motherName"));
        } else if (revertFilterMode === "STUDENT_NAME") {
          modeFiltered = classScoped.filter((it) => it.diffs.some((d) => d.field === "fullName"));
        } else if (revertFilterMode === "FATHER_NAME") {
          modeFiltered = classScoped.filter((it) => it.diffs.some((d) => d.field === "fatherName"));
        } else if (revertFilterMode === "MOTHER_NAME") {
          modeFiltered = classScoped.filter((it) => it.diffs.some((d) => d.field === "motherName"));
        }

        const q = revertSearchQuery.trim().toLowerCase();
        const filteredItems = q
          ? modeFiltered.filter((it) => {
              const e = it.entry;
              if (String(e.studentName || "").toLowerCase().includes(q)) return true;
              if (String(e.admissionNo || "").toLowerCase().includes(q)) return true;
              if (String(it.classLabel || "").toLowerCase().includes(q)) return true;
              return it.diffs.some((d) =>
                String(d.label || "").toLowerCase().includes(q) ||
                String(d.oldVal || "").toLowerCase().includes(q) ||
                String(d.newVal || "").toLowerCase().includes(q)
              );
            })
          : modeFiltered;

        const chipDefs = [
          { key: "ALL", label: `सभी (${classScoped.length})` },
          { key: "SINGLE_COL", label: `1 कॉलम (${cntSingle})` },
          { key: "MAX_COLS", label: maxDiffCols > 1 ? `अधिकतम कॉलम 2..${maxDiffCols} (${cntMaxCols})` : `अधिकतम कॉलम (${cntMaxCols})` },
          { key: "CLASS_CHANGED", label: `कक्षा बदलाव (${cntClassChg})` },
          { key: "ANY_NAME", label: `नाम/पिता/माता (${cntAnyName})` },
          { key: "STUDENT_NAME", label: `विद्यार्थी नाम (${cntStuName})` },
          { key: "FATHER_NAME", label: `पिता नाम (${cntFatherName})` },
          { key: "MOTHER_NAME", label: `माता नाम (${cntMotherName})` }
        ];

        expandedHtml = `
          <div style="margin-top:8px;padding-top:8px;border-top:1px dashed #fdba74;display:flex;flex-direction:column;gap:8px;">
            <select class="vt-rev-class-sel" style="width:100%;min-height:44px;font-size:12px;font-weight:700;border-radius:8px;border:1px solid #fdba74;padding:6px 8px;background:#fff;color:#0f172a;">
              <option value="">कक्षा अनुसार फ़िल्टर: सभी कक्षाएं (${enriched.length})</option>
              ${classOpts.map((c) => `<option value="${escapeHtml(c.cid)}" ${String(revertClassIdFilter) === String(c.cid) ? "selected" : ""}>${escapeHtml(c.label)} (${c.count})</option>`).join("")}
            </select>
            <div style="display:flex;gap:6px;overflow-x:auto;padding-bottom:2px;">
              ${chipDefs.map((ch) => `
                <button type="button" class="vt-rev-chip" data-mode="${ch.key}" style="min-height:40px;white-space:nowrap;padding:6px 10px;border-radius:999px;font-size:11.5px;font-weight:700;cursor:pointer;border:1.5px solid ${revertFilterMode === ch.key ? "#c2410c" : "#fdba74"};background:${revertFilterMode === ch.key ? "#c2410c" : "#ffffff"};color:${revertFilterMode === ch.key ? "#ffffff" : "#9a3412"};">
                  ${escapeHtml(ch.label)}
                </button>
              `).join("")}
            </div>
            <input type="text" class="vt-rev-search" value="${escapeHtml(revertSearchQuery)}" placeholder="नाम, SR नं., कक्षा या बदला हुआ फ़ील्ड खोजें..." style="width:100%;min-height:42px;border:1px solid #cbd5e1;border-radius:8px;padding:6px 10px;font-size:12px;" />
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <span style="font-size:11px;font-weight:700;color:#9a3412;">कुल ${filteredItems.length} / ${pendingEntries.length} विद्यार्थी दिख रहे हैं</span>
              ${filteredItems.length > 0 && filteredItems.length < pendingEntries.length ? `
                <button type="button" class="btn btn-sm vt-rev-filtered" data-bid="${escapeHtml(b.batchId)}" style="min-height:40px;font-size:11.5px;background:#ea580c;color:#fff;border:none;font-weight:700;">
                  ↩ फ़िल्टर किए Revert (${filteredItems.length})
                </button>
              ` : ""}
            </div>
            <div style="display:flex;flex-direction:column;gap:6px;max-height:280px;overflow-y:auto;">
              ${filteredItems.length === 0 ? `<div style="font-size:11.5px;color:#64748b;padding:8px;">चुने गए फ़िल्टर के अनुसार कोई विद्यार्थी बदलाव नहीं मिला।</div>` : ""}
              ${filteredItems.map((it) => {
                const e = it.entry;
                return `
                  <div style="background:#ffffff;border:1px solid #fed7aa;border-radius:8px;padding:8px;font-size:11.5px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
                      <div style="flex:1;">
                        <strong>${escapeHtml(e.studentName)} (SR: ${escapeHtml(e.admissionNo || "-")})</strong>
                        <div style="font-size:10.5px;color:#9a3412;font-weight:700;margin-top:1px;">
                          कक्षा: ${escapeHtml(it.classLabel)} • ${it.diffs.length} कॉलम बदलाव
                        </div>
                      </div>
                      <button type="button" class="btn btn-sm vt-rev-stu" data-bid="${escapeHtml(b.batchId)}" data-sid="${Number(e.studentId)}" style="min-height:40px;font-size:11px;background:#ea580c;color:#fff;border:none;font-weight:700;">रिवर्ट</button>
                    </div>
                    <div style="color:#475569;margin-top:4px;line-height:1.45;">
                      ${it.diffs.map((d) => `• <strong>${escapeHtml(d.label || d.field)}</strong>: <span style="color:#b91c1c;">${escapeHtml(d.oldVal || "(खाली)")}</span> → <span style="color:#15803d;">${escapeHtml(d.newVal || "(खाली)")}</span>`).join("<br>")}
                    </div>
                  </div>
                `;
              }).join("")}
            </div>
          </div>
        `;
      }

      return `
        <div style="background:#fff7ed;border:1px solid #ea580c;border-radius:10px;padding:10px;margin-top:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <div style="font-size:12.5px;font-weight:800;color:#9a3412;">
              बैच: ${escapeHtml((b.fileNames || []).join(", ") || b.batchId)}
            </div>
            <span class="vt-live-cd" data-end-ms="${Number(b.expiresAtMs || 0)}" data-prefix="शेष: " style="font-size:11px;font-weight:700;background:${b.reverted || pendingEntries.length === 0 ? "#64748b" : "#ea580c"};color:#fff;padding:3px 8px;border-radius:999px;">
              ${b.reverted || pendingEntries.length === 0 ? "रिवर्ट पूर्ण" : `शेष: ${formatCountdown(remMs)}`}
            </span>
          </div>
          <div style="font-size:11.5px;color:#7c2d12;margin-top:4px;">
            कुल अपडेट: ${(b.entries || []).length} • रिवर्ट योग्य: ${pendingEntries.length} • ${escapeHtml(formatDateTime(b.createdAtMs))}
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px;">
            <button type="button" class="btn btn-outline btn-sm vt-rev-toggle" data-bid="${escapeHtml(b.batchId)}" style="min-height:44px;font-size:12px;">
              ${isExp ? "बदलाव छुपाएं" : `सभी बदलाव देखें (${pendingEntries.length})`}
            </button>
            ${!b.reverted && pendingEntries.length > 0 ? `
              <button type="button" class="btn btn-sm vt-rev-batch" data-bid="${escapeHtml(b.batchId)}" style="min-height:44px;font-size:12px;background:#c2410c;color:#fff;border:none;font-weight:700;">
                ↩ पूरा बैच रिवर्ट करें
              </button>
            ` : ""}
          </div>
          ${expandedHtml}
        </div>
      `;
    }).join("");

    revertMount.innerHTML = `
      <div style="background:#fffbeb;border:1.5px solid #d97706;border-radius:12px;padding:12px;">
        <div style="font-weight:800;font-size:13.5px;color:#92400e;">↩ 48 घंटे तक UDISE+ अपडेट रिवर्ट (Admin Only)</div>
        <div style="font-size:11.5px;color:#78350f;margin-top:2px;">गलत अपडेट को 48 घंटे के भीतर कक्षा, कॉलम संख्या या नाम फ़िल्टर से रिवर्ट करें।</div>
        ${cardsHtml}
      </div>
    `;

    revertMount.querySelectorAll(".vt-rev-toggle").forEach((btn) => {
      btn.addEventListener("click", () => {
        const bid = btn.getAttribute("data-bid");
        if (expandedBatchId === bid) {
          expandedBatchId = "";
        } else {
          expandedBatchId = bid;
          revertFilterMode = "ALL";
          revertClassIdFilter = "";
          revertSearchQuery = "";
        }
        renderRevertPanel();
      });
    });
    revertMount.querySelectorAll(".vt-rev-batch").forEach((btn) => {
      btn.addEventListener("click", () => {
        const bid = btn.getAttribute("data-bid");
        const batch = revertBatches.find((x) => x.batchId === bid);
        if (batch) revertBatchOrStudent(batch, null, null);
      });
    });
    revertMount.querySelectorAll(".vt-rev-class-sel").forEach((sel) => {
      sel.addEventListener("change", () => {
        revertClassIdFilter = sel.value || "";
        renderRevertPanel();
      });
    });
    revertMount.querySelectorAll(".vt-rev-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        revertFilterMode = chip.getAttribute("data-mode") || "ALL";
        renderRevertPanel();
      });
    });
    revertMount.querySelectorAll(".vt-rev-search").forEach((inp) => {
      inp.addEventListener("input", () => {
        const caret = inp.selectionStart;
        revertSearchQuery = inp.value;
        renderRevertPanel();
        const nextInp = revertMount.querySelector(".vt-rev-search");
        if (nextInp) {
          nextInp.focus();
          if (caret != null) nextInp.setSelectionRange(caret, caret);
        }
      });
    });
    revertMount.querySelectorAll(".vt-rev-filtered").forEach((btn) => {
      btn.addEventListener("click", () => {
        const bid = btn.getAttribute("data-bid");
        const batch = revertBatches.find((x) => x.batchId === bid);
        if (!batch) return;
        const ids = new Set(Array.from(revertMount.querySelectorAll(".vt-rev-stu")).map((s) => Number(s.getAttribute("data-sid") || 0)).filter((n) => n > 0));
        revertBatchOrStudent(batch, null, ids);
      });
    });
    revertMount.querySelectorAll(".vt-rev-stu").forEach((btn) => {
      btn.addEventListener("click", () => {
        const bid = btn.getAttribute("data-bid");
        const sid = Number(btn.getAttribute("data-sid"));
        const batch = revertBatches.find((x) => x.batchId === bid);
        if (batch && sid > 0) revertBatchOrStudent(batch, sid, null);
      });
    });
  };

  const getVisibleUploads = (now = Date.now()) => {
    return uploads.filter((u) => {
      const upMs = Number(u.uploadedAtMs || 0);
      if (!upMs) return true;
      const age = Math.max(0, now - upMs);
      return isAdminViewer ? age < FILE_ADMIN_RETENTION_MS : age < FILE_VISIBLE_STANDARD_USER_MS;
    });
  };

  const renderProcessingOnly = () => {
    const now = Date.now();
    const visible = getVisibleUploads(now);
    if (visible.length > 0) {
      procMount.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${visible.slice(0, 4).map((u, idx) => {
            const stMeta = getStatusMeta(u.status, u.statusLabel);
            const isDone = String(u.status || "").toUpperCase() === "COMPLETED";
            const upMs = Number(u.uploadedAtMs || 0);
            const minEnd = upMs + Number(u.processMinHours || PROCESS_MIN_HOURS) * 3600000;
            const maxEnd = upMs + Number(u.processMaxHours || PROCESS_MAX_HOURS) * 3600000;
            const stdVisEnd = upMs + FILE_VISIBLE_STANDARD_USER_MS;
            const admRetEnd = upMs + FILE_ADMIN_RETENTION_MS;
            const minMs = Math.max(0, minEnd - now);
            const maxMs = Math.max(0, maxEnd - now);
            const stdRemMs = Math.max(0, stdVisEnd - now);
            const admRemMs = Math.max(0, admRetEnd - now);
            const admDays = Math.floor(admRemMs / 86400000);
            const admHrs = Math.floor((admRemMs % 86400000) / 3600000);
            const total = Number(u.totalCount || 0);
            const proc = Number(u.processedCount || 0);
            const pct = isDone ? 100 : (total > 0 ? Math.min(99, Math.round((proc / total) * 100)) : 0);
            return `
              <div style="background:${stMeta.bg};border:1px solid ${stMeta.border};border-radius:12px;padding:11px;color:${stMeta.color};">
                <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;flex-wrap:wrap;">
                  <div style="font-weight:800;font-size:12.5px;word-break:break-word;flex:1;">
                    फ़ाइल ${idx + 1}: ${escapeHtml(u.fileName || "udise.xlsx")}
                  </div>
                  <span style="font-size:11px;font-weight:800;background:${stMeta.badgeBg};color:${stMeta.badgeColor};padding:3px 8px;border-radius:999px;white-space:nowrap;">
                    ${escapeHtml(stMeta.text)}
                  </span>
                </div>
                ${total > 0 ? `
                  <div style="margin-top:6px;background:rgba(0,0,0,0.08);height:6px;border-radius:999px;overflow:hidden;">
                    <div style="height:100%;width:${pct}%;background:${stMeta.badgeBg};"></div>
                  </div>
                  <div style="font-size:11px;margin-top:3px;font-weight:600;">प्रगति: ${proc} / ${total} (${pct}%)</div>
                ` : ""}
                ${!isDone
                  ? `<div style="font-size:11px;margin-top:5px;font-weight:700;">अनुमानित समय शेष: <span class="vt-live-cd" data-end-ms="${minEnd}">${formatCountdown(minMs)}</span> से <span class="vt-live-cd" data-end-ms="${maxEnd}">${formatCountdown(maxMs)}</span></div>`
                  : `<div style="font-size:11px;margin-top:4px;">अपडेट: ${escapeHtml(formatDateTime(u.statusUpdatedAtMs || u.uploadedAtMs))}</div>`}
                ${upMs > 0 ? `
                  <div style="font-size:10.5px;margin-top:4px;color:#475569;font-weight:600;">
                    ${isAdminViewer
                      ? `Standard User दृश्यता (48h): ${stdRemMs > 0 ? `<span class="vt-live-cd" data-end-ms="${stdVisEnd}">${formatCountdown(stdRemMs)}</span> शेष` : "समाप्त (छुपाया गया)"} • Firebase हटाव: ${admDays}दि ${admHrs}घं शेष`
                      : `फ़ाइल दृश्यता समय (48 घंटे): <span class="vt-live-cd" data-end-ms="${stdVisEnd}">${formatCountdown(stdRemMs)}</span> शेष`}
                  </div>
                ` : ""}
              </div>
            `;
          }).join("")}
        </div>
      `;
    } else {
      procMount.innerHTML = "";
    }

    if (summary && typeof summary === "object") {
      sumMount.innerHTML = `
        <div style="background:#e8f5e9;border:1px solid #2e7d32;border-radius:12px;padding:12px;color:#14532d;">
          <div style="font-weight:800;font-size:13.5px;margin-bottom:4px;color:#1b5e20;">✅ पिछला UDISE+ इम्पोर्ट सारांश (${escapeHtml(summary.sessionName || detectedSession)})</div>
          <div style="font-size:12px;font-weight:700;">कुल पंक्तियाँ: ${Number(summary.totalRows || 0)} • नए जोड़े: ${Number(summary.addedCount || 0)} • अपडेट: ${Number(summary.updatedCount || 0)} • छोड़े गए: ${Number(summary.skippedCount || 0)}</div>
          <div style="font-size:11px;color:#166534;margin-top:4px;">पूर्ण किया: ${escapeHtml(summary.completedBy || "-")} • ${escapeHtml(formatDateTime(summary.completedAtMs))}</div>
          ${summary.errorDetails ? `<div style="font-size:11px;color:#b91c1c;margin-top:4px;white-space:pre-line;">त्रुटि विवरण:\n${escapeHtml(summary.errorDetails)}</div>` : ""}
        </div>
      `;
    } else {
      sumMount.innerHTML = "";
    }
  };

  const renderProcessingAndSummary = () => {
    renderProcessingOnly();
    renderRevertPanel();
  };

  const fetchStatus = async () => {
    const sessKey = sanitizeKey(detectedSession);
    const now = Date.now();
    try {
      const reqs = [
        rtdbGet(dataUrl, `${nodeName}/${sessKey}/udise_uploads`, webApiKey).catch(() => null),
        rtdbGet(dataUrl, `${nodeName}/${sessKey}/udise_import_summary`, webApiKey).catch(() => null)
      ];
      if (isAdminViewer) {
        reqs.push(rtdbGet(dataUrl, `${nodeName}/${sessKey}/udise_revert_batches`, webApiKey).catch(() => null));
        if (classesMap.size === 0) {
          reqs.push(rtdbGet(dataUrl, `${nodeName}/${sessKey}/classes`, webApiKey).catch(() => null));
        }
      }
      const [rawUploads, rawSummary, rawRevert, rawClasses] = await Promise.all(reqs);
      if (rawClasses && typeof rawClasses === "object") {
        const vals = Array.isArray(rawClasses) ? rawClasses : Object.values(rawClasses);
        vals.forEach((c) => {
          if (c && Number(c.id) > 0) {
            const nm = String(c.className || `Class ${c.id}`).trim();
            const sec = String(c.section || "").trim();
            classesMap.set(Number(c.id), sec ? `${nm} (${sec})` : nm);
          }
        });
      }
      const activeUploads = [];
      if (rawUploads && typeof rawUploads === "object") {
        for (const [k, v] of Object.entries(rawUploads)) {
          if (!v || typeof v !== "object") continue;
          const uKey = String(v.uploadKey || k);
          const upMs = Number(v.uploadedAtMs || 0);
          const age = upMs > 0 ? Math.max(0, now - upMs) : 0;
          // Auto-purge from Firebase RTDB after 7 days to free storage
          if (upMs > 0 && age >= FILE_ADMIN_RETENTION_MS) {
            rtdbDelete(dataUrl, `${nodeName}/${sessKey}/udise_uploads/${uKey}`, webApiKey).catch(() => {});
            continue;
          }
          // Hide from Standard User after 48-hour timer completes
          if (!isAdminViewer && upMs > 0 && age >= FILE_VISIBLE_STANDARD_USER_MS) {
            continue;
          }
          activeUploads.push({ uploadKey: uKey, ...v });
        }
      }
      uploads = activeUploads.sort((a, b) => Number(b.uploadedAtMs || 0) - Number(a.uploadedAtMs || 0));
      summary = rawSummary && typeof rawSummary === "object" ? rawSummary : null;
      revertBatches = (isAdminViewer && rawRevert && typeof rawRevert === "object")
        ? Object.entries(rawRevert)
            .map(([k, v]) => (v && typeof v === "object" ? { batchId: v.batchId || k, ...v } : null))
            .filter((b) => b && Number(b.expiresAtMs || 0) > now)
            .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0))
        : [];
      renderProcessingAndSummary();
    } catch (_) {}
  };

  const closeModal = () => {
    if (isBusy) return;
    if (timerId) { clearInterval(timerId); timerId = null; }
    if (refreshTimerId) { clearInterval(refreshTimerId); refreshTimerId = null; }
    overlay.remove();
  };

  overlay.querySelector("#vtUdiseCloseBtn")?.addEventListener("click", closeModal);
  overlay.querySelector("#vtUdiseRefreshBtn")?.addEventListener("click", () => fetchStatus());
  guideToggle?.addEventListener("click", () => {
    showGuide = !showGuide;
    guideImg.style.display = showGuide ? "block" : "none";
    guideToggle.textContent = showGuide ? "चित्र छुपाएं" : "चित्र दिखाएं";
  });

  pickBtn?.addEventListener("click", () => {
    if (!isBusy) fileInp.click();
  });

  fileInp?.addEventListener("change", async () => {
    clearAlerts();
    const files = Array.from(fileInp.files || []);
    if (files.length === 0) return;
    if (files.length > MAX_FILES) {
      showErr(`एक बार में अधिकतम ${MAX_FILES} .xlsx फ़ाइलें ही चुन सकते हैं।`);
      fileInp.value = "";
      return;
    }
    const expectedCode = await ensureProfileSchoolCode();
    const loaded = [];
    for (const f of files) {
      if (!f.name.toLowerCase().endsWith(".xlsx")) {
        showErr(`केवल .xlsx फ़ाइल चुनें: ${f.name}`);
        fileInp.value = "";
        return;
      }
      const codeErr = validateFileSchoolCode(f.name, expectedCode);
      if (codeErr) {
        showErr(codeErr);
        fileInp.value = "";
        selectedFiles = [];
        selListEl.innerHTML = "";
        uploadBtn.disabled = true;
        return;
      }
      if (f.size > MAX_FILE_BYTES) {
        showErr(`फ़ाइल '${f.name}' का आकार ${Math.round(f.size / 1024)}KB है (अधिकतम 250KB अनुमत)।`);
        fileInp.value = "";
        return;
      }
      const buf = await f.arrayBuffer();
      loaded.push({ name: f.name, size: f.size, base64: arrayBufferToBase64(buf) });
    }
    selectedFiles = loaded;
    const autoSess = detectSessionFromText(loaded[0].name, detectedSession);
    if (autoSess && autoSess !== detectedSession) {
      detectedSession = autoSess;
      updateSubHdr();
      fetchStatus();
    }
    selListEl.innerHTML = selectedFiles.map((f) => `• ${escapeHtml(f.name)} (${Math.round(f.size / 1024)} KB)`).join("<br>");
    uploadBtn.disabled = false;
  });

  uploadBtn?.addEventListener("click", async () => {
    if (isBusy || selectedFiles.length === 0) {
      showErr("कृपया पहले कम से कम 1 .xlsx फ़ाइल चुनें।");
      return;
    }
    isBusy = true;
    clearAlerts();
    pickBtn.disabled = true;
    uploadBtn.disabled = true;
    uploadBtn.textContent = "⏳ अपलोड हो रहा है...";
    try {
      const expectedCode = await ensureProfileSchoolCode();
      for (const f of selectedFiles) {
        const codeErr = validateFileSchoolCode(f.name, expectedCode);
        if (codeErr) {
          throw new Error(codeErr);
        }
      }
      const sessKey = sanitizeKey(detectedSession);
      const now = Date.now();
      for (let i = 0; i < selectedFiles.length; i++) {
        const f = selectedFiles[i];
        const uploadKey = `udise_${now}_${i}`;
        await rtdbPut(dataUrl, `${nodeName}/${sessKey}/udise_uploads/${uploadKey}`, {
          uploadKey,
          fileName: f.name,
          sizeBytes: f.size,
          sessionName: detectedSession,
          uploadedBy: session.username || session.displayName || "user",
          uploadedAtMs: now,
          processMinHours: PROCESS_MIN_HOURS,
          processMaxHours: PROCESS_MAX_HOURS,
          status: "UPLOADED",
          statusLabel: "अपलोड पूर्ण • Admin समीक्षा बाकी",
          statusUpdatedAtMs: now,
          processedCount: 0,
          totalCount: 0,
          contentBase64: f.base64
        }, webApiKey);
      }
      const cnt = selectedFiles.length;
      selectedFiles = [];
      selListEl.innerHTML = "";
      fileInp.value = "";
      showOk(`${cnt} फ़ाइलें सफलतापूर्वक अपलोड हुईं! प्रत्येक फ़ाइल का लाइव स्टेटस ऊपर दिखेगा।`);
      showToast("UDISE+ फ़ाइल सफलतापूर्वक अपलोड हो गई ✓");
      await fetchStatus();
    } catch (err) {
      showErr(err?.message || "अपलोड विफल रहा। कृपया पुनः प्रयास करें।");
    } finally {
      isBusy = false;
      pickBtn.disabled = false;
      uploadBtn.disabled = selectedFiles.length === 0;
      uploadBtn.textContent = "☁️ अपलोड करें";
    }
  });

  ensureProfileSchoolCode();
  fetchStatus();
  let lastVisibleCount = -1;
  timerId = setInterval(() => {
    if (!document.body.contains(overlay)) {
      clearInterval(timerId);
      return;
    }
    const now = Date.now();
    const curVisibleCount = getVisibleUploads(now).length;
    if (lastVisibleCount >= 0 && curVisibleCount !== lastVisibleCount) {
      lastVisibleCount = curVisibleCount;
      renderProcessingOnly();
    } else {
      lastVisibleCount = curVisibleCount;
      overlay.querySelectorAll(".vt-live-cd").forEach((el) => {
        const endMs = Number(el.getAttribute("data-end-ms") || 0);
        if (!endMs) return;
        const prefix = el.getAttribute("data-prefix") || "";
        el.textContent = `${prefix}${formatCountdown(Math.max(0, endMs - now))}`;
      });
    }
  }, 1000);
  refreshTimerId = setInterval(() => {
    if (!document.body.contains(overlay)) {
      clearInterval(refreshTimerId);
      return;
    }
    fetchStatus();
  }, 20000);
}
