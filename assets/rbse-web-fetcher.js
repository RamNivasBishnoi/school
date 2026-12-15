// VidyaTrack Web 7-Step RBSE Board Exam Results Auto-Fetcher + Live Preview Engine
// Exact 7-step parity with Android RbseBoardResultFetcher.kt:
//   Step 1: Open https://itsmeramtheboss.github.io/RBSE/ & wait for loading timer
//   Step 2: Select Class 10 / Class 12
//   Step 3: Select Exam Year (e.g. 2026 for 2025-26)
//   Step 4: Select District (first 3 digits of school code e.g. 114)
//   Step 5: Select School (1140252 / 14252 fallback)
//   Step 6: Click Search & collect student rows
//   Step 7: Open each student popup, extract subject-wise marks & ranks, save to Firebase!

import { BOARD_RESULTS_URL, escapeHtml } from "./vidyatrack-core.js";

const RBSE_URL = BOARD_RESULTS_URL || "https://itsmeramtheboss.github.io/RBSE/";

const STEP_LABELS = [
  "1. RBSE पोर्टल खोलना व लोडिंग स्क्रीन प्रतीक्षा",
  "2. कक्षा (Class 10 / Class 12) चुनना",
  "3. परीक्षा वर्ष (Exam Year) चुनना",
  "4. जिला कोड (District Code) चुनना",
  "5. विद्यालय कोड (School Code) चुनना",
  "6. Search क्लिक कर विद्यार्थी सूची पढ़ना",
  "7. प्रत्येक विद्यार्थी के विषयवार अंक व रैंक निकालना"
];

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function normText(s) {
  return String(s || "").replace(/\s+/g, " ").trim();
}

export function extractDistrictCandidates(schoolCode) {
  const digits = String(schoolCode || "").replace(/\D/g, "");
  if (!digits) return [];
  const out = [];
  const add = (v) => { if (v && !out.includes(v)) out.push(v); };
  if (digits.length >= 3) {
    const f3 = digits.slice(0, 3);
    add(f3);
    if (f3.startsWith("1")) add(f3.slice(1));
    add(f3.replace(/^0+/, ""));
  } else {
    add(digits);
  }
  return out;
}

export function extractSchoolCandidates(schoolCode) {
  const digits = String(schoolCode || "").replace(/\D/g, "");
  if (!digits) return [];
  const out = [];
  const add = (v) => { if (v && !out.includes(v)) out.push(v); };
  add(digits);
  if (digits.length === 7) {
    const d3 = digits.slice(0, 3);
    const s4 = digits.slice(3);
    const sd = d3.startsWith("1") ? d3.slice(1) : (d3.replace(/^0+/, "") || d3);
    const ss = s4.replace(/^0+/, "") || s4;
    add(`${sd}${ss}`);
    add(`${d3}${ss}`);
    add(`${sd}${s4}`);
  } else if (digits.length > 4) {
    add(digits.replace(/^0+/, ""));
  }
  return out;
}

function isVisible(win, el) {
  if (!el) return false;
  try {
    const st = win.getComputedStyle(el);
    if (!st || st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity || "1") < 0.05) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 1 && rect.height > 1;
  } catch (_) {
    return false;
  }
}

function hasBlockingOverlay(win, doc) {
  try {
    const els = doc.querySelectorAll('[id*="load" i], [class*="load" i], [id*="spinner" i], [class*="spinner" i], [id*="overlay" i], [class*="overlay" i], [id*="timer" i], [class*="timer" i], [id*="countdown" i], [class*="countdown" i]');
    for (const el of els) {
      if (!isVisible(win, el)) continue;
      const rect = el.getBoundingClientRect();
      const st = win.getComputedStyle(el);
      const isFixed = st.position === "fixed" || st.position === "absolute";
      const big = rect.width >= win.innerWidth * 0.4 && rect.height >= win.innerHeight * 0.3;
      const txt = normText(el.innerText);
      if ((isFixed && big) || (/loading|please wait|fetching|timer|countdown|seconds/i.test(txt) && txt.length < 180)) {
        return true;
      }
    }
  } catch (_) {}
  return false;
}

