import { escapeHtml, showToast, logWebActivity, getWebPortalLink } from "./vidyatrack-core.js";

/**
 * Shared Web implementation of Android's "परीक्षा अंक सूची डिज़ाइनर व एडिट"
 * (ExamMarksListDesignerDialog + PdfGenerator.generateExamMarksListPdf).
 * Used in:
 *  - docs/classes.html (Standard User 3-dot class menu)
 *  - docs/exams.html   (Teacher Login Marks Entry setup when a class is selected)
 */

function isFirstTest(l) {
  return /\b(first|1st|ist)\b/.test(l) || l.includes("प्रथम") || /\but[\s-]*1\b/.test(l);
}
function isSecondTest(l) {
  return /\b(second|2nd|iind)\b/.test(l) || l.includes("द्वितीय") || /\but[\s-]*2\b/.test(l);
}
function isHalfYearly(l) {
  return /\b(half[\s-]*yearly|hy|mid[\s-]*term)\b/.test(l) || l.includes("half") || l.includes("अर्ध") || l.includes("अर्द्ध");
}
function isThirdTest(l) {
  return /\b(third|3rd|iiird)\b/.test(l) || l.includes("तृतीय") || /\but[\s-]*3\b/.test(l);
}
function isAnnual(l) {
  return (l.includes("annual") || l.includes("yearly") || l.includes("final") || l.includes("वार्षिक")) &&
    !isHalfYearly(l) &&
    !l.includes("pre") &&
    !l.includes("प्री");
}
function classifyExamBucket(name) {
  const l = String(name || "").trim().toLowerCase();
  if (!l) return null;
  // Always test Half-Yearly before Annual so "Half Yearly" / "अर्धवार्षिक" never matches Annual.
  if (isHalfYearly(l)) return "HY";
  if (isFirstTest(l)) return "TEST1";
  if (isSecondTest(l)) return "TEST2";
  if (isThirdTest(l)) return "TEST3";
  if (isAnnual(l)) return "ANNUAL";
  return null;
}

function extractClassNumber(cls) {
  const raw = String(cls?.className || cls?.displayName || "").trim().toLowerCase();
  const numMatch = raw.match(/\d+/);
  if (numMatch) return Number(numMatch[0]);
  const map = {
    first: 1, one: 1, i: 1,
    second: 2, two: 2, ii: 2,
    third: 3, three: 3, iii: 3,
    fourth: 4, four: 4, iv: 4,
    fifth: 5, five: 5, v: 5,
    sixth: 6, six: 6, vi: 6,
    seventh: 7, seven: 7, vii: 7,
    eighth: 8, eight: 8, viii: 8,
    ninth: 9, nine: 9, ix: 9,
    tenth: 10, ten: 10, x: 10,
    eleventh: 11, eleven: 11, xi: 11,
    twelfth: 12, twelve: 12, xii: 12
  };
  for (const [k, v] of Object.entries(map)) {
    if (new RegExp(`\\b${k}\\b`).test(raw)) return v;
  }
  return 0;
}

export function getClassDisplayLabel(cls) {
  if (!cls) return "";
  const base = String(cls.className || `Class ${cls.id}`).trim();
  const sec = cls.section ? ` (${cls.section})` : "";
  const st = cls.stream && cls.stream !== "General" ? ` • ${cls.stream}` : "";
  return `${base}${sec}${st}`;
}

function resolveInitialColumnLabels(cls, examDefinitions = [], classExams = []) {
  const classNum = extractClassNumber(cls);
  const classDigit = classNum > 0 ? String(classNum) : "";
  const classNameLower = String(cls?.className || "").trim().toLowerCase();
  const applicable = [];

  (classExams || []).forEach((ex) => {
    const nm = String(ex?.examName || "").trim();
    if (nm) applicable.push(nm);
  });

  (examDefinitions || []).forEach((def) => {
    const nm = String(def?.examName || "").trim();
    if (!nm) return;
    const rawTargets = String(def?.targetClassesJson || def?.targetClasses || "").trim();
    let matches = true;
    if (rawTargets) {
      const tokens = rawTargets.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
      matches = (classDigit && tokens.includes(classDigit)) ||
        (classNum > 0 && tokens.includes(String(classNum))) ||
        tokens.includes(classNameLower);
    }
    if (!matches) return;
    const lower = nm.toLowerCase();
    const isTerm = isFirstTest(lower) || isSecondTest(lower) || isThirdTest(lower);
    if (classNum >= 0 && classNum <= 2 && isTerm && !rawTargets) return;
    applicable.push(nm);
  });

  if (applicable.length === 0) {
    return classNum >= 0 && classNum <= 2
      ? ["", "", "HY", "", "Annual"]
      : ["Ist", "IInd", "HY", "IIIrd", "Annual"];
  }

  let has1 = false, has2 = false, hasHy = false, has3 = false, hasAnn = false;
  applicable.forEach((raw) => {
    const l = raw.toLowerCase();
    if (isFirstTest(l) || l.includes("प्रथम मूल्यांकन")) has1 = true;
    else if (isSecondTest(l) || l.includes("द्वितीय मूल्यांकन")) has2 = true;
    else if (isHalfYearly(l)) hasHy = true;
    else if (isThirdTest(l) || l.includes("तृतीय मूल्यांकन")) has3 = true;
    else if (isAnnual(l)) hasAnn = true;
  });

  return [
    has1 ? "Ist" : "",
    has2 ? "IInd" : "",
    hasHy ? "HY" : "",
    has3 ? "IIIrd" : "",
    hasAnn ? "Annual" : ""
  ];
}

function isExamTitleMatch(colTitle, examName) {
  const clean = String(colTitle || "").trim().toLowerCase();
  const dn = String(examName || "").trim().toLowerCase();
  if (!clean || !dn) return false;
  if (dn === clean) return true;
  const colBucket = classifyExamBucket(clean);
  const dnBucket = classifyExamBucket(dn);
  // Strict canonical bucket matching: never allow substring overlap across distinct exams
  // (e.g. "Half Yearly" / "अर्धवार्षिक" must NEVER match "Annual" / "वार्षिक").
  if (colBucket || dnBucket) {
    return colBucket !== null && colBucket === dnBucket;
  }
  return false;
}

function matchExamForColTitle(colTitle, examsList = [], examDefinitions = [], classId = 0, subjectId = 0) {
  const clean = String(colTitle || "").trim().toLowerCase();
  if (!clean) return null;
  if (subjectId > 0) {
    const exactEx = (examsList || []).find(
      (e) => Number(e.classId) === Number(classId) &&
        Number(e.subjectId) === Number(subjectId) &&
        isExamTitleMatch(clean, e.examName)
    );
    if (exactEx) return exactEx;
  }
  const classWideEx = (examsList || []).find(
    (e) => Number(e.classId) === Number(classId) &&
      (!e.subjectId || Number(e.subjectId) === 0 || Number(e.subjectId) === Number(subjectId)) &&
      isExamTitleMatch(clean, e.examName)
  );
  if (classWideEx) return classWideEx;
  return (examDefinitions || []).find((d) => isExamTitleMatch(clean, d.examName)) || null;
}

function resolveAutoMaxForCol(colTitle, classId, subjectObj, examsList = [], examDefinitions = []) {
  if (!colTitle || !subjectObj) return "";
  const match = matchExamForColTitle(colTitle, examsList, examDefinitions, classId, Number(subjectObj.id));
  const rawMax = match?.maxMarks ?? match?.defaultMaxMarks ?? "";
  if (rawMax === "" || rawMax == null) return "";
  const n = Number(rawMax);
  if (!Number.isFinite(n) || n <= 0) return "";
  return n % 1 === 0 ? String(Math.round(n)) : n.toFixed(1);
}

function resolveStudentMarkForCol(studentId, subjectId, colTitle, classId, examsList = [], examDefinitions = [], allMarks = []) {
  if (!subjectId || !colTitle) return "";
  const cid = Number(classId || 0);
  const sid = Number(subjectId || 0);
  // Only match actual saved exam records for this class and subject (or class-wide exams with no subjectId).
  // Never fall back to unrelated exams or another subject's marks.
  const exactSubjectExamIds = new Set(
    (examsList || [])
      .filter((e) => Number(e.classId) === cid && Number(e.subjectId) === sid && isExamTitleMatch(colTitle, e.examName))
      .map((e) => Number(e.id || 0))
      .filter((id) => id > 0)
  );
  const candidateExamIds = exactSubjectExamIds.size > 0
    ? exactSubjectExamIds
    : new Set(
        (examsList || [])
          .filter((e) => Number(e.classId) === cid && (!e.subjectId || Number(e.subjectId) === 0) && isExamTitleMatch(colTitle, e.examName))
          .map((e) => Number(e.id || 0))
          .filter((id) => id > 0)
      );
  if (candidateExamIds.size === 0) return "";
  const m = (allMarks || []).find(
    (rec) => Number(rec.studentId) === Number(studentId) &&
      Number(rec.subjectId) === sid &&
      candidateExamIds.has(Number(rec.examId))
  );
  if (!m) return "";
  if (m.isAbsent) return "Ab";
  if (m.marksObtained === undefined || m.marksObtained === null || String(m.marksObtained).trim() === "") return "";
  const val = Number(m.marksObtained);
  if (!Number.isFinite(val)) return "";
  return val % 1 === 0 ? String(Math.round(val)) : String(val);
}

function formatNumVal(v) {
  return v % 1 === 0 ? String(Math.round(v)) : v.toFixed(1);
}

function sortStudentsNaturally(students = []) {
  return [...students].sort((a, b) => {
    const rA = Number.parseInt(String(a.rollNo || "").trim(), 10);
    const rB = Number.parseInt(String(b.rollNo || "").trim(), 10);
    const hasRA = Number.isFinite(rA) && rA > 0;
    const hasRB = Number.isFinite(rB) && rB > 0;
    if (hasRA && hasRB && rA !== rB) return rA - rB;
    if (hasRA !== hasRB) return hasRA ? -1 : 1;
    const adA = Number.parseInt(String(a.admissionNo || "").trim(), 10);
    const adB = Number.parseInt(String(b.admissionNo || "").trim(), 10);
    const hasAdA = Number.isFinite(adA) && adA > 0;
    const hasAdB = Number.isFinite(adB) && adB > 0;
    if (hasAdA && hasAdB && adA !== adB) return adA - adB;
    return String(a.fullName || "").trim().localeCompare(String(b.fullName || "").trim());
  });
}

function buildDuplicateNameSet(students = []) {
  const counts = new Map();
  students.forEach((s) => {
    const k = String(s.fullName || "").trim().toLowerCase();
    if (!k) return;
    counts.set(k, (counts.get(k) || 0) + 1);
  });
  const dup = new Set();
  counts.forEach((c, k) => { if (c > 1) dup.add(k); });
  return dup;
}

function formatStudentName(stu, dupSet, singleCol = false) {
  const name = String(stu?.fullName || "").trim();
  if (!singleCol && dupSet.has(name.toLowerCase())) {
    let f = String(stu?.fatherName || "").trim();
    const prefixes = ["shri ", "sh. ", "sh ", "mr. ", "mr ", "late ", "डॉ. ", "श्री "];
    for (const p of prefixes) {
      if (f.toLowerCase().startsWith(p)) { f = f.slice(p.length).trim(); break; }
    }
    const ch = f.match(/[A-Za-z\u0900-\u097F]/);
    if (ch) return `${name} ${ch[0].toUpperCase()}.`;
  }
  return name;
}

function isGirlStudent(stu) {
  const g = String(stu?.gender || stu?.sex || "").trim().toLowerCase();
  return g === "female" || g === "girl" || g === "f" ||
    g.startsWith("girl") || g.startsWith("fem") ||
    g.includes("लड़की") || g.includes("बालिका") || g.includes("छात्रा") || g.includes("महिला") || g.includes("स्त्री");
}

const LAST_LAYOUT_STORAGE_PREFIX = "vt_last_marks_list_layout_v1_";

