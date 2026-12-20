// Orphaned Class-Change Data Detector & Resolver (Exact Android Parity)
// Detects Attendance, Homework Checks, and Exam Marks stranded in an old class after promotion/demotion
// within the active session. Admin/Standard User can open the resolver modal; Class Teacher sees read-only alert.

import { PRIMARY_RTDB_URL } from "./firebase-config.js";
import { rtdbGet, rtdbPatch, rtdbDelete, escapeHtml, showToast } from "./vidyatrack-core.js";

function sanitizeKey(raw) {
  return String(raw || "active_session").trim().replace(/[.#$\[\]\/]/g, "_");
}

function toList(raw) {
  if (!raw || typeof raw !== "object") return [];
  return Object.entries(raw)
    .map(([k, v]) => (v && typeof v === "object" ? { _key: k, ...v } : null))
    .filter(Boolean);
}

function fmtMark(v) {
  const r = Math.round(Number(v || 0) * 100) / 100;
  return r % 1 === 0 ? String(Math.round(r)) : String(r);
}

export async function computeOrphanedClassChangeAlerts(session) {
  if (!session) return { alerts: [], classes: [], subjects: [], exams: [] };
  const dataUrl = String(session.dataUrl || PRIMARY_RTDB_URL).replace(/\/+$/, "");
  const nodeName = String(session.nodeName || "School_Data").trim() || "School_Data";
  const webApiKey = String(session.webApiKey || "").trim();
  const sessKey = sanitizeKey(session.activeSessionName || "active_session");
  const base = `${nodeName}/${sessKey}`;

  const [rawStu, rawCls, rawSub, rawEx, rawAtt, rawHw, rawMk] = await Promise.all([
    rtdbGet(dataUrl, `${base}/students`, webApiKey).catch(() => null),
    rtdbGet(dataUrl, `${base}/classes`, webApiKey).catch(() => null),
    rtdbGet(dataUrl, `${base}/subjects`, webApiKey).catch(() => null),
    rtdbGet(dataUrl, `${base}/exams`, webApiKey).catch(() => null),
    rtdbGet(dataUrl, `${base}/attendance`, webApiKey).catch(() => null),
    rtdbGet(dataUrl, `${base}/homework_checks`, webApiKey).catch(() => null),
    rtdbGet(dataUrl, `${base}/exam_marks`, webApiKey).catch(() => null)
  ]);

  const students = toList(rawStu);
  const classes = toList(rawCls);
  const subjects = toList(rawSub);
  const exams = toList(rawEx);
  const attendance = toList(rawAtt);
  const homework = toList(rawHw);
  const marks = toList(rawMk);

  const classMap = new Map(classes.map((c) => [Number(c.id), c]));
  const subjectMap = new Map(subjects.map((s) => [Number(s.id), s]));
  const studentMap = new Map(students.map((s) => [Number(s.id), s]));
  const examMap = new Map(exams.map((e) => [Number(e.id), e]));

  const isDiffClass = (oldCid, newCid) => {
    const oId = Number(oldCid || 0);
    const nId = Number(newCid || 0);
    if (!oId || !nId || oId === nId) return false;
    const o = classMap.get(oId);
    const n = classMap.get(nId);
    if (!o || !n) return false;
    return String(o.className || "").trim().toLowerCase() !== String(n.className || "").trim().toLowerCase();
  };

  const clsLabel = (cid) => {
    const c = classMap.get(Number(cid));
    if (!c) return `कक्षा #${cid}`;
    const sec = String(c.section || "").trim();
    return `${c.className || ""}${sec ? ` (${sec})` : ""}`.trim();
  };

  const bundleMap = new Map();
  const ensureBundle = (oldCid, stu) => {
    const key = `${oldCid}__${stu.id}`;
    if (!bundleMap.has(key)) {
      bundleMap.set(key, {
        oldClassId: Number(oldCid),
        oldClassLabel: clsLabel(oldCid),
        newClassId: Number(stu.classId),
        newClassLabel: clsLabel(stu.classId),
        student: stu,
        attendances: [],
        homeworkChecks: [],
        examMarks: []
      });
    }
    return bundleMap.get(key);
  };

  for (const a of attendance) {
    if (String(a.targetType || "").toUpperCase() !== "STUDENT") continue;
    const stu = studentMap.get(Number(a.targetId));
    if (!stu) continue;
    if (isDiffClass(a.classId, stu.classId)) {
      ensureBundle(Number(a.classId), stu).attendances.push(a);
    }
  }

  for (const h of homework) {
    const stu = studentMap.get(Number(h.studentId));
    if (!stu) continue;
    if (isDiffClass(h.classId, stu.classId)) {
      ensureBundle(Number(h.classId), stu).homeworkChecks.push(h);
    }
  }

  for (const m of marks) {
    const ex = examMap.get(Number(m.examId));
    const stu = studentMap.get(Number(m.studentId));
    if (!ex || !stu) continue;
    if (isDiffClass(ex.classId, stu.classId)) {
      const subObj = subjectMap.get(Number(m.subjectId)) || subjectMap.get(Number(ex.subjectId));
      ensureBundle(Number(ex.classId), stu).examMarks.push({
        mark: m,
        oldExam: ex,
        oldSubjectName: subObj?.subjectName || `विषय #${m.subjectId || ex.subjectId}`
      });
    }
  }

  const byOld = new Map();
  for (const b of bundleMap.values()) {
    if (!byOld.has(b.oldClassId)) byOld.set(b.oldClassId, []);
    byOld.get(b.oldClassId).push(b);
  }

  const alerts = Array.from(byOld.entries()).map(([oldCid, bundles]) => {
    const hasHomework = bundles.some((b) => b.homeworkChecks.length > 0);
    const hasExamMarks = bundles.some((b) => b.examMarks.length > 0);
    const hasAttendance = bundles.some((b) => b.attendances.length > 0);
    const parts = [];
    if (hasHomework) parts.push("होमवर्क डाटा");
    if (hasExamMarks) parts.push("परीक्षा अंक");
    if (hasAttendance) parts.push("हाजिरी");
    const studentCount = new Set(bundles.map((b) => Number(b.student.id))).size;
    const oldClassLabel = clsLabel(oldCid);
    return {
      oldClassId: oldCid,
      oldClassLabel,
      studentCount,
      hasHomework,
      hasExamMarks,
      hasAttendance,
      messageHi: `इस कक्षा (${oldClassLabel}) से ${studentCount} विद्यार्थी (विद्यार्थियों) को अन्य कक्षा में प्रमोट/डिमोट किया गया है लेकिन उनके ${parts.join(", ")} डाटा को प्रमोट/डिमोट नहीं किया गया है।`,
      bundles: bundles.sort((a, b) => String(a.student.fullName || "").localeCompare(String(b.student.fullName || "")))
    };
  }).sort((a, b) => a.oldClassLabel.localeCompare(b.oldClassLabel));

  return { alerts, classes, subjects, exams };
}

export function openOrphanedDataResolverModal(session, dataBundle, initialOldClassId, onChanged) {
  document.getElementById("vtOrphanedModal")?.remove();
  const { alerts, subjects, exams } = dataBundle;
  if (!alerts || alerts.length === 0) return;

  const dataUrl = String(session.dataUrl || PRIMARY_RTDB_URL).replace(/\/+$/, "");
  const nodeName = String(session.nodeName || "School_Data").trim() || "School_Data";
  const webApiKey = String(session.webApiKey || "").trim();
  const sessKey = sanitizeKey(session.activeSessionName || "active_session");
  const base = `${nodeName}/${sessKey}`;
  const subjectMap = new Map(subjects.map((s) => [Number(s.id), s]));

  let activeOldId = alerts.some((a) => a.oldClassId === initialOldClassId) ? initialOldClassId : alerts[0].oldClassId;
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay open";
  overlay.id = "vtOrphanedModal";
  overlay.style.zIndex = "9992";
  document.body.appendChild(overlay);

  const render = () => {
    const active = alerts.find((a) => a.oldClassId === activeOldId) || alerts[0];
    if (!active) {
      overlay.remove();
      return;
    }
    overlay.innerHTML = `
      <div class="modal-box" style="max-width:760px;width:96%;max-height:92vh;display:flex;flex-direction:column;overflow:hidden;border-radius:16px;">
        <div class="modal-header" style="background:#bf360c;color:#fff;padding:12px 16px;">
          <div>
            <h3 style="margin:0;color:#fff;font-size:15.5px;">⚠️ प्रमोट/डिमोट बकाया डाटा सुधार</h3>
            <div style="font-size:11.5px;opacity:0.92;">पुरानी कक्षा का हाजिरी, होमवर्क व परीक्षा अंक हटाएं या नई कक्षा में ट्रांसफर करें</div>
          </div>
          <button type="button" class="btn btn-sm" id="vtOrphClose" style="min-height:40px;background:rgba(255,255,255,0.2);color:#fff;border:1px solid rgba(255,255,255,0.4);">✕</button>
        </div>
        <div class="modal-body" style="overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px;">
          ${alerts.length > 1 ? `
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              ${alerts.map((al) => `
                <button type="button" class="btn btn-sm vt-orph-tab ${al.oldClassId === active.oldClassId ? "btn-primary" : "btn-outline"}" data-cid="${al.oldClassId}" style="min-height:40px;">
                  ${escapeHtml(al.oldClassLabel)} (${al.studentCount})
                </button>
              `).join("")}
            </div>
          ` : ""}
          <div style="background:#fff3e0;border:1px solid #ef6c00;color:#7c2d12;border-radius:10px;padding:10px;font-size:12.5px;font-weight:700;">
            ${escapeHtml(active.messageHi)}
          </div>
          <div id="vtOrphBundles" style="display:flex;flex-direction:column;gap:10px;"></div>
        </div>
      </div>
    `;
    overlay.querySelector("#vtOrphClose")?.addEventListener("click", () => overlay.remove());
    overlay.querySelectorAll(".vt-orph-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        activeOldId = Number(btn.getAttribute("data-cid"));
        render();
      });
    });

    const mount = overlay.querySelector("#vtOrphBundles");
    active.bundles.forEach((b) => {
      const targetSubs = subjects.filter((s) => Number(s.classId) === b.newClassId);
      const targetExams = exams.filter((e) => Number(e.classId) === b.newClassId);
      const card = document.createElement("div");
      card.style.cssText = "border:1px solid #cbd5e1;border-radius:12px;padding:12px;background:#ffffff;display:flex;flex-direction:column;gap:10px;";

      let html = `
        <div>
          <div style="font-weight:800;font-size:14px;color:#0f172a;">${escapeHtml(b.student.fullName || "")} (रोल: ${escapeHtml(b.student.rollNo || "-")})</div>
          <div style="font-size:12px;color:#bf360c;font-weight:700;">${escapeHtml(b.oldClassLabel)} → ${escapeHtml(b.newClassLabel)}</div>
        </div>
      `;

      if (b.attendances.length > 0) {
        html += `
          <div style="background:#eff6ff;border:1px solid #93c5fd;border-radius:10px;padding:10px;">
            <div style="font-weight:800;font-size:12.5px;color:#1e3a8a;">हाजिरी रिकॉर्ड (${b.attendances.length})</div>
            <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm vt-att-mig" style="min-height:42px;flex:1;">नई कक्षा में ट्रांसफर करें</button>
              <button type="button" class="btn btn-outline btn-sm vt-att-del" style="min-height:42px;flex:1;color:#b91c1c;border-color:#b91c1c;">स्थायी रूप से हटाएं</button>
            </div>
          </div>
        `;
      }

      if (b.homeworkChecks.length > 0) {
        const hwGroups = new Map();
        b.homeworkChecks.forEach((h) => {
          const sid = Number(h.subjectId || 0);
          if (!hwGroups.has(sid)) hwGroups.set(sid, []);
          hwGroups.get(sid).push(h);
        });
        for (const [oldSubId, recs] of hwGroups.entries()) {
          const oldSubName = recs[0]?.subjectName || subjectMap.get(oldSubId)?.subjectName || `विषय #${oldSubId}`;
          const exact = targetSubs.find((s) => String(s.subjectName || "").trim().toLowerCase() === String(oldSubName).trim().toLowerCase());
          const defId = exact ? Number(exact.id) : (targetSubs[0] ? Number(targetSubs[0].id) : 0);
          html += `
            <div class="vt-hw-box" data-old-sid="${oldSubId}" style="background:#f0fdf4;border:1px solid #86efac;border-radius:10px;padding:10px;">
              <div style="font-weight:800;font-size:12.5px;color:#14532d;">होमवर्क: ${escapeHtml(oldSubName)} (${recs.length} जांच)</div>
              ${targetSubs.length > 0 ? `
                <select class="form-control vt-hw-sel" style="margin-top:6px;min-height:40px;">
                  ${targetSubs.map((s) => `<option value="${s.id}" ${Number(s.id) === defId ? "selected" : ""}>${escapeHtml(s.subjectName)}</option>`).join("")}
                </select>
              ` : `<div style="font-size:11.5px;color:#b91c1c;margin-top:4px;">नई कक्षा में कोई विषय उपलब्ध नहीं है।</div>`}
              <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">
                <button type="button" class="btn btn-primary btn-sm vt-hw-mig" ${targetSubs.length === 0 ? "disabled" : ""} style="min-height:42px;flex:1;">चयनित विषय में ट्रांसफर</button>
                <button type="button" class="btn btn-outline btn-sm vt-hw-del" style="min-height:42px;flex:1;color:#b91c1c;border-color:#b91c1c;">हटाएं</button>
              </div>
            </div>
          `;
        }
      }

      if (b.examMarks.length > 0) {
        b.examMarks.forEach((item, idx) => {
          const m = item.mark;
          const oldObt = Number(m.marksObtained || 0);
          const initEx = targetExams.find((e) => String(e.examName || "").trim().toLowerCase() === String(item.oldExam.examName || "").trim().toLowerCase()) || targetExams[0];
          const wMax = Number(initEx?.writtenMarks || 0);
          const oMax = Number(initEx?.oralMarks || 0);
          const exMax = Number(initEx?.maxMarks || m.maxMarks || 100);
          const usesSplit = initEx && (wMax > 0 || oMax > 0);
          const initW = usesSplit ? Math.min(wMax || exMax, Math.round(oldObt / 2)) : Math.min(exMax, oldObt);
          const initO = usesSplit ? Math.max(0, Math.min(oMax || exMax, oldObt - initW)) : 0;

          html += `
            <div class="vt-mk-box" data-idx="${idx}" style="background:#fff7ed;border:1px solid #fdba74;border-radius:10px;padding:10px;">
              <div style="font-weight:800;font-size:12.5px;color:#9a3412;">परीक्षा: ${escapeHtml(item.oldExam.examName)} • ${escapeHtml(item.oldSubjectName)}</div>
              <div style="font-size:11.5px;color:#475569;margin-top:2px;">पुराने अंक: <strong>${fmtMark(oldObt)} / ${Number(m.maxMarks || 100)}</strong></div>
              ${targetExams.length > 0 ? `
                <select class="form-control vt-mk-sel" style="margin-top:6px;min-height:40px;">
                  ${targetExams.map((ex) => {
                    const sn = subjectMap.get(Number(ex.subjectId))?.subjectName || "";
                    return `<option value="${ex.id}" data-max="${ex.maxMarks || 100}" data-w="${ex.writtenMarks || 0}" data-o="${ex.oralMarks || 0}" data-pass="${ex.passingMarks || 33}" data-sub="${ex.subjectId || 0}" ${initEx && ex.id === initEx.id ? "selected" : ""}>${escapeHtml(ex.examName)}${sn ? ` • ${escapeHtml(sn)}` : ""} (${ex.maxMarks || 100})</option>`;
                  }).join("")}
                </select>
                <div class="vt-mk-inputs" style="display:flex;gap:8px;margin-top:6px;">
                  ${usesSplit ? `
                    <div style="flex:1;"><label style="font-size:11px;font-weight:700;">लिखित (/${wMax})</label><input type="number" step="0.5" min="0" class="form-control vt-mk-w" value="${fmtMark(initW)}" /></div>
                    <div style="flex:1;"><label style="font-size:11px;font-weight:700;">मौखिक (/${oMax})</label><input type="number" step="0.5" min="0" class="form-control vt-mk-o" value="${fmtMark(initO)}" /></div>
                  ` : `
                    <div style="flex:1;"><label style="font-size:11px;font-weight:700;">कुल प्राप्तांक (/${exMax})</label><input type="number" step="0.5" min="0" class="form-control vt-mk-t" value="${fmtMark(initW)}" /></div>
                  `}
                </div>
              ` : `<div style="font-size:11.5px;color:#b91c1c;margin-top:4px;">नई कक्षा में अभी कोई परीक्षा नहीं है।</div>`}
              <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">
                <button type="button" class="btn btn-primary btn-sm vt-mk-mig" ${targetExams.length === 0 ? "disabled" : ""} style="min-height:42px;flex:1;">नई परीक्षा में ट्रांसफर</button>
                <button type="button" class="btn btn-outline btn-sm vt-mk-del" style="min-height:42px;flex:1;color:#b91c1c;border-color:#b91c1c;">हटाएं</button>
              </div>
            </div>
          `;
        });
      }

      card.innerHTML = html;

      // Attendance handlers
      card.querySelector(".vt-att-mig")?.addEventListener("click", async () => {
        for (const a of b.attendances) {
          await rtdbPatch(dataUrl, `${base}/attendance/${a._key}`, { classId: b.newClassId }, webApiKey);
        }
        showToast("हाजिरी नई कक्षा में ट्रांसफर हो गई ✓");
        overlay.remove();
        onChanged?.();
      });
      card.querySelector(".vt-att-del")?.addEventListener("click", async () => {
        if (!confirm(`${b.student.fullName} की ${b.attendances.length} हाजिरी स्थायी रूप से हटाएं?`)) return;
        for (const a of b.attendances) {
          await rtdbDelete(dataUrl, `${base}/attendance/${a._key}`, webApiKey);
        }
        showToast("हाजिरी स्थायी रूप से हटा दी गई।");
        overlay.remove();
        onChanged?.();
      });

      // Homework handlers
      card.querySelectorAll(".vt-hw-box").forEach((box) => {
        const oldSid = Number(box.getAttribute("data-old-sid"));
        const recs = b.homeworkChecks.filter((h) => Number(h.subjectId || 0) === oldSid);
        box.querySelector(".vt-hw-mig")?.addEventListener("click", async () => {
          const sel = box.querySelector(".vt-hw-sel");
          const tgtSubId = Number(sel?.value || 0);
          const tgtSub = subjectMap.get(tgtSubId);
          if (!tgtSub) return;
          for (const h of recs) {
            await rtdbPatch(dataUrl, `${base}/homework_checks/${h._key}`, {
              classId: b.newClassId,
              subjectId: Number(tgtSub.id),
              subjectName: tgtSub.subjectName || ""
            }, webApiKey);
          }
          showToast(`होमवर्क '${tgtSub.subjectName}' में ट्रांसफर हो गया ✓`);
          overlay.remove();
          onChanged?.();
        });
        box.querySelector(".vt-hw-del")?.addEventListener("click", async () => {
          if (!confirm(`इस विषय का ${recs.length} होमवर्क डाटा स्थायी रूप से हटाएं?`)) return;
          for (const h of recs) {
            await rtdbDelete(dataUrl, `${base}/homework_checks/${h._key}`, webApiKey);
          }
          showToast("होमवर्क डाटा हटा दिया गया।");
          overlay.remove();
          onChanged?.();
        });
      });

      // Exam mark handlers
      card.querySelectorAll(".vt-mk-box").forEach((box) => {
        const item = b.examMarks[Number(box.getAttribute("data-idx"))];
        const sel = box.querySelector(".vt-mk-sel");
        const inputsWrap = box.querySelector(".vt-mk-inputs");
        const rebuildInputs = () => {
          const opt = sel?.selectedOptions?.[0];
          if (!opt || !inputsWrap) return;
          const wMax = Number(opt.getAttribute("data-w") || 0);
          const oMax = Number(opt.getAttribute("data-o") || 0);
          const exMax = Number(opt.getAttribute("data-max") || 100);
          const oldObt = Math.min(exMax, Number(item.mark.marksObtained || 0));
          if (wMax > 0 || oMax > 0) {
            const w = Math.min(wMax || exMax, Math.round(oldObt / 2));
            const o = Math.max(0, Math.min(oMax || exMax, oldObt - w));
            inputsWrap.innerHTML = `
              <div style="flex:1;"><label style="font-size:11px;font-weight:700;">लिखित (/${wMax})</label><input type="number" step="0.5" min="0" class="form-control vt-mk-w" value="${fmtMark(w)}" /></div>
              <div style="flex:1;"><label style="font-size:11px;font-weight:700;">मौखिक (/${oMax})</label><input type="number" step="0.5" min="0" class="form-control vt-mk-o" value="${fmtMark(o)}" /></div>
            `;
          } else {
            inputsWrap.innerHTML = `<div style="flex:1;"><label style="font-size:11px;font-weight:700;">कुल प्राप्तांक (/${exMax})</label><input type="number" step="0.5" min="0" class="form-control vt-mk-t" value="${fmtMark(oldObt)}" /></div>`;
          }
        };
        sel?.addEventListener("change", rebuildInputs);

        box.querySelector(".vt-mk-mig")?.addEventListener("click", async () => {
          const opt = sel?.selectedOptions?.[0];
          if (!opt) return;
          const tgtExId = Number(opt.value);
          const tgtSubId = Number(opt.getAttribute("data-sub") || 0);
          const exMax = Number(opt.getAttribute("data-max") || 100);
          const exPass = Number(opt.getAttribute("data-pass") || 33);
          const wMax = Number(opt.getAttribute("data-w") || 0);
          const oMax = Number(opt.getAttribute("data-o") || 0);
          let wVal = 0, oVal = 0, tVal = 0;
          if (wMax > 0 || oMax > 0) {
            wVal = Number(box.querySelector(".vt-mk-w")?.value || 0);
            oVal = Number(box.querySelector(".vt-mk-o")?.value || 0);
            tVal = wVal + oVal;
            if (wVal < 0 || oVal < 0 || (wMax > 0 && wVal > wMax) || (oMax > 0 && oVal > oMax) || tVal > exMax) {
              alert("लिखित/मौखिक अंक निर्धारित पूर्णांक से अधिक या अमान्य हैं।");
              return;
            }
          } else {
            tVal = Number(box.querySelector(".vt-mk-t")?.value || 0);
            wVal = tVal;
            if (tVal < 0 || tVal > exMax) {
              alert("प्राप्तांक पूर्णांक से अधिक या अमान्य हैं।");
              return;
            }
          }
          await rtdbPatch(dataUrl, `${base}/exam_marks/${item.mark._key}`, {
            examId: tgtExId,
            subjectId: tgtSubId || item.mark.subjectId,
            marksObtained: tVal,
            writtenMarksObtained: wVal,
            oralMarksObtained: oVal,
            maxMarks: exMax,
            passingMarks: exPass
          }, webApiKey);
          showToast("परीक्षा अंक नई परीक्षा में ट्रांसफर हो गए ✓");
          overlay.remove();
          onChanged?.();
        });

        box.querySelector(".vt-mk-del")?.addEventListener("click", async () => {
          if (!confirm("ये परीक्षा अंक स्थायी रूप से हटाएं?")) return;
          await rtdbDelete(dataUrl, `${base}/exam_marks/${item.mark._key}`, webApiKey);
          showToast("परीक्षा अंक स्थायी रूप से हटा दिए गए।");
          overlay.remove();
          onChanged?.();
        });
      });

      mount.appendChild(card);
    });
  };

  render();
}

