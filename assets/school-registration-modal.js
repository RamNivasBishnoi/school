// Self-contained 3-Step New School Registration Flow for VidyaTrack Web Portal
// Mirrors Android SchoolRegistrationManager.kt & NewSchoolRegistrationDialog.kt
import { PRIMARY_RTDB_URL } from "./firebase-config.js";

const LOCK_NODE = "SCHOOL_REGISTRATION_LOCK";
const RESERVATION_MS = 60_000;

const RAJASTHAN_DISTRICTS = [
  "Ajmer", "Alwar", "Balotra", "Banswara", "Baran", "Barmer", "Beawar",
  "Bharatpur", "Bhilwara", "Bikaner", "Bundi", "Chittorgarh", "Churu",
  "Dausa", "Deeg", "Dholpur", "Didwana-Kuchaman", "Dungarpur", "Ganganagar",
  "Hanumangarh", "Jaipur", "Jaisalmer", "Jalore", "Jhalawar", "Jhunjhunu",
  "Jodhpur", "Karauli", "Khairthal-Tijara", "Kota", "Kotputli-Behror",
  "Nagaur", "Pali", "Phalodi", "Pratapgarh", "Rajsamand", "Sawai Madhopur",
  "Sikar", "Sirohi", "Tonk", "Udaipur", "Salumbar"
];