function parseSelectedRowsSet(spec) {
  const raw = String(spec || "").trim();
  if (!raw) return null; // null = all rows
  const set = new Set();
  raw.split(/[\s,;]+/).forEach((tok) => {
    if (!tok) return;
    const rangeMatch = tok.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const a = Number(rangeMatch[1]);
      const b = Number(rangeMatch[2]);
      if (Number.isFinite(a) && Number.isFinite(b) && a > 0 && b > 0) {
        const lo = Math.min(a, b);
        const hi = Math.max(a, b);
        for (let i = lo; i <= Math.min(hi, 1000); i++) set.add(i);
      }
      return;
    }
    const n = Number(tok);
    if (Number.isFinite(n) && n > 0) set.add(Math.floor(n));
  });
  return set.size > 0 ? set : null;
}

function saveLastMarksListLayout(classId, state) {
  try {
    if (typeof localStorage === "undefined") return;
    const payload = {
      isSingleColumn: Boolean(state.isSingleColumn),
      rowsPerColumn: Number(state.rowsPerColumn || 30),
      rowHeight: Number(state.rowHeight || 22),
      fontSize: Number(state.fontSize || 8.5),
      testColumnCount: state.testColumnCount === 4 ? 4 : 5,
      test1Label: String(state.test1Label || ""),
      test2Label: String(state.test2Label || ""),
      halfYearlyLabel: String(state.halfYearlyLabel || ""),
      test3Label: String(state.test3Label || ""),
      test5Label: String(state.test5Label || ""),
      fillRemainingRowsWithBlanks: Boolean(state.fillRemainingRowsWithBlanks),
      blankRowsCount: Number(state.blankRowsCount || 63),
      selectedSubjectId: Number(state.selectedSubjectId || 0),
      savedAt: Date.now()
    };
    localStorage.setItem(`${LAST_LAYOUT_STORAGE_PREFIX}${classId || "default"}`, JSON.stringify(payload));
  } catch (_) {}
}