export async function mountOrphanedAlertsBanner(containerEl, session, options = {}) {
  if (!containerEl || !session) return;
  const allowResolve = Boolean(options.allowResolve);
  const restrictClassIds = Array.isArray(options.restrictClassIds)
    ? new Set(options.restrictClassIds.map((x) => Number(x)))
    : null;

  try {
    const bundle = await computeOrphanedClassChangeAlerts(session);
    const visibleAlerts = restrictClassIds
      ? bundle.alerts.filter((a) => restrictClassIds.has(a.oldClassId))
      : bundle.alerts;

    if (!visibleAlerts.length) {
      containerEl.innerHTML = "";
      containerEl.style.display = "none";
      return;
    }

    containerEl.style.display = "block";
    containerEl.innerHTML = visibleAlerts.map((al) => `
      <div class="vt-orph-card" data-cid="${al.oldClassId}" style="cursor:pointer;background:#fff3e0;border:1.5px solid #ef6c00;border-radius:12px;padding:12px 14px;margin-bottom:10px;color:#431407;">
        <div style="font-weight:800;font-size:13.5px;color:#7c2d12;margin-bottom:4px;">
          ⚠️ करने योग्य कार्य${allowResolve ? "" : " (सूचना)"}: कक्षा परिवर्तन बकाया डाटा
        </div>
        <div style="font-size:12.5px;line-height:1.55;">${escapeHtml(al.messageHi)}</div>
        <div style="font-size:11.5px;font-weight:800;color:#bf360c;margin-top:5px;">
          ${allowResolve ? "हटाने या नई कक्षा में ट्रांसफर करने के लिए क्लिक करें →" : "सुधार केवल Admin / Standard User द्वारा किया जाएगा।"}
        </div>
      </div>
    `).join("");

    containerEl.querySelectorAll(".vt-orph-card").forEach((el) => {
      el.addEventListener("click", () => {
        if (!allowResolve) {
          showToast("इस डाटा को हटाने या ट्रांसफर करने का विकल्प केवल Admin / Standard User के पास है।");
          return;
        }
        openOrphanedDataResolverModal(session, bundle, Number(el.getAttribute("data-cid")), () => {
          mountOrphanedAlertsBanner(containerEl, session, options);
        });
      });
    });
  } catch (_) {}
}