function getCountdownHint(doc) {
  try {
    const txt = normText(doc.body ? doc.body.innerText : "");
    const m = txt.match(/(?:loading|wait|please\s*wait|लोडिंग|प्रतीक्षा)[^0-9]{0,25}(\d{1,3})\s*(?:s|sec|second|seconds|सेकंड)?/i)
      || txt.match(/(\d{1,3})\s*(?:s|sec|seconds|सेकंड)\s*(?:left|remaining|बचे)?/i);
    return m ? `${m[1]}s` : "";
  } catch (_) {
    return "";
  }
}

function findYearSelect(win, doc) {
  for (const s of doc.querySelectorAll("select")) {
    if (!isVisible(win, s)) continue;
    const idn = `${s.id} ${s.name} ${s.className}`.toLowerCase();
    if (idn.includes("year") || idn.includes("sess")) return s;
    const opts = [...s.options].map((o) => normText(o.text));
    if (opts.filter((t) => /\b20\d{2}\b/.test(t)).length >= 2) return s;
  }
  return null;
}

function findDistrictSelect(win, doc, yearSel) {
  for (const s of doc.querySelectorAll("select")) {
    if (!isVisible(win, s) || s === yearSel) continue;
    const idn = `${s.id} ${s.name} ${s.className}`.toLowerCase();
    if (idn.includes("dist") || idn.includes("jila")) return s;
    const opts = [...s.options].map((o) => normText(o.text));
    if (opts.some((t) => /\b1(?:0[1-9]|[1-4]\d)\b/.test(t) && /(ajmer|jaipur|jalore|jodhpur|barmer|bikaner|kota|udaipur|pali)/i.test(t))) {
      return s;
    }
  }
  return null;
}

function findSchoolSelect(win, doc, yearSel, distSel) {
  for (const s of doc.querySelectorAll("select")) {
    if (!isVisible(win, s) || s === yearSel || s === distSel) continue;
    const idn = `${s.id} ${s.name} ${s.className}`.toLowerCase();
    if (idn.includes("school") || idn.includes("sch") || idn.includes("inst")) return s;
  }
  const rest = [...doc.querySelectorAll("select")].filter((s) => isVisible(win, s) && s !== yearSel && s !== distSel);
  return rest[0] || null;
}

function findClassButton(win, doc, targetClass) {
  const exactRe = targetClass === 12
    ? /^(?:class\s*12|12th|12|xii|sr\.?\s*sec|senior\s*secondary|कक्षा\s*12)$/i
    : /^(?:class\s*10|10th|10|x|sec|secondary|कक्षा\s*10)$/i;
  const looseRe = targetClass === 12
    ? /(?:class\s*12|\b12th\b|\b12\b|senior\s*sec|sr\.?\s*sec)/i
    : /(?:class\s*10|\b10th\b|\b10\b|\bsecondary\b)/i;
  let best = null;
  for (const el of doc.querySelectorAll('button, a, [role="tab"], [role="button"], label, input[type="button"], input[type="radio"]')) {
    if (!isVisible(win, el)) continue;
    const txt = normText(el.innerText || el.value || "");
    if (!txt || txt.length > 42) continue;
    if (exactRe.test(txt)) return el;
    if (!best && looseRe.test(txt)) best = el;
  }
  return best;
}

function isBtnActive(btn) {
  if (!btn) return false;
  const cls = String(btn.className || "").toLowerCase();
  if (cls.includes("active") || cls.includes("selected") || cls.includes("current")) return true;
  if (btn.getAttribute("aria-pressed") === "true" || btn.getAttribute("aria-selected") === "true") return true;
  if (btn.tagName === "INPUT" && btn.checked) return true;
  return false;
}

function findSearchButton(win, doc) {
  for (const b of doc.querySelectorAll('button, input[type="submit"], input[type="button"], a[role="button"]')) {
    if (!isVisible(win, b) || b.disabled) continue;
    const txt = normText(b.innerText || b.value || "");
    if (/search|show\s*result|get\s*result|view\s*result|खोज|परिणाम\s*देखें/i.test(txt)) return b;
  }
  return null;
}

function triggerSelectChange(win, sel, optionIndex) {
  sel.selectedIndex = optionIndex;
  sel.value = sel.options[optionIndex].value;
  sel.dispatchEvent(new win.Event("input", { bubbles: true }));
  sel.dispatchEvent(new win.Event("change", { bubbles: true }));
}