function loadLastMarksListLayout(classId) {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(`${LAST_LAYOUT_STORAGE_PREFIX}${classId || "default"}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (_) {
    return null;
  }
}

function buildMarksListPrintableHtml({
  schoolClass,
  students = [],
  blankOnly = false,
  config,
  examsList = [],
  examDefinitions = [],
  allMarks = []
}) {
  const sortedStudents = blankOnly ? [] : sortStudentsNaturally(students);
  const dupSet = buildDuplicateNameSet(sortedStudents);
  const activeCols = [];
  const rawTitles = config.testColumnCount === 4
    ? [config.test1Label, config.test2Label, config.halfYearlyLabel, config.test3Label]
    : [config.test1Label, config.test2Label, config.halfYearlyLabel, config.test3Label, config.test5Label];
  const rawMaxes = config.testColumnCount === 4
    ? [config.col1MaxMarks, config.col2MaxMarks, config.col3MaxMarks, config.col4MaxMarks]
    : [config.col1MaxMarks, config.col2MaxMarks, config.col3MaxMarks, config.col4MaxMarks, config.col5MaxMarks];
  const autoMaxes = config.autoMaxes || [];

  rawTitles.forEach((t, idx) => {
    const label = String(t || "").trim();
    if (!label) return;
    const effMax = String(rawMaxes[idx] || "").trim() || (config.autoMaxMarksFromSubject ? String(autoMaxes[idx] || "").trim() : "");
    activeCols.push({ label, max: effMax, slotIdx: idx });
  });

  const numericMaxes = activeCols.map((c) => Number(c.max)).filter((n) => Number.isFinite(n) && n > 0);
  const totalMaxStr = numericMaxes.length > 0 ? formatNumVal(numericMaxes.reduce((a, b) => a + b, 0)) : "";

  const isSingle = Boolean(config.isSingleColumn);
  const rowsPerCol = Math.max(5, Math.min(200, Number(config.rowsPerColumn || 30)));
  const blankTotal = Math.max(1, Math.min(500, Number(config.blankRowsCount || 63)));
  const rowH = Math.max(16, Math.min(34, Number(config.rowHeight || 22)));
  const fontPt = Math.max(6, Math.min(13, Number(config.fontSize || 8.5)));
  const creditScale = Number(config.creditScale || 0.85);
  const creditOpacity = Number(config.creditOpacity || 0.85);
  const subId = Number(config.selectedSubjectId || 0);

  // Overprint / Overlay layer controls (all default to full print when overlayMode is false)
  const overlayOn = Boolean(config.overlayMode);
  const printPageHeader = overlayOn ? config.printPageHeader !== false : true;
  const printTableBorders = overlayOn ? config.printTableBorders !== false : true;
  const printTableHeaders = overlayOn ? config.printTableHeaders !== false : true;
  const printSerialAndRoll = overlayOn ? config.printSerialAndRoll !== false : true;
  const printStudentNames = overlayOn ? config.printStudentNames !== false : true;
  const printMarks = overlayOn ? config.printMarks !== false : true;
  const printTotalColumn = overlayOn ? config.printTotalColumn !== false : true;
  const printFooter = overlayOn ? config.printFooter !== false : true;
  const examColMask = Array.isArray(config.printExamColMask) ? config.printExamColMask : [true, true, true, true, true];
  const whiteoutOn = overlayOn && Boolean(config.whiteoutUpdatedCells);
  const cellEnabledMap = overlayOn && config.overlayCellEnabledMap && typeof config.overlayCellEnabledMap === "object"
    ? config.overlayCellEnabledMap : {};
  const cellWhiteoutSet = new Set(
    overlayOn && Array.isArray(config.overlayWhiteoutCells) ? config.overlayWhiteoutCells : []
  );
  const isCellEnabled = (key, defOn) => (Object.prototype.hasOwnProperty.call(cellEnabledMap, key) ? Boolean(cellEnabledMap[key]) : Boolean(defOn));
  const isCellWo = (key, active) => (whiteoutOn && active) || cellWhiteoutSet.has(key);
  const rowsFilterSet = overlayOn ? parseSelectedRowsSet(config.selectedRowsFilter) : null;
  const offsetXMm = overlayOn ? Math.max(-15, Math.min(15, Number(config.overlayOffsetXMm || 0))) : 0;
  const offsetYMm = overlayOn ? Math.max(-15, Math.min(15, Number(config.overlayOffsetYMm || 0))) : 0;

  let totalRows = 0;
  if (blankOnly) {
    totalRows = blankTotal;
  } else if (config.fillRemainingRowsWithBlanks) {
    const pageCap = isSingle ? rowsPerCol : (rowsPerCol + 33);
    const pages = Math.max(1, Math.ceil(sortedStudents.length / pageCap));
    totalRows = pages * pageCap;
  } else {
    totalRows = Math.max(1, sortedStudents.length);
  }

  const renderTable = (startIdx, count) => {
    if (count <= 0) return "";
    const thCls = (key, defOn) => {
      const on = isCellEnabled(key, defOn);
      return `${on ? "" : "hidden-layer"}${on && isCellWo(key, on) ? " wo-cell" : ""}`;
    };
    const colHeaderHtml = activeCols.map((c) => {
      const hKey = `hdr:col:${c.slotIdx}`;
      const mKey = `max:col:${c.slotIdx}`;
      const defColOn = printTableHeaders && printMarks && examColMask[c.slotIdx] !== false;
      const hOn = isCellEnabled(hKey, defColOn);
      const mOn = isCellEnabled(mKey, defColOn);
      const hCls = `${hOn ? "" : "hidden-layer"}${hOn && isCellWo(hKey, hOn) ? " wo-cell" : ""}`;
      const mCls = `${mOn ? "" : "hidden-layer"}${mOn && isCellWo(mKey, mOn) ? " wo-cell" : ""}`;
      return `<th class="mcol ${hCls}">${escapeHtml(c.label)}${c.max ? `<div class="max-sub ${mCls}">(${escapeHtml(c.max)})</div>` : ""}</th>`;
    }).join("");
    const totHOn = isCellEnabled("hdr:total", printTableHeaders && printTotalColumn);
    const totMOn = isCellEnabled("max:total", printTableHeaders && printTotalColumn);
    const totalTh = `<th class="mcol tot ${totHOn ? "" : "hidden-layer"}${totHOn && isCellWo("hdr:total", totHOn) ? " wo-cell" : ""}">Total${totalMaxStr ? `<div class="max-sub ${totMOn ? "" : "hidden-layer"}${totMOn && isCellWo("max:total", totMOn) ? " wo-cell" : ""}">(${escapeHtml(totalMaxStr)})</div>` : ""}</th>`;

    let rowsHtml = "";
    for (let i = 0; i < count; i++) {
      const globalIdx = startIdx + i;
      const sr = globalIdx + 1;
      const rowAllowed = !rowsFilterSet || rowsFilterSet.has(sr);
      const stu = !blankOnly && globalIdx < sortedStudents.length ? sortedStudents[globalIdx] : null;
      const srKey = `cell:${sr}:sr`;
      const rollKey = `cell:${sr}:roll`;
      const nameKey = `cell:${sr}:name`;
      const totKey = `cell:${sr}:total`;
      const showSr = isCellEnabled(srKey, rowAllowed && printSerialAndRoll);
      const showRoll = isCellEnabled(rollKey, rowAllowed && printSerialAndRoll);
      const showName = isCellEnabled(nameKey, rowAllowed && printStudentNames);

      const nameTxt = (stu && showName) ? escapeHtml(formatStudentName(stu, dupSet, isSingle)) : "&nbsp;";
      const relPrefix = stu ? (isGirlStudent(stu) ? "D/o" : "S/o") : "S/o";
      const fatherSub = (stu && showName && isSingle && stu.fatherName)
        ? `<div class="father-sub">${relPrefix} ${escapeHtml(stu.fatherName)}</div>`
        : "";
      const rollTxt = (stu && showRoll && stu.rollNo) ? escapeHtml(stu.rollNo) : "";
      const srTxt = showSr ? String(sr) : "";

      const woCls = (key, active) => (isCellWo(key, active) ? " wo-cell" : "");

      let rowSum = 0;
      let hasNum = false;
      let allExamsEntered = Boolean(stu && subId > 0 && activeCols.length > 0);
      const marksTds = activeCols.map((c) => {
        const mv = (stu && subId > 0)
          ? resolveStudentMarkForCol(stu.id, subId, c.label, schoolClass?.id, examsList, examDefinitions, allMarks)
          : "";
        if (mv === "") {
          allExamsEntered = false;
        } else if (mv !== "Ab") {
          const n = Number(mv);
          if (Number.isFinite(n)) { rowSum += n; hasNum = true; }
          else { allExamsEntered = false; }
        }
        const ck = `cell:${sr}:col:${c.slotIdx}`;
        const colSelected = examColMask[c.slotIdx] !== false;
        const showThisMark = isCellEnabled(ck, rowAllowed && printMarks && colSelected);
        const cellVal = showThisMark ? mv : "";
        return `<td class="mcell${woCls(ck, showThisMark && cellVal !== "")}">${escapeHtml(cellVal)}</td>`;
      }).join("");
      const showTotalCell = isCellEnabled(totKey, rowAllowed && printMarks && printTotalColumn);
      const totVal = (showTotalCell && allExamsEntered && hasNum) ? formatNumVal(rowSum) : "";

      rowsHtml += `
        <tr style="height:${rowH}pt;">
          <td class="sr${woCls(srKey, showSr && srTxt !== "")}">${escapeHtml(srTxt)}</td>
          ${isSingle ? `<td class="roll${woCls(rollKey, showRoll && rollTxt !== "")}">${rollTxt}</td>` : ""}
          <td class="nm${woCls(nameKey, showName && stu)}">${nameTxt}${fatherSub}</td>
          ${marksTds}
          <td class="mcell tot-cell${woCls(totKey, showTotalCell && totVal !== "")}">${escapeHtml(totVal)}</td>
        </tr>
      `;
    }
    return `
      <table class="ml-table${printTableBorders ? "" : " no-borders"}">
        <thead>
          <tr>
            <th class="sr ${thCls("hdr:sr", printTableHeaders)}">S.N.</th>
            ${isSingle ? `<th class="roll ${thCls("hdr:roll", printTableHeaders)}">Roll</th>` : ""}
            <th class="nm ${thCls("hdr:name", printTableHeaders)}">Student Name</th>
            ${colHeaderHtml}
            ${totalTh}
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    `;
  };

  const hdrHtml = `<div class="${printPageHeader ? "" : "hidden-layer"}">${renderHeaderHtml(config)}</div>`;
  const ftrHtml = `<div class="${printFooter ? "" : "hidden-layer"}">${renderFooterHtml(config)}</div>`;
  const shiftStyle = (offsetXMm !== 0 || offsetYMm !== 0)
    ? `transform: translate(${offsetXMm}mm, ${offsetYMm}mm);`
    : "";

  const pagesHtml = [];
  if (isSingle) {
    const pages = Math.max(1, Math.ceil(totalRows / rowsPerCol));
    for (let p = 0; p < pages; p++) {
      const start = p * rowsPerCol;
      const cnt = Math.min(rowsPerCol, totalRows - start);
      pagesHtml.push(`<div class="page-sheet"><div class="sheet-inner" style="${shiftStyle}">${hdrHtml}${renderTable(start, cnt)}${ftrHtml}</div></div>`);
    }
  } else {
    const leftCap = rowsPerCol;
    const rightCap = 33;
    const pageCap = leftCap + rightCap;
    const pages = Math.max(1, Math.ceil(totalRows / pageCap));
    for (let p = 0; p < pages; p++) {
      const pageStart = p * pageCap;
      const remaining = totalRows - pageStart;
      const leftCount = Math.min(leftCap, remaining);
      const rightCount = Math.max(0, Math.min(rightCap, remaining - leftCap));
      pagesHtml.push(`
        <div class="page-sheet">
          <div class="sheet-inner" style="${shiftStyle}">
            ${hdrHtml}
            <div class="two-col-grid">
              <div class="col-half">${renderTable(pageStart, leftCount)}</div>
              <div class="col-half">${rightCount > 0 ? renderTable(pageStart + leftCap, rightCount) : ""}</div>
            </div>
            ${ftrHtml}
          </div>
        </div>
      `);
    }
  }

  return `<!DOCTYPE html>
<html lang="hi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(config.documentTitle || "EXAM MARKS LIST")} — ${escapeHtml(config.classLabel || "")}</title>
  <style>
    @page { size: A4 portrait; margin: 7mm 7mm 8mm 7mm; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; background: #e2e8f0; color: #000000;
      font-family: "Noto Sans Devanagari", "Segoe UI", Arial, sans-serif;
      -webkit-print-color-adjust: exact; print-color-adjust: exact;
    }
    .page-sheet {
      background: #ffffff;
      width: 210mm;
      min-height: 292mm;
      margin: 8px auto;
      padding: 6mm 7mm 5mm 7mm;
      display: flex;
      flex-direction: column;
      box-shadow: 0 2px 12px rgba(15,23,42,0.16);
      page-break-after: always;
    }
    .page-sheet:last-child { page-break-after: auto; }
    .ml-header {
      text-align: center;
      border-bottom: 1.5px solid #000;
      padding-bottom: 4px;
      margin-bottom: 5px;
    }
    .ml-school {
      margin: 0; font-size: 13.5pt; font-weight: 900; letter-spacing: 0.2px; text-transform: uppercase;
    }
    .ml-addr {
      margin: 1px 0 0; font-size: 8pt; color: #222;
    }
    .ml-title-pill {
      display: inline-block; margin-top: 3px; padding: 1.5px 12px;
      border: 1.2px solid #000; border-radius: 3px; font-size: 9.5pt; font-weight: 900; letter-spacing: 0.4px;
    }
    .ml-meta-row {
      display: flex; justify-content: space-between; align-items: center;
      margin-top: 4px; font-size: 8.5pt; font-weight: 800;
    }
    .two-col-grid {
      display: grid; grid-template-columns: 1fr 1fr; gap: 6px; flex: 1; align-items: start;
    }
    .col-half { min-width: 0; }
    .ml-table {
      width: 100%; border-collapse: collapse; table-layout: fixed;
      font-size: ${fontPt}pt;
    }
    .ml-table th, .ml-table td {
      border: 0.8px solid #000; padding: 1px 2.5px; vertical-align: middle; line-height: 1.12;
      overflow: hidden; text-overflow: ellipsis;
    }
    .ml-table th {
      background: #f1f5f9; font-weight: 900; text-align: center; font-size: ${Math.max(6.2, fontPt - 0.8)}pt;
      padding: 2.5px 1.5px;
    }
    .max-sub { font-size: ${Math.max(5.5, fontPt - 1.5)}pt; font-weight: 700; color: #111; }
    .ml-table .sr { width: ${isSingle ? "30px" : "22px"}; text-align: center; font-weight: 700; }
    .ml-table .roll { width: 42px; text-align: center; font-weight: 700; }
    .ml-table .nm { text-align: left; font-weight: 700; white-space: nowrap; }
    .father-sub { font-size: ${Math.max(6, fontPt - 1.6)}pt; font-weight: 500; color: #333; }
    .ml-table .mcol, .ml-table .mcell { width: ${isSingle ? "54px" : "30px"}; text-align: center; }
    .ml-table .tot, .ml-table .tot-cell { width: ${isSingle ? "58px" : "33px"}; font-weight: 800; background: ${printTableBorders ? "#f8fafc" : "transparent"}; }
    .sheet-inner { display: flex; flex-direction: column; flex: 1; }
    .hidden-layer { visibility: hidden; }
    .ml-table.no-borders th, .ml-table.no-borders td { border-color: transparent !important; background: transparent !important; }
    .ml-table th.wo-cell, .ml-table td.wo-cell, .max-sub.wo-cell { background: #ffffff !important; box-shadow: inset 0 0 0 1px #ffffff; }
    .ml-footer {
      margin-top: auto; padding-top: 10px;
    }
    .ml-sign-row {
      display: flex; justify-content: space-between; align-items: flex-end;
      font-size: 8.8pt; font-weight: 800; padding: 0 4px;
    }
    .ml-bottom-meta {
      display: flex; justify-content: space-between; align-items: center; gap: 8px;
      margin-top: 4px; padding: 0 4px;
    }
    .ml-credit {
      text-align: left;
      font-size: ${Math.round(7.2 * creditScale * 10) / 10}pt;
      opacity: ${creditOpacity};
      color: #334155; font-weight: 600;
    }
    .ml-website-link {
      text-align: right;
      font-size: 6.8pt;
      color: #334155; font-weight: 600;
      text-decoration: none;
    }
    @media print {
      html, body { background: #ffffff; }
      .page-sheet { width: auto; min-height: auto; margin: 0; padding: 0; box-shadow: none; }
    }
  </style>
</head>
<body>${pagesHtml.join("")}</body>
</html>`;
}

function renderHeaderHtml(config) {
  return `
    <div class="ml-header">
      <h1 class="ml-school">${escapeHtml(String(config.schoolName || "SCHOOL NAME").toUpperCase())}</h1>
      ${config.schoolAddress ? `<div class="ml-addr">${escapeHtml(config.schoolAddress)}</div>` : ""}
      <div class="ml-title-pill">${escapeHtml(config.documentTitle || "EXAM MARKS LIST")}</div>
      <div class="ml-meta-row">
        <span>${escapeHtml(config.subjectLabel || "SUBJECT: __________________")}</span>
        <span>${escapeHtml(config.classLabel || "")}</span>
      </div>
    </div>
  `;
}

function renderFooterHtml(config) {
  const portalUrl = String(getWebPortalLink() || "https://itsmeramtheboss.github.io/vidyatrack/").replace(/\/$/, "");
  return `
    <div class="ml-footer">
      <div class="ml-sign-row">
        <span>${escapeHtml(config.footerDateLabel || "Date: ___ ___ ______")}</span>
        <span>${escapeHtml(config.footerSignLabel || "Signature Subject Teacher")}</span>
      </div>
      <div class="ml-bottom-meta">
        <span class="ml-credit">Generated by VidyaTrack School Portal</span>
        <span class="ml-website-link">${escapeHtml(portalUrl)}</span>
      </div>
    </div>
  `;
}

export function openMarksListPreviewAndShare({ docHtml, title, subtitle = "", session = null, onClose = null }) {
  document.getElementById("vtPdfPreviewModalOverlay")?.remove();
  const overlay = document.createElement("div");
  overlay.id = "vtPdfPreviewModalOverlay";
  overlay.style.cssText = "position:fixed;inset:0;z-index:10060;background:rgba(15,23,42,0.74);display:flex;align-items:center;justify-content:center;padding:10px;";
  overlay.innerHTML = `
    <div style="background:#ffffff;border-radius:16px;width:min(1040px,98vw);height:min(92vh,880px);display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,0.35);">
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;background:#123666;color:#ffffff;">
        <div style="font-weight:800;font-size:14.5px;min-width:0;flex:1 1 200px;">📄 ${escapeHtml(title)}${subtitle ? ` — ${escapeHtml(subtitle)}` : ""}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <button type="button" id="vtMlPrintBtn" style="border:none;border-radius:9px;padding:8px 13px;background:#16a34a;color:#ffffff;font-weight:800;font-size:12.5px;cursor:pointer;min-height:42px;">🖨️ प्रिंट / PDF सेव</button>
          <button type="button" id="vtMlShareBtn" style="border:none;border-radius:9px;padding:8px 13px;background:#0284c7;color:#ffffff;font-weight:800;font-size:12.5px;cursor:pointer;min-height:42px;">📤 शेयर करें</button>
          <button type="button" id="vtMlCloseBtn" style="border:1px solid rgba(255,255,255,0.45);border-radius:9px;padding:8px 12px;background:rgba(255,255,255,0.14);color:#ffffff;font-weight:800;font-size:12.5px;cursor:pointer;min-height:42px;">← वापस / बंद</button>
        </div>
      </div>
      <iframe id="vtMlPreviewIframe" title="${escapeHtml(title)}" style="flex:1;width:100%;border:0;background:#e2e8f0;"></iframe>
    </div>
  `;
  document.body.appendChild(overlay);
  const frame = overlay.querySelector("#vtMlPreviewIframe");
  const doc = frame?.contentWindow?.document;
  if (doc) { doc.open(); doc.write(docHtml); doc.close(); }

  let closed = false;
  let pushedHistory = false;
  const cleanupAndRestore = (fromPopState = false) => {
    if (closed) return;
    closed = true;
    window.removeEventListener("popstate", onPopState);
    overlay.remove();
    if (typeof onClose === "function") onClose();
    if (!fromPopState && pushedHistory && window.history?.state?.vtMarksPdfPreview) {
      try { window.history.back(); } catch (_) {}
    }
  };
  const onPopState = () => {
    if (!closed) cleanupAndRestore(true);
  };
  try {
    if (window.history && typeof window.history.pushState === "function") {
      window.history.pushState({ vtMarksPdfPreview: true }, "");
      pushedHistory = true;
      window.addEventListener("popstate", onPopState);
    }
  } catch (_) {}

  overlay.querySelector("#vtMlCloseBtn")?.addEventListener("click", () => cleanupAndRestore(false));
  overlay.addEventListener("click", (ev) => { if (ev.target === overlay) cleanupAndRestore(false); });

  overlay.querySelector("#vtMlPrintBtn")?.addEventListener("click", () => {
    try {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    } catch (_) {
      window.print();
    }
    if (session) {
      logWebActivity(session, "PRINT_EXAM_MARKS_LIST", `${title} प्रिंट/PDF सेव किया गया`, subtitle || title).catch(() => {});
    }
  });

  overlay.querySelector("#vtMlShareBtn")?.addEventListener("click", async () => {
    const safeName = `${String(title || "Exam_Marks_List").replace(/[^a-zA-Z0-9\u0900-\u097F_-]+/g, "_").slice(0, 52)}.html`;
    try {
      const blob = new Blob([docHtml], { type: "text/html;charset=utf-8" });
      const file = new File([blob], safeName, { type: "text/html" });
      if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        await navigator.share({ title, text: subtitle || title, files: [file] });
        return;
      }
      if (navigator.share) {
        await navigator.share({ title, text: `${title}${subtitle ? ` — ${subtitle}` : ""}` });
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = safeName; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast("अंक सूची शेयर करने हेतु डाउनलोड हो गई। PDF बनाने के लिए 'प्रिंट / PDF सेव' उपयोग करें।");
    } catch (err) {
      if (err?.name !== "AbortError") {
        showToast("शेयर करने के लिए 'प्रिंट / PDF सेव' से Save as PDF चुनें।");
      }
    }
  });
}

export function openQuickExamMarksListPdf({
  session,
  schoolClass,
  students = [],
  classSubjects = [],
  examsList = [],
  examDefinitions = [],
  allMarks = [],
  selectedSubjectId = null
}) {
  const classAddedExams = (examsList || []).filter((e) => Number(e.classId) === Number(schoolClass?.id));
  const initLabels = resolveInitialColumnLabels(schoolClass, examDefinitions, classAddedExams);
  const subObj = selectedSubjectId ? classSubjects.find((s) => Number(s.id) === Number(selectedSubjectId)) : null;
  const clsDisp = getClassDisplayLabel(schoolClass);
  const autoMaxes = initLabels.map((lbl) => resolveAutoMaxForCol(lbl, schoolClass?.id, subObj, examsList, examDefinitions));
  const config = {
    schoolName: session?.schoolName || "SCHOOL NAME",
    schoolAddress: session?.schoolAddress || "",
    documentTitle: "EXAM MARKS LIST",
    subjectLabel: subObj ? `SUBJECT: ${String(subObj.subjectName || "").toUpperCase()}` : "SUBJECT: __________________",
    classLabel: `Class ${clsDisp}`,
    testColumnCount: 5,
    test1Label: initLabels[0],
    test2Label: initLabels[1],
    halfYearlyLabel: initLabels[2],
    test3Label: initLabels[3],
    test5Label: initLabels[4],
    col1MaxMarks: "",
    col2MaxMarks: "",
    col3MaxMarks: "",
    col4MaxMarks: "",
    col5MaxMarks: "",
    autoMaxMarksFromSubject: true,
    autoMaxes,
    footerDateLabel: "Date: ___ ___ ______",
    footerSignLabel: "Signature Subject Teacher",
    isSingleColumn: true,
    rowsPerColumn: 30,
    rowHeight: 22,
    fontSize: 8.5,
    blankRowsCount: 63,
    fillRemainingRowsWithBlanks: false,
    creditScale: 0.85,
    creditOpacity: 0.85,
    selectedSubjectId: subObj ? Number(subObj.id) : 0
  };
  const docHtml = buildMarksListPrintableHtml({ schoolClass, students, blankOnly: false, config, examsList, examDefinitions, allMarks });
  openMarksListPreviewAndShare({ docHtml, title: `Exam Marks List — ${clsDisp}`, subtitle: `${students.length} छात्र`, session });
}

export function openExamMarksListDesigner({
  session,
  schoolClass,
  students = [],
  classSubjects = [],
  examsList = [],
  examDefinitions = [],
  allMarks = [],
  preselectedSubjectId = null
}) {
  if (!schoolClass) return;
  document.getElementById("vtExamMarksDesignerOverlay")?.remove();

  const activeStudents = (students || []).filter((s) => s.isActive !== false);
  const classAddedExams = (examsList || []).filter((e) => Number(e.classId) === Number(schoolClass.id));
  const initLabels = resolveInitialColumnLabels(schoolClass, examDefinitions, classAddedExams);
  const clsDisp = getClassDisplayLabel(schoolClass);

  const state = {
    selectedSubjectId: preselectedSubjectId && classSubjects.some((s) => Number(s.id) === Number(preselectedSubjectId))
      ? Number(preselectedSubjectId)
      : 0,
    autoMaxMarksFromSubject: true,
    isSingleColumn: true,
    fillRemainingRowsWithBlanks: false,
    rowsPerColumn: 30,
    rowHeight: 22,
    fontSize: 8.5,
    blankRowsCount: 63,
    schoolName: session?.schoolName || "NEW ADARSH VIDYA MANDIR SENIOR SECONDARY SCHOOL",
    schoolAddress: session?.schoolAddress || "",
    documentTitle: "EXAM MARKS LIST",
    subjectLabel: "SUBJECT: __________________",
    classLabel: `Class ${clsDisp}`,
    testColumnCount: 5,
    test1Label: initLabels[0],
    test2Label: initLabels[1],
    halfYearlyLabel: initLabels[2],
    test3Label: initLabels[3],
    test5Label: initLabels[4],
    col1MaxMarks: "",
    col2MaxMarks: "",
    col3MaxMarks: "",
    col4MaxMarks: "",
    col5MaxMarks: "",
    footerDateLabel: "Date: ___ ___ ______",
    footerSignLabel: "Signature Subject Teacher",
    creditScale: 0.85,
    creditOpacity: 0.85,
    // Overprint / Overlay mode (default OFF — normal full print)
    overlayMode: false,
    printPageHeader: true,
    printTableBorders: true,
    printTableHeaders: true,
    printSerialAndRoll: true,
    printStudentNames: true,
    printMarks: true,
    printTotalColumn: true,
    printExamColMask: [true, true, true, true, true],
    printFooter: true,
    whiteoutUpdatedCells: false,
    selectedRowsFilter: "",
    overlayOffsetXMm: 0,
    overlayOffsetYMm: 0,
    overlayCellEnabledMap: {},
    overlayWhiteoutCells: [],
    previewWhiteoutTapMode: false
  };
  const lastLayoutSnapshot = loadLastMarksListLayout(schoolClass?.id);

  if (state.selectedSubjectId > 0) {
    const sObj = classSubjects.find((s) => Number(s.id) === state.selectedSubjectId);
    if (sObj) state.subjectLabel = `SUBJECT: ${String(sObj.subjectName || "").toUpperCase()}`;
  }

  const overlay = document.createElement("div");
  overlay.id = "vtExamMarksDesignerOverlay";
  overlay.style.cssText = "position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,0.68);display:flex;align-items:center;justify-content:center;padding:10px;";

  overlay.innerHTML = `
    <div style="background:#ffffff;color:#0f172a;border-radius:18px;width:min(640px,97vw);max-height:92vh;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,0.32);">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 16px;background:#dbeafe;color:#1e3a8a;border-bottom:1px solid #93c5fd;">
        <div>
          <div style="font-size:15.5px;font-weight:900;">⚙️ परीक्षा अंक सूची डिज़ाइनर व एडिट</div>
          <div style="font-size:12px;font-weight:700;color:#1e40af;">कक्षा ${escapeHtml(clsDisp)} • ${activeStudents.length} छात्र</div>
        </div>
        <button type="button" id="mldCloseX" aria-label="बंद करें" style="min-width:44px;min-height:44px;border-radius:10px;border:1px solid #93c5fd;background:#eff6ff;color:#1e3a8a;font-weight:900;font-size:16px;cursor:pointer;">✕</button>
      </div>
      <div id="mldBody" style="flex:1;overflow-y:auto;padding:12px 14px;display:flex;flex-direction:column;gap:11px;font-size:13px;">
        <!-- 1. Subject -->
        <div class="mld-sec">
          <div class="mld-sec-title">1. विषय का चयन (Select Subject for Marks)</div>
          <select id="mldSubjectSel" style="width:100%;min-height:44px;padding:8px 10px;border-radius:10px;border:1px solid #cbd5e1;font-weight:700;">
            <option value="0">--- कोई नहीं (Empty Columns) ---</option>
            ${classSubjects.map((s) => `<option value="${s.id}" ${Number(s.id) === state.selectedSubjectId ? "selected" : ""}>${escapeHtml(s.subjectName)}</option>`).join("")}
          </select>
          <label style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:8px;cursor:pointer;">
            <span style="font-size:12.5px;font-weight:700;color:#1e293b;">विषय अनुसार ऑटो अधिकतम अंक (Auto Max Marks)</span>
            <input type="checkbox" id="mldAutoMaxChk" checked style="width:18px;height:18px;accent-color:#1a4d8f;" />
          </label>
          <div id="mldAutoMaxPreview" style="margin-top:6px;padding:7px 10px;border-radius:8px;background:#f1f5f9;font-size:12px;font-weight:700;color:#334155;"></div>
        </div>

        <!-- 2. Page Layout -->
        <div class="mld-sec">
          <div class="mld-sec-title">2. पृष्ठ लेआउट (Page Layout)</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <button type="button" id="mldLayout2Btn" class="mld-chip">दो-कॉलम (A4 30+33)</button>
            <button type="button" id="mldLayout1Btn" class="mld-chip active">सिंगल कॉलम (Full A4)</button>
          </div>
        </div>

        <!-- 3. Student Rows -->
        <div class="mld-sec">
          <div class="mld-sec-title">3. विद्यार्थी पंक्तियाँ व कॉलम सेटअप</div>
          <label style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:8px;cursor:pointer;">
            <span style="font-size:12.5px;font-weight:700;">केवल नामांकित छात्र (${activeStudents.length} छात्र)</span>
            <input type="checkbox" id="mldEnrolledOnlyChk" checked style="width:18px;height:18px;accent-color:#1a4d8f;" />
          </label>
          <label style="font-size:12px;font-weight:700;color:#334155;">कॉलम में पंक्तियों की संख्या (मानक: 30–33)</label>
          <input type="number" id="mldRowsPerColInp" min="5" max="200" value="30" style="width:100%;min-height:42px;margin-top:4px;" />
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">
            ${[30, 31, 32, 33, 34, 35, 36, 37].map((n) => `<button type="button" class="mld-mini-chip mld-rpc-chip" data-n="${n}">${n}</button>`).join("")}
          </div>
        </div>

        <!-- 4. Table Size & Font -->
        <div class="mld-sec">
          <div class="mld-sec-title">4. सारणी आकार (Table &amp; Font Size)</div>
          <div style="font-size:12px;font-weight:700;margin-bottom:4px;">पंक्ति की ऊंचाई: <span id="mldRowHLbl">22</span> pt</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:8px;">
            <button type="button" class="mld-chip mld-rh-chip" data-h="19">19pt कॉम्पैक्ट</button>
            <button type="button" class="mld-chip active mld-rh-chip" data-h="22">22pt सामान्य</button>
            <button type="button" class="mld-chip mld-rh-chip" data-h="26">26pt बड़ी</button>
          </div>
          <div style="font-size:12px;font-weight:700;margin-bottom:4px;">फ़ॉन्ट साइज़: <span id="mldFontLbl">8.5</span> pt</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">
            <button type="button" class="mld-chip mld-fs-chip" data-fs="7.5">7.5pt छोटा</button>
            <button type="button" class="mld-chip active mld-fs-chip" data-fs="8.5">8.5pt मध्यम</button>
            <button type="button" class="mld-chip mld-fs-chip" data-fs="9.5">9.5pt बड़ा</button>
          </div>
        </div>

        <!-- 5. Blank Rows -->
        <div class="mld-sec">
          <div class="mld-sec-title">5. खाली शीट पंक्तियों की संख्या (Blank Sheet Rows)</div>
          <input type="number" id="mldBlankRowsInp" min="1" max="500" value="63" style="width:100%;min-height:42px;" />
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">
            ${[30, 31, 32, 33, 34, 35, 36, 37, 63, 100].map((n) => `<button type="button" class="mld-mini-chip mld-br-chip" data-n="${n}">${n}</button>`).join("")}
          </div>
        </div>

        <!-- 6. Labels, Exam Columns & Max Marks -->
        <div class="mld-sec">
          <div class="mld-sec-title">6. पाठ्य, परीक्षा कॉलम व अधिकतम अंक (Labels &amp; Max Marks)</div>
          <div style="display:grid;gap:7px;">
            <input type="text" id="mldSchoolNameInp" placeholder="विद्यालय का नाम" value="${escapeHtml(state.schoolName)}" />
            <input type="text" id="mldDocTitleInp" placeholder="शीर्षक बॉक्स" value="${escapeHtml(state.documentTitle)}" />
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;">
              <input type="text" id="mldSubjectLabelInp" placeholder="विषय लेबल" value="${escapeHtml(state.subjectLabel)}" />
              <input type="text" id="mldClassLabelInp" placeholder="कक्षा लेबल" value="${escapeHtml(state.classLabel)}" />
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:4px;">
              <button type="button" id="mldCol4Btn" class="mld-chip">4 कॉलम (Ist - IIIrd)</button>
              <button type="button" id="mldCol5Btn" class="mld-chip active">5 कॉलम (Ist - Annual)</button>
            </div>
            <div style="font-size:11.5px;color:#475569;font-weight:600;">खाली शीर्षक वाला कॉलम PDF में नहीं दिखेगा।</div>
            <div id="mldColsGrid" style="display:grid;grid-template-columns:1fr 1fr;gap:7px;"></div>
            <div id="mldTotalMaxBanner" style="padding:8px 10px;border-radius:9px;background:#fef3c7;border:1px solid #fcd34d;font-size:12.5px;font-weight:800;color:#78350f;display:flex;justify-content:space-between;">
              <span>PDF में Total (योग) Max Marks:</span>
              <span id="mldTotalMaxVal">खाली (Blank)</span>
            </div>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:2px;">
              <input type="text" id="mldDateInp" placeholder="दिनांक लेबल" value="${escapeHtml(state.footerDateLabel)}" />
              <input type="text" id="mldSignInp" placeholder="हस्ताक्षर लेबल" value="${escapeHtml(state.footerSignLabel)}" />
            </div>
          </div>
        </div>

        <!-- 7. Bottom Credit -->
        <div class="mld-sec">
          <div class="mld-sec-title">7. बॉटम क्रेडिट सेटिंग्स (Bottom Credit)</div>
          <div style="font-size:12px;font-weight:700;margin-bottom:4px;">क्रेडिट साइज़: <span id="mldScaleLbl">85</span>%</div>
          <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;margin-bottom:8px;">
            ${[[0.7, "छोटा (70%)"], [0.85, "मानक (85%)"], [1.0, "बड़ा (100%)"], [1.2, "अतिरिक्त (120%)"]].map(([v, l]) => `<button type="button" class="mld-chip mld-sc-chip ${v === 0.85 ? "active" : ""}" data-sc="${v}">${l}</button>`).join("")}
          </div>
          <div style="font-size:12px;font-weight:700;margin-bottom:4px;">क्रेडिट ओपेसिटी: <span id="mldOpLbl">85</span>%</div>
          <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;">
            ${[[0.35, "हल्का (35%)"], [0.6, "मध्यम (60%)"], [0.85, "सामान्य (85%)"], [1.0, "गहरा (100%)"]].map(([v, l]) => `<button type="button" class="mld-chip mld-op-chip ${v === 0.85 ? "active" : ""}" data-op="${v}">${l}</button>`).join("")}
          </div>
        </div>
        <!-- 8. Overprint / Update on Existing Print -->
        <div class="mld-sec" id="mldOverlaySection" style="border-color:#93c5fd;background:#eff6ff;">
          <label style="display:flex;align-items:center;justify-content:space-between;gap:10px;cursor:pointer;">
            <div>
              <div class="mld-sec-title" style="margin-bottom:2px;">8. पहले प्रिंट पर ओवरप्रिंट / अपडेट प्रिंट</div>
              <div style="font-size:11.5px;color:#334155;font-weight:600;">पुराने प्रिंट के खाली सेल में नए अंक या गलत डेटा के ऊपर अपडेट प्रिंट करें</div>
            </div>
            <input type="checkbox" id="mldOverlayModeChk" style="width:20px;height:20px;accent-color:#1a4d8f;flex-shrink:0;" />
          </label>
          <div id="mldOverlayControls" style="display:none;margin-top:10px;padding-top:10px;border-top:1px dashed #93c5fd;flex-direction:column;gap:9px;">
            <div style="padding:8px 10px;border-radius:9px;background:#fef3c7;border:1px solid #f59e0b;color:#78350f;font-size:11.5px;font-weight:700;line-height:1.45;">
              ⚠️ <strong>सही मिलान हेतु ज़रूरी:</strong> पिछले प्रिंट जैसा ही <strong>Page Layout</strong> (सिंगल/दो कॉलम), <strong>कॉलम में पंक्तियों की संख्या</strong>, <strong>Row Height</strong>, <strong>Font Size</strong> और <strong>सक्रिय परीक्षा कॉलम</strong> समान रखें। पहले एक साधारण कागज़ पर टेस्ट प्रिंट करके मिलान कर लें।
            </div>
            ${lastLayoutSnapshot ? `
              <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;padding:7px 9px;border-radius:8px;background:#ffffff;border:1px solid #bfdbfe;font-size:11.5px;color:#1e3a8a;font-weight:700;">
                <span>📌 पिछला प्रिंट: ${lastLayoutSnapshot.isSingleColumn ? "सिंगल कॉलम" : "दो-कॉलम"} • ${lastLayoutSnapshot.rowsPerColumn} पंक्तियाँ • ${lastLayoutSnapshot.rowHeight}pt • ${lastLayoutSnapshot.fontSize}pt</span>
                <button type="button" id="mldApplyLastLayoutBtn" class="mld-mini-chip" style="background:#dbeafe;color:#1e3a8a;border-color:#60a5fa;font-weight:800;">पिछले जैसा करें</button>
              </div>
            ` : ""}
            <div>
              <div style="font-size:11.5px;font-weight:800;color:#1e3a8a;margin-bottom:5px;">त्वरित विकल्प (Quick Presets):</div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">
                <button type="button" class="mld-chip mld-ov-preset" data-preset="all">सब कुछ</button>
                <button type="button" class="mld-chip mld-ov-preset" data-preset="marks_only">केवल अंक</button>
                <button type="button" class="mld-chip mld-ov-preset" data-preset="names_marks">नाम + अंक</button>
              </div>
            </div>
            <div id="mldOverlayVisualWrap" style="background:#ffffff;border:1.5px solid #60a5fa;border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:6px;">
              <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;font-size:11px;font-weight:800;color:#1e3a8a;">
                <span>👁️ लाइव ओवरप्रिंट प्रीव्यू — सिंगल सेल चुनें / अपडेट प्रिंट</span>
              </div>
              <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
                <button type="button" id="mldTapModeSelectBtn" class="mld-chip active" style="flex:1;min-height:36px;font-size:11px;">चुनें / छिपाएं</button>
                <button type="button" id="mldTapModeWhiteoutBtn" class="mld-chip" style="flex:1;min-height:36px;font-size:11px;">अपडेट / व्हाइटआउट (W)</button>
                <button type="button" id="mldResetCellsBtn" class="mld-mini-chip" style="display:none;min-height:36px;color:#b91c1c;border-color:#fca5a5;background:#fef2f2;">रीसेट</button>
              </div>
              <div id="mldOverlayCellStats" style="font-size:10px;color:#334155;font-weight:600;">■ हरा = प्रिंट &nbsp;|&nbsp; W नीला = पुराना छिपाकर नया प्रिंट &nbsp;|&nbsp; □ हल्का = बंद</div>
              <div id="mldOverlayVisualPreview" style="overflow-x:auto;"></div>
            </div>
            <div>
              <div style="font-size:11.5px;font-weight:800;color:#1e3a8a;margin-bottom:5px;">इस प्रिंट में क्या छापें (चेकबॉक्स या ऊपर शीट पर टैप करें):</div>
              <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:12px;font-weight:700;">
                <label class="mld-layer-chk"><input type="checkbox" id="mldPrHdr" checked /> स्कूल हेडर / शीर्षक</label>
                <label class="mld-layer-chk"><input type="checkbox" id="mldPrBorders" checked /> टेबल बॉर्डर / लाइनें</label>
                <label class="mld-layer-chk"><input type="checkbox" id="mldPrTh" checked /> कॉलम हेडर व Max</label>
                <label class="mld-layer-chk"><input type="checkbox" id="mldPrSrRoll" checked /> क्र.सं. व रोल नं.</label>
                <label class="mld-layer-chk"><input type="checkbox" id="mldPrNames" checked /> विद्यार्थी व पिता का नाम</label>
                <label class="mld-layer-chk"><input type="checkbox" id="mldPrFooter" checked /> फ़ुटर (Date/Sign)</label>
                <label class="mld-layer-chk"><input type="checkbox" id="mldPrMarks" checked /> परीक्षा अंक (सभी चुने)</label>
                <label class="mld-layer-chk"><input type="checkbox" id="mldPrTotal" checked /> Total (योग) कॉलम</label>
              </div>
            </div>
            <div id="mldExamColMaskWrap">
              <div style="font-size:11.5px;font-weight:800;color:#1e3a8a;margin-bottom:5px;">कौन-से परीक्षा कॉलम के अंक छापें:</div>
              <div id="mldExamColMaskGrid" style="display:flex;flex-wrap:wrap;gap:6px;"></div>
            </div>
            <div style="display:grid;gap:6px;">
              <label style="font-size:11.5px;font-weight:800;color:#1e3a8a;">केवल चुनी हुई पंक्तियाँ अपडेट करें (वैकल्पिक — S.N., जैसे: 2, 5-8):</label>
              <input type="text" id="mldRowsFilterInp" placeholder="खाली = सभी पंक्तियाँ (उदाहरण: 3, 7-10)" style="width:100%;min-height:40px;padding:6px 9px;border-radius:8px;border:1px solid #93c5fd;font-weight:700;" />
            </div>
            <label style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:7px 9px;border-radius:8px;background:#ffffff;border:1px solid #cbd5e1;cursor:pointer;">
              <span style="font-size:12px;font-weight:700;color:#0f172a;">सफ़ेद बैकग्राउंड मास्क (गलत छपे अंक/नाम ढकने हेतु)</span>
              <input type="checkbox" id="mldWhiteoutChk" style="width:18px;height:18px;accent-color:#1a4d8f;flex-shrink:0;" />
            </label>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
              <div>
                <label style="font-size:11.5px;font-weight:800;color:#1e3a8a;">क्षैतिज खिसकाव X (mm)</label>
                <input type="number" id="mldOffXInp" step="0.5" min="-15" max="15" value="0" style="width:100%;min-height:40px;padding:5px 8px;border-radius:8px;border:1px solid #93c5fd;font-weight:700;" />
              </div>
              <div>
                <label style="font-size:11.5px;font-weight:800;color:#1e3a8a;">लंबवत खिसकाव Y (mm)</label>
                <input type="number" id="mldOffYInp" step="0.5" min="-15" max="15" value="0" style="width:100%;min-height:40px;padding:5px 8px;border-radius:8px;border:1px solid #93c5fd;font-weight:700;" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div style="padding:10px 14px;background:#f8fafc;border-top:1px solid #e2e8f0;display:flex;flex-direction:column;gap:6px;">
        <div style="display:grid;grid-template-columns:1fr 1.25fr;gap:8px;">
          <button type="button" id="mldBlankPdfBtn" class="btn btn-outline" style="min-height:46px;font-weight:800;">🖨️ खाली शीट</button>
          <button type="button" id="mldGeneratePdfBtn" class="btn btn-primary" style="min-height:46px;font-weight:800;">📥 Marks List PDF</button>
        </div>
        <button type="button" id="mldCancelBtn" class="btn btn-soft btn-sm" style="min-height:40px;font-weight:700;">रद्द करें</button>
      </div>
    </div>
    <style>
      #vtExamMarksDesignerOverlay .mld-sec { background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:10px 12px; }
      #vtExamMarksDesignerOverlay .mld-sec-title { font-size:13px; font-weight:900; color:#1d4ed8; margin-bottom:7px; }
      #vtExamMarksDesignerOverlay .mld-chip { min-height:40px; border-radius:9px; border:1.2px solid #cbd5e1; background:#ffffff; color:#0f172a; font-size:12px; font-weight:700; cursor:pointer; padding:6px 8px; }
      #vtExamMarksDesignerOverlay .mld-chip.active { background:#1a4d8f; color:#ffffff; border-color:#123666; }
      #vtExamMarksDesignerOverlay .mld-mini-chip { min-height:36px; min-width:38px; border-radius:8px; border:1px solid #cbd5e1; background:#fff; color:#0f172a; font-size:12px; font-weight:700; cursor:pointer; padding:4px 8px; }
      #vtExamMarksDesignerOverlay .mld-mini-chip:hover { border-color:#1a4d8f; background:#eff6ff; }
      #vtExamMarksDesignerOverlay .mld-layer-chk { display:flex; align-items:center; gap:6px; padding:6px 8px; border-radius:8px; background:#ffffff; border:1px solid #bfdbfe; color:#0f172a; cursor:pointer; min-height:38px; }
      #vtExamMarksDesignerOverlay .mld-layer-chk input { width:16px; height:16px; accent-color:#1a4d8f; flex-shrink:0; }
    </style>
  `;
  document.body.appendChild(overlay);

  const q = (sel) => overlay.querySelector(sel);
  const close = () => overlay.remove();
  q("#mldCloseX").addEventListener("click", close);
  q("#mldCancelBtn").addEventListener("click", close);
  overlay.addEventListener("click", (ev) => { if (ev.target === overlay) close(); });

  const getAutoMaxes = () => {
    const sObj = classSubjects.find((s) => Number(s.id) === Number(state.selectedSubjectId));
    const labels = [state.test1Label, state.test2Label, state.halfYearlyLabel, state.test3Label, state.test5Label];
    return labels.map((l) => (l && sObj && state.autoMaxMarksFromSubject)
      ? resolveAutoMaxForCol(l, schoolClass.id, sObj, examsList, examDefinitions)
      : "");
  };

  const refreshAutoPreview = () => {
    const autoMaxes = getAutoMaxes();
    const sObj = classSubjects.find((s) => Number(s.id) === Number(state.selectedSubjectId));
    const labels = state.testColumnCount === 4
      ? [state.test1Label, state.test2Label, state.halfYearlyLabel, state.test3Label]
      : [state.test1Label, state.test2Label, state.halfYearlyLabel, state.test3Label, state.test5Label];
    const manuals = state.testColumnCount === 4
      ? [state.col1MaxMarks, state.col2MaxMarks, state.col3MaxMarks, state.col4MaxMarks]
      : [state.col1MaxMarks, state.col2MaxMarks, state.col3MaxMarks, state.col4MaxMarks, state.col5MaxMarks];

    const previewEl = q("#mldAutoMaxPreview");
    if (!sObj) {
      previewEl.textContent = "कोई विषय नहीं चुना गया — PDF में Max Marks खाली रहेंगे (या नीचे Section 6 में मैन्युअल भरें)।";
    } else if (!state.autoMaxMarksFromSubject) {
      previewEl.textContent = "ऑटो Max Marks बंद है।";
    } else {
      const pairs = labels.map((l, i) => String(l || "").trim() ? `${l.trim()}: ${autoMaxes[i] || "—"}` : null).filter(Boolean);
      previewEl.textContent = pairs.length ? `विषय ऑटो Max → ${pairs.join(" • ")}` : "कोई सक्रिय परीक्षा कॉलम नहीं";
    }

    const nums = manuals.map((m, i) => {
      if (!String(labels[i] || "").trim()) return NaN;
      const eff = String(m || "").trim() || (state.autoMaxMarksFromSubject ? autoMaxes[i] : "");
      return eff !== "" ? Number(eff) : NaN;
    }).filter((n) => Number.isFinite(n) && n > 0);
    q("#mldTotalMaxVal").textContent = nums.length ? formatNumVal(nums.reduce((a, b) => a + b, 0)) : "खाली (Blank)";
  };

  const renderColsGrid = () => {
    const autoMaxes = getAutoMaxes();
    const defs = [
      { idx: 1, badge: "Col 1", tk: "test1Label", mk: "col1MaxMarks" },
      { idx: 2, badge: "Col 2", tk: "test2Label", mk: "col2MaxMarks" },
      { idx: 3, badge: "Col 3 (HY)", tk: "halfYearlyLabel", mk: "col3MaxMarks" },
      { idx: 4, badge: "Col 4", tk: "test3Label", mk: "col4MaxMarks" },
      { idx: 5, badge: "Col 5", tk: "test5Label", mk: "col5MaxMarks" }
    ].slice(0, state.testColumnCount);

    const grid = q("#mldColsGrid");
    grid.innerHTML = defs.map((d) => {
      const title = state[d.tk] || "";
      const active = Boolean(title.trim());
      const hint = !active ? "—" : (autoMaxes[d.idx - 1] ? `ऑटो: ${autoMaxes[d.idx - 1]}` : "खाली");
      return `
        <div style="border:1px solid ${active ? "#93c5fd" : "#cbd5e1"};background:${active ? "#fff" : "#f1f5f9"};border-radius:9px;padding:7px;display:grid;gap:5px;">
          <div style="display:flex;justify-content:space-between;font-size:11px;font-weight:800;color:${active ? "#1d4ed8" : "#64748b"};">
            <span>${d.badge}</span><span>${active ? "PDF में ✓" : "छूटेगा"}</span>
          </div>
          <input type="text" class="mld-col-title" data-tk="${d.tk}" value="${escapeHtml(title)}" placeholder="शीर्षक" style="padding:5px 7px;font-size:12px;" />
          <input type="text" inputmode="decimal" class="mld-col-max" data-mk="${d.mk}" value="${escapeHtml(state[d.mk] || "")}" placeholder="${escapeHtml(hint)}" style="padding:5px 7px;font-size:12px;" />
        </div>
      `;
    }).join("");

    grid.querySelectorAll(".mld-col-title").forEach((inp) => {
      inp.addEventListener("input", () => {
        state[inp.dataset.tk] = inp.value;
        refreshAutoPreview();
        if (state.overlayMode) renderOverlayExamMaskGrid();
      });
    });
    grid.querySelectorAll(".mld-col-max").forEach((inp) => {
      inp.addEventListener("input", () => {
        state[inp.dataset.mk] = inp.value.replace(/[^0-9.]/g, "").slice(0, 6);
        refreshAutoPreview();
      });
    });
    refreshAutoPreview();
    if (state.overlayMode) renderOverlayExamMaskGrid();
  };

  q("#mldSubjectSel").addEventListener("change", (e) => {
    state.selectedSubjectId = Number(e.target.value || 0);
    const sObj = classSubjects.find((s) => Number(s.id) === state.selectedSubjectId);
    state.subjectLabel = sObj ? `SUBJECT: ${String(sObj.subjectName || "").toUpperCase()}` : "SUBJECT: __________________";
    q("#mldSubjectLabelInp").value = state.subjectLabel;
    renderColsGrid();
  });
  q("#mldAutoMaxChk").addEventListener("change", (e) => { state.autoMaxMarksFromSubject = e.target.checked; renderColsGrid(); });
  q("#mldLayout2Btn").addEventListener("click", () => { state.isSingleColumn = false; q("#mldLayout2Btn").classList.add("active"); q("#mldLayout1Btn").classList.remove("active"); });
  q("#mldLayout1Btn").addEventListener("click", () => { state.isSingleColumn = true; q("#mldLayout1Btn").classList.add("active"); q("#mldLayout2Btn").classList.remove("active"); });
  q("#mldEnrolledOnlyChk").addEventListener("change", (e) => { state.fillRemainingRowsWithBlanks = !e.target.checked; });
  q("#mldRowsPerColInp").addEventListener("input", (e) => { state.rowsPerColumn = Math.max(5, Math.min(200, Number(e.target.value || 30))); });
  overlay.querySelectorAll(".mld-rpc-chip").forEach((b) => b.addEventListener("click", () => { state.rowsPerColumn = Number(b.dataset.n); q("#mldRowsPerColInp").value = b.dataset.n; }));
  overlay.querySelectorAll(".mld-rh-chip").forEach((b) => b.addEventListener("click", () => {
    state.rowHeight = Number(b.dataset.h); q("#mldRowHLbl").textContent = b.dataset.h;
    overlay.querySelectorAll(".mld-rh-chip").forEach((x) => x.classList.toggle("active", x === b));
  }));
  overlay.querySelectorAll(".mld-fs-chip").forEach((b) => b.addEventListener("click", () => {
    state.fontSize = Number(b.dataset.fs); q("#mldFontLbl").textContent = b.dataset.fs;
    overlay.querySelectorAll(".mld-fs-chip").forEach((x) => x.classList.toggle("active", x === b));
  }));
  q("#mldBlankRowsInp").addEventListener("input", (e) => { state.blankRowsCount = Math.max(1, Math.min(500, Number(e.target.value || 63))); });
  overlay.querySelectorAll(".mld-br-chip").forEach((b) => b.addEventListener("click", () => { state.blankRowsCount = Number(b.dataset.n); q("#mldBlankRowsInp").value = b.dataset.n; }));
  q("#mldSchoolNameInp").addEventListener("input", (e) => { state.schoolName = e.target.value; });
  q("#mldDocTitleInp").addEventListener("input", (e) => { state.documentTitle = e.target.value; });
  q("#mldSubjectLabelInp").addEventListener("input", (e) => { state.subjectLabel = e.target.value; });
  q("#mldClassLabelInp").addEventListener("input", (e) => { state.classLabel = e.target.value; });
  q("#mldDateInp").addEventListener("input", (e) => { state.footerDateLabel = e.target.value; });
  q("#mldSignInp").addEventListener("input", (e) => { state.footerSignLabel = e.target.value; });
  q("#mldCol4Btn").addEventListener("click", () => { state.testColumnCount = 4; q("#mldCol4Btn").classList.add("active"); q("#mldCol5Btn").classList.remove("active"); renderColsGrid(); });
  q("#mldCol5Btn").addEventListener("click", () => { state.testColumnCount = 5; q("#mldCol5Btn").classList.add("active"); q("#mldCol4Btn").classList.remove("active"); renderColsGrid(); });
  overlay.querySelectorAll(".mld-sc-chip").forEach((b) => b.addEventListener("click", () => {
    state.creditScale = Number(b.dataset.sc); q("#mldScaleLbl").textContent = String(Math.round(state.creditScale * 100));
    overlay.querySelectorAll(".mld-sc-chip").forEach((x) => x.classList.toggle("active", x === b));
  }));
  overlay.querySelectorAll(".mld-op-chip").forEach((b) => b.addEventListener("click", () => {
    state.creditOpacity = Number(b.dataset.op); q("#mldOpLbl").textContent = String(Math.round(state.creditOpacity * 100));
    overlay.querySelectorAll(".mld-op-chip").forEach((x) => x.classList.toggle("active", x === b));
  }));

  const renderOverlayVisualPreview = () => {
    const host = q("#mldOverlayVisualPreview");
    if (!host || !state.overlayMode) return;
    const autoMaxes = getAutoMaxes();
    const rawTitles = state.testColumnCount === 4
      ? [state.test1Label, state.test2Label, state.halfYearlyLabel, state.test3Label]
      : [state.test1Label, state.test2Label, state.halfYearlyLabel, state.test3Label, state.test5Label];
    const rawMaxes = state.testColumnCount === 4
      ? [state.col1MaxMarks, state.col2MaxMarks, state.col3MaxMarks, state.col4MaxMarks]
      : [state.col1MaxMarks, state.col2MaxMarks, state.col3MaxMarks, state.col4MaxMarks, state.col5MaxMarks];
    const activeCols = [];
    rawTitles.forEach((t, idx) => {
      const label = String(t || "").trim();
      if (!label) return;
      const effMax = String(rawMaxes[idx] || "").trim() || (state.autoMaxMarksFromSubject ? String(autoMaxes[idx] || "").trim() : "");
      activeCols.push({ label, max: effMax, slotIdx: idx });
    });
    const numMaxes = activeCols.map((c) => Number(c.max)).filter((n) => Number.isFinite(n) && n > 0);
    const totalMaxStr = numMaxes.length ? formatNumVal(numMaxes.reduce((a, b) => a + b, 0)) : "";

    const sampleStudents = sortStudentsNaturally(activeStudents).slice(0, 6);
    const dupSet = buildDuplicateNameSet(sortStudentsNaturally(activeStudents));
    const subId = Number(state.selectedSubjectId || 0);
    const filterSet = parseSelectedRowsSet(state.selectedRowsFilter);
    const cellMap = state.overlayCellEnabledMap || {};
    const woSet = new Set(Array.isArray(state.overlayWhiteoutCells) ? state.overlayWhiteoutCells : []);
    const resolveOn = (key, defOn) => (Object.prototype.hasOwnProperty.call(cellMap, key) ? Boolean(cellMap[key]) : Boolean(defOn));
    const isWo = (key) => Boolean(state.whiteoutUpdatedCells) || woSet.has(key);

    const bStyle = state.printTableBorders ? "1px solid #1e293b" : "1px dashed #cbd5e1";
    const mkCellStyle = (on, wo, extra = "") => {
      if (!on) return `opacity:0.22;color:#475569;background:#f8fafc;border:${bStyle};cursor:pointer;${extra}`;
      if (wo) return `opacity:1;color:#0f172a;background:#ffffff;border:1.5px solid #1d4ed8;box-shadow:inset 0 0 0 1px #93c5fd;position:relative;cursor:pointer;${extra}`;
      return `opacity:1;color:#0f172a;background:#f0fdf4;border:${bStyle};cursor:pointer;${extra}`;
    };
    const wBadge = (on, wo) => (on && wo ? `<span style="position:absolute;top:0;right:0;background:#1d4ed8;color:#fff;font-size:7px;font-weight:900;padding:0 2px;line-height:9px;">W</span>` : "");

    const statsEl = q("#mldOverlayCellStats");
    const resetBtn = q("#mldResetCellsBtn");
    const customCount = Object.keys(cellMap).length;
    if (statsEl) {
      statsEl.innerHTML = `■ हरा = प्रिंट &nbsp;|&nbsp; W नीला = पुराना छिपाकर नया प्रिंट &nbsp;|&nbsp; □ हल्का = बंद` +
        (customCount || woSet.size ? ` &nbsp;<strong>(सेल: ${customCount}, W: ${woSet.size})</strong>` : "");
    }
    if (resetBtn) resetBtn.style.display = (customCount || woSet.size) ? "inline-flex" : "none";
    q("#mldTapModeSelectBtn")?.classList.toggle("active", !state.previewWhiteoutTapMode);
    q("#mldTapModeWhiteoutBtn")?.classList.toggle("active", Boolean(state.previewWhiteoutTapMode));

    const mkBtnStyle = (on) => on
      ? "opacity:1;color:#0f172a;background:" + (state.whiteoutUpdatedCells ? "#ffffff;box-shadow:inset 0 0 0 1px #93c5fd;" : "#f0fdf4;") + "cursor:pointer;"
      : "opacity:0.22;color:#475569;background:#f8fafc;cursor:pointer;";

    const hdrHtml = `
      <div class="mld-vp-toggle" data-layer="hdr" title="स्कूल हेडर चालू/बंद करें" style="text-align:center;padding:5px 6px;border:${state.printPageHeader ? "1.2px solid #16a34a" : "1px dashed #cbd5e1"};border-radius:6px;margin-bottom:4px;${mkBtnStyle(state.printPageHeader)}">
        <div style="font-size:10.5px;font-weight:900;line-height:1.2;">${escapeHtml(state.schoolName || "SCHOOL NAME")}</div>
        <div style="font-size:9px;font-weight:700;display:flex;justify-content:space-between;gap:6px;margin-top:2px;">
          <span>${escapeHtml(state.subjectLabel || "SUBJECT")}</span>
          <span>${escapeHtml(state.documentTitle || "EXAM MARKS LIST")}</span>
          <span>${escapeHtml(state.classLabel || "")}</span>
        </div>
      </div>`;

    const cellAttr = (key, on) => `class="mld-vp-cell" data-ckey="${escapeHtml(key)}" data-con="${on ? "1" : "0"}"`;
    const thSrOn = resolveOn("hdr:sr", state.printTableHeaders);
    const thRollOn = resolveOn("hdr:roll", state.printTableHeaders);
    const thNameOn = resolveOn("hdr:name", state.printTableHeaders);
    const thTotOn = resolveOn("hdr:total", state.printTableHeaders && state.printTotalColumn);
    const thCells = `
      <th ${cellAttr("hdr:sr", thSrOn)} style="${mkCellStyle(thSrOn, isWo("hdr:sr"), "padding:3px 4px;")}">S.N.${wBadge(thSrOn, isWo("hdr:sr"))}</th>
      <th ${cellAttr("hdr:roll", thRollOn)} style="${mkCellStyle(thRollOn, isWo("hdr:roll"), "padding:3px 4px;")}">Roll${wBadge(thRollOn, isWo("hdr:roll"))}</th>
      <th ${cellAttr("hdr:name", thNameOn)} style="${mkCellStyle(thNameOn, isWo("hdr:name"), "padding:3px 5px;text-align:left;")}">विद्यार्थी का नाम${wBadge(thNameOn, isWo("hdr:name"))}</th>
      ${activeCols.map((c) => {
        const k = `hdr:col:${c.slotIdx}`;
        const on = resolveOn(k, state.printTableHeaders && state.printMarks && state.printExamColMask[c.slotIdx] !== false);
        return `<th ${cellAttr(k, on)} style="${mkCellStyle(on, isWo(k), "padding:3px 4px;")}">${escapeHtml(c.label)}${wBadge(on, isWo(k))}</th>`;
      }).join("")}
      <th ${cellAttr("hdr:total", thTotOn)} style="${mkCellStyle(thTotOn, isWo("hdr:total"), "padding:3px 4px;")}">Total${wBadge(thTotOn, isWo("hdr:total"))}</th>`;

    const maxNameOn = resolveOn("max:name", state.printTableHeaders);
    const maxTotOn = resolveOn("max:total", state.printTableHeaders && state.printTotalColumn);
    const maxRowHtml = `
      <tr>
        <th style="border:${bStyle};background:#f8fafc;opacity:0.35;"></th>
        <th style="border:${bStyle};background:#f8fafc;opacity:0.35;"></th>
        <th ${cellAttr("max:name", maxNameOn)} style="${mkCellStyle(maxNameOn, isWo("max:name"), "padding:2px 5px;font-size:8.5px;")}">Max${wBadge(maxNameOn, isWo("max:name"))}</th>
        ${activeCols.map((c) => {
          const k = `max:col:${c.slotIdx}`;
          const on = resolveOn(k, state.printTableHeaders && state.printMarks && state.printExamColMask[c.slotIdx] !== false);
          return `<th ${cellAttr(k, on)} style="${mkCellStyle(on, isWo(k), "padding:2px 4px;font-size:8.5px;")}">${c.max ? escapeHtml(c.max) : "—"}${wBadge(on, isWo(k))}</th>`;
        }).join("")}
        <th ${cellAttr("max:total", maxTotOn)} style="${mkCellStyle(maxTotOn, isWo("max:total"), "padding:2px 4px;font-size:8.5px;")}">${totalMaxStr ? escapeHtml(totalMaxStr) : "—"}${wBadge(maxTotOn, isWo("max:total"))}</th>
      </tr>`;

    const bodyRows = (sampleStudents.length ? sampleStudents : [null]).map((stu, i) => {
      const sr = i + 1;
      const rowOk = !filterSet || filterSet.has(sr);
      const nameTxt = stu ? escapeHtml(formatStudentName(stu, dupSet, state.isSingleColumn)) : "कोई छात्र नहीं";
      const rel = stu ? (isGirlStudent(stu) ? "D/o" : "S/o") : "";
      const fSub = stu && state.isSingleColumn && stu.fatherName ? `<div style="font-size:8px;font-weight:500;">${rel} ${escapeHtml(stu.fatherName)}</div>` : "";
      let allEntered = Boolean(stu && subId > 0 && activeCols.length > 0);
      let sum = 0; let hasNum = false;
      const markCells = activeCols.map((c) => {
        const mv = (stu && subId > 0) ? resolveStudentMarkForCol(stu.id, subId, c.label, schoolClass?.id, examsList, examDefinitions, allMarks) : "";
        if (mv === "") allEntered = false;
        else if (mv !== "Ab") { const n = Number(mv); if (Number.isFinite(n)) { sum += n; hasNum = true; } }
        const ck = `cell:${sr}:col:${c.slotIdx}`;
        const on = resolveOn(ck, rowOk && state.printMarks && state.printExamColMask[c.slotIdx] !== false);
        return `<td ${cellAttr(ck, on)} style="${mkCellStyle(on, isWo(ck), "padding:2.5px 4px;text-align:center;font-weight:700;")}">${mv !== "" ? escapeHtml(mv) : "—"}${wBadge(on, isWo(ck))}</td>`;
      }).join("");
      const totStr = allEntered && hasNum ? formatNumVal(sum) : "—";
      const srK = `cell:${sr}:sr`;
      const rollK = `cell:${sr}:roll`;
      const nameK = `cell:${sr}:name`;
      const totK = `cell:${sr}:total`;
      const srOn = resolveOn(srK, rowOk && state.printSerialAndRoll);
      const rollOn = resolveOn(rollK, rowOk && state.printSerialAndRoll);
      const nameOn = resolveOn(nameK, rowOk && state.printStudentNames);
      const totOn = resolveOn(totK, rowOk && state.printTotalColumn);
      return `<tr>
        <td ${cellAttr(srK, srOn)} style="${mkCellStyle(srOn, isWo(srK), "padding:2.5px 4px;text-align:center;")}">${sr}${wBadge(srOn, isWo(srK))}</td>
        <td ${cellAttr(rollK, rollOn)} style="${mkCellStyle(rollOn, isWo(rollK), "padding:2.5px 4px;text-align:center;")}">${stu?.rollNo ? escapeHtml(stu.rollNo) : "—"}${wBadge(rollOn, isWo(rollK))}</td>
        <td ${cellAttr(nameK, nameOn)} style="${mkCellStyle(nameOn, isWo(nameK), "padding:2.5px 5px;font-weight:700;min-width:110px;")}">${nameTxt}${fSub}${wBadge(nameOn, isWo(nameK))}</td>
        ${markCells}
        <td ${cellAttr(totK, totOn)} style="${mkCellStyle(totOn, isWo(totK), "padding:2.5px 4px;text-align:center;font-weight:800;")}">${escapeHtml(totStr)}${wBadge(totOn, isWo(totK))}</td>
      </tr>`;
    }).join("");

    const footerHtml = `
      <div class="mld-vp-toggle" data-layer="footer" title="फ़ुटर चालू/बंद करें" style="display:flex;justify-content:space-between;font-size:9px;font-weight:700;padding:4px 6px;margin-top:4px;border:${state.printFooter ? "1.2px solid #16a34a" : "1px dashed #cbd5e1"};border-radius:6px;${mkBtnStyle(state.printFooter)}">
        <span>${escapeHtml(state.footerDateLabel || "Date: ___ ___ ______")}</span>
        <span>${escapeHtml(state.footerSignLabel || "Signature")}</span>
      </div>`;

    const borderTogglePill = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;font-size:10px;font-weight:700;color:#334155;">
        <span>दिखाए गए: प्रथम ${sampleStudents.length} / ${activeStudents.length} वास्तविक छात्र${subId > 0 ? "" : " (विषय चुनने पर वास्तविक अंक दिखेंगे)"}</span>
        <button type="button" class="mld-vp-toggle mld-mini-chip" data-layer="borders" style="font-size:10px;min-height:28px;padding:2px 8px;border-color:${state.printTableBorders ? "#16a34a" : "#cbd5e1"};color:${state.printTableBorders ? "#15803d" : "#64748b"};">बॉर्डर: ${state.printTableBorders ? "ON" : "OFF"}</button>
      </div>`;

    host.innerHTML = `${hdrHtml}<table style="width:100%;border-collapse:collapse;font-size:9.5px;background:#fff;"><thead><tr>${thCells}</tr>${maxRowHtml}</thead><tbody>${bodyRows}</tbody></table>${footerHtml}${borderTogglePill}`;

    host.querySelectorAll(".mld-vp-cell").forEach((el) => {
      el.addEventListener("click", (ev) => {
        ev.preventDefault();
        const key = el.dataset.ckey;
        const curOn = el.dataset.con === "1";
        if (!key) return;
        if (!state.overlayCellEnabledMap || typeof state.overlayCellEnabledMap !== "object") state.overlayCellEnabledMap = {};
        const nextWoSet = new Set(Array.isArray(state.overlayWhiteoutCells) ? state.overlayWhiteoutCells : []);
        if (state.previewWhiteoutTapMode) {
          if (nextWoSet.has(key)) nextWoSet.delete(key);
          else {
            nextWoSet.add(key);
            state.overlayCellEnabledMap[key] = true;
          }
        } else {
          const nextOn = !curOn;
          state.overlayCellEnabledMap[key] = nextOn;
          if (!nextOn) nextWoSet.delete(key);
        }
        state.overlayWhiteoutCells = Array.from(nextWoSet);
        renderOverlayVisualPreview();
      });
    });

    host.querySelectorAll(".mld-vp-toggle").forEach((el) => {
      el.addEventListener("click", (ev) => {
        ev.preventDefault();
        const layer = el.dataset.layer;
        if (layer === "hdr") state.printPageHeader = !state.printPageHeader;
        else if (layer === "borders") state.printTableBorders = !state.printTableBorders;
        else if (layer === "footer") state.printFooter = !state.printFooter;
        syncOverlayCheckboxesFromState();
      });
    });
  };

  const renderOverlayExamMaskGrid = () => {
    const grid = q("#mldExamColMaskGrid");
    if (!grid) return;
    const labels = state.testColumnCount === 4
      ? [state.test1Label, state.test2Label, state.halfYearlyLabel, state.test3Label]
      : [state.test1Label, state.test2Label, state.halfYearlyLabel, state.test3Label, state.test5Label];
    const items = labels
      .map((lbl, idx) => ({ lbl: String(lbl || "").trim(), idx }))
      .filter((x) => x.lbl.length > 0);
    if (!items.length) {
      grid.innerHTML = `<span style="font-size:11.5px;color:#475569;">कोई सक्रिय परीक्षा कॉलम नहीं</span>`;
      return;
    }
    grid.innerHTML = items.map((x) => {
      const checked = state.printExamColMask[x.idx] !== false;
      return `<label class="mld-layer-chk" style="padding:5px 9px;font-size:12px;"><input type="checkbox" class="mld-ec-mask" data-idx="${x.idx}" ${checked ? "checked" : ""} /> ${escapeHtml(x.lbl)}</label>`;
    }).join("");
    grid.querySelectorAll(".mld-ec-mask").forEach((chk) => {
      chk.addEventListener("change", () => {
        state.printExamColMask[Number(chk.dataset.idx)] = chk.checked;
        renderOverlayVisualPreview();
      });
    });
    renderOverlayVisualPreview();
  };

  const syncOverlayCheckboxesFromState = () => {
    q("#mldPrHdr").checked = state.printPageHeader;
    q("#mldPrBorders").checked = state.printTableBorders;
    q("#mldPrTh").checked = state.printTableHeaders;
    q("#mldPrSrRoll").checked = state.printSerialAndRoll;
    q("#mldPrNames").checked = state.printStudentNames;
    q("#mldPrMarks").checked = state.printMarks;
    q("#mldPrTotal").checked = state.printTotalColumn;
    q("#mldPrFooter").checked = state.printFooter;
    q("#mldWhiteoutChk").checked = state.whiteoutUpdatedCells;
    renderOverlayExamMaskGrid();
  };

  q("#mldOverlayModeChk")?.addEventListener("change", (e) => {
    state.overlayMode = e.target.checked;
    const ctrl = q("#mldOverlayControls");
    if (ctrl) ctrl.style.display = state.overlayMode ? "flex" : "none";
    if (state.overlayMode) renderOverlayExamMaskGrid();
  });
  q("#mldApplyLastLayoutBtn")?.addEventListener("click", () => {
    if (!lastLayoutSnapshot) return;
    state.isSingleColumn = Boolean(lastLayoutSnapshot.isSingleColumn);
    q("#mldLayout1Btn").classList.toggle("active", state.isSingleColumn);
    q("#mldLayout2Btn").classList.toggle("active", !state.isSingleColumn);
    state.rowsPerColumn = Number(lastLayoutSnapshot.rowsPerColumn || 30);
    q("#mldRowsPerColInp").value = String(state.rowsPerColumn);
    state.rowHeight = Number(lastLayoutSnapshot.rowHeight || 22);
    q("#mldRowHLbl").textContent = String(state.rowHeight);
    overlay.querySelectorAll(".mld-rh-chip").forEach((x) => x.classList.toggle("active", Number(x.dataset.h) === state.rowHeight));
    state.fontSize = Number(lastLayoutSnapshot.fontSize || 8.5);
    q("#mldFontLbl").textContent = String(state.fontSize);
    overlay.querySelectorAll(".mld-fs-chip").forEach((x) => x.classList.toggle("active", Number(x.dataset.fs) === state.fontSize));
    state.testColumnCount = lastLayoutSnapshot.testColumnCount === 4 ? 4 : 5;
    q("#mldCol4Btn").classList.toggle("active", state.testColumnCount === 4);
    q("#mldCol5Btn").classList.toggle("active", state.testColumnCount === 5);
    state.test1Label = lastLayoutSnapshot.test1Label || "";
    state.test2Label = lastLayoutSnapshot.test2Label || "";
    state.halfYearlyLabel = lastLayoutSnapshot.halfYearlyLabel || "";
    state.test3Label = lastLayoutSnapshot.test3Label || "";
    state.test5Label = lastLayoutSnapshot.test5Label || "";
    state.fillRemainingRowsWithBlanks = Boolean(lastLayoutSnapshot.fillRemainingRowsWithBlanks);
    q("#mldEnrolledOnlyChk").checked = !state.fillRemainingRowsWithBlanks;
    state.blankRowsCount = Number(lastLayoutSnapshot.blankRowsCount || 63);
    q("#mldBlankRowsInp").value = String(state.blankRowsCount);
    renderColsGrid();
    renderOverlayExamMaskGrid();
    showToast("पिछले प्रिंट का लेआउट, पंक्ति संख्या और कॉलम सेटिंग्स लागू हो गईं ✓");
  });
  q("#mldTapModeSelectBtn")?.addEventListener("click", () => {
    state.previewWhiteoutTapMode = false;
    renderOverlayVisualPreview();
  });
  q("#mldTapModeWhiteoutBtn")?.addEventListener("click", () => {
    state.previewWhiteoutTapMode = true;
    renderOverlayVisualPreview();
  });
  q("#mldResetCellsBtn")?.addEventListener("click", () => {
    state.overlayCellEnabledMap = {};
    state.overlayWhiteoutCells = [];
    renderOverlayVisualPreview();
  });
  overlay.querySelectorAll(".mld-ov-preset").forEach((btn) => btn.addEventListener("click", () => {
    const p = btn.dataset.preset;
    state.overlayCellEnabledMap = {};
    state.overlayWhiteoutCells = [];
    if (p === "all") {
      state.printPageHeader = true; state.printTableBorders = true; state.printTableHeaders = true;
      state.printSerialAndRoll = true; state.printStudentNames = true; state.printMarks = true;
      state.printTotalColumn = true; state.printFooter = true;
      state.printExamColMask = [true, true, true, true, true];
    } else if (p === "marks_only") {
      state.printPageHeader = false; state.printTableBorders = false; state.printTableHeaders = false;
      state.printSerialAndRoll = false; state.printStudentNames = false; state.printMarks = true;
      state.printTotalColumn = true; state.printFooter = false;
      state.printExamColMask = [true, true, true, true, true];
    } else if (p === "names_marks") {
      state.printPageHeader = false; state.printTableBorders = false; state.printTableHeaders = false;
      state.printSerialAndRoll = true; state.printStudentNames = true; state.printMarks = true;
      state.printTotalColumn = true; state.printFooter = false;
      state.printExamColMask = [true, true, true, true, true];
    }
    syncOverlayCheckboxesFromState();
  }));
  q("#mldPrHdr")?.addEventListener("change", (e) => { state.printPageHeader = e.target.checked; renderOverlayVisualPreview(); });
  q("#mldPrBorders")?.addEventListener("change", (e) => { state.printTableBorders = e.target.checked; renderOverlayVisualPreview(); });
  q("#mldPrTh")?.addEventListener("change", (e) => { state.printTableHeaders = e.target.checked; renderOverlayVisualPreview(); });
  q("#mldPrSrRoll")?.addEventListener("change", (e) => { state.printSerialAndRoll = e.target.checked; renderOverlayVisualPreview(); });
  q("#mldPrNames")?.addEventListener("change", (e) => { state.printStudentNames = e.target.checked; renderOverlayVisualPreview(); });
  q("#mldPrMarks")?.addEventListener("change", (e) => { state.printMarks = e.target.checked; renderOverlayVisualPreview(); });
  q("#mldPrTotal")?.addEventListener("change", (e) => { state.printTotalColumn = e.target.checked; renderOverlayVisualPreview(); });
  q("#mldPrFooter")?.addEventListener("change", (e) => { state.printFooter = e.target.checked; renderOverlayVisualPreview(); });
  q("#mldWhiteoutChk")?.addEventListener("change", (e) => { state.whiteoutUpdatedCells = e.target.checked; renderOverlayVisualPreview(); });
  q("#mldRowsFilterInp")?.addEventListener("input", (e) => { state.selectedRowsFilter = e.target.value; renderOverlayVisualPreview(); });
  q("#mldOffXInp")?.addEventListener("input", (e) => { state.overlayOffsetXMm = Math.max(-15, Math.min(15, Number(e.target.value || 0))); });
  q("#mldOffYInp")?.addEventListener("input", (e) => { state.overlayOffsetYMm = Math.max(-15, Math.min(15, Number(e.target.value || 0))); });

  const generate = (blankOnly) => {
    saveLastMarksListLayout(schoolClass?.id, state);
    const cfg = {
      ...state,
      printExamColMask: [...state.printExamColMask],
      overlayCellEnabledMap: { ...(state.overlayCellEnabledMap || {}) },
      overlayWhiteoutCells: [...(state.overlayWhiteoutCells || [])],
      autoMaxes: getAutoMaxes()
    };
    // Hide (do NOT destroy) designer popup so Back/Close from PDF preview returns directly here with all settings intact
    overlay.style.display = "none";
    const docHtml = buildMarksListPrintableHtml({
      schoolClass,
      students: activeStudents,
      blankOnly,
      config: cfg,
      examsList,
      examDefinitions,
      allMarks
    });
    const suffix = cfg.overlayMode ? " (Overprint)" : "";
    const title = blankOnly ? `Exam Marks List (Blank)${suffix} — ${clsDisp}` : `Exam Marks List${suffix} — ${clsDisp}`;
    openMarksListPreviewAndShare({
      docHtml,
      title,
      subtitle: blankOnly ? `${cfg.blankRowsCount} रिक्त पंक्तियाँ` : `${activeStudents.length} छात्र`,
      session,
      onClose: () => {
        if (document.body.contains(overlay)) {
          overlay.style.display = "flex";
        }
      }
    });
  };

  q("#mldBlankPdfBtn").addEventListener("click", () => generate(true));
  q("#mldGeneratePdfBtn").addEventListener("click", () => generate(false));

  renderColsGrid();
}