function sanitizeKey(raw) {
  return String(raw || "").trim().toLowerCase().replace(/[.#$\[\]/]/g, "_");
}

function escapeHtml(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function extractNodeIndex(nodeName) {
  const t = String(nodeName || "").trim();
  if (t.toLowerCase() === "school_data") return 1;
  const m = t.match(/^School_(\d+)_Data$/i);
  return m ? parseInt(m[1], 10) : 0;
}

async function fbGet(path) {
  const res = await fetch(`${PRIMARY_RTDB_URL}/${path}.json`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fbPut(path, body) {
  const res = await fetch(`${PRIMARY_RTDB_URL}/${path}.json`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function fbDelete(path) {
  await fetch(`${PRIMARY_RTDB_URL}/${path}.json`, { method: "DELETE" }).catch(() => {});
}

function initNewSchoolRegistration() {
  const loginForm = document.getElementById("schoolLoginForm");
  if (!loginForm || document.getElementById("openNewSchoolRegBtn")) return;

  // Insert button directly above the login form (below email/quick pills area)
  const triggerBtn = document.createElement("button");
  triggerBtn.type = "button";
  triggerBtn.id = "openNewSchoolRegBtn";
  triggerBtn.className = "btn btn-outline btn-block btn-sm";
  triggerBtn.style.cssText = "margin-bottom:10px;min-height:46px;font-weight:700;border-color:#1a4d8f;color:#1a4d8f;";
  triggerBtn.textContent = "🏫 नया विद्यालय रजिस्टर करें";
  loginForm.parentNode.insertBefore(triggerBtn, loginForm);

  // Inject modal markup
  const modal = document.createElement("div");
  modal.className = "modal-overlay";
  modal.id = "newSchoolRegModal";
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.innerHTML = `
    <div class="modal-box" style="max-width:560px;max-height:92vh;overflow-y:auto;">
      <div class="modal-header">
        <div>
          <h3 style="margin:0;">🏫 नया विद्यालय रजिस्टर करें</h3>
          <div id="nsrStepLabel" style="font-size:12px;color:#475569;margin-top:2px;">चरण 1 / 3</div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;">
          <button type="button" class="btn btn-sm btn-soft" id="nsrHelpBtn" aria-label="रजिस्ट्रेशन सहायता" title="सहायता" style="min-width:36px;font-weight:800;">?</button>
          <button type="button" class="btn btn-sm btn-soft" id="nsrCloseBtn" aria-label="बंद करें">✕</button>
        </div>
      </div>
      <div id="nsrHelpBox" style="display:none;background:#eff6ff;border:1px solid #93c5fd;border-radius:10px;padding:10px 12px;margin-bottom:10px;font-size:12px;color:#1e3a8a;line-height:1.55;">
        <strong>नया विद्यालय रजिस्टर करने की गाइड:</strong><br>
        1. जिला, उपखंड, गाँव और 7-अंकों का यूनिक विद्यालय कोड जांचें।<br>
        2. विद्यालय का नाम, प्रधानाचार्य, फोन और पता भरें।<br>
        3. 1 से 4 विद्यालय Admin खाते जोड़ें (1 मिनट का सुरक्षित लॉक)।<br>
        4. पंजीकरण के 15 दिन बाद विद्यालय Admin को डेटा URL अपडेट विकल्प उपलब्ध होगा।
      </div>
      <div id="nsrErrorBox" class="alert-box alert-error" style="display:none;margin-bottom:10px;"></div>
      <div id="nsrSuccessBox" class="alert-box alert-success" style="display:none;margin-bottom:10px;"></div>
      <div id="nsrStepBody"></div>
      <div style="display:flex;justify-content:space-between;gap:10px;margin-top:14px;border-top:1px solid #e2e8f0;padding-top:12px;">
        <button type="button" class="btn btn-outline btn-sm" id="nsrBackBtn" style="min-height:44px;">रद्द करें</button>
        <button type="button" class="btn btn-primary btn-sm" id="nsrNextBtn" style="min-height:44px;font-weight:700;">कोड जांचें व आगे बढ़ें</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  let step = 1;
  let busy = false;
  let lockTimer = null;
  let lockSec = 0;
  let lockToken = "";
  let reservedNode = "";
  let done = false;

  const state = {
    district: "",
    subdistrict: "",
    village: "",
    schoolCode: "",
    schoolName: "",
    shortCode: "",
    affiliationNo: "",
    recognitionNo: "",
    principalName: "",
    phone: "",
    email: "",
    address: "",
    tagline: "Knowledge • Discipline • Character",
    admins: [{ fullName: "", username: "", mobile: "", password: "" }]
  };

  const errBox = document.getElementById("nsrErrorBox");
  const okBox = document.getElementById("nsrSuccessBox");
  const stepLabel = document.getElementById("nsrStepLabel");
  const bodyEl = document.getElementById("nsrStepBody");
  const backBtn = document.getElementById("nsrBackBtn");
  const nextBtn = document.getElementById("nsrNextBtn");

  function setError(msg) {
    errBox.style.display = msg ? "block" : "none";
    errBox.innerHTML = msg ? escapeHtml(msg) : "";
  }

  function clearLockTimer() {
    if (lockTimer) { clearInterval(lockTimer); lockTimer = null; }
  }

  async function releaseLock() {
    if (!lockToken) return;
    const tok = lockToken;
    lockToken = "";
    clearLockTimer();
    try {
      const cur = await fbGet(LOCK_NODE);
      if (cur && cur.lockToken === tok) await fbDelete(LOCK_NODE);
    } catch (_) {}
  }

  function closeModal() {
    if (busy) return;
    if (!done) releaseLock();
    modal.classList.remove("open");
    modal.style.display = "none";
  }

  function renderStep() {
    setError("");
    okBox.style.display = "none";
    stepLabel.textContent = done ? "रजिस्ट्रेशन पूर्ण!" : `चरण ${step} / 3`;
    if (done) {
      backBtn.style.display = "none";
      nextBtn.textContent = "लॉगिन स्क्रीन पर लौटें";
      bodyEl.innerHTML = `<div style="padding:12px;text-align:center;color:#14532d;font-weight:600;">
        आवंटित डेटा नोड: <strong>${escapeHtml(reservedNode)}</strong><br>
        अब आप अपने Admin यूजरनेम व पासवर्ड से लॉगिन कर सकते हैं।
      </div>`;
      return;
    }
    backBtn.style.display = "";
    backBtn.textContent = step > 1 ? "पिछला" : "रद्द करें";
    nextBtn.textContent = step === 1 ? "कोड जांचें व आगे बढ़ें" : step === 2 ? "डेटा नोड आरक्षित करें" : "रजिस्ट्रेशन पूरा करें";

    if (step === 1) {
      const opts = RAJASTHAN_DISTRICTS.map((d) => `<option value="${escapeHtml(d)}"${state.district === d ? " selected" : ""}>${escapeHtml(d)}</option>`).join("");
      bodyEl.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:13px;font-weight:700;color:#1a4d8f;">चरण 1: स्थान व 7-अंकों का विद्यालय कोड सत्यापित करें</div>
          <div class="form-group">
            <label>जिला (District) *</label>
            <select id="nsrDist"><option value="">-- जिला चुनें --</option>${opts}</select>
          </div>
          <div class="form-group">
            <label>उपखंड (Subdistrict) *</label>
            <input type="text" id="nsrSub" value="${escapeHtml(state.subdistrict)}" placeholder="उपखंड का नाम लिखें" />
          </div>
          <div class="form-group">
            <label>गाँव / कस्बा (Village) *</label>
            <input type="text" id="nsrVil" value="${escapeHtml(state.village)}" placeholder="गाँव / कस्बा लिखें" />
          </div>
          <div class="form-group">
            <label>7-अंकों का यूनिक विद्यालय कोड *</label>
            <input type="text" id="nsrCode" maxlength="7" inputmode="numeric" value="${escapeHtml(state.schoolCode)}" placeholder="उदा. 1234567" />
          </div>
          <div id="nsrExistsHint" style="display:none;background:#fff8e1;border:1px solid #f59e0b;border-radius:8px;padding:10px;font-size:12.5px;color:#78350f;"></div>
        </div>
      `;
    } else if (step === 2) {
      bodyEl.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:13px;font-weight:700;color:#1a4d8f;">चरण 2: विद्यालय प्रोफाइल विवरण भरें</div>
          <div class="form-group"><label>7-अंकों का विद्यालय कोड (पक्का)</label><input type="text" value="${escapeHtml(state.schoolCode)}" disabled style="background:#f1f5f9;" /></div>
          <div class="form-group"><label>विद्यालय का पूरा नाम *</label><input type="text" id="nsrName" value="${escapeHtml(state.schoolName)}" /></div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div class="form-group"><label>संक्षिप्त कोड</label><input type="text" id="nsrShort" value="${escapeHtml(state.shortCode)}" /></div>
            <div class="form-group"><label>प्रधानाचार्य का नाम *</label><input type="text" id="nsrPrin" value="${escapeHtml(state.principalName)}" /></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div class="form-group"><label>Affiliation नं.</label><input type="text" id="nsrAff" value="${escapeHtml(state.affiliationNo)}" /></div>
            <div class="form-group"><label>Recognition नं.</label><input type="text" id="nsrRec" value="${escapeHtml(state.recognitionNo)}" /></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <div class="form-group"><label>विद्यालय फोन *</label><input type="tel" id="nsrPhone" value="${escapeHtml(state.phone)}" /></div>
            <div class="form-group"><label>ईमेल</label><input type="email" id="nsrEmail" value="${escapeHtml(state.email)}" /></div>
          </div>
          <div class="form-group"><label>विद्यालय पता *</label><input type="text" id="nsrAddr" value="${escapeHtml(state.address)}" /></div>
          <div class="form-group"><label>टैगलाइन (वैकल्पिक)</label><input type="text" id="nsrTag" value="${escapeHtml(state.tagline)}" /></div>
        </div>
      `;
    } else if (step === 3) {
      const adminCards = state.admins.map((a, idx) => `
        <div style="border:1px solid #cbd5e1;border-radius:10px;padding:10px;background:#f8fafc;display:flex;flex-direction:column;gap:8px;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:12.5px;color:#0f172a;">विद्यालय Admin #${idx + 1} (Role: STANDARD_USER)</strong>
            ${state.admins.length > 1 ? `<button type="button" class="btn btn-sm btn-soft" data-nsr-del="${idx}" style="color:#b91c1c;">हटाएं</button>` : ""}
          </div>
          <input type="text" data-nsr-adm="${idx}:fullName" value="${escapeHtml(a.fullName)}" placeholder="पूरा नाम *" />
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <input type="text" data-nsr-adm="${idx}:username" value="${escapeHtml(a.username)}" placeholder="यूजरनेम *" />
            <input type="tel" data-nsr-adm="${idx}:mobile" maxlength="10" value="${escapeHtml(a.mobile)}" placeholder="10-अंकीय मोबाइल *" />
          </div>
          <input type="password" data-nsr-adm="${idx}:password" value="${escapeHtml(a.password)}" placeholder="पासवर्ड (6+ अक्षर) *" />
        </div>
      `).join("");
      bodyEl.innerHTML = `
        <div style="display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:13px;font-weight:700;color:#1a4d8f;">चरण 3: विद्यालय Admin जोड़ें (1 से 4 यूजर)</div>
          <div id="nsrLockBanner" style="background:#dbeafe;color:#1e3a8a;border-radius:8px;padding:8px 10px;font-size:12px;font-weight:600;">
            सुरक्षित डेटा नोड आरक्षित: ${escapeHtml(reservedNode)} • शेष लॉक समय: ${lockSec}s
          </div>
          ${adminCards}
          ${state.admins.length < 4 ? `<button type="button" class="btn btn-outline btn-sm" id="nsrAddAdmBtn" style="min-height:42px;">+ एक और विद्यालय Admin जोड़ें (${state.admins.length}/4)</button>` : ""}
        </div>
      `;
      bodyEl.querySelectorAll("[data-nsr-adm]").forEach((inp) => {
        inp.addEventListener("input", () => {
          const [iStr, key] = inp.getAttribute("data-nsr-adm").split(":");
          const idx = parseInt(iStr, 10);
          if (key === "username") inp.value = inp.value.replace(/\s+/g, "").toLowerCase();
          if (key === "mobile") inp.value = inp.value.replace(/\D/g, "").slice(0, 10);
          state.admins[idx][key] = inp.value;
        });
      });
      bodyEl.querySelectorAll("[data-nsr-del]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.admins.splice(parseInt(btn.getAttribute("data-nsr-del"), 10), 1);
          renderStep();
        });
      });
      const addBtn = document.getElementById("nsrAddAdmBtn");
      if (addBtn) {
        addBtn.addEventListener("click", () => {
          if (state.admins.length < 4) {
            state.admins.push({ fullName: "", username: "", mobile: "", password: "" });
            renderStep();
          }
        });
      }
    }
  }

  function startCountdown() {
    clearLockTimer();
    lockSec = 60;
    lockTimer = setInterval(() => {
      if (lockSec > 0) lockSec--;
      const el = document.getElementById("nsrLockBanner");
      if (el) el.textContent = `सुरक्षित डेटा नोड आरक्षित: ${reservedNode} • शेष लॉक समय: ${lockSec}s`;
      if (lockSec <= 0) clearLockTimer();
    }, 1000);
  }

  triggerBtn.addEventListener("click", () => {
    step = 1;
    done = false;
    state.email = document.getElementById("cloudAuthEmailLabel")?.textContent?.trim() || state.email;
    modal.style.display = "flex";
    modal.classList.add("open");
    renderStep();
  });

  document.getElementById("nsrCloseBtn").addEventListener("click", closeModal);
  document.getElementById("nsrHelpBtn")?.addEventListener("click", () => {
    const hb = document.getElementById("nsrHelpBox");
    if (hb) hb.style.display = hb.style.display === "none" ? "block" : "none";
  });
  backBtn.addEventListener("click", () => {
    if (busy) return;
    if (step > 1) { step--; renderStep(); } else closeModal();
  });

  nextBtn.addEventListener("click", async () => {
    if (done) { closeModal(); return; }
    if (busy) return;
    setError("");

    if (step === 1) {
      state.district = (document.getElementById("nsrDist")?.value || "").trim();
      state.subdistrict = (document.getElementById("nsrSub")?.value || "").trim();
      state.village = (document.getElementById("nsrVil")?.value || "").trim();
      state.schoolCode = (document.getElementById("nsrCode")?.value || "").replace(/\D/g, "").slice(0, 7);
      if (!state.district || !state.subdistrict || !state.village) {
        setError("कृपया जिला, उपखंड और गाँव सभी भरें।");
        return;
      }
      if (state.schoolCode.length !== 7) {
        setError("कृपया सही 7-अंकों का विद्यालय कोड दर्ज करें।");
        return;
      }
      busy = true; nextBtn.disabled = true; nextBtn.textContent = "⏳ जांच हो रही है...";
      try {
        const existing = await fbGet(`SCHOOLS/${state.schoolCode}`);
        if (existing && (existing.schoolName || existing.schoolCodeNumber)) {
          const hint = document.getElementById("nsrExistsHint");
          if (hint) {
            hint.style.display = "block";
            hint.innerHTML = `<strong>यह विद्यालय (${escapeHtml(existing.schoolName || state.schoolCode)}) पहले से रजिस्टर्ड है!</strong><br>
              एक्सेस पाने के लिए 'स्कूल पासवर्ड भूल गए?' से अपना मोबाइल नंबर / यूजरनेम व विद्यालय कोड सत्यापित करें।<br>
              <button type="button" class="btn btn-sm btn-soft" id="nsrOpenRecBtn" style="margin-top:6px;">Forgot Password खोलें</button>`;
            document.getElementById("nsrOpenRecBtn")?.addEventListener("click", () => {
              closeModal();
              document.getElementById("openSchoolRecoveryBtn")?.click();
            });
          }
          setError("यह विद्यालय कोड पहले से रजिस्टर्ड है।");
        } else {
          if (!state.address) state.address = [state.village, state.subdistrict, state.district].filter(Boolean).join(", ");
          step = 2;
          renderStep();
        }
      } catch (e) {
        setError("कोड जांचने में त्रुटि: " + (e.message || "नेटवर्क समस्या"));
      } finally {
        busy = false; nextBtn.disabled = false;
        if (step === 1) nextBtn.textContent = "कोड जांचें व आगे बढ़ें";
      }
    } else if (step === 2) {
      state.schoolName = (document.getElementById("nsrName")?.value || "").trim();
      state.shortCode = (document.getElementById("nsrShort")?.value || "").trim();
      state.principalName = (document.getElementById("nsrPrin")?.value || "").trim();
      state.affiliationNo = (document.getElementById("nsrAff")?.value || "").trim();
      state.recognitionNo = (document.getElementById("nsrRec")?.value || "").trim();
      state.phone = (document.getElementById("nsrPhone")?.value || "").trim();
      state.email = (document.getElementById("nsrEmail")?.value || "").trim();
      state.address = (document.getElementById("nsrAddr")?.value || "").trim();
      state.tagline = (document.getElementById("nsrTag")?.value || "").trim();
      if (state.schoolName.length < 3 || !state.principalName || state.phone.length < 8) {
        setError("कृपया विद्यालय का नाम, प्रधानाचार्य का नाम और वैध फोन नंबर भरें।");
        return;
      }
      busy = true; nextBtn.disabled = true; nextBtn.textContent = "⏳ नोड आरक्षित हो रहा है...";
      try {
        const now = Date.now();
        const curLock = await fbGet(LOCK_NODE);
        if (curLock && curLock.expiresAtMs > now && curLock.schoolCode && curLock.schoolCode !== state.schoolCode) {
          const waitSec = Math.max(1, Math.round((curLock.expiresAtMs - now) / 1000));
          throw new Error(`अन्य विद्यालय का रजिस्ट्रेशन प्रोसेस में है। कृपया ${waitSec} सेकंड बाद पुनः प्रयास करें।`);
        }
        const schools = (await fbGet("SCHOOLS")) || {};
        if (schools[state.schoolCode]) throw new Error("यह विद्यालय कोड पहले से रजिस्टर्ड है!");
        let maxIdx = 0;
        Object.values(schools).forEach((s) => {
          if (s && typeof s === "object") {
            const idx = extractNodeIndex(s.nodeName);
            if (idx > maxIdx) maxIdx = idx;
          }
        });
        reservedNode = `School_${Math.max(maxIdx + 1, 2)}_Data`;
        lockToken = `reg_web_${state.schoolCode}_${now}_${Math.floor(Math.random() * 9000 + 1000)}`;
        await fbPut(LOCK_NODE, {
          schoolCode: state.schoolCode,
          nodeName: reservedNode,
          lockedByEmail: state.email,
          lockToken,
          createdAtMs: now,
          expiresAtMs: now + RESERVATION_MS
        });
        const verify = await fbGet(LOCK_NODE);
        if (!verify || verify.lockToken !== lockToken) {
          throw new Error("अन्य डिवाइस ने उसी समय रजिस्ट्रेशन शुरू किया। कृपया पुनः प्रयास करें।");
        }
        startCountdown();
        step = 3;
        renderStep();
      } catch (e) {
        setError(e.message || "लॉक प्राप्त नहीं हो सका।");
      } finally {
        busy = false; nextBtn.disabled = false;
        if (step === 2) nextBtn.textContent = "डेटा नोड आरक्षित करें";
      }
    } else if (step === 3) {
      const seen = new Set();
      for (let i = 0; i < state.admins.length; i++) {
        const a = state.admins[i];
        if (!a.fullName.trim() || a.username.length < 3 || a.mobile.length !== 10 || a.password.length < 6) {
          setError(`Admin #${i + 1} का पूरा नाम, यूजरनेम (3+ अक्षर), 10-अंकीय मोबाइल व 6+ अक्षर पासवर्ड भरें।`);
          return;
        }
        if (seen.has(a.username)) {
          setError("सभी Admin यूजरनेम अलग-अलग होने चाहिए।");
          return;
        }
        seen.add(a.username);
      }
      busy = true; nextBtn.disabled = true; nextBtn.textContent = "⏳ रजिस्ट्रेशन हो रहा है...";
      try {
        const existingNow = await fbGet(`SCHOOLS/${state.schoolCode}`);
        if (existingNow) throw new Error("यह विद्यालय कोड पहले से रजिस्टर्ड हो चुका है!");
        const now = Date.now();
        const schoolPayload = {
          id: 1,
          schoolName: state.schoolName,
          schoolCodeNumber: state.schoolCode,
          schoolCode: state.shortCode || `SCH-${state.schoolCode.slice(-4)}`,
          affiliationNo: state.affiliationNo,
          recognitionNo: state.recognitionNo,
          address: state.address,
          phone: state.phone,
          email: state.email,
          principalName: state.principalName,
          tagline: state.tagline || "Knowledge • Discipline • Character",
          districtName: state.district,
          tehsilName: state.subdistrict,
          villageName: state.village,
          dataUrl: PRIMARY_RTDB_URL,
          nodeName: reservedNode,
          webApiKey: "",
          adminMobileNumbers: state.admins.map((a) => a.mobile).join(","),
          registeredAtMs: now,
          updatedAt: now
        };
        await fbPut(`${reservedNode}/school_info`, schoolPayload);

        const d = new Date();
        const startYr = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
        const sessionName = `${startYr}-${startYr + 1}`;
        await fbPut(`${reservedNode}/sessions/1`, {
          id: 1, sessionName, startDate: `${startYr}-04-01`, endDate: `${startYr + 1}-03-31`, isCurrent: true
        });
        await fbPut(`${reservedNode}/system_config/current_session`, {
          sessionId: 1, currentSessionId: 1, sessionName,
          startDate: `${startYr}-04-01`, endDate: `${startYr + 1}-03-31`, updatedAt: now
        });

        const baseUid = (now % 1_000_000) + 500_000;
        for (let i = 0; i < state.admins.length; i++) {
          const a = state.admins[i];
          const safeKey = sanitizeKey(a.username);
          const uObj = {
            id: baseUid + i,
            username: a.username,
            password: a.password,
            role: "STANDARD_USER",
            teacherName: a.fullName.trim(),
            mobileNumber: a.mobile,
            schoolCodeNumber: state.schoolCode,
            securityQuestion: "विद्यालय का नाम क्या है?",
            securityAnswer: state.schoolName,
            status: "ACTIVE",
            isLoginEnabled: true,
            updatedAt: now
          };
          await fbPut(`Users_Credentials/${safeKey}`, uObj);
          await fbPut(`${reservedNode}/users/${safeKey}`, uObj);
        }
        await fbPut(`SCHOOLS/${state.schoolCode}`, schoolPayload);
        await releaseLock();
        done = true;
        localStorage.setItem("vt_udise_pending_school", state.schoolCode);
        const loginUser = document.getElementById("vtUsername");
        if (loginUser) loginUser.value = state.admins[0].username;
        okBox.style.display = "block";
        okBox.innerHTML = `✅ विद्यालय <strong>${escapeHtml(state.schoolName)}</strong> (${escapeHtml(state.schoolCode)}) सफलतापूर्वक रजिस्टर हो गया!`;
        renderStep();
      } catch (e) {
        setError("रजिस्ट्रेशन त्रुटि: " + (e.message || "नेटवर्क समस्या"));
      } finally {
        busy = false; nextBtn.disabled = false;
        if (!done) nextBtn.textContent = "रजिस्ट्रेशन पूरा करें";
      }
    }
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initNewSchoolRegistration);
} else {
  initNewSchoolRegistration();
}
