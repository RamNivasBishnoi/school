// Standard-User UDISE+ Excel Upload & Status Tracking Modal (Exact Android Standard-User Parity)
// Strictly NO Admin features (no XLSX parsing, no column mapping, no UD- delete, no roll-number class reassignment).

import { PRIMARY_RTDB_URL } from "./firebase-config.js";
import { rtdbGet, rtdbPut, escapeHtml, showToast } from "./vidyatrack-core.js";

const MAX_FILES = 2;
const MAX_FILE_BYTES = 250 * 1024; // 250 KB
const PROCESS_MIN_HOURS = 18;
const PROCESS_MAX_HOURS = 36;
const SESSION_RE = /(\d{4}-\d{2,4})/;

function sanitizeKey(raw) {
  return String(raw || "active_session").trim().replace(/[.#$\[\]\/]/g, "_");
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
  let detectedSession = detectSessionFromText(session.activeSessionName || "", session.activeSessionName || "2026-27");
  let profileSchoolCode = String(session.schoolCode || "").trim();
  let selectedFiles = [];
  let showGuide = true;
  let isBusy = false;
  let uploads = [];
  let summary = null;
  let timerId = null;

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
    <div class="modal-box" style="max-width:600px;width:95%;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;border-radius:16px;">
      <div class="modal-header" style="background:var(--primary,#1565c0);color:#ffffff;padding:12px 16px;">
        <div>
          <h3 style="margin:0;color:#ffffff;font-size:15.5px;">📄 UDISE+ विद्यार्थी डेटा अपलोड</h3>
          <div id="vtUdiseSubHdr" style="font-size:11.5px;opacity:0.92;margin-top:2px;">सत्र: ${escapeHtml(detectedSession)} • अधिकतम 2 फ़ाइलें (250KB प्रति फ़ाइल)</div>
        </div>
        <div style="display:flex;gap:6px;align-items:center;">
          <button type="button" class="btn btn-sm" id="vtUdiseRefreshBtn" style="min-height:40px;background:rgba(255,255,255,0.18);color:#fff;border:1px solid rgba(255,255,255,0.35);">↻</button>
          <button type="button" class="btn btn-sm" id="vtUdiseCloseBtn" style="min-height:40px;background:rgba(255,255,255,0.18);color:#fff;border:1px solid rgba(255,255,255,0.35);">✕</button>
        </div>
      </div>
      <div class="modal-body" style="overflow-y:auto;display:flex;flex-direction:column;gap:12px;padding:14px;">
        <div id="vtUdiseErr" class="alert-box alert-danger" style="display:none;margin:0;font-size:12.5px;"></div>
        <div id="vtUdiseOk" class="alert-box alert-success" style="display:none;margin:0;font-size:12.5px;"></div>
        <div id="vtUdiseProcessingMount"></div>
        <div id="vtUdiseSummaryMount"></div>

        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
            <strong style="font-size:13.5px;color:#1565c0;">UDISE+ से Excel डाउनलोड करने के चरण</strong>
            <button type="button" class="btn btn-soft btn-sm" id="vtUdiseToggleGuideBtn" style="min-height:36px;font-size:12px;">चित्र छुपाएं</button>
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
            <button type="button" class="btn btn-outline btn-sm" id="vtUdisePickBtn" style="flex:1;min-height:46px;font-weight:700;">📁 .xlsx चुनें</button>
            <button type="button" class="btn btn-primary btn-sm" id="vtUdiseUploadBtn" disabled style="flex:1;min-height:46px;font-weight:700;">☁️ अपलोड करें</button>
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

  const renderProcessingAndSummary = () => {
    const now = Date.now();
    const activeProc = uploads.find((u) => String(u.status || "").toUpperCase() === "PROCESSING");
    if (activeProc) {
      const minMs = Math.max(0, Number(activeProc.uploadedAtMs || 0) + Number(activeProc.processMinHours || PROCESS_MIN_HOURS) * 3600000 - now);
      const maxMs = Math.max(0, Number(activeProc.uploadedAtMs || 0) + Number(activeProc.processMaxHours || PROCESS_MAX_HOURS) * 3600000 - now);
      procMount.innerHTML = `
        <div style="background:#fff8e1;border:1px solid #f59e0b;border-radius:12px;padding:12px;color:#78350f;">
          <div style="font-weight:800;font-size:13.5px;margin-bottom:4px;">⏳ डेटा अंडर प्रोसेस (Data Under Process)</div>
          <div style="font-size:12px;line-height:1.5;">आपकी फ़ाइल '<strong>${escapeHtml(activeProc.fileName || "udise.xlsx")}</strong>' सफलतापूर्वक प्राप्त हो गई है। डेटा सत्यापन व इम्पोर्ट में आमतौर पर 18 से 36 घंटे लगते हैं।</div>
          <div style="font-size:12.5px;font-weight:800;color:#92400e;margin-top:6px;">अनुमानित समय शेष: ${formatCountdown(minMs)} से ${formatCountdown(maxMs)}</div>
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

  const fetchStatus = async () => {
    const sessKey = sanitizeKey(detectedSession);
    try {
      const [rawUploads, rawSummary] = await Promise.all([
        rtdbGet(dataUrl, `${nodeName}/${sessKey}/udise_uploads`, webApiKey).catch(() => null),
        rtdbGet(dataUrl, `${nodeName}/${sessKey}/udise_import_summary`, webApiKey).catch(() => null)
      ]);
      uploads = rawUploads && typeof rawUploads === "object"
        ? Object.entries(rawUploads)
            .map(([k, v]) => (v && typeof v === "object" ? { uploadKey: k, ...v } : null))
            .filter(Boolean)
            .sort((a, b) => Number(b.uploadedAtMs || 0) - Number(a.uploadedAtMs || 0))
        : [];
      summary = rawSummary && typeof rawSummary === "object" ? rawSummary : null;
      renderProcessingAndSummary();
    } catch (_) {}
  };

  const closeModal = () => {
    if (isBusy) return;
    if (timerId) { clearInterval(timerId); timerId = null; }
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
          status: "PROCESSING",
          contentBase64: f.base64
        }, webApiKey);
      }
      const cnt = selectedFiles.length;
      selectedFiles = [];
      selListEl.innerHTML = "";
      fileInp.value = "";
      showOk(`${cnt} फ़ाइलें सफलतापूर्वक अपलोड हुईं! प्रोसेसिंग समय: 18–36 घंटे।`);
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
  timerId = setInterval(() => {
    if (!document.body.contains(overlay)) {
      clearInterval(timerId);
      return;
    }
    if (uploads.some((u) => String(u.status || "").toUpperCase() === "PROCESSING")) {
      renderProcessingAndSummary();
    }
  }, 1000);
}