function findOptionByCandidates(sel, candidates, nameHint = "") {
  if (!sel || !sel.options) return -1;
  const opts = [...sel.options];
  for (const cand of candidates) {
    const c = String(cand || "").trim();
    if (!c) continue;
    const exactRe = new RegExp(`(?:^|\\D)${c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:\\D|$)`);
    const idx = opts.findIndex((o, i) => i > 0 && (String(o.value || "").trim() === c || exactRe.test(normText(o.text))));
    if (idx >= 0) return idx;
  }
  if (nameHint) {
    const words = nameHint.toLowerCase().split(/\s+/).filter((w) => w.length >= 4);
    if (words.length >= 2) {
      const idx = opts.findIndex((o, i) => {
        if (i === 0) return false;
        const t = normText(o.text).toLowerCase();
        return words.filter((w) => t.includes(w)).length >= Math.min(2, words.length);
      });
      if (idx >= 0) return idx;
    }
  }
  return -1;
}

function parseDetailModal(doc, fallbackRow, targetClass) {
  const modal = doc.getElementById("detailModal")
    || doc.querySelector('[role="dialog"], .modal.show, .modal.open, [class*="modal" i]');
  const rec = {
    rollNo: fallbackRow.rollNo || "",
    studentName: fallbackRow.studentName || "",
    fatherName: fallbackRow.fatherName || "",
    motherName: fallbackRow.motherName || "",
    dob: "",
    category: "",
    stream: fallbackRow.stream || "",
    obtainedMarks: fallbackRow.obtainedMarks || 0,
    maxMarks: fallbackRow.maxMarks || (targetClass === 12 ? 500 : 600),
    percentage: fallbackRow.percentage || 0,
    percentageText: fallbackRow.percentageText || "",
    division: fallbackRow.division || "",
    resultStatus: fallbackRow.resultStatus || "",
    schoolRank: "",
    centreRank: "",
    streamRank: "",
    districtRank: "",
    stateRank: "",
    globalRank: "",
    subjectsJson: "[]",
    fullDetailsJson: "{}"
  };
  if (!modal) return rec;

  const extraFields = {};
  const subjects = [];
  // Read key-value detail rows
  modal.querySelectorAll(".detail-row, tr").forEach((row) => {
    const cells = row.querySelectorAll("td, th, span, div");
    if (row.classList.contains("detail-row") && cells.length >= 2) {
      const k = normText(cells[0].innerText).replace(/[:\-]+$/, "");
      const v = normText(cells[1].innerText);
      if (k && v) extraFields[k] = v;
    } else if (row.tagName === "TR") {
      const tds = [...row.querySelectorAll("td")].map((td) => normText(td.innerText));
      if (tds.length === 2 && tds[0] && tds[1]) {
        extraFields[tds[0].replace(/[:\-]+$/, "")] = tds[1];
      } else if (tds.length >= 3 && tds[0] && !/^(subject|विषय|total|grand)/i.test(tds[0])) {
        subjects.push({
          subject: tds[0],
          theory: tds[1] || "",
          sessional: tds.length >= 4 ? (tds[2] || "") : "",
          practical: tds.length >= 5 ? (tds[3] || "") : "",
          total: tds[tds.length - 1] || "",
          grade: ""
        });
      }
    }
  });

  for (const [k, v] of Object.entries(extraFields)) {
    const lk = k.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase().replace(/_/g, " ");
    if (!rec.rollNo && /roll/.test(lk)) rec.rollNo = v.replace(/[^0-9A-Za-z]/g, "");
    else if (!rec.fatherName && /father|पिता/.test(lk)) rec.fatherName = v;
    else if (!rec.motherName && /mother|माता/.test(lk)) rec.motherName = v;
    else if (!rec.dob && /dob|birth|जन्म/.test(lk)) rec.dob = v;
    else if (!rec.category && /category|caste|वर्ग/.test(lk)) rec.category = v;
    else if (!rec.stream && /stream|faculty|संकाय/.test(lk) && !/rank/.test(lk)) rec.stream = v;
    else if (/school\s*rank/.test(lk)) rec.schoolRank = v;
    else if (/cent(?:re|er)\s*rank/.test(lk)) rec.centreRank = v;
    else if (/stream\s*rank/.test(lk)) rec.streamRank = v;
    else if (/district\s*rank/.test(lk)) rec.districtRank = v;
    else if (/state\s*rank/.test(lk)) rec.stateRank = v;
    else if (/global\s*rank|rajasthan\s*rank/.test(lk)) rec.globalRank = v;
    else if (/division|श्रेणी/.test(lk) && !rec.division) rec.division = v;
    else if (/result|status|परिणाम/.test(lk) && !rec.resultStatus) rec.resultStatus = v;
    else if (/percent|%/.test(lk) && !rec.percentage) {
      const num = parseFloat(v.replace(/[^0-9.]/g, ""));
      if (Number.isFinite(num)) { rec.percentage = num; rec.percentageText = `${num.toFixed(2)}%`; }
    } else if (/(?:grand\s*total|obtained|total\s*marks)/.test(lk) && !rec.obtainedMarks) {
      const m = v.match(/(\d+(?:\.\d+)?)\s*(?:\/\s*(\d+(?:\.\d+)?))?/);
      if (m) {
        rec.obtainedMarks = parseFloat(m[1]) || 0;
        if (m[2]) rec.maxMarks = parseFloat(m[2]) || rec.maxMarks;
      }
    }
  }

  if (subjects.length > 0) rec.subjectsJson = JSON.stringify(subjects);
  if (Object.keys(extraFields).length > 0) rec.fullDetailsJson = JSON.stringify({ extraFields });
  return rec;
}

function closeDetailModal(win, doc) {
  try {
    if (typeof win.closeModal === "function") win.closeModal();
    const dm = doc.getElementById("detailModal");
    if (dm) { dm.style.display = "none"; dm.classList.remove("show", "active", "open"); }
    const closeBtn = doc.querySelector('#detailModal .close, #detailModal button[aria-label*="close" i], .modal.show .close');
    if (closeBtn) closeBtn.click();
  } catch (_) {}
}

export function openRbse7StepFetcherModal({
  session,
  className, // "Class 10" | "Class 12"
  sessionName, // e.g. "2025-2026"
  examYear, // e.g. "2026"
  onSaveRecords
}) {
  let cancelled = false;
  const targetClass = String(className).includes("12") ? 12 : 10;
  const distCandidates = extractDistrictCandidates(session?.schoolCodeNumber || "");
  const schoolCandidates = extractSchoolCandidates(session?.schoolCodeNumber || "");

  let overlay = document.getElementById("vtRbse7StepOverlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "vtRbse7StepOverlay";
    overlay.style.cssText = "position:fixed;inset:0;z-index:9980;background:rgba(15,23,42,0.68);backdrop-filter:blur(3px);display:none;align-items:center;justify-content:center;padding:12px;";
    document.body.appendChild(overlay);
  }

  overlay.innerHTML = `
    <div style="width:min(820px,96vw);max-height:92vh;background:#ffffff;color:#0f172a;border-radius:18px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 24px 64px rgba(15,23,42,0.4);border:1px solid #cbd5e1;" role="dialog" aria-modal="true">
      <div style="padding:13px 16px;background:linear-gradient(135deg,#0f3d7a,#1d4ed8);color:#ffffff;display:flex;align-items:center;justify-content:space-between;gap:10px;">
        <div>
          <div style="font-size:15.5px;font-weight:800;">🚀 7-Step RBSE Board Results Auto-Fetch</div>
          <div style="font-size:12px;opacity:0.92;">${escapeHtml(className)} • सत्र ${escapeHtml(sessionName)} (परीक्षा ${escapeHtml(examYear)}) • कोड: ${escapeHtml(session?.schoolCodeNumber || "-")}</div>
        </div>
        <button type="button" id="rbse7CloseBtn" style="background:rgba(255,255,255,0.2);color:#fff;border:none;border-radius:8px;padding:6px 12px;font-weight:800;cursor:pointer;">✕ रद्द करें</button>
      </div>
      <div style="padding:14px 16px;overflow-y:auto;flex:1 1 auto;">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
          <div id="rbse7CurrentTitle" style="font-weight:800;font-size:14px;color:#1e3a8a;">Step 1/7: RBSE पोर्टल लोड हो रहा है...</div>
          <div style="display:flex;gap:6px;align-items:center;">
            <span id="rbse7DetailBadge" style="font-size:11.5px;font-weight:800;padding:3px 9px;border-radius:999px;background:#e0f2fe;color:#075985;">प्रतीक्षा...</span>
            <button type="button" id="rbse7TogglePreviewBtn" class="btn btn-outline btn-sm" style="font-size:11.5px;padding:4px 10px;">👁️ Live Preview छिपाएं</button>
          </div>
        </div>
        <div style="height:8px;border-radius:999px;background:#e2e8f0;overflow:hidden;margin-bottom:12px;">
          <div id="rbse7ProgressBar" style="height:100%;width:10%;background:linear-gradient(90deg,#1d4ed8,#0d9488);transition:width 0.3s ease;"></div>
        </div>
        <div id="rbse7StepsList" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:6px;margin-bottom:12px;">
          ${STEP_LABELS.map((lbl, idx) => `
            <div id="rbse7StepItem_${idx + 1}" style="font-size:11.5px;padding:6px 9px;border-radius:8px;border:1px solid #e2e8f0;background:#f8fafc;color:#475569;font-weight:700;">
              ⏳ ${escapeHtml(lbl)}
            </div>
          `).join("")}
        </div>
        <div id="rbse7FallbackBox" style="display:none;background:#fef3c7;border:1.5px solid #f59e0b;border-radius:12px;padding:12px;margin-bottom:12px;font-size:12.5px;color:#78350f;line-height:1.5;"></div>
        <div id="rbse7PreviewWrap" style="border:1.5px solid #93c5fd;border-radius:12px;overflow:hidden;background:#f8fafc;">
          <div style="padding:6px 10px;background:#eff6ff;border-bottom:1px solid #bfdbfe;font-size:11.5px;font-weight:800;color:#1e40af;display:flex;justify-content:space-between;align-items:center;">
            <span>📺 Live RBSE Portal Preview (${escapeHtml(RBSE_URL)})</span>
            <a href="${escapeHtml(RBSE_URL)}" target="_blank" rel="noopener" style="color:#1d4ed8;text-decoration:underline;">नई टैब में खोलें ↗</a>
          </div>
          <iframe id="rbse7LiveIframe" src="${escapeHtml(RBSE_URL)}" title="RBSE Live Preview" style="width:100%;height:340px;border:0;display:block;background:#fff;"></iframe>
        </div>
      </div>
    </div>
  `;
  overlay.style.display = "flex";

  const closeModal = () => {
    cancelled = true;
    overlay.style.display = "none";
    const ifr = overlay.querySelector("#rbse7LiveIframe");
    if (ifr) ifr.src = "about:blank";
  };
  overlay.querySelector("#rbse7CloseBtn")?.addEventListener("click", closeModal);

  let previewVisible = true;
  overlay.querySelector("#rbse7TogglePreviewBtn")?.addEventListener("click", (e) => {
    previewVisible = !previewVisible;
    const wrap = overlay.querySelector("#rbse7PreviewWrap");
    if (wrap) wrap.style.display = previewVisible ? "block" : "none";
    e.currentTarget.textContent = previewVisible ? "👁️ Live Preview छिपाएं" : "👁️ Live Preview दिखाएं";
  });

  const setStepState = (stepNo, detailText = "", isDoneAll = false) => {
    const titleEl = overlay.querySelector("#rbse7CurrentTitle");
    const badgeEl = overlay.querySelector("#rbse7DetailBadge");
    const barEl = overlay.querySelector("#rbse7ProgressBar");
    if (titleEl) titleEl.textContent = isDoneAll ? "✅ सभी 7 चरण सफलतापूर्वक पूर्ण!" : `Step ${stepNo}/7: ${STEP_LABELS[stepNo - 1] || ""}`;
    if (badgeEl) badgeEl.textContent = detailText || `Step ${stepNo}/7`;
    if (barEl) barEl.style.width = `${isDoneAll ? 100 : Math.min(98, Math.round((stepNo / 7) * 100))}%`;
    for (let i = 1; i <= 7; i++) {
      const item = overlay.querySelector(`#rbse7StepItem_${i}`);
      if (!item) continue;
      if (isDoneAll || i < stepNo) {
        item.style.background = "#dcfce7";
        item.style.borderColor = "#86efac";
        item.style.color = "#14532d";
        item.textContent = `✅ ${STEP_LABELS[i - 1]}`;
      } else if (i === stepNo) {
        item.style.background = "#dbeafe";
        item.style.borderColor = "#3b82f6";
        item.style.color = "#1e3a8a";
        item.textContent = `🔄 ${STEP_LABELS[i - 1]}`;
      } else {
        item.style.background = "#f8fafc";
        item.style.borderColor = "#e2e8f0";
        item.style.color = "#64748b";
        item.textContent = `⏳ ${STEP_LABELS[i - 1]}`;
      }
    }
  };

  const showCrossOriginNotice = (reasonMsg) => {
    const fb = overlay.querySelector("#rbse7FallbackBox");
    if (!fb) return;
    fb.style.display = "block";
    fb.innerHTML = `
      <strong>ℹ️ ब्राउज़र सुरक्षा सूचना:</strong> ${escapeHtml(reasonMsg)}<br>
      नीचे Live Preview में RBSE पोर्टल खुला है — यदि आप <code>https://itsmeramtheboss.github.io/vidyatrack/</code> पर पोर्टल खोलते हैं तो सभी 7 चरण 100% स्वतः चलेंगे। अन्यथा आप Android ऐप के Board Results से 1 क्लिक में फ़ेच कर सकते हैं या JSON/CSV इम्पोर्ट का उपयोग कर सकते हैं।
    `;
  };

  const iframe = overlay.querySelector("#rbse7LiveIframe");

  const runAutomation = async () => {
    try {
      setStepState(1, "पोर्टल लोड हो रहा है...");
      let win, doc;
      try {
        win = iframe.contentWindow;
        doc = iframe.contentDocument;
        // Trigger security check cleanly
        void doc.body;
      } catch (_) {
        showCrossOriginNotice("यह पेज अलग डोमेन पर खुला होने के कारण ब्राउज़र iframe ऑटो-स्क्रिप्ट को रोक रहा है।");
        return;
      }

      const waitForPortalReady = async (stepNo, maxMs = 75000) => {
        const start = Date.now();
        while (Date.now() - start < maxMs) {
          if (cancelled) throw new Error("CANCELLED");
          const blocking = hasBlockingOverlay(win, doc);
          const cd = getCountdownHint(doc);
          const yr = findYearSelect(win, doc);
          const cb = findClassButton(win, doc, targetClass) || findClassButton(win, doc, 10);
          const ds = findDistrictSelect(win, doc, yr);
          if (!blocking && (yr || cb || ds)) {
            await sleep(700);
            if (!hasBlockingOverlay(win, doc)) return;
          }
          const sec = Math.floor((Date.now() - start) / 1000);
          setStepState(stepNo, cd ? `लोडिंग शेष: ${cd}` : `प्रतीक्षा: ${sec}s...`);
          await sleep(900);
        }
      };

      // STEP 1: Wait for portal loading screen
      await waitForPortalReady(1, 75000);

      // STEP 2: Select Class 10 / 12
      setStepState(2, `${className} चुना जा रहा है...`);
      const clsBtn = findClassButton(win, doc, targetClass);
      if (clsBtn && !isBtnActive(clsBtn)) {
        clsBtn.click();
        await sleep(1200);
        await waitForPortalReady(2, 70000);
      }

      // STEP 3: Select Exam Year
      setStepState(3, `वर्ष ${examYear} चुना जा रहा है...`);
      const yrSel = findYearSelect(win, doc);
      if (yrSel) {
        const yrIdx = [...yrSel.options].findIndex((o) => normText(o.text).includes(String(examYear)) || String(o.value).includes(String(examYear)));
        if (yrIdx >= 0 && yrSel.selectedIndex !== yrIdx) {
          triggerSelectChange(win, yrSel, yrIdx);
          await sleep(1200);
          await waitForPortalReady(3, 70000);
        }
      }

      // STEP 4: Select District (first 3 digits of school code)
      setStepState(4, `जिला कोड (${distCandidates.join("/") || "-"}) चुना जा रहा है...`);
      const distSel = findDistrictSelect(win, doc, findYearSelect(win, doc));
      if (!distSel) throw new Error("RBSE पोर्टल में District ड्रॉपडाउन नहीं मिला।");
      const distIdx = findOptionByCandidates(distSel, distCandidates);
      if (distIdx < 0) throw new Error(`जिला कोड (${distCandidates.join("/")}) RBSE सूची में नहीं मिला।`);
      triggerSelectChange(win, distSel, distIdx);
      await sleep(1400);

      // STEP 5: Select School
      setStepState(5, `स्कूल कोड (${schoolCandidates.join("/") || "-"}) चुना जा रहा है...`);
      let schSel = null;
      for (let tries = 0; tries < 18; tries++) {
        if (cancelled) throw new Error("CANCELLED");
        schSel = findSchoolSelect(win, doc, findYearSelect(win, doc), distSel);
        if (schSel && schSel.options.length > 1) break;
        await sleep(500);
      }
      if (!schSel) throw new Error("RBSE पोर्टल में School ड्रॉपडाउन नहीं मिला।");
      const schIdx = findOptionByCandidates(schSel, schoolCandidates, session?.schoolName || "");
      if (schIdx < 0) throw new Error(`विद्यालय कोड (${schoolCandidates.join("/")}) इस जिले की RBSE सूची में नहीं मिला।`);
      triggerSelectChange(win, schSel, schIdx);
      await sleep(800);

      // STEP 6: Click Search & collect student rows
      setStepState(6, "Search क्लिक कर विद्यार्थी सूची पढ़ी जा रही है...");
      const searchBtn = findSearchButton(win, doc);
      if (searchBtn) searchBtn.click();

      let rows = [];
      for (let wait = 0; wait < 24; wait++) {
        if (cancelled) throw new Error("CANCELLED");
        const tables = [...doc.querySelectorAll("table")].filter((t) => isVisible(win, t) && !t.closest('[id*="modal" i], [class*="modal" i]'));
        for (const tbl of tables) {
          const trs = [...tbl.querySelectorAll("tbody tr, tr")].filter((tr) => {
            const tds = tr.querySelectorAll("td");
            if (tds.length < 2) return false;
            const txt = normText(tr.innerText);
            return txt.length >= 4 && !/^(s\.?\s*no|sr\.?\s*no|roll\s*no|student\s*name)/i.test(txt);
          });
          if (trs.length > rows.length) rows = trs;
        }
        if (rows.length > 0) break;
        await sleep(600);
      }
      if (rows.length === 0) throw new Error(`${className} (${examYear}) के लिए इस विद्यालय का कोई विद्यार्थी रिकॉर्ड नहीं मिला।`);

      // STEP 7: Open each student popup & read full subject-wise marks
      const extracted = [];
      for (let i = 0; i < rows.length; i++) {
        if (cancelled) throw new Error("CANCELLED");
        setStepState(7, `विद्यार्थी ${i + 1} / ${rows.length} पढ़ा जा रहा है...`);
        const tr = rows[i];
        const tds = [...tr.querySelectorAll("td")].map((td) => normText(td.innerText));
        const rollMatch = normText(tr.innerText).match(/\b\d{6,9}\b/);
        const fallback = {
          rollNo: rollMatch ? rollMatch[0] : (tds[1] || tds[0] || ""),
          studentName: tds.find((c) => /[A-Za-z]{3,}/.test(c) && !/^(PASS|FAIL|FIRST|SECOND|THIRD|SCIENCE|ARTS|COMMERCE)/i.test(c)) || tds[2] || "",
          fatherName: "",
          motherName: "",
          stream: "",
          obtainedMarks: 0,
          maxMarks: targetClass === 12 ? 500 : 600,
          percentage: 0,
          percentageText: "",
          division: "",
          resultStatus: ""
        };
        const pctCell = tds.find((c) => /\d+(?:\.\d+)?\s*%/.test(c));
        if (pctCell) {
          const num = parseFloat(pctCell.replace(/[^0-9.]/g, ""));
          if (Number.isFinite(num)) { fallback.percentage = num; fallback.percentageText = `${num.toFixed(2)}%`; }
        }

        try {
          const clickTarget = tr.querySelector("a, button, [onclick]") || tr;
          clickTarget.click();
          await sleep(320);
          const fullRec = parseDetailModal(doc, fallback, targetClass);
          extracted.push(fullRec);
          closeDetailModal(win, doc);
          await sleep(160);
        } catch (_) {
          extracted.push(fallback);
        }
      }

      if (extracted.length === 0) throw new Error("कोई परिणाम रिकॉर्ड पार्स नहीं हो सका।");
      setStepState(7, `क्लाउड में ${extracted.length} रिकॉर्ड सेव हो रहे हैं...`);
      if (typeof onSaveRecords === "function") {
        await onSaveRecords(extracted);
      }
      setStepState(7, `✅ ${extracted.length} विद्यार्थी सफलतापूर्वक सेव!`, true);
      await sleep(1300);
      closeModal();
    } catch (err) {
      if (String(err?.message || "") === "CANCELLED") return;
      showCrossOriginNotice(err?.message || "RBSE ऑटो-फ़ेच के दौरान त्रुटि आई।");
    }
  };

  iframe.addEventListener("load", () => {
    if (!cancelled) runAutomation();
  }, { once: true });
}
