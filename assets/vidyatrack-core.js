// VidyaTrack Web Core: Firebase Auth (Email/Google), AES-256-GCM Crypto Compatibility,
// Multi-School RTDB Sync, Role Routing, Android APK Popup, and Shared Navigation Shell.

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";

import {
  getDatabase,
  ref as rtdbRef,
  onValue as rtdbOnValue
} from "https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js";

import {
  FIREBASE_CONFIG,
  PRIMARY_RTDB_URL,
  SECONDARY_FIREBASE_CONFIG,
  SECONDARY_RTDB_URL,
  BOARD_RESULTS_URL,
  ANDROID_APK_METADATA_URL,
  ANDROID_APK_DOWNLOAD_URL,
  FALLBACK_APK_VERSION,
  FALLBACK_APK_CODE,
  RESULT_VERIFICATION_RTDB_URL,
  RESULT_VERIFICATION_ROOT,
  RAJASTHAN_2011_GEOJSON_BASE,
  RAJASTHAN_2011_TREE_API
} from "./firebase-config.js";

export const firebaseApp = initializeApp(FIREBASE_CONFIG);
export const auth = getAuth(firebaseApp);

// Single source of truth for VidyaTrack Web Portal version (increment on every web update)
export const WEB_PORTAL_VERSION = "2.8.196";

// ================= WEB HINDI (hi) / ENGLISH (en) LANGUAGE MANAGER =================
const VT_WEB_LANG_KEY = "vt_web_lang_v1";
const _vtOrigTextMap = new WeakMap();
const _vtOrigAttrMap = new WeakMap();
let _vtLangObserver = null;
let _vtLangApplyTimer = null;

// Curated lossless Hindi -> English UI dictionary (longest phrases matched first)
const VT_HI_TO_EN_DICT = [
  ["iPhone, iPad व ब्राउज़र के लिए ऑनलाइन स्कूल पोर्टल", "Online School Portal for iPhone, iPad & Web Browser"],
  ["या ईमेल व पासवर्ड से साइन-इन करें (iPhone के लिए सर्वोत्तम)", "Or sign in with Email & Password (best for iPhone)"],
  ["ईमेल पता ब्राउज़र में सेव रखें (Remember Email)", "Remember Email in browser"],
  ["PDF देखें • प्रिंट • शेयर करें (फ़िल्टर परीक्षा मैट्रिक्स)", "View • Print • Share PDF (Filtered Exam Matrix)"],
  ["अंक पत्रक PDF (प्रिंट / डाउनलोड)", "Marks Sheet PDF (Print / Download)"],
  ["बदले गए अंक सेव करें", "Save Changed Marks"],
  ["विद्यार्थी प्रोफ़ाइल संपादन", "Edit Student Profile"],
  ["विद्यार्थी सूची पर वापस", "Back to Student List"],
  ["विद्यालय परीक्षा व प्राप्तांक", "School Exams & Marks"],
  ["विद्यालय परीक्षा व अंक", "School Exams & Marks"],
  ["विद्यालय बोर्ड परीक्षा परिणाम (Class 10 व 12)", "School Board Exam Results (Class 10 & 12)"],
  ["बोर्ड परिणाम PDF", "Board Results PDF"],
  ["बोर्ड परिणाम", "Board Results"],
  ["Live Result देखें", "View Live Result"],
  ["अंक प्रविष्टि प्रगति", "Marks Entry Progress"],
  ["सभी विद्यार्थियों के अंक प्रविष्ट हो चुके हैं", "All students' marks have been entered"],
  ["बदलाव दर्ज हुए — अब आप विद्यार्थी डेटा क्लाउड में सहेज सकते हैं", "Changes detected — you can now save student data to cloud"],
  ["विवरण में कोई बदलाव करने पर सेव बटन सक्रिय होगा", "Save button enables once you make a change"],
  ["विद्यार्थी डेटा व फ़ोटो सीधे क्लाउड व Android App में सिंक होंगे", "Student data & photo sync directly with Cloud & Android App"],
  ["1. 🎓 कक्षा व प्रवेश विवरण (Class & Admission)", "1. 🎓 Class & Admission Details"],
  ["2. 🏫 पूर्व विद्यालय व कक्षा विवरण (Previous School)", "2. 🏫 Previous School & Class Details"],
  ["3. 👤 विद्यार्थी नाम, फ़ोटो व व्यक्तिगत पहचान", "3. 👤 Student Name, Photo & Personal Profile"],
  ["4. 👨‍👩‍👧 माता-पिता व अभिभावक विवरण", "4. 👨‍👩‍👧 Parents & Guardian Details"],
  ["5. 🏠 पता व स्कूल बस परिवहन विवरण", "5. 🏠 Address & School Bus Transport"],
  ["6. 🪪 सामाजिक श्रेणी व सरकारी आईडी विवरण", "6. 🪪 Category & Govt ID Details"],
  ["विद्यार्थी की प्रोफ़ाइल फ़ोटो", "Student Profile Photo"],
  ["फ़ोटो चुनें / कैमरा", "Choose Photo / Camera"],
  ["फ़ोटो हटाएं", "Remove Photo"],
  ["विद्यार्थी का पूरा नाम *", "Student Full Name *"],
  ["कक्षा (Class) *", "Class *"],
  ["SR / प्रवेश संख्या (Admission No)", "SR / Admission No"],
  ["रोल नंबर (Roll No)", "Roll No"],
  ["प्रवेश दिनांक (DD/MM/YYYY)", "Admission Date (DD/MM/YYYY)"],
  ["पिछले सत्र की बकाया फीस (Previous Dues ₹)", "Previous Session Dues (₹)"],
  ["पिछले सत्र से लाएँ", "Fetch from Previous Session"],
  ["पूर्व विद्यालय का नाम", "Previous School Name"],
  ["पूर्व विद्यालय कोड / UDISE", "Previous School Code / UDISE"],
  ["पूर्व उत्तीर्ण कक्षा", "Previous Passed Class"],
  ["पूर्व परिणाम (Pass/Grade)", "Previous Result (Pass/Grade)"],
  ["पूर्व प्रतिशत (%)", "Previous Percentage (%)"],
  ["लिंग (Gender)", "Gender"],
  ["जन्म तिथि (DD/MM/YYYY)", "Date of Birth (DD/MM/YYYY)"],
  ["जन्म स्थान", "Birth Place"],
  ["पिता का नाम *", "Father's Name *"],
  ["पिता का नाम", "Father's Name"],
  ["पिता का मोबाइल", "Father's Mobile"],
  ["पिता का व्यवसाय", "Father's Occupation"],
  ["माता का नाम", "Mother's Name"],
  ["माता का मोबाइल", "Mother's Mobile"],
  ["माता का व्यवसाय", "Mother's Occupation"],
  ["अभिभावक का नाम (यदि अन्य)", "Guardian Name (if other)"],
  ["अभिभावक से संबंध", "Guardian Relation"],
  ["अभिभावक का मोबाइल", "Guardian Mobile"],
  ["पिता दिवंगत (Late)", "Father Late"],
  ["माता दिवंगत (Late)", "Mother Late"],
  ["अनाथ (Orphan)", "Orphan"],
  ["वर्तमान पता (Current Address)", "Current Address"],
  ["स्थायी पता (Permanent Address)", "Permanent Address"],
  ["स्कूल बस सुविधा", "School Bus Facility"],
  ["बस रूट चुनें", "Select Bus Route"],
  ["बस स्टॉप का नाम", "Bus Stop Name"],
  ["वर्ग (Category)", "Category"],
  ["जाति (Caste)", "Caste"],
  ["धर्म (Religion)", "Religion"],
  ["भाई-बहन संख्या", "Siblings Count"],
  ["विद्यार्थी आधार नं.", "Student Aadhaar No."],
  ["जन आधार नं.", "Jan Aadhaar No."],
  ["पिता का आधार नं.", "Father's Aadhaar No."],
  ["माता का आधार नं.", "Mother's Aadhaar No."],
  ["विद्यार्थी जोड़ें", "Add Student"],
  ["विद्यार्थी सहेजें", "Save Student"],
  ["नया विद्यार्थी जोड़ें", "Add New Student"],
  ["विद्यार्थी एडिट", "Edit Student"],
  ["रोल नं. व्यवस्थित करें", "Arrange Roll Numbers"],
  ["रोल नंबर", "Roll No."],
  ["रोल नं.", "Roll No."],
  ["कुल स्टेप:", "Total Steps:"],
  ["✓ पूर्ण:", "✓ Done:"],
  ["बाकी:", "Remaining:"],
  ["पूर्ण:", "Done:"],
  ["1. कक्षा व प्रवेश", "1. Class & Adm."],
  ["2. पूर्व विद्यालय", "2. Prev. School"],
  ["3. विद्यार्थी नाम", "3. Student Name"],
  ["4. अभिभावक", "4. Parents"],
  ["5. पता व बस", "5. Address & Bus"],
  ["6. श्रेणी व आईडी", "6. Category & IDs"],
  ["सभी विषय (समग्र सूची)", "All Subjects (Consolidated)"],
  ["सभी विषय", "All Subjects"],
  ["सभी परीक्षाएं", "All Exams"],
  ["सभी कक्षाएं", "All Classes"],
  ["कक्षा चुनें", "Select Class"],
  ["परीक्षा चुनें", "Select Exam"],
  ["विषय चुनें", "Select Subject"],
  ["ऑटो ओरिएंटेशन", "Auto Orientation"],
  ["पोर्ट्रेट (Portrait)", "Portrait"],
  ["लैंडस्केप (Landscape)", "Landscape"],
  ["कुल लक्ष्य", "Total Target"],
  ["दर्ज (Done)", "Entered"],
  ["शेष (Pending)", "Pending"],
  ["पूर्ण", "Done"],
  ["बाकी", "Pending"],
  ["घटते क्रम", "High to Low"],
  ["बढ़ते क्रम", "Low to High"],
  ["विद्यालय प्रोफ़ाइल व एडमिन मोबाइल", "School Profile & Admin Mobile"],
  ["RBSE बोर्ड रिज़ल्ट वेब पेज ↗", "RBSE Board Results Web Page ↗"],
  ["यूज़र बदलें (Step 2)", "Switch User (Step 2)"],
  ["पूर्ण लॉगआउट (Email + User)", "Full Logout (Email + User)"],
  ["शैक्षणिक सत्र बदलें (Academic Session Switcher)", "Academic Session Switcher"],
  ["केवल मेरे लिए बदलें", "Switch Only For Me"],
  ["सभी यूजर्स के लिए बदलें", "Switch For All Users"],
  ["सत्र बदलें:", "Switch Session:"],
  ["सत्र:", "Session:"],
  ["सत्र", "Session"],
  ["कोड:", "Code:"],
  ["2. स्कूल यूज़र लॉगिन", "2. School User Login"],
  ["Google से साइन-इन करें (Google Sign-In)", "Sign in with Google"],
  ["ईमेल से साइन-इन करें", "Sign in with Email"],
  ["नया ईमेल खाता बनाएं", "Create Email Account"],
  ["पासवर्ड रीसेट", "Reset Password"],
  ["ईमेल पता (Email)", "Email Address"],
  ["पासवर्ड (Password)", "Password"],
  ["क्लाउड साइन-इन सफल", "Cloud Sign-In Successful"],
  ["ईमेल बदलें", "Change Email"],
  ["स्कूल पासवर्ड", "School Password"],
  ["डैशबोर्ड", "Dashboard"],
  ["अभिभावक पोर्टल", "Parents Portal"],
  ["अध्यापक पोर्टल", "Teacher Portal"],
  ["कक्षाएं व विषय", "Classes & Subjects"],
  ["फीस व वेतन", "Fees & Salary"],
  ["परीक्षा व बोर्ड रिज़ल्ट", "Exams & Board Results"],
  ["परीक्षा व बोर्ड", "Exams & Board"],
  ["मेरी प्रोफ़ाइल व पासवर्ड", "My Profile & Password"],
  ["सहायता एवं गाइड (FAQ)", "Help & Guide (FAQ)"],
  ["विद्यार्थी", "Students"],
  ["अध्यापक", "Teachers"],
  ["उपस्थिति", "Attendance"],
  ["गृहकार्य", "Homework"],
  ["कालांश", "Periods"],
  ["अवकाश", "Holidays"],
  ["सूचना", "Alerts"],
  ["बेल", "Bell"],
  ["मदद", "Help"],
  ["बाहर", "Logout"],
  ["रद्द करें", "Cancel"],
  ["बंद करें", "Close"],
  ["ठीक है", "OK"],
  ["सेव करें", "Save"],
  ["खोजें", "Search"],
  ["प्रिंट", "Print"],
  ["शेयर करें", "Share"],
  ["डाउनलोड", "Download"],
  ["सभी", "All"],
  ["सक्रिय (Active)", "Active"],
  ["निष्क्रिय (Inactive / TC)", "Inactive / TC"],
  ["नहीं (Regular)", "No (Regular)"],
  ["हाँ (RTE)", "Yes (RTE)"],
  ["नहीं (No Bus)", "No Bus"],
  ["हाँ (Bus User)", "Yes (Bus User)"],
  ["रूट चुनें", "Select Route"],
  ["मेरा सब्सक्रिप्शन व प्लान", "My Subscription & Plans"],
  ["मेरा सब्सक्रिप्शन", "My Subscription"],
  ["प्लान चुनें / रिन्यू करें", "Choose Plan / Renew"],
  ["सब्सक्रिप्शन समाप्त हो गया है!", "Subscription Expired!"],
  ["सब्सक्रिप्शन अवधि समाप्त", "Subscription Period Expired"],
  ["अस्थायी एक्सेस सक्रिय", "Temporary Access Active"],
  ["सत्यापन प्रतीक्षारत", "Verification Pending"],
  ["पेमेंट विवरण भेजें", "Submit Payment Details"],
  ["कक्षा अध्यापक प्रोफ़ाइल अनुमति", "Class Teacher Profile Permissions"],
  ["कक्षा अध्यापक अनुमति", "Class Teacher Permissions"],
  ["छुपाएं (Hidden)", "Hidden"],
  ["केवल देखें (View Only)", "View Only"],
  ["एडिट योग्य (Editable)", "Editable"],
  ["सभी फ़ील्ड एडिट योग्य करें", "Make All Fields Editable"],
  ["सभी कक्षाओं पर लागू करें", "Apply to All Classes"],
  ["अनुमतियां सहेजें", "Save Permissions"]
];

export function getWebLang() {
  try {
    const saved = String(localStorage.getItem(VT_WEB_LANG_KEY) || "hi").trim().toLowerCase();
    return saved === "en" ? "en" : "hi";
  } catch (_) {
    return "hi";
  }
}

export function isWebHindi() {
  return getWebLang() !== "en";
}

export function webTr(hiText, enText) {
  return isWebHindi() ? hiText : enText;
}

function _translateStringToEnglish(raw) {
  if (!raw || typeof raw !== "string") return raw;
  // Quick ASCII skip (zero overhead for already-English or numeric strings)
  if (!/[\u0900-\u097F]/.test(raw)) return raw;
  let out = raw;
  for (let i = 0; i < VT_HI_TO_EN_DICT.length; i++) {
    const [hi, en] = VT_HI_TO_EN_DICT[i];
    if (out.includes(hi)) {
      out = out.split(hi).join(en);
    }
  }
  return out;
}

export function applyWebLanguageToDom(root = document.body) {
  if (typeof document === "undefined") return;
  const lang = getWebLang();
  document.documentElement.lang = lang;

  // Update all language toggle button labels
  document.querySelectorAll("[data-vt-lang-toggle]").forEach((btn) => {
    btn.textContent = lang === "en" ? "🌐 हिन्दी" : "🌐 English";
    btn.setAttribute("title", lang === "en" ? "Switch to Hindi (हिन्दी)" : "Switch to English");
  });

  if (!root) return;

  // Explicit data-i18n-hi / data-i18n-en elements
  root.querySelectorAll("[data-i18n-hi][data-i18n-en]").forEach((el) => {
    const target = lang === "en" ? el.getAttribute("data-i18n-en") : el.getAttribute("data-i18n-hi");
    if (target !== null && el.textContent !== target) {
      el.textContent = target;
    }
  });

  // Walk text nodes & key attributes (placeholder, title, aria-label)
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const p = node.parentElement;
      if (!p) return NodeFilter.FILTER_REJECT;
      const tag = p.tagName;
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "NOSCRIPT" || tag === "TEXTAREA") {
        return NodeFilter.FILTER_REJECT;
      }
      if (p.closest("[data-vt-no-i18n]") || p.closest("[data-vt-lang-toggle]")) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    }
  });

  let n;
  while ((n = walker.nextNode())) {
    if (lang === "en") {
      if (!_vtOrigTextMap.has(n)) {
        if (!/[\u0900-\u097F]/.test(n.nodeValue || "")) continue;
        _vtOrigTextMap.set(n, n.nodeValue);
      }
      const orig = _vtOrigTextMap.get(n);
      const translated = _translateStringToEnglish(orig);
      if (translated !== n.nodeValue) {
        n.nodeValue = translated;
      }
    } else if (_vtOrigTextMap.has(n)) {
      const orig = _vtOrigTextMap.get(n);
      if (orig !== n.nodeValue) {
        n.nodeValue = orig;
      }
    }
  }

  const attrNames = ["placeholder", "title", "aria-label"];
  root.querySelectorAll("[placeholder],[title],[aria-label]").forEach((el) => {
    if (el.hasAttribute("data-vt-lang-toggle") || el.closest("[data-vt-no-i18n]")) return;
    let saved = _vtOrigAttrMap.get(el);
    if (lang === "en") {
      if (!saved) {
        saved = {};
        attrNames.forEach((a) => {
          if (el.hasAttribute(a)) saved[a] = el.getAttribute(a);
        });
        _vtOrigAttrMap.set(el, saved);
      }
      attrNames.forEach((a) => {
        if (saved[a]) {
          const tr = _translateStringToEnglish(saved[a]);
          if (tr !== el.getAttribute(a)) el.setAttribute(a, tr);
        }
      });
    } else if (saved) {
      attrNames.forEach((a) => {
        if (saved[a] !== undefined && saved[a] !== el.getAttribute(a)) {
          el.setAttribute(a, saved[a]);
        }
      });
    }
  });
}

function _ensureWebLangObserver() {
  if (typeof MutationObserver === "undefined" || typeof document === "undefined" || !document.body) return;
  if (_vtLangObserver) {
    _vtLangObserver.disconnect();
    _vtLangObserver = null;
  }
  if (getWebLang() !== "en") return;
  _vtLangObserver = new MutationObserver(() => {
    if (_vtLangApplyTimer) clearTimeout(_vtLangApplyTimer);
    _vtLangApplyTimer = setTimeout(() => {
      if (getWebLang() === "en") {
        applyWebLanguageToDom(document.body);
      }
    }, 80);
  });
  _vtLangObserver.observe(document.body, { childList: true, subtree: true });
}

export function setWebLang(code, { notify = true } = {}) {
  const next = String(code || "hi").trim().toLowerCase() === "en" ? "en" : "hi";
  try { localStorage.setItem(VT_WEB_LANG_KEY, next); } catch (_) {}
  applyWebLanguageToDom(document.body);
  _ensureWebLangObserver();
  try {
    window.dispatchEvent(new CustomEvent("vt-lang-change", { detail: { lang: next } }));
  } catch (_) {}
  if (notify) {
    showToast(next === "en" ? "Language switched to English" : "भाषा हिन्दी में बदल दी गई");
  }
}

export function toggleWebLang() {
  setWebLang(getWebLang() === "en" ? "hi" : "en");
}

if (typeof document !== "undefined") {
  const _bootWebLang = () => {
    if (getWebLang() === "en") {
      applyWebLanguageToDom(document.body);
      _ensureWebLangObserver();
    } else {
      document.documentElement.lang = "hi";
    }
  };
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", _bootWebLang, { once: true });
  } else {
    setTimeout(_bootWebLang, 0);
  }
}

// ================= TAMPER-RESISTANT WEB INTERNET TIME MANAGER (ANDROID PARITY) =================
const WEB_TIME_ANCHOR_KEY = "vt_web_internet_time_anchor_v1";
const WEB_MIN_VALID_EPOCH_MS = 1704067200000; // 2024-01-01T00:00:00Z
const _webTimeState = {
  syncedEpochMs: 0,
  syncedPerfMs: 0,
  maxKnownEpochMs: 0,
  listenerStarted: false,
  syncedOnce: false,
  waiters: []
};

function _anchorWebTrustedEpoch(epochMs) {
  const num = Number(epochMs || 0);
  if (!Number.isFinite(num) || num < WEB_MIN_VALID_EPOCH_MS) return;
  const perfNow = typeof performance !== "undefined" ? performance.now() : 0;
  _webTimeState.syncedEpochMs = num;
  _webTimeState.syncedPerfMs = perfNow;
  _webTimeState.maxKnownEpochMs = Math.max(_webTimeState.maxKnownEpochMs, num);
  _webTimeState.syncedOnce = true;
  try {
    sessionStorage.setItem(WEB_TIME_ANCHOR_KEY, JSON.stringify({
      epochMs: num,
      savedAtWallMs: Date.now(),
      maxKnownEpochMs: _webTimeState.maxKnownEpochMs
    }));
  } catch (_) {}
  while (_webTimeState.waiters.length > 0) {
    const fn = _webTimeState.waiters.shift();
    try { fn(); } catch (_) {}
  }
}

(function _hydrateWebTimeAnchor() {
  try {
    const raw = sessionStorage.getItem(WEB_TIME_ANCHOR_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    const maxK = Number(parsed?.maxKnownEpochMs || 0);
    if (Number.isFinite(maxK) && maxK >= WEB_MIN_VALID_EPOCH_MS) {
      _webTimeState.maxKnownEpochMs = maxK;
    }
  } catch (_) {}
})();

export function syncWebInternetTime(maxWaitMs = 1800) {
  if (!_webTimeState.listenerStarted) {
    _webTimeState.listenerStarted = true;
    try {
      const db = getDatabase(firebaseApp, PRIMARY_RTDB_URL);
      const offsetRef = rtdbRef(db, ".info/serverTimeOffset");
      rtdbOnValue(offsetRef, (snap) => {
        const offset = Number(snap.val() || 0);
        if (Number.isFinite(offset)) {
          _anchorWebTrustedEpoch(Date.now() + offset);
        }
      }, () => {});
    } catch (_) {}
  }
  if (_webTimeState.syncedOnce) return Promise.resolve(getWebTrustedNowMs());
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve(getWebTrustedNowMs());
    };
    _webTimeState.waiters.push(finish);
    setTimeout(finish, Math.max(250, Number(maxWaitMs || 1800)));
  });
}

export function isWebInternetTimeEnabled(schoolTimingNode = null) {
  if (schoolTimingNode && typeof schoolTimingNode === "object" && typeof schoolTimingNode.internetTimeEnabled === "boolean") {
    return schoolTimingNode.internetTimeEnabled;
  }
  return true;
}

export function getWebTrustedNowMs(schoolTimingNode = null) {
  if (!isWebInternetTimeEnabled(schoolTimingNode)) {
    return Date.now();
  }
  if (_webTimeState.syncedEpochMs >= WEB_MIN_VALID_EPOCH_MS) {
    const perfNow = typeof performance !== "undefined" ? performance.now() : _webTimeState.syncedPerfMs;
    const elapsed = Math.max(0, perfNow - _webTimeState.syncedPerfMs);
    return Math.round(_webTimeState.syncedEpochMs + elapsed);
  }
  const sysNow = Date.now();
  if (_webTimeState.maxKnownEpochMs >= WEB_MIN_VALID_EPOCH_MS && sysNow < _webTimeState.maxKnownEpochMs) {
    return _webTimeState.maxKnownEpochMs;
  }
  return sysNow;
}

export function getWebTrustedNowMsAlways() {
  if (_webTimeState.syncedEpochMs >= WEB_MIN_VALID_EPOCH_MS) {
    const perfNow = typeof performance !== "undefined" ? performance.now() : _webTimeState.syncedPerfMs;
    const elapsed = Math.max(0, perfNow - _webTimeState.syncedPerfMs);
    return Math.round(_webTimeState.syncedEpochMs + elapsed);
  }
  const sysNow = Date.now();
  if (_webTimeState.maxKnownEpochMs >= WEB_MIN_VALID_EPOCH_MS && sysNow < _webTimeState.maxKnownEpochMs) {
    return _webTimeState.maxKnownEpochMs;
  }
  return sysNow;
}

export function getWebTrustedDate(schoolTimingNode = null) {
  return new Date(getWebTrustedNowMs(schoolTimingNode));
}

export function getLocalIsoDate(dateObj = null) {
  const dt = dateObj instanceof Date && !Number.isNaN(dateObj.getTime()) ? dateObj : new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getWebTrustedTodayIso(schoolTimingNode = null) {
  const dt = getWebTrustedDate(schoolTimingNode);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const SESSION_KEY = "vt_web_session_v1";
const REMEMBER_LOGIN_KEY = "vt_web_remember_login_v1";
const CUSTOM_TOKEN_KEY = "vt_web_custom_tokens_v1";
const APK_DISMISS_KEY = "vt_android_apk_dismiss_at";

// Exact same deterministic AES-256-GCM parameters as Android CloudCryptoUtils.kt
const ENC_PREFIX = "ENC_V1:";
const CRYPTO_SEED = "VidyaTrack_RajSchool_AES256GCM_CloudSec_2025_v1#9B7F";
let cachedAesKey = null;

async function getAesKey() {
  if (cachedAesKey) return cachedAesKey;
  const enc = new TextEncoder();
  const hash = await crypto.subtle.digest("SHA-256", enc.encode(CRYPTO_SEED));
  cachedAesKey = await crypto.subtle.importKey(
    "raw",
    hash,
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"]
  );
  return cachedAesKey;
}

export async function decryptString(value) {
  if (!value || typeof value !== "string") return "";
  if (!value.startsWith(ENC_PREFIX)) return value;
  try {
    const b64 = value.slice(ENC_PREFIX.length).replace(/\s+/g, "");
    const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    if (raw.length <= 12) return "";
    const iv = raw.slice(0, 12);
    const cipherBytes = raw.slice(12);
    const key = await getAesKey();
    const plainBuf = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, tagLength: 128 },
      key,
      cipherBytes
    );
    return new TextDecoder().decode(plainBuf);
  } catch (e) {
    console.warn("decryptString failed:", e);
    return "";
  }
}

export async function decryptJsonObject(cipherText) {
  if (!cipherText || typeof cipherText !== "string") return null;
  const trimmed = cipherText.trim();
  if (!trimmed) return null;
  try {
    const decoded = trimmed.startsWith(ENC_PREFIX) ? await decryptString(trimmed) : trimmed;
    if (!decoded || !decoded.trim().startsWith("{")) return null;
    return JSON.parse(decoded);
  } catch (e) {
    console.warn("decryptJsonObject failed:", e);
    return null;
  }
}

export async function decodeCredentialRecord(rawObj, fallbackKey = "") {
  if (!rawObj || typeof rawObj !== "object") return null;
  let base = { ...rawObj };
  if (typeof rawObj.encData === "string") {
    const dec = await decryptJsonObject(rawObj.encData);
    if (dec && typeof dec === "object") {
      base = { ...rawObj, ...dec };
    }
    delete base.encData;
  }
  const out = {};
  for (const [k, v] of Object.entries(base)) {
    if (typeof v === "string" && v.startsWith(ENC_PREFIX)) {
      out[k] = await decryptString(v);
    } else {
      out[k] = v;
    }
  }
  if (!out.username && fallbackKey) out.username = fallbackKey;
  if (!out.updatedAt && rawObj.updatedAt) out.updatedAt = rawObj.updatedAt;
  if (fallbackKey) out._fbKey = fallbackKey;
  return out;
}

export async function encodeCredentialRecord(plainCredObj) {
  const updatedAt = Number(plainCredObj?.updatedAt || 0) > 0 ? Number(plainCredObj.updatedAt) : Date.now();
  return {
    encVersion: 1,
    encData: await encryptJsonObject({ ...(plainCredObj || {}), updatedAt }),
    updatedAt
  };
}

export async function encryptString(plainText) {
  const text = String(plainText ?? "");
  if (!text) return "";
  try {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await getAesKey();
    const cipherBuf = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, tagLength: 128 },
      key,
      new TextEncoder().encode(text)
    );
    const cipherBytes = new Uint8Array(cipherBuf);
    const combined = new Uint8Array(iv.length + cipherBytes.length);
    combined.set(iv, 0);
    combined.set(cipherBytes, iv.length);
    let bin = "";
    for (let i = 0; i < combined.length; i++) bin += String.fromCharCode(combined[i]);
    return ENC_PREFIX + btoa(bin);
  } catch (e) {
    console.warn("encryptString failed:", e);
    return text;
  }
}

export async function encryptJsonObject(obj) {
  return encryptString(JSON.stringify(obj || {}));
}

export async function decodeExamMarkRecord(rawObj) {
  if (!rawObj || typeof rawObj !== "object") return null;
  if (typeof rawObj.encPayload === "string") {
    const dec = await decryptJsonObject(rawObj.encPayload);
    if (dec) {
      if (!dec.id && rawObj.id) dec.id = rawObj.id;
      return dec;
    }
  }
  return rawObj;
}

// Step 1 Auth Helpers (Email/Password or Google Sign-In)
export function waitForFirebaseUser() {
  return new Promise((resolve) => {
    const unsub = onAuthStateChanged(auth, (user) => {
      unsub();
      resolve(user);
    });
  });
}

export async function firebaseEmailSignIn(email, password) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function firebaseEmailSignUp(email, password) {
  return createUserWithEmailAndPassword(auth, email.trim(), password);
}

export async function firebaseResetPassword(email) {
  return sendPasswordResetEmail(auth, email.trim());
}

export async function firebaseGoogleSignIn() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    return await signInWithPopup(auth, provider);
  } catch (err) {
    const code = err?.code || "";
    if (
      code === "auth/popup-blocked" ||
      code === "auth/cancelled-popup-request" ||
      code === "auth/operation-not-supported-in-this-environment"
    ) {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw err;
  }
}

export async function checkGoogleRedirectResult() {
  return getRedirectResult(auth);
}

export async function fullLogout() {
  stopVidyaTrackBellEngine();
  const cur = getWebSession();
  const activeEmail = String(auth.currentUser?.email || cur?.firebaseEmail || "").trim();
  if (cur) {
    try { await stopWebTeacherPresence(cur); } catch (_) {}
    try { await stopWebUserPresence(cur); } catch (_) {}
    try {
      await logWebActivity(
        cur,
        "WEB_LOGOUT",
        `${cur.displayName || cur.username} ने वेब पोर्टल से पूर्ण लॉगआउट किया`,
        `Role: ${getDisplayRoleLabel(cur.role)}${activeEmail ? ` • Email: ${activeEmail}` : ""}`,
        { immediate: true }
      );
    } catch (_) {}
  }
  if (activeEmail) {
    try { await recordWebEmailAndDeviceLog(cur || activeEmail, "WEB_EMAIL_LOGOUT"); } catch (_) {}
  }
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
  sessionStorage.clear();
  try { await signOut(auth); } catch (_) {}
  window.location.href = "./index.html";
}

export async function logoutSchoolUserOnly() {
  stopVidyaTrackBellEngine();
  const cur = getWebSession();
  const activeEmail = String(auth.currentUser?.email || cur?.firebaseEmail || "").trim();
  if (cur) {
    try { await stopWebTeacherPresence(cur); } catch (_) {}
    try { await stopWebUserPresence(cur); } catch (_) {}
    try {
      await logWebActivity(
        cur,
        "WEB_LOGOUT",
        `${cur.displayName || cur.username} ने वेब पोर्टल से यूज़र लॉगआउट किया`,
        `Role: ${getDisplayRoleLabel(cur.role)}${activeEmail ? ` • Email: ${activeEmail}` : ""}`,
        { immediate: true }
      );
    } catch (_) {}
    try { await recordWebEmailAndDeviceLog(cur, "WEB_LOGOUT"); } catch (_) {}
  }
  try {
    localStorage.removeItem(SESSION_KEY);
    Object.keys(sessionStorage).forEach((k) => {
      if (k.startsWith("vt_")) sessionStorage.removeItem(k);
    });
    sessionStorage.removeItem(SESSION_KEY);
    sessionStorage.clear();
  } catch (_) {}
  window.location.href = "./index.html";
}

export function loadRememberedLogin() {
  try {
    const raw = localStorage.getItem(REMEMBER_LOGIN_KEY);
    if (!raw) return { rememberEmail: true, savedEmail: "", rememberSchoolUser: true, savedUsername: "", savedSchoolCode: "" };
    const parsed = JSON.parse(raw);
    return {
      rememberEmail: parsed.rememberEmail !== false,
      savedEmail: String(parsed.savedEmail || "").trim(),
      rememberSchoolUser: parsed.rememberSchoolUser !== false,
      savedUsername: String(parsed.savedUsername || "").trim(),
      savedSchoolCode: String(parsed.savedSchoolCode || "").trim()
    };
  } catch (_) {
    return { rememberEmail: true, savedEmail: "", rememberSchoolUser: true, savedUsername: "", savedSchoolCode: "" };
  }
}

export function saveRememberedLogin(patch = {}) {
  try {
    const current = loadRememberedLogin();
    const next = {
      rememberEmail: patch.rememberEmail !== undefined ? Boolean(patch.rememberEmail) : current.rememberEmail,
      savedEmail: patch.savedEmail !== undefined ? String(patch.savedEmail || "").trim() : current.savedEmail,
      rememberSchoolUser: patch.rememberSchoolUser !== undefined ? Boolean(patch.rememberSchoolUser) : current.rememberSchoolUser,
      savedUsername: patch.savedUsername !== undefined ? String(patch.savedUsername || "").trim() : current.savedUsername,
      savedSchoolCode: patch.savedSchoolCode !== undefined ? String(patch.savedSchoolCode || "").trim() : current.savedSchoolCode
    };
    if (!next.rememberEmail) next.savedEmail = "";
    if (!next.rememberSchoolUser) {
      next.savedUsername = "";
      next.savedSchoolCode = "";
    }
    localStorage.setItem(REMEMBER_LOGIN_KEY, JSON.stringify(next));
  } catch (_) {}
}

export function clearRememberedLogin() {
  try { localStorage.removeItem(REMEMBER_LOGIN_KEY); } catch (_) {}
}

// Custom RTDB Token Support (Exact match with FirebaseSyncManager.kt)
async function deriveCustomFirebasePassword(email) {
  const enc = new TextEncoder();
  const input = `VidyaTrack_CustomRTDB_Auth_v1:${email.trim().toLowerCase()}`;
  const hashBuf = await crypto.subtle.digest("SHA-256", enc.encode(input));
  const hex = Array.from(new Uint8Array(hashBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
  return `VtErp#${hex}!9A`;
}

function isPrimaryRtdbUrl(url) {
  const clean = (url || "").trim().toLowerCase();
  if (!clean) return true;
  return clean.includes("vidya-track-app-default-rtdb");
}

function isSecondaryRtdbUrl(url) {
  const clean = (url || "").trim().toLowerCase();
  return clean.includes("vidhya-track-app-default-rtdb");
}

function _defaultDualProjects() {
  return [
    { projectId: FIREBASE_CONFIG.projectId, rtdbUrl: PRIMARY_RTDB_URL, webApiKey: "", isCustom: false },
    { projectId: SECONDARY_FIREBASE_CONFIG.projectId, rtdbUrl: SECONDARY_RTDB_URL, webApiKey: SECONDARY_FIREBASE_CONFIG.apiKey, isCustom: false }
  ];
}

function _isValidRtdbHttpsUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || "").trim());
    const h = u.hostname.toLowerCase();
    return u.protocol === "https:" && (h.endsWith(".firebasedatabase.app") || h.endsWith(".firebaseio.com")) && (!u.pathname || u.pathname === "/");
  } catch (_) {
    return false;
  }
}

function _mergeProjectRegistry(rawArr) {
  const map = new Map();
  for (const d of _defaultDualProjects()) {
    map.set(d.projectId.toLowerCase(), d);
  }
  if (Array.isArray(rawArr)) {
    for (const p of rawArr) {
      const pid = String(p?.projectId || "").trim();
      const url = String(p?.rtdbUrl || "").trim().replace(/\/+$/, "");
      if (!pid || !url || map.has(pid.toLowerCase()) || !_isValidRtdbHttpsUrl(url)) continue;
      map.set(pid.toLowerCase(), {
        projectId: pid,
        rtdbUrl: url,
        webApiKey: String(p?.webApiKey || "").trim(),
        isCustom: true
      });
    }
  }
  return Array.from(map.values());
}

const DUAL_FB_CACHE_KEY = "vt_dual_fb_active_v1";
const _dualFbState = {
  activeProjectId: FIREBASE_CONFIG.projectId,
  activeRtdbUrl: PRIMARY_RTDB_URL,
  projects: _defaultDualProjects(),
  switchEpoch: 1,
  lastSwitchedAtMs: 0,
  lastCheckMs: 0,
  loadedLocal: false
};

function _findManagedProjectByUrl(url) {
  const clean = String(url || "").trim().replace(/\/+$/, "").toLowerCase();
  if (!clean) return null;
  _loadDualFbCacheOnce();
  return (_dualFbState.projects || []).find((p) => clean.startsWith(String(p.rtdbUrl || "").toLowerCase())) || null;
}

function isManagedDualRtdbUrl(url) {
  const clean = (url || "").trim().toLowerCase();
  if (!clean) return true;
  if (isPrimaryRtdbUrl(clean) || isSecondaryRtdbUrl(clean)) return true;
  return Boolean(_findManagedProjectByUrl(clean));
}

function _loadDualFbCacheOnce() {
  if (_dualFbState.loadedLocal) return;
  _dualFbState.loadedLocal = true;
  try {
    const raw = localStorage.getItem(DUAL_FB_CACHE_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== "object") return;
    _dualFbState.projects = _mergeProjectRegistry(obj.projects);
    const activeId = String(obj.activeProjectId || "").trim().toLowerCase();
    const matched = _dualFbState.projects.find((p) => p.projectId.toLowerCase() === activeId);
    if (matched) {
      _dualFbState.activeProjectId = matched.projectId;
      _dualFbState.activeRtdbUrl = matched.rtdbUrl;
      _dualFbState.switchEpoch = Number(obj.switchEpoch || 1);
      _dualFbState.lastSwitchedAtMs = Number(obj.lastSwitchedAtMs || 0);
    }
  } catch (_) {}
}

export function getActiveDualRtdbUrl() {
  _loadDualFbCacheOnce();
  return (_dualFbState.activeRtdbUrl || PRIMARY_RTDB_URL).replace(/\/+$/, "");
}

function _resolveManagedRtdbBase(baseUrl) {
  const trimmed = String(baseUrl || "").trim().replace(/\/+$/, "");
  if (!trimmed || isManagedDualRtdbUrl(trimmed)) {
    return getActiveDualRtdbUrl();
  }
  return trimmed;
}

export async function refreshDualFirebaseActiveConfig(force = false) {
  _loadDualFbCacheOnce();
  const nowMs = Date.now();
  if (!force && (nowMs - _dualFbState.lastCheckMs) < 60000) {
    return _dualFbState;
  }
  _dualFbState.lastCheckMs = nowMs;
  const user = auth.currentUser;
  if (!user) return _dualFbState;

  const readCfg = async (proj) => {
    try {
      const isPrimary = proj.projectId.toLowerCase() === FIREBASE_CONFIG.projectId.toLowerCase();
      const tok = isPrimary
        ? await user.getIdToken()
        : await getCustomRtdbToken(proj.webApiKey || "", user.email || "");
      if (!tok) return null;
      const res = await fetch(`${proj.rtdbUrl}/Admin_Settings/dual_firebase_config.json?auth=${encodeURIComponent(tok)}`);
      if (!res.ok) return null;
      const data = await res.json();
      if (!data || typeof data !== "object") return null;
      return data;
    } catch (_) {
      return null;
    }
  };

  const candidates = (await Promise.all(_dualFbState.projects.map((p) => readCfg(p)))).filter(Boolean);
  if (candidates.length === 0) return _dualFbState;

  candidates.sort((a, b) => {
    const epDiff = Number(b.switchEpoch || 1) - Number(a.switchEpoch || 1);
    if (epDiff !== 0) return epDiff;
    const updDiff = Number(b.configUpdatedAtMs || 0) - Number(a.configUpdatedAtMs || 0);
    if (updDiff !== 0) return updDiff;
    return Number(b.lastSwitchedAtMs || 0) - Number(a.lastSwitchedAtMs || 0);
  });
  const best = candidates[0];
  _dualFbState.projects = _mergeProjectRegistry(best.projects);
  const targetId = String(best.activeProjectId || "").trim().toLowerCase();
  const matched = _dualFbState.projects.find((p) => p.projectId.toLowerCase() === targetId) || _dualFbState.projects[0];
  _dualFbState.activeProjectId = matched.projectId;
  _dualFbState.activeRtdbUrl = matched.rtdbUrl;
  _dualFbState.switchEpoch = Number(best.switchEpoch || 1);
  _dualFbState.lastSwitchedAtMs = Number(best.lastSwitchedAtMs || 0);
  try {
    localStorage.setItem(DUAL_FB_CACHE_KEY, JSON.stringify({
      activeProjectId: _dualFbState.activeProjectId,
      activeRtdbUrl: _dualFbState.activeRtdbUrl,
      projects: _dualFbState.projects,
      switchEpoch: _dualFbState.switchEpoch,
      lastSwitchedAtMs: _dualFbState.lastSwitchedAtMs
    }));
  } catch (_) {}
  return _dualFbState;
}

try {
  onAuthStateChanged(auth, (u) => {
    if (u) refreshDualFirebaseActiveConfig(true).catch(() => {});
  });
} catch (_) {}

async function getCustomRtdbToken(webApiKey, email) {
  const cleanKey = (webApiKey || "").trim();
  if (!cleanKey) return null;
  const cleanEmail = (email || "erp.sync@vidyatrack.app").trim().toLowerCase();
  const cacheKey = `${cleanKey}|${cleanEmail}`;

  try {
    const cache = JSON.parse(sessionStorage.getItem(CUSTOM_TOKEN_KEY) || "{}");
    const entry = cache[cacheKey];
    if (entry && entry.idToken && Date.now() < entry.expiresAt - 120000) {
      return entry.idToken;
    }
  } catch (_) {}

  const password = await deriveCustomFirebasePassword(cleanEmail);
  const payload = JSON.stringify({ email: cleanEmail, password, returnSecureToken: true });

  const tryEndpoint = async (endpoint) => {
    const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${endpoint}?key=${encodeURIComponent(cleanKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload
    });
    if (!res.ok) return null;
    return res.json();
  };

  let data = await tryEndpoint("signInWithPassword");
  if (!data) data = await tryEndpoint("signUp");
  if (!data?.idToken) return null;

  const expiresIn = parseInt(data.expiresIn || "3600", 10) || 3600;
  try {
    const cache = JSON.parse(sessionStorage.getItem(CUSTOM_TOKEN_KEY) || "{}");
    cache[cacheKey] = { idToken: data.idToken, expiresAt: Date.now() + expiresIn * 1000 };
    sessionStorage.setItem(CUSTOM_TOKEN_KEY, JSON.stringify(cache));
  } catch (_) {}
  return data.idToken;
}

export async function getAuthTokenForUrl(targetBaseUrl, webApiKey = "") {
  const user = auth.currentUser || (await waitForFirebaseUser());
  if (!user) throw new Error("क्लाउड साइन-इन आवश्यक है। कृपया पहले ईमेल या Google से लॉगिन करें।");
  if (isPrimaryRtdbUrl(targetBaseUrl)) {
    return user.getIdToken();
  }
  const matchedProj = _findManagedProjectByUrl(targetBaseUrl);
  const effectiveKey = isSecondaryRtdbUrl(targetBaseUrl)
    ? SECONDARY_FIREBASE_CONFIG.apiKey
    : (matchedProj?.webApiKey || webApiKey);
  if (effectiveKey) {
    const customTok = await getCustomRtdbToken(effectiveKey, user.email || "");
    if (customTok) return customTok;
  }
  return user.getIdToken();
}

// Low-level RTDB REST Helpers
export async function rtdbGet(baseUrl, path, webApiKey = "") {
  const cleanBase = _resolveManagedRtdbBase(baseUrl);
  const cleanPath = String(path || "").replace(/^\/+/, "").replace(/\.json$/, "");
  const token = await getAuthTokenForUrl(cleanBase, webApiKey);
  const url = `${cleanBase}/${cleanPath}.json?auth=${encodeURIComponent(token)}`;
  const res = await fetch(url, { method: "GET" });
  try {
    const dateHdr = res.headers?.get?.("Date");
    if (dateHdr) {
      const parsedMs = Date.parse(dateHdr);
      if (Number.isFinite(parsedMs) && parsedMs >= WEB_MIN_VALID_EPOCH_MS) {
        _anchorWebTrustedEpoch(parsedMs);
      }
    }
  } catch (_) {}
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`क्लाउड डेटा पढ़ने में त्रुटि (${res.status}): ${txt.slice(0, 140)}`);
  }
  return res.json();
}

export async function rtdbPut(baseUrl, path, dataObj, webApiKey = "") {
  const cleanBase = _resolveManagedRtdbBase(baseUrl);
  const cleanPath = String(path || "").replace(/^\/+/, "").replace(/\.json$/, "");
  const token = await getAuthTokenForUrl(cleanBase, webApiKey);
  const url = `${cleanBase}/${cleanPath}.json?auth=${encodeURIComponent(token)}`;
  const res = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(dataObj)
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`डेटा सहेजने में त्रुटि (${res.status}): ${txt.slice(0, 140)}`);
  }
  return res.json();
}

export async function rtdbPatch(baseUrl, path, dataObj, webApiKey = "") {
  const cleanBase = _resolveManagedRtdbBase(baseUrl);
  const cleanPath = String(path || "").replace(/^\/+/, "").replace(/\.json$/, "");
  const token = await getAuthTokenForUrl(cleanBase, webApiKey);
  const url = `${cleanBase}/${cleanPath}.json?auth=${encodeURIComponent(token)}`;
  const res = await fetch(url, {
    method: "PATCH",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(dataObj)
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`डेटा अपडेट करने में त्रुटि (${res.status}): ${txt.slice(0, 140)}`);
  }
  return res.json();
}

export async function rtdbDelete(baseUrl, path, webApiKey = "") {
  const cleanBase = _resolveManagedRtdbBase(baseUrl);
  const cleanPath = String(path || "").replace(/^\/+/, "").replace(/\.json$/, "");
  const token = await getAuthTokenForUrl(cleanBase, webApiKey);
  const url = `${cleanBase}/${cleanPath}.json?auth=${encodeURIComponent(token)}`;
  const res = await fetch(url, { method: "DELETE" });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`डेटा हटाने में त्रुटि (${res.status}): ${txt.slice(0, 140)}`);
  }
  return true;
}

export function normalizeFirebaseCollection(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.filter((item) => item && typeof item === "object");
  }
  if (typeof raw === "object") {
    const list = [];
    for (const [k, v] of Object.entries(raw)) {
      if (v && typeof v === "object") {
        list.push({ _fbKey: k, ...v });
      }
    }
    return list;
  }
  return [];
}

export function flattenHomeworkRecords(raw) {
  const results = [];
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if ("studentId" in node && ("checkDate" in node || "isChecked" in node)) {
      results.push(node);
      return;
    }
    Object.values(node).forEach(walk);
  };
  walk(raw);
  return results;
}

export function flattenAttendanceRecords(raw) {
  const results = [];
  const walk = (node, parentKey = "") => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) { node.forEach((n) => walk(n, parentKey)); return; }
    const looksLikeAtt = ("targetId" in node || "studentId" in node) && ("date" in node || "meeting1Status" in node || "status" in node);
    if (looksLikeAtt) {
      const inferredType = node.targetType || (parentKey === "teacher_attendance" ? "TEACHER" : "STUDENT");
      results.push({ ...node, targetType: inferredType });
      return;
    }
    for (const [k, v] of Object.entries(node)) {
      if (k === "currentSessionId" || k === "sessionId") continue;
      if (v && typeof v === "object") {
        walk(v, k === "student_attendance" || k === "teacher_attendance" ? k : parentKey);
      }
    }
  };
  walk(raw);
  return results;
}

export function normalizeMobile10(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 10) return digits;
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  return "";
}

// Step 2: School Username/Password Auth + Session & Multi-School Resolution
export function getWebSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

export function saveWebSession(sessionObj, remember = true) {
  const serialized = JSON.stringify(sessionObj);
  if (remember) {
    localStorage.setItem(SESSION_KEY, serialized);
    sessionStorage.removeItem(SESSION_KEY);
  } else {
    sessionStorage.setItem(SESSION_KEY, serialized);
    localStorage.removeItem(SESSION_KEY);
  }
}

export function parseAdminMobileNumbers(raw) {
  if (!raw) return [];
  const seen = new Set();
  const out = [];
  String(raw)
    .split(/[,;\n]+/)
    .map((s) => normalizeMobile10(s))
    .filter((m) => m.length === 10)
    .forEach((m) => {
      if (!seen.has(m) && out.length < 4) {
        seen.add(m);
        out.push(m);
      }
    });
  return out;
}

export function formatAdminMobileNumbersCsv(list) {
  const arr = Array.isArray(list) ? list : parseAdminMobileNumbers(list);
  const seen = new Set();
  const out = [];
  arr.forEach((item) => {
    const m = normalizeMobile10(item);
    if (m.length === 10 && !seen.has(m) && out.length < 4) {
      seen.add(m);
      out.push(m);
    }
  });
  return out.join(",");
}

export function isMobileInAdminList(mobile, adminMobilesCsv) {
  const m10 = normalizeMobile10(mobile);
  if (m10.length !== 10) return false;
  return parseAdminMobileNumbers(adminMobilesCsv).includes(m10);
}

export function isWebAdminRole(role, username = "") {
  const r = String(role || "").trim().toUpperCase();
  const u = String(username || "").trim().toLowerCase();
  return r === "ADMIN" || r === "SUPER_ADMIN" || u === "admin";
}

export function normalizeRole(role) {
  const r = String(role || "").trim().toUpperCase();
  if (r === "TEACHER") return "TEACHER";
  if (r === "PARENTS" || r === "PARENT") return "PARENTS";
  if (r === "BUS") return "BUS";
  if (r === "ADMIN" || r === "SUPER_ADMIN") return "ADMIN";
  return "STANDARD_USER";
}

export function getDisplayRoleLabel(role) {
  const norm = normalizeRole(role);
  if (norm === "TEACHER") return "Teacher";
  if (norm === "PARENTS") return "Parents";
  if (norm === "STANDARD_USER") return "Admin";
  return norm;
}

export function getHomeUrlForRole(role) {
  const norm = normalizeRole(role);
  if (norm === "TEACHER") return "./teacherPortal.html";
  if (norm === "PARENTS") return "./parentsPortal.html";
  return "./dashBoard.html";
}

// ==================== PASSWORD POLICY & SHOW/HIDE HELPERS (Exact Android PasswordPolicyUtils Parity) ====================
export const PASSWORD_RULES_HINT_HI =
  "नियम: कम से कम 8 अक्षर, 1 बड़ा अक्षर (A-Z), 1 छोटा अक्षर (a-z), 1 अंक (0-9), 1 विशेष चिह्न (@!*$~), तथा वर्तमान या पिछले पासवर्ड से अलग होना चाहिए।";

export function computeRegularDefaultPassword(schoolCode) {
  const digits = String(schoolCode || "").trim().replace(/\D/g, "");
  if (digits.length < 2) return "9828405629";
  const arr = digits.split("");
  for (let i = 0; i < arr.length - 1; i++) {
    const tmp = arr[i];
    arr[i] = arr[i + 1];
    arr[i + 1] = tmp;
  }
  return arr.join("");
}

export function computeStandardUserDefaultPassword(schoolCode) {
  const digits = String(schoolCode || "").trim().replace(/\D/g, "");
  if (digits.length < 2) return "9799085769";
  const arr = digits.split("");
  for (let i = arr.length - 2; i >= 0; i--) {
    const tmp = arr[i];
    arr[i] = arr[i + 1];
    arr[i + 1] = tmp;
  }
  return arr.join("");
}

export function isComputedOrLegacyDefaultPassword(password, schoolCode = "", username = "") {
  const clean = String(password || "").trim();
  if (!clean) return false;
  const lower = clean.toLowerCase();
  const uLower = String(username || "").trim().toLowerCase();
  const staticDefaults = new Set([
    "admin123", "8982046592", "9799085769", "user123", "userone123", "usertwo123",
    "userthree123", "userfour123", "pass123", "9828405629", "teacher123", "bus123",
    "driver123", "123456", "password"
  ]);
  if (staticDefaults.has(lower)) return true;
  if (uLower && lower === `${uLower}123`) return true;
  const digits = String(schoolCode || "").trim().replace(/\D/g, "");
  if (digits.length >= 2) {
    if (clean === computeRegularDefaultPassword(digits) || clean === computeStandardUserDefaultPassword(digits)) {
      return true;
    }
  }
  return false;
}

export function hasThreeSequentialChars(password) {
  const lower = String(password || "").toLowerCase();
  if (lower.length < 3) return false;
  for (let i = 0; i <= lower.length - 3; i++) {
    const c0 = lower.charCodeAt(i);
    const c1 = lower.charCodeAt(i + 1);
    const c2 = lower.charCodeAt(i + 2);
    const allDigits = c0 >= 48 && c0 <= 57 && c1 >= 48 && c1 <= 57 && c2 >= 48 && c2 <= 57;
    const allLetters = c0 >= 97 && c0 <= 122 && c1 >= 97 && c1 <= 122 && c2 >= 97 && c2 <= 122;
    if (allDigits || allLetters) {
      const d1 = c1 - c0;
      const d2 = c2 - c1;
      if ((d1 === 1 && d2 === 1) || (d1 === -1 && d2 === -1)) return true;
    }
  }
  return false;
}

export function validateNewPassword(newPassword, currentPassword = "", previousPassword = "") {
  const clean = String(newPassword || "").trim();
  if (clean.length < 8) return "नया पासवर्ड कम से कम 8 अक्षरों का होना चाहिए!";
  if (!/[0-9]/.test(clean)) return "नए पासवर्ड में कम से कम 1 अंक (0-9) होना आवश्यक है!";
  if (!/[a-z]/.test(clean)) return "नए पासवर्ड में कम से कम 1 छोटा अंग्रेज़ी अक्षर (a-z) होना आवश्यक है!";
  if (!/[A-Z]/.test(clean)) return "नए पासवर्ड में कम से कम 1 बड़ा अंग्रेज़ी अक्षर (A-Z) होना आवश्यक है!";
  if (!/[@!*$~]/.test(clean)) {
    return "नए पासवर्ड में इनमें से कम से कम 1 विशेष चिह्न (@!*$~) होना आवश्यक है!";
  }
  const cleanCurr = String(currentPassword || "").trim();
  if (cleanCurr && clean === cleanCurr) {
    return "नया पासवर्ड वर्तमान पासवर्ड के समान नहीं हो सकता! कृपया कोई भिन्न पासवर्ड चुनें।";
  }
  const cleanPrev = String(previousPassword || "").trim();
  if (cleanPrev && clean === cleanPrev) {
    return "नया पासवर्ड आपके पिछले उपयोग किए गए पासवर्ड के समान नहीं हो सकता! कृपया नया भिन्न पासवर्ड चुनें।";
  }
  return null;
}

export function attachPasswordEyeToggles(root = document) {
  if (!root || typeof root.querySelectorAll !== "function") return;
  root.querySelectorAll(".vt-pw-eye[data-pw-target]").forEach((btn) => {
    if (btn.dataset.pwBound === "1") return;
    btn.dataset.pwBound = "1";
    btn.addEventListener("click", () => {
      const targetId = btn.getAttribute("data-pw-target");
      const inp = targetId ? (root.querySelector(`#${targetId}`) || document.getElementById(targetId)) : null;
      if (!inp) return;
      const show = inp.type === "password";
      inp.type = show ? "text" : "password";
      btn.textContent = show ? "🙈" : "👁️";
      btn.setAttribute("aria-label", show ? "पासवर्ड छुपाएं" : "पासवर्ड दिखाएं");
      inp.focus();
    });
  });
}

export async function authenticateSchoolUser(usernameInput, passwordInput, preferredSchoolCode = "", rememberSession = true) {
  const cleanUser = String(usernameInput || "").trim();
  const cleanPass = String(passwordInput || "").trim();
  if (!cleanUser || !cleanPass) {
    throw new Error("कृपया यूज़रनेम / मोबाइल नंबर और पासवर्ड दोनों दर्ज करें।");
  }

  const rawCreds = await rtdbGet(PRIMARY_RTDB_URL, "Users_Credentials");
  if (!rawCreds || typeof rawCreds !== "object") {
    throw new Error("यूज़र खाता डेटा उपलब्ध नहीं है। कृपया थोड़ी देर बाद पुनः प्रयास करें।");
  }

  const inputLower = cleanUser.toLowerCase();
  const inputMob10 = normalizeMobile10(cleanUser);
  const candidateMap = new Map();
  const decodedAll = [];

  for (const [key, val] of Object.entries(rawCreds)) {
    if (key === "All_Payments" || !val || typeof val !== "object") continue;
    const dec = await decodeCredentialRecord(val, key);
    if (!dec) continue;
    decodedAll.push(dec);
    if (isWebAdminRole(dec.role, dec.username)) continue;

    const decUser = String(dec.username || "").trim().toLowerCase();
    const decUserMob10 = normalizeMobile10(dec.username || "");
    const decCredMobileRaw = dec.mobileNumber || dec.phone || dec.mobile || dec.contactNumber || "";
    dec._credMobileNumber = decCredMobileRaw;
    const decMob10 = normalizeMobile10(decCredMobileRaw);

    const isDirectMatch = decUser === inputLower || (inputMob10.length === 10 && decUserMob10 === inputMob10);
    const isMobileMatch = inputMob10.length === 10 && decMob10 === inputMob10;

    if (isDirectMatch || isMobileMatch) {
      const mapKey = decUser || key.toLowerCase();
      if (!candidateMap.has(mapKey)) {
        candidateMap.set(mapKey, { rec: dec, isDirect: isDirectMatch });
      }
    }
  }

  // Fallback for Teacher accounts whose User credential did not store mobileNumber yet,
  // while their Teacher profile in the school's teachers node matches the entered 10-digit mobile.
  if (inputMob10.length === 10) {
    const existingHasPassMatch = Array.from(candidateMap.values()).some(
      (c) => String(c.rec.password || "").trim() === cleanPass
    );
    if (!existingHasPassMatch) {
      const teacherPassCandidates = decodedAll.filter((dec) => {
        if (isWebAdminRole(dec.role, dec.username)) return false;
        if (normalizeRole(dec.role) !== "TEACHER") return false;
        if (String(dec.password || "").trim() !== cleanPass) return false;
        const mapKey = String(dec.username || "").trim().toLowerCase();
        return mapKey && !candidateMap.has(mapKey);
      });
      const schoolTeachersCache = new Map();
      for (const dec of teacherPassCandidates) {
        const codesForTch = String(dec.schoolCodeNumber || "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        const targetCodes = preferredSchoolCode ? [preferredSchoolCode.trim(), ...codesForTch] : codesForTch;
        let matchedBySchoolProfile = false;
        for (const sc of targetCodes) {
          if (!sc) continue;
          const safeC = sc.replace(/[.#$\[\]\/]/g, "_");
          let tList = schoolTeachersCache.get(safeC);
          if (!tList) {
            tList = [];
            try {
              const sMeta = await rtdbGet(PRIMARY_RTDB_URL, `SCHOOLS/${safeC}`);
              const sUrl = sMeta?.dataUrl && String(sMeta.dataUrl).startsWith("https://")
                ? String(sMeta.dataUrl).replace(/\/+$/, "")
                : PRIMARY_RTDB_URL;
              const sNode = String(sMeta?.nodeName || "School_Data").trim() || "School_Data";
              const sKey = String(sMeta?.webApiKey || "").trim();
              const rawSess = await rtdbGet(sUrl, `${sNode}/sessions`, sKey).catch(() => null);
              const sessArr = normalizeFirebaseCollection(rawSess);
              const curSess = sessArr.find((s) => s.isCurrent === true) ||
                [...sessArr].sort((a, b) => String(b.sessionName || "").localeCompare(String(a.sessionName || "")))[0];
              const sSessKey = String(curSess?.sessionName || "2026-27").trim().replace(/[.#$\[\]\/]/g, "_");
              const rawT = await rtdbGet(sUrl, `${sNode}/${sSessKey}/teachers`, sKey).catch(() => null);
              tList = normalizeFirebaseCollection(rawT);
            } catch (_) {}
            schoolTeachersCache.set(safeC, tList);
          }
          const decU = String(dec.username || "").trim().toLowerCase();
          const decTid = Number(dec.teacherId || 0);
          const decTName = String(dec.teacherName || "").trim().toLowerCase();
          const matchedT = tList.find((t) => {
            const tMob = normalizeMobile10(t.mobileNumber || t.phone || "");
            if (tMob !== inputMob10) return false;
            if (decTid > 0 && Number(t.id) === decTid) return true;
            if (decU && String(t.employeeCode || "").trim().toLowerCase() === decU) return true;
            if (decTName && String(t.fullName || t.name || "").trim().toLowerCase() === decTName) return true;
            return false;
          });
          if (matchedT) {
            dec.mobileNumber = dec.mobileNumber || matchedT.mobileNumber || matchedT.phone || inputMob10;
            if (!dec.teacherId && matchedT.id) dec.teacherId = matchedT.id;
            if (!dec.teacherName && (matchedT.fullName || matchedT.name)) dec.teacherName = matchedT.fullName || matchedT.name;
            matchedBySchoolProfile = true;
            break;
          }
        }
        if (matchedBySchoolProfile) {
          candidateMap.set(String(dec.username || "").trim().toLowerCase(), { rec: dec, isDirect: false });
        }
      }
    }
  }

  const candidateEntries = Array.from(candidateMap.values());
  if (candidateEntries.length === 0) {
    throw new Error("यूज़र नहीं मिला (No user found)। कृपया सही यूज़रनेम या मोबाइल नंबर जांचें।");
  }

  const passMatches = candidateEntries.filter((c) => String(c.rec.password || "").trim() === cleanPass);
  if (passMatches.length === 0) {
    throw new Error("पासवर्ड गलत है। कृपया पुनः प्रयास करें।");
  }
  const directPassMatches = passMatches.filter((c) => c.isDirect);
  let userRec = null;
  if (passMatches.length > 1 && directPassMatches.length !== 1) {
    // Support same mobile linked to Teacher/User profiles across multiple distinct schools:
    // Show School Selection dropdown so user can choose their school and log in!
    const codeToUserMap = new Map();
    let hasSameSchoolConflict = false;
    for (const entry of passMatches) {
      const rec = entry.rec;
      if (isWebAdminRole(rec.role, rec.username)) continue;
      if (rec.isLoginEnabled === false || String(rec.status || "ACTIVE").toUpperCase() === "INACTIVE") continue;
      const recCodes = String(rec.schoolCodeNumber || "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (recCodes.length === 0) {
        hasSameSchoolConflict = true;
        continue;
      }
      for (const sc of recCodes) {
        if (codeToUserMap.has(sc)) {
          hasSameSchoolConflict = true;
        } else {
          codeToUserMap.set(sc, rec);
        }
      }
    }

    const prefClean = String(preferredSchoolCode || "").trim();
    if (prefClean && codeToUserMap.has(prefClean)) {
      userRec = codeToUserMap.get(prefClean);
    } else if (!hasSameSchoolConflict && codeToUserMap.size > 1) {
      const choices = [];
      for (const c of codeToUserMap.keys()) {
        try {
          const safeC = c.replace(/[.#$\[\]\/]/g, "_");
          const m = await rtdbGet(PRIMARY_RTDB_URL, `SCHOOLS/${safeC}`);
          choices.push({ code: c, schoolName: m?.schoolName || `School ${c}`, nodeName: m?.nodeName || "School_Data" });
        } catch (_) {
          choices.push({ code: c, schoolName: `School ${c}`, nodeName: "School_Data" });
        }
      }
      const firstRec = codeToUserMap.values().next().value;
      return { needsSchoolSelection: true, choices, userRec: firstRec };
    } else {
      throw new Error("इस मोबाइल नंबर पर एक से अधिक खाते एक ही पासवर्ड के साथ हैं। कृपया अपने User ID से लॉगिन करें।");
    }
  } else {
    userRec = (directPassMatches.length === 1 ? directPassMatches[0] : passMatches[0]).rec;
  }

  if (isWebAdminRole(userRec.role, userRec.username)) {
    throw new Error("यूज़र नहीं मिला (No user found)। कृपया सही यूज़रनेम या मोबाइल नंबर जांचें।");
  }

  if (userRec.isLoginEnabled === false || String(userRec.status || "ACTIVE").toUpperCase() === "INACTIVE") {
    throw new Error("यह खाता वर्तमान में निष्क्रिय (Disabled) है। कृपया स्कूल कार्यालय से संपर्क करें।");
  }

  const roleNorm = normalizeRole(userRec.role);
  if (roleNorm === "BUS") {
    throw new Error("बस चालक / GPS ट्रैकिंग पोर्टल केवल Android App में चलता है।");
  }

  const codes = String(userRec.schoolCodeNumber || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  if (codes.length > 1 && !preferredSchoolCode) {
    const choices = [];
    for (const c of codes) {
      try {
        const safeC = c.replace(/[.#$\[\]\/]/g, "_");
        const m = await rtdbGet(PRIMARY_RTDB_URL, `SCHOOLS/${safeC}`);
        choices.push({ code: c, schoolName: m?.schoolName || `School ${c}`, nodeName: m?.nodeName || "School_Data" });
      } catch (_) {
        choices.push({ code: c, schoolName: `School ${c}`, nodeName: "School_Data" });
      }
    }
    return { needsSchoolSelection: true, choices, userRec };
  }

  const chosenCode =
    (preferredSchoolCode && codes.includes(preferredSchoolCode.trim()) ? preferredSchoolCode.trim() : "") ||
    preferredSchoolCode.trim() ||
    codes[0] ||
    "";

  let schoolMeta = null;
  if (chosenCode) {
    try {
      const safeCode = chosenCode.replace(/[.#$\[\]\/]/g, "_");
      schoolMeta = await rtdbGet(PRIMARY_RTDB_URL, `SCHOOLS/${safeCode}`);
    } catch (_) {}
  }

  const dataUrl =
    schoolMeta?.dataUrl && String(schoolMeta.dataUrl).startsWith("https://")
      ? String(schoolMeta.dataUrl).replace(/\/+$/, "")
      : PRIMARY_RTDB_URL;
  const nodeName = String(schoolMeta?.nodeName || "School_Data").trim() || "School_Data";
  const webApiKey = String(schoolMeta?.webApiKey || "").trim();

  let schoolInfo = null;
  let sessions = [];
  try { schoolInfo = await rtdbGet(dataUrl, `${nodeName}/school_info`, webApiKey); } catch (_) {}
  try {
    const rawSess = await rtdbGet(dataUrl, `${nodeName}/sessions`, webApiKey);
    sessions = normalizeFirebaseCollection(rawSess);
  } catch (_) {}

  const activeSession =
    sessions.find((s) => s.isCurrent === true) ||
    sessions[sessions.length - 1] || { id: 1, sessionName: "2025-26", isCurrent: true };

  const sessionKey = String(activeSession.sessionName || "2025-26")
    .trim()
    .replace(/[.#$\[\]\/]/g, "_");

  // Auto-resolve teacherId & displayName from school teachers node if TEACHER login came via mobile or missing teacherId
  let resolvedTeacherId = Number(userRec.teacherId || 0);
  let resolvedDisplayName = userRec.teacherName || userRec.username;
  if (roleNorm === "TEACHER" && resolvedTeacherId <= 0) {
    try {
      const rawTch = await rtdbGet(dataUrl, `${nodeName}/${sessionKey}/teachers`, webApiKey);
      const tList = normalizeFirebaseCollection(rawTch);
      const uLower = String(userRec.username || "").trim().toLowerCase();
      const mob10 = normalizeMobile10(userRec.mobileNumber || cleanUser);
      const matchTch =
        tList.find((t) => String(t.employeeCode || "").trim().toLowerCase() === uLower && uLower) ||
        tList.find((t) => mob10 && normalizeMobile10(t.mobileNumber || t.phone || "") === mob10) ||
        tList.find((t) => String(t.fullName || t.name || "").trim().toLowerCase() === String(userRec.teacherName || "").trim().toLowerCase());
      if (matchTch) {
        resolvedTeacherId = Number(matchTch.id || 0);
        if (matchTch.fullName || matchTch.name) resolvedDisplayName = matchTch.fullName || matchTch.name;
      }
    } catch (_) {}
  }

  const adminMobileNumbers = formatAdminMobileNumbersCsv(
    parseAdminMobileNumbers(schoolInfo?.adminMobileNumbers || schoolMeta?.adminMobileNumbers || "")
  );
  const credMobileForAdminCheck =
    userRec._credMobileNumber !== undefined ? userRec._credMobileNumber : (userRec.mobileNumber || "");
  const isTeacherAdminEligible =
    roleNorm === "TEACHER" && isMobileInAdminList(credMobileForAdminCheck, adminMobileNumbers);

  const effSchoolCode = chosenCode || schoolInfo?.schoolCodeNumber || "";
  const isMandatoryReset =
    userRec.mustChangePassword === true ||
    (userRec.mustChangePassword !== false &&
      isComputedOrLegacyDefaultPassword(cleanPass, effSchoolCode, userRec.username));

  const fbUser = auth.currentUser;
  const sessionObj = {
    firebaseEmail: fbUser?.email || "",
    username: userRec.username,
    credKey: userRec._fbKey || String(userRec.username || "").trim().replace(/[.#$\[\]\/]/g, "_"),
    baseRole: roleNorm,
    role: roleNorm,
    rawRole: userRec.role || roleNorm,
    mustChangePassword: isMandatoryReset,
    previousPassword: String(userRec.previousPassword || ""),
    teacherId: resolvedTeacherId,
    displayName: resolvedDisplayName,
    mobileNumber: userRec.mobileNumber || "",
    userProfileMobile: credMobileForAdminCheck || "",
    adminMobileNumbers,
    isTeacherAdminEligible,
    isAdminModeOn: false,
    schoolCodeNumber: effSchoolCode,
    schoolName: schoolInfo?.schoolName || schoolMeta?.schoolName || "VidyaTrack School",
    schoolAddress: schoolInfo?.address || "",
    schoolPhone: schoolInfo?.phone || "",
    principalName: schoolInfo?.principalName || "",
    dataUrl,
    nodeName,
    webApiKey,
    activeSessionId: Number(activeSession.id || 1),
    activeSessionName: activeSession.sessionName || "2025-26",
    sessionKey,
    rememberSession: Boolean(rememberSession),
    loggedInAt: Date.now()
  };

  saveWebSession(sessionObj, Boolean(rememberSession));
  const loginEmailTag = sessionObj.firebaseEmail ? ` • Email: ${sessionObj.firebaseEmail}` : "";
  await Promise.allSettled([
    pushWebUserPresence(sessionObj, true, false),
    recordWebEmailAndDeviceLog(sessionObj, "WEB_LOGIN"),
    logWebActivity(
      sessionObj,
      "WEB_LOGIN",
      `${sessionObj.displayName || sessionObj.username} (${getDisplayRoleLabel(sessionObj.role)}) ने वेब पोर्टल पर लॉगिन किया`,
      `School: ${sessionObj.schoolName} (${sessionObj.schoolCodeNumber || "-"}) • Session: ${sessionObj.activeSessionName}${loginEmailTag}`,
      { immediate: true }
    )
  ]);
  return { needsSchoolSelection: false, session: sessionObj };
}

export async function updateWebUserPassword(session, currentPasswordInput, newPasswordInput, { skipCurrentCheck = false } = {}) {
  if (!session || !session.username) throw new Error("मान्य लॉगिन सत्र उपलब्ध नहीं है।");
  const curPass = String(currentPasswordInput || "").trim();
  const newPass = String(newPasswordInput || "").trim();
  if (!skipCurrentCheck && !curPass) throw new Error("कृपया वर्तमान पासवर्ड दर्ज करें।");

  let credKey = String(session.credKey || session.username || "").trim().replace(/[.#$\[\]\/]/g, "_");
  let rawExisting = await rtdbGet(PRIMARY_RTDB_URL, `Users_Credentials/${credKey}`).catch(() => null);
  let decodedExisting = rawExisting ? await decodeCredentialRecord(rawExisting, credKey) : null;

  if (!decodedExisting || !decodedExisting.username) {
    const allCreds = await rtdbGet(PRIMARY_RTDB_URL, "Users_Credentials").catch(() => null);
    if (allCreds && typeof allCreds === "object") {
      const targetLower = String(session.username || "").trim().toLowerCase();
      for (const [k, v] of Object.entries(allCreds)) {
        if (k === "All_Payments" || !v || typeof v !== "object") continue;
        const dec = await decodeCredentialRecord(v, k);
        if (dec && String(dec.username || "").trim().toLowerCase() === targetLower) {
          credKey = k;
          decodedExisting = dec;
          break;
        }
      }
    }
  }

  if (!decodedExisting) {
    throw new Error("क्लाउड पर यूज़र खाता विवरण प्राप्त नहीं हुआ। कृपया पुनः प्रयास करें।");
  }
  const storedCurPass = String(decodedExisting.password || "").trim();
  if (!skipCurrentCheck && storedCurPass && curPass !== storedCurPass) {
    throw new Error("वर्तमान पासवर्ड सही नहीं है!");
  }
  const prevPass = String(decodedExisting.previousPassword || session.previousPassword || "").trim();
  const valErr = validateNewPassword(newPass, storedCurPass || curPass, prevPass);
  if (valErr) throw new Error(valErr);

  const now = Date.now();
  const cleanMerged = {
    ...decodedExisting,
    username: decodedExisting.username || session.username,
    password: newPass,
    previousPassword: storedCurPass || curPass,
    mustChangePassword: false,
    updatedAt: now
  };
  delete cleanMerged._fbKey;
  delete cleanMerged._credMobileNumber;

  const encoded = await encodeCredentialRecord(cleanMerged);
  await rtdbPut(PRIMARY_RTDB_URL, `Users_Credentials/${credKey}`, encoded);

  if (!isWebAdminRole(cleanMerged.role, cleanMerged.username) && session.nodeName) {
    try {
      await rtdbPut(session.dataUrl || PRIMARY_RTDB_URL, `${session.nodeName}/users/${credKey}`, encoded, session.webApiKey || "");
    } catch (_) {}
  }

  session.credKey = credKey;
  session.previousPassword = cleanMerged.previousPassword;
  session.mustChangePassword = false;
  saveWebSession(session, session.rememberSession !== false);

  logWebActivity(
    session,
    "CHANGE_PASSWORD",
    `${session.displayName || session.username} ने पासवर्ड सफलतापूर्वक अपडेट किया`,
    `Role: ${getDisplayRoleLabel(session.role)}`
  ).catch(() => {});
  return true;
}

// ==================== USER PROFILE EDIT & MULTI-STEP PASSWORD RECOVERY (Exact Android Parity) ====================
export const SECURITY_QUESTIONS_PRESET = [
  "विद्यालय का नाम क्या है?",
  "आपका जन्म स्थान (गाँव/शहर) क्या है?",
  "आपके प्रिय विषय का नाम क्या है?",
  "आपकी माता जी का नाम क्या है?",
  "आपके पहले विद्यालय का नाम क्या है?"
];

async function resolveUserCredentialRecordByUsername(username, preferredCredKey = "") {
  const cleanUser = String(username || "").trim();
  const targetLower = cleanUser.toLowerCase();
  const safeKey = String(preferredCredKey || cleanUser).trim().replace(/[.#$\[\]\/]/g, "_");
  if (safeKey) {
    const directRaw = await rtdbGet(PRIMARY_RTDB_URL, `Users_Credentials/${safeKey}`).catch(() => null);
    if (directRaw && typeof directRaw === "object") {
      const dec = await decodeCredentialRecord(directRaw, safeKey);
      if (dec && (!targetLower || String(dec.username || "").trim().toLowerCase() === targetLower)) {
        return { credKey: safeKey, record: dec };
      }
    }
  }
  const allCreds = await rtdbGet(PRIMARY_RTDB_URL, "Users_Credentials").catch(() => null);
  if (allCreds && typeof allCreds === "object") {
    for (const [k, v] of Object.entries(allCreds)) {
      if (k === "All_Payments" || !v || typeof v !== "object") continue;
      const dec = await decodeCredentialRecord(v, k);
      if (dec && String(dec.username || "").trim().toLowerCase() === targetLower) {
        return { credKey: k, record: dec };
      }
    }
  }
  return null;
}

export async function loadCurrentWebUserRecord(session) {
  if (!session || !session.username) throw new Error("मान्य लॉगिन सत्र उपलब्ध नहीं है।");
  const found = await resolveUserCredentialRecordByUsername(session.username, session.credKey || "");
  if (!found || !found.record) {
    throw new Error("क्लाउड पर आपका यूज़र खाता विवरण नहीं मिला।");
  }
  return found;
}

export async function saveCurrentWebUserProfile(session, { displayName = "", mobileNumber = "", securityQuestion = "", securityAnswer = "" } = {}) {
  if (!session || !session.username) throw new Error("मान्य लॉगिन सत्र उपलब्ध नहीं है।");
  const found = await resolveUserCredentialRecordByUsername(session.username, session.credKey || "");
  if (!found || !found.record) {
    throw new Error("क्लाउड पर आपका यूज़र खाता विवरण नहीं मिला।");
  }
  const { credKey, record } = found;
  const cleanName = String(displayName || "").trim();
  const cleanMobileRaw = String(mobileNumber || "").trim();
  const cleanMobile10 = cleanMobileRaw ? normalizeMobile10(cleanMobileRaw) : "";
  if (cleanMobileRaw && cleanMobile10.length !== 10) {
    throw new Error("कृपया सही 10 अंकों का मोबाइल नंबर दर्ज करें।");
  }
  const curMobile10 = normalizeMobile10(record.mobileNumber || session.userProfileMobile || "");
  if (
    session.baseRole === "TEACHER" &&
    cleanMobile10 &&
    cleanMobile10 !== curMobile10 &&
    isMobileInAdminList(cleanMobile10, session.adminMobileNumbers || "")
  ) {
    throw new Error("सुरक्षा कारणों से विद्यालय एडमिन मोबाइल नंबर को स्वयं की यूज़र प्रोफ़ाइल में सेट नहीं किया जा सकता। कृपया कार्यालय से संपर्क करें।");
  }

  const cleanSecQ = String(securityQuestion || "").trim() || String(record.securityQuestion || "विद्यालय का नाम क्या है?").trim();
  const cleanSecA = String(securityAnswer || "").trim();

  const merged = {
    ...record,
    username: record.username || session.username,
    teacherName: cleanName || record.teacherName || session.displayName || session.username,
    mobileNumber: cleanMobile10 || (cleanMobileRaw === "" ? "" : record.mobileNumber || ""),
    securityQuestion: cleanSecQ,
    securityAnswer: cleanSecA || record.securityAnswer || "",
    updatedAt: Date.now()
  };
  delete merged._fbKey;
  delete merged._credMobileNumber;

  const encoded = await encodeCredentialRecord(merged);
  await rtdbPut(PRIMARY_RTDB_URL, `Users_Credentials/${credKey}`, encoded);

  if (!isWebAdminRole(merged.role, merged.username) && session.nodeName) {
    try {
      await rtdbPut(session.dataUrl || PRIMARY_RTDB_URL, `${session.nodeName}/users/${credKey}`, encoded, session.webApiKey || "");
    } catch (_) {}
  }

  session.credKey = credKey;
  session.displayName = merged.teacherName || session.displayName;
  session.mobileNumber = merged.mobileNumber || session.mobileNumber;
  session.userProfileMobile = merged.mobileNumber || "";
  saveWebSession(session, session.rememberSession !== false);

  logWebActivity(
    session,
    "UPDATE_USER_PROFILE",
    `${session.displayName || session.username} ने अपनी यूज़र प्रोफ़ाइल व सुरक्षा विवरण अपडेट किए`,
    `Role: ${getDisplayRoleLabel(session.role)}`
  ).catch(() => {});

  return { credKey, record: merged };
}

export async function findPasswordRecoveryCandidates(usernameOrMobileInput, preferredSchoolCode = "") {
  const cleanInput = String(usernameOrMobileInput || "").trim();
  if (!cleanInput) throw new Error("कृपया यूज़रनेम या 10 अंकों का मोबाइल नंबर दर्ज करें।");
  const rawCreds = await rtdbGet(PRIMARY_RTDB_URL, "Users_Credentials");
  if (!rawCreds || typeof rawCreds !== "object") {
    throw new Error("यूज़र खाता डेटा उपलब्ध नहीं है। कृपया थोड़ी देर बाद पुनः प्रयास करें।");
  }

  const inputLower = cleanInput.toLowerCase();
  const inputMob10 = normalizeMobile10(cleanInput);
  const prefCode = String(preferredSchoolCode || "").trim();
  const matches = [];
  const seenKeys = new Set();

  for (const [key, val] of Object.entries(rawCreds)) {
    if (key === "All_Payments" || !val || typeof val !== "object") continue;
    const dec = await decodeCredentialRecord(val, key);
    if (!dec) continue;
    if (isWebAdminRole(dec.role, dec.username)) continue;
    if (dec.isLoginEnabled === false || String(dec.status || "ACTIVE").toUpperCase() === "INACTIVE") continue;

    const uLower = String(dec.username || "").trim().toLowerCase();
    const uMob10 = normalizeMobile10(dec.username || "");
    const cMob10 = normalizeMobile10(dec.mobileNumber || dec.phone || dec.mobile || dec.contactNumber || "");
    const isMatch =
      uLower === inputLower ||
      (inputMob10.length === 10 && (uMob10 === inputMob10 || cMob10 === inputMob10));
    if (!isMatch) continue;

    const codes = String(dec.schoolCodeNumber || "").split(",").map((s) => s.trim()).filter(Boolean);
    if (prefCode && codes.length > 0 && !codes.includes(prefCode)) continue;

    const dedupeKey = `${key}|${uLower}`;
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    const chosenCode = (prefCode && codes.includes(prefCode)) ? prefCode : (codes[0] || "");
    let schoolMeta = null;
    if (chosenCode) {
      try {
        schoolMeta = await rtdbGet(PRIMARY_RTDB_URL, `SCHOOLS/${chosenCode.replace(/[.#$\[\]\/]/g, "_")}`);
      } catch (_) {}
    }
    const dataUrl = schoolMeta?.dataUrl && String(schoolMeta.dataUrl).startsWith("https://")
      ? String(schoolMeta.dataUrl).replace(/\/+$/, "")
      : PRIMARY_RTDB_URL;
    const nodeName = String(schoolMeta?.nodeName || "School_Data").trim() || "School_Data";
    const webApiKey = String(schoolMeta?.webApiKey || "").trim();

    matches.push({
      credKey: key,
      record: dec,
      username: dec.username || key,
      displayName: dec.teacherName || dec.username || key,
      role: normalizeRole(dec.role),
      roleLabel: getDisplayRoleLabel(dec.role),
      schoolCodeNumber: chosenCode,
      schoolName: schoolMeta?.schoolName || (chosenCode ? `School ${chosenCode}` : "VidyaTrack School"),
      securityQuestion: String(dec.securityQuestion || "").trim() || "विद्यालय का नाम क्या है?",
      dataUrl,
      nodeName,
      webApiKey
    });
  }

  if (matches.length === 0) {
    throw new Error("इस यूज़रनेम या मोबाइल नंबर का कोई सक्रिय खाता नहीं मिला। कृपया सही विवरण जांचें।");
  }
  return matches;
}

export async function loadPasswordRecoveryContext(candidate) {
  if (!candidate || !candidate.nodeName) throw new Error("अमान्य खाता चयन।");
  const { dataUrl, nodeName, webApiKey, role, record } = candidate;
  const [schoolInfo, rawSessions] = await Promise.all([
    rtdbGet(dataUrl, `${nodeName}/school_info`, webApiKey).catch(() => null),
    rtdbGet(dataUrl, `${nodeName}/sessions`, webApiKey).catch(() => null)
  ]);
  const sessions = normalizeFirebaseCollection(rawSessions);
  const activeSession = sessions.find((s) => s.isCurrent === true) || sessions[sessions.length - 1] || { id: 1, sessionName: "2025-26" };
  const sessionKey = String(activeSession.sessionName || "2025-26").trim().replace(/[.#$\[\]\/]/g, "_");

  const [rawClasses, rawTeachers, rawStudents, rawPeriods, rawSubjects] = await Promise.all([
    rtdbGet(dataUrl, `${nodeName}/${sessionKey}/classes`, webApiKey).catch(() => null),
    role === "TEACHER" ? rtdbGet(dataUrl, `${nodeName}/${sessionKey}/teachers`, webApiKey).catch(() => null) : Promise.resolve(null),
    (role === "TEACHER" || role === "PARENTS") ? rtdbGet(dataUrl, `${nodeName}/${sessionKey}/students`, webApiKey).catch(() => null) : Promise.resolve(null),
    role === "TEACHER" ? rtdbGet(dataUrl, `${nodeName}/${sessionKey}/time_table`, webApiKey).catch(() => null) : Promise.resolve(null),
    role === "TEACHER" ? rtdbGet(dataUrl, `${nodeName}/${sessionKey}/subjects`, webApiKey).catch(() => null) : Promise.resolve(null)
  ]);

  const classes = normalizeFirebaseCollection(rawClasses)
    .sort((a, b) => Number(a.displayOrder ?? a.orderIndex ?? a.id) - Number(b.displayOrder ?? b.orderIndex ?? b.id));
  const teachers = normalizeFirebaseCollection(rawTeachers);
  const students = normalizeFirebaseCollection(rawStudents);
  const periods = normalizeFirebaseCollection(rawPeriods);
  const subjects = normalizeFirebaseCollection(rawSubjects);

  let matchedTeacher = null;
  let isClassTeacher = false;
  let classTeacherClassId = -1;
  let classHasStudents = false;
  let hasTimetablePeriods = false;
  let myPeriods = [];

  if (role === "TEACHER") {
    const recTid = Number(record.teacherId || 0);
    const uLower = String(record.username || "").trim().toLowerCase();
    const mob10 = normalizeMobile10(record.mobileNumber || record.username || "");
    const tNameLower = String(record.teacherName || "").trim().toLowerCase();
    matchedTeacher =
      (recTid > 0 ? teachers.find((t) => Number(t.id) === recTid) : null) ||
      teachers.find((t) => uLower && String(t.employeeCode || "").trim().toLowerCase() === uLower) ||
      teachers.find((t) => mob10 && normalizeMobile10(t.mobileNumber || t.phone || "") === mob10) ||
      teachers.find((t) => tNameLower && String(t.fullName || t.name || "").trim().toLowerCase() === tNameLower) ||
      null;

    const myTid = Number(matchedTeacher?.id || recTid || 0);
    if (myTid > 0) {
      const ctCls = classes.find((c) => Number(c.classTeacherId) === myTid);
      if (ctCls) {
        classTeacherClassId = Number(ctCls.id);
      } else if (Number(matchedTeacher?.classTeacherOfClassId || 0) > 0) {
        classTeacherClassId = Number(matchedTeacher.classTeacherOfClassId);
      }
      isClassTeacher = classTeacherClassId > 0;
      if (isClassTeacher) {
        classHasStudents = students.some((s) => Number(s.classId) === classTeacherClassId && s.isActive !== false);
      }
      myPeriods = periods.filter((p) => Number(p.teacherId) === myTid || Number(p.secondTeacherId) === myTid);
      hasTimetablePeriods = myPeriods.length > 0;
    }
  }

  return {
    schoolInfo: schoolInfo && typeof schoolInfo === "object" ? schoolInfo : {},
    sessionKey,
    activeSessionName: activeSession.sessionName || "2025-26",
    classes,
    teachers,
    students,
    periods,
    subjects,
    matchedTeacher,
    isClassTeacher,
    classTeacherClassId,
    classHasStudents,
    hasTimetablePeriods,
    myPeriods
  };
}

export async function verifyPasswordRecoveryIdentity(candidate, ctx, payload = {}) {
  if (!candidate || !candidate.record) throw new Error("अमान्य खाता विवरण।");
  const rec = candidate.record;
  const role = candidate.role;

  // Layer 1: Security Question Answer (Exact Android SchoolViewModel parity)
  const storedAns = String(rec.securityAnswer || "").trim() || "New Adarsh School";
  const givenAns = String(payload.securityAnswer || "").trim();
  if (!givenAns || givenAns.toLowerCase() !== storedAns.toLowerCase()) {
    throw new Error("सुरक्षा प्रश्न का उत्तर गलत है! कृपया सही उत्तर दर्ज करें।");
  }

  // Layer 2: Role-Specific Verification
  const normTxt = (v) => String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (role === "STANDARD_USER") {
    const givenCode = String(payload.schoolCodeInput || "").trim();
    const expectedCode = String(candidate.schoolCodeNumber || ctx?.schoolInfo?.schoolCodeNumber || "").trim();
    if (!givenCode || (expectedCode && givenCode.toLowerCase() !== expectedCode.toLowerCase())) {
      throw new Error("विद्यालय कोड (School Code) सही नहीं है!");
    }
    const givenDetail = normTxt(payload.schoolDetailInput || "");
    if (!givenDetail) {
      throw new Error("कृपया प्रधानाचार्य का नाम, विद्यालय फ़ोन, रजिस्टर्ड मोबाइल या मान्यता संख्या दर्ज करें।");
    }
    const sInfo = ctx?.schoolInfo || {};
    const detailMatches = [
      sInfo.principalName,
      sInfo.phone,
      sInfo.mobile,
      sInfo.recognitionNo,
      sInfo.affiliationNo,
      rec.mobileNumber
    ].some((field) => {
      const f = normTxt(field);
      if (!f) return false;
      const fMob = normalizeMobile10(f);
      const gMob = normalizeMobile10(givenDetail);
      if (fMob && gMob && fMob === gMob) return true;
      return f === givenDetail || (givenDetail.length >= 4 && f.includes(givenDetail));
    });
    if (!detailMatches) {
      throw new Error("विद्यालय विवरण (प्रधानाचार्य नाम / फ़ोन / मोबाइल / मान्यता संख्या) रिकॉर्ड से मेल नहीं खाया!");
    }
  } else if (role === "TEACHER") {
    const selectedCtId = Number(payload.classTeacherClassId ?? -1);
    const expectedCtId = ctx?.isClassTeacher ? Number(ctx.classTeacherClassId || -1) : -1;
    if (selectedCtId !== expectedCtId) {
      throw new Error("कक्षाध्यापक (Class Teacher) का चयन रिकॉर्ड से मेल नहीं खाया!");
    }
    if (ctx?.isClassTeacher && ctx?.classHasStudents) {
      const stuNameIn = normTxt(payload.studentNameInput || "");
      const stuRollIn = String(payload.studentRollInput || "").trim().toLowerCase();
      if (!stuNameIn || !stuRollIn) {
        throw new Error("कृपया अपनी कक्षा के किसी एक विद्यार्थी का नाम और रोल नंबर दर्ज करें।");
      }
      const clsStudents = (ctx.students || []).filter((s) => Number(s.classId) === expectedCtId && s.isActive !== false);
      const stuMatched = clsStudents.some((s) => {
        const sNm = normTxt(s.fullName || s.name || "");
        const sRoll = String(s.rollNo || "").trim().toLowerCase();
        const nameOk = sNm === stuNameIn || (stuNameIn.length >= 3 && sNm.includes(stuNameIn));
        return nameOk && sRoll && sRoll === stuRollIn;
      });
      if (!stuMatched) {
        throw new Error("विद्यार्थी का नाम या रोल नंबर आपकी कक्षा की सूची से मेल नहीं खाया!");
      }
    }
    if (ctx?.hasTimetablePeriods) {
      const pNoIn = Number(payload.periodNumberInput || 0);
      const pClsIn = Number(payload.periodClassIdInput || 0);
      if (!pNoIn || !pClsIn) {
        throw new Error("कृपया अपने टाइम-टेबल का कोई एक कालांश क्रमांक और संबंधित कक्षा चुनें।");
      }
      const periodOk = (ctx.myPeriods || []).some(
        (p) => Number(p.periodNumber) === pNoIn && (Number(p.classId) === pClsIn || Number(p.mergedWithClassId) === pClsIn)
      );
      if (!periodOk) {
        throw new Error("चयनित कालांश क्रमांक और कक्षा आपके टाइम-टेबल से मेल नहीं खाते!");
      }
    } else if (ctx?.matchedTeacher) {
      const subIn = normTxt(payload.subjectInput || "");
      const storedSub = normTxt(ctx.matchedTeacher.teachingSubjects || "");
      if (storedSub && (!subIn || !storedSub.includes(subIn))) {
        throw new Error("शिक्षण विषय रिकॉर्ड से मेल नहीं खाया!");
      }
    }
  } else if (role === "PARENTS") {
    const childNameIn = normTxt(payload.childNameInput || "");
    const childClsIdIn = Number(payload.childClassIdInput || 0);
    if (!childNameIn || !childClsIdIn) {
      throw new Error("कृपया अपने बच्चे का नाम और कक्षा दोनों दर्ज करें।");
    }
    const parentMob10 = normalizeMobile10(rec.mobileNumber || rec.username || "");
    const childOk = (ctx?.students || []).some((s) => {
      if (Number(s.classId) !== childClsIdIn) return false;
      const mobs = [s.fatherMobile, s.motherMobile, s.guardianMobile].map((m) => normalizeMobile10(m || "")).filter(Boolean);
      if (parentMob10 && mobs.length > 0 && !mobs.includes(parentMob10)) return false;
      const sNm = normTxt(s.fullName || s.name || "");
      return sNm === childNameIn || (childNameIn.length >= 3 && sNm.includes(childNameIn));
    });
    if (!childOk) {
      throw new Error("बच्चे का नाम या कक्षा हमारे रिकॉर्ड से मेल नहीं खाई!");
    }
  }

  return { verified: true, username: candidate.username, displayName: candidate.displayName };
}

export async function completePasswordRecoveryReset(candidate, ctx, newPassword, confirmPassword) {
  if (!candidate || !candidate.record) throw new Error("अमान्य खाता विवरण।");
  const rec = candidate.record;
  const newPass = String(newPassword || "").trim();
  const confirmPass = String(confirmPassword || "").trim();
  if (newPass !== confirmPass) {
    throw new Error("नया पासवर्ड और पुष्टि पासवर्ड आपस में मेल नहीं खाते!");
  }
  const pwErr = validateNewPassword(newPass, String(rec.password || ""), String(rec.previousPassword || ""));
  if (pwErr) throw new Error(pwErr);

  // Update encrypted credential in cloud
  const now = Date.now();
  const cleanMerged = {
    ...rec,
    username: rec.username || candidate.username,
    password: newPass,
    previousPassword: String(rec.password || ""),
    mustChangePassword: false,
    updatedAt: now
  };
  delete cleanMerged._fbKey;
  delete cleanMerged._credMobileNumber;

  const encoded = await encodeCredentialRecord(cleanMerged);
  await rtdbPut(PRIMARY_RTDB_URL, `Users_Credentials/${candidate.credKey}`, encoded);
  if (candidate.nodeName) {
    try {
      await rtdbPut(candidate.dataUrl || PRIMARY_RTDB_URL, `${candidate.nodeName}/users/${candidate.credKey}`, encoded, candidate.webApiKey || "");
    } catch (_) {}
  }

  try {
    const miniSess = {
      dataUrl: candidate.dataUrl,
      nodeName: candidate.nodeName,
      webApiKey: candidate.webApiKey,
      sessionKey: ctx?.sessionKey || "2025-26",
      activeSessionName: ctx?.activeSessionName || "2025-26",
      username: candidate.username,
      displayName: candidate.displayName,
      role: candidate.role,
      schoolName: candidate.schoolName,
      schoolCodeNumber: candidate.schoolCodeNumber
    };
    await logWebActivity(
      miniSess,
      "RESET_PASSWORD",
      `${candidate.displayName} (${candidate.roleLabel}) ने पासवर्ड रिकवरी के माध्यम से नया पासवर्ड सेट किया`,
      `Username: ${candidate.username}`
    );
  } catch (_) {}

  return { username: candidate.username, displayName: candidate.displayName };
}

export async function verifyAndResetWebPassword(candidate, ctx, payload = {}) {
  await verifyPasswordRecoveryIdentity(candidate, ctx, payload);
  return completePasswordRecoveryReset(candidate, ctx, payload.newPassword, payload.confirmPassword);
}

export function isMandatoryPasswordChangeActive(session = null) {
  if (typeof document !== "undefined" && document.getElementById("vtMandatoryPwModal")) return true;
  if (session && session.mustChangePassword) return true;
  try {
    const cur = getWebSession();
    if (cur && cur.mustChangePassword) return true;
  } catch (_) {}
  return false;
}

export function ensureMandatoryPasswordChangeModal(session) {
  if (!session || !session.mustChangePassword) return Promise.resolve(true);
  const existing = document.getElementById("vtMandatoryPwModal");
  if (existing && existing._pendingPromise) return existing._pendingPromise;

  // Close any competing popups immediately so Mandatory Password Change has strict exclusive priority
  ["androidApkModal", "vtLiveTeacherPopup", "vtLiveParentPopup", "vtWebInterstitialBackdrop"].forEach((id) => {
    document.getElementById(id)?.remove();
  });

  const p = new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "modal-overlay open";
    overlay.id = "vtMandatoryPwModal";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.style.zIndex = "99999";
    overlay.innerHTML = `
      <div class="modal-box" style="max-width:460px;">
        <div class="modal-header">
          <h3>🔒 अनिवार्य पासवर्ड परिवर्तन</h3>
        </div>
        <form id="vtMandatoryPwForm">
          <div class="modal-body" style="display:flex;flex-direction:column;gap:11px;">
            <div class="alert-box alert-warn" style="margin:0;font-size:12.5px;">
              <strong>सुरक्षा नियम:</strong> यह खाता डिफ़ॉल्ट या रीसेट पासवर्ड से खुला है। आगे बढ़ने के लिए नया पासवर्ड सेट करें।
            </div>
            <div id="vtMpErrBox" class="alert-box alert-danger" style="display:none;margin:0;font-size:12.5px;"></div>
            <div class="form-group" style="margin:0;">
              <label for="vtMpNew">Password *</label>
              <div class="vt-pw-wrap">
                <input type="password" id="vtMpNew" required autocomplete="new-password" placeholder="नया पासवर्ड लिखें" />
                <button type="button" class="vt-pw-eye" data-pw-target="vtMpNew" aria-label="नया पासवर्ड दिखाएं/छुपाएं">👁️</button>
              </div>
              <div style="margin-top:6px;">
                <div style="height:5px;width:100%;background:#e2e8f0;border-radius:3px;overflow:hidden;">
                  <div id="vtMpStrengthBar" style="height:100%;width:0%;background:#dc2626;transition:width 0.2s,background 0.2s;"></div>
                </div>
                <div style="font-size:12px;margin-top:3px;color:#334155;">Password Strength: <strong id="vtMpStrengthLabel" style="color:#dc2626;">Weak</strong></div>
              </div>
            </div>
            <div class="form-group" style="margin:0;">
              <label for="vtMpConfirm">Confirm Password *</label>
              <div class="vt-pw-wrap">
                <input type="password" id="vtMpConfirm" required autocomplete="new-password" placeholder="नया पासवर्ड दोबारा लिखें" />
                <button type="button" class="vt-pw-eye" data-pw-target="vtMpConfirm" aria-label="पुष्टि पासवर्ड दिखाएं/छुपाएं">👁️</button>
              </div>
            </div>
            <div id="vtMpChecklist" style="font-size:12.5px;display:flex;flex-direction:column;gap:5px;padding-top:2px;">
              <div style="font-weight:700;color:#0f172a;margin-bottom:2px;">Your password must contain:</div>
              <div class="vt-mp-rule" data-rule="len" style="display:flex;align-items:center;gap:8px;"><span class="vt-mp-box" style="width:18px;height:18px;border-radius:4px;background:#dc2626;color:#fff;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;">✕</span><span>At least 8 characters</span></div>
              <div class="vt-mp-rule" data-rule="num" style="display:flex;align-items:center;gap:8px;"><span class="vt-mp-box" style="width:18px;height:18px;border-radius:4px;background:#dc2626;color:#fff;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;">✕</span><span>At least 1 number (1, 2, 3, 4...)</span></div>
              <div class="vt-mp-rule" data-rule="lower" style="display:flex;align-items:center;gap:8px;"><span class="vt-mp-box" style="width:18px;height:18px;border-radius:4px;background:#dc2626;color:#fff;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;">✕</span><span>At least one lowercase alphabet</span></div>
              <div class="vt-mp-rule" data-rule="upper" style="display:flex;align-items:center;gap:8px;"><span class="vt-mp-box" style="width:18px;height:18px;border-radius:4px;background:#dc2626;color:#fff;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;">✕</span><span>At least one uppercase alphabet</span></div>
              <div class="vt-mp-rule" data-rule="special" style="display:flex;align-items:center;gap:8px;"><span class="vt-mp-box" style="width:18px;height:18px;border-radius:4px;background:#dc2626;color:#fff;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;">✕</span><span>One of these special characters: @!*$~</span></div>
            </div>
          </div>
          <div class="modal-footer" style="justify-content:space-between;">
            <button type="button" class="btn btn-outline btn-sm" id="vtMpLogoutBtn" style="min-height:44px;">🚪 लॉगआउट</button>
            <button type="submit" class="btn btn-sm" id="vtMpSaveBtn" disabled style="min-height:44px;background:#ea580c;color:#ffffff;font-weight:800;border:none;border-radius:10px;padding:0 18px;cursor:pointer;opacity:0.55;">Create Password</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(overlay);
    attachPasswordEyeToggles(overlay);

    const errBox = overlay.querySelector("#vtMpErrBox");
    const saveBtn = overlay.querySelector("#vtMpSaveBtn");
    const newInp = overlay.querySelector("#vtMpNew");
    const confInp = overlay.querySelector("#vtMpConfirm");
    const strBar = overlay.querySelector("#vtMpStrengthBar");
    const strLbl = overlay.querySelector("#vtMpStrengthLabel");
    const showErr = (m) => {
      errBox.textContent = m;
      errBox.style.display = "block";
    };

    const updateStrength = () => {
      const pw = newInp.value;
      const checks = {
        len: pw.length >= 8,
        num: /[0-9]/.test(pw),
        lower: /[a-z]/.test(pw),
        upper: /[A-Z]/.test(pw),
        special: /[@!*$~]/.test(pw)
      };
      let score = 0;
      Object.keys(checks).forEach((key) => {
        const met = checks[key];
        if (met) score++;
        const box = overlay.querySelector(`#vtMpChecklist .vt-mp-rule[data-rule="${key}"] .vt-mp-box`);
        if (box) {
          box.style.background = met ? "#16a34a" : "#dc2626";
          box.textContent = met ? "✓" : "✕";
        }
      });
      const label = score >= 5 ? "Strong" : (score >= 3 ? "Medium" : "Weak");
      const color = score >= 5 ? "#16a34a" : (score >= 3 ? "#f59e0b" : "#dc2626");
      const pct = pw.length === 0 ? 0 : Math.max(10, Math.round((score / 5) * 100));
      if (strBar) { strBar.style.width = `${pct}%`; strBar.style.background = color; }
      if (strLbl) { strLbl.textContent = label; strLbl.style.color = color; }
      const ready = score === 5 && confInp.value === pw && pw.length > 0;
      saveBtn.disabled = !ready;
      saveBtn.style.opacity = ready ? "1" : "0.55";
    };
    newInp.addEventListener("input", () => { errBox.style.display = "none"; updateStrength(); });
    confInp.addEventListener("input", () => { errBox.style.display = "none"; updateStrength(); });

    overlay.querySelector("#vtMpLogoutBtn")?.addEventListener("click", () => {
      logoutSchoolUserOnly();
    });

    overlay.querySelector("#vtMandatoryPwForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      errBox.style.display = "none";
      const newPw = newInp.value.trim();
      const confPw = confInp.value.trim();
      if (newPw !== confPw) {
        showErr("नया पासवर्ड और पुष्टि पासवर्ड आपस में मेल नहीं खाते!");
        return;
      }
      const localErr = validateNewPassword(newPw, "", session.previousPassword || "");
      if (localErr) {
        showErr(localErr);
        return;
      }
      saveBtn.disabled = true;
      saveBtn.textContent = "सेव हो रहा है...";
      try {
        await updateWebUserPassword(session, "", newPw, { skipCurrentCheck: true });
        overlay.remove();
        showToast("नया पासवर्ड सफलतापूर्वक सुरक्षित किया गया ✓");
        resolve(true);
      } catch (err) {
        showErr(err?.message || "पासवर्ड अपडेट करने में त्रुटि आई।");
        updateStrength();
        saveBtn.textContent = "Create Password";
      }
    });
  });

  const el = document.getElementById("vtMandatoryPwModal");
  if (el) el._pendingPromise = p;
  return p;
}

// School Entity Read/Write Helpers
const TOP_LEVEL_KEYS = new Set(["sessions", "school_info", "school_media", "system_config", "users"]);

export function resolveSchoolPath(session, entityName) {
  const clean = String(entityName || "").replace(/^\/+|\/+$/g, "");
  const rootKey = clean.split("/")[0];
  if (TOP_LEVEL_KEYS.has(rootKey)) return `${session.nodeName}/${clean}`;
  return `${session.nodeName}/${session.sessionKey}/${clean}`;
}

export async function fetchSchoolEntity(session, entityName, forceRefresh = false) {
  const cacheKey = `vt_cache_${session.nodeName}_${session.sessionKey}_${entityName}`;
  if (!forceRefresh) {
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Date.now() - parsed.ts < 120000) return parsed.data;
      }
    } catch (_) {}
  }

  let raw = null;
  if (entityName === "time_table_periods" || entityName === "time_table") {
    // Exact Android RTDB node is `time_table` (fallback to `time_table_periods` if empty)
    const primaryPath = resolveSchoolPath(session, "time_table");
    raw = await rtdbGet(session.dataUrl, primaryPath, session.webApiKey).catch(() => null);
    if (!raw || (typeof raw === "object" && Object.keys(raw).length === 0)) {
      const fallbackPath = resolveSchoolPath(session, "time_table_periods");
      raw = await rtdbGet(session.dataUrl, fallbackPath, session.webApiKey).catch(() => null);
    }
  } else if (entityName === "School_Timing") {
    const primaryPath = resolveSchoolPath(session, "School_Timing");
    raw = await rtdbGet(session.dataUrl, primaryPath, session.webApiKey).catch(() => null);
    if (!raw || (typeof raw === "object" && Object.keys(raw).length === 0)) {
      raw = await rtdbGet(session.dataUrl, `${session.nodeName}/School_Timing`, session.webApiKey).catch(() => null);
    }
    if (!raw || (typeof raw === "object" && Object.keys(raw).length === 0)) {
      raw = await rtdbGet(PRIMARY_RTDB_URL, "DEFAULTS/School_Timing").catch(() => null);
    }
  } else {
    const path = resolveSchoolPath(session, entityName);
    raw = await rtdbGet(session.dataUrl, path, session.webApiKey);
  }

  let data = raw;
  if (entityName === "homework_checks") {
    data = flattenHomeworkRecords(raw);
  } else if (entityName === "attendance") {
    data = flattenAttendanceRecords(raw);
  } else if (entityName === "exam_marks") {
    const list = normalizeFirebaseCollection(raw);
    const decoded = [];
    const CHUNK = 50;
    for (let i = 0; i < list.length; i += CHUNK) {
      const slice = list.slice(i, i + CHUNK);
      const batch = await Promise.all(slice.map((item) => decodeExamMarkRecord(item).catch(() => null)));
      for (const d of batch) {
        if (d) decoded.push(d);
      }
    }
    data = decoded;
  } else if (entityName === "School_Timing") {
    data = raw && typeof raw === "object" ? raw : null;
  } else if (entityName !== "school_info" && !entityName.includes("/")) {
    data = normalizeFirebaseCollection(raw);
  }

  try { sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), data })); } catch (_) {}
  return data;
}

export function clearEntityCache(session, entityName = null) {
  if (!entityName) {
    const keptSession = sessionStorage.getItem(SESSION_KEY);
    sessionStorage.clear();
    if (keptSession) sessionStorage.setItem(SESSION_KEY, keptSession);
    return;
  }
  sessionStorage.removeItem(`vt_cache_${session.nodeName}_${session.sessionKey}_${entityName}`);
}

export async function emitLiveSignal(session, entityKey, subPathRelative) {
  try {
    const now = Date.now();
    let cleanSubPath = `/${String(subPathRelative || "").replace(/^\/+/, "")}`;
    const hasSessionPrefix = Boolean(session?.sessionKey) && cleanSubPath.startsWith(`/${session.sessionKey}/`);
    const isRootConfig = !hasSessionPrefix && (
      cleanSubPath.startsWith("/system_config/") ||
      entityKey === "student_profile_permissions" ||
      entityKey === "notification_config" ||
      entityKey === "School_Timing"
    );
    const signalScope = isRootConfig ? "_root" : session.sessionKey;
    if (!isRootConfig && session.sessionKey && !cleanSubPath.startsWith(`/${session.sessionKey}/`)) {
      cleanSubPath = `/${session.sessionKey}/${cleanSubPath.replace(/^\/+/, "")}`;
    }
    const eventObj = {
      session: signalScope,
      entity: entityKey,
      subPath: cleanSubPath,
      op: "put",
      ts: now,
      sender: "vidyatrack_web"
    };
    await rtdbPatch(
      session.dataUrl,
      `${session.nodeName}/system_config/live_meta`,
      {
        entity: entityKey,
        op: "put",
        path: cleanSubPath,
        scope: signalScope,
        sender: "vidyatrack_web",
        ts: now,
        last_event: eventObj
      },
      session.webApiKey
    );
    const versionPatch = { [entityKey]: now };
    if (entityKey === "exam_marks") versionPatch.exams = now;
    await rtdbPatch(
      session.dataUrl,
      `${session.nodeName}/system_config/meta_versions/${signalScope}`,
      versionPatch,
      session.webApiKey
    );
  } catch (_) {}
}

// ==================== CLOUD SCHOOL MEDIA PHOTOS (Exact Android school_media Parity) ====================
function normalizePhotoBase64ToDataUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (s.startsWith("data:image/") || s.startsWith("https://") || s.startsWith("http://")) return s;
  return `data:image/jpeg;base64,${s.replace(/\s+/g, "")}`;
}

export function resolveEntityPhotoSrc(entityObj, photosMap = null) {
  const id = Number(entityObj?.id || 0);
  if (photosMap instanceof Map && id > 0) {
    const cloudSrc = photosMap.get(id);
    if (cloudSrc) return cloudSrc;
  }
  const uri = String(entityObj?.photoUri || "").trim();
  if (uri && (uri.startsWith("https://") || uri.startsWith("http://") || uri.startsWith("data:image/"))) {
    return uri;
  }
  return "";
}

async function fetchSchoolMediaPhotosMap(session, subFolder, forceRefresh = false) {
  const cacheKey = `vt_cache_${session.nodeName}_school_media_${subFolder}`;
  if (!forceRefresh) {
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Date.now() - parsed.ts < 120000 && Array.isArray(parsed.entries)) {
          return new Map(parsed.entries);
        }
      }
    } catch (_) {}
  }
  const map = new Map();
  try {
    const raw = await rtdbGet(session.dataUrl, `${session.nodeName}/school_media/${subFolder}`, session.webApiKey);
    if (raw && typeof raw === "object") {
      for (const [k, v] of Object.entries(raw)) {
        if (!v || typeof v !== "object") continue;
        const id = Number(v.teacherId ?? v.studentId ?? k);
        const src = normalizePhotoBase64ToDataUrl(v.photoBase64 || v.base64 || v.photoUrl || "");
        if (id > 0 && src) map.set(id, src);
      }
    }
  } catch (_) {}
  try {
    // Only cache in sessionStorage if compact (<1.5MB) so quota is never exceeded
    const entries = Array.from(map.entries());
    const serialized = JSON.stringify({ ts: Date.now(), entries });
    if (serialized.length < 1500000) {
      sessionStorage.setItem(cacheKey, serialized);
    }
  } catch (_) {}
  return map;
}

export async function fetchTeacherPhotosMap(session, forceRefresh = false) {
  return fetchSchoolMediaPhotosMap(session, "teacher_photos", forceRefresh);
}

export async function fetchStudentPhotosMap(session, forceRefresh = false) {
  return fetchSchoolMediaPhotosMap(session, "student_photos", forceRefresh);
}

export async function uploadTeacherPhotoWeb(session, teacherId, pureBase64) {
  const id = Number(teacherId || 0);
  if (id <= 0) throw new Error("अमान्य अध्यापक ID।");
  const cleanB64 = String(pureBase64 || "").replace(/^data:image\/[^;]+;base64,/, "").replace(/\s+/g, "");
  if (!cleanB64) throw new Error("अमान्य फोटो डेटा।");
  const subPath = `school_media/teacher_photos/${id}`;
  await rtdbPut(
    session.dataUrl,
    `${session.nodeName}/${subPath}`,
    {
      teacherId: id,
      currentSessionId: Number(session.activeSessionId || 1),
      photoBase64: cleanB64,
      updatedAt: Date.now()
    },
    session.webApiKey
  );
  try { sessionStorage.removeItem(`vt_cache_${session.nodeName}_school_media_teacher_photos`); } catch (_) {}
  await emitLiveSignal(session, "school_media", subPath);
  return `data:image/jpeg;base64,${cleanB64}`;
}

export async function deleteTeacherPhotoWeb(session, teacherId) {
  const id = Number(teacherId || 0);
  if (id <= 0) return;
  const subPath = `school_media/teacher_photos/${id}`;
  await rtdbPut(session.dataUrl, `${session.nodeName}/${subPath}`, null, session.webApiKey);
  try { sessionStorage.removeItem(`vt_cache_${session.nodeName}_school_media_teacher_photos`); } catch (_) {}
  await emitLiveSignal(session, "school_media", subPath);
}

export async function uploadStudentPhotoWeb(session, studentId, pureBase64) {
  const id = Number(studentId || 0);
  if (id <= 0) throw new Error("अमान्य विद्यार्थी ID।");
  const cleanB64 = String(pureBase64 || "").replace(/^data:image\/[^;]+;base64,/, "").replace(/\s+/g, "");
  if (!cleanB64) throw new Error("अमान्य फोटो डेटा।");
  const subPath = `school_media/student_photos/${id}`;
  await rtdbPut(
    session.dataUrl,
    `${session.nodeName}/${subPath}`,
    {
      studentId: id,
      currentSessionId: Number(session.activeSessionId || 1),
      photoBase64: cleanB64,
      updatedAt: Date.now()
    },
    session.webApiKey
  );
  try { sessionStorage.removeItem(`vt_cache_${session.nodeName}_school_media_student_photos`); } catch (_) {}
  await emitLiveSignal(session, "school_media", subPath);
  return `data:image/jpeg;base64,${cleanB64}`;
}

export async function deleteStudentPhotoWeb(session, studentId) {
  const id = Number(studentId || 0);
  if (id <= 0) return;
  const subPath = `school_media/student_photos/${id}`;
  await rtdbPut(session.dataUrl, `${session.nodeName}/${subPath}`, null, session.webApiKey);
  try { sessionStorage.removeItem(`vt_cache_${session.nodeName}_school_media_student_photos`); } catch (_) {}
  await emitLiveSignal(session, "school_media", subPath);
}

export function compressImageFileToJpegBase64(file, maxDim = 480, quality = 0.82) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type || !file.type.startsWith("image/")) {
      reject(new Error("कृपया एक मान्य इमेज फ़ाइल (JPG/PNG/WebP) चुनें।"));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("फोटो पढ़ने में त्रुटि आई।"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("फोटो लोड करने में त्रुटि आई।"));
      img.onload = () => {
        let w = img.naturalWidth || img.width || maxDim;
        let h = img.naturalHeight || img.height || maxDim;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, "");
        resolve({ base64, dataUrl, width: w, height: h });
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export async function saveSchoolInfoProfile(session, patch = {}) {
  if (!session || session.role !== "STANDARD_USER") {
    throw new Error("केवल विद्यालय प्रबंधन (Admin / Standard User) ही विद्यालय प्रोफ़ाइल अपडेट कर सकते हैं।");
  }
  const existing = (await rtdbGet(session.dataUrl, `${session.nodeName}/school_info`, session.webApiKey).catch(() => null)) || {};
  const normalizedAdminCsv = formatAdminMobileNumbersCsv(
    patch.adminMobileNumbers !== undefined ? patch.adminMobileNumbers : (existing.adminMobileNumbers || "")
  );
  const merged = {
    ...existing,
    id: Number(existing.id || 1),
    currentSessionId: Number(session.activeSessionId || existing.currentSessionId || 1),
    schoolName: String(patch.schoolName ?? existing.schoolName ?? session.schoolName ?? "").trim(),
    tagline: String(patch.tagline ?? existing.tagline ?? "").trim(),
    affiliationNo: String(patch.affiliationNo ?? existing.affiliationNo ?? "").trim(),
    recognitionNo: String(patch.recognitionNo ?? existing.recognitionNo ?? "").trim(),
    principalName: String(patch.principalName ?? existing.principalName ?? "").trim(),
    phone: String(patch.phone ?? existing.phone ?? "").trim(),
    email: String(patch.email ?? existing.email ?? "").trim(),
    address: String(patch.address ?? existing.address ?? "").trim(),
    tehsilName: String(patch.tehsilName ?? existing.tehsilName ?? "").trim(),
    villageName: String(patch.villageName ?? existing.villageName ?? "").trim(),
    adminMobileNumbers: normalizedAdminCsv,
    schoolCodeNumber: String(existing.schoolCodeNumber || session.schoolCodeNumber || "").trim(),
    dataUrl: String(existing.dataUrl || session.dataUrl || PRIMARY_RTDB_URL).trim(),
    nodeName: String(existing.nodeName || session.nodeName || "School_Data").trim(),
    webApiKey: String(existing.webApiKey || session.webApiKey || "").trim(),
    updatedAt: Date.now()
  };
  await rtdbPut(session.dataUrl, `${session.nodeName}/school_info`, merged, session.webApiKey);

  const safeCode = String(merged.schoolCodeNumber || "").trim().replace(/[.#$\[\]\/]/g, "_");
  if (safeCode) {
    try {
      await rtdbPatch(PRIMARY_RTDB_URL, `SCHOOLS/${safeCode}`, {
        schoolName: merged.schoolName,
        tagline: merged.tagline,
        affiliationNo: merged.affiliationNo,
        recognitionNo: merged.recognitionNo,
        principalName: merged.principalName,
        phone: merged.phone,
        email: merged.email,
        address: merged.address,
        tehsilName: merged.tehsilName,
        villageName: merged.villageName,
        adminMobileNumbers: normalizedAdminCsv,
        updatedAt: merged.updatedAt
      });
    } catch (_) {}
  }

  try {
    await rtdbPatch(
      session.dataUrl,
      `${session.nodeName}/system_config/meta_versions/_root`,
      { school_info: merged.updatedAt },
      session.webApiKey
    );
  } catch (_) {}
  await emitLiveSignal(session, "school_info", "school_info");

  session.schoolName = merged.schoolName || session.schoolName;
  session.schoolAddress = merged.address || "";
  session.schoolPhone = merged.phone || "";
  session.principalName = merged.principalName || "";
  session.adminMobileNumbers = normalizedAdminCsv;
  if (session.baseRole === "TEACHER") {
    const stillEligible = isMobileInAdminList(session.userProfileMobile ?? session.mobileNumber, normalizedAdminCsv);
    session.isTeacherAdminEligible = stillEligible;
  }
  saveWebSession(session, session.rememberSession !== false);
  clearEntityCache(session, "school_info");

  logWebActivity(
    session,
    "UPDATE_SCHOOL_PROFILE",
    `विद्यालय प्रोफ़ाइल व एडमिन मोबाइल नंबर अपडेट किए गए`,
    `${merged.schoolName} (${safeCode || "-"})`
  ).catch(() => {});

  return merged;
}

export async function validateSelfProfileMobileChange(session, currentMobile, newMobile) {
  const isManagement = session && (session.role === "STANDARD_USER" || session.baseRole === "STANDARD_USER" || session.baseRole === "ADMIN");
  if (isManagement) return { allowed: true };
  const newMob10 = normalizeMobile10(newMobile);
  const oldMob10 = normalizeMobile10(currentMobile);
  if (newMob10.length !== 10 || newMob10 === oldMob10) return { allowed: true };
  let adminCsv = session?.adminMobileNumbers || "";
  try {
    const freshInfo = await rtdbGet(session.dataUrl, `${session.nodeName}/school_info`, session.webApiKey);
    if (freshInfo && typeof freshInfo === "object" && freshInfo.adminMobileNumbers !== undefined) {
      adminCsv = freshInfo.adminMobileNumbers;
    }
  } catch (_) {}
  if (isMobileInAdminList(newMob10, adminCsv)) {
    return {
      allowed: false,
      message: "इस मोबाइल नंबर को आपकी प्रोफाइल में केवल विद्यालय प्रबंधन द्वारा ही अपडेट किया जा सकता है, आप स्वयं इस नम्बर को अपडेट या add नहीं कर सकते। कृपया विद्यालय प्रबंधन या प्रिंसिपल से संपर्क करें।"
    };
  }
  return { allowed: true };
}

export async function setWebTeacherAdminMode(session, enabled) {
  if (!session || session.baseRole !== "TEACHER") return false;
  if (enabled) {
    let latestAdminCsv = session.adminMobileNumbers || "";
    try {
      const freshInfo = await rtdbGet(session.dataUrl, `${session.nodeName}/school_info`, session.webApiKey);
      if (freshInfo && typeof freshInfo === "object" && freshInfo.adminMobileNumbers !== undefined) {
        latestAdminCsv = formatAdminMobileNumbersCsv(parseAdminMobileNumbers(freshInfo.adminMobileNumbers));
      }
    } catch (_) {}
    const userMob = session.userProfileMobile !== undefined ? session.userProfileMobile : session.mobileNumber;
    const eligible = isMobileInAdminList(userMob, latestAdminCsv);
    if (!eligible) {
      session.isTeacherAdminEligible = false;
      session.isAdminModeOn = false;
      session.role = "TEACHER";
      session.adminMobileNumbers = latestAdminCsv;
      saveWebSession(session, session.rememberSession !== false);
      clearEntityCache(session);
      showToast("Admin Mode केवल विद्यालय प्रोफाइल में पंजीकृत एडमिन मोबाइल नंबर वाले अध्यापक के लिए उपलब्ध है।");
      window.location.href = "./teacherPortal.html";
      return false;
    }
    session.adminMobileNumbers = latestAdminCsv;
    session.isTeacherAdminEligible = true;
    session.isAdminModeOn = true;
    session.role = "STANDARD_USER";
    saveWebSession(session, session.rememberSession !== false);
    clearEntityCache(session);
    try {
      await logWebActivity(session, "ADMIN_MODE_ON", "अध्यापक ने वेब पोर्टल पर Admin Mode चालू किया", `User: ${session.username}`);
    } catch (_) {}
    window.location.href = "./dashBoard.html";
    return true;
  } else {
    session.isAdminModeOn = false;
    session.role = "TEACHER";
    saveWebSession(session, session.rememberSession !== false);
    clearEntityCache(session);
    try {
      await logWebActivity(session, "ADMIN_MODE_OFF", "अध्यापक ने वेब पोर्टल पर Admin Mode बंद किया", `User: ${session.username}`);
    } catch (_) {}
    window.location.href = "./teacherPortal.html";
    return true;
  }
}

export async function allocateNextEntityId(session, counterKey, existingList = []) {
  let maxId = existingList.reduce((m, item) => Math.max(m, Number(item.id || 0)), 0);
  try {
    const counters = await rtdbGet(session.dataUrl, `${session.nodeName}/system_config/id_counters`, session.webApiKey);
    if (counters && counters[counterKey]) maxId = Math.max(maxId, Number(counters[counterKey] || 0));
  } catch (_) {}
  const nextId = maxId + 1;
  try {
    await rtdbPatch(
      session.dataUrl,
      `${session.nodeName}/system_config/id_counters`,
      { [counterKey]: nextId, updatedAt: Date.now() },
      session.webApiKey
    );
  } catch (_) {}
  return nextId;
}

const CHANGE_HISTORY_MAX_REV = 5;
const CHANGE_HISTORY_SKIP_ENTITIES = new Set([
  "change_history", "meta_versions", "recycle_bin", "teacher_logs", "activity_logs",
  "live_notifications", "teacher_live_notifications", "parent_live_notifications", "app_notifications"
]);

export function mapEntityToChangeSection(entityName) {
  const e = String(entityName || "").trim().toLowerCase();
  const map = {
    attendance: "ATTENDANCE",
    homework_checks: "HOMEWORK",
    students: "STUDENT",
    teachers: "TEACHER",
    users: "USER",
    classes: "CLASS",
    subjects: "SUBJECT",
    books: "BOOK",
    chapters: "CHAPTER",
    questions: "QUESTION",
    exams: "EXAM",
    exam_definitions: "EXAM_DEFINITION",
    examdefinitions: "EXAM_DEFINITION",
    exam_marks: "EXAM_MARK",
    weekly_test_records: "WEEKLY_TEST",
    fee_payments: "FEE_PAYMENT",
    salary_payments: "SALARY_PAYMENT",
    bus_routes: "BUS_ROUTE",
    time_table: "TIME_TABLE",
    timetable_periods: "TIME_TABLE",
    certificates: "CERTIFICATE",
    holidays: "HOLIDAY"
  };
  return map[e] || "";
}

export async function recordWebChangeHistory(session, {
  section,
  recordId,
  recordTitle = "",
  actionType = "UPDATE",
  beforeObj = null,
  afterObj = null,
  summary = "",
  revertedFromHistoryId = ""
} = {}) {
  try {
    if (!session || !session.dataUrl || !section || !recordId) return null;
    const nowMs = Date.now();
    const schoolCode = String(session.schoolCodeNumber || session.schoolCode || "").trim();
    const schoolName = String(session.schoolName || "").trim();
    const entityKey = `${schoolCode || "default"}_${String(section).toUpperCase()}_${recordId}`;
    const rand = Math.random().toString(36).slice(2, 10);
    const id = `chg_${nowMs}_${rand}`;
    const dateObj = new Date(nowMs);
    const dateYmd = `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, "0")}-${String(dateObj.getDate()).padStart(2, "0")}`;
    const safeClone = (obj) => {
      if (!obj || typeof obj !== "object") return null;
      const copy = { ...obj };
      if (String(section).toUpperCase() === "USER") {
        delete copy.password;
        delete copy.previousPassword;
        delete copy.securityAnswer;
      }
      return copy;
    };
    const bSafe = safeClone(beforeObj);
    const aSafe = safeClone(afterObj);
    const beforeJson = bSafe ? JSON.stringify(bSafe) : "";
    const afterJson = aSafe ? JSON.stringify(aSafe) : "";
    const derivedTitle = recordTitle ||
      aSafe?.fullName || aSafe?.name || aSafe?.className || aSafe?.subjectName ||
      aSafe?.bookTitle || aSafe?.chapterTitle || aSafe?.examName || aSafe?.title ||
      aSafe?.routeName || aSafe?.username ||
      bSafe?.fullName || bSafe?.name || bSafe?.className || bSafe?.subjectName ||
      bSafe?.bookTitle || bSafe?.chapterTitle || bSafe?.examName || bSafe?.title ||
      bSafe?.routeName || bSafe?.username || `#${recordId}`;
    const rec = {
      id,
      entityKey,
      schoolCode,
      schoolName,
      section: String(section).toUpperCase(),
      recordId: String(recordId),
      recordTitle: String(derivedTitle).slice(0, 120),
      actionType: String(actionType).toUpperCase(),
      summary: summary || `${String(section).toUpperCase()} ${String(actionType).toUpperCase()}: ${derivedTitle}`,
      beforeJson,
      afterJson,
      changedByUsername: String(session.username || "user").trim(),
      changedByName: String(session.displayName || session.teacherName || session.username || "User").trim(),
      changedByRole: String(session.role || "STANDARD_USER").trim(),
      dateYmd,
      timestampMs: nowMs,
      isReverted: false,
      revertedFromHistoryId: String(revertedFromHistoryId || ""),
      currentSessionId: Number(session.sessionId || 0),
      sourceProjectUrl: String(session.dataUrl || "").trim().replace(/\/+$/, "")
    };
    const histPath = resolveSchoolPath(session, `change_history/${id}`);
    await rtdbPut(session.dataUrl, histPath, rec, session.webApiKey);
    try {
      const allRaw = await rtdbGet(session.dataUrl, resolveSchoolPath(session, "change_history"), session.webApiKey);
      if (allRaw && typeof allRaw === "object") {
        const siblings = Object.values(allRaw)
          .filter((x) => x && x.entityKey === entityKey)
          .sort((a, b) => (Number(b.timestampMs || 0) - Number(a.timestampMs || 0)));
        const overflow = siblings.slice(CHANGE_HISTORY_MAX_REV);
        for (const old of overflow) {
          if (old?.id && old.id !== id) {
            await rtdbDelete(session.dataUrl, resolveSchoolPath(session, `change_history/${old.id}`), session.webApiKey).catch(() => {});
          }
        }
      }
    } catch (_) {}
    return rec;
  } catch (_) {
    return null;
  }
}

export async function saveSchoolEntityItem(session, entityName, id, payloadObj) {
  const path = resolveSchoolPath(session, `${entityName}/${id}`);
  const cleanEntity = String(entityName || "").trim().toLowerCase();
  const mappedSec = !CHANGE_HISTORY_SKIP_ENTITIES.has(cleanEntity) ? mapEntityToChangeSection(cleanEntity) : "";
  let beforeObj = null;
  if (mappedSec) {
    try { beforeObj = await rtdbGet(session.dataUrl, path, session.webApiKey); } catch (_) {}
  }
  await rtdbPut(session.dataUrl, path, payloadObj, session.webApiKey);
  clearEntityCache(session, entityName);
  await emitLiveSignal(session, entityName, `${session.sessionKey}/${entityName}/${id}`);
  if (mappedSec) {
    void recordWebChangeHistory(session, {
      section: mappedSec,
      recordId: String(id),
      actionType: beforeObj ? "UPDATE" : "CREATE",
      beforeObj,
      afterObj: payloadObj
    });
  }
}

export async function deleteSchoolEntityItem(session, entityName, id) {
  const path = resolveSchoolPath(session, `${entityName}/${id}`);
  const cleanEntity = String(entityName || "").trim().toLowerCase();
  const mappedSec = !CHANGE_HISTORY_SKIP_ENTITIES.has(cleanEntity) ? mapEntityToChangeSection(cleanEntity) : "";
  let beforeObj = null;
  if (mappedSec) {
    try { beforeObj = await rtdbGet(session.dataUrl, path, session.webApiKey); } catch (_) {}
  }
  await rtdbDelete(session.dataUrl, path, session.webApiKey);
  clearEntityCache(session, entityName);
  await emitLiveSignal(session, entityName, `${session.sessionKey}/${entityName}/${id}`);
  if (mappedSec && beforeObj) {
    void recordWebChangeHistory(session, {
      section: mappedSec,
      recordId: String(id),
      actionType: "DELETE",
      beforeObj,
      afterObj: null
    });
  }
}

export function normalizeRollKeyWeb(raw) {
  const s = String(raw ?? "").trim();
  if (!s) return "";
  if (/^\d+$/.test(s)) {
    const n = parseInt(s, 10);
    return Number.isFinite(n) ? String(n) : s;
  }
  return s.replace(/\s+/g, "").toLowerCase();
}

export function findDuplicateRollNumbersWeb(entries = []) {
  const byKey = new Map();
  for (const item of (entries || [])) {
    const clean = String(item?.rollNo ?? "").trim();
    const key = normalizeRollKeyWeb(clean);
    if (!key) continue;
    if (!byKey.has(key)) byKey.set(key, []);
    byKey.get(key).push({
      id: Number(item?.id || 0),
      fullName: String(item?.fullName || "").trim() || `Student #${item?.id || ""}`,
      rollNo: clean
    });
  }
  const duplicates = [];
  for (const [key, list] of byKey.entries()) {
    if (list.length > 1) {
      duplicates.push({ key, rollNo: list[0].rollNo, students: list });
    }
  }
  return duplicates;
}

export async function saveClassRollNumbersBatchWeb(session, classId, className, updatedEntries = [], allClassActiveStudents = []) {
  const cid = Number(classId || 0);
  if (cid <= 0) throw new Error("कृपया सही कक्षा चुनें।");

  const entryById = new Map();
  for (const e of (updatedEntries || [])) {
    const sid = Number(e?.id || 0);
    if (sid <= 0) continue;
    entryById.set(sid, {
      id: sid,
      fullName: String(e?.fullName || "").trim(),
      oldRollNo: String(e?.oldRollNo ?? "").trim(),
      rollNo: String(e?.rollNo ?? "").trim()
    });
  }

  // Validate uniqueness across ALL active students in the class (updated + untouched)
  const combinedForCheck = (allClassActiveStudents || []).map((stu) => {
    const sid = Number(stu?.id || 0);
    const edited = entryById.get(sid);
    return {
      id: sid,
      fullName: stu?.fullName || edited?.fullName || `Student #${sid}`,
      rollNo: edited ? edited.rollNo : String(stu?.rollNo ?? "").trim()
    };
  });
  // Include any entry not in allClassActiveStudents (safety fallback)
  for (const [sid, edited] of entryById.entries()) {
    if (!combinedForCheck.some((x) => x.id === sid)) {
      combinedForCheck.push({ id: sid, fullName: edited.fullName, rollNo: edited.rollNo });
    }
  }

  const duplicates = findDuplicateRollNumbersWeb(combinedForCheck);
  if (duplicates.length > 0) {
    const summary = duplicates
      .slice(0, 4)
      .map((d) => `रोल नं. "${d.rollNo}" (${d.students.map((s) => s.fullName).join(", ")})`)
      .join(" | ");
    throw new Error(`डुप्लीकेट रोल नंबर सहेजे नहीं जा सकते: ${summary}`);
  }

  const nowTs = Date.now();
  const patchPayload = {};
  let changedCount = 0;
  for (const [sid, edited] of entryById.entries()) {
    if (edited.rollNo !== edited.oldRollNo) {
      patchPayload[`${sid}/rollNo`] = edited.rollNo;
      patchPayload[`${sid}/updatedAt`] = nowTs;
      changedCount++;
    }
  }

  if (changedCount === 0) {
    return { changedCount: 0 };
  }

  const studentsRootPath = resolveSchoolPath(session, "students");
  await rtdbPatch(session.dataUrl, studentsRootPath, patchPayload, session.webApiKey);
  clearEntityCache(session, "students");
  await emitLiveSignal(session, "students", `${session.sessionKey}/students/class_${cid}_rolls`);

  try {
    await logWebActivity(
      session,
      "REARRANGE_ROLL_NUMBERS",
      `कक्षा ${className || cid} के ${changedCount} विद्यार्थियों के रोल नंबर एक साथ व्यवस्थित/अपडेट किए गए`,
      `${className || `Class ${cid}`} | ${changedCount} छात्र अपडेट`
    );
  } catch (_) {}

  return { changedCount, updatedAt: nowTs };
}

/**
 * Canonical Student Fee Calculation (Android FeeCalculator.kt exact parity):
 * 1. RTE student => ₹0
 * 2. Class Profile `classFee` (> 0) => ALWAYS primary source of truth
 * 3. Current-session `fee_structures` sum => fallback only when Class Profile `classFee` is 0
 * 4. Otherwise => ₹0
 */
export function resolveWebBaseClassFee(isRte, schoolClass, classFeeStructures = []) {
  if (isRte) return 0;
  const profileFee = Number(schoolClass?.classFee || 0);
  if (profileFee > 0) return profileFee;
  if (Array.isArray(classFeeStructures) && classFeeStructures.length > 0) {
    return Math.max(0, classFeeStructures.reduce((s, x) => s + Number(x?.amount || 0), 0));
  }
  return 0;
}

export function computeWebStudentFeeSummary(
  student,
  { classes = [], feeStructures = [], busRoutes = [], exams = [], feePayments = [] } = {}
) {
  const cid = Number(student?.classId || 0);
  const sid = Number(student?.id || 0);
  const isRte = Boolean(student?.isRte);
  const cls = (classes || []).find((c) => Number(c.id) === cid) || null;
  const clsStructs = (feeStructures || []).filter((fs) => Number(fs.classId) === cid);
  const busRoute = student?.isBusUser && Number(student?.busRouteId) > 0
    ? ((busRoutes || []).find((b) => Number(b.id) === Number(student.busRouteId)) || null)
    : null;
  const baseClassFee = resolveWebBaseClassFee(isRte, cls, clsStructs);
  const busAnnualFee = (isRte || !student?.isBusUser || !busRoute) ? 0 : Math.max(0, Number(busRoute.monthlyFare || 0) * 10);
  const clsExams = (exams || []).filter((e) => Number(e.classId) === cid);
  const totalExamFee = isRte ? 0 : Math.max(0, clsExams.reduce((s, e) => s + Number(e.examFee || 0), 0));
  const previousDues = isRte ? 0 : Math.max(0, Number(student?.previousDues ?? student?.previousYearDues ?? 0));
  const currentYearFee = isRte ? 0 : (baseClassFee + busAnnualFee + totalExamFee);
  const totalSessionFee = isRte ? 0 : (currentYearFee + previousDues);
  const payments = (feePayments || []).filter((f) => Number(f.studentId) === sid);
  const totalPaid = Math.max(0, payments.reduce((s, f) => s + Number(f.amountPaid ?? f.amount ?? f.paidAmount ?? 0), 0));
  const currentDue = isRte ? 0 : Math.max(0, totalSessionFee - totalPaid);
  const isFullyPaid = !isRte && totalSessionFee > 0 && totalPaid >= totalSessionFee;
  return {
    cls,
    busRoute,
    baseClassFee,
    busAnnualFee,
    totalExamFee,
    previousDues,
    currentYearFee,
    totalSessionFee,
    totalPaid,
    currentDue,
    isFullyPaid,
    payments
  };
}

export async function applyClassFeeStructureBatchWeb(session, classesList, classFeesById, existingFeeStructures = []) {
  const sessId = Number(session.activeSessionId || session.sessionId || 1);
  const sessName = session.activeSessionName || session.sessionName || session.sessionKey || "वर्तमान सत्र";
  let nextFsId = (existingFeeStructures || []).reduce((m, x) => Math.max(m, Number(x.id || 0)), 0);
  let updatedCount = 0;

  for (const cls of (classesList || [])) {
    const cid = Number(cls.id || 0);
    if (cid <= 0) continue;
    if (!(cid in classFeesById)) continue;
    const cleanFee = Math.max(0, Number(classFeesById[cid] || 0));

    // 1. Update Class Profile `classFee` in Cloud
    const updatedClassPayload = {
      ...cls,
      id: cid,
      classFee: cleanFee,
      currentSessionId: sessId,
      updatedAt: Date.now()
    };
    await saveSchoolEntityItem(session, "classes", cid, updatedClassPayload);

    // 2. Clean old conflicting fee_structures for this class in current session & write canonical entry
    const oldForClass = (existingFeeStructures || []).filter((fs) => Number(fs.classId) === cid);
    for (const oldFs of oldForClass) {
      if (Number(oldFs.id) > 0) {
        await deleteSchoolEntityItem(session, "fee_structures", oldFs.id).catch(() => {});
      }
    }
    if (cleanFee > 0) {
      nextFsId += 1;
      const fsPayload = {
        id: nextFsId,
        classId: cid,
        feeName: "वार्षिक कक्षा फीस (Class Fee)",
        amount: cleanFee,
        frequency: "ANNUAL",
        sessionId: sessId,
        currentSessionId: sessId,
        updatedAt: Date.now()
      };
      await saveSchoolEntityItem(session, "fee_structures", nextFsId, fsPayload);
    }
    updatedCount++;
  }

  // 3. If editing class fees inside an older academic session, propagate updated student closing dues to next session
  try {
    const editedClassIds = new Set(Object.keys(classFeesById || {}).map((k) => Number(k)).filter((n) => n > 0));
    if (editedClassIds.size > 0) {
      await propagateClassStudentsDueToNextSessionWeb(session, editedClassIds).catch(() => {});
    }
  } catch (_) {}

  try {
    await logWebActivity(
      session,
      "UPDATE_FEE_STRUCTURE",
      `फीस स्ट्रक्चर अपडेट (${sessName})`,
      `वर्तमान सत्र (${sessName}) की सभी ${updatedCount} कक्षाओं की प्रोफ़ाइल में फीस अपडेट व लागू की गई।`
    );
  } catch (_) {}

  return { updatedCount, sessionName: sessName };
}

// ==================== CROSS-SESSION PREVIOUS DUES LOOKUP & FORWARD PROPAGATION ====================
function sanitizeSessionKeyWeb(sessionName) {
  return String(sessionName || "").trim().replace(/[.#$\[\]\/]/g, "_");
}

function extractSessionStartYearWeb(sess) {
  const nameMatch = String(sess?.sessionName || "").match(/(?:19|20)\d{2}/);
  if (nameMatch) return Number(nameMatch[0]);
  const dateMatch = String(sess?.startDate || "").match(/(?:19|20)\d{2}/);
  if (dateMatch) return Number(dateMatch[0]);
  return 0;
}

export function sortSessionsChronologicallyWeb(sessions = []) {
  return [...(sessions || [])].sort((a, b) => {
    const ya = extractSessionStartYearWeb(a);
    const yb = extractSessionStartYearWeb(b);
    if (ya !== yb) return ya - yb;
    const na = String(a?.sessionName || "");
    const nb = String(b?.sessionName || "");
    if (na !== nb) return na.localeCompare(nb);
    return Number(a?.id || 0) - Number(b?.id || 0);
  });
}

function findAdjacentSessionWeb(session, sessionsList, offset) {
  const sorted = sortSessionsChronologicallyWeb(sessionsList);
  if (sorted.length < 2) return null;
  const curId = Number(session?.activeSessionId || 0);
  const curName = String(session?.activeSessionName || "").trim().toLowerCase();
  const idx = sorted.findIndex((s) =>
    (curName && String(s.sessionName || "").trim().toLowerCase() === curName) ||
    (curId > 0 && Number(s.id) === curId)
  );
  if (idx < 0) return null;
  const targetIdx = idx + offset;
  return targetIdx >= 0 && targetIdx < sorted.length ? sorted[targetIdx] : null;
}

function matchStudentInCollectionWeb(target, list = []) {
  if (!target || !Array.isArray(list) || !list.length) return null;
  const tid = Number(target.id || 0);
  if (tid > 0) {
    const byId = list.find((s) => Number(s.id) === tid);
    if (byId) return byId;
  }
  const sr = String(target.admissionNo || "").trim().toLowerCase();
  if (sr) {
    const bySr = list.find((s) => String(s.admissionNo || "").trim().toLowerCase() === sr);
    if (bySr) return bySr;
  }
  const nm = String(target.fullName || "").trim().toLowerCase();
  const fn = String(target.fatherName || "").trim().toLowerCase();
  if (nm) {
    const byName = list.find((s) =>
      String(s.fullName || "").trim().toLowerCase() === nm &&
      (!fn || String(s.fatherName || "").trim().toLowerCase() === fn)
    );
    if (byName) return byName;
  }
  return null;
}

async function fetchSessionNodeCollectionWeb(session, sessionKey, entityName) {
  const raw = await rtdbGet(session.dataUrl, `${session.nodeName}/${sessionKey}/${entityName}`, session.webApiKey).catch(() => null);
  return normalizeFirebaseCollection(raw);
}

export async function computePreviousSessionDueForStudentWeb(session, student) {
  try {
    const rawSessions = await rtdbGet(session.dataUrl, `${session.nodeName}/sessions`, session.webApiKey).catch(() => null);
    const sessions = normalizeFirebaseCollection(rawSessions);
    const prevSession = findAdjacentSessionWeb(session, sessions, -1);
    if (!prevSession) {
      return {
        found: false,
        previousSessionName: "",
        closingDue: 0,
        message: "विद्यालय में कोई पिछला सत्र उपलब्ध नहीं है।"
      };
    }

    const prevKey = sanitizeSessionKeyWeb(prevSession.sessionName);
    const [prevStudents, prevClasses, prevFeeStructures, prevBusRoutes, prevExams, prevPayments] = await Promise.all([
      fetchSessionNodeCollectionWeb(session, prevKey, "students"),
      fetchSessionNodeCollectionWeb(session, prevKey, "classes"),
      fetchSessionNodeCollectionWeb(session, prevKey, "fee_structures"),
      fetchSessionNodeCollectionWeb(session, prevKey, "bus_routes"),
      fetchSessionNodeCollectionWeb(session, prevKey, "exams"),
      fetchSessionNodeCollectionWeb(session, prevKey, "fee_payments")
    ]);

    const matchedPrev = matchStudentInCollectionWeb(student, prevStudents);
    if (!matchedPrev) {
      return {
        found: false,
        previousSessionName: prevSession.sessionName,
        closingDue: 0,
        message: `पिछले सत्र (${prevSession.sessionName}) में यह विद्यार्थी रिकॉर्ड नहीं मिला।`
      };
    }

    const summary = computeWebStudentFeeSummary(matchedPrev, {
      classes: prevClasses,
      feeStructures: prevFeeStructures,
      busRoutes: prevBusRoutes,
      exams: prevExams,
      feePayments: prevPayments
    });

    const closingDue = Math.max(0, Math.round(summary.currentDue * 100) / 100);
    return {
      found: true,
      previousSessionName: prevSession.sessionName,
      closingDue,
      message: closingDue > 0
        ? `पिछले सत्र (${prevSession.sessionName}) से बकाया ₹${Math.round(closingDue)} मिला (कुल: ₹${Math.round(summary.totalSessionFee)}, जमा: ₹${Math.round(summary.totalPaid)})।`
        : `पिछले सत्र (${prevSession.sessionName}) में इस विद्यार्थी की कोई बकाया फीस नहीं है (₹0)।`
    };
  } catch (err) {
    return {
      found: false,
      previousSessionName: "",
      closingDue: 0,
      message: err?.message || "पिछले सत्र का बकाया प्राप्त करने में त्रुटि आई।"
    };
  }
}

export async function propagateStudentDueToNextSessionWeb(session, studentId) {
  const sid = Number(studentId || 0);
  if (!session || sid <= 0) return null;
  try {
    const rawSessions = await rtdbGet(session.dataUrl, `${session.nodeName}/sessions`, session.webApiKey).catch(() => null);
    const sessions = normalizeFirebaseCollection(rawSessions);
    const nextSession = findAdjacentSessionWeb(session, sessions, +1);
    if (!nextSession) return null;

    const curKey = session.sessionKey;
    const nextKey = sanitizeSessionKeyWeb(nextSession.sessionName);
    const [curStudents, curClasses, curFeeStructures, curBusRoutes, curExams, curPayments, nextStudents] = await Promise.all([
      fetchSessionNodeCollectionWeb(session, curKey, "students"),
      fetchSessionNodeCollectionWeb(session, curKey, "classes"),
      fetchSessionNodeCollectionWeb(session, curKey, "fee_structures"),
      fetchSessionNodeCollectionWeb(session, curKey, "bus_routes"),
      fetchSessionNodeCollectionWeb(session, curKey, "exams"),
      fetchSessionNodeCollectionWeb(session, curKey, "fee_payments"),
      fetchSessionNodeCollectionWeb(session, nextKey, "students")
    ]);

    const curStu = curStudents.find((s) => Number(s.id) === sid);
    if (!curStu) return null;
    const matchedNext = matchStudentInCollectionWeb(curStu, nextStudents);
    if (!matchedNext) return null;

    const summary = computeWebStudentFeeSummary(curStu, {
      classes: curClasses,
      feeStructures: curFeeStructures,
      busRoutes: curBusRoutes,
      exams: curExams,
      feePayments: curPayments
    });
    const newDue = Math.max(0, Math.round(summary.currentDue * 100) / 100);
    const now = Date.now();
    const targetKey = matchedNext._fbKey || String(matchedNext.id);

    await rtdbPatch(
      session.dataUrl,
      `${session.nodeName}/${nextKey}/students/${targetKey}`,
      { previousDues: newDue, updatedAt: now },
      session.webApiKey
    );
    await rtdbPatch(
      session.dataUrl,
      `${session.nodeName}/system_config/meta_versions/${nextKey}`,
      { students: now },
      session.webApiKey
    ).catch(() => {});
    await rtdbPatch(
      session.dataUrl,
      `${session.nodeName}/system_config/live_meta`,
      { entity: "students", op: "patch", path: `/${nextKey}/students/${targetKey}`, scope: nextKey, sender: "vidyatrack_web", ts: now },
      session.webApiKey
    ).catch(() => {});

    return { updated: true, nextSessionName: nextSession.sessionName, closingDue: newDue };
  } catch (_) {
    return null;
  }
}

export async function propagateClassStudentsDueToNextSessionWeb(session, classIdSet) {
  if (!session || !classIdSet || classIdSet.size === 0) return 0;
  try {
    const rawSessions = await rtdbGet(session.dataUrl, `${session.nodeName}/sessions`, session.webApiKey).catch(() => null);
    const sessions = normalizeFirebaseCollection(rawSessions);
    const nextSession = findAdjacentSessionWeb(session, sessions, +1);
    if (!nextSession) return 0;

    const curKey = session.sessionKey;
    const nextKey = sanitizeSessionKeyWeb(nextSession.sessionName);
    const [curStudents, curClasses, curFeeStructures, curBusRoutes, curExams, curPayments, nextStudents] = await Promise.all([
      fetchSessionNodeCollectionWeb(session, curKey, "students"),
      fetchSessionNodeCollectionWeb(session, curKey, "classes"),
      fetchSessionNodeCollectionWeb(session, curKey, "fee_structures"),
      fetchSessionNodeCollectionWeb(session, curKey, "bus_routes"),
      fetchSessionNodeCollectionWeb(session, curKey, "exams"),
      fetchSessionNodeCollectionWeb(session, curKey, "fee_payments"),
      fetchSessionNodeCollectionWeb(session, nextKey, "students")
    ]);

    let updated = 0;
    const now = Date.now();
    for (const curStu of curStudents) {
      if (curStu.isActive === false) continue;
      if (!classIdSet.has(Number(curStu.classId || 0))) continue;
      const matchedNext = matchStudentInCollectionWeb(curStu, nextStudents);
      if (!matchedNext) continue;
      const summary = computeWebStudentFeeSummary(curStu, {
        classes: curClasses,
        feeStructures: curFeeStructures,
        busRoutes: curBusRoutes,
        exams: curExams,
        feePayments: curPayments
      });
      const newDue = Math.max(0, Math.round(summary.currentDue * 100) / 100);
      const targetKey = matchedNext._fbKey || String(matchedNext.id);
      await rtdbPatch(
        session.dataUrl,
        `${session.nodeName}/${nextKey}/students/${targetKey}`,
        { previousDues: newDue, updatedAt: now },
        session.webApiKey
      );
      updated++;
    }
    if (updated > 0) {
      await rtdbPatch(
        session.dataUrl,
        `${session.nodeName}/system_config/meta_versions/${nextKey}`,
        { students: now },
        session.webApiKey
      ).catch(() => {});
    }
    return updated;
  } catch (_) {
    return 0;
  }
}

// Exact Android Firebase RTDB parity for Student Attendance:
// <nodeName>/<sessionKey>/attendance/student_attendance/STUDENT_<targetId>_<sanitizedDate>
export async function saveStudentAttendanceItem(session, payloadObj) {
  const sanitizedDate = String(payloadObj.date || new Date().toISOString().slice(0, 10))
    .trim()
    .replace(/[.#$\[\]\/]/g, "_");
  const targetId = Number(payloadObj.targetId || payloadObj.studentId || 0);
  const attKey = `STUDENT_${targetId}_${sanitizedDate}`;
  const path = resolveSchoolPath(session, `attendance/student_attendance/${attKey}`);
  const stampedPayload = {
    ...payloadObj,
    markedByUserId: String(payloadObj.markedByUserId || session.username || session.userId || "").trim(),
    markedByName: String(payloadObj.markedByName || session.displayName || session.username || "").trim()
  };
  await rtdbPut(session.dataUrl, path, stampedPayload, session.webApiKey);
  clearEntityCache(session, "attendance");
  await emitLiveSignal(session, "attendance", `${session.sessionKey}/attendance/student_attendance/${attKey}`);
  // Auto-notify linked Parent via unified notification hub (fire-and-forget)
  import("./web-experience-hub.js").then(({ publishUnifiedAppNotification }) => {
    const st1 = String(stampedPayload.meeting1Status || stampedPayload.status || "").toUpperCase();
    const statusHi = st1 === "PRESENT" || st1 === "P" ? "उपस्थित (Present)" : (st1 === "LEAVE" || st1 === "L" ? "अवकाश (Leave)" : "अनुपस्थित (Absent)");
    publishUnifiedAppNotification(session, {
      triggerKey: "studentAttendanceToParent",
      category: "ATTENDANCE",
      title: `✅ विद्यार्थी उपस्थिति अपडेट (${sanitizedDate})`,
      message: `दिनांक ${sanitizedDate} को विद्यार्थी उपस्थिति स्थिति: ${statusHi} दर्ज की गई।`,
      targetRoles: ["PARENTS"],
      targetStudentIds: targetId > 0 ? [targetId] : [],
      targetClassIds: Number(stampedPayload.classId || 0) > 0 ? [Number(stampedPayload.classId)] : []
    }).catch(() => {});
  }).catch(() => {});
  return attKey;
}

// Exact Android Firebase RTDB parity for Teacher Attendance:
// <nodeName>/<sessionKey>/attendance/teacher_attendance/TEACHER_<targetId>_<sanitizedDate>
export async function saveTeacherAttendanceItem(session, payloadObj) {
  const sanitizedDate = String(payloadObj.date || new Date().toISOString().slice(0, 10))
    .trim()
    .replace(/[.#$\[\]\/]/g, "_");
  const targetId = Number(payloadObj.targetId || payloadObj.teacherId || 0);
  const attKey = `TEACHER_${targetId}_${sanitizedDate}`;
  const path = resolveSchoolPath(session, `attendance/teacher_attendance/${attKey}`);
  const stampedPayload = {
    ...payloadObj,
    markedByUserId: String(payloadObj.markedByUserId || session.username || session.userId || "").trim(),
    markedByName: String(payloadObj.markedByName || session.displayName || session.username || "").trim()
  };
  await rtdbPut(session.dataUrl, path, stampedPayload, session.webApiKey);
  clearEntityCache(session, "attendance");
  await emitLiveSignal(session, "attendance", `${session.sessionKey}/attendance/teacher_attendance/${attKey}`);
  // Auto-notify Teacher if saved/updated by Admin or Standard User
  const byMgmt = isTeacherRecordLockedByManagement(stampedPayload) || session.role === "STANDARD_USER" || isWebAdminRole(session.role, session.username) || Boolean(session.isAdminModeOn);
  if (byMgmt && targetId > 0 && Number(session.teacherId || 0) !== targetId) {
    import("./web-experience-hub.js").then(({ publishUnifiedAppNotification }) => {
      const m1 = String(stampedPayload.meeting1Status || stampedPayload.status || "").toUpperCase();
      const m2 = String(stampedPayload.meeting2Status || m1).toUpperCase();
      publishUnifiedAppNotification(session, {
        triggerKey: "teacherAttendanceByMgmtToTeacher",
        category: "ATTENDANCE",
        title: `👩‍🏫 आपकी उपस्थिति प्रबंधन द्वारा अपडेट की गई`,
        message: `दिनांक ${sanitizedDate} के लिए आपकी उपस्थिति (${m1}/${m2}) विद्यालय प्रबंधन (${session.displayName || session.username}) द्वारा सहेजी गई है।`,
        targetRoles: ["TEACHER"],
        targetTeacherIds: [targetId]
      }).catch(() => {});
    }).catch(() => {});
  }
  return attKey;
}

const ENGLISH_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

function parseCheckDateParts(rawDate) {
  const s = String(rawDate || "").trim();
  let yyyy = 0, mm = 0, dd = 0;
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    yyyy = Number(m[1]); mm = Number(m[2]); dd = Number(m[3]);
  } else {
    m = s.match(/^(\d{2})[\/\-](\d{2})[\/\-](\d{4})$/);
    if (m) { dd = Number(m[1]); mm = Number(m[2]); yyyy = Number(m[3]); }
  }
  if (!yyyy || mm < 1 || mm > 12 || dd < 1 || dd > 31) {
    const d = new Date();
    yyyy = d.getFullYear(); mm = d.getMonth() + 1; dd = d.getDate();
  }
  const yy = String(yyyy).slice(-2);
  const monthNode = `${ENGLISH_MONTHS[mm - 1]}_${yy}`;
  const dayNode = `${String(dd).padStart(2, "0")}_${String(mm).padStart(2, "0")}_${yy}`;
  return { monthNode, dayNode };
}

// Exact Android Firebase RTDB parity for Homework Checks:
// <nodeName>/<sessionKey>/homework_checks/<MMMM_yy>/<dd_MM_yy>/cls_<classId>_sub_<subjectId>/<id>
export async function saveHomeworkCheckItem(session, payloadObj) {
  const { monthNode, dayNode } = parseCheckDateParts(payloadObj.checkDate);
  const cid = Number(payloadObj.classId || 0);
  const subId = Number(payloadObj.subjectId || 0);
  const id = Number(payloadObj.id || 0);
  const relPath = `homework_checks/${monthNode}/${dayNode}/cls_${cid}_sub_${subId}/${id}`;
  const path = resolveSchoolPath(session, relPath);
  await rtdbPut(session.dataUrl, path, payloadObj, session.webApiKey);
  clearEntityCache(session, "homework_checks");
  await emitLiveSignal(session, "homework_checks", `${session.sessionKey}/${relPath}`);
  // Auto-notify linked Parent on Homework Check saved
  const stuId = Number(payloadObj.studentId || 0);
  if (stuId > 0) {
    import("./web-experience-hub.js").then(({ publishUnifiedAppNotification }) => {
      const done = Boolean(payloadObj.isCompleted || String(payloadObj.status || "").toUpperCase() === "COMPLETED");
      publishUnifiedAppNotification(session, {
        triggerKey: "homeworkCheckToParent",
        category: "HOMEWORK",
        title: `📚 गृहकार्य जांच अपडेट (${payloadObj.subjectName || "विषय"})`,
        message: `दिनांक ${payloadObj.checkDate || ""} को गृहकार्य जांच: ${done ? "पूर्ण (Completed) ✓" : "अपूर्ण (Pending)"} दर्ज की गई।`,
        targetRoles: ["PARENTS"],
        targetStudentIds: [stuId],
        targetClassIds: cid > 0 ? [cid] : []
      }).catch(() => {});
    }).catch(() => {});
  }
  return relPath;
}

export async function deleteHomeworkCheckToRecycleBin(session, recordObj, studentName = "") {
  const { monthNode, dayNode } = parseCheckDateParts(recordObj.checkDate);
  const cid = Number(recordObj.classId || 0);
  const subId = Number(recordObj.subjectId || 0);
  const id = Number(recordObj.id || 0);
  const relPath = `homework_checks/${monthNode}/${dayNode}/cls_${cid}_sub_${subId}/${id}`;
  const fullPath = resolveSchoolPath(session, relPath);

  // Archive into recycle_bin with Android-compatible RecycleBinItem schema
  const binId = Date.now();
  const binPayload = {
    id: binId,
    itemType: "HOMEWORK_CHECK",
    originalId: id,
    title: `${studentName || `विद्यार्थी #${recordObj.studentId}`} — ${recordObj.subjectName || "गृहकार्य"}`,
    subtitle: `दिनांक: ${recordObj.checkDate || "-"} • स्लॉट #${recordObj.checkSlotIndex || 1}`,
    itemDataJson: JSON.stringify(recordObj),
    jsonData: JSON.stringify(recordObj),
    deletedBy: session.displayName || session.username || "Web User",
    deletedAt: new Date(binId).toISOString().slice(0, 16).replace("T", " "),
    deletedTimestamp: binId,
    sessionId: Number(session.activeSessionId || 1),
    currentSessionId: Number(session.activeSessionId || 1)
  };
  await saveSchoolEntityItem(session, "recycle_bin", binId, binPayload);

  // Remove original check node from Firebase RTDB
  await rtdbPut(session.dataUrl, fullPath, null, session.webApiKey);
  clearEntityCache(session, "homework_checks");
  await emitLiveSignal(session, "homework_checks", `${session.sessionKey}/${relPath}`);
  return binPayload;
}

export async function restoreHomeworkCheckFromRecycleBin(session, binItem, targetSlotIndex = null) {
  let parsed = null;
  try {
    const rawData = binItem.itemDataJson || binItem.jsonData;
    parsed = typeof rawData === "string" ? JSON.parse(rawData) : rawData;
  } catch (_) {
    parsed = null;
  }
  if (!parsed || typeof parsed !== "object") {
    throw new Error("रिस्टोर करने योग्य होमवर्क डेटा अमान्य है।");
  }
  const restored = {
    ...parsed,
    checkSlotIndex: targetSlotIndex && Number(targetSlotIndex) > 0 ? Number(targetSlotIndex) : Number(parsed.checkSlotIndex || 1),
    updatedAt: Date.now()
  };
  await saveHomeworkCheckItem(session, restored);
  const binPath = resolveSchoolPath(session, `recycle_bin/${binItem.id}`);
  await rtdbPut(session.dataUrl, binPath, null, session.webApiKey);
  clearEntityCache(session, "recycle_bin");
  return restored;
}

// Exact Android Firebase RTDB parity for Exam Marks (AES-256-GCM MARKS_V1 encrypted):
// <nodeName>/<sessionKey>/exam_marks/<id>
export async function saveExamMarkItem(session, markObj) {
  const now = Date.now();
  const sessId = Number(session.activeSessionId || 1);
  const id = Number(markObj.id || 0);
  const plain = {
    id,
    currentSessionId: sessId,
    examId: Number(markObj.examId || 0),
    studentId: Number(markObj.studentId || 0),
    subjectId: Number(markObj.subjectId || 1),
    marksObtained: Number(markObj.marksObtained || 0),
    writtenMarksObtained: Number(
      markObj.writtenMarksObtained !== undefined ? markObj.writtenMarksObtained : (markObj.marksObtained || 0)
    ),
    oralMarksObtained: Number(markObj.oralMarksObtained || 0),
    maxMarks: Number(markObj.maxMarks || 100),
    passingMarks: Number(markObj.passingMarks || 33),
    grade: String(markObj.grade || "-"),
    isAbsent: Boolean(markObj.isAbsent),
    remarks: String(markObj.remarks || ""),
    updatedAt: now
  };
  const encPayload = await encryptJsonObject(plain);
  const wrapped = {
    id,
    currentSessionId: sessId,
    encType: "MARKS_V1",
    encPayload,
    updatedAt: now
  };
  await saveSchoolEntityItem(session, "exam_marks", id, wrapped);
  return plain;
}

// ==================== WEB USER ACTIVITY LOGGING (Android TeacherActivityLog RTDB Parity) ====================
const ACTIVITY_QUEUE_KEY = "vt_web_activity_log_queue_v1";
let _activitySeq = 0;

function formatActivityDateTime(ms) {
  try {
    return new Date(ms).toLocaleString("en-IN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true
    });
  } catch (_) {
    return new Date(ms).toISOString().replace("T", " ").slice(0, 19);
  }
}

function loadActivityQueue() {
  try {
    const raw = localStorage.getItem(ACTIVITY_QUEUE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

function saveActivityQueue(list) {
  try {
    localStorage.setItem(ACTIVITY_QUEUE_KEY, JSON.stringify((list || []).slice(-120)));
  } catch (_) {}
}

// Sync Web Device + Email Login/Logout history to App_User/<webDeviceKey> (exact Android AppUserDeviceTracker parity)
// AND write Web_Email_Logs/<logId> so Step 1 Email auth + Step 2 School Login/Logout are ALWAYS recorded!
const WEB_EMAIL_HISTORY_KEY = "vt_web_email_history_v1";
const WEB_EMAIL_USER_MAP_KEY = "vt_web_email_user_map_v1";

export async function recordWebEmailAndDeviceLog(sessionOrEmail, eventType = "WEB_EMAIL_LOGIN") {
  try {
    const isSessionObj = Boolean(sessionOrEmail && typeof sessionOrEmail === "object");
    const sess = isSessionObj ? sessionOrEmail : null;
    const rawEmail = String(
      (sess ? (sess.firebaseEmail || "") : sessionOrEmail) ||
      auth.currentUser?.email ||
      ""
    ).trim();
    const now = Date.now();
    const deviceId = getOrCreateWebDeviceId();
    const deviceLabel = getWebDeviceLabel();
    const safeDeviceNode = `WEB_${deviceId}`.replace(/[.#$\[\]\/\s]+/g, "_");

    let emailHistory = [];
    try { emailHistory = JSON.parse(localStorage.getItem(WEB_EMAIL_HISTORY_KEY) || "[]"); } catch (_) {}
    if (!Array.isArray(emailHistory)) emailHistory = [];
    if (rawEmail) {
      emailHistory = [rawEmail, ...emailHistory.filter((e) => String(e).toLowerCase() !== rawEmail.toLowerCase())].slice(0, 20);
      try { localStorage.setItem(WEB_EMAIL_HISTORY_KEY, JSON.stringify(emailHistory)); } catch (_) {}
    }

    let emailUserMap = {};
    try { emailUserMap = JSON.parse(localStorage.getItem(WEB_EMAIL_USER_MAP_KEY) || "{}"); } catch (_) {}
    if (!emailUserMap || typeof emailUserMap !== "object") emailUserMap = {};
    if (sess && sess.username) {
      const eKey = rawEmail || "बिना ईमेल (No Email)";
      const label = `${sess.displayName || sess.username} (${sess.username}) [${getDisplayRoleLabel(sess.role)} • स्कूल: ${sess.schoolCodeNumber || "-"}]`;
      const prevList = Array.isArray(emailUserMap[eKey]) ? emailUserMap[eKey] : [];
      if (!prevList.includes(label)) {
        emailUserMap[eKey] = [label, ...prevList].slice(0, 20);
      }
      try { localStorage.setItem(WEB_EMAIL_USER_MAP_KEY, JSON.stringify(emailUserMap)); } catch (_) {}
    }

    const emailUserLogins = Object.entries(emailUserMap).map(([email, users]) => ({ email, users }));
    const cleanBase = getActiveDualRtdbUrl();
    const token = await getAuthTokenForUrl(cleanBase, "").catch(() => "");
    if (!token) return false;

    const appUserPatch = {
      deviceName: safeDeviceNode,
      brand: "Web",
      deviceModel: deviceLabel,
      platform: "WEB",
      installationUuid: deviceId,
      LatestVersion: `Web v${WEB_PORTAL_VERSION}`,
      LastOnline: formatActivityDateTime(now),
      activeUser: sess
        ? `${sess.displayName || sess.username}${rawEmail ? ` <${rawEmail}>` : ""} [${getDisplayRoleLabel(sess.role)} • स्कूल: ${sess.schoolCodeNumber || "-"}]`
        : (rawEmail || "Web Guest"),
      currentEmail: rawEmail,
      emailHistory,
      emailUserLogins,
      Schools: sess?.schoolCodeNumber || "",
      lastEvent: String(eventType || "WEB_EMAIL_LOGIN"),
      lastSyncTimestamp: now
    };

    const logId = `${now}_${Math.random().toString(36).slice(2, 6)}`;
    const emailEventPayload = {
      id: logId,
      eventType: String(eventType || "WEB_EMAIL_LOGIN").toUpperCase(),
      email: rawEmail,
      username: String(sess?.username || "").trim(),
      displayName: String(sess?.displayName || sess?.username || rawEmail || "Web User").trim(),
      role: String(sess?.role || "EMAIL_AUTH").trim().toUpperCase(),
      schoolCode: String(sess?.schoolCodeNumber || "").trim(),
      schoolName: String(sess?.schoolName || "").trim(),
      sessionName: String(sess?.activeSessionName || "").trim(),
      platform: "WEB",
      deviceId,
      deviceName: deviceLabel,
      appVersion: `Web v${WEB_PORTAL_VERSION}`,
      timestamp: now,
      dateTimeFormatted: formatActivityDateTime(now)
    };

    await Promise.allSettled([
      fetch(`${cleanBase}/App_User/${encodeURIComponent(safeDeviceNode)}.json?auth=${encodeURIComponent(token)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(appUserPatch),
        keepalive: true
      }),
      fetch(`${cleanBase}/Web_Email_Logs/${encodeURIComponent(logId)}.json?auth=${encodeURIComponent(token)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(emailEventPayload),
        keepalive: true
      })
    ]);
    return true;
  } catch (_) {
    return false;
  }
}

export async function logWebActivity(session, actionType, description, targetDetails = "", opts = {}) {
  if (!session || !session.dataUrl || !session.nodeName) return false;
  const now = Date.now();
  _activitySeq = (_activitySeq + 1) % 90;
  const logId = now * 100 + 10 + _activitySeq;
  const sessId = Number(session.activeSessionId || 1);
  const loginEmail = String(auth.currentUser?.email || session.firebaseEmail || "").trim();
  const deviceLabel = getWebDeviceLabel();
  const cleanTarget = String(targetDetails || "").trim();
  const hasEmailInTarget = loginEmail && cleanTarget.toLowerCase().includes(loginEmail.toLowerCase());
  const emailSuffix = (loginEmail && !hasEmailInTarget) ? ` | Email: ${loginEmail}` : "";
  const taggedTarget = `${cleanTarget ? `${cleanTarget}${emailSuffix} ` : (emailSuffix ? `${emailSuffix.slice(3)} ` : "")}[Web • ${deviceLabel}]`;

  const plainLog = {
    id: logId,
    currentSessionId: sessId,
    sessionId: sessId,
    userId: 0,
    username: String(session.username || "").trim(),
    loginEmail,
    role: String(session.role || "").trim().toUpperCase(),
    schoolCode: String(session.schoolCodeNumber || "").trim(),
    platform: "WEB",
    deviceName: deviceLabel,
    teacherId: Number(session.teacherId || 0),
    teacherName: String(session.displayName || session.username || "Web User").trim(),
    actionType: String(actionType || "WEB_ACTION").trim().toUpperCase(),
    description: String(description || "").trim().slice(0, 260),
    targetDetails: taggedTarget.slice(0, 280),
    timestamp: now,
    dateTimeFormatted: formatActivityDateTime(now),
    updatedAt: now
  };

  const encryptLog = String(session.role || "").toUpperCase() === "STANDARD_USER";
  let payloadToSend = plainLog;
  if (encryptLog) {
    payloadToSend = {
      id: logId,
      currentSessionId: sessId,
      sessionId: sessId,
      encType: "LOG_V1",
      encPayload: await encryptJsonObject(plainLog),
      updatedAt: now
    };
  }

  const relPath = resolveSchoolPath(session, `activity_logs/${logId}`);

  // For critical auth logs (LOGIN / LOGOUT), send directly with keepalive:true so navigation NEVER drops the log!
  if (opts && opts.immediate) {
    try {
      const cleanBase = String(session.dataUrl || "").replace(/\/+$/, "");
      const token = await getAuthTokenForUrl(cleanBase, session.webApiKey || "");
      const putUrl = `${cleanBase}/${relPath}.json?auth=${encodeURIComponent(token)}`;
      const resp = await fetch(putUrl, {
        method: "PUT",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify(payloadToSend),
        keepalive: true
      });
      if (resp.ok) {
        emitLiveSignal(session, "activity_logs", `${session.sessionKey}/activity_logs`).catch(() => {});
        return true;
      }
    } catch (_) {}
  }

  const queueItem = {
    id: logId,
    dataUrl: session.dataUrl,
    webApiKey: session.webApiKey || "",
    nodeName: session.nodeName,
    sessionKey: session.sessionKey,
    path: relPath,
    payload: payloadToSend
  };

  const q = loadActivityQueue();
  q.push(queueItem);
  saveActivityQueue(q);

  return flushPendingWebActivityLogs(session);
}

let _flushingLogs = false;
let _flushPendingAgain = false;
export async function flushPendingWebActivityLogs(session = null) {
  if (_flushingLogs) {
    _flushPendingAgain = true;
    return true;
  }
  const queue = loadActivityQueue();
  if (queue.length === 0) return true;
  _flushingLogs = true;
  const remaining = [];
  let anySynced = false;
  let lastSessionMeta = session;
  try {
    for (const item of queue) {
      if (!item || !item.dataUrl || !item.path || !item.payload) continue;
      try {
        await rtdbPut(item.dataUrl, item.path, item.payload, item.webApiKey || "");
        anySynced = true;
        if (!lastSessionMeta && item.nodeName && item.sessionKey) {
          lastSessionMeta = {
            dataUrl: item.dataUrl,
            webApiKey: item.webApiKey || "",
            nodeName: item.nodeName,
            sessionKey: item.sessionKey
          };
        }
      } catch (_) {
        remaining.push(item);
      }
    }
    saveActivityQueue(remaining);
    if (anySynced && lastSessionMeta) {
      await emitLiveSignal(lastSessionMeta, "activity_logs", `${lastSessionMeta.sessionKey}/activity_logs`).catch(() => {});
    }
    return remaining.length === 0;
  } finally {
    _flushingLogs = false;
    if (_flushPendingAgain) {
      _flushPendingAgain = false;
      setTimeout(() => flushPendingWebActivityLogs(lastSessionMeta).catch(() => {}), 50);
    }
  }
}

// ==================== UNIFIED BRANDED PDF PRINT / DOWNLOAD ENGINE ====================
export function getWebPortalLink() {
  try {
    const loc = window.location;
    if (!loc || !loc.origin || loc.origin === "null") {
      return "https://itsmeramtheboss.github.io/vidyatrack/";
    }
    const dir = loc.pathname.replace(/\/[^\/]*$/, "/");
    return `${loc.origin}${dir}`;
  } catch (_) {
    return "https://itsmeramtheboss.github.io/vidyatrack/";
  }
}

export function openBrandedPrintDocument({
  session,
  title = "VidyaTrack रिपोर्ट",
  subtitle = "",
  metaItems = [],
  bodyHtml = "",
  landscape = false,
  orientation = "auto",
  activityLabel = "",
  extraCss = "",
  previewModal = false
} = {}) {
  const useLandscape = orientation === "landscape"
    ? true
    : orientation === "portrait"
      ? false
      : Boolean(landscape);
  const schoolName = session?.schoolName || "VidyaTrack School";
  const sessionName = session?.activeSessionName || "-";
  const schoolAddress = session?.schoolAddress || "";
  const schoolPhone = session?.schoolPhone || "";
  const schoolCode = session?.schoolCodeNumber || "";
  const webLink = getWebPortalLink();
  const printedAt = formatActivityDateTime(Date.now());
  const printedBy = session?.displayName || session?.username || "";

  const subInfoParts = [];
  if (schoolAddress) subInfoParts.push(schoolAddress);
  if (schoolCode) subInfoParts.push(`स्कूल कोड: ${schoolCode}`);
  if (schoolPhone) subInfoParts.push(`मोबाइल: ${schoolPhone}`);

  const metaChips = [
    `सत्र: ${sessionName}`,
    ...metaItems.filter(Boolean),
    printedBy ? `प्रिंट कर्ता: ${printedBy}` : "",
    `दिनांक: ${printedAt}`
  ].filter(Boolean);

  const docHtml = `<!DOCTYPE html>
<html lang="hi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(title)} — ${escapeHtml(schoolName)}</title>
  <style>
    @page {
      size: A4 ${useLandscape ? "landscape" : "portrait"};
      margin: 11mm 10mm 16mm 10mm;
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #0f172a;
      font-family: "Noto Sans Devanagari", "Segoe UI", system-ui, -apple-system, sans-serif;
      font-size: 12px;
      line-height: 1.42;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .pdf-header {
      border: 2px solid #1a4d8f;
      border-radius: 10px;
      padding: 10px 14px;
      margin-bottom: 12px;
      background: #f0f6ff;
      text-align: center;
    }
    .pdf-school-name {
      margin: 0;
      font-size: 19px;
      font-weight: 800;
      color: #0f2f5c;
      letter-spacing: 0.2px;
    }
    .pdf-school-sub {
      margin: 3px 0 0 0;
      font-size: 11.5px;
      color: #334155;
      font-weight: 600;
    }
    .pdf-doc-title {
      margin: 7px 0 2px 0;
      display: inline-block;
      background: #1a4d8f;
      color: #ffffff;
      padding: 3px 14px;
      border-radius: 999px;
      font-size: 13px;
      font-weight: 800;
    }
    .pdf-doc-subtitle {
      margin: 4px 0 0 0;
      font-size: 12px;
      font-weight: 700;
      color: #1e293b;
    }
    .pdf-meta-bar {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 6px 14px;
      margin-top: 7px;
      padding-top: 6px;
      border-top: 1px dashed #93c5fd;
      font-size: 11px;
      font-weight: 700;
      color: #1e293b;
    }
    .pdf-body {
      padding-bottom: 28px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 4px;
      font-size: 11.5px;
    }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; break-inside: avoid; }
    th, td {
      border: 1px solid #334155;
      padding: 5px 7px;
      text-align: left;
      color: #0f172a;
      vertical-align: middle;
    }
    th {
      background: #dbeafe;
      color: #0f2f5c;
      font-weight: 800;
    }
    tbody tr:nth-child(even) td {
      background: #f8fafc;
    }
    .num, .center { text-align: center; }
    .badge-pass { color: #166534; font-weight: 800; }
    .badge-fail { color: #b91c1c; font-weight: 800; }
    .badge-ab { color: #9a3412; font-weight: 800; }
    .pdf-sign-row {
      display: flex;
      justify-content: space-between;
      gap: 24px;
      margin-top: 76px;
      padding-top: 12px;
      font-size: 11.5px;
      font-weight: 700;
      color: #1e293b;
      page-break-inside: avoid;
      break-inside: avoid;
    }
    .pdf-sign-col {
      min-width: 160px;
      text-align: center;
      border-top: 1px solid #475569;
      padding-top: 4px;
    }
    .pdf-footer {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      border-top: 1.5px solid #1a4d8f;
      background: #ffffff;
      padding: 5px 4px 2px 4px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      font-size: 10px;
      color: #334155;
    }
    .pdf-footer-brand {
      font-weight: 800;
      color: #0f2f5c;
    }
    .pdf-footer-link {
      font-weight: 700;
      color: #1a4d8f;
      word-break: break-all;
      text-align: right;
    }
    .pdf-spacer-foot td {
      border: none !important;
      height: 18px;
      background: transparent !important;
    }
    ${extraCss}
  </style>
</head>
<body>
  <header class="pdf-header">
    <h1 class="pdf-school-name">${escapeHtml(schoolName)}</h1>
    ${subInfoParts.length ? `<div class="pdf-school-sub">${escapeHtml(subInfoParts.join("  •  "))}</div>` : ""}
    <div class="pdf-doc-title">${escapeHtml(title)}</div>
    ${subtitle ? `<div class="pdf-doc-subtitle">${escapeHtml(subtitle)}</div>` : ""}
    <div class="pdf-meta-bar">
      ${metaChips.map((m) => `<span>${escapeHtml(m)}</span>`).join("")}
    </div>
  </header>

  <section class="pdf-body">
    ${bodyHtml}
  </section>

  <footer class="pdf-footer">
    <span class="pdf-footer-brand">Created with Vidya Track</span>
    <span class="pdf-footer-link">🌐 ${escapeHtml(webLink)}</span>
  </footer>
</body>
</html>`;

  if (session) {
    logWebActivity(
      session,
      "PRINT_PDF",
      `${title} PDF प्रिंट/डाउनलोड किया गया`,
      activityLabel || subtitle || title
    ).catch(() => {});
  }

  if (previewModal) {
    const existingModal = document.getElementById("vtPdfPreviewModalOverlay");
    if (existingModal) existingModal.remove();
    const isEn = !isWebHindi();
    const overlay = document.createElement("div");
    overlay.id = "vtPdfPreviewModalOverlay";
    overlay.style.cssText = "position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,0.72);display:flex;align-items:center;justify-content:center;padding:12px;";
    overlay.innerHTML = `
      <div style="background:#ffffff;border-radius:16px;width:min(1080px,98vw);height:min(90vh,860px);display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,0.35);">
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;background:#123666;color:#ffffff;">
          <div style="font-weight:800;font-size:14.5px;min-width:0;flex:1 1 200px;">📄 ${escapeHtml(title)}${subtitle ? ` — ${escapeHtml(subtitle)}` : ""}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
            <button type="button" id="vtPreviewPrintBtn" style="border:none;border-radius:9px;padding:8px 13px;background:#16a34a;color:#ffffff;font-weight:800;font-size:12.5px;cursor:pointer;min-height:40px;">🖨️ ${isEn ? "Print / Save PDF" : "प्रिंट / PDF सेव"}</button>
            <button type="button" id="vtPreviewShareBtn" style="border:none;border-radius:9px;padding:8px 13px;background:#0284c7;color:#ffffff;font-weight:800;font-size:12.5px;cursor:pointer;min-height:40px;">📤 ${isEn ? "Share" : "शेयर करें"}</button>
            <button type="button" id="vtPreviewCloseBtn" style="border:1px solid rgba(255,255,255,0.45);border-radius:9px;padding:8px 12px;background:rgba(255,255,255,0.14);color:#ffffff;font-weight:800;font-size:12.5px;cursor:pointer;min-height:40px;">✕ ${isEn ? "Close" : "बंद करें"}</button>
          </div>
        </div>
        <iframe id="vtPreviewDocIframe" title="${escapeHtml(title)}" style="flex:1;width:100%;border:0;background:#e2e8f0;"></iframe>
      </div>
    `;
    document.body.appendChild(overlay);
    const pFrame = overlay.querySelector("#vtPreviewDocIframe");
    const pDoc = pFrame?.contentWindow?.document;
    if (pDoc) {
      pDoc.open();
      pDoc.write(docHtml);
      pDoc.close();
    }
    const closePreview = () => overlay.remove();
    overlay.querySelector("#vtPreviewCloseBtn")?.addEventListener("click", closePreview);
    overlay.addEventListener("click", (ev) => {
      if (ev.target === overlay) closePreview();
    });
    overlay.querySelector("#vtPreviewPrintBtn")?.addEventListener("click", () => {
      try {
        pFrame.contentWindow.focus();
        pFrame.contentWindow.print();
      } catch (_) {
        window.print();
      }
    });
    overlay.querySelector("#vtPreviewShareBtn")?.addEventListener("click", async () => {
      const safeName = `${String(title || "Exam_Matrix").replace(/[^a-zA-Z0-9\u0900-\u097F_-]+/g, "_").slice(0, 48)}.html`;
      try {
        const blob = new Blob([docHtml], { type: "text/html;charset=utf-8" });
        const file = new File([blob], safeName, { type: "text/html" });
        if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
          await navigator.share({
            title: `${title} — ${schoolName}`,
            text: subtitle || title,
            files: [file]
          });
          return;
        }
        if (navigator.share) {
          await navigator.share({
            title: `${title} — ${schoolName}`,
            text: `${title}${subtitle ? ` (${subtitle})` : ""} — ${schoolName}`
          });
          return;
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = safeName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        showToast(isEn ? "Document downloaded for sharing." : "दस्तावेज़ शेयर करने हेतु डाउनलोड हो गया।");
      } catch (err) {
        if (err?.name !== "AbortError") {
          showToast(isEn ? "Use Print -> Save as PDF to share." : "शेयर करने के लिए प्रिंट -> Save as PDF का उपयोग करें।");
        }
      }
    });
    return;
  }

  // Hidden iframe print — works reliably without popup-blocker issues on mobile & desktop
  const oldFrame = document.getElementById("vtBrandedPrintFrame");
  if (oldFrame) oldFrame.remove();
  const iframe = document.createElement("iframe");
  iframe.id = "vtBrandedPrintFrame";
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.visibility = "hidden";
  document.body.appendChild(iframe);

  const iDoc = iframe.contentWindow?.document;
  if (!iDoc) {
    showToast("प्रिंट प्रीव्यू नहीं खुल सका। कृपया ब्राउज़र सेटिंग जांचें।");
    return;
  }
  iDoc.open();
  iDoc.write(docHtml);
  iDoc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } catch (_) {
      window.print();
    }
  };
  setTimeout(triggerPrint, 280);
}

export function injectPrintBrandingForCurrentPage(session, pageTitle = "") {
  if (typeof document === "undefined" || !session) return;
  document.getElementById("vtPagePrintHeader")?.remove();
  document.getElementById("vtPagePrintFooter")?.remove();
  const webLink = getWebPortalLink();
  const subParts = [
    session.schoolAddress || "",
    session.schoolCodeNumber ? `कोड: ${session.schoolCodeNumber}` : "",
    session.schoolPhone ? `मोबाइल: ${session.schoolPhone}` : ""
  ].filter(Boolean);

  const topHtml = `
    <div id="vtPagePrintHeader" class="vt-print-only-header">
      <div class="vt-p-school">${escapeHtml(session.schoolName || "VidyaTrack School")}</div>
      ${subParts.length ? `<div class="vt-p-sub">${escapeHtml(subParts.join(" • "))}</div>` : ""}
      <div class="vt-p-meta">
        <span><strong>सत्र:</strong> ${escapeHtml(session.activeSessionName || "-")}</span>
        ${pageTitle ? `<span>• <strong>${escapeHtml(pageTitle)}</strong></span>` : ""}
        <span>• <strong>दिनांक:</strong> ${escapeHtml(formatActivityDateTime(Date.now()))}</span>
      </div>
    </div>
  `;
  const bottomHtml = `
    <div id="vtPagePrintFooter" class="vt-print-only-footer">
      <span class="vt-pf-left">Created with Vidya Track</span>
      <span class="vt-pf-right">🌐 ${escapeHtml(webLink)}</span>
    </div>
  `;
  const mainEl = document.querySelector("main.page-container") || document.body;
  mainEl.insertAdjacentHTML("afterbegin", topHtml);
  document.body.insertAdjacentHTML("beforeend", bottomHtml);
}

// Strict Android-parity Teacher Role & Class Teacher Scope Resolver
export function resolveTeacherScope(session, { teachers = [], classes = [], periods = [], assignments = [] } = {}) {
  const isTeacher = String(session?.role || "").toUpperCase() === "TEACHER";
  if (!isTeacher) {
    const allIds = new Set((classes || []).map((c) => Number(c.id)).filter((id) => id > 0));
    return {
      isTeacher: false,
      myTeacher: null,
      myTeacherId: 0,
      classTeacherClassIds: allIds,
      assignedClassIds: allIds,
      assignedSubjectIdsByClass: new Map(),
      canViewOrEditStudentProfile: () => true
    };
  }

  const sessMob10 = normalizeMobile10(session?.mobileNumber || session?.username);
  const sessUserLower = String(session?.username || "").trim().toLowerCase();
  const sessNameLower = String(session?.displayName || "").trim().toLowerCase();

  const myTeacher =
    (teachers || []).find((t) => Number(session?.teacherId) > 0 && Number(t.id) === Number(session.teacherId)) ||
    (teachers || []).find((t) => sessUserLower && String(t.employeeCode || "").trim().toLowerCase() === sessUserLower) ||
    (teachers || []).find((t) => sessMob10 && normalizeMobile10(t.mobileNumber || t.phone || "") === sessMob10) ||
    (teachers || []).find((t) => sessNameLower && String(t.fullName || t.name || "").trim().toLowerCase() === sessNameLower) ||
    null;

  const myTeacherId = Number(myTeacher?.id || session?.teacherId || 0);
  const classTeacherClassIds = new Set();
  const assignedClassIds = new Set();
  const assignedSubjectIdsByClass = new Map();

  const addAssignedSubject = (cid, sid) => {
    const cNum = Number(cid || 0);
    const sNum = Number(sid || 0);
    if (cNum <= 0) return;
    assignedClassIds.add(cNum);
    if (sNum > 0) {
      if (!assignedSubjectIdsByClass.has(cNum)) assignedSubjectIdsByClass.set(cNum, new Set());
      assignedSubjectIdsByClass.get(cNum).add(sNum);
    }
  };

  if (myTeacherId > 0) {
    (classes || []).forEach((c) => {
      const cid = Number(c.id || 0);
      if (cid <= 0) return;
      if (Number(c.classTeacherId) === myTeacherId || Number(myTeacher?.classTeacherOfClassId) === cid) {
        classTeacherClassIds.add(cid);
        assignedClassIds.add(cid);
      }
    });

    (periods || []).forEach((p) => {
      const isPrimary = Number(p.teacherId) === myTeacherId;
      const isSecond = Number(p.secondTeacherId) === myTeacherId;
      if (!isPrimary && !isSecond) return;
      if (p.classId) {
        addAssignedSubject(p.classId, isPrimary ? p.subjectId : (p.secondSubjectId || p.subjectId));
      }
      if (Number(p.mergedWithClassId) > 0) {
        addAssignedSubject(p.mergedWithClassId, isPrimary ? p.subjectId : (p.secondSubjectId || p.subjectId));
      }
    });

    (assignments || []).forEach((a) => {
      if (Number(a.teacherId) === myTeacherId && a.classId) {
        addAssignedSubject(a.classId, a.subjectId);
      }
    });
  }

  return {
    isTeacher: true,
    myTeacher,
    myTeacherId,
    classTeacherClassIds,
    assignedClassIds,
    assignedSubjectIdsByClass,
    canViewOrEditStudentProfile: (studentClassId) => classTeacherClassIds.has(Number(studentClassId))
  };
}

// ==================== LIVE TEACHER NOTIFICATIONS (Expiry + Seen Tracking) ====================
export function isNotificationExpired(notif, nowMs = Date.now()) {
  const exp = Number(notif?.expiresAtMs || 0);
  return exp > 0 && nowMs > exp;
}

export function formatNotifDateTime(ms) {
  if (!ms || Number(ms) <= 0) return "";
  try {
    return new Date(Number(ms)).toLocaleString("en-IN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    });
  } catch (_) {
    return new Date(Number(ms)).toISOString().slice(0, 16).replace("T", " ");
  }
}

export function getNotifCategoryMeta(cat) {
  switch (String(cat || "").toUpperCase()) {
    case "ATTENDANCE": return { label: "आज की हाजिरी", icon: "✅", href: "./attendance.html", badge: "badge-danger" };
    case "EXAM_MARKS": return { label: "परीक्षा अंक", icon: "📝", href: "./exams.html", badge: "badge-warn" };
    case "HOMEWORK": return { label: "गृहकार्य जांच", icon: "📚", href: "./homework.html", badge: "badge-primary" };
    case "SALARY_SLIP":
    case "SALARY": return { label: "सैलरी स्लिप", icon: "💰", href: "./teacherPortal.html", badge: "badge-success" };
    case "FEE_RECEIPT": return { label: "फीस रसीद", icon: "🧾", href: "./parentsPortal.html", badge: "badge-success" };
    default: return { label: "विशेष सूचना", icon: "📢", href: "./teacherPortal.html", badge: "badge-success" };
  }
}

export function normalizeSeenTeachersMap(rawSeen) {
  if (!rawSeen || typeof rawSeen !== "object") return {};
  const out = {};
  for (const [k, v] of Object.entries(rawSeen)) {
    if (!v || typeof v !== "object") continue;
    const tid = Number(v.teacherId || k || 0);
    const seenAtMs = Number(v.seenAtMs || 0);
    if (tid > 0 && seenAtMs > 0) {
      out[String(tid)] = {
        teacherId: tid,
        teacherName: String(v.teacherName || `अध्यापक #${tid}`).trim(),
        seenAtMs,
        seenAtDisplay: String(v.seenAtDisplay || formatNotifDateTime(seenAtMs)).trim()
      };
    }
  }
  return out;
}

export async function fetchTeacherLiveNotifications(session, forceRefresh = false) {
  if (!session) return [];
  const raw = await fetchSchoolEntity(session, "teacher_live_notifications", forceRefresh).catch(() => []);
  const arr = Array.isArray(raw) ? raw : normalizeFirebaseCollection(raw);
  return arr
    .filter((item) => item && typeof item === "object" && (item.id || item._fbKey) && (item.message || item.title))
    .map((item) => {
      const createdAtMs = Number(item.createdAtMs || 0) || Date.now();
      const expiryMinutes = Math.max(0, Number(item.expiryMinutes || 0));
      const expiresAtMs = Number(item.expiresAtMs || 0) || (expiryMinutes > 0 ? createdAtMs + expiryMinutes * 60000 : 0);
      return {
        ...item,
        id: String(item.id || item._fbKey),
        title: String(item.title || "आवश्यक सूचना").trim(),
        message: String(item.message || item.title || "").trim(),
        category: String(item.category || "CUSTOM_NOTICE").trim(),
        targetMode: String(item.targetMode || "ALL_TEACHERS").trim(),
        targetTeacherIds: Array.isArray(item.targetTeacherIds) ? item.targetTeacherIds.map((x) => Number(x)).filter((x) => x > 0) : [],
        targetTeacherNames: Array.isArray(item.targetTeacherNames) ? item.targetTeacherNames.map((x) => String(x)) : [],
        alertMode: String(item.alertMode || "RING_AND_VIBRATE").trim(),
        senderName: String(item.senderName || "").trim(),
        senderRole: String(item.senderRole || "STANDARD_USER").trim(),
        createdAtMs,
        createdAtDisplay: String(item.createdAtDisplay || formatNotifDateTime(createdAtMs)).trim(),
        expiryMinutes,
        expiresAtMs,
        seenByTeachers: normalizeSeenTeachersMap(item.seenByTeachers)
      };
    })
    .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
}

export async function sendTeacherLiveNotification(session, payload) {
  const now = Date.now();
  const id = `LNT_${now}_${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const expiryMinutes = Math.max(0, Number(payload.expiryMinutes || 0));
  const expiresAtMs = expiryMinutes > 0 ? now + expiryMinutes * 60000 : 0;
  const fullPayload = {
    id,
    title: String(payload.title || "आवश्यक सूचना").trim(),
    message: String(payload.message || "").trim(),
    category: String(payload.category || "CUSTOM_NOTICE").trim(),
    targetMode: String(payload.targetMode || "ALL_TEACHERS").trim(),
    targetTeacherIds: Array.isArray(payload.targetTeacherIds) ? payload.targetTeacherIds : [],
    targetTeacherNames: Array.isArray(payload.targetTeacherNames) ? payload.targetTeacherNames : [],
    examFilterMode: String(payload.examFilterMode || "").trim(),
    targetExamId: Number(payload.targetExamId || 0),
    targetExamName: String(payload.targetExamName || "").trim(),
    targetClassId: Number(payload.targetClassId || 0),
    targetSubjectId: Number(payload.targetSubjectId || 0),
    alertMode: String(payload.alertMode || "RING_AND_VIBRATE").trim(),
    senderName: String(session.displayName || session.username || "Web User").trim(),
    senderRole: String(session.role || "STANDARD_USER").trim(),
    senderUserId: 0,
    senderDeviceId: "vidyatrack_web",
    createdAtMs: now,
    createdAtDisplay: formatNotifDateTime(now),
    expiryMinutes,
    expiresAtMs,
    seenByTeachers: {}
  };
  await saveSchoolEntityItem(session, "teacher_live_notifications", id, fullPayload);
  logWebActivity(
    session,
    "SEND_LIVE_NOTIFICATION",
    `शिक्षक लाइव अलर्ट भेजा गया: ${fullPayload.title}`,
    `${fullPayload.category} | ${fullPayload.targetMode}`
  ).catch(() => {});
  return fullPayload;
}

export async function deleteTeacherLiveNotification(session, notifId) {
  const cleanId = String(notifId || "").trim();
  if (!cleanId) return;
  const path = resolveSchoolPath(session, `teacher_live_notifications/${cleanId}`);
  await rtdbPut(session.dataUrl, path, null, session.webApiKey);
  clearEntityCache(session, "teacher_live_notifications");
  await emitLiveSignal(session, "teacher_live_notifications", `${session.sessionKey}/teacher_live_notifications/${cleanId}`);
  logWebActivity(
    session,
    "DELETE_LIVE_NOTIFICATION",
    `शिक्षक लाइव अलर्ट हटाया गया (${cleanId})`,
    cleanId
  ).catch(() => {});
}

export async function markTeacherNotificationSeen(session, notifId, teacherId, teacherName) {
  const cleanId = String(notifId || "").trim();
  const tid = Number(teacherId || 0);
  if (!cleanId || tid <= 0) return null;
  const now = Date.now();
  const seenObj = {
    teacherId: tid,
    teacherName: String(teacherName || session.displayName || `अध्यापक #${tid}`).trim(),
    seenAtMs: now,
    seenAtDisplay: formatNotifDateTime(now)
  };
  const path = resolveSchoolPath(session, `teacher_live_notifications/${cleanId}/seenByTeachers/${tid}`);
  await rtdbPut(session.dataUrl, path, seenObj, session.webApiKey);
  clearEntityCache(session, "teacher_live_notifications");
  await emitLiveSignal(session, "teacher_live_notifications", `${session.sessionKey}/teacher_live_notifications/${cleanId}`);
  return seenObj;
}

export function filterActiveNotificationsForTeacher(list, teacherId, includeExpired = false) {
  const tid = Number(teacherId || 0);
  const now = Date.now();
  return (list || []).filter((n) => {
    if (!includeExpired && isNotificationExpired(n, now)) return false;
    if (String(n.targetMode || "").toUpperCase() === "ALL_TEACHERS") return true;
    return tid > 0 && Array.isArray(n.targetTeacherIds) && n.targetTeacherIds.some((x) => Number(x) === tid);
  });
}

function ackKeyForSession(session) {
  return `vt_live_notif_ack_${session?.nodeName || "S"}_${session?.sessionKey || "Y"}_${session?.teacherId || session?.username || "U"}`;
}

export function getAckedLiveNotifIds(session) {
  try {
    const raw = localStorage.getItem(ackKeyForSession(session));
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch (_) {
    return new Set();
  }
}

export function ackLiveNotifLocal(session, notifId) {
  try {
    const set = getAckedLiveNotifIds(session);
    set.add(String(notifId));
    localStorage.setItem(ackKeyForSession(session), JSON.stringify(Array.from(set).slice(-120)));
  } catch (_) {}
}

function dismissedTaskAlertKey(session) {
  return `vt_web_dismissed_alerts_v1_${session?.nodeName || "S"}_${session?.sessionKey || "Y"}_${session?.teacherId || session?.username || "U"}`;
}

export function getWebDismissedTaskAlerts(session) {
  try {
    const raw = localStorage.getItem(dismissedTaskAlertKey(session));
    const parsed = raw ? JSON.parse(raw) : [];
    const arr = Array.isArray(parsed) ? parsed.map(String) : [];
    return new Set(arr);
  } catch (_) {
    return new Set();
  }
}

export function dismissWebTaskAlert(session, alertKey) {
  const k = String(alertKey || "").trim();
  if (!k) return;
  try {
    const set = getWebDismissedTaskAlerts(session);
    set.add(k);
    localStorage.setItem(dismissedTaskAlertKey(session), JSON.stringify(Array.from(set).slice(-200)));
  } catch (_) {}
}

export function playWebNotificationAlert(alertMode = "RING_AND_VIBRATE") {
  const mode = String(alertMode || "RING_AND_VIBRATE").toUpperCase();
  if (mode === "SILENT") return;
  if ((mode === "RING_AND_VIBRATE" || mode === "VIBRATE_ONLY") && navigator.vibrate) {
    try { navigator.vibrate([260, 120, 260, 120, 320]); } catch (_) {}
  }
  if (mode === "RING_AND_VIBRATE" || mode === "RING_ONLY") {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const playTone = (freq, startOffset, dur) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + startOffset + 0.03);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffset + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + startOffset);
        osc.stop(ctx.currentTime + startOffset + dur + 0.02);
      };
      playTone(660, 0, 0.22);
      playTone(880, 0.25, 0.25);
      playTone(1046, 0.52, 0.35);
    } catch (_) {}
  }
}

function showTeacherIncomingLivePopup(session, notif, onCloseDone) {
  if (document.getElementById("vtLiveTeacherPopup")) return;
  const meta = getNotifCategoryMeta(notif.category);
  const tid = Number(session.teacherId || 0);
  if (tid > 0 && !notif.seenByTeachers?.[String(tid)]) {
    markTeacherNotificationSeen(session, notif.id, tid, session.displayName || session.username).catch(() => {});
  }
  playWebNotificationAlert(notif.alertMode);

  const expText = Number(notif.expiresAtMs || 0) > 0
    ? `⏰ वैधता समय: ${formatNotifDateTime(notif.expiresAtMs)} तक`
    : "⏰ वैधता: स्थायी (जब तक हटाया न जाए)";

  const actionHref = notif.targetClassId > 0
    ? `${meta.href}?classId=${encodeURIComponent(notif.targetClassId)}`
    : meta.href;

  const overlay = document.createElement("div");
  overlay.className = "vt-live-popup-overlay";
  overlay.id = "vtLiveTeacherPopup";
  // Intentionally non-dismissible on backdrop click (strict match with Android TeacherLiveNotificationPopupDialog!)
  overlay.innerHTML = `
    <div class="vt-live-popup-card" role="dialog" aria-modal="true">
      <div class="vt-live-popup-head">
        <div style="font-size:12px;font-weight:700;opacity:0.92;margin-bottom:4px;">
          🔔 लाइव शिक्षक अलर्ट • ${escapeHtml(meta.label)}
        </div>
        <h3 style="margin:0;font-size:18px;font-weight:800;color:#ffffff;">${meta.icon} ${escapeHtml(notif.title)}</h3>
      </div>
      <div style="padding:16px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;">
        <div style="font-size:15px;font-weight:600;color:var(--text);line-height:1.5;white-space:pre-wrap;">${escapeHtml(notif.message)}</div>
        <div style="background:var(--surface-alt);border:1px solid var(--border);border-radius:10px;padding:10px;font-size:12.5px;color:var(--text-muted);">
          <div><strong>भेजने वाले:</strong> ${escapeHtml(notif.senderName || "कार्यालय")} (${escapeHtml(notif.senderRole || "")})</div>
          <div style="margin-top:3px;"><strong>समय:</strong> ${escapeHtml(notif.createdAtDisplay || formatNotifDateTime(notif.createdAtMs))}</div>
          <div style="margin-top:3px;color:var(--primary-dark);font-weight:700;">${escapeHtml(expText)}</div>
        </div>
      </div>
      <div class="modal-footer" style="justify-content:space-between;">
        <a href="${actionHref}" id="vtLivePopupActionLink" class="btn btn-accent btn-sm">👉 ${escapeHtml(meta.label)} खोलें</a>
        <button type="button" id="vtLivePopupAckBtn" class="btn btn-primary btn-sm">✓ संदेश पढ़ा गया</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const finish = () => {
    ackLiveNotifLocal(session, notif.id);
    overlay.remove();
    if (onCloseDone) onCloseDone();
  };
  overlay.querySelector("#vtLivePopupAckBtn")?.addEventListener("click", finish);
  overlay.querySelector("#vtLivePopupActionLink")?.addEventListener("click", () => {
    ackLiveNotifLocal(session, notif.id);
  });
}

export function startTeacherLiveNotificationWatcher(session) {
  if (!session || session.role !== "TEACHER") return;
  let running = false;
  const checkNow = async () => {
    if (running || document.getElementById("vtLiveTeacherPopup") || isMandatoryPasswordChangeActive(session)) return;
    running = true;
    try {
      const list = await fetchTeacherLiveNotifications(session, true);
      const tid = Number(session.teacherId || 0);
      const active = filterActiveNotificationsForTeacher(list, tid, false);
      const acked = getAckedLiveNotifIds(session);
      const maxAgeMs = 7 * 24 * 60 * 60 * 1000;
      const now = Date.now();
      const pending = active.filter((n) => !acked.has(n.id) && now - Number(n.createdAtMs || 0) <= maxAgeMs);
      if (pending.length > 0) {
        showTeacherIncomingLivePopup(session, pending[0], () => {
          setTimeout(checkNow, 400);
        });
      }
    } catch (_) {
    } finally {
      running = false;
    }
  };
  setTimeout(checkNow, 900);
  setInterval(checkNow, 20000);
}

// =====================================================================
// Parent Live Notifications (Fee Receipt Issued -> Concerned Parents)
// Exact Android ParentLiveNotificationManager.kt RTDB Parity
// =====================================================================
function normalizeMobile10Core(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

export async function fetchParentLiveNotifications(session, forceRefresh = false) {
  if (!session) return [];
  const raw = await fetchSchoolEntity(session, "parent_live_notifications", forceRefresh).catch(() => []);
  const arr = Array.isArray(raw) ? raw : normalizeFirebaseCollection(raw);
  return arr
    .filter((item) => item && typeof item === "object" && (item.id || item._fbKey) && (item.message || item.title))
    .map((item) => {
      const createdAtMs = Number(item.createdAtMs || 0) || Date.now();
      const expiryMinutes = Math.max(0, Number(item.expiryMinutes || 0));
      const expiresAtMs = Number(item.expiresAtMs || 0) || (expiryMinutes > 0 ? createdAtMs + expiryMinutes * 60000 : 0);
      const mobiles = Array.isArray(item.parentMobiles)
        ? item.parentMobiles.map((m) => normalizeMobile10Core(m)).filter(Boolean)
        : [];
      return {
        ...item,
        id: String(item.id || item._fbKey),
        title: String(item.title || "अभिभावक सूचना").trim(),
        message: String(item.message || item.title || "").trim(),
        category: String(item.category || "FEE_RECEIPT").trim(),
        studentId: Number(item.studentId || 0),
        studentName: String(item.studentName || "").trim(),
        classId: Number(item.classId || 0),
        className: String(item.className || "").trim(),
        parentMobiles: mobiles,
        receiptNo: String(item.receiptNo || "").trim(),
        amountPaid: Number(item.amountPaid || 0),
        paymentDate: String(item.paymentDate || "").trim(),
        paymentMode: String(item.paymentMode || "").trim(),
        alertMode: String(item.alertMode || "RING_AND_VIBRATE").trim(),
        senderName: String(item.senderName || "").trim(),
        senderRole: String(item.senderRole || "STANDARD_USER").trim(),
        createdAtMs,
        createdAtDisplay: String(item.createdAtDisplay || formatNotifDateTime(createdAtMs)).trim(),
        expiryMinutes,
        expiresAtMs,
        seenByParents: item.seenByParents && typeof item.seenByParents === "object" ? item.seenByParents : {}
      };
    })
    .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
}

export async function sendParentLiveNotification(session, payload) {
  const now = Date.now();
  const id = `pn_${now}_${Math.random().toString(36).slice(2, 10)}`;
  const expiryMinutes = Math.max(0, Number(payload.expiryMinutes || 0));
  const expiresAtMs = expiryMinutes > 0 ? now + expiryMinutes * 60000 : 0;
  const cleanMobiles = Array.from(
    new Set((Array.isArray(payload.parentMobiles) ? payload.parentMobiles : []).map(normalizeMobile10Core).filter(Boolean))
  );
  const fullPayload = {
    id,
    title: String(payload.title || "🧾 फीस रसीद जारी हुई").trim(),
    message: String(payload.message || "").trim(),
    category: String(payload.category || "FEE_RECEIPT").trim(),
    studentId: Number(payload.studentId || 0),
    studentName: String(payload.studentName || "").trim(),
    classId: Number(payload.classId || 0),
    className: String(payload.className || "").trim(),
    parentMobiles: cleanMobiles,
    receiptNo: String(payload.receiptNo || "").trim(),
    amountPaid: Number(payload.amountPaid || 0),
    paymentDate: String(payload.paymentDate || "").trim(),
    paymentMode: String(payload.paymentMode || "").trim(),
    alertMode: String(payload.alertMode || "RING_AND_VIBRATE").trim(),
    senderName: String(payload.senderName || session.displayName || session.username || "विद्यालय कार्यालय").trim(),
    senderRole: String(session.role || "STANDARD_USER").trim(),
    senderDeviceId: "vidyatrack_web",
    createdAtMs: now,
    createdAtDisplay: formatNotifDateTime(now),
    expiryMinutes,
    expiresAtMs
  };
  await saveSchoolEntityItem(session, "parent_live_notifications", id, fullPayload);
  return fullPayload;
}

export async function markParentNotificationSeen(session, notifId, parentMobile, parentName) {
  const cleanId = String(notifId || "").trim();
  const pKey = normalizeMobile10Core(parentMobile) || String(parentMobile || session?.username || "parent").replace(/[^a-zA-Z0-9_-]/g, "_");
  if (!cleanId || !pKey) return null;
  const now = Date.now();
  const seenObj = {
    parentKey: pKey,
    parentName: String(parentName || session?.displayName || pKey).trim(),
    seenAtMs: now,
    seenAtDisplay: formatNotifDateTime(now)
  };
  const path = resolveSchoolPath(session, `parent_live_notifications/${cleanId}/seenByParents/${pKey}`);
  await rtdbPut(session.dataUrl, path, seenObj, session.webApiKey);
  clearEntityCache(session, "parent_live_notifications");
  await emitLiveSignal(session, "parent_live_notifications", `${session.sessionKey}/parent_live_notifications/${cleanId}`);
  return seenObj;
}

export function filterActiveNotificationsForParent(list, matchedStudentIds = [], parentMobile = "", includeExpired = false) {
  const idSet = new Set((matchedStudentIds || []).map((x) => Number(x)).filter((x) => x > 0));
  const mob10 = normalizeMobile10Core(parentMobile);
  const now = Date.now();
  return (list || []).filter((n) => {
    if (!includeExpired && isNotificationExpired(n, now)) return false;
    if (Number(n.studentId || 0) > 0 && idSet.has(Number(n.studentId))) return true;
    if (mob10 && Array.isArray(n.parentMobiles) && n.parentMobiles.some((m) => normalizeMobile10Core(m) === mob10)) {
      return true;
    }
    return false;
  });
}

function showParentIncomingLivePopup(session, notif, onCloseDone) {
  if (document.getElementById("vtLiveParentPopup")) return;
  const pMob = session.mobileNumber || session.username || "";
  const pKey = normalizeMobile10Core(pMob) || String(pMob);
  if (pKey && !notif.seenByParents?.[pKey]) {
    markParentNotificationSeen(session, notif.id, pMob, session.displayName || pMob).catch(() => {});
  }
  playWebNotificationAlert(notif.alertMode || "RING_AND_VIBRATE");

  const overlay = document.createElement("div");
  overlay.className = "vt-live-popup-overlay";
  overlay.id = "vtLiveParentPopup";
  overlay.innerHTML = `
    <div class="vt-live-popup-card" role="dialog" aria-modal="true" style="border:2px solid #166534;">
      <div class="vt-live-popup-head" style="background:linear-gradient(135deg,#166534,#15803d);">
        <div style="font-size:12px;font-weight:700;opacity:0.94;margin-bottom:4px;">
          🧾 अभिभावक लाइव सूचना • फीस रसीद
        </div>
        <h3 style="margin:0;font-size:18px;font-weight:800;color:#ffffff;">${escapeHtml(notif.title)}</h3>
      </div>
      <div style="padding:16px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;">
        <div style="font-size:15px;font-weight:600;color:var(--text);line-height:1.5;white-space:pre-wrap;">${escapeHtml(notif.message)}</div>
        <div style="background:var(--surface-alt);border:1px solid var(--border);border-radius:10px;padding:10px;font-size:12.5px;color:var(--text-muted);">
          ${notif.studentName ? `<div><strong>विद्यार्थी:</strong> ${escapeHtml(notif.studentName)}${notif.className ? ` (${escapeHtml(notif.className)})` : ""}</div>` : ""}
          ${notif.receiptNo ? `<div style="margin-top:3px;color:#166534;font-weight:700;">रसीद नं.: #${escapeHtml(notif.receiptNo)} • राशि: ₹${Math.round(Number(notif.amountPaid || 0)).toLocaleString("en-IN")}</div>` : ""}
          <div style="margin-top:3px;"><strong>प्रेषक:</strong> ${escapeHtml(notif.senderName || "विद्यालय कार्यालय")} • ${escapeHtml(notif.createdAtDisplay || formatNotifDateTime(notif.createdAtMs))}</div>
        </div>
      </div>
      <div class="modal-footer" style="justify-content:space-between;">
        <a href="./parentsPortal.html#fees" id="vtLiveParentOpenFees" class="btn btn-accent btn-sm">🧾 फीस रसीद देखें →</a>
        <button type="button" id="vtLiveParentAckBtn" class="btn btn-primary btn-sm">✓ ठीक है</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const finish = () => {
    ackLiveNotifLocal(session, notif.id);
    overlay.remove();
    if (onCloseDone) onCloseDone();
  };
  overlay.querySelector("#vtLiveParentAckBtn")?.addEventListener("click", finish);
  overlay.querySelector("#vtLiveParentOpenFees")?.addEventListener("click", () => {
    ackLiveNotifLocal(session, notif.id);
    overlay.remove();
  });
}

export function startParentLiveNotificationWatcher(session) {
  if (!session || session.role !== "PARENTS") return;
  let running = false;
  const checkNow = async () => {
    if (running || document.getElementById("vtLiveParentPopup") || isMandatoryPasswordChangeActive(session)) return;
    running = true;
    try {
      const [list, students] = await Promise.all([
        fetchParentLiveNotifications(session, true),
        fetchSchoolEntity(session, "students", false).catch(() => [])
      ]);
      const pMob = normalizeMobile10Core(session.mobileNumber || session.username);
      const cleanUser = String(session.username || "").trim().toLowerCase();
      const matchedIds = (students || [])
        .filter((s) => {
          const fm = normalizeMobile10Core(s.fatherMobile);
          const mm = normalizeMobile10Core(s.motherMobile);
          const gm = normalizeMobile10Core(s.guardianMobile);
          const sr = String(s.admissionNo || s.srNumber || "").trim().toLowerCase();
          return (pMob && (fm === pMob || mm === pMob || gm === pMob)) || (sr && sr === cleanUser);
        })
        .map((s) => Number(s.id));
      const active = filterActiveNotificationsForParent(list, matchedIds, pMob, false);
      const acked = getAckedLiveNotifIds(session);
      const maxAgeMs = 14 * 24 * 60 * 60 * 1000;
      const now = Date.now();
      const pending = active.filter((n) => !acked.has(n.id) && now - Number(n.createdAtMs || 0) <= maxAgeMs);
      if (pending.length > 0) {
        showParentIncomingLivePopup(session, pending[0], () => {
          setTimeout(checkNow, 400);
        });
      }
    } catch (_) {
    } finally {
      running = false;
    }
  };
  setTimeout(checkNow, 1100);
  setInterval(checkNow, 22000);
}

// =====================================================================
// Recycle Bin Cloud Helpers (Exact Android FirebaseSchoolDataSync.kt Parity)
// =====================================================================
export async function fetchRecycleBinItems(session, forceRefresh = false) {
  if (!session) return [];
  const raw = await fetchSchoolEntity(session, "recycle_bin", forceRefresh).catch(() => []);
  const arr = Array.isArray(raw) ? raw : normalizeFirebaseCollection(raw);
  const now = Date.now();
  const cutoff30d = now - 30 * 24 * 60 * 60 * 1000;
  return arr
    .filter((item) => item && typeof item === "object" && (Number(item.id || 0) > 0 || item._fbKey))
    .map((item) => ({
      ...item,
      id: Number(item.id || item._fbKey || 0),
      itemType: String(item.itemType || "").trim().toUpperCase(),
      originalId: Number(item.originalId || 0),
      title: String(item.title || "").trim(),
      subtitle: String(item.subtitle || "").trim(),
      deletedAt: String(item.deletedAt || "").trim(),
      deletedTimestamp: Number(item.deletedTimestamp || now),
      itemDataJson: String(item.itemDataJson || "{}")
    }))
    .filter((item) => {
      const isLog = ["LOG", "TEACHER_LOG", "CERTIFICATE_LOG"].includes(item.itemType);
      return isLog || item.deletedTimestamp >= cutoff30d;
    })
    .sort((a, b) => Number(b.deletedTimestamp || 0) - Number(a.deletedTimestamp || 0));
}

export async function moveFeePaymentToRecycleBinWeb(session, payment, studentName = "") {
  if (!session || !payment) throw new Error("अमान्य रसीद डेटा");
  const existingRb = await fetchRecycleBinItems(session, true).catch(() => []);
  const rbId = await allocateNextEntityId(session, "recycle_bin", existingRb);
  const now = Date.now();
  const paymentKey = String(payment._fbKey || payment.id);
  const feeDataObj = {
    id: Number(payment.id || 0),
    receiptNo: String(payment.receiptNo || payment.receiptNumber || ""),
    studentId: Number(payment.studentId || 0),
    classId: Number(payment.classId || 0),
    sessionId: Number(payment.sessionId || session.activeSessionId || 1),
    paymentDate: String(payment.paymentDate || ""),
    amountPaid: Number(payment.amountPaid ?? payment.amount ?? payment.paidAmount ?? 0),
    paymentMode: String(payment.paymentMode || "CASH"),
    upiProvider: String(payment.upiProvider || ""),
    transactionId: String(payment.transactionId || ""),
    transactionDateTime: String(payment.transactionDateTime || ""),
    discount: Number(payment.discount || 0),
    fine: Number(payment.fine || 0),
    remarks: String(payment.remarks || ""),
    collectedBy: String(payment.collectedBy || "Accounts")
  };
  const rbItem = {
    id: rbId,
    currentSessionId: Number(session.activeSessionId || 1),
    itemType: "FEE_PAYMENT",
    originalId: Number(payment.id || 0),
    title: `फीस रसीद #${feeDataObj.receiptNo} - ₹${Math.round(feeDataObj.amountPaid)}`,
    subtitle: `${studentName ? `${studentName} • ` : ""}दिनांक: ${feeDataObj.paymentDate} • ${feeDataObj.paymentMode}`,
    deletedAt: formatNotifDateTime(now),
    deletedTimestamp: now,
    itemDataJson: JSON.stringify(feeDataObj),
    updatedAt: now
  };
  await saveSchoolEntityItem(session, "recycle_bin", String(rbId), rbItem);
  const delPath = resolveSchoolPath(session, `fee_payments/${paymentKey}`);
  await rtdbPut(session.dataUrl, delPath, null, session.webApiKey);
  clearEntityCache(session, "fee_payments");
  await emitLiveSignal(session, "fee_payments", `${session.sessionKey}/fee_payments/${paymentKey}`);
  logWebActivity(
    session,
    "DELETE_FEE",
    `फीस रसीद #${feeDataObj.receiptNo} रीसाइकिल बिन में भेजी गई`,
    `${studentName || feeDataObj.studentId} | ₹${Math.round(feeDataObj.amountPaid)}`
  ).catch(() => {});
  return rbItem;
}

export async function moveSalaryPaymentToRecycleBinWeb(session, salary, teacherName = "") {
  if (!session || !salary) throw new Error("अमान्य सैलरी स्लिप डेटा");
  const existingRb = await fetchRecycleBinItems(session, true).catch(() => []);
  const rbId = await allocateNextEntityId(session, "recycle_bin", existingRb);
  const now = Date.now();
  const salKey = String(salary._fbKey || salary.id);
  const salDataObj = {
    id: Number(salary.id || 0),
    slipNo: String(salary.slipNo || ""),
    teacherId: Number(salary.teacherId || 0),
    monthYear: String(salary.monthYear || salary.salaryMonth || ""),
    paymentDate: String(salary.paymentDate || ""),
    basicSalary: Number(salary.basicSalary || 0),
    bonus: Number(salary.bonus || 0),
    increment: Number(salary.increment || 0),
    extraAllowance: Number(salary.extraAllowance || 0),
    deduction: Number(salary.deduction || 0),
    leaveDeduction: Number(salary.leaveDeduction || 0),
    loanDeduction: Number(salary.loanDeduction || 0),
    netPaid: Number(salary.netPaid ?? salary.amountPaid ?? salary.amount ?? 0),
    paymentMode: String(salary.paymentMode || "BANK_TRANSFER"),
    upiProvider: String(salary.upiProvider || ""),
    transactionId: String(salary.transactionId || ""),
    transactionDateTime: String(salary.transactionDateTime || ""),
    remarks: String(salary.remarks || "")
  };
  const rbItem = {
    id: rbId,
    currentSessionId: Number(session.activeSessionId || 1),
    itemType: "SALARY_PAYMENT",
    originalId: Number(salary.id || 0),
    title: `सैलरी स्लिप #${salDataObj.slipNo} - ₹${Math.round(salDataObj.netPaid)}`,
    subtitle: `${teacherName ? `${teacherName} • ` : ""}${salDataObj.monthYear} (${salDataObj.paymentDate})`,
    deletedAt: formatNotifDateTime(now),
    deletedTimestamp: now,
    itemDataJson: JSON.stringify(salDataObj),
    updatedAt: now
  };
  await saveSchoolEntityItem(session, "recycle_bin", String(rbId), rbItem);
  const delPath = resolveSchoolPath(session, `salary_payments/${salKey}`);
  await rtdbPut(session.dataUrl, delPath, null, session.webApiKey);
  clearEntityCache(session, "salary_payments");
  await emitLiveSignal(session, "salaries", `${session.sessionKey}/salary_payments/${salKey}`);
  logWebActivity(
    session,
    "DELETE_SALARY",
    `सैलरी स्लिप #${salDataObj.slipNo} रीसाइकिल बिन में भेजी गई`,
    `${teacherName || salDataObj.teacherId} | ₹${Math.round(salDataObj.netPaid)}`
  ).catch(() => {});
  return rbItem;
}

export async function restoreRecycleBinItemWeb(session, rbItem) {
  if (!session || !rbItem) throw new Error("अमान्य रीसाइकिल बिन आइटम");
  const parsed = JSON.parse(rbItem.itemDataJson || "{}");
  const type = String(rbItem.itemType || "").toUpperCase();
  const now = Date.now();
  const activeSessId = Number(session.activeSessionId || 1);

  if (type === "FEE_PAYMENT") {
    const existingFees = await fetchSchoolEntity(session, "fee_payments", true).catch(() => []);
    const restoredId = Number(parsed.id || 0) > 0 && !existingFees.some((f) => Number(f.id) === Number(parsed.id))
      ? Number(parsed.id)
      : await allocateNextEntityId(session, "fee_payments", existingFees);
    const feePayload = {
      id: restoredId,
      receiptNo: String(parsed.receiptNo || `REC-${restoredId}`),
      studentId: Number(parsed.studentId || 0),
      classId: Number(parsed.classId || 1),
      sessionId: Number(parsed.sessionId || activeSessId),
      currentSessionId: Number(parsed.sessionId || activeSessId),
      paymentDate: String(parsed.paymentDate || ""),
      amountPaid: Number(parsed.amountPaid || 0),
      paymentMode: String(parsed.paymentMode || "CASH"),
      upiProvider: String(parsed.upiProvider || ""),
      transactionId: String(parsed.transactionId || ""),
      transactionDateTime: String(parsed.transactionDateTime || ""),
      discount: Number(parsed.discount || 0),
      fine: Number(parsed.fine || 0),
      remarks: String(parsed.remarks || ""),
      collectedBy: String(parsed.collectedBy || "Accounts"),
      updatedAt: now
    };
    await saveSchoolEntityItem(session, "fee_payments", String(restoredId), feePayload);
  } else if (type === "SALARY_PAYMENT") {
    const existingSals = await fetchSchoolEntity(session, "salary_payments", true).catch(() => []);
    const restoredId = Number(parsed.id || 0) > 0 && !existingSals.some((s) => Number(s.id) === Number(parsed.id))
      ? Number(parsed.id)
      : await allocateNextEntityId(session, "salary_payments", existingSals);
    const salPayload = {
      id: restoredId,
      currentSessionId: activeSessId,
      slipNo: String(parsed.slipNo || `SLIP-${restoredId}`),
      teacherId: Number(parsed.teacherId || 0),
      monthYear: String(parsed.monthYear || ""),
      paymentDate: String(parsed.paymentDate || ""),
      basicSalary: Number(parsed.basicSalary || 0),
      bonus: Number(parsed.bonus || 0),
      increment: Number(parsed.increment || 0),
      extraAllowance: Number(parsed.extraAllowance || 0),
      deduction: Number(parsed.deduction || 0),
      leaveDeduction: Number(parsed.leaveDeduction || 0),
      loanDeduction: Number(parsed.loanDeduction || 0),
      netPaid: Number(parsed.netPaid || 0),
      paymentMode: String(parsed.paymentMode || "BANK_TRANSFER"),
      upiProvider: String(parsed.upiProvider || ""),
      transactionId: String(parsed.transactionId || ""),
      transactionDateTime: String(parsed.transactionDateTime || ""),
      remarks: String(parsed.remarks || ""),
      updatedAt: now
    };
    await saveSchoolEntityItem(session, "salary_payments", String(restoredId), salPayload);
  } else {
    throw new Error("यह प्रकार वेब से रिस्टोर करने हेतु समर्थित नहीं है");
  }

  const rbKey = String(rbItem._fbKey || rbItem.id);
  const rbPath = resolveSchoolPath(session, `recycle_bin/${rbKey}`);
  await rtdbPut(session.dataUrl, rbPath, null, session.webApiKey);
  clearEntityCache(session, "recycle_bin");
  await emitLiveSignal(session, "recycle_bin", `${session.sessionKey}/recycle_bin/${rbKey}`);
  logWebActivity(
    session,
    "RESTORE_RECYCLE_BIN",
    `रीसाइकिल बिन से रिस्टोर किया गया: ${rbItem.title}`,
    `${type} | ID: ${rbKey}`
  ).catch(() => {});
  return true;
}

export async function permanentlyDeleteRecycleBinItemWeb(session, rbItem) {
  if (!session || !rbItem) return;
  const rbKey = String(rbItem._fbKey || rbItem.id);
  const rbPath = resolveSchoolPath(session, `recycle_bin/${rbKey}`);
  await rtdbPut(session.dataUrl, rbPath, null, session.webApiKey);
  clearEntityCache(session, "recycle_bin");
  await emitLiveSignal(session, "recycle_bin", `${session.sessionKey}/recycle_bin/${rbKey}`);
}

// =====================================================================
// Branded Fee Receipt & Salary Slip PDF Print + Share Helpers
// =====================================================================
export function formatPaymentModeHi(mode, upiProvider = "") {
  const m = String(mode || "CASH").toUpperCase();
  if (m === "CASH") return "नकद (Cash)";
  if (m === "UPI") return upiProvider ? `UPI (${upiProvider})` : "UPI ऑनलाइन";
  if (m === "BANK_TRANSFER" || m === "BANK") return "बैंक ट्रांसफर";
  if (m === "CHEQUE") return "चेक (Cheque)";
  return m;
}

export function openFeeReceiptPdfWeb({ session, student, schoolClass, payment, breakdown = null }) {
  const receiptNo = String(payment.receiptNo || payment.receiptNumber || payment.id || "-");
  const amt = Number(payment.amountPaid ?? payment.amount ?? payment.paidAmount ?? 0);
  const clsName = schoolClass ? (schoolClass.className || schoolClass.name || "") : "";
  const modeStr = formatPaymentModeHi(payment.paymentMode, payment.upiProvider);
  const totalFee = breakdown ? Number(breakdown.totalSessionFee || 0) : 0;
  const dueBefore = breakdown ? Number(breakdown.dueBeforeThis || 0) : 0;
  const balanceAfter = breakdown ? Number(breakdown.balanceAfterThis || 0) : 0;
  const priorPaid = breakdown ? Number(breakdown.priorPaidBeforeThis || 0) : 0;

  const bodyHtml = `
    <div style="border:2px solid #1e3a8a;border-radius:12px;padding:16px;background:#ffffff;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #dbeafe;padding-bottom:10px;margin-bottom:12px;">
        <div>
          <div style="font-size:16px;font-weight:800;color:#1e3a8a;">फीस रसीद / FEE RECEIPT</div>
          <div style="font-size:12px;color:#475569;">रसीद संख्या (Receipt No.): <strong>#${escapeHtml(receiptNo)}</strong></div>
        </div>
        <div style="text-align:right;font-size:12px;">
          <div><strong>भुगतान दिनांक:</strong> ${escapeHtml(payment.paymentDate || "-")}</div>
          <div><strong>माध्यम:</strong> ${escapeHtml(modeStr)}</div>
          ${payment.transactionId ? `<div><strong>UTR / Txn ID:</strong> ${escapeHtml(payment.transactionId)}</div>` : ""}
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-bottom:14px;font-size:12.5px;">
        <tbody>
          <tr>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;background:#f8fafc;width:24%;font-weight:700;">विद्यार्थी का नाम</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;font-weight:800;">${escapeHtml(student?.fullName || student?.name || `Student #${payment.studentId}`)}</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;background:#f8fafc;width:20%;font-weight:700;">कक्षा</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;font-weight:700;">${escapeHtml(clsName || "-")}</td>
          </tr>
          <tr>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">पिता का नाम</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;">${escapeHtml(student?.fatherName || "-")}</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">SR / रोल नं.</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;">${escapeHtml(student?.admissionNo || "-")} / ${escapeHtml(student?.rollNo || "-")}</td>
          </tr>
          <tr>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">मोबाइल नंबर</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;">${escapeHtml(student?.fatherMobile || student?.motherMobile || "-")}</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">प्राप्तकर्ता</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;">${escapeHtml(payment.collectedBy || "Accounts Officer")}</td>
          </tr>
        </tbody>
      </table>

      <table style="width:100%;border-collapse:collapse;margin-bottom:14px;font-size:13px;">
        <thead>
          <tr style="background:#1e3a8a;color:#ffffff;">
            <th style="padding:8px 10px;text-align:left;border:1px solid #1e3a8a;">विवरण (Particulars)</th>
            <th style="padding:8px 10px;text-align:right;border:1px solid #1e3a8a;width:160px;">राशि (₹)</th>
          </tr>
        </thead>
        <tbody>
          ${breakdown ? `
            <tr><td style="padding:7px 10px;border:1px solid #cbd5e1;">वार्षिक कक्षा फीस (Base Class Fee)</td><td style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">₹ ${Math.round(Number(breakdown.baseClassFee || 0)).toLocaleString("en-IN")}</td></tr>
            ${Number(breakdown.busAnnualFee || 0) > 0 ? `<tr><td style="padding:7px 10px;border:1px solid #cbd5e1;">बस शुल्क (${escapeHtml(breakdown.busRouteName || "Bus")})</td><td style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">₹ ${Math.round(Number(breakdown.busAnnualFee)).toLocaleString("en-IN")}</td></tr>` : ""}
            ${Number(breakdown.totalExamFee || 0) > 0 ? `<tr><td style="padding:7px 10px;border:1px solid #cbd5e1;">परीक्षा शुल्क (Exam Fee)</td><td style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">₹ ${Math.round(Number(breakdown.totalExamFee)).toLocaleString("en-IN")}</td></tr>` : ""}
            ${Number(breakdown.previousDues || 0) > 0 ? `<tr><td style="padding:7px 10px;border:1px solid #cbd5e1;">पिछला बकाया (Previous Dues)</td><td style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">₹ ${Math.round(Number(breakdown.previousDues)).toLocaleString("en-IN")}</td></tr>` : ""}
            <tr style="background:#f8fafc;font-weight:700;"><td style="padding:7px 10px;border:1px solid #cbd5e1;">कुल सत्र फीस (Total Session Fee)</td><td style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">₹ ${Math.round(totalFee).toLocaleString("en-IN")}</td></tr>
            <tr><td style="padding:7px 10px;border:1px solid #cbd5e1;">इस रसीद से पूर्व जमा (Prior Paid)</td><td style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">₹ ${Math.round(priorPaid).toLocaleString("en-IN")}</td></tr>
            <tr><td style="padding:7px 10px;border:1px solid #cbd5e1;">रसीद पूर्व देय (Due Before This Receipt)</td><td style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">₹ ${Math.round(dueBefore).toLocaleString("en-IN")}</td></tr>
          ` : ""}
          <tr style="background:#dcfce7;font-weight:800;font-size:15px;color:#14532d;">
            <td style="padding:10px;border:1px solid #86efac;">वर्तमान जमा राशि (Amount Paid Now)</td>
            <td style="padding:10px;border:1px solid #86efac;text-align:right;">₹ ${amt.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          ${breakdown ? `
            <tr style="background:${balanceAfter > 0 ? "#fef2f2" : "#f0fdf4"};font-weight:800;color:${balanceAfter > 0 ? "#b91c1c" : "#15803d"};">
              <td style="padding:8px 10px;border:1px solid #cbd5e1;">भुगतान के बाद शेष बकाया (Balance After Payment)</td>
              <td style="padding:8px 10px;border:1px solid #cbd5e1;text-align:right;">₹ ${Math.round(balanceAfter).toLocaleString("en-IN")}</td>
            </tr>
          ` : ""}
        </tbody>
      </table>

      ${payment.remarks ? `<div style="padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:12px;margin-bottom:14px;"><strong>टिप्पणी (Remarks):</strong> ${escapeHtml(payment.remarks)}</div>` : ""}

      <div style="display:flex;justify-content:space-between;margin-top:26px;padding-top:10px;font-size:12px;">
        <div>अभिभावक हस्ताक्षर</div>
        <div style="text-align:right;"><strong>प्राधिकृत हस्ताक्षर / मोहर</strong><br/>${escapeHtml(session?.schoolName || "")}</div>
      </div>
    </div>
  `;

  openBrandedPrintDocument({
    session,
    title: `फीस रसीद #${receiptNo}`,
    subtitle: `${student?.fullName || ""} ${clsName ? `(${clsName})` : ""}`.trim(),
    metaItems: [`रसीद नं.: #${receiptNo}`, `दिनांक: ${payment.paymentDate || "-"}`],
    bodyHtml,
    orientation: "portrait",
    activityLabel: `फीस रसीद PDF #${receiptNo}`
  });
}

export async function shareFeeReceiptSummaryWeb({ session, student, schoolClass, payment, breakdown = null }) {
  const receiptNo = String(payment.receiptNo || payment.receiptNumber || payment.id || "-");
  const amt = Math.round(Number(payment.amountPaid ?? payment.amount ?? payment.paidAmount ?? 0));
  const clsName = schoolClass ? (schoolClass.className || schoolClass.name || "") : "";
  const modeStr = formatPaymentModeHi(payment.paymentMode, payment.upiProvider);
  const lines = [
    `🏫 *${session?.schoolName || "VidyaTrack School"}*`,
    `🧾 *फीस रसीद (Fee Receipt) #${receiptNo}*`,
    `🎓 विद्यार्थी: ${student?.fullName || "-"}${clsName ? ` (${clsName})` : ""}`,
    student?.fatherName ? `👨 पिता: ${student.fatherName}` : "",
    `📅 दिनांक: ${payment.paymentDate || "-"}`,
    `💰 जमा राशि: ₹${amt.toLocaleString("en-IN")}`,
    `💳 माध्यम: ${modeStr}${payment.transactionId ? ` (${payment.transactionId})` : ""}`,
    breakdown ? `📌 भुगतान के बाद शेष बकाया: ₹${Math.round(Number(breakdown.balanceAfterThis || 0)).toLocaleString("en-IN")}` : "",
    payment.remarks ? `📝 विवरण: ${payment.remarks}` : "",
    `सत्र: ${session?.activeSessionName || ""}`
  ].filter(Boolean);
  const text = lines.join("\n");
  try {
    if (navigator.share) {
      await navigator.share({ title: `फीस रसीद #${receiptNo}`, text });
      return;
    }
  } catch (_) {}
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      showToast("रसीद विवरण कॉपी हो गया! WhatsApp खोल रहे हैं...");
    }
  } catch (_) {}
  const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(waUrl, "_blank", "noopener");
}

export function openSalarySlipPdfWeb({ session, teacher, payment, ledger = null }) {
  const slipNo = String(payment.slipNo || payment.id || "-");
  const net = Number(payment.netPaid ?? payment.amountPaid ?? payment.amount ?? 0);
  const basic = Number(payment.basicSalary || net);
  const bonus = Number(payment.bonus || 0);
  const allowance = Number(payment.extraAllowance || 0) + Number(payment.increment || 0);
  const deduction = Number(payment.deduction || 0);
  const leaveCut = Number(payment.leaveDeduction || 0);
  const loanCut = Number(payment.loanDeduction || 0);
  const modeStr = formatPaymentModeHi(payment.paymentMode, payment.upiProvider);

  const bodyHtml = `
    <div style="border:2px solid #166534;border-radius:12px;padding:16px;background:#ffffff;">
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #bbf7d0;padding-bottom:10px;margin-bottom:12px;">
        <div>
          <div style="font-size:16px;font-weight:800;color:#14532d;">वेतन पर्ची / SALARY SLIP</div>
          <div style="font-size:12px;color:#475569;">स्लिप संख्या (Slip No.): <strong>#${escapeHtml(slipNo)}</strong></div>
        </div>
        <div style="text-align:right;font-size:12px;">
          <div><strong>माह (Month):</strong> ${escapeHtml(payment.monthYear || "-")}</div>
          <div><strong>भुगतान दिनांक:</strong> ${escapeHtml(payment.paymentDate || "-")}</div>
          <div><strong>माध्यम:</strong> ${escapeHtml(modeStr)}</div>
          ${payment.transactionId ? `<div><strong>UTR / Txn ID:</strong> ${escapeHtml(payment.transactionId)}</div>` : ""}
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;margin-bottom:14px;font-size:12.5px;">
        <tbody>
          <tr>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;background:#f8fafc;width:24%;font-weight:700;">अध्यापक / कर्मचारी</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;font-weight:800;">${escapeHtml(teacher?.fullName || teacher?.name || `Teacher #${payment.teacherId}`)}</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;background:#f8fafc;width:20%;font-weight:700;">कर्मचारी कोड</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;font-weight:700;">${escapeHtml(teacher?.employeeCode || "-")}</td>
          </tr>
          <tr>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">मासिक मूल वेतन</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;">₹ ${Math.round(Number(teacher?.baseSalary || 0)).toLocaleString("en-IN")}</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;background:#f8fafc;font-weight:700;">मोबाइल नंबर</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;">${escapeHtml(teacher?.mobileNumber || "-")}</td>
          </tr>
        </tbody>
      </table>

      <table style="width:100%;border-collapse:collapse;margin-bottom:14px;font-size:13px;">
        <thead>
          <tr style="background:#166534;color:#ffffff;">
            <th style="padding:8px 10px;text-align:left;border:1px solid #166534;">आय / भुगतान विवरण (Earnings)</th>
            <th style="padding:8px 10px;text-align:right;border:1px solid #166534;width:130px;">राशि (₹)</th>
            <th style="padding:8px 10px;text-align:left;border:1px solid #166534;">कटौती विवरण (Deductions)</th>
            <th style="padding:8px 10px;text-align:right;border:1px solid #166534;width:130px;">राशि (₹)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;">मूल भुगतान (Basic Paid)</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">₹ ${basic.toLocaleString("en-IN")}</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;">सामान्य कटौती (Deduction)</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">₹ ${deduction.toLocaleString("en-IN")}</td>
          </tr>
          <tr>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;">बोनस (Bonus)</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">₹ ${bonus.toLocaleString("en-IN")}</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;">अवकाश कटौती (Leave Cut)</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">₹ ${leaveCut.toLocaleString("en-IN")}</td>
          </tr>
          <tr>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;">अतिरिक्त भत्ता / इंक्रीमेंट</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">₹ ${allowance.toLocaleString("en-IN")}</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;">लोन कटौती (Loan Cut)</td>
            <td style="padding:7px 10px;border:1px solid #cbd5e1;text-align:right;">₹ ${loanCut.toLocaleString("en-IN")}</td>
          </tr>
          <tr style="background:#dcfce7;font-weight:800;font-size:15px;color:#14532d;">
            <td colspan="3" style="padding:10px;border:1px solid #86efac;">शुद्ध भुगतान राशि (Net Paid Amount)</td>
            <td style="padding:10px;border:1px solid #86efac;text-align:right;">₹ ${net.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          ${ledger ? `
            <tr style="background:#f8fafc;font-weight:700;">
              <td colspan="3" style="padding:8px 10px;border:1px solid #cbd5e1;">शेष वेतन स्थिति (Balance After Payment)</td>
              <td style="padding:8px 10px;border:1px solid #cbd5e1;text-align:right;color:${Number(ledger.balanceSalary || 0) > 0 ? "#b91c1c" : "#15803d"};">
                ${Number(ledger.balanceSalary || 0) > 0 ? `बकाया ₹ ${Math.round(Number(ledger.balanceSalary)).toLocaleString("en-IN")}` : "चुकता / Advance ✓"}
              </td>
            </tr>
          ` : ""}
        </tbody>
      </table>

      ${payment.remarks ? `<div style="padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:12px;margin-bottom:14px;"><strong>टिप्पणी (Remarks):</strong> ${escapeHtml(payment.remarks)}</div>` : ""}

      <div style="display:flex;justify-content:space-between;margin-top:26px;padding-top:10px;font-size:12px;">
        <div>कर्मचारी हस्ताक्षर</div>
        <div style="text-align:right;"><strong>प्रधानाचार्य / लेखाधिकारी हस्ताक्षर</strong><br/>${escapeHtml(session?.schoolName || "")}</div>
      </div>
    </div>
  `;

  openBrandedPrintDocument({
    session,
    title: `सैलरी स्लिप #${slipNo}`,
    subtitle: `${teacher?.fullName || ""} (${payment.monthYear || ""})`,
    metaItems: [`स्लिप नं.: #${slipNo}`, `माह: ${payment.monthYear || "-"}`, `दिनांक: ${payment.paymentDate || "-"}`],
    bodyHtml,
    orientation: "portrait",
    activityLabel: `सैलरी स्लिप PDF #${slipNo}`
  });
}

export async function shareSalarySlipSummaryWeb({ session, teacher, payment, ledger = null }) {
  const slipNo = String(payment.slipNo || payment.id || "-");
  const net = Math.round(Number(payment.netPaid ?? payment.amountPaid ?? payment.amount ?? 0));
  const modeStr = formatPaymentModeHi(payment.paymentMode, payment.upiProvider);
  const lines = [
    `🏫 *${session?.schoolName || "VidyaTrack School"}*`,
    `💰 *सैलरी स्लिप (Salary Slip) #${slipNo}*`,
    `👩‍🏫 अध्यापक: ${teacher?.fullName || "-"}${teacher?.employeeCode ? ` (${teacher.employeeCode})` : ""}`,
    `🗓️ माह: ${payment.monthYear || "-"}`,
    `📅 भुगतान दिनांक: ${payment.paymentDate || "-"}`,
    `✅ शुद्ध भुगतान राशि: ₹${net.toLocaleString("en-IN")}`,
    `💳 माध्यम: ${modeStr}${payment.transactionId ? ` (${payment.transactionId})` : ""}`,
    ledger && Number(ledger.balanceSalary || 0) > 0 ? `📌 शेष बकाया: ₹${Math.round(Number(ledger.balanceSalary)).toLocaleString("en-IN")}` : "",
    payment.remarks ? `📝 विवरण: ${payment.remarks}` : "",
    `सत्र: ${session?.activeSessionName || ""}`
  ].filter(Boolean);
  const text = lines.join("\n");
  try {
    if (navigator.share) {
      await navigator.share({ title: `सैलरी स्लिप #${slipNo}`, text });
      return;
    }
  } catch (_) {}
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      showToast("सैलरी स्लिप विवरण कॉपी हो गया! WhatsApp खोल रहे हैं...");
    }
  } catch (_) {}
  const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(waUrl, "_blank", "noopener");
}

// Global Modal / Drawer Background Scroll Lock
let _scrollLockInstalled = false;
export function syncModalScrollLock() {
  const hasOpen = Boolean(
    document.querySelector(".modal-overlay.open, .modal-backdrop.open, .vt-live-popup-overlay, .nav-drawer.open, .vt-map-stage.fullscreen, .map-stage.fullscreen")
  );
  document.documentElement.classList.toggle("modal-scroll-lock", hasOpen);
  document.body.classList.toggle("modal-scroll-lock", hasOpen);
}

function installGlobalModalScrollLock() {
  if (_scrollLockInstalled || typeof document === "undefined") return;
  _scrollLockInstalled = true;
  const obs = new MutationObserver(() => syncModalScrollLock());
  obs.observe(document.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["class"]
  });
  // Prevent background page scroll-bleed on touch devices when swiping overlay backdrop
  document.addEventListener("touchmove", (e) => {
    if (!document.body.classList.contains("modal-scroll-lock")) return;
    const target = e.target;
    if (!(target instanceof Element)) return;
    // Allow map canvas pinch/pan inside fullscreen map stage
    if (target.closest(".vt-map-stage.fullscreen, .map-stage.fullscreen")) return;
    const scrollable = target.closest(".modal-body, .drawer-links, .vt-live-popup-card");
    if (!scrollable) {
      e.preventDefault();
      return;
    }
    if (scrollable.scrollHeight <= scrollable.clientHeight + 1) {
      e.preventDefault();
    }
  }, { passive: false });
  syncModalScrollLock();
}

// UI Shell, Toast, App-Only Notice Box & Android APK Download Popup
export function showToast(msg) {
  const old = document.querySelector(".toast");
  if (old) old.remove();
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function isAndroidMobile() {
  return /Android/i.test(navigator.userAgent || "");
}

export function isIosDevice() {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
}

export function isStandaloneInstalled() {
  return window.matchMedia?.("(display-mode: standalone)")?.matches === true || window.navigator.standalone === true;
}

export async function maybeShowAndroidApkPopup() {
  if (isMandatoryPasswordChangeActive()) return;
  if (!isAndroidMobile() || isStandaloneInstalled()) return;
  const lastDismiss = Number(localStorage.getItem(APK_DISMISS_KEY) || 0);
  if (Date.now() - lastDismiss < 6 * 60 * 60 * 1000) return;

  const normalizeVerLabel = (rawName, code) => {
    const clean = String(rawName || "").trim().replace(/^v+/i, "");
    const base = clean ? `v${clean}` : (code > 0 ? `v${code}` : FALLBACK_APK_VERSION);
    return code > 0 ? `${base} (Code ${code})` : base;
  };
  const normalizeDirectApkUrl = (rawUrl) => {
    const trimmed = String(rawUrl || "").trim();
    if (!trimmed) return ANDROID_APK_DOWNLOAD_URL;
    let out = trimmed.replace("www.dropbox.com", "dl.dropboxusercontent.com");
    if (out.includes("&dl=0")) out = out.replace("&dl=0", "&dl=1");
    else if (out.includes("?dl=0")) out = out.replace("?dl=0", "?dl=1");
    return out;
  };

  let bestCode = Number(FALLBACK_APK_CODE || 0);
  let bestName = FALLBACK_APK_VERSION;
  let bestApkUrl = ANDROID_APK_DOWNLOAD_URL;

  try {
    const [metaRes, rtdbRes] = await Promise.allSettled([
      fetch(ANDROID_APK_METADATA_URL, { mode: "cors", cache: "no-store" }),
      fetch(`${PRIMARY_RTDB_URL}/Admin_Settings/app_update.json`, { cache: "no-store" })
    ]);

    const candidates = [];
    if (metaRes.status === "fulfilled" && metaRes.value.ok) {
      try {
        const meta = await metaRes.value.json();
        const elem = meta?.elements?.[0] || meta || {};
        const cCode = Number(elem?.versionCode || meta?.versionCode || 0);
        const cName = elem?.versionName || meta?.versionName || "";
        const cUrl = elem?.apkUrl || meta?.apkUrl || "";
        if (cName || cCode > 0) {
          candidates.push({ code: cCode, name: cName, url: cUrl });
        }
      } catch (_) {}
    }

    if (rtdbRes.status === "fulfilled" && rtdbRes.value.ok) {
      try {
        const fbMeta = await rtdbRes.value.json();
        if (fbMeta && typeof fbMeta === "object") {
          const cCode = Number(fbMeta.latestVersionCode || fbMeta.versionCode || 0);
          const cName = fbMeta.latestVersionName || fbMeta.versionName || "";
          const cUrl = fbMeta.apkDownloadUrl || fbMeta.apkUrl || "";
          if (cName || cCode > 0) {
            candidates.push({ code: cCode, name: cName, url: cUrl });
          }
        }
      } catch (_) {}
    }

    for (const cand of candidates) {
      if (cand.code > bestCode) {
        bestCode = cand.code;
        if (cand.name) bestName = cand.name;
        if (cand.url) bestApkUrl = normalizeDirectApkUrl(cand.url);
      } else if (cand.code === bestCode) {
        if (cand.name && !bestName) bestName = cand.name;
        if (cand.url) bestApkUrl = normalizeDirectApkUrl(cand.url);
      }
    }
  } catch (_) {}

  const versionLabel = normalizeVerLabel(bestName, bestCode);

  const overlay = document.createElement("div");
  overlay.className = "modal-overlay open";
  overlay.id = "androidApkModal";
  overlay.innerHTML = `
    <div class="modal-box" style="max-width: 420px;">
      <div class="modal-header">
        <h3>📱 VidyaTrack Android App डाउनलोड करें</h3>
        <button type="button" class="btn btn-sm btn-soft" id="apkCloseX">✕</button>
      </div>
      <div class="modal-body">
        <p style="margin-top:0;font-size:14px;">
          आप यह वेब पोर्टल <strong>Android मोबाइल</strong> पर खोल रहे हैं। बेहतर स्पीड, ऑफ़लाइन डेटा,
          PDF रिपोर्ट्स, बस GPS ट्रैकिंग और सभी फीचर्स के लिए आधिकारिक <strong>VidyaTrack App</strong> इंस्टॉल करें।
        </p>
        <div class="alert-box alert-info" style="margin-bottom:0;">
          <strong>नवीनतम वर्जन:</strong> ${escapeHtml(versionLabel)}<br>
          <small>यदि App पहले से इंस्टॉल है, तो कृपया सीधे App आइकन से खोलें।</small>
        </div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-outline btn-sm" id="apkLaterBtn">वेब पर जारी रखें</button>
        <a href="${escapeHtml(bestApkUrl)}" class="btn btn-primary btn-sm" target="_blank" rel="noopener">
          ⬇️ Latest APK डाउनलोड करें
        </a>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  const dismiss = () => {
    localStorage.setItem(APK_DISMISS_KEY, String(Date.now()));
    overlay.remove();
  };
  overlay.querySelector("#apkCloseX")?.addEventListener("click", dismiss);
  overlay.querySelector("#apkLaterBtn")?.addEventListener("click", dismiss);
}

export function renderAppOnlyNoticeBox(containerEl, extraItems = []) {
  if (!containerEl) return;
  const baseItems = [
    "RBSE बोर्ड रिज़ल्ट ऑटो-वेरिफिकेशन व कस्टम मार्कशीट PDF जनरेटर केवल Android App में चलता है।",
    "लाइव GPS बस ट्रैकिंग, ऑटो SMS अलर्ट और पूर्ण ऑफ़लाइन Room SQLite बैकअप/रिस्टोर केवल Android App में संभव है।",
    "कस्टम A4 प्रमाण-पत्र (TC/CC/Bonafide), एडमिट कार्ड व डिज़ाइनर अंक सूची PDF के लिए Android App उपयोग करें।"
  ];
  const list = [...extraItems, ...baseItems];
  containerEl.innerHTML = `
    <div class="app-only-box">
      <h4>📱 सूचना: जो कार्य केवल Android App में ही हो सकते हैं</h4>
      <ul>${list.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}</ul>
    </div>
  `;
}

export async function requireWebAuth(allowedRoles = null) {
  const fbUser = await waitForFirebaseUser();
  const session = getWebSession();
  if (!fbUser || !session) {
    window.location.href = "./index.html";
    return null;
  }
  if (!session.baseRole) {
    session.baseRole = session.isAdminModeOn ? "TEACHER" : normalizeRole(session.role);
  }
  // Keep delegated Teacher Admin Mode eligibility strictly verified against latest school_info
  if (session.baseRole === "TEACHER") {
    try {
      const freshInfo = await fetchSchoolEntity(session, "school_info", Boolean(session.isAdminModeOn));
      if (freshInfo && typeof freshInfo === "object") {
        const latestAdminCsv = formatAdminMobileNumbersCsv(parseAdminMobileNumbers(freshInfo.adminMobileNumbers || ""));
        const userMob = session.userProfileMobile !== undefined ? session.userProfileMobile : session.mobileNumber;
        const eligible = isMobileInAdminList(userMob, latestAdminCsv);
        const changed =
          session.adminMobileNumbers !== latestAdminCsv ||
          Boolean(session.isTeacherAdminEligible) !== eligible;
        session.adminMobileNumbers = latestAdminCsv;
        session.isTeacherAdminEligible = eligible;
        if (!eligible && session.isAdminModeOn) {
          session.isAdminModeOn = false;
          session.role = "TEACHER";
          saveWebSession(session, session.rememberSession !== false);
          clearEntityCache(session);
          window.location.href = "./teacherPortal.html";
          return null;
        }
        if (changed) {
          saveWebSession(session, session.rememberSession !== false);
        }
      }
    } catch (_) {}
  }
  const isAdminEffective = isWebAdminRole(session.role, session.username) || Boolean(session.isAdminModeOn);
  const isRoleAllowed = !allowedRoles
    || allowedRoles.includes(session.role)
    || (isAdminEffective && allowedRoles.includes("STANDARD_USER"));
  if (!isRoleAllowed) {
    window.location.href = getHomeUrlForRole(session.role);
    return null;
  }
  if (session.mustChangePassword) {
    await ensureMandatoryPasswordChangeModal(session);
  }
  return session;
}

export function buildNavigationItems(role) {
  const isEn = !isWebHindi();
  if (role === "PARENTS") {
    return [
      { key: "parentsPortal", href: "./parentsPortal.html", icon: "👨‍👩‍👧", label: isEn ? "Parents Portal" : "अभिभावक पोर्टल" },
      { key: "holidays", href: "./holidays.html", icon: "📅", label: isEn ? "Holidays" : "अवकाश" },
      { key: "exams", href: "./exams.html", icon: "📝", label: isEn ? "Exams & Board Results" : "परीक्षा व बोर्ड रिज़ल्ट" },
      { key: "rbseMap", href: "./rbseMap.html", icon: "🗺️", label: isEn ? "RBSE 2011 Map & Villages" : "RBSE 2011 नक्शा व गाँव" },
      { key: "userProfile", href: "./userProfile.html", icon: "👤", label: isEn ? "My Profile & Password" : "मेरी प्रोफ़ाइल व पासवर्ड" },
      { key: "help", href: "./help.html", icon: "❓", label: isEn ? "Help & Guide (FAQ)" : "सहायता एवं गाइड (FAQ)" }
    ];
  }
  if (role === "TEACHER") {
    return [
      { key: "teacherPortal", href: "./teacherPortal.html", icon: "👩‍🏫", label: isEn ? "Teacher Portal" : "अध्यापक पोर्टल" },
      { key: "students", href: "./students.html", icon: "🎓", label: isEn ? "Students" : "विद्यार्थी" },
      { key: "attendance", href: "./attendance.html", icon: "✅", label: isEn ? "Attendance" : "उपस्थिति" },
      { key: "homework", href: "./homework.html", icon: "📚", label: isEn ? "Homework" : "गृहकार्य" },
      { key: "periods", href: "./periods.html", icon: "🕒", label: isEn ? "Periods" : "कालांश" },
      { key: "exams", href: "./exams.html", icon: "📝", label: isEn ? "Exams & Board" : "परीक्षा व बोर्ड" },
      { key: "rbseMap", href: "./rbseMap.html", icon: "🗺️", label: isEn ? "RBSE 2011 Map & Villages" : "RBSE 2011 नक्शा व गाँव" },
      { key: "holidays", href: "./holidays.html", icon: "📅", label: isEn ? "Holidays" : "अवकाश" },
      { key: "userProfile", href: "./userProfile.html", icon: "👤", label: isEn ? "My Profile & Password" : "मेरी प्रोफ़ाइल व पासवर्ड" },
      { key: "help", href: "./help.html", icon: "❓", label: isEn ? "Help & Guide (FAQ)" : "सहायता एवं गाइड (FAQ)" }
    ];
  }
  const items = [
    { key: "dashBoard", href: "./dashBoard.html", icon: "🏠", label: isEn ? "Dashboard" : "डैशबोर्ड" },
    { key: "students", href: "./students.html", icon: "🎓", label: isEn ? "Students" : "विद्यार्थी" },
    { key: "teachers", href: "./teachers.html", icon: "👩‍🏫", label: isEn ? "Teachers" : "अध्यापक" },
    { key: "classes", href: "./classes.html", icon: "🏫", label: isEn ? "Classes & Subjects" : "कक्षाएं व विषय" },
    { key: "attendance", href: "./attendance.html", icon: "✅", label: isEn ? "Attendance" : "उपस्थिति" },
    { key: "homework", href: "./homework.html", icon: "📚", label: isEn ? "Homework" : "गृहकार्य" },
    { key: "money", href: "./money.html", icon: "💰", label: isEn ? "Fees & Salary" : "फीस व वेतन" },
    { key: "exams", href: "./exams.html", icon: "📝", label: isEn ? "Exams & Board" : "परीक्षा व बोर्ड" },
    { key: "rbseMap", href: "./rbseMap.html", icon: "🗺️", label: isEn ? "RBSE 2011 Map & Villages" : "RBSE 2011 नक्शा व गाँव" },
    { key: "periods", href: "./periods.html", icon: "🕒", label: isEn ? "Periods" : "कालांश" },
    { key: "holidays", href: "./holidays.html", icon: "📅", label: isEn ? "Holidays" : "अवकाश" }
  ];
  if (role === "STANDARD_USER") {
    items.push({ key: "changes", href: "./changes.html", icon: "🕘", label: isEn ? "Changes" : "Changes (बदलाव)" });
  }
  items.push(
    { key: "userProfile", href: "./userProfile.html", icon: "👤", label: isEn ? "My Profile & Password" : "मेरी प्रोफ़ाइल व पासवर्ड" },
    { key: "help", href: "./help.html", icon: "❓", label: isEn ? "Help & Guide (FAQ)" : "सहायता एवं गाइड (FAQ)" }
  );
  return items;
}

export function parseTimeToMinutesOfDay(raw) {
  const cleaned = String(raw || "").trim().toUpperCase();
  if (!cleaned) return null;
  const m = cleaned.match(/^(\d{1,2})\s*:\s*(\d{2})(?:\s*(AM|PM))?$/);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2]);
  const amPm = m[3] || "";
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || minute < 0 || minute > 59) return null;
  if (amPm) {
    if (hour < 1 || hour > 12) return null;
    if (amPm === "AM") {
      if (hour === 12) hour = 0;
    } else if (hour !== 12) {
      hour += 12;
    }
  } else if (hour < 0 || hour > 23) {
    return null;
  }
  return hour * 60 + minute;
}

export function formatMinutesTo12Hour(minutesOfDay) {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(minutesOfDay)));
  const hour24 = Math.floor(clamped / 60);
  const minute = clamped % 60;
  const amPm = hour24 < 12 ? "AM" : "PM";
  const hour12 = hour24 === 0 ? 12 : (hour24 > 12 ? hour24 - 12 : hour24);
  return `${String(hour12).padStart(2, "0")}:${String(minute).padStart(2, "0")} ${amPm}`;
}

function extractTimingArrayShared(rawList) {
  if (!rawList) return [];
  if (Array.isArray(rawList)) return rawList.filter((x) => x && typeof x === "object");
  if (typeof rawList === "object") {
    return Object.keys(rawList)
      .sort((a, b) => (Number(a) || 999999) - (Number(b) || 999999))
      .map((k) => rawList[k])
      .filter((x) => x && typeof x === "object");
  }
  return [];
}

export function resolveActiveTimingSlots(timingNode) {
  const node = timingNode && typeof timingNode === "object" ? timingNode : {};
  const rawProf = String(
    node.active_profile || node.activeProfile || node.school_timing_active_profile || "SUMMER"
  ).replace(/"/g, "").trim().toUpperCase();
  const activeProfile = rawProf === "WINTER" ? "WINTER" : "SUMMER";
  const isWinter = activeProfile === "WINTER";
  const profileListRaw = isWinter
    ? (node.winter || node.school_timings_winter || node.winterTimings || node.timings)
    : (node.summer || node.school_timings_summer || node.summerTimings || node.timings);
  let slots = extractTimingArrayShared(profileListRaw);
  if (slots.length === 0) {
    slots = isWinter ? [
      { name: "प्रार्थना कार्यक्रम", startTime: "09:30 AM", endTime: "10:00 AM" },
      { name: "प्रथम कालांश", startTime: "10:00 AM", endTime: "10:40 AM" },
      { name: "द्वितीय कालांश", startTime: "10:40 AM", endTime: "11:20 AM" },
      { name: "तृतीय कालांश", startTime: "11:20 AM", endTime: "12:00 PM" },
      { name: "चतुर्थ कालांश", startTime: "12:00 PM", endTime: "12:40 PM" },
      { name: "मध्यान्ह अन्तराल", startTime: "12:40 PM", endTime: "01:10 PM" },
      { name: "पांचवां कालांश", startTime: "01:10 PM", endTime: "01:50 PM" },
      { name: "छठा कालांश", startTime: "01:50 PM", endTime: "02:30 PM" },
      { name: "सातवां कालांश", startTime: "02:30 PM", endTime: "03:10 PM" },
      { name: "आठवां कालांश", startTime: "03:10 PM", endTime: "03:50 PM" }
    ] : [
      { name: "प्रार्थना कार्यक्रम", startTime: "07:30 AM", endTime: "08:00 AM" },
      { name: "प्रथम कालांश", startTime: "08:00 AM", endTime: "08:40 AM" },
      { name: "द्वितीय कालांश", startTime: "08:40 AM", endTime: "09:20 AM" },
      { name: "तृतीय कालांश", startTime: "09:20 AM", endTime: "10:00 AM" },
      { name: "चतुर्थ कालांश", startTime: "10:00 AM", endTime: "10:40 AM" },
      { name: "मध्यान्ह अन्तराल", startTime: "10:40 AM", endTime: "11:10 AM" },
      { name: "पांचवां कालांश", startTime: "11:10 AM", endTime: "11:50 AM" },
      { name: "छठा कालांश", startTime: "11:50 AM", endTime: "12:30 PM" },
      { name: "सातवां कालांश", startTime: "12:30 PM", endTime: "01:10 PM" },
      { name: "आठवां कालांश", startTime: "01:10 PM", endTime: "01:50 PM" }
    ];
  }
  return { activeProfile, isWinter, slots };
}

export function resolvePeriodTimingsFromSchoolTiming(timingNode) {
  const { activeProfile, isWinter, slots } = resolveActiveTimingSlots(timingNode);
  const activeTimingLabel = isWinter ? "शीतकालीन समय-सारणी (Winter)" : "ग्रीष्मकालीन समय-सारणी (Summer)";
  const periodMap = new Map();

  const nonPeriodRe = /(प्रार्थना|मध्यान्ह|मध्यांतर|अन्तराल|अंतराल|विश्राम|छुट्टी|prayer|interval|recess|lunch|break|assembly|dismissal)/i;
  const hindiOrdinals = [
    { re: /(प्रथम|पहला|1st)/i, num: 1 },
    { re: /(द्वितीय|दूसरा|2nd)/i, num: 2 },
    { re: /(तृतीय|तीसरा|3rd)/i, num: 3 },
    { re: /(चतुर्थ|चौथा|4th)/i, num: 4 },
    { re: /(पंचम|पांचवां|पाँचवाँ|पांचवा|5th)/i, num: 5 },
    { re: /(षष्ठ|छठा|छठवां|छठवाँ|6th)/i, num: 6 },
    { re: /(सप्तम|सातवां|सातवाँ|सातवा|7th)/i, num: 7 },
    { re: /(अष्टम|आठवां|आठवाँ|आठवा|8th)/i, num: 8 },
    { re: /(नवम|नौवां|नौवाँ|नौवा|9th)/i, num: 9 },
    { re: /(दशम|दसवां|दसवाँ|दसवा|10th)/i, num: 10 },
    { re: /(ग्यारहवां|ग्यारहवाँ|11th)/i, num: 11 },
    { re: /(बारहवां|बारहवाँ|12th)/i, num: 12 }
  ];

  let seq = 0;
  (slots || []).forEach((slot) => {
    if (!slot || typeof slot !== "object") return;
    const nm = String(slot.name || slot.label || slot.title || "").trim();
    if (nm && nonPeriodRe.test(nm)) return;
    const explicitNo = Number(slot.periodNumber ?? slot.period_number ?? 0);
    let pNo = explicitNo > 0 ? explicitNo : 0;
    if (pNo <= 0 && nm) {
      const digitMatch = nm.match(/\b(\d{1,2})\b/);
      if (digitMatch) pNo = Number(digitMatch[1]);
    }
    if (pNo <= 0 && nm) {
      const ordHit = hindiOrdinals.find((o) => o.re.test(nm));
      if (ordHit) pNo = ordHit.num;
    }
    if (pNo <= 0) pNo = seq + 1;
    seq = Math.max(seq + 1, pNo);
    const startTime = String(slot.startTime || slot.start_time || slot.from || "").trim();
    const endTime = String(slot.endTime || slot.end_time || slot.to || "").trim();
    if (startTime || endTime) {
      periodMap.set(pNo, { startTime, endTime, name: nm });
    }
  });

  return { activeProfile, isWinter, activeTimingLabel, periodMap, slots };
}

export function isWithinSchoolPeriodHoursWeb(timingNode, now = new Date()) {
  const resolved = resolvePeriodTimingsFromSchoolTiming(timingNode);
  const periodKeys = Array.from(resolved.periodMap.keys()).filter((n) => n >= 1 && n <= 12).sort((a, b) => a - b);
  const firstPeriodNo = periodKeys.length > 0 ? periodKeys[0] : 1;
  const lastPeriodNo = periodKeys.length > 0 ? periodKeys[periodKeys.length - 1] : 8;
  const fallbackStart = resolved.isWinter ? (9 * 60 + 30) : (7 * 60 + 30);
  const fallbackEnd = resolved.isWinter ? (15 * 60 + 50) : (13 * 60 + 50);

  const firstSlot = resolved.periodMap.get(firstPeriodNo);
  const lastSlot = resolved.periodMap.get(lastPeriodNo);
  const slotStarts = [];
  const slotEnds = [];
  (resolved.slots || []).forEach((s) => {
    const st = parseTimeToMinutesOfDay(s.startTime || s.start_time || s.from);
    const en = parseTimeToMinutesOfDay(s.endTime || s.end_time || s.to);
    if (st !== null) slotStarts.push(st);
    if (en !== null) slotEnds.push(en);
  });

  const firstPeriodStart = parseTimeToMinutesOfDay(firstSlot?.startTime);
  const lastPeriodEnd = parseTimeToMinutesOfDay(lastSlot?.endTime);
  const schoolStartMinutes = firstPeriodStart !== null
    ? firstPeriodStart
    : (slotStarts.length > 0 ? Math.min(...slotStarts) : fallbackStart);
  const rawEnd = lastPeriodEnd !== null
    ? lastPeriodEnd
    : (slotEnds.length > 0 ? Math.max(...slotEnds) : fallbackEnd);
  const schoolEndMinutes = Math.max(rawEnd, schoolStartMinutes);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const isWithinHours = nowMinutes >= schoolStartMinutes && nowMinutes <= schoolEndMinutes;

  const startLabel = formatMinutesTo12Hour(schoolStartMinutes);
  const endLabel = formatMinutesTo12Hour(schoolEndMinutes);
  return {
    ...resolved,
    firstPeriodNo,
    lastPeriodNo,
    schoolStartMinutes,
    schoolEndMinutes,
    startLabel,
    endLabel,
    rangeLabel: `${startLabel} - ${endLabel}`,
    isWithinHours
  };
}

export function computeAttendanceTimeWindow(timingNode, now = new Date()) {
  const node = timingNode && typeof timingNode === "object" ? timingNode : {};
  const { activeProfile, isWinter, slots } = resolveActiveTimingSlots(node);
  const fallbackStart = isWinter ? (9 * 60 + 30) : (7 * 60 + 30);
  const fallbackEnd = isWinter ? (15 * 60 + 50) : (13 * 60 + 50);

  const parsedStarts = [];
  const parsedEnds = [];
  slots.forEach((slot) => {
    const st = parseTimeToMinutesOfDay(slot.startTime);
    const en = parseTimeToMinutesOfDay(slot.endTime);
    if (st !== null) parsedStarts.push(st);
    if (en !== null) parsedEnds.push(en);
  });

  const schoolStartMinutes = parsedStarts.length > 0 ? Math.min(...parsedStarts) : fallbackStart;
  const schoolEndMinutes = Math.max(
    parsedEnds.length > 0 ? Math.max(...parsedEnds) : fallbackEnd,
    schoolStartMinutes
  );

  // Expanded default window: 1 hour before school start to 1 hour after school end
  const startMinutes = Math.max(0, schoolStartMinutes - 60);
  const defaultEndMinutes = Math.min(23 * 60 + 59, schoolEndMinutes + 60);

  const rawCutoff = Number(node.attendanceCutoffMinutes);
  const customCutoff = Number.isFinite(rawCutoff) && rawCutoff > schoolStartMinutes && rawCutoff <= (23 * 60 + 59)
    ? Math.floor(rawCutoff)
    : null;
  const effectiveEndMinutes = customCutoff !== null ? customCutoff : defaultEndMinutes;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const isBeforeStart = currentMinutes < startMinutes;
  const isAfterEnd = currentMinutes > effectiveEndMinutes;
  const isAllowedNow = !isBeforeStart && !isAfterEnd;
  const profileHindiName = isWinter ? "शीतकालीन" : "ग्रीष्मकालीन";
  const startFormatted = formatMinutesTo12Hour(startMinutes);
  const schoolStartFormatted = formatMinutesTo12Hour(schoolStartMinutes);
  const schoolEndFormatted = formatMinutesTo12Hour(schoolEndMinutes);
  const defaultEndFormatted = formatMinutesTo12Hour(defaultEndMinutes);
  const effectiveEndFormatted = formatMinutesTo12Hour(effectiveEndMinutes);
  const windowLabel = `${startFormatted} से ${effectiveEndFormatted}`;

  const blockedHindiMessage = isBeforeStart
    ? `निर्धारित समय से पहले हाजिरी बंद है! ${profileHindiName} टाइम-टेबल के अनुसार हाजिरी ${windowLabel} तक ही सेव या अपडेट की जा सकती है।`
    : `हाजिरी का निर्धारित समय (${effectiveEndFormatted}) समाप्त हो गया है! ${profileHindiName} टाइम-टेबल के अनुसार हाजिरी केवल ${windowLabel} तक ही सेव या अपडेट की जा सकती है।`;

  return {
    activeProfile,
    profileHindiName,
    schoolStartMinutes,
    schoolEndMinutes,
    schoolStartFormatted,
    schoolEndFormatted,
    startMinutes,
    defaultEndMinutes,
    effectiveEndMinutes,
    isCustomCutoff: customCutoff !== null,
    currentMinutes,
    isBeforeStart,
    isAfterEnd,
    isAllowedNow,
    startFormatted,
    defaultEndFormatted,
    effectiveEndFormatted,
    blockedHindiMessage
  };
}

export function getHalfDayBoundaryMinutes(timingNode) {
  const { isWinter, slots } = resolveActiveTimingSlots(timingNode);
  let fourthEnd = null;
  let fifthStart = null;
  let lunchStart = null;
  const starts = [];
  const ends = [];

  (slots || []).forEach((slot) => {
    const st = parseTimeToMinutesOfDay(slot.startTime);
    const en = parseTimeToMinutesOfDay(slot.endTime);
    if (st !== null) starts.push(st);
    if (en !== null) ends.push(en);
    const nm = String(slot.name || "").trim().toLowerCase();
    const pNum = bellDetectPeriodNumber(nm);
    if (pNum === 4 && en !== null) fourthEnd = en;
    if (pNum === 5 && st !== null) fifthStart = st;
    if ((nm.includes("मध्यान्ह") || nm.includes("अन्तराल") || nm.includes("lunch") || nm.includes("interval") || nm.includes("recess")) && st !== null) {
      lunchStart = st;
    }
  });

  if (fourthEnd !== null) return fourthEnd;
  if (lunchStart !== null) return lunchStart;
  if (fifthStart !== null) return fifthStart;
  if (starts.length > 0 && ends.length > 0) {
    return Math.floor((Math.min(...starts) + Math.max(...ends)) / 2);
  }
  return isWinter ? (12 * 60 + 40) : (10 * 60 + 40);
}

export function getCurrentLiveSlot(timingNode, now = new Date()) {
  const { activeProfile, isWinter, slots } = resolveActiveTimingSlots(timingNode);
  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  for (const slot of (slots || [])) {
    const st = parseTimeToMinutesOfDay(slot.startTime);
    const en = parseTimeToMinutesOfDay(slot.endTime);
    if (st === null || en === null || en <= st) continue;
    if (nowSec >= st * 60 && nowSec < en * 60) {
      const nm = String(slot.name || "").trim();
      const lower = nm.toLowerCase();
      const periodNumber = bellDetectPeriodNumber(lower);
      const isPrayer = lower.includes("प्रार्थना") || lower.includes("prayer") || lower.includes("assembly");
      const isBreak = lower.includes("मध्यान्ह") || lower.includes("अन्तराल") || lower.includes("lunch") || lower.includes("interval") || lower.includes("recess");
      return {
        activeProfile,
        profileHindiName: isWinter ? "शीतकालीन" : "ग्रीष्मकालीन",
        name: nm || (periodNumber > 0 ? `${periodNumber}वां कालांश` : "विद्यालय समय"),
        periodNumber: periodNumber > 0 ? periodNumber : null,
        startTime: formatMinutesTo12Hour(st),
        endTime: formatMinutesTo12Hour(en),
        startMinutes: st,
        endMinutes: en,
        remainingSeconds: Math.max(0, en * 60 - nowSec),
        isPeriod: periodNumber >= 1 && periodNumber <= 8,
        isPrayer,
        isBreak
      };
    }
  }
  return null;
}

export const TEACHER_ATT_REMARKS = {
  DB_SELF: "DB saved",
  HW_SELF: "HW saved",
  ATT_SELF: "self saved",
  ADMIN: "Admin saved",
  STANDARD: "Office saved"
};

export function isTeacherRecordLockedByManagement(rec) {
  if (!rec) return false;
  const rem = String(rec.remarks || "").trim().toLowerCase();
  if (!rem) return false;
  if (/\badmin\s+saved\b/.test(rem) || /\boffice\s+saved\b/.test(rem)) return true;
  if (/\bsaved\s+by\s+(admin|standard|office)\b/.test(rem)) return true;
  return false;
}

export function normalizeTeacherMeetingCode(raw) {
  const s = String(raw || "").trim().toUpperCase();
  if (!s) return "";
  if (s === "P" || s === "PRESENT") return "PRESENT";
  if (s === "A" || s === "ABSENT" || s === "SANDWICH_ABSENT") return "ABSENT";
  if (s === "L" || s === "LEAVE" || s === "CL" || s === "SL" || s === "ML" || s === "PL") return "LEAVE";
  if (s === "HD" || s === "HALF_DAY" || s === "HALF DAY") return "HALF_DAY";
  return s;
}

export function formatWebSchoolOpenHolidayMessage(holidayTitle, isSunday, isBeforeSchoolStart) {
  const raw = String(holidayTitle || "").trim() || (isSunday ? "रविवार" : "अवकाश");
  const cleanTitle = raw.replace(/का अवकाश/g, "").replace(/\(विद्यालय खुला\)/g, "").trim() || (isSunday ? "रविवार" : "अवकाश");
  return `आज ${cleanTitle} का अवकाश है लेकिन ${isBeforeSchoolStart ? "विद्यालय लगेगा" : "विद्यालय खुला है"}`;
}

export function getWebDayHolidayDetails(isoDate, holidaysList = [], sessionId = null) {
  const cleanIso = String(isoDate || "").trim().slice(0, 10);
  const dt = new Date(`${cleanIso}T00:00:00`);
  const isSunday = !Number.isNaN(dt.getTime()) && dt.getDay() === 0;
  let matchedHoliday = null;
  for (const h of holidaysList || []) {
    if (sessionId && h.sessionId && Number(h.sessionId) > 0 && Number(h.sessionId) !== Number(sessionId)) continue;
    const s = String(h.startDate || h.date || "").trim().slice(0, 10);
    const e = String(h.endDate || s).trim().slice(0, 10) || s;
    if (s && cleanIso >= s && cleanIso <= e) {
      matchedHoliday = h;
      break;
    }
  }
  const isHoliday = Boolean(matchedHoliday);
  const isRolledOver = Boolean(matchedHoliday?.holidayRolledOver);
  const isSundayOpen = isSunday && Boolean(matchedHoliday) && (Boolean(matchedHoliday.isSundayOpen) || Boolean(matchedHoliday.isSchoolOpen));
  const isSchoolOpenHoliday = !isSunday && Boolean(matchedHoliday) && Boolean(matchedHoliday.isSchoolOpen) && !isRolledOver;
  const allowStudentAttendanceOnHoliday = isSchoolOpenHoliday && Boolean(matchedHoliday?.allowStudentAttendanceOnHoliday);
  const countAsWorkingDay = isSchoolOpenHoliday && Boolean(matchedHoliday?.countAsWorkingDay);
  const isWorkingDayOpenHoliday = isSchoolOpenHoliday && !isSundayOpen && countAsWorkingDay;
  const allowsStudentAttendanceOnOpenHoliday = isSchoolOpenHoliday && !isSundayOpen && (allowStudentAttendanceOnHoliday || countAsWorkingDay);
  const isClosedHolidayOrSunday = (isSunday && !isSundayOpen) || (isHoliday && !isSchoolOpenHoliday && !isSundayOpen);
  const isOpenHolidayOrSunday = isSchoolOpenHoliday || isSundayOpen;
  const displayTitle = String(matchedHoliday?.title || matchedHoliday?.name || "").trim() || (isSunday ? "रविवार" : "अवकाश");
  return {
    cleanIso,
    isSunday,
    isHoliday,
    matchedHoliday,
    isSchoolOpenHoliday,
    isSundayOpen,
    isRolledOver,
    allowStudentAttendanceOnHoliday,
    countAsWorkingDay,
    isWorkingDayOpenHoliday,
    allowsStudentAttendanceOnOpenHoliday,
    isClosedHolidayOrSunday,
    isOpenHolidayOrSunday,
    displayTitle
  };
}

/**
 * Returns true if current trusted time is strictly after school dismissal time + graceMinutes (default 30).
 */
export function isWebAfterSchoolDismissalPlusGrace(schoolTimingNode = null, graceMinutes = 30) {
  try {
    const nowDt = getWebTrustedDate(schoolTimingNode) || new Date();
    const win = computeAttendanceTimeWindow(schoolTimingNode, nowDt);
    const curMin = nowDt.getHours() * 60 + nowDt.getMinutes();
    let endMin = Number(win?.schoolEndMinutes);
    if (!Number.isFinite(endMin) || endMin <= 0) {
      // Fallback: check common closing minute fields or default 13:30 (810 min)
      const fallbackStr = String(schoolTimingNode?.summerEndTime || schoolTimingNode?.endTime || schoolTimingNode?.closingTime || "").trim();
      const m = fallbackStr.match(/(\d{1,2}):(\d{2})/);
      endMin = m ? (Number(m[1]) * 60 + Number(m[2])) : 810;
    }
    return curMin > (endMin + Number(graceMinutes || 0));
  } catch {
    return false;
  }
}

export function pruneWebUserPresenceSessions(list = [], nowMs = getWebTrustedNowMsAlways()) {
  const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
  const MAX_PINNED = 4;
  const sorted = [...(list || [])].sort((a, b) => {
    const ao = Boolean(a?.isOnline) ? 1 : 0;
    const bo = Boolean(b?.isOnline) ? 1 : 0;
    if (ao !== bo) return bo - ao;
    return Number(b?.lastSeenMs || 0) - Number(a?.lastSeenMs || 0);
  });
  return sorted.filter((item, idx) => {
    if (idx < MAX_PINNED || Boolean(item?.isOnline)) return true;
    const seen = Number(item?.lastSeenMs || 0);
    return !(seen > 0 && (nowMs - seen) > RETENTION_MS);
  });
}

export function evaluateWebTeacherDayStatus(
  todayRec,
  timingNode,
  isTodayHoliday = false,
  now = new Date(),
  options = {}
) {
  const halfDayBoundaryMinutes = getHalfDayBoundaryMinutes(timingNode);
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const isSecondHalf = currentMinutes >= halfDayBoundaryMinutes;
  const isSchoolOpenHoliday = Boolean(options?.isSchoolOpenHoliday);
  const isSundaySchoolOpen = Boolean(options?.isSundaySchoolOpen);
  const isOpenSpecialDay = isSchoolOpenHoliday || isSundaySchoolOpen;
  const timeWin = computeAttendanceTimeWindow(timingNode, now);
  const isBeforeSchoolStart = currentMinutes < Number(timeWin?.schoolStartMinutes || 450);
  const openDayMsg = isOpenSpecialDay
    ? formatWebSchoolOpenHolidayMessage(options?.holidayTitle || "", isSundaySchoolOpen, isBeforeSchoolStart)
    : "";

  if (isTodayHoliday && !isOpenSpecialDay) {
    return {
      isMarked: false,
      isEffectivePresentNow: false,
      isLockedByAdmin: false,
      isSecondHalf,
      halfDayBoundaryMinutes,
      m1: "",
      m2: "",
      statusLabel: "अवकाश",
      portalMessage: "आज अवकाश होने के कारण शिक्षक हाजिरी व दैनिक कक्षा कार्य बंद है।",
      studentAttendanceBlockMessage: "आज अवकाश होने के कारण विद्यार्थी उपस्थिति दर्ज नहीं की जा सकती।",
      homeworkBlockMessage: "आज अवकाश होने के कारण गृहकार्य जांच सहेजी नहीं जा सकती।",
      needsQuickAttendancePopup: false,
      shouldRedirectToStaffAttendance: false
    };
  }

  const sunOpenStuBlock = isSundaySchoolOpen
    ? "रविवार को विद्यालय खुला होने पर भी विद्यार्थियों की हाजिरी सेव नहीं की जा सकती (केवल अध्यापक हाजिरी मान्य है)।"
    : "";
  if (isOpenSpecialDay && (!todayRec || !String(todayRec.meeting1Status || todayRec.status || "").trim())) {
    return {
      isMarked: false,
      isEffectivePresentNow: false,
      isLockedByAdmin: false,
      isSecondHalf,
      halfDayBoundaryMinutes,
      m1: "",
      m2: "",
      statusLabel: isSundaySchoolOpen ? "रविवार • विद्यालय खुला" : "अवकाश • विद्यालय खुला",
      portalMessage: openDayMsg,
      studentAttendanceBlockMessage: sunOpenStuBlock || "आज आपकी हाजिरी सेव नहीं है। कृपया पहले अपनी आज की उपस्थिति (Present) सेव करें।",
      homeworkBlockMessage: isSundaySchoolOpen ? "रविवार को गृहकार्य जांच सहेजी नहीं जा सकती।" : null,
      needsQuickAttendancePopup: true,
      shouldRedirectToStaffAttendance: false
    };
  }

  const remLower = String(todayRec?.remarks || "").trim().toLowerCase();
  const isAutoHolidayRemark =
    remLower === "sunday marked" ||
    remLower === "holiday marked" ||
    remLower === "sunday holiday marked";

  if (!todayRec || isAutoHolidayRemark) {
    return {
      isMarked: false,
      isEffectivePresentNow: false,
      isLockedByAdmin: false,
      isSecondHalf,
      halfDayBoundaryMinutes,
      m1: "",
      m2: "",
      statusLabel: "हाजिरी लंबित",
      portalMessage: "आज आपकी हाजिरी अभी सेव नहीं हुई है। कृपया पहले अपनी उपस्थिति (Present) सेव करें।",
      studentAttendanceBlockMessage: "आज आपकी हाजिरी सेव नहीं है। कृपया पहले अपनी आज की उपस्थिति (Present) सेव करें, उसके बाद ही विद्यार्थी उपस्थिति सेव की जा सकती है।",
      homeworkBlockMessage: null,
      needsQuickAttendancePopup: true,
      shouldRedirectToStaffAttendance: false
    };
  }

  const isLockedByAdmin = isTeacherRecordLockedByManagement(todayRec);
  let m1 = normalizeTeacherMeetingCode(todayRec.meeting1Status || todayRec.status);
  let m2 = normalizeTeacherMeetingCode(todayRec.meeting2Status || m1);

  if (!m1 && !m2) {
    return {
      isMarked: false,
      isEffectivePresentNow: false,
      isLockedByAdmin: false,
      isSecondHalf,
      halfDayBoundaryMinutes,
      m1: "",
      m2: "",
      statusLabel: "हाजिरी लंबित",
      portalMessage: "आज आपकी हाजिरी अभी सेव नहीं हुई है। कृपया पहले अपनी उपस्थिति (Present) सेव करें।",
      studentAttendanceBlockMessage: "आज आपकी हाजिरी सेव नहीं है। कृपया पहले अपनी आज की उपस्थिति (Present) सेव करें, उसके बाद ही विद्यार्थी उपस्थिति सेव की जा सकती है।",
      homeworkBlockMessage: null,
      needsQuickAttendancePopup: true,
      shouldRedirectToStaffAttendance: false
    };
  }

  // Normalize single HALF_DAY code to first-half present / second-half absent
  if (m1 === "HALF_DAY" && (m2 === "HALF_DAY" || !m2)) {
    m1 = "PRESENT";
    m2 = "ABSENT";
  } else if (m1 === "HALF_DAY") {
    m1 = "PRESENT";
  } else if (m2 === "HALF_DAY") {
    m2 = "PRESENT";
  }

  const m1Present = m1 === "PRESENT";
  const m2Present = m2 === "PRESENT";
  const isEffectivePresentNow = isSecondHalf ? m2Present : m1Present;
  const lockSuffix = isLockedByAdmin ? " (Admin द्वारा लॉक)" : "";

  if (m1Present && m2Present) {
    return {
      isMarked: true,
      isEffectivePresentNow: true,
      isLockedByAdmin,
      isSecondHalf,
      halfDayBoundaryMinutes,
      m1,
      m2,
      statusLabel: "उपस्थित (P) ✓",
      portalMessage: `आपकी आज की उपस्थिति (Present) दर्ज है${lockSuffix}।`,
      studentAttendanceBlockMessage: null,
      homeworkBlockMessage: null,
      needsQuickAttendancePopup: false,
      shouldRedirectToStaffAttendance: false
    };
  }

  if (m1Present && !m2Present) {
    if (!isSecondHalf) {
      return {
        isMarked: true,
        isEffectivePresentNow: true,
        isLockedByAdmin,
        isSecondHalf,
        halfDayBoundaryMinutes,
        m1,
        m2,
        statusLabel: "प्रथम अर्ध-दिवस (P / HD)",
        portalMessage: `आपकी प्रथम अर्ध-दिवस उपस्थिति दर्ज है${lockSuffix}। ${boundaryFormatted} (मध्यान्ह) के बाद द्वितीय अर्ध-दिवस में कार्य बंद रहेगा।`,
        studentAttendanceBlockMessage: null,
        homeworkBlockMessage: null,
        needsQuickAttendancePopup: false,
        shouldRedirectToStaffAttendance: false
      };
    }
    const msg = `आज आपकी उपस्थिति केवल प्रथम अर्ध-दिवस (Half-Day) तक ही दर्ज है। द्वितीय अर्ध-दिवस (${boundaryFormatted} के बाद) में अनुपस्थित/अवकाश होने के कारण आप अभी विद्यार्थी उपस्थिति या गृहकार्य सेव नहीं कर सकते${lockSuffix}।`;
    return {
      isMarked: true,
      isEffectivePresentNow: false,
      isLockedByAdmin,
      isSecondHalf,
      halfDayBoundaryMinutes,
      m1,
      m2,
      statusLabel: "प्रथम अर्ध-दिवस पूर्ण (अभी बंद)",
      portalMessage: msg,
      studentAttendanceBlockMessage: msg,
      homeworkBlockMessage: msg,
      needsQuickAttendancePopup: false,
      shouldRedirectToStaffAttendance: !isLockedByAdmin
    };
  }

  if (!m1Present && m2Present) {
    if (isSecondHalf) {
      return {
        isMarked: true,
        isEffectivePresentNow: true,
        isLockedByAdmin,
        isSecondHalf,
        halfDayBoundaryMinutes,
        m1,
        m2,
        statusLabel: "द्वितीय अर्ध-दिवस (HD / P)",
        portalMessage: `आपकी द्वितीय अर्ध-दिवस उपस्थिति दर्ज है${lockSuffix}।`,
        studentAttendanceBlockMessage: null,
        homeworkBlockMessage: null,
        needsQuickAttendancePopup: false,
        shouldRedirectToStaffAttendance: false
      };
    }
    const msg = `आज आपकी उपस्थिति केवल द्वितीय अर्ध-दिवस (${boundaryFormatted} / 5वें कालांश से) में दर्ज है। अभी प्रथम अर्ध-दिवस में आप विद्यार्थी उपस्थिति या गृहकार्य सेव नहीं कर सकते${lockSuffix}।`;
    return {
      isMarked: true,
      isEffectivePresentNow: false,
      isLockedByAdmin,
      isSecondHalf,
      halfDayBoundaryMinutes,
      m1,
      m2,
      statusLabel: "द्वितीय अर्ध-दिवस (अभी बंद)",
      portalMessage: msg,
      studentAttendanceBlockMessage: msg,
      homeworkBlockMessage: msg,
      needsQuickAttendancePopup: false,
      shouldRedirectToStaffAttendance: !isLockedByAdmin
    };
  }

  const isLeave = m1 === "LEAVE" || m2 === "LEAVE";
  const statusWord = isLeave ? "अवकाश (CL / Leave)" : "अनुपस्थित (Absent)";
  const msg = isLockedByAdmin
    ? `आज आपकी उपस्थिति Admin द्वारा ${statusWord} दर्ज की गई है। इसे आप स्वयं नहीं बदल सकते और न ही आज विद्यार्थी उपस्थिति या गृहकार्य सेव कर सकते हैं।`
    : `आज आपकी उपस्थिति ${statusWord} दर्ज है। जब तक आपकी उपस्थिति Present नहीं होती, आप विद्यार्थी उपस्थिति या गृहकार्य सेव नहीं कर सकते।`;

  return {
    isMarked: true,
    isEffectivePresentNow: false,
    isLockedByAdmin,
    isSecondHalf,
    halfDayBoundaryMinutes,
    m1,
    m2,
    statusLabel: isLeave ? "अवकाश (CL/L)" : "अनुपस्थित (A)",
    portalMessage: msg,
    studentAttendanceBlockMessage: msg,
    homeworkBlockMessage: msg,
    needsQuickAttendancePopup: false,
    shouldRedirectToStaffAttendance: !isLockedByAdmin
  };
}

export function understoodOkLabel(gender) {
  const g = String(gender || "").trim().toLowerCase();
  if (g === "female" || g === "f" || g.includes("महिला") || g.includes("स्त्री") || g.includes("girl") || g.includes("woman")) {
    return "समझ गई (OK)";
  }
  return "समझ गया (OK)";
}

export function evaluateWebTeacherDateHomeworkPolicy(dateIso, attendanceRecord, isDateHoliday = false) {
  if (isDateHoliday) {
    return {
      isAllowed: false,
      message: "चुनी गई दिनांक को रविवार/अवकाश होने के कारण गृहकार्य चेक सेव नहीं किया जा सकता।"
    };
  }
  if (!attendanceRecord) {
    return {
      isAllowed: false,
      message: `चुनी गई दिनांक (${dateIso}) को आपकी शिक्षक उपस्थिति दर्ज नहीं है। पहले उस दिन की उपस्थिति दर्ज होना आवश्यक है।`
    };
  }
  const m1 = String(attendanceRecord.meeting1Status || attendanceRecord.status || "").trim().toUpperCase();
  const m2 = String(attendanceRecord.meeting2Status || attendanceRecord.status || "").trim().toUpperCase();
  const isP = (s) => s === "PRESENT" || s === "P" || s === "HALF_DAY" || s === "HD" || s === "LATE";
  const isL = (s) => s === "LEAVE" || s === "CL" || s === "L" || s === "SICK_LEAVE" || s === "MEDICAL_LEAVE" || s === "ON_LEAVE";
  if (isP(m1) || isP(m2)) {
    return { isAllowed: true, message: "" };
  }
  const statusWord = (isL(m1) || isL(m2)) ? "अवकाश (Leave / CL)" : "अनुपस्थित (Absent)";
  return {
    isAllowed: false,
    message: `चुनी गई दिनांक (${dateIso}) को आपकी उपस्थिति ${statusWord} दर्ज है। इसलिए उस दिन के लिए गृहकार्य चेक सेव नहीं किया जा सकता।`
  };
}

export function sortActiveSchoolBusRoutes(busRoutes = []) {
  return (busRoutes || [])
    .filter((r) => r && r.isActive !== false)
    .slice()
    .sort((a, b) => {
      const na = Number((String(a.routeName || "").match(/(\d+)/) || [])[1] || 999999);
      const nb = Number((String(b.routeName || "").match(/(\d+)/) || [])[1] || 999999);
      if (na !== nb) return na - nb;
      return Number(a.id || 0) - Number(b.id || 0);
    })
    .slice(0, 10);
}

export function parseBusRouteTimingsMap(timingNode, profile = "SUMMER") {
  const out = new Map();
  if (!timingNode || typeof timingNode !== "object") return out;
  const pKey = String(profile || "SUMMER").trim().toUpperCase() === "WINTER" ? "winter" : "summer";
  const container = timingNode.bus_route_timings || timingNode.busRouteTimings || null;
  if (!container || typeof container !== "object") return out;
  const listOrObj = container[pKey] || container[pKey.toUpperCase()] || null;
  if (!listOrObj) return out;
  const entries = Array.isArray(listOrObj) ? listOrObj : Object.values(listOrObj);
  entries.forEach((item) => {
    if (!item || typeof item !== "object") return;
    const rid = Number(item.routeId || 0);
    if (rid <= 0) return;
    out.set(rid, {
      routeId: rid,
      routeName: String(item.routeName || "").trim(),
      morningStartTime: String(item.morningStartTime || "").trim(),
      morningSchoolArrival: String(item.morningSchoolArrival || "").trim(),
      eveningSchoolDeparture: String(item.eveningSchoolDeparture || "").trim(),
      eveningLastStopArrival: String(item.eveningLastStopArrival || "").trim()
    });
  });
  return out;
}

export function getDefaultBusRouteTimingEntry(route, timingNode, profile = "SUMMER") {
  const rid = Number(route?.id || 0);
  const rName = String(route?.routeName || `Route ${rid}`).trim();
  const saved = parseBusRouteTimingsMap(timingNode, profile).get(rid);
  const isWinter = String(profile || "SUMMER").trim().toUpperCase() === "WINTER";
  const parsedStops = bellParseStopTimings(route?.stops, route?.stopTimingsJson);
  const schoolStop = parsedStops.find((st) => {
    const sn = String(st.stopName || "").toLowerCase();
    return sn.includes("school") || sn.includes("gate") || sn.includes("स्कूल") || sn.includes("विद्यालय");
  });
  const firstStop = parsedStops[0] || null;
  const lastStop = parsedStops.length > 0 ? parsedStops[parsedStops.length - 1] : null;
  return {
    routeId: rid,
    routeName: rName,
    morningStartTime: saved?.morningStartTime || firstStop?.morningTime || (isWinter ? "08:50 AM" : "06:50 AM"),
    morningSchoolArrival: saved?.morningSchoolArrival || schoolStop?.morningTime || (isWinter ? "09:25 AM" : "07:25 AM"),
    eveningSchoolDeparture: saved?.eveningSchoolDeparture || schoolStop?.eveningTime || firstStop?.eveningTime || (isWinter ? "03:55 PM" : "01:55 PM"),
    eveningLastStopArrival: saved?.eveningLastStopArrival || lastStop?.eveningTime || (isWinter ? "04:30 PM" : "02:30 PM")
  };
}

export function getEffectiveBusRouteEveningDepartureMinutes(route, timingNode, profile = null) {
  const activeProf = profile || String(timingNode?.active_profile || timingNode?.activeProfile || "SUMMER").trim().toUpperCase();
  const rid = Number(route?.id || 0);
  const saved = parseBusRouteTimingsMap(timingNode, activeProf).get(rid);
  if (saved && saved.eveningSchoolDeparture) {
    const m = parseTimeToMinutesOfDay(saved.eveningSchoolDeparture);
    if (m !== null) return m;
  }
  const parsedStops = bellParseStopTimings(route?.stops, route?.stopTimingsJson);
  if (parsedStops.length > 0) {
    const schoolStop = parsedStops.find((st) => {
      const sn = String(st.stopName || "").toLowerCase();
      return sn.includes("school") || sn.includes("gate") || sn.includes("स्कूल") || sn.includes("विद्यालय");
    }) || parsedStops[0];
    const m = parseTimeToMinutesOfDay(schoolStop.eveningTime);
    if (m !== null) return m;
  }
  return null;
}

function toHtmlTimeInputValue(timeStr) {
  const mins = parseTimeToMinutesOfDay(timeStr);
  if (mins === null) return "07:00";
  const h = String(Math.floor(mins / 60) % 24).padStart(2, "0");
  const m = String(mins % 60).padStart(2, "0");
  return `${h}:${m}`;
}

function fromHtmlTimeInputTo12Hour(hhmm) {
  const mins = parseTimeToMinutesOfDay(hhmm);
  if (mins === null) return "";
  return formatMinutesTo12Hour(mins);
}

// ==================== OFFLINE AUTOMATED SCHOOL BELL + HINDI TTS ENGINE ====================
const BELL_GITHUB_CONTENTS_URL = "https://api.github.com/repos/vidya-track/school/contents/sound";
const BELL_GITHUB_RAW_BASE = "https://raw.githubusercontent.com/vidya-track/school/main/sound/";
const BELL_CACHE_NAME = "vidyatrack-school-bells-v1";
const BELL_META_STORAGE_KEY = "vt_bell_sound_meta_v1";
const BELL_FIRED_STORAGE_KEY = "vt_bell_fired_v1";
const BELL_AUDIO_EXTS = new Set(["mp3", "wav", "ogg", "m4a", "aac", "flac", "webm"]);
const BELL_CORE_KEYS = [
  "school_start", "prayer",
  "first", "second", "third", "fourth",
  "lunch_start", "lunch_end",
  "fifth", "sixth", "seventh", "eighth",
  "school_end"
];
const BELL_ROUTE_KEYS = [
  "route_one", "route_two", "route_three", "route_four", "route_five",
  "route_six", "route_seven", "route_eight", "route_nine", "route_ten"
];
const BELL_LOGICAL_KEYS = [...BELL_CORE_KEYS, ...BELL_ROUTE_KEYS];
const BELL_RAW_FALLBACKS = {
  school_start: ["school start.mp3", "school_start.mp3", "school-start.mp3", "school start.wav"],
  prayer: ["prayer.mp3", "prarthna.mp3", "prayer.wav"],
  first: ["first.mp3", "first period.mp3", "first_period.mp3", "period 1.mp3", "1.mp3", "first.wav"],
  second: ["second.mp3", "second period.mp3", "second_period.mp3", "period 2.mp3", "2.mp3", "second.wav"],
  third: ["third.mp3", "third period.mp3", "third_period.mp3", "period 3.mp3", "3.mp3", "third.wav"],
  fourth: ["fourth.mp3", "fourth period.mp3", "fourth_period.mp3", "period 4.mp3", "4.mp3", "fourth.wav"],
  lunch_start: ["lunch start.mp3", "lunch_start.mp3", "lunch-start.mp3", "lunch.mp3", "lunch start.wav"],
  lunch_end: ["lunch end.mp3", "lunch_end.mp3", "lunch-end.mp3", "lunch end.wav"],
  fifth: ["fifth.mp3", "fifth period.mp3", "fifth_period.mp3", "period 5.mp3", "5.mp3", "fifth.wav"],
  sixth: ["sixth.mp3", "sixth period.mp3", "sixth_period.mp3", "period 6.mp3", "6.mp3", "sixth.wav"],
  seventh: ["seventh.mp3", "seventh period.mp3", "seventh_period.mp3", "period 7.mp3", "7.mp3", "seventh.wav"],
  eighth: ["eighth.mp3", "eighth period.mp3", "eighth_period.mp3", "period 8.mp3", "8.mp3", "eighth.wav"],
  school_end: ["school end.mp3", "school_end.mp3", "school-end.mp3", "school end.wav"],
  route_one: ["route one.mp3", "route_one.mp3", "route-one.mp3", "route 1.mp3", "route_1.mp3", "route one.wav"],
  route_two: ["route two.mp3", "route_two.mp3", "route-two.mp3", "route 2.mp3", "route_2.mp3", "route two.wav"],
  route_three: ["route three.mp3", "route_three.mp3", "route-three.mp3", "route 3.mp3", "route_3.mp3", "route three.wav"],
  route_four: ["route four.mp3", "route_four.mp3", "route-four.mp3", "route 4.mp3", "route_4.mp3", "route four.wav"],
  route_five: ["route five.mp3", "route_five.mp3", "route-five.mp3", "route 5.mp3", "route_5.mp3", "route five.wav"],
  route_six: ["route six.mp3", "route_six.mp3", "route-six.mp3", "route 6.mp3", "route_6.mp3", "route six.wav"],
  route_seven: ["route seven.mp3", "route_seven.mp3", "route-seven.mp3", "route 7.mp3", "route_7.mp3", "route seven.wav"],
  route_eight: ["route eight.mp3", "route_eight.mp3", "route-eight.mp3", "route 8.mp3", "route_8.mp3", "route eight.wav"],
  route_nine: ["route nine.mp3", "route_nine.mp3", "route-nine.mp3", "route 9.mp3", "route_9.mp3", "route nine.wav"],
  route_ten: ["route ten.mp3", "route_ten.mp3", "route-ten.mp3", "route 10.mp3", "route_10.mp3", "route ten.wav"]
};
const BELL_PERIOD_KEYS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"];
const BELL_HINDI_ORDINALS = ["पहला", "दूसरा", "तीसरा", "चौथा", "पांचवां", "छठा", "सातवां", "आठवां"];
const BELL_HINDI_TITLES = ["प्रथम", "द्वितीय", "तृतीय", "चतुर्थ", "पांचवां", "छठा", "सातवां", "आठवां"];

let _bellState = {
  session: null,
  timerId: null,
  syncPromise: null,
  downloadPromise: null,
  audioCtx: null,
  unlocked: false,
  playing: false,
  eligible: false,
  isHoliday: false,
  holidayReason: "",
  needsTeacherPresent: false,
  allowVoice: false,
  events: [],
  activeSchoolRouteKeys: [],
  cachedKeys: {}
};

function bellLocalIso(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function bellToIsoDate(raw) {
  if (raw === null || raw === undefined) return "";
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 946684800000) {
    return bellLocalIso(new Date(raw));
  }
  const s = String(raw).trim();
  if (!s) return "";
  let m = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:[T\s].*)?$/);
  if (m) return `${m[1]}-${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}`;
  m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:[T\s].*)?$/);
  if (m) return `${m[3]}-${String(m[2]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
  const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  m = s.match(/^(\d{1,2})[\s\-/]([A-Za-z]{3,9})[\s\-/,]+(\d{4})$/);
  if (m && months[m[2].slice(0, 3).toLowerCase()]) {
    return `${m[3]}-${String(months[m[2].slice(0, 3).toLowerCase()]).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`;
  }
  return "";
}

function bellNormalizeStem(name) {
  return String(name || "")
    .replace(/\.[^/.]+$/, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function bellResolveLogicalKeys(fileName) {
  const norm = bellNormalizeStem(fileName);
  if (!norm) return [];
  const out = [];
  const exactMap = {
    school_start: "school_start", schoolstart: "school_start", start_school: "school_start", opening: "school_start",
    prayer: "prayer", prarthna: "prayer", assembly: "prayer",
    first: "first", "1": "first", "1st": "first", first_period: "first", period_1: "first", period_first: "first",
    second: "second", "2": "second", "2nd": "second", second_period: "second", period_2: "second", period_second: "second",
    third: "third", "3": "third", "3rd": "third", third_period: "third", period_3: "third", period_third: "third",
    fourth: "fourth", "4": "fourth", "4th": "fourth", fourth_period: "fourth", period_4: "fourth", period_fourth: "fourth",
    lunch_start: "lunch_start", lunchstart: "lunch_start", lunch: "lunch_start", interval_start: "lunch_start", recess_start: "lunch_start",
    lunch_end: "lunch_end", lunchend: "lunch_end", interval_end: "lunch_end", recess_end: "lunch_end", after_lunch: "lunch_end",
    fifth: "fifth", "5": "fifth", "5th": "fifth", fifth_period: "fifth", period_5: "fifth", period_fifth: "fifth",
    sixth: "sixth", "6": "sixth", "6th": "sixth", sixth_period: "sixth", period_6: "sixth", period_sixth: "sixth",
    seventh: "seventh", "7": "seventh", "7th": "seventh", seventh_period: "seventh", period_7: "seventh", period_seventh: "seventh",
    eighth: "eighth", "8": "eighth", "8th": "eighth", eighth_period: "eighth", period_8: "eighth", period_eighth: "eighth",
    school_end: "school_end", schoolend: "school_end", end_school: "school_end", closing: "school_end", dismissal: "school_end", chhutti: "school_end",
    route_one: "route_one", routeone: "route_one", route_1: "route_one", route1: "route_one", bus_route_1: "route_one", bus_1: "route_one",
    route_two: "route_two", routetwo: "route_two", route_2: "route_two", route2: "route_two", bus_route_2: "route_two", bus_2: "route_two",
    route_three: "route_three", routethree: "route_three", route_3: "route_three", route3: "route_three", bus_route_3: "route_three", bus_3: "route_three",
    route_four: "route_four", routefour: "route_four", route_4: "route_four", route4: "route_four", bus_route_4: "route_four", bus_4: "route_four",
    route_five: "route_five", routefive: "route_five", route_5: "route_five", route5: "route_five", bus_route_5: "route_five", bus_5: "route_five",
    route_six: "route_six", routesix: "route_six", route_6: "route_six", route6: "route_six", bus_route_6: "route_six", bus_6: "route_six",
    route_seven: "route_seven", routeseven: "route_seven", route_7: "route_seven", route7: "route_seven", bus_route_7: "route_seven", bus_7: "route_seven",
    route_eight: "route_eight", routeeight: "route_eight", route_8: "route_eight", route8: "route_eight", bus_route_8: "route_eight", bus_8: "route_eight",
    route_nine: "route_nine", routenine: "route_nine", route_9: "route_nine", route9: "route_nine", bus_route_9: "route_nine", bus_9: "route_nine",
    route_ten: "route_ten", routeten: "route_ten", route_10: "route_ten", route10: "route_ten", bus_route_10: "route_ten", bus_10: "route_ten"
  };
  if (exactMap[norm]) out.push(exactMap[norm]);
  if (out.length === 0) {
    BELL_LOGICAL_KEYS.forEach((k) => { if (norm.includes(k)) out.push(k); });
  }
  out.push(norm);
  return Array.from(new Set(out));
}

function bellLoadMeta() {
  try {
    const raw = localStorage.getItem(BELL_META_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      keyToUrl: parsed.keyToUrl && typeof parsed.keyToUrl === "object" ? parsed.keyToUrl : {},
      shas: parsed.shas && typeof parsed.shas === "object" ? parsed.shas : {},
      lastSyncMs: Number(parsed.lastSyncMs || 0)
    };
  } catch (_) {
    return { keyToUrl: {}, shas: {}, lastSyncMs: 0 };
  }
}

function bellSaveMeta(meta) {
  try {
    localStorage.setItem(BELL_META_STORAGE_KEY, JSON.stringify(meta));
  } catch (_) {}
}

function bellUpdateHeaderButtonUi() {
  const btn = document.getElementById("shellBellBtn");
  if (!btn) return;
  if (_bellState.isHoliday) {
    btn.title = `स्कूल बेल (${_bellState.holidayReason || "अवकाश"})`;
    btn.textContent = "🔔 अवकाश";
  } else if (_bellState.needsTeacherPresent) {
    btn.title = "स्कूल बेल (पहले आज की Present हाजिरी दर्ज करें)";
    btn.textContent = "🔕 हाजिरी शेष";
  } else if (_bellState.eligible) {
    const cnt = BELL_LOGICAL_KEYS.filter((k) => Boolean(_bellState.cachedKeys[k])).length;
    btn.title = `स्वचालित स्कूल बेल सक्रिय (${cnt}/${BELL_LOGICAL_KEYS.length} ऑफ़लाइन)`;
    btn.textContent = _bellState.playing ? "🔔 बज रही है" : "🔔 बेल सक्रिय";
  } else {
    btn.title = "स्कूल बेल स्थिति";
    btn.textContent = "🔔 बेल";
  }
}

function bellDetectPeriodNumber(rawName) {
  const n = String(rawName || "").trim().toLowerCase();
  if (n.includes("प्रथम") || n.includes("first") || n.includes("1")) return 1;
  if (n.includes("द्वितीय") || n.includes("second") || n.includes("2")) return 2;
  if (n.includes("तृतीय") || n.includes("third") || n.includes("3")) return 3;
  if (n.includes("चतुर्थ") || n.includes("fourth") || n.includes("4")) return 4;
  if (n.includes("पांचव") || n.includes("पाँचव") || n.includes("पंचम") || n.includes("fifth") || n.includes("5")) return 5;
  if (n.includes("छठ") || n.includes("षष्ठ") || n.includes("sixth") || n.includes("6")) return 6;
  if (n.includes("सातव") || n.includes("सप्तम") || n.includes("seventh") || n.includes("7")) return 7;
  if (n.includes("आठव") || n.includes("अष्टम") || n.includes("eighth") || n.includes("8")) return 8;
  return 0;
}

function bellParseStopTimings(stopsStr, stopTimingsJson) {
  const stops = [];
  if (stopTimingsJson) {
    try {
      const parsed = typeof stopTimingsJson === "string" ? JSON.parse(stopTimingsJson) : stopTimingsJson;
      if (Array.isArray(parsed)) {
        parsed.forEach((o) => {
          const nm = String(o?.stopName || o?.name || "").trim();
          const ev = String(o?.eveningTime || o?.evening || "").trim();
          if (nm || ev) stops.push({ stopName: nm, eveningTime: ev });
        });
      }
    } catch (_) {}
  }
  if (stops.length === 0 && stopsStr) {
    String(stopsStr).split(",").map((s) => s.trim()).filter(Boolean).forEach((s) => {
      stops.push({ stopName: s, eveningTime: "" });
    });
  }
  return stops;
}

export async function downloadAllSchoolBellSoundsOffline(forceRefresh = false) {
  if (_bellState.downloadPromise) return _bellState.downloadPromise;
  _bellState.downloadPromise = (async () => {
    const meta = bellLoadMeta();
    const cachedLogicalCount = BELL_LOGICAL_KEYS.filter((k) => Boolean(meta.keyToUrl[k])).length;
    if (!forceRefresh && cachedLogicalCount >= 13 && (Date.now() - meta.lastSyncMs) < 6 * 3600 * 1000) {
      _bellState.cachedKeys = { ...meta.keyToUrl };
      bellUpdateHeaderButtonUi();
      return meta;
    }

    const cache = typeof caches !== "undefined" ? await caches.open(BELL_CACHE_NAME).catch(() => null) : null;
    const cacheAudioUrl = async (url, sha = "") => {
      try {
        if (cache && !forceRefresh) {
          const existing = await cache.match(url).catch(() => null);
          if (existing && (!sha || meta.shas[url] === sha)) return true;
        }
        const resp = await fetch(url, { mode: "cors", cache: forceRefresh ? "reload" : "default" });
        if (!resp.ok) return false;
        const ct = String(resp.headers.get("content-type") || "").toLowerCase();
        if (ct.includes("text/html")) return false;
        if (cache) {
          await cache.put(url, resp.clone());
        }
        if (sha) meta.shas[url] = sha;
        return true;
      } catch (_) {
        return false;
      }
    };

    let apiOk = false;
    try {
      const res = await fetch(BELL_GITHUB_CONTENTS_URL, {
        headers: { Accept: "application/vnd.github+json" },
        mode: "cors"
      });
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list)) {
          apiOk = true;
          for (const item of list) {
            if (!item || item.type !== "file") continue;
            const name = String(item.name || "").trim();
            const ext = name.split(".").pop()?.toLowerCase() || "";
            if (!BELL_AUDIO_EXTS.has(ext)) continue;
            const dlUrl = item.download_url || `${BELL_GITHUB_RAW_BASE}${encodeURIComponent(name)}`;
            const ok = await cacheAudioUrl(dlUrl, String(item.sha || ""));
            if (ok) {
              bellResolveLogicalKeys(name).forEach((k) => { meta.keyToUrl[k] = dlUrl; });
            }
          }
        }
      }
    } catch (_) {}

    if (!apiOk || BELL_LOGICAL_KEYS.some((k) => !meta.keyToUrl[k])) {
      for (const key of BELL_LOGICAL_KEYS) {
        if (!forceRefresh && meta.keyToUrl[key]) {
          if (!cache || (await cache.match(meta.keyToUrl[key]).catch(() => null))) continue;
        }
        const cands = BELL_RAW_FALLBACKS[key] || [];
        for (const cand of cands) {
          const url = `${BELL_GITHUB_RAW_BASE}${encodeURIComponent(cand)}`;
          const ok = await cacheAudioUrl(url);
          if (ok) {
            meta.keyToUrl[key] = url;
            break;
          }
        }
      }
    }

    meta.lastSyncMs = Date.now();
    bellSaveMeta(meta);
    _bellState.cachedKeys = { ...meta.keyToUrl };
    bellUpdateHeaderButtonUi();
    return meta;
  })().finally(() => {
    _bellState.downloadPromise = null;
  });
  return _bellState.downloadPromise;
}

let _bellSpeechUnlocked = false;
function unlockBellAudioContext() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      if (!_bellState.audioCtx) _bellState.audioCtx = new AudioCtx();
      if (_bellState.audioCtx.state === "suspended") {
        _bellState.audioCtx.resume().catch(() => {});
      }
      // iOS Safari: play a tiny silent buffer once to unlock hardware audio route
      if (!_bellState.unlocked && _bellState.audioCtx) {
        try {
          const buf = _bellState.audioCtx.createBuffer(1, 1, 22050);
          const src = _bellState.audioCtx.createBufferSource();
          src.buffer = buf;
          src.connect(_bellState.audioCtx.destination);
          src.start(0);
        } catch (_) {}
      }
    }
    // iOS Safari: prime speechSynthesis inside a user gesture so scheduled period TTS is permitted
    if (!_bellSpeechUnlocked && typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.getVoices?.();
        const primer = new SpeechSynthesisUtterance(" ");
        primer.volume = 0;
        primer.rate = 1;
        primer.lang = "hi-IN";
        window.__vtSpeechPrimer = primer;
        window.speechSynthesis.speak(primer);
        window.speechSynthesis.resume?.();
        _bellSpeechUnlocked = true;
      } catch (_) {}
    }
    _bellState.unlocked = true;
  } catch (_) {}
}

function playFallbackWebBellChime() {
  return new Promise((resolve) => {
    try {
      unlockBellAudioContext();
      const ctx = _bellState.audioCtx;
      if (!ctx) { resolve(); return; }
      const ringAt = (freq, startOff, dur) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.001, ctx.currentTime + startOff);
        gain.gain.exponentialRampToValueAtTime(0.28, ctx.currentTime + startOff + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOff + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + startOff);
        osc.stop(ctx.currentTime + startOff + dur + 0.03);
      };
      ringAt(784, 0, 0.5);
      ringAt(988, 0.55, 0.55);
      ringAt(1174.66, 1.15, 0.85);
      setTimeout(resolve, 2100);
    } catch (_) {
      resolve();
    }
  });
}

function syncBellModalPlayButtons() {
  const modal = document.getElementById("vtBellStatusModal");
  if (!modal) return;
  const activeKey = _bellState.manualPlayingKey || null;
  modal.querySelectorAll(".vt-manual-bell-btn").forEach((btn) => {
    const key = btn.getAttribute("data-bell-key");
    const title = btn.getAttribute("data-bell-title") || "स्कूल बेल";
    const isThisPlaying = Boolean(activeKey && key === activeKey);
    btn.disabled = false;
    if (isThisPlaying) {
      btn.textContent = "⏸ रोकें";
      btn.setAttribute("aria-label", `${title} रोकें`);
      btn.style.background = "#c2410c";
      btn.style.color = "#ffffff";
      btn.style.borderColor = "#9a3412";
    } else {
      btn.textContent = "▶ बजाएं";
      btn.setAttribute("aria-label", `${title} बजाएं`);
      btn.style.background = "";
      btn.style.color = "";
      btn.style.borderColor = "";
    }
  });
}

function stopActiveBellPlayback() {
  _bellState.playToken = (_bellState.playToken || 0) + 1;
  if (_bellState.activeAudio) {
    try {
      _bellState.activeAudio.pause();
      _bellState.activeAudio.currentTime = 0;
    } catch (_) {}
    _bellState.activeAudio = null;
  }
  if (typeof _bellState.activeAudioDone === "function") {
    const fn = _bellState.activeAudioDone;
    _bellState.activeAudioDone = null;
    try { fn(false); } catch (_) {}
  }
  try { window.speechSynthesis?.cancel(); } catch (_) {}
  _bellState.manualPlayingKey = null;
  _bellState.playing = false;
  bellUpdateHeaderButtonUi();
  syncBellModalPlayButtons();
}

async function playSingleBellAudioKey(key) {
  const meta = bellLoadMeta();
  const url = meta.keyToUrl[key] || _bellState.cachedKeys[key] || "";
  if (!url) return false;

  let playSrc = url;
  let revokeUrl = "";
  try {
    if (typeof caches !== "undefined") {
      const cache = await caches.open(BELL_CACHE_NAME).catch(() => null);
      const match = cache ? await cache.match(url).catch(() => null) : null;
      if (match) {
        const blob = await match.blob();
        if (blob && blob.size > 0) {
          revokeUrl = URL.createObjectURL(blob);
          playSrc = revokeUrl;
        }
      }
    }
  } catch (_) {}

  return await new Promise((resolve) => {
    let settled = false;
    let safetyTimer = null;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      if (safetyTimer) clearTimeout(safetyTimer);
      if (_bellState.activeAudioDone === done) _bellState.activeAudioDone = null;
      if (_bellState.activeAudio === audioRef) _bellState.activeAudio = null;
      if (revokeUrl) {
        try { URL.revokeObjectURL(revokeUrl); } catch (_) {}
      }
      resolve(ok);
    };
    let audioRef = null;
    try {
      const audio = new Audio(playSrc);
      audioRef = audio;
      _bellState.activeAudio = audio;
      _bellState.activeAudioDone = done;
      audio.volume = 1.0;
      safetyTimer = setTimeout(() => {
        try { audio.pause(); } catch (_) {}
        done(true);
      }, 30000);
      audio.onended = () => done(true);
      audio.onerror = () => done(false);
      const p = audio.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => done(false));
      }
    } catch (_) {
      done(false);
    }
  });
}

function pickBestHindiVoice() {
  try {
    const voices = window.speechSynthesis.getVoices?.() || [];
    return (
      voices.find((v) => String(v.lang || "").toLowerCase() === "hi-in") ||
      voices.find((v) => String(v.lang || "").toLowerCase().startsWith("hi")) ||
      voices.find((v) => /hindi|lekha|neel/i.test(String(v.name || ""))) ||
      null
    );
  } catch (_) {
    return null;
  }
}

function speakBellHindiAnnouncement(text) {
  if (!text || typeof window === "undefined" || !("speechSynthesis" in window)) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    let settled = false;
    let guard = null;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (guard) clearTimeout(guard);
      window.__vtActiveUtterance = null;
      resolve();
    };
    const startSpeak = () => {
      try {
        window.speechSynthesis.resume?.();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = "hi-IN";
        utter.rate = 0.95;
        utter.pitch = 1.0;
        utter.volume = 1.0;
        const hiVoice = pickBestHindiVoice();
        if (hiVoice) utter.voice = hiVoice;
        // Retain reference globally so iOS Safari GC does not drop onend mid-speech
        window.__vtActiveUtterance = utter;
        guard = setTimeout(finish, 16000);
        utter.onend = finish;
        utter.onerror = finish;
        window.speechSynthesis.speak(utter);
      } catch (_) {
        finish();
      }
    };
    try {
      const needCancelDelay = Boolean(window.speechSynthesis.speaking || window.speechSynthesis.pending);
      if (needCancelDelay) {
        window.speechSynthesis.cancel();
        // iOS Safari drops speak() called synchronously right after cancel()
        setTimeout(startSpeak, 80);
      } else {
        startSpeak();
      }
    } catch (_) {
      finish();
    }
  });
}

async function executeScheduledBellEvent(ev, { manualKey = null } = {}) {
  if (!ev) return;
  if (manualKey) {
    stopActiveBellPlayback();
  } else if (_bellState.playing) {
    return;
  }
  const myToken = (_bellState.playToken || 0) + 1;
  _bellState.playToken = myToken;
  _bellState.playing = true;
  _bellState.manualPlayingKey = manualKey || null;
  bellUpdateHeaderButtonUi();
  syncBellModalPlayButtons();
  try {
    showToast(`🔔 ${ev.eventTitle || "स्कूल बेल"}`);
    let playedAny = false;
    for (const k of ev.soundKeys || []) {
      if (_bellState.playToken !== myToken) break;
      const ok = await playSingleBellAudioKey(k);
      if (ok) playedAny = true;
    }
    if (!playedAny && _bellState.playToken === myToken) {
      await playFallbackWebBellChime();
    }
    if (ev.ttsAnnouncement && _bellState.allowVoice && _bellState.playToken === myToken) {
      await speakBellHindiAnnouncement(ev.ttsAnnouncement);
    }
  } finally {
    if (_bellState.playToken === myToken) {
      _bellState.playing = false;
      _bellState.manualPlayingKey = null;
      bellUpdateHeaderButtonUi();
      syncBellModalPlayButtons();
    }
  }
}

export async function refreshVidyaTrackBellEngine({ forceRefresh = false, triggerOfflineDownload = false } = {}) {
  const session = _bellState.session || getWebSession();
  if (!session || session.role === "PARENTS") return _bellState;
  if (_bellState.syncPromise && !forceRefresh && !triggerOfflineDownload) return _bellState.syncPromise;

  _bellState.syncPromise = (async () => {
    try {
      const [timingNode, holidays, busRoutes, periods, classes, subjects, teachers, attendance, students, subjectAssignments] = await Promise.all([
        fetchSchoolEntity(session, "School_Timing", forceRefresh).catch(() => null),
        fetchSchoolEntity(session, "holidays", forceRefresh).catch(() => []),
        fetchSchoolEntity(session, "bus_routes", forceRefresh).catch(() => []),
        fetchSchoolEntity(session, "time_table", forceRefresh).catch(() => []),
        fetchSchoolEntity(session, "classes", forceRefresh).catch(() => []),
        fetchSchoolEntity(session, "subjects", forceRefresh).catch(() => []),
        fetchSchoolEntity(session, "teachers", forceRefresh).catch(() => []),
        fetchSchoolEntity(session, "attendance", forceRefresh).catch(() => []),
        fetchSchoolEntity(session, "students", forceRefresh).catch(() => []),
        fetchSchoolEntity(session, "teacher_subject_assignments", forceRefresh).catch(() => [])
      ]);

      const now = new Date();
      const todayIso = bellLocalIso(now);
      const isSunday = now.getDay() === 0;
      let holidayTitle = "";
      (holidays || []).forEach((h) => {
        const s = bellToIsoDate(h.startDate || h.date);
        const e = bellToIsoDate(h.endDate || h.startDate || h.date);
        if (s && todayIso >= s && todayIso <= (e || s)) {
          holidayTitle = String(h.title || h.name || "अवकाश").trim();
        }
      });

      if (isSunday || holidayTitle) {
        _bellState.eligible = false;
        _bellState.isHoliday = true;
        _bellState.holidayReason = isSunday ? "रविवार" : holidayTitle;
        _bellState.needsTeacherPresent = false;
        _bellState.allowVoice = false;
        _bellState.events = [];
        _bellState.cachedKeys = { ...bellLoadMeta().keyToUrl };
        bellUpdateHeaderButtonUi();
        return _bellState;
      }

      const role = String(session.role || "").toUpperCase();
      const isStandardOrAdmin = role === "STANDARD_USER" || Boolean(session.isAdminModeOn);
      const isTeacherOnly = role === "TEACHER" && !session.isAdminModeOn;

      const cleanMob = (v) => String(v || "").replace(/\D/g, "").slice(-10);
      const myTeacher = isTeacherOnly
        ? ((teachers || []).find((t) => Number(session.teacherId) > 0 && Number(t.id) === Number(session.teacherId)) ||
            (teachers || []).find((t) => cleanMob(t.mobileNumber || t.phone) && cleanMob(t.mobileNumber || t.phone) === cleanMob(session.mobileNumber || session.username)) ||
            (teachers || []).find((t) => String(t.fullName || t.name || "").trim().toLowerCase() === String(session.displayName || "").trim().toLowerCase()) ||
            null)
        : null;
      const myTeacherId = Number(myTeacher?.id || session.teacherId || 0);

      let teacherPresentToday = false;
      if (isTeacherOnly && myTeacherId > 0) {
        const recs = (attendance || [])
          .filter((a) =>
            String(a.targetType || "").toUpperCase() === "TEACHER" &&
            Number(a.targetId) === myTeacherId &&
            bellToIsoDate(a.date) === todayIso
          )
          .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
        const evalRes = evaluateWebTeacherDayStatus(recs[0] || null, timingNode, false, now);
        teacherPresentToday = evalRes.isEffectivePresentNow;
      }

      if (!isStandardOrAdmin && (!isTeacherOnly || !teacherPresentToday)) {
        _bellState.eligible = false;
        _bellState.isHoliday = false;
        _bellState.holidayReason = "";
        _bellState.needsTeacherPresent = isTeacherOnly;
        _bellState.allowVoice = false;
        _bellState.events = [];
        _bellState.cachedKeys = { ...bellLoadMeta().keyToUrl };
        bellUpdateHeaderButtonUi();
        return _bellState;
      }

      const allowVoice = isTeacherOnly && myTeacherId > 0;
      const { slots } = resolveActiveTimingSlots(timingNode);
      const cuesByMin = new Map();
      const periodByMin = new Map();
      const addCue = (min, key, title) => {
        if (min === null || min < 0 || min > 1439) return;
        if (!cuesByMin.has(min)) cuesByMin.set(min, []);
        const list = cuesByMin.get(min);
        if (!list.some((x) => x.key === key)) list.push({ key, title });
      };

      const startMins = [];
      const endMins = [];
      slots.forEach((slot) => {
        const stMin = parseTimeToMinutesOfDay(slot.startTime);
        const enMin = parseTimeToMinutesOfDay(slot.endTime);
        if (stMin !== null) startMins.push(stMin);
        if (enMin !== null) endMins.push(enMin);
        const nm = String(slot.name || "").trim().toLowerCase();
        if (nm.includes("प्रार्थना") || nm.includes("prayer") || nm.includes("assembly")) {
          addCue(stMin, "prayer", "प्रार्थना सभा");
        } else if (nm.includes("मध्यान्ह") || nm.includes("अन्तराल") || nm.includes("lunch") || nm.includes("interval") || nm.includes("recess")) {
          addCue(stMin, "lunch_start", "मध्यान्ह अवकाश प्रारंभ");
          addCue(enMin, "lunch_end", "मध्यान्ह अवकाश समाप्त");
        } else {
          const pNum = bellDetectPeriodNumber(nm);
          if (pNum >= 1 && pNum <= 8 && stMin !== null) {
            addCue(stMin, BELL_PERIOD_KEYS[pNum - 1], `${BELL_HINDI_TITLES[pNum - 1]} कालांश`);
            periodByMin.set(stMin, pNum);
          }
        }
      });

      if (startMins.length > 0) {
        const earliest = Math.min(...startMins);
        const list = cuesByMin.get(earliest) || [];
        if (!list.some((x) => x.key === "school_start")) {
          list.unshift({ key: "school_start", title: "विद्यालय प्रारंभ" });
          cuesByMin.set(earliest, list);
        }
      }
      if (endMins.length > 0) {
        addCue(Math.max(...endMins), "school_end", "विद्यालय अवकाश (छुट्टी)");
      }

      // Determine allowed bus route IDs for Teacher role (only routes having >= 1 active student in teacher's classes)
      let allowedTeacherRouteIds = null;
      if (isTeacherOnly && myTeacherId > 0) {
        const myClassIds = new Set();
        (classes || []).forEach((c) => {
          if (Number(c.classTeacherId) === myTeacherId) myClassIds.add(Number(c.id));
        });
        if (Number(myTeacher?.classTeacherOfClassId) > 0) myClassIds.add(Number(myTeacher.classTeacherOfClassId));
        (subjectAssignments || []).forEach((a) => {
          if (Number(a.teacherId) === myTeacherId && Number(a.classId) > 0) myClassIds.add(Number(a.classId));
        });
        (periods || []).forEach((p) => {
          if ((Number(p.teacherId) === myTeacherId || Number(p.secondTeacherId) === myTeacherId) && Number(p.classId) > 0) {
            myClassIds.add(Number(p.classId));
          }
        });
        allowedTeacherRouteIds = new Set();
        (students || []).forEach((st) => {
          if (st && st.isActive !== false && st.isBusUser && Number(st.busRouteId) > 0 && myClassIds.has(Number(st.classId))) {
            allowedTeacherRouteIds.add(Number(st.busRouteId));
          }
        });
      }

      const activeTimingProfile = String(timingNode?.active_profile || timingNode?.activeProfile || "SUMMER").trim().toUpperCase();
      const sortedSchoolRoutes = sortActiveSchoolBusRoutes(busRoutes || []);
      const activeSchoolRouteKeys = sortedSchoolRoutes.map((_, idx) => BELL_ROUTE_KEYS[idx]).filter(Boolean);
      _bellState.activeSchoolRouteKeys = activeSchoolRouteKeys;

      sortedSchoolRoutes.forEach((r, idx) => {
        const rKey = BELL_ROUTE_KEYS[idx];
        if (!rKey) return;
        if (allowedTeacherRouteIds !== null && !allowedTeacherRouteIds.has(Number(r.id))) return;
        const evMin = getEffectiveBusRouteEveningDepartureMinutes(r, timingNode, activeTimingProfile);
        if (evMin === null) return;
        const rName = String(r.routeName || `रूट ${idx + 1}`).trim();
        addCue(evMin, rKey, `बस रूट ${idx + 1} प्रस्थान (${rName})`);
      });

      const classMap = new Map((classes || []).map((c) => [Number(c.id), `${c.className || `Class ${c.id}`}${c.section ? ` (${c.section})` : ""}`]));
      const subjectMap = new Map((subjects || []).map((s) => [Number(s.id), s.subjectName || ""]));
      const engWeekdays = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
      const todayEngDay = engWeekdays[now.getDay()] || "";
      const periodTtsMap = new Map();

      if (allowVoice && todayEngDay && todayEngDay !== "SUNDAY") {
        (periods || []).forEach((p) => {
          const t1 = Number(p.teacherId || 0);
          const t2 = Number(p.secondTeacherId || -1);
          if (t1 !== myTeacherId && t2 !== myTeacherId) return;
          const d = String(p.dayOfWeek || "").trim().toUpperCase();
          const dayOk = !d || d === todayEngDay || d === "ALL" || d === "DAILY" || d === "EVERYDAY" || d.startsWith(todayEngDay.slice(0, 3));
          if (!dayOk) return;
          const pNo = Number(p.periodNumber || 0);
          if (pNo < 1 || pNo > 8 || periodTtsMap.has(pNo)) return;
          const rawClass = String(classMap.get(Number(p.classId)) || p.className || "").trim();
          const rawSub = String(subjectMap.get(Number(p.subjectId)) || p.subjectName || "").trim();
          if (!rawClass && !rawSub) return;
          const cleanClass = (rawClass.startsWith("कक्षा") || /^class\b/i.test(rawClass)) ? rawClass : `कक्षा ${rawClass}`;
          const subPart = rawSub ? `, विषय ${rawSub}` : "";
          periodTtsMap.set(pNo, `आपका ${BELL_HINDI_ORDINALS[pNo - 1]} कालांश, ${cleanClass}${subPart}`);
        });
      }

      const events = Array.from(cuesByMin.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([minuteOfDay, cueList]) => {
          const pNo = periodByMin.get(minuteOfDay);
          return {
            minuteOfDay,
            timeLabel: formatMinutesTo12Hour(minuteOfDay),
            soundKeys: cueList.map((c) => c.key),
            eventTitle: cueList.map((c) => c.title).join(" • "),
            ttsAnnouncement: pNo ? (periodTtsMap.get(pNo) || "") : ""
          };
        });

      _bellState.eligible = true;
      _bellState.isHoliday = false;
      _bellState.holidayReason = "";
      _bellState.needsTeacherPresent = false;
      _bellState.allowVoice = allowVoice;
      _bellState.events = events;

      const meta = bellLoadMeta();
      const missingAny = BELL_LOGICAL_KEYS.filter((k) => !meta.keyToUrl[k]).length > 3;
      if (triggerOfflineDownload || missingAny) {
        downloadAllSchoolBellSoundsOffline(false).catch(() => {});
      } else {
        _bellState.cachedKeys = { ...meta.keyToUrl };
      }
      bellUpdateHeaderButtonUi();
      return _bellState;
    } finally {
      _bellState.syncPromise = null;
    }
  })();
  return _bellState.syncPromise;
}

function checkBellTicker() {
  if (!_bellState.eligible || _bellState.playing || !_bellState.events.length) return;
  const now = new Date();
  const todayIso = bellLocalIso(now);
  const curMin = now.getHours() * 60 + now.getMinutes();
  const schoolPart = _bellState.session?.nodeName || "S";
  const dedupeKey = `${schoolPart}|${todayIso}|${curMin}`;
  try {
    if (localStorage.getItem(BELL_FIRED_STORAGE_KEY) === dedupeKey) return;
  } catch (_) {}
  const matchEv = _bellState.events.find((e) => e.minuteOfDay === curMin);
  if (!matchEv) return;
  try {
    localStorage.setItem(BELL_FIRED_STORAGE_KEY, dedupeKey);
  } catch (_) {}
  executeScheduledBellEvent(matchEv);
}

export function stopVidyaTrackBellEngine() {
  stopActiveBellPlayback();
  if (_bellState.timerId) {
    clearInterval(_bellState.timerId);
    _bellState.timerId = null;
  }
  _bellState.session = null;
  _bellState.eligible = false;
  _bellState.events = [];
  _bellState.allowVoice = false;
  try { window.speechSynthesis?.cancel(); } catch (_) {}
}

const BELL_KEY_LABELS_HI = {
  school_start: "विद्यालय प्रारंभ",
  prayer: "प्रार्थना सभा",
  first: "प्रथम कालांश",
  second: "द्वितीय कालांश",
  third: "तृतीय कालांश",
  fourth: "चतुर्थ कालांश",
  lunch_start: "मध्यान्ह अवकाश प्रारंभ",
  lunch_end: "मध्यान्ह अवकाश समाप्त",
  fifth: "पंचम कालांश",
  sixth: "षष्ठम कालांश",
  seventh: "सप्तम कालांश",
  eighth: "अष्टम कालांश",
  school_end: "विद्यालय अवकाश (छुट्टी)",
  route_one: "बस रूट 1 प्रस्थान",
  route_two: "बस रूट 2 प्रस्थान",
  route_three: "बस रूट 3 प्रस्थान",
  route_four: "बस रूट 4 प्रस्थान",
  route_five: "बस रूट 5 प्रस्थान",
  route_six: "बस रूट 6 प्रस्थान",
  route_seven: "बस रूट 7 प्रस्थान",
  route_eight: "बस रूट 8 प्रस्थान",
  route_nine: "बस रूट 9 प्रस्थान",
  route_ten: "बस रूट 10 प्रस्थान"
};

function extractAudioFileName(urlOrKey) {
  const raw = String(urlOrKey || "").trim();
  if (!raw) return "डिफ़ॉल्ट चाइम";
  try {
    const clean = decodeURIComponent(raw.split("?")[0]);
    const parts = clean.split("/");
    return parts[parts.length - 1] || raw;
  } catch (_) {
    return raw;
  }
}

export function openBellStatusModal() {
  unlockBellAudioContext();
  document.getElementById("vtBellStatusModal")?.remove();
  const overlay = document.createElement("div");
  overlay.className = "modal-overlay open";
  overlay.id = "vtBellStatusModal";

  const renderModalBody = () => {
    const session = _bellState.session || getWebSession();
    const isMgmt = session && (session.role === "STANDARD_USER" || session.role === "ADMIN" || Boolean(session.isAdminModeOn));
    const meta = bellLoadMeta();
    const cachedMap = { ...meta.keyToUrl, ..._bellState.cachedKeys };
    const visibleCatalogKeys = [
      ...BELL_CORE_KEYS,
      ...((_bellState.activeSchoolRouteKeys && _bellState.activeSchoolRouteKeys.length > 0)
        ? _bellState.activeSchoolRouteKeys
        : [])
    ];
    const cachedCnt = visibleCatalogKeys.filter((k) => Boolean(cachedMap[k])).length;

    let statusBanner = "";
    if (_bellState.isHoliday) {
      statusBanner = `<div class="alert-box alert-warn" style="margin-bottom:10px;">📅 आज <strong>${escapeHtml(_bellState.holidayReason)}</strong> (अवकाश) होने के कारण स्वचालित स्कूल बेल बंद है।${isMgmt ? " (आप नीचे से मैन्युअल रूप से कोई भी बेल बजाकर जांच सकते हैं)" : ""}</div>`;
    } else if (_bellState.needsTeacherPresent) {
      statusBanner = `<div class="alert-box alert-danger" style="margin-bottom:10px;">🔒 अध्यापक की आज की <strong>Present</strong> हाजिरी सेव होने के बाद ही स्कूल बेल व हिन्दी पीरियड वॉयस सूचना सक्रिय व ऑफ़लाइन डाउनलोड होगी।</div>`;
    } else if (_bellState.eligible) {
      const modeText = _bellState.allowVoice
        ? "सक्रिय (बेल साउंड + आपके कालांश की हिन्दी वॉयस सूचना)"
        : "सक्रिय (स्कूल व बस रूट बेल साउंड + मैन्युअल प्ले)";
      statusBanner = `<div class="alert-box alert-success" style="margin-bottom:10px;">🔔 <strong>स्कूल बेल सिस्टम:</strong> ${escapeHtml(modeText)}</div>`;
    } else {
      statusBanner = `<div class="alert-box alert-info" style="margin-bottom:10px;">स्कूल बेल जानकारी लोड की जा रही है...</div>`;
    }

    // Build key -> scheduled time label map from active schedule
    const timeByKey = new Map();
    const titleByKey = new Map();
    const ttsByKey = new Map();
    (_bellState.events || []).forEach((ev) => {
      (ev.soundKeys || []).forEach((k) => {
        if (!timeByKey.has(k)) timeByKey.set(k, ev.timeLabel || "—");
        if (!titleByKey.has(k)) titleByKey.set(k, ev.eventTitle || BELL_KEY_LABELS_HI[k] || k);
        if (ev.ttsAnnouncement && !ttsByKey.has(k)) ttsByKey.set(k, ev.ttsAnnouncement);
      });
    });

    const catalogRows = visibleCatalogKeys.map((k) => {
      const url = cachedMap[k] || "";
      const fileName = url ? extractAudioFileName(url) : `${(BELL_RAW_FALLBACKS[k] || [`${k}.mp3`])[0]} (डिफ़ॉल्ट)`;
      const schedTime = timeByKey.get(k) || "—";
      const title = titleByKey.get(k) || BELL_KEY_LABELS_HI[k] || k;
      const tts = ttsByKey.get(k) || "";
      return { key: k, timeLabel: schedTime, title, fileName, isCached: Boolean(url), tts };
    });

    const rowsHtml = isMgmt
      ? `
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>समय</th>
                <th>घंटी / कार्यक्रम</th>
                <th>ऑडियो फ़ाइल</th>
                <th>बजाएं</th>
              </tr>
            </thead>
            <tbody>
              ${catalogRows.map((row) => `
                <tr>
                  <td style="white-space:nowrap;font-weight:700;">${escapeHtml(row.timeLabel)}</td>
                  <td><strong>${escapeHtml(row.title)}</strong></td>
                  <td style="font-size:12px;color:${row.isCached ? "#166534" : "#64748b"};font-weight:600;">
                    ${row.isCached ? "✓ " : ""}${escapeHtml(row.fileName)}
                  </td>
                  <td>
                    <button type="button" class="btn btn-accent btn-sm vt-manual-bell-btn" data-bell-key="${escapeHtml(row.key)}" data-bell-title="${escapeHtml(row.title)}" style="min-height:36px;white-space:nowrap;">▶ बजाएं</button>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      `
      : (_bellState.events.length === 0
        ? `<div class="empty-state" style="padding:16px;">आज के लिए कोई बेल शेड्यूल सक्रिय नहीं है।</div>`
        : `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>समय</th>
                  <th>घंटी / कार्यक्रम</th>
                  ${_bellState.allowVoice ? "<th>हिन्दी वॉयस सूचना</th>" : ""}
                </tr>
              </thead>
              <tbody>
                ${_bellState.events.map((ev) => `
                  <tr>
                    <td style="white-space:nowrap;font-weight:700;">${escapeHtml(ev.timeLabel)}</td>
                    <td>${escapeHtml(ev.eventTitle)}</td>
                    ${_bellState.allowVoice ? `<td style="font-size:12.5px;color:#0f766e;font-weight:600;">${escapeHtml(ev.ttsAnnouncement || "—")}</td>` : ""}
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
        `);

    overlay.innerHTML = `
      <div class="modal-box" style="max-width:680px;">
        <div class="modal-header">
          <h3>🔔 स्कूल बेल समय व साउंड सूची</h3>
          <button type="button" class="btn btn-sm btn-soft" id="vtBellModalCloseX">✕</button>
        </div>
        <div class="modal-body">
          ${statusBanner}
          <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;padding:10px 12px;border:1px solid var(--border);border-radius:10px;background:var(--surface-alt);">
            <div style="font-size:13px;font-weight:700;color:var(--text);">
              ऑफ़लाइन सेव साउंड: <span style="color:var(--primary);">${cachedCnt} / ${visibleCatalogKeys.length}</span>
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-soft btn-sm" id="vtBellDownloadNowBtn">⬇️ साउंड ऑफ़लाइन डाउनलोड</button>
              <button type="button" class="btn btn-accent btn-sm" id="vtBellTestSoundBtn">🔊 टेस्ट बेल</button>
            </div>
          </div>
          ${rowsHtml}
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-primary btn-sm" id="vtBellModalCloseBtn">बंद करें</button>
        </div>
      </div>
    `;

    overlay.querySelector("#vtBellModalCloseX")?.addEventListener("click", () => overlay.remove());
    overlay.querySelector("#vtBellModalCloseBtn")?.addEventListener("click", () => overlay.remove());
    overlay.querySelector("#vtBellDownloadNowBtn")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      btn.textContent = "डाउनलोड हो रहा है...";
      await downloadAllSchoolBellSoundsOffline(true);
      await refreshVidyaTrackBellEngine({ forceRefresh: true, triggerOfflineDownload: true });
      showToast("स्कूल बेल ऑडियो ऑफ़लाइन सुरक्षित किए गए ✓");
      renderModalBody();
    });
    overlay.querySelector("#vtBellTestSoundBtn")?.addEventListener("click", async () => {
      unlockBellAudioContext();
      await executeScheduledBellEvent({
        soundKeys: ["prayer"],
        eventTitle: "टेस्ट स्कूल बेल",
        ttsAnnouncement: _bellState.allowVoice ? "आपका पहला कालांश, कक्षा 10, विषय गणित" : ""
      });
    });
    overlay.querySelectorAll(".vt-manual-bell-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const key = btn.getAttribute("data-bell-key");
        const title = btn.getAttribute("data-bell-title") || "स्कूल बेल";
        unlockBellAudioContext();
        if (_bellState.manualPlayingKey && _bellState.manualPlayingKey === key) {
          stopActiveBellPlayback();
          return;
        }
        await executeScheduledBellEvent(
          {
            soundKeys: [key],
            eventTitle: title,
            ttsAnnouncement: ""
          },
          { manualKey: key }
        );
      });
    });
    syncBellModalPlayButtons();
  };

  renderModalBody();
  document.body.appendChild(overlay);
  syncBellModalPlayButtons();
}

// ==================== BUS ROUTE TIMING SETUP MODAL (SUMMER & WINTER, 1–10 ROUTES) ====================
export async function openBusRouteTimingModal(session, onSaved = null) {
  const s = session || getWebSession();
  if (!s) return;
  document.getElementById("vtBusRouteTimingModal")?.remove();

  const overlay = document.createElement("div");
  overlay.className = "modal-overlay open";
  overlay.id = "vtBusRouteTimingModal";
  // Strictly non-outside-dismissible (do NOT close when clicking backdrop)
  overlay.innerHTML = `
    <div class="modal-box" style="max-width:740px;">
      <div class="modal-header">
        <h3>🚌 बस रूट समय सेटअप (ग्रीष्मकालीन / शीतकालीन)</h3>
        <button type="button" class="btn btn-sm btn-soft" id="vtBusRouteCloseX">✕</button>
      </div>
      <div class="modal-body" id="vtBusRouteModalBody">
        <div class="empty-state" style="padding:20px;">बस रूट व समय लोड हो रहा है...</div>
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-soft btn-sm" id="vtBusRouteCloseBtn">बंद करें</button>
        <button type="button" class="btn btn-primary btn-sm" id="vtBusRouteSaveBtn" disabled>💾 सुरक्षित करें</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  const closeModal = () => overlay.remove();
  overlay.querySelector("#vtBusRouteCloseX")?.addEventListener("click", closeModal);
  overlay.querySelector("#vtBusRouteCloseBtn")?.addEventListener("click", closeModal);

  try {
    const [timingNode, busRoutes] = await Promise.all([
      fetchSchoolEntity(s, "School_Timing", true).catch(() => ({})),
      fetchSchoolEntity(s, "bus_routes", true).catch(() => [])
    ]);
    const activeRoutes = sortActiveSchoolBusRoutes(busRoutes || []);
    let selectedProfile = String(timingNode?.active_profile || timingNode?.activeProfile || "SUMMER").trim().toUpperCase() === "WINTER" ? "WINTER" : "SUMMER";

    const drafts = {
      SUMMER: activeRoutes.map((r) => getDefaultBusRouteTimingEntry(r, timingNode, "SUMMER")),
      WINTER: activeRoutes.map((r) => getDefaultBusRouteTimingEntry(r, timingNode, "WINTER"))
    };

    const bodyEl = overlay.querySelector("#vtBusRouteModalBody");
    const saveBtn = overlay.querySelector("#vtBusRouteSaveBtn");

    const renderBody = () => {
      if (activeRoutes.length === 0) {
        bodyEl.innerHTML = `<div class="alert-box alert-warn">विद्यालय में अभी कोई सक्रिय बस रूट नहीं जुड़ा है। पहले स्कूल बस रूट जोड़ें।</div>`;
        saveBtn.disabled = true;
        return;
      }
      saveBtn.disabled = false;
      const rows = drafts[selectedProfile] || [];
      bodyEl.innerHTML = `
        <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:12px;">
          <div style="display:flex;gap:8px;">
            <button type="button" class="btn btn-sm ${selectedProfile === "SUMMER" ? "btn-primary" : "btn-soft"}" id="vtBrProfSummer">☀️ ग्रीष्मकालीन (Summer)</button>
            <button type="button" class="btn btn-sm ${selectedProfile === "WINTER" ? "btn-primary" : "btn-soft"}" id="vtBrProfWinter">❄️ शीतकालीन (Winter)</button>
          </div>
          <span class="badge badge-info">कुल सक्रिय रूट: ${rows.length} (अधिकतम 10)</span>
        </div>
        <div class="alert-box alert-info" style="margin-bottom:10px;font-size:12.5px;">
          समय चुनने के लिए घड़ी (Time Picker) का उपयोग करें। शाम को <strong>विद्यालय से प्रस्थान</strong> का समय स्वचालित रूट बेल को नियंत्रित करता है।
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;max-height:52vh;overflow-y:auto;padding-right:4px;">
          ${rows.map((entry, idx) => `
            <div style="border:1px solid var(--border);border-radius:12px;padding:10px 12px;background:var(--surface-alt);">
              <div style="font-weight:800;font-size:13.5px;color:var(--primary);margin-bottom:8px;">🚌 Route ${idx + 1} — ${escapeHtml(entry.routeName)}</div>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;">
                <div>
                  <label style="display:block;font-size:11.5px;font-weight:700;color:#1e3a8a;margin-bottom:3px;">सुबह: अन्तिम स्टेशन से प्रस्थान</label>
                  <input type="time" class="vt-br-time-inp" data-vt-clock="24h" data-idx="${idx}" data-field="morningStartTime" value="${escapeHtml(toHtmlTimeInputValue(entry.morningStartTime))}" onkeydown="return false;" style="width:100%;min-height:40px;cursor:pointer;" />
                </div>
                <div>
                  <label style="display:block;font-size:11.5px;font-weight:700;color:#1e3a8a;margin-bottom:3px;">सुबह: विद्यालय आगमन</label>
                  <input type="time" class="vt-br-time-inp" data-vt-clock="24h" data-idx="${idx}" data-field="morningSchoolArrival" value="${escapeHtml(toHtmlTimeInputValue(entry.morningSchoolArrival))}" onkeydown="return false;" style="width:100%;min-height:40px;cursor:pointer;" />
                </div>
                <div>
                  <label style="display:block;font-size:11.5px;font-weight:700;color:#9a3412;margin-bottom:3px;">शाम: विद्यालय से प्रस्थान (बेल)</label>
                  <input type="time" class="vt-br-time-inp" data-vt-clock="24h" data-idx="${idx}" data-field="eveningSchoolDeparture" value="${escapeHtml(toHtmlTimeInputValue(entry.eveningSchoolDeparture))}" onkeydown="return false;" style="width:100%;min-height:40px;cursor:pointer;" />
                </div>
                <div>
                  <label style="display:block;font-size:11.5px;font-weight:700;color:#9a3412;margin-bottom:3px;">शाम: अन्तिम स्टेशन आगमन</label>
                  <input type="time" class="vt-br-time-inp" data-vt-clock="24h" data-idx="${idx}" data-field="eveningLastStopArrival" value="${escapeHtml(toHtmlTimeInputValue(entry.eveningLastStopArrival))}" onkeydown="return false;" style="width:100%;min-height:40px;cursor:pointer;" />
                </div>
              </div>
            </div>
          `).join("")}
        </div>
      `;

      bodyEl.querySelector("#vtBrProfSummer")?.addEventListener("click", () => {
        selectedProfile = "SUMMER";
        renderBody();
      });
      bodyEl.querySelector("#vtBrProfWinter")?.addEventListener("click", () => {
        selectedProfile = "WINTER";
        renderBody();
      });
      bodyEl.querySelectorAll(".vt-br-time-inp").forEach((inp) => {
        inp.addEventListener("change", () => {
          const i = Number(inp.getAttribute("data-idx"));
          const field = inp.getAttribute("data-field");
          const formatted = fromHtmlTimeInputTo12Hour(inp.value);
          if (drafts[selectedProfile][i] && field && formatted) {
            drafts[selectedProfile][i][field] = formatted;
          }
        });
      });
    };

    renderBody();

    saveBtn.addEventListener("click", async () => {
      saveBtn.disabled = true;
      saveBtn.textContent = "सुरक्षित हो रहा है...";
      try {
        const path = resolveSchoolPath(s, "School_Timing/bus_route_timings");
        const pKey = selectedProfile === "WINTER" ? "winter" : "summer";
        await rtdbPatch(s.dataUrl, path, { [pKey]: drafts[selectedProfile] }, s.webApiKey);
        clearEntityCache(s, "School_Timing");
        await refreshVidyaTrackBellEngine({ forceRefresh: true, triggerOfflineDownload: false }).catch(() => {});
        const pHi = selectedProfile === "WINTER" ? "शीतकालीन (Winter)" : "ग्रीष्मकालीन (Summer)";
        showToast(`${pHi} बस रूट समय सफलतापूर्वक सुरक्षित किया गया ✓`);
        closeModal();
        if (typeof onSaved === "function") onSaved(selectedProfile, drafts[selectedProfile]);
      } catch (err) {
        showToast(`समय सुरक्षित करने में त्रुटि: ${err?.message || err}`, true);
        saveBtn.disabled = false;
        saveBtn.textContent = "💾 सुरक्षित करें";
      }
    });
  } catch (err) {
    const bodyEl = overlay.querySelector("#vtBusRouteModalBody");
    if (bodyEl) bodyEl.innerHTML = `<div class="alert-box alert-danger">डेटा लोड करने में त्रुटि: ${escapeHtml(err?.message || String(err))}</div>`;
  }
}

// ==================== PURE-JS OFFLINE UPI QR CODE SVG GENERATOR (ISO/IEC 18004 EC-M) ====================
const VT_QR_EC_M_SPECS = [
  null,
  { ver: 1, total: 26, data: 16, ecPerBlk: 10, g1Cnt: 1, g1Len: 16, g2Cnt: 0, g2Len: 0, align: [] },
  { ver: 2, total: 44, data: 28, ecPerBlk: 16, g1Cnt: 1, g1Len: 28, g2Cnt: 0, g2Len: 0, align: [6, 18] },
  { ver: 3, total: 70, data: 44, ecPerBlk: 26, g1Cnt: 1, g1Len: 44, g2Cnt: 0, g2Len: 0, align: [6, 22] },
  { ver: 4, total: 100, data: 64, ecPerBlk: 18, g1Cnt: 2, g1Len: 32, g2Cnt: 0, g2Len: 0, align: [6, 26] },
  { ver: 5, total: 134, data: 86, ecPerBlk: 24, g1Cnt: 2, g1Len: 43, g2Cnt: 0, g2Len: 0, align: [6, 30] },
  { ver: 6, total: 172, data: 108, ecPerBlk: 16, g1Cnt: 4, g1Len: 27, g2Cnt: 0, g2Len: 0, align: [6, 34] },
  { ver: 7, total: 196, data: 124, ecPerBlk: 18, g1Cnt: 4, g1Len: 31, g2Cnt: 0, g2Len: 0, align: [6, 22, 38] },
  { ver: 8, total: 242, data: 154, ecPerBlk: 22, g1Cnt: 2, g1Len: 38, g2Cnt: 2, g2Len: 39, align: [6, 24, 42] },
  { ver: 9, total: 292, data: 182, ecPerBlk: 22, g1Cnt: 3, g1Len: 36, g2Cnt: 2, g2Len: 37, align: [6, 26, 46] },
  { ver: 10, total: 346, data: 216, ecPerBlk: 26, g1Cnt: 4, g1Len: 43, g2Cnt: 1, g2Len: 44, align: [6, 28, 50] },
  { ver: 11, total: 404, data: 254, ecPerBlk: 30, g1Cnt: 1, g1Len: 50, g2Cnt: 4, g2Len: 51, align: [6, 30, 54] },
  { ver: 12, total: 466, data: 290, ecPerBlk: 22, g1Cnt: 6, g1Len: 36, g2Cnt: 2, g2Len: 37, align: [6, 32, 58] }
];

const VT_GF_EXP = new Uint8Array(512);
const VT_GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    VT_GF_EXP[i] = x;
    VT_GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) VT_GF_EXP[i] = VT_GF_EXP[i - 255];
})();

function vtGfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return VT_GF_EXP[VT_GF_LOG[a] + VT_GF_LOG[b]];
}

function vtRsEncode(dataBytes, ecLen) {
  let gen = [1];
  for (let i = 0; i < ecLen; i++) {
    const next = new Array(gen.length + 1).fill(0);
    const factor = VT_GF_EXP[i];
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= vtGfMul(gen[j], factor);
    }
    gen = next;
  }
  const rem = new Array(ecLen).fill(0);
  for (let i = 0; i < dataBytes.length; i++) {
    const lead = dataBytes[i] ^ rem[0];
    rem.shift();
    rem.push(0);
    if (lead !== 0) {
      for (let j = 0; j < ecLen; j++) {
        rem[j] ^= vtGfMul(gen[j + 1], lead);
      }
    }
  }
  return rem;
}

function vtQrFormatBitsM(maskId) {
  const data = maskId & 7; // EC M = 00 -> 5-bit value = (0 << 3) | maskId
  let rem = data << 10;
  for (let i = 4; i >= 0; i--) {
    if ((rem >> (i + 10)) & 1) rem ^= 0x537 << i;
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function vtQrVersionBits(ver) {
  let rem = ver << 12;
  for (let i = 5; i >= 0; i--) {
    if ((rem >> (i + 12)) & 1) rem ^= 0x1f25 << i;
  }
  return (ver << 12) | rem;
}

function vtBuildQrMatrix(text) {
  const utf8 = new TextEncoder().encode(String(text || ""));
  const spec = VT_QR_EC_M_SPECS.find((s, idx) => {
    if (!s) return false;
    const headerBits = 4 + (idx >= 10 ? 16 : 8);
    return (headerBits + utf8.length * 8) <= s.data * 8;
  });
  if (!spec) return null;

  const bits = [];
  const pushBits = (val, count) => {
    for (let i = count - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(utf8.length, spec.ver >= 10 ? 16 : 8);
  utf8.forEach((b) => pushBits(b, 8));
  const maxDataBits = spec.data * 8;
  for (let i = 0; i < 4 && bits.length < maxDataBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < maxDataBits) {
    pushBits(padBytes[padIdx % 2], 8);
    padIdx++;
  }

  const dataCw = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    dataCw.push(b);
  }

  const dataBlocks = [];
  const ecBlocks = [];
  let off = 0;
  for (let i = 0; i < spec.g1Cnt; i++) {
    const blk = dataCw.slice(off, off + spec.g1Len);
    off += spec.g1Len;
    dataBlocks.push(blk);
    ecBlocks.push(vtRsEncode(blk, spec.ecPerBlk));
  }
  for (let i = 0; i < spec.g2Cnt; i++) {
    const blk = dataCw.slice(off, off + spec.g2Len);
    off += spec.g2Len;
    dataBlocks.push(blk);
    ecBlocks.push(vtRsEncode(blk, spec.ecPerBlk));
  }

  const finalCw = [];
  const maxBlkLen = Math.max(spec.g1Len, spec.g2Len || 0);
  for (let c = 0; c < maxBlkLen; c++) {
    for (let b = 0; b < dataBlocks.length; b++) {
      if (c < dataBlocks[b].length) finalCw.push(dataBlocks[b][c]);
    }
  }
  for (let c = 0; c < spec.ecPerBlk; c++) {
    for (let b = 0; b < ecBlocks.length; b++) {
      finalCw.push(ecBlocks[b][c]);
    }
  }

  const size = spec.ver * 4 + 17;
  const mod = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const isFn = Array.from({ length: size }, () => new Uint8Array(size));

  const setFn = (r, c, val) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    mod[r][c] = val ? 1 : 0;
    isFn[r][c] = 1;
  };
  const drawFinder = (top, left) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const rr = top + dr;
        const cc = left + dc;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const dark =
          dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6 &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFn(rr, cc, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  const centers = spec.align;
  for (let i = 0; i < centers.length; i++) {
    for (let j = 0; j < centers.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === centers.length - 1) || (i === centers.length - 1 && j === 0)) continue;
      const cr = centers[i];
      const cc = centers[j];
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFn(cr + dr, cc + dc, dark);
        }
      }
    }
  }

  // Timing strips + dark module
  for (let i = 8; i < size - 8; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }
  setFn(4 * spec.ver + 9, 8, 1);

  // Format placeholders (filled after mask choice)
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      setFn(8, i, 0);
      setFn(i, 8, 0);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFn(8, size - 1 - i, 0);
    if (i < 7) setFn(size - 1 - i, 8, 0);
  }

  // Version info for V7+
  if (spec.ver >= 7) {
    const vBits = vtQrVersionBits(spec.ver);
    for (let i = 0; i < 18; i++) {
      const bit = (vBits >> i) & 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFn(a, b, bit);
      setFn(b, a, bit);
    }
  }

  // Place data bits in standard zig-zag
  const allBits = [];
  finalCw.forEach((cw) => {
    for (let i = 7; i >= 0; i--) allBits.push((cw >> i) & 1);
  });
  let bitPtr = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      for (let j = 0; j < 2; j++) {
        const col = right - j;
        const upward = ((right + 1) & 2) === 0;
        const row = upward ? size - 1 - vert : vert;
        if (!isFn[row][col]) {
          mod[row][col] = bitPtr < allBits.length ? allBits[bitPtr++] : 0;
        }
      }
    }
  }

  // Evaluate masks 0..7 for lowest penalty
  const maskFns = [
    (r, c) => (r + c) % 2 === 0,
    (r) => r % 2 === 0,
    (r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0
  ];

  let bestMask = 0;
  let bestScore = Infinity;
  let bestGrid = null;

  for (let mId = 0; mId < 8; mId++) {
    const g = mod.map((row, r) => row.map((v, c) => (isFn[r][c] ? v : v ^ (maskFns[mId](r, c) ? 1 : 0))));
    const fmt = vtQrFormatBitsM(mId);
    for (let i = 0; i < 6; i++) g[8][i] = (fmt >> (14 - i)) & 1;
    g[8][7] = (fmt >> 8) & 1;
    g[8][8] = (fmt >> 7) & 1;
    g[7][8] = (fmt >> 6) & 1;
    for (let i = 9; i < 15; i++) g[14 - i][8] = (fmt >> (14 - i)) & 1;
    for (let i = 0; i < 8; i++) g[8][size - 1 - i] = (fmt >> i) & 1;
    for (let i = 0; i < 7; i++) g[size - 1 - i][8] = (fmt >> (14 - i)) & 1;

    let penalty = 0;
    for (let r = 0; r < size; r++) {
      let runC = 0, prevC = -1, runR = 0, prevR = -1;
      for (let c = 0; c < size; c++) {
        if (g[r][c] === prevC) runC++;
        else { if (runC >= 5) penalty += runC - 2; prevC = g[r][c]; runC = 1; }
        if (g[c][r] === prevR) runR++;
        else { if (runR >= 5) penalty += runR - 2; prevR = g[c][r]; runR = 1; }
      }
      if (runC >= 5) penalty += runC - 2;
      if (runR >= 5) penalty += runR - 2;
    }
    for (let r = 0; r < size - 1; r++) {
      for (let c = 0; c < size - 1; c++) {
        const s = g[r][c] + g[r + 1][c] + g[r][c + 1] + g[r + 1][c + 1];
        if (s === 0 || s === 4) penalty += 3;
      }
    }
    if (penalty < bestScore) {
      bestScore = penalty;
      bestMask = mId;
      bestGrid = g;
    }
  }
  return bestGrid ? { size, grid: bestGrid, maskId: bestMask, version: spec.ver } : null;
}

export function renderUpiQrSvg(text, sizePx = 220) {
  const qr = vtBuildQrMatrix(text);
  if (!qr) {
    return `<div style="padding:16px;text-align:center;font-size:12px;color:#475569;border:1px dashed #94a3b8;border-radius:12px;">QR कोड जनरेट नहीं हो सका — नीचे दिए गए UPI ID पर भुगतान करें।</div>`;
  }
  const qz = 4;
  const vb = qr.size + qz * 2;
  let paths = "";
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.grid[r][c] === 1) {
        paths += `<rect x="${c + qz}" y="${r + qz}" width="1" height="1" />`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb} ${vb}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges" role="img" aria-label="UPI Payment QR Code" style="display:block;margin:0 auto;background:#ffffff;border-radius:12px;border:1.5px solid #cbd5e1;">
    <rect width="${vb}" height="${vb}" fill="#ffffff"/>
    <g fill="#0f172a">${paths}</g>
  </svg>`;
}

// ==================== WEB SUBSCRIPTION PLANS, PAYMENT & EXPIRY CHECK ====================
function vtSanitizeSubKey(raw) {
  return String(raw || "").trim().toLowerCase().replace(/[.#$\[\]\/]/g, "_");
}

function vtParseSubRolesList(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map((x) => String(x || "").trim().toUpperCase()).filter(Boolean);
  if (typeof raw === "object") return Object.values(raw).map((x) => String(x || "").trim().toUpperCase()).filter(Boolean);
  return String(raw).split(",").map((x) => x.trim().toUpperCase()).filter(Boolean);
}

function vtDefaultSubPlans() {
  return [
    { id: "plan_full_school", planCode: "FULL_SCHOOL", titleHi: "Full School Plan", titleEn: "Full School Plan", description: "Standard User, Teacher, Driver और Parents सभी मॉड्यूल क्लाउड सिंक सहित।", amount: 1499, validityDays: 30, includedRoles: ["STANDARD_USER", "TEACHER", "BUS", "PARENTS"], visibleToRoles: ["ADMIN", "STANDARD_USER", "TEACHER", "BUS", "PARENTS"], purchasableByRoles: ["ADMIN", "STANDARD_USER"], isActive: true, sortOrder: 1 },
    { id: "plan_admin_only", planCode: "ADMIN_ONLY", titleHi: "Standard User Plan", titleEn: "Standard User Plan", description: "विद्यालय प्रबंधन एवं कार्यालय उपयोग (Standard User) के सभी फ़ीचर्स।", amount: 499, validityDays: 30, includedRoles: ["STANDARD_USER"], visibleToRoles: ["ADMIN", "STANDARD_USER"], purchasableByRoles: ["ADMIN", "STANDARD_USER"], isActive: true, sortOrder: 2 },
    { id: "plan_standard_teacher", planCode: "STANDARD_PLUS_TEACHER", titleHi: "Standard User + Teacher Plan", titleEn: "Standard User + Teacher Plan", description: "Standard User तथा सभी अध्यापकों के लिए हाजिरी, गृहकार्य व अंक प्रविष्टि।", amount: 999, validityDays: 30, includedRoles: ["STANDARD_USER", "TEACHER"], visibleToRoles: ["ADMIN", "STANDARD_USER", "TEACHER"], purchasableByRoles: ["ADMIN", "STANDARD_USER"], isActive: true, sortOrder: 3 },
    { id: "plan_standard_driver", planCode: "STANDARD_PLUS_DRIVER", titleHi: "Standard User + Driver Plan", titleEn: "Standard User + Driver Plan", description: "Standard User तथा स्कूल बस ड्राइवर लाइव ट्रैकिंग पोर्टल।", amount: 799, validityDays: 30, includedRoles: ["STANDARD_USER", "BUS"], visibleToRoles: ["ADMIN", "STANDARD_USER", "BUS"], purchasableByRoles: ["ADMIN", "STANDARD_USER"], isActive: true, sortOrder: 4 },
    { id: "plan_standard_parents", planCode: "STANDARD_PLUS_PARENTS", titleHi: "Standard User + Parents Plan", titleEn: "Standard User + Parents Plan", description: "Standard User तथा सभी अभिभावकों के लिए फीस रसीद, रिपोर्ट कार्ड व सूचनाएं।", amount: 899, validityDays: 30, includedRoles: ["STANDARD_USER", "PARENTS"], visibleToRoles: ["ADMIN", "STANDARD_USER", "PARENTS"], purchasableByRoles: ["ADMIN", "STANDARD_USER"], isActive: true, sortOrder: 5 },
    { id: "plan_teacher_only", planCode: "TEACHER_ONLY", titleHi: "Teacher Only Plan", titleEn: "Teacher Only Plan", description: "अध्यापक लॉगिन हेतु हाजिरी, गृहकार्य, कालांश एवं परीक्षा अंक प्रविष्टि।", amount: 199, validityDays: 30, includedRoles: ["TEACHER"], visibleToRoles: ["ADMIN", "STANDARD_USER", "TEACHER"], purchasableByRoles: ["ADMIN", "STANDARD_USER", "TEACHER"], isActive: true, sortOrder: 6 },
    { id: "plan_driver_only", planCode: "DRIVER_ONLY", titleHi: "Driver Only Plan", titleEn: "Driver Only Plan", description: "बस ड्राइवर पोर्टल हेतु रूट उपस्थिति व लाइव लोकेशन।", amount: 149, validityDays: 30, includedRoles: ["BUS"], visibleToRoles: ["ADMIN", "STANDARD_USER", "BUS"], purchasableByRoles: ["ADMIN", "STANDARD_USER", "BUS"], isActive: true, sortOrder: 7 },
    { id: "plan_parents_only", planCode: "PARENTS_ONLY", titleHi: "Parents Only Plan", titleEn: "Parents Only Plan", description: "अभिभावक पोर्टल हेतु विद्यार्थी उपस्थिति, गृहकार्य, परिणाम व फीस रसीद।", amount: 99, validityDays: 30, includedRoles: ["PARENTS"], visibleToRoles: ["ADMIN", "STANDARD_USER", "PARENTS"], purchasableByRoles: ["ADMIN", "STANDARD_USER", "PARENTS"], isActive: true, sortOrder: 8 }
  ];
}

export function computeSubscriptionPlanPricing(plan, nowMs = Date.now()) {
  const original = Number(plan?.amount || 0);
  const discPct = Number(plan?.offerDiscountPercent || 0);
  const cap = Number(plan?.offerMaxCapAmount || 0);
  const startMs = Number(plan?.offerStartMs || 0);
  const endMs = Number(plan?.offerEndMs || 0);
  const offerActive =
    Boolean(plan?.isOfferEnabled) &&
    discPct > 0 &&
    (startMs <= 0 || nowMs >= startMs) &&
    (endMs <= 0 || nowMs <= endMs);
  let discountAmount = offerActive ? (original * discPct) / 100 : 0;
  if (offerActive && cap > 0) discountAmount = Math.min(discountAmount, cap);
  const effectiveAmount = Math.max(1, Math.round(original - discountAmount));
  return {
    originalAmount: original,
    discountAmount: Math.round(discountAmount),
    effectiveAmount,
    offerActive,
    offerName: String(plan?.offerName || "").trim(),
    offerDiscountPercent: discPct
  };
}

export async function fetchSubscriptionPlansAndUpi() {
  const [rawPlans, rawUpi] = await Promise.all([
    rtdbGet(PRIMARY_RTDB_URL, "Admin_Settings/Aa_Subs/Plans").catch(() => null),
    rtdbGet(PRIMARY_RTDB_URL, "Admin_Settings/Aa_Subs/UPI_Accounts").catch(() => null)
  ]);

  const toList = (raw, preferredKey = "") => {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw.filter((x) => x && typeof x === "object");
    if (typeof raw === "object") {
      if (preferredKey && raw[preferredKey] != null) {
        const inner = raw[preferredKey];
        if (Array.isArray(inner)) return inner.filter((x) => x && typeof x === "object");
        if (typeof inner === "object") return Object.values(inner).filter((x) => x && typeof x === "object");
      }
      if (Array.isArray(raw.items)) return raw.items.filter((x) => x && typeof x === "object");
      return Object.values(raw).filter((x) => x && typeof x === "object" && !Array.isArray(x));
    }
    return [];
  };

  let plans = toList(rawPlans, "plans").map((p) => ({
    id: String(p.id || p.planCode || ""),
    planCode: String(p.planCode || "CUSTOM"),
    titleHi: String(p.titleHi || p.titleEn || "Plan"),
    titleEn: String(p.titleEn || p.titleHi || "Plan"),
    description: String(p.description || ""),
    amount: Number(p.amount || 0),
    validityDays: Number(p.validityDays || 30),
    includedRoles: (() => {
      const parsed = vtParseSubRolesList(p.includedRoles);
      return parsed.length > 0 ? parsed : ["ALL"];
    })(),
    visibleToRoles: vtParseSubRolesList(p.visibleToRoles),
    purchasableByRoles: vtParseSubRolesList(p.purchasableByRoles),
    isActive: p.isActive !== false,
    sortOrder: Number(p.sortOrder || 99),
    offerName: String(p.offerName || ""),
    offerDiscountPercent: Number(p.offerDiscountPercent || 0),
    offerMaxCapAmount: Number(p.offerMaxCapAmount || 0),
    offerStartMs: Number(p.offerStartMs || 0),
    offerEndMs: Number(p.offerEndMs || 0),
    isOfferEnabled: Boolean(p.isOfferEnabled)
  })).sort((a, b) => a.sortOrder - b.sortOrder);

  if (plans.length === 0) plans = vtDefaultSubPlans();

  let upiAccounts = toList(rawUpi, "accounts").map((u, idx) => ({
    id: String(u.id || `upi_${idx}`),
    upiId: String(u.upiId || "9828405629@ybl").trim(),
    mobileNumber: String(u.mobileNumber || "9828405629").trim(),
    payeeName: String(u.payeeName || "Vidya Track School ERP").trim(),
    isPrimary: Boolean(u.isPrimary)
  })).filter((u) => u.upiId);

  if (upiAccounts.length === 0) {
    upiAccounts = [{
      id: "upi_default",
      upiId: "9828405629@ybl",
      mobileNumber: "9828405629",
      payeeName: "Vidya Track School ERP",
      isPrimary: true
    }];
  }
  upiAccounts.sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0));
  return { plans, upiAccounts };
}

export async function checkWebSubscriptionStatus(session) {
  if (!session) return { expired: false };
  const role = String(session.role || "").toUpperCase();
  const baseRole = String(session.baseRole || role).toUpperCase();
  const isAdmin = role === "ADMIN" || baseRole === "ADMIN";
  const schoolCode = String(session.schoolCodeNumber || "").trim();
  if (!schoolCode) return { expired: false };

  try {
    const rawUser = String(session.username || "").trim();
    const safeUserKey = vtSanitizeSubKey(rawUser);
    const payUserKey = vtSanitizeSubKey(`${schoolCode}_${rawUser}`);

    const [subNode, userPayment] = await Promise.all([
      rtdbGet(PRIMARY_RTDB_URL, `Admin_Settings/Aa_Subs/School_Subscriptions/${encodeURIComponent(schoolCode)}`).catch(() => null),
      rtdbGet(PRIMARY_RTDB_URL, `Admin_Settings/Aa_Subs/All_Payments/${encodeURIComponent(payUserKey)}`).catch(() => null)
    ]);

    const nowMs = Date.now();
    const tempAccessMs = Number(userPayment?.temporaryAccessUntilMs || 0);
    const hasActiveTempAccess = tempAccessMs > nowMs;
    const verificationStatus = String(userPayment?.verificationStatus || "").trim().toUpperCase();
    const verifiedUserExpMs = verificationStatus === "VERIFIED" ? Number(userPayment?.expiryTimestamp || 0) : 0;

    if (isAdmin) {
      return {
        expired: false,
        expiryMs: Number(subNode?.planExpiryMs || 0),
        planTitle: String(subNode?.activePlanTitle || "Admin Unlimited"),
        temporaryAccessUntilMs: tempAccessMs,
        verificationStatus,
        schoolSub: subNode,
        userPayment
      };
    }

    const indivPlans = subNode?.userIndividualPlans && typeof subNode.userIndividualPlans === "object"
      ? subNode.userIndividualPlans
      : {};
    const myIndivEntry = Object.entries(indivPlans).find(
      ([k]) => vtSanitizeSubKey(k) === safeUserKey || String(k).trim().toLowerCase() === rawUser.toLowerCase()
    );
    const myIndiv = indivPlans[safeUserKey] || indivPlans[rawUser] || (myIndivEntry ? myIndivEntry[1] : null);

    if (myIndiv && typeof myIndiv === "object") {
      const indivExp = Number(myIndiv.expiryMs || myIndiv.planExpiryMs || 0);
      if (indivExp > 0) {
        const effExp = Math.max(indivExp, verifiedUserExpMs);
        const expired = nowMs > effExp && !hasActiveTempAccess;
        return {
          expired,
          expiryMs: effExp,
          planTitle: String(myIndiv.planTitle || subNode?.activePlanTitle || "Subscription Plan"),
          isTrial: Boolean(subNode?.isInitialTrialPeriod),
          temporaryAccessUntilMs: tempAccessMs,
          hasActiveTempAccess,
          verificationStatus,
          schoolSub: subNode,
          userPayment
        };
      }
    }

    const includedList = vtParseSubRolesList(subNode?.includedRoles);
    const roleMatches =
      includedList.length === 0 ||
      includedList.includes("ALL") ||
      includedList.some((r) => r === role || r === baseRole || (r === "STANDARD" && role === "STANDARD_USER") || (r === "BUS_DRIVER" && role === "BUS"));

    const planExp = Math.max(Number(subNode?.planExpiryMs || 0), verifiedUserExpMs);
    if (!roleMatches && !hasActiveTempAccess && verifiedUserExpMs <= nowMs) {
      return {
        expired: true,
        reason: "ROLE_NOT_COVERED",
        expiryMs: planExp,
        planTitle: String(subNode?.activePlanTitle || "विद्यालय सब्सक्रिप्शन प्लान"),
        isTrial: Boolean(subNode?.isInitialTrialPeriod),
        temporaryAccessUntilMs: tempAccessMs,
        hasActiveTempAccess,
        verificationStatus,
        schoolSub: subNode,
        userPayment
      };
    }
    if (planExp > 0 && nowMs > planExp && !hasActiveTempAccess) {
      return {
        expired: true,
        expiryMs: planExp,
        planTitle: String(subNode?.activePlanTitle || "विद्यालय सब्सक्रिप्शन प्लान"),
        isTrial: Boolean(subNode?.isInitialTrialPeriod),
        temporaryAccessUntilMs: tempAccessMs,
        hasActiveTempAccess,
        verificationStatus,
        schoolSub: subNode,
        userPayment
      };
    }
    return {
      expired: false,
      expiryMs: planExp,
      planTitle: String(subNode?.activePlanTitle || userPayment?.activePlan || "सब्सक्रिप्शन सक्रिय"),
      isTrial: Boolean(subNode?.isInitialTrialPeriod),
      temporaryAccessUntilMs: tempAccessMs,
      hasActiveTempAccess,
      verificationStatus,
      schoolSub: subNode,
      userPayment
    };
  } catch (_) {
    return { expired: false };
  }
}

export async function submitWebSubscriptionPayment(session, { plan, upiAccount, submittedText }) {
  if (!session || !plan) throw new Error("अमान्य सब्सक्रिप्शन प्लान चयन");
  const cleanUser = String(session.username || "").trim();
  const cleanSchool = String(session.schoolCodeNumber || "").trim();
  const rawRole = String(session.baseRole || session.role || "STANDARD_USER").toUpperCase();
  const cleanRole = rawRole === "BUS_DRIVER" ? "BUS" : rawRole;
  const payUserKey = vtSanitizeSubKey(`${cleanSchool}_${cleanUser}`);
  const nowMs = Date.now();
  const tempExpiry = nowMs + 24 * 60 * 60 * 1000;
  const pricing = computeSubscriptionPlanPricing(plan, nowMs);

  const rawText = String(submittedText || "").trim();
  if (!rawText) throw new Error("कृपया 12-अंकीय UTR / Transaction Ref नंबर या बैंक SMS दर्ज करें।");

  const txnMatch = rawText.match(/(?:Transaction\s*Id|Txn\s*Id|UTR|Ref\s*No|Ref|UPI)\s*[:\-No.]*\s*([A-Za-z0-9]{10,22})/i);
  const d12Match = rawText.match(/\b(\d{12})\b/);
  const extractedTxn =
    (txnMatch && txnMatch[1] ? txnMatch[1].trim() : "") ||
    (d12Match && d12Match[1] ? d12Match[1].trim() : "") ||
    (/^[A-Za-z0-9]{10,22}$/.test(rawText) ? rawText : "");

  if (!extractedTxn) {
    throw new Error("कृपया मान्य 12-अंकीय UTR / Transaction Reference नंबर या पूरा बैंक डेबिट SMS दर्ज करें।");
  }

  // Prevent duplicate UTR submissions across ALL transactions (PENDING + VERIFIED)
  const [existingTxns, prevPay] = await Promise.all([
    rtdbGet(PRIMARY_RTDB_URL, "Admin_Settings/Aa_Subs/Transactions").catch(() => null),
    rtdbGet(PRIMARY_RTDB_URL, `Admin_Settings/Aa_Subs/All_Payments/${encodeURIComponent(payUserKey)}`).catch(() => null)
  ]);

  if (existingTxns && typeof existingTxns === "object") {
    const dup = Object.values(existingTxns).some(
      (t) =>
        t &&
        String(t.utrNumber || "").trim().toUpperCase() === extractedTxn.toUpperCase() &&
        !["REJECTED", "FAILED"].includes(String(t.status || "").trim().toUpperCase())
    );
    if (dup) {
      throw new Error(`यह UTR / Ref नंबर (${extractedTxn}) पहले ही उपयोग या सत्यापन हेतु भेजा जा चुका है!`);
    }
  }

  // Enforce 1x 24-hour temporary access per pending payment cycle
  const prevStatus = String(prevPay?.verificationStatus || "").trim().toUpperCase();
  const prevTempMs = Number(prevPay?.temporaryAccessUntilMs || 0);
  if (prevStatus === "PENDING_VERIFICATION" && prevTempMs > 0 && nowMs - prevTempMs < 7 * 24 * 60 * 60 * 1000) {
    if (prevTempMs > nowMs) {
      throw new Error(`आपकी पिछली भुगतान सूचना (${prevPay?.transactionId || ""}) सत्यापन प्रतीक्षारत है और 24 घंटे का अस्थायी एक्सेस पहले से सक्रिय है।`);
    }
    throw new Error("एक भुगतान चक्र में केवल 1 बार 24 घंटे का अस्थायी एक्सेस मिल सकता है। कृपया पिछले भुगतान के सत्यापन की प्रतीक्षा करें।");
  }

  const nowDisplay = formatNotifDateTime(nowMs);
  const upiLabel = upiAccount?.upiId ? `Web UPI (${upiAccount.upiId})` : "Web UPI QR";

  const newAllPay = {
    ...(prevPay && typeof prevPay === "object" ? prevPay : {}),
    username: cleanUser,
    schoolCode: cleanSchool,
    role: cleanRole,
    status: "ACTIVE",
    firstLoginTime: prevPay?.firstLoginTime || nowDisplay,
    firstLoginMs: Number(prevPay?.firstLoginMs || nowMs),
    currentEmail: prevPay?.currentEmail || session.firebaseEmail || "",
    activePlan: plan.titleHi || plan.titleEn || "Subscription Plan",
    activePlanCode: plan.planCode || "CUSTOM",
    planType: "PAID",
    planValidity: `${plan.validityDays || 30} Days`,
    verificationStatus: "PENDING_VERIFICATION",
    temporaryAccessUntilMs: tempExpiry,
    selectedUpiApp: upiLabel,
    lastPaymentInitiatedTime: nowDisplay,
    transactionId: extractedTxn,
    amount: pricing.effectiveAmount,
    submittedSmsText: rawText,
    userKey: payUserKey,
    updatedAt: nowMs
  };

  const txnId = `TXN_${nowMs}_${extractedTxn.slice(-6)}`;
  const txnRecord = {
    id: txnId,
    schoolCode: cleanSchool,
    schoolName: String(session.schoolName || "").trim(),
    username: cleanUser,
    userRole: cleanRole,
    planId: String(plan.id || ""),
    planCode: String(plan.planCode || ""),
    planTitle: String(plan.titleHi || plan.titleEn || "Subscription Plan"),
    originalAmount: pricing.originalAmount,
    discountAmount: pricing.discountAmount,
    paidAmount: pricing.effectiveAmount,
    validityDays: Number(plan.validityDays || 30),
    utrNumber: extractedTxn,
    bankSender: upiLabel,
    rawBankSms: rawText,
    paymentMethod: rawText.length > 26 ? "BANK_SMS_PASTE" : "MANUAL_UTR",
    status: "PENDING_VERIFICATION",
    createdAtMs: nowMs,
    createdAtFormatted: nowDisplay,
    verifiedAtMs: 0,
    verifiedAtFormatted: "",
    expiryGrantedMs: tempExpiry,
    adminRemark: "वेब पोर्टल भुगतान — 24 घंटे अस्थायी एक्सेस सक्रिय • एडमिन सत्यापन प्रतीक्षारत"
  };

  const alertId = `ALT_${nowMs}_${cleanSchool}`;
  const adminAlertRecord = {
    id: alertId,
    type: "SUBSCRIPTION_PAYMENT_WEB",
    schoolCode: cleanSchool,
    schoolName: String(session.schoolName || "").trim(),
    username: cleanUser,
    userRole: cleanRole,
    planTitle: txnRecord.planTitle,
    amount: pricing.effectiveAmount,
    utrNumber: extractedTxn,
    createdAtMs: nowMs,
    createdAtFormatted: nowDisplay,
    read: false
  };

  await Promise.all([
    rtdbPut(PRIMARY_RTDB_URL, `Admin_Settings/Aa_Subs/All_Payments/${encodeURIComponent(payUserKey)}`, newAllPay),
    rtdbPut(PRIMARY_RTDB_URL, `Admin_Settings/Aa_Subs/Transactions/${encodeURIComponent(txnId)}`, txnRecord),
    rtdbPut(PRIMARY_RTDB_URL, `Admin_Settings/Aa_Subs/Admin_Alerts/${encodeURIComponent(alertId)}`, adminAlertRecord).catch(() => null),
    rtdbPut(PRIMARY_RTDB_URL, "Admin_Settings/Aa_Subs/meta_version", nowMs).catch(() => null)
  ]);

  logWebActivity(
    session,
    "SUBSCRIPTION_PAYMENT_SUBMIT",
    `सब्सक्रिप्शन भुगतान विवरण भेजा गया: ${plan.titleHi} (₹${pricing.effectiveAmount})`,
    `UTR: ${extractedTxn} • Temp Access 24h`
  ).catch(() => {});

  return { extractedTxn, effectiveAmount: pricing.effectiveAmount, tempExpiry, txnRecord };
}

export async function openWebSubscriptionModal(session, { onSubmitted = null } = {}) {
  const s = session || getWebSession();
  if (!s) return;
  document.getElementById("vtWebSubPurchaseModal")?.remove();

  const overlay = document.createElement("div");
  overlay.id = "vtWebSubPurchaseModal";
  overlay.className = "modal-overlay open";
  overlay.innerHTML = `
    <div class="modal-box" style="max-width:740px;width:96%;" role="dialog" aria-modal="true" aria-label="VidyaTrack सब्सक्रिप्शन व प्लान">
      <div class="modal-header" style="background:linear-gradient(135deg,#123666,#1d4ed8);color:#ffffff;">
        <h3 style="margin:0;color:#ffffff;">💳 मेरा सब्सक्रिप्शन व प्लान नवीनीकरण</h3>
        <button type="button" class="btn btn-sm" id="vtSubPurchaseCloseX" style="background:rgba(255,255,255,0.2);color:#fff;border:none;min-height:36px;">✕</button>
      </div>
      <div class="modal-body" id="vtSubPurchaseBody" style="max-height:76vh;overflow-y:auto;">
        <div class="loader-wrap">सब्सक्रिप्शन प्लान व UPI विवरण लोड हो रहा है...</div>
      </div>
      <div class="modal-footer" style="display:flex;justify-content:flex-end;gap:8px;">
        <button type="button" class="btn btn-outline btn-sm" id="vtSubPurchaseCloseBtn" style="min-height:42px;">बंद करें</button>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  const closeModal = () => overlay.remove();
  overlay.querySelector("#vtSubPurchaseCloseX")?.addEventListener("click", closeModal);
  overlay.querySelector("#vtSubPurchaseCloseBtn")?.addEventListener("click", closeModal);

  const bodyEl = overlay.querySelector("#vtSubPurchaseBody");
  try {
    const [subStatus, { plans, upiAccounts }] = await Promise.all([
      checkWebSubscriptionStatus(s),
      fetchSubscriptionPlansAndUpi()
    ]);

    const roleRaw = String(s.baseRole || s.role || "STANDARD_USER").toUpperCase();
    const roleNorm = roleRaw === "BUS_DRIVER" ? "BUS" : roleRaw;
    const isAdmin = roleNorm === "ADMIN" || isWebAdminRole(s.role, s.username);

    const visiblePlans = plans.filter((p) => {
      if (isAdmin) return true;
      if (!p.isActive) return false;
      const vis = p.visibleToRoles || [];
      const pur = p.purchasableByRoles || [];
      return vis.length === 0 && pur.length === 0
        ? true
        : vis.some((r) => r.toUpperCase() === roleNorm) || pur.some((r) => r.toUpperCase() === roleNorm);
    });

    const purchasablePlans = visiblePlans.filter((p) =>
      isAdmin || (p.purchasableByRoles || []).length === 0 || (p.purchasableByRoles || []).some((r) => r.toUpperCase() === roleNorm)
    );
    let selectedPlan = purchasablePlans[0] || visiblePlans[0] || null;
    let selectedUpi = upiAccounts[0] || null;
    let activeTab = "PLANS"; // User-only tabs: PLANS | HISTORY | SUPPORT (No Admin verify/approval/offer UI on Web)
    let myTxns = [];
    let myComplaints = [];
    let lastMetaVer = 0;

    const loadUserHistoryAndSupport = async () => {
      const schCode = String(s.schoolCodeNumber || "").trim();
      const uLower = String(s.username || "").trim().toLowerCase();
      const [rawTxns, rawComps, metaVer] = await Promise.all([
        rtdbGet(PRIMARY_RTDB_URL, "Admin_Settings/Aa_Subs/Transactions").catch(() => null),
        rtdbGet(PRIMARY_RTDB_URL, "Admin_Settings/Aa_Subs/Complaints").catch(() => null),
        rtdbGet(PRIMARY_RTDB_URL, "Admin_Settings/Aa_Subs/meta_version").catch(() => 0)
      ]);
      lastMetaVer = Number(metaVer || 0);
      myTxns = rawTxns && typeof rawTxns === "object"
        ? Object.values(rawTxns)
            .filter((t) => t && String(t.schoolCode || "").trim() === schCode && (roleNorm === "STANDARD_USER" || String(t.username || "").trim().toLowerCase() === uLower))
            .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0))
        : [];
      myComplaints = rawComps && typeof rawComps === "object"
        ? Object.values(rawComps)
            .filter((c) => c && String(c.schoolCode || "").trim() === schCode && (roleNorm === "STANDARD_USER" || String(c.username || "").trim().toLowerCase() === uLower))
            .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0))
        : [];
    };

    const printWebReceipt = (txn) => {
      const w = window.open("", "_blank", "width=680,height=720");
      if (!w) { showToast("पॉप-अप ब्लॉक है — कृपया ब्राउज़र में अनुमति दें।"); return; }
      w.document.write(`<!doctype html><html lang="hi"><head><meta charset="utf-8"><title>रसीद ${escapeHtml(txn.id || "")}</title>
        <style>body{font-family:system-ui,sans-serif;padding:24px;color:#0f172a;} .box{border:2px solid #123666;border-radius:12px;padding:20px;max-width:600px;margin:auto;} h2{color:#123666;margin:0 0 4px;} table{width:100%;border-collapse:collapse;margin-top:14px;} td{padding:8px;border-bottom:1px solid #cbd5e1;font-size:14px;} .amt{font-size:20px;font-weight:900;color:#15803d;} @media print{button{display:none;}}</style>
        </head><body><div class="box">
        <h2>VidyaTrack भुगतान रसीद</h2>
        <div style="font-size:13px;color:#475569;">${escapeHtml(txn.schoolName || "")} (कोड: ${escapeHtml(txn.schoolCode || "")})</div>
        <table>
          <tr><td><strong>रसीद / Txn ID</strong></td><td>${escapeHtml(txn.id || "-")}</td></tr>
          <tr><td><strong>UTR / Ref नं.</strong></td><td>${escapeHtml(txn.utrNumber || "-")}</td></tr>
          <tr><td><strong>उपयोगकर्ता</strong></td><td>${escapeHtml(txn.username || "-")} (${escapeHtml(txn.userRole || "")})</td></tr>
          <tr><td><strong>प्लान</strong></td><td>${escapeHtml(txn.planTitle || "-")} (${Number(txn.validityDays || 30)} दिन)</td></tr>
          <tr><td><strong>भुगतान राशि</strong></td><td class="amt">₹${Number(txn.paidAmount || 0).toLocaleString("en-IN")}</td></tr>
          <tr><td><strong>स्थिति</strong></td><td><strong>${escapeHtml(txn.status || "PENDING")}</strong></td></tr>
          <tr><td><strong>तिथि</strong></td><td>${escapeHtml(txn.createdAtFormatted || "-")}</td></tr>
          <tr><td><strong>टिप्पणी</strong></td><td>${escapeHtml(txn.adminRemark || "-")}</td></tr>
        </table>
        <div style="margin-top:16px;text-align:right;"><button onclick="window.print()" style="padding:10px 18px;background:#123666;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer;">🖨️ प्रिंट / PDF सेव करें</button></div>
        </div></body></html>`);
      w.document.close();
    };

    const renderBody = () => {
      const nowMs = Date.now();
      const expStr = subStatus?.expiryMs
        ? new Date(subStatus.expiryMs).toLocaleDateString("hi-IN", { day: "2-digit", month: "short", year: "numeric" })
        : "सेट नहीं";
      const tempActive = Number(subStatus?.temporaryAccessUntilMs || 0) > nowMs;
      const tempStr = tempActive
        ? new Date(subStatus.temporaryAccessUntilMs).toLocaleString("hi-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
        : "";
      const pricing = selectedPlan ? computeSubscriptionPlanPricing(selectedPlan, nowMs) : null;
      const upiId = selectedUpi?.upiId || "9828405629@ybl";
      const payeeName = selectedUpi?.payeeName || "Vidya Track School ERP";
      const note = `VT_${s.schoolCodeNumber || "SCH"}_${s.username || "USR"}`.slice(0, 40);
      const upiDeepLink = selectedPlan && pricing
        ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(payeeName)}&am=${pricing.effectiveAmount}&cu=INR&tn=${encodeURIComponent(note)}`
        : "";

      bodyEl.innerHTML = `
        <div style="border:1.5px solid ${subStatus?.expired ? "#ef4444" : "#16a34a"};background:${subStatus?.expired ? "#fef2f2" : "#f0fdf4"};border-radius:12px;padding:12px 14px;margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
            <div>
              <div style="font-weight:800;font-size:14.5px;color:${subStatus?.expired ? "#991b1b" : "#14532d"};">
                ${subStatus?.expired ? (subStatus?.reason === "ROLE_NOT_COVERED" ? "🔒 आपकी भूमिका सक्रिय प्लान में शामिल नहीं है" : "⚠️ सब्सक्रिप्शन समाप्त") : (tempActive ? "🕒 24 घंटे अस्थायी एक्सेस सक्रिय" : "✅ सब्सक्रिप्शन सक्रिय")}
              </div>
              <div style="font-size:12.5px;color:#334155;margin-top:3px;">
                वर्तमान प्लान: <strong>${escapeHtml(subStatus?.planTitle || "Trial / Active")}</strong> • समाप्ति: <strong>${escapeHtml(expStr)}</strong>
              </div>
              ${tempActive ? `<div style="font-size:12px;color:#b45309;font-weight:700;margin-top:3px;">⏳ अस्थायी एक्सेस वैधता: ${escapeHtml(tempStr)} तक (एडमिन सत्यापन प्रतीक्षारत)</div>` : ""}
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <button type="button" class="btn btn-outline btn-sm" id="vtSubLiveRefreshBtn" style="min-height:36px;" title="लाइव स्थिति रीफ्रेश">🔄</button>
              <span class="badge ${subStatus?.expired ? "badge-danger" : "badge-success"}">${subStatus?.expired ? "Expired" : "Active"}</span>
            </div>
          </div>
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px;">
          <button type="button" class="btn btn-sm ${activeTab === "PLANS" ? "btn-primary" : "btn-outline"}" data-sub-tab="PLANS" style="min-height:42px;flex:1 1 110px;">💳 प्लान व भुगतान</button>
          <button type="button" class="btn btn-sm ${activeTab === "HISTORY" ? "btn-primary" : "btn-outline"}" data-sub-tab="HISTORY" style="min-height:42px;flex:1 1 110px;">🧾 इतिहास व रसीद</button>
          <button type="button" class="btn btn-sm ${activeTab === "SUPPORT" ? "btn-primary" : "btn-outline"}" data-sub-tab="SUPPORT" style="min-height:42px;flex:1 1 110px;">💬 शिकायत / सहायता</button>
        </div>

        ${activeTab === "PLANS" ? `
          <h4 style="margin:0 0 8px 0;font-size:14px;color:#123666;">1️⃣ प्लान चुनें (Select Plan)</h4>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:10px;margin-bottom:14px;">
            ${visiblePlans.map((p) => {
              const pr = computeSubscriptionPlanPricing(p, nowMs);
              const isSel = selectedPlan && selectedPlan.id === p.id;
              const canBuy = isAdmin || (p.purchasableByRoles || []).length === 0 || (p.purchasableByRoles || []).some((r) => r.toUpperCase() === roleNorm);
              return `
                <button type="button" class="vt-sub-plan-card" data-pid="${escapeHtml(p.id)}" ${canBuy ? "" : "disabled"} style="text-align:left;padding:11px 12px;border-radius:12px;border:${isSel ? "2.5px solid #1d4ed8" : "1.5px solid #cbd5e1"};background:${isSel ? "#eff6ff" : "#ffffff"};color:#0f172a;cursor:${canBuy ? "pointer" : "not-allowed"};opacity:${canBuy ? "1" : "0.65"};display:flex;flex-direction:column;gap:5px;min-height:92px;">
                  <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
                    <strong style="font-size:13.5px;color:#123666;">${escapeHtml(p.titleHi || p.titleEn)}</strong>
                    ${pr.offerActive ? `<span style="background:#dcfce7;color:#166534;font-size:10.5px;font-weight:800;padding:2px 6px;border-radius:999px;">-${Math.round(pr.offerDiscountPercent)}% OFF</span>` : ""}
                  </div>
                  <div style="font-size:18px;font-weight:900;color:#15803d;">
                    ₹${pr.effectiveAmount.toLocaleString("en-IN")}
                    ${pr.discountAmount > 0 ? `<span style="font-size:12px;color:#64748b;text-decoration:line-through;margin-left:4px;">₹${pr.originalAmount.toLocaleString("en-IN")}</span>` : ""}
                    <span style="font-size:11.5px;font-weight:700;color:#475569;"> / ${p.validityDays} दिन</span>
                  </div>
                  <div style="font-size:11.5px;color:#475569;line-height:1.35;">${escapeHtml(p.description || "")}</div>
                  ${!canBuy ? `<div style="font-size:11px;color:#b45309;font-weight:700;">🔒 केवल स्कूल कार्यालय द्वारा क्रय योग्य</div>` : ""}
                </button>
              `;
            }).join("")}
          </div>

          ${selectedPlan && pricing ? `
            <div style="border:1.5px solid #93c5fd;background:#f8fafc;border-radius:14px;padding:14px;">
              <h4 style="margin:0 0 10px 0;font-size:14px;color:#123666;">2️⃣ UPI से भुगतान करें — ₹${pricing.effectiveAmount.toLocaleString("en-IN")} (${escapeHtml(selectedPlan.titleHi)})</h4>
              ${upiAccounts.length > 1 ? `
                <div style="margin-bottom:10px;">
                  <label for="vtSubUpiSelect" style="font-size:12px;font-weight:800;color:#334155;display:block;margin-bottom:4px;">UPI खाता चुनें</label>
                  <select id="vtSubUpiSelect" class="form-control">
                    ${upiAccounts.map((u) => `<option value="${escapeHtml(u.id)}" ${selectedUpi?.id === u.id ? "selected" : ""}>${escapeHtml(u.upiId)} (${escapeHtml(u.payeeName)})</option>`).join("")}
                  </select>
                </div>
              ` : ""}
              <div style="display:flex;flex-wrap:wrap;gap:14px;align-items:center;justify-content:center;background:#ffffff;border:1px solid #cbd5e1;border-radius:12px;padding:12px;margin-bottom:12px;">
                <div style="text-align:center;">
                  ${renderUpiQrSvg(upiDeepLink, 196)}
                  <div style="font-size:11px;color:#475569;font-weight:700;margin-top:6px;">किसी भी UPI ऐप (PhonePe, GPay, Paytm) से स्कैन करें</div>
                </div>
                <div style="flex:1 1 220px;min-width:0;display:flex;flex-direction:column;gap:8px;">
                  <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:10px;padding:9px 11px;">
                    <div style="font-size:11px;color:#1e3a8a;font-weight:700;">आधिकारिक UPI ID (${escapeHtml(payeeName)})</div>
                    <div style="font-size:15px;font-weight:900;color:#0f172a;word-break:break-all;margin-top:2px;">${escapeHtml(upiId)}</div>
                  </div>
                  <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    <button type="button" class="btn btn-outline btn-sm" id="vtSubCopyUpiBtn" style="min-height:42px;flex:1 1 120px;">📋 UPI ID कॉपी करें</button>
                    <a href="${escapeHtml(upiDeepLink)}" class="btn btn-primary btn-sm" id="vtSubPayAppLink" style="min-height:42px;flex:1 1 150px;display:inline-flex;align-items:center;justify-content:center;">📱 UPI ऐप खोलें</a>
                  </div>
                  <div style="font-size:11.5px;color:#475569;line-height:1.4;">
                    भुगतान के बाद नीचे 12-अंकीय <strong>UTR / Transaction Reference नं.</strong> या बैंक SMS पेस्ट करें — आपको तुरंत <strong>24 घंटे की अस्थायी पहुँच</strong> (प्रति चक्र 1 बार) मिल जाएगी।
                  </div>
                </div>
              </div>

              <div class="form-group" style="margin-bottom:8px;">
                <label for="vtSubUtrInput" style="font-size:12.5px;font-weight:800;color:#0f172a;">3️⃣ UTR / Transaction ID या बैंक डेबिट SMS दर्ज करें *</label>
                <textarea id="vtSubUtrInput" rows="2" class="form-control" placeholder="उदा. 412345678901 या पूरा बैंक भुगतान SMS यहाँ पेस्ट करें..."></textarea>
              </div>
              <div id="vtSubPayErr" class="alert-box alert-danger" style="display:none;margin-bottom:8px;font-size:12.5px;"></div>
              <button type="button" class="btn btn-accent btn-sm btn-block" id="vtSubSubmitPayBtn" style="min-height:46px;font-weight:800;font-size:14px;">
                ✅ पेमेंट विवरण भेजें (24 घंटे तुरंत एक्सेस पाएं)
              </button>
            </div>
          ` : `<div class="alert-box alert-warn">आपकी भूमिका के लिए कोई ऑनलाइन प्लान उपलब्ध नहीं है।</div>`}
        ` : activeTab === "HISTORY" ? `
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${myTxns.length === 0
              ? `<div class="alert-box alert-info">अभी कोई लेन-देन रिकॉर्ड उपलब्ध नहीं है।</div>`
              : myTxns.map((t, idx) => {
                  const st = String(t.status || "PENDING").toUpperCase();
                  const bg = st === "VERIFIED" ? "#f0fdf4" : (st === "REJECTED" ? "#fef2f2" : "#fffbeb");
                  const bd = st === "VERIFIED" ? "#86efac" : (st === "REJECTED" ? "#fca5a5" : "#fcd34d");
                  return `<div style="border:1px solid ${bd};background:${bg};border-radius:10px;padding:10px 12px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
                      <strong style="color:#0f172a;font-size:13.5px;">${escapeHtml(t.planTitle || "Plan")} — ₹${Number(t.paidAmount || 0).toLocaleString("en-IN")}</strong>
                      <span class="badge ${st === "VERIFIED" ? "badge-success" : (st === "REJECTED" ? "badge-danger" : "badge-warn")}">${escapeHtml(st)}</span>
                    </div>
                    <div style="font-size:12px;color:#334155;margin-top:4px;">UTR: <strong>${escapeHtml(t.utrNumber || "-")}</strong> • ${escapeHtml(t.createdAtFormatted || "")}</div>
                    ${t.adminRemark ? `<div style="font-size:11.5px;color:#475569;margin-top:2px;">${escapeHtml(t.adminRemark)}</div>` : ""}
                    <div style="margin-top:8px;">
                      <button type="button" class="btn btn-outline btn-sm vt-sub-receipt-btn" data-tidx="${idx}" style="min-height:40px;">🧾 रसीद देखें / प्रिंट करें</button>
                    </div>
                  </div>`;
                }).join("")}
          </div>
        ` : `
          <div style="display:flex;flex-direction:column;gap:10px;">
            <div style="border:1px solid #cbd5e1;border-radius:10px;padding:10px;background:#f8fafc;">
              <label for="vtSubCompMsg" style="font-size:12.5px;font-weight:800;color:#0f172a;display:block;margin-bottom:4px;">नई शिकायत / भुगतान सहायता संदेश भेजें</label>
              <textarea id="vtSubCompMsg" rows="2" class="form-control" placeholder="भुगतान या प्लान से संबंधित समस्या लिखें (UTR नंबर सहित)..."></textarea>
              <button type="button" class="btn btn-primary btn-sm" id="vtSubCompSendBtn" style="margin-top:8px;min-height:42px;">📨 संदेश भेजें</button>
            </div>
            ${myComplaints.length === 0
              ? `<div class="alert-box alert-info">अभी कोई शिकायत / चैट संदेश नहीं है।</div>`
              : myComplaints.map((c) => `
                  <div style="border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;background:#ffffff;">
                    <div style="display:flex;justify-content:space-between;font-size:12px;color:#475569;">
                      <strong>${escapeHtml(c.username || "")} • ${escapeHtml(c.createdAtFormatted || "")}</strong>
                      <span class="badge ${String(c.status || "").toUpperCase() === "RESOLVED" ? "badge-success" : "badge-warn"}">${escapeHtml(c.status || "OPEN")}</span>
                    </div>
                    <div style="font-size:13px;color:#0f172a;margin-top:4px;">${escapeHtml(c.message || c.description || "")}</div>
                    ${c.adminReply ? `<div style="margin-top:6px;padding:7px 9px;background:#eff6ff;border-left:3px solid #1d4ed8;font-size:12.5px;color:#1e3a8a;"><strong>सहायता उत्तर:</strong> ${escapeHtml(c.adminReply)}</div>` : ""}
                  </div>
                `).join("")}
          </div>
        `}
      `;

      bodyEl.querySelectorAll("[data-sub-tab]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          activeTab = btn.getAttribute("data-sub-tab") || "PLANS";
          if (activeTab === "HISTORY" || activeTab === "SUPPORT") {
            await loadUserHistoryAndSupport();
          }
          renderBody();
        });
      });
      bodyEl.querySelector("#vtSubLiveRefreshBtn")?.addEventListener("click", async () => {
        const freshMeta = Number(await rtdbGet(PRIMARY_RTDB_URL, "Admin_Settings/Aa_Subs/meta_version").catch(() => 0));
        if (freshMeta > lastMetaVer || true) {
          await loadUserHistoryAndSupport();
          const stFresh = await checkWebSubscriptionStatus(s);
          Object.assign(subStatus, stFresh);
          renderBody();
          showToast("लाइव सब्सक्रिप्शन स्थिति अपडेट हुई ✓");
        }
      });
      bodyEl.querySelectorAll(".vt-sub-receipt-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          const t = myTxns[Number(btn.getAttribute("data-tidx"))];
          if (t) printWebReceipt(t);
        });
      });
      bodyEl.querySelector("#vtSubCompSendBtn")?.addEventListener("click", async () => {
        const msg = bodyEl.querySelector("#vtSubCompMsg")?.value?.trim() || "";
        if (msg.length < 5) { showToast("कृपया कम से कम 5 अक्षरों का संदेश लिखें।"); return; }
        const now = Date.now();
        const cid = `CMP_${now}_${String(s.schoolCodeNumber || "").trim()}`;
        const rec = {
          id: cid,
          schoolCode: String(s.schoolCodeNumber || "").trim(),
          schoolName: String(s.schoolName || "").trim(),
          username: String(s.username || "").trim(),
          userRole: roleNorm,
          message: msg,
          description: msg,
          status: "OPEN",
          createdAtMs: now,
          createdAtFormatted: formatNotifDateTime(now),
          adminReply: ""
        };
        try {
          await rtdbPut(PRIMARY_RTDB_URL, `Admin_Settings/Aa_Subs/Complaints/${encodeURIComponent(cid)}`, rec);
          await rtdbPut(PRIMARY_RTDB_URL, "Admin_Settings/Aa_Subs/meta_version", now).catch(() => null);
          showToast("आपकी शिकायत / संदेश सफलतापूर्वक भेज दिया गया ✓");
          await loadUserHistoryAndSupport();
          renderBody();
        } catch (err) {
          showToast(err?.message || "संदेश भेजने में त्रुटि");
        }
      });
      bodyEl.querySelectorAll(".vt-sub-plan-card").forEach((card) => {
        card.addEventListener("click", () => {
          const pid = card.getAttribute("data-pid");
          const found = visiblePlans.find((x) => x.id === pid);
          if (found) {
            selectedPlan = found;
            renderBody();
          }
        });
      });
      bodyEl.querySelector("#vtSubUpiSelect")?.addEventListener("change", (e) => {
        const found = upiAccounts.find((u) => u.id === e.target.value);
        if (found) {
          selectedUpi = found;
          renderBody();
        }
      });
      bodyEl.querySelector("#vtSubCopyUpiBtn")?.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(upiId);
          showToast(`UPI ID कॉपी किया गया: ${upiId}`);
        } catch (_) {
          showToast(`UPI ID: ${upiId}`);
        }
      });
      bodyEl.querySelector("#vtSubSubmitPayBtn")?.addEventListener("click", async () => {
        const errBox = bodyEl.querySelector("#vtSubPayErr");
        const submitBtn = bodyEl.querySelector("#vtSubSubmitPayBtn");
        const txt = bodyEl.querySelector("#vtSubUtrInput")?.value?.trim() || "";
        if (errBox) errBox.style.display = "none";
        submitBtn.disabled = true;
        submitBtn.textContent = "⏳ भुगतान विवरण भेजा जा रहा है...";
        try {
          const res = await submitWebSubscriptionPayment(s, {
            plan: selectedPlan,
            upiAccount: selectedUpi,
            submittedText: txt
          });
          document.getElementById("vtSubExpiredBanner")?.remove();
          document.getElementById("vtSubExpiredModal")?.remove();
          showToast(`पेमेंट विवरण (UTR: ${res.extractedTxn}) भेज दिया गया! 24 घंटे अस्थायी एक्सेस सक्रिय ✓`);
          closeModal();
          if (typeof onSubmitted === "function") onSubmitted(res);
        } catch (err) {
          if (errBox) {
            errBox.textContent = err?.message || "पेमेंट सबमिट करने में त्रुटि";
            errBox.style.display = "block";
          }
          submitBtn.disabled = false;
          submitBtn.textContent = "✅ पेमेंट विवरण भेजें (24 घंटे तुरंत एक्सेस पाएं)";
        }
      });
    };

    renderBody();
  } catch (err) {
    bodyEl.innerHTML = `<div class="alert-box alert-danger">लोड करने में त्रुटि: ${escapeHtml(err?.message || String(err))}</div>`;
  }
}

function renderWebSubscriptionExpiredUi(subStatus) {
  if (!subStatus || !subStatus.expired) return;
  const expDateStr = subStatus.expiryMs
    ? new Date(subStatus.expiryMs).toLocaleDateString("hi-IN", { day: "2-digit", month: "short", year: "numeric" })
    : "";
  const planName = escapeHtml(subStatus.planTitle || "सब्सक्रिप्शन प्लान");

  // 1. Persistent high-contrast top banner inside main container
  if (!document.getElementById("vtSubExpiredBanner")) {
    const mainEl = document.querySelector("main.page-container") || document.body;
    const banner = document.createElement("div");
    banner.id = "vtSubExpiredBanner";
    banner.className = "alert-box alert-danger";
    banner.style.cssText = "margin-bottom:14px;border:2px solid #b91c1c;background:#fef2f2;color:#7f1d1d;font-weight:700;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;";
    banner.innerHTML = `
      <div style="flex:1 1 240px;">
        ⚠️ <strong>सब्सक्रिप्शन समाप्त हो गया है!</strong> (${planName}${expDateStr ? ` • समाप्ति: ${escapeHtml(expDateStr)}` : ""}) — कृपया प्लान चुनकर रिन्यू करें।
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-primary btn-sm" id="vtSubBannerRenewBtn" style="min-height:42px;">💳 प्लान चुनें / रिन्यू करें</button>
        <button type="button" class="btn btn-danger btn-sm" id="vtSubBannerDetailsBtn" style="min-height:42px;">विवरण देखें</button>
      </div>
    `;
    mainEl.insertBefore(banner, mainEl.firstChild);
    banner.querySelector("#vtSubBannerRenewBtn")?.addEventListener("click", () => openWebSubscriptionModal(getWebSession()));
    banner.querySelector("#vtSubBannerDetailsBtn")?.addEventListener("click", () => showSubExpiredModal());
  }

  const showSubExpiredModal = () => {
    document.getElementById("vtSubExpiredModal")?.remove();
    const modal = document.createElement("div");
    modal.id = "vtSubExpiredModal";
    modal.className = "modal-overlay open";
    modal.style.cssText = "z-index:99990;background:rgba(15,23,42,0.86);backdrop-filter:blur(4px);";
    modal.innerHTML = `
      <div class="modal-box" style="max-width:480px;" role="alertdialog" aria-modal="true">
        <div class="modal-header" style="background:#fef2f2;border-bottom:1px solid #fecaca;">
          <h3 style="color:#991b1b;">${subStatus.reason === "ROLE_NOT_COVERED" ? "🔒 प्लान में भूमिका शामिल नहीं" : "⚠️ सब्सक्रिप्शन अवधि समाप्त"}</h3>
        </div>
        <div class="modal-body" style="color:var(--text);">
          <p style="margin:0 0 10px 0;font-size:14px;line-height:1.55;">
            ${subStatus.reason === "ROLE_NOT_COVERED"
              ? `आपके विद्यालय का वर्तमान प्लान (<strong>${planName}</strong>) आपकी भूमिका के लिए सक्रिय नहीं है।`
              : `आपके विद्यालय का <strong>${planName}</strong>${expDateStr ? ` (दिनांक <strong>${escapeHtml(expDateStr)}</strong> को)` : ""} समाप्त हो चुका है।`}
          </p>
          <div class="alert-box alert-warn" style="font-size:13px;margin:0 0 12px 0;">
            सेवाएं पुनः शुरू करने के लिए नीचे <strong>प्लान चुनें / रिन्यू करें</strong> बटन से UPI QR द्वारा भुगतान करें या लॉगआउट करें।
          </div>
        </div>
        <div class="modal-footer" style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
          <button type="button" class="btn btn-outline btn-sm" id="vtSubModalLogoutBtn" style="min-height:44px;">🚪 लॉगआउट</button>
          <button type="button" class="btn btn-primary btn-sm" id="vtSubModalRenewBtn" style="min-height:44px;font-weight:800;">💳 प्लान चुनें / रिन्यू करें</button>
        </div>
      </div>
    `;
    modal.querySelector("#vtSubModalRenewBtn")?.addEventListener("click", () => {
      modal.remove();
      openWebSubscriptionModal(getWebSession());
      const checkReopen = setInterval(() => {
        if (!document.getElementById("vtWebSubPurchaseModal")) {
          clearInterval(checkReopen);
          if (document.getElementById("vtSubExpiredBanner")) {
            showSubExpiredModal();
          }
        }
      }, 400);
    });
    modal.querySelector("#vtSubModalLogoutBtn")?.addEventListener("click", () => logoutSchoolUserOnly());
    document.body.appendChild(modal);
  };

  // Non-dismissible full-screen lockout on expired subscription
  showSubExpiredModal();
}

function renderWebPreExpiryReminderBanner(subStatus) {
  if (!subStatus || subStatus.expired || !subStatus.expiryMs) return;
  const remMs = Number(subStatus.expiryMs) - Date.now();
  if (remMs <= 0 || remMs > 48 * 60 * 60 * 1000) return;
  if (document.getElementById("vtSubPreExpiryBanner")) return;
  const hrsLeft = Math.max(1, Math.ceil(remMs / (60 * 60 * 1000)));
  const mainEl = document.querySelector("main.page-container") || document.body;
  const banner = document.createElement("div");
  banner.id = "vtSubPreExpiryBanner";
  banner.className = "alert-box alert-warn";
  banner.style.cssText = "margin-bottom:12px;border:1.5px solid #d97706;background:#fffbeb;color:#78350f;font-weight:700;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;";
  banner.innerHTML = `
    <div style="flex:1 1 240px;">
      ⏰ <strong>रिमाइंडर:</strong> आपका सब्सक्रिप्शन प्लान (<strong>${escapeHtml(subStatus.planTitle || "Subscription")}</strong>) लगभग <strong>${hrsLeft} घंटे</strong> में समाप्त होने वाला है।
    </div>
    <button type="button" class="btn btn-primary btn-sm" id="vtSubPreExpRenewBtn" style="min-height:42px;">💳 अभी रिन्यू करें</button>
  `;
  mainEl.insertBefore(banner, mainEl.firstChild);
  banner.querySelector("#vtSubPreExpRenewBtn")?.addEventListener("click", () => openWebSubscriptionModal(getWebSession()));
}

// ==================== CLASS TEACHER STUDENT PROFILE PERMISSIONS (WEB + ANDROID SYNC) ====================
export const STUDENT_PROFILE_FIELD_SPECS = [
  { key: "photo", labelHi: "विद्यार्थी फोटो", labelEn: "Student Photo", isFormEditableField: true },
  { key: "fullName", labelHi: "विद्यार्थी का नाम", labelEn: "Student Name", isFormEditableField: true },
  { key: "classId", labelHi: "कक्षा", labelEn: "Class", isFormEditableField: true },
  { key: "admissionDate", labelHi: "प्रवेश दिनांक", labelEn: "Admission Date", isFormEditableField: true },
  { key: "admissionNo", labelHi: "प्रवेश क्रमांक (SR No.)", labelEn: "Admission No.", isFormEditableField: true },
  { key: "rollNo", labelHi: "रोल नंबर", labelEn: "Roll Number", isFormEditableField: true },
  { key: "dob", labelHi: "जन्म तिथि", labelEn: "Date of Birth", isFormEditableField: true },
  { key: "birthPlace", labelHi: "जन्म स्थान", labelEn: "Birth Place", isFormEditableField: true },
  { key: "gender", labelHi: "लिंग", labelEn: "Gender", isFormEditableField: true },
  { key: "fatherName", labelHi: "पिता का नाम", labelEn: "Father's Name", isFormEditableField: true },
  { key: "motherName", labelHi: "माता का नाम", labelEn: "Mother's Name", isFormEditableField: true },
  { key: "parentsMobile", labelHi: "माता-पिता मोबाइल नंबर", labelEn: "Parents Mobile", isFormEditableField: true },
  { key: "parentsBusiness", labelHi: "माता-पिता व्यवसाय", labelEn: "Parents Occupation", isFormEditableField: true },
  { key: "guardianDetails", labelHi: "अभिभावक विवरण", labelEn: "Guardian Details", isFormEditableField: true },
  { key: "lateOrphanStatus", labelHi: "अनाथ / स्वर्गीय / RTE स्थिति", labelEn: "Orphan / Late / RTE", isFormEditableField: true },
  { key: "address", labelHi: "पता (गाँव, ढाणी, स्थायी व वर्तमान)", labelEn: "Address Details", isFormEditableField: true },
  { key: "categoryCasteReligion", labelHi: "वर्ग, जाति व धर्म", labelEn: "Category, Caste & Religion", isFormEditableField: true },
  { key: "aadhaarJanAadhaar", labelHi: "आधार व जन आधार नंबर", labelEn: "Aadhaar & Jan Aadhaar", isFormEditableField: true },
  { key: "apaarId", labelHi: "APAAR ID", labelEn: "APAAR ID", isFormEditableField: true },
  { key: "penNo", labelHi: "PEN नंबर / National ID", labelEn: "PEN / National ID", isFormEditableField: true },
  { key: "nicId", labelHi: "NIC / छात्र ID", labelEn: "NIC ID", isFormEditableField: true },
  { key: "siblings", labelHi: "भाई-बहन विवरण", labelEn: "Siblings Details", isFormEditableField: true },
  { key: "busTransport", labelHi: "स्कूल बस / परिवहन", labelEn: "School Bus Transport", isFormEditableField: true },
  { key: "previousSchool", labelHi: "पिछला विद्यालय व परिणाम", labelEn: "Previous School & Result", isFormEditableField: true },
  { key: "previousDues", labelHi: "पिछला बकाया शुल्क", labelEn: "Previous Dues", isFormEditableField: true },
  { key: "subjectsChoice", labelHi: "वैकल्पिक / व्यावसायिक विषय", labelEn: "Optional / Vocational Subjects", isFormEditableField: false },
  { key: "boardResults", labelHi: "बोर्ड परीक्षा परिणाम", labelEn: "Board Exam Results", isFormEditableField: false },
  { key: "attendanceTab", labelHi: "उपस्थिति टैब", labelEn: "Attendance Tab", isFormEditableField: false },
  { key: "feesTab", labelHi: "फीस एवं रसीद टैब", labelEn: "Fees & Receipts Tab", isFormEditableField: false },
  { key: "resultsTab", labelHi: "परीक्षा परिणाम टैब", labelEn: "Exam Results Tab", isFormEditableField: false }
];

function normalizeClassProfilePermissionWeb(cid, rawObj) {
  if (!Number.isFinite(cid) || cid <= 0 || !rawObj || typeof rawObj !== "object") return null;
  const rawFields = rawObj.fields && typeof rawObj.fields === "object" ? rawObj.fields : {};
  const cleanFields = {};
  for (const sp of STUDENT_PROFILE_FIELD_SPECS) {
    const val = String(rawFields[sp.key] || "HIDDEN").trim().toUpperCase();
    cleanFields[sp.key] = (val === "EDITABLE" || val === "EDIT")
      ? "EDITABLE"
      : (val === "VIEW_ONLY" || val === "VIEW" || val === "READ_ONLY")
        ? "VIEW_ONLY"
        : "HIDDEN";
  }
  for (const [fk, fv] of Object.entries(rawFields)) {
    if (!(fk in cleanFields)) {
      const val = String(fv || "HIDDEN").trim().toUpperCase();
      cleanFields[fk] = (val === "EDITABLE" || val === "EDIT")
        ? "EDITABLE"
        : (val === "VIEW_ONLY" || val === "VIEW" || val === "READ_ONLY")
          ? "VIEW_ONLY"
          : "HIDDEN";
    }
  }
  return {
    classId: cid,
    allFieldsEditable: Boolean(rawObj.allFieldsEditable),
    fields: cleanFields,
    updatedAt: Number(rawObj.updatedAt || 0),
    updatedBy: String(rawObj.updatedBy || "")
  };
}

function hasClassProfilePermissionDataWeb(pol) {
  if (!pol || typeof pol !== "object") return false;
  if (pol.allFieldsEditable) return true;
  return Object.values(pol.fields || {}).some((v) => String(v || "HIDDEN").toUpperCase() !== "HIDDEN");
}

function extractClassesMapFromPermRawWeb(raw) {
  const out = {};
  if (!raw || typeof raw !== "object") return out;
  const classesObj = raw.classes && typeof raw.classes === "object" ? raw.classes : raw;
  for (const [k, v] of Object.entries(classesObj)) {
    const cid = Number(v?.classId || k);
    const norm = normalizeClassProfilePermissionWeb(cid, v);
    if (norm) out[String(cid)] = norm;
  }
  return out;
}

function mergeClassPermissionMapsWeb(...sources) {
  const merged = {};
  for (const src of sources) {
    if (!src || typeof src !== "object") continue;
    for (const [k, pol] of Object.entries(src)) {
      const cid = Number(pol?.classId || k);
      if (!Number.isFinite(cid) || cid <= 0) continue;
      const key = String(cid);
      const prev = merged[key];
      if (!prev || Number(pol.updatedAt || 0) > Number(prev.updatedAt || 0)) {
        merged[key] = pol;
      } else if (
        Number(pol.updatedAt || 0) === Number(prev.updatedAt || 0) &&
        !hasClassProfilePermissionDataWeb(prev) &&
        hasClassProfilePermissionDataWeb(pol)
      ) {
        merged[key] = pol;
      }
    }
  }
  return merged;
}

export async function fetchStudentProfilePermissions(session, prefetchedClasses = null, forceRefresh = false) {
  if (!session || !session.nodeName) return { classes: {} };
  const sessKey = String(session.sessionKey || "").trim();

  const [classesList, sessRaw, rootRaw] = await Promise.all([
    Array.isArray(prefetchedClasses)
      ? Promise.resolve(prefetchedClasses)
      : fetchSchoolEntity(session, "classes", forceRefresh).catch(() => []),
    sessKey
      ? rtdbGet(
          session.dataUrl,
          `${session.nodeName}/${sessKey}/system_config/student_profile_permissions`,
          session.webApiKey
        ).catch(() => null)
      : Promise.resolve(null),
    rtdbGet(
      session.dataUrl,
      `${session.nodeName}/system_config/student_profile_permissions`,
      session.webApiKey
    ).catch(() => null)
  ]);

  const classProfileMap = {};
  if (Array.isArray(classesList)) {
    for (const cls of classesList) {
      if (!cls || typeof cls !== "object") continue;
      const cid = Number(cls.id || 0);
      const rawPerm = cls.studentProfilePermissions || cls.classTeacherProfilePermissions;
      const norm = normalizeClassProfilePermissionWeb(cid, rawPerm);
      if (norm) classProfileMap[String(cid)] = norm;
    }
  }

  const sessMap = extractClassesMapFromPermRawWeb(sessRaw);
  const rootMap = extractClassesMapFromPermRawWeb(rootRaw);
  const mergedClasses = mergeClassPermissionMapsWeb(classProfileMap, sessMap, rootMap);
  const maxUpdatedAt = Math.max(
    Number(sessRaw?.updatedAt || 0),
    Number(rootRaw?.updatedAt || 0),
    ...Object.values(mergedClasses).map((c) => Number(c?.updatedAt || 0)),
    0
  );
  return { updatedAt: maxUpdatedAt, classes: mergedClasses };
}

export async function saveStudentProfilePermissions(session, policyRoot) {
  if (!session || !session.nodeName) throw new Error("अमान्य सत्र");
  const now = Date.now();
  const sessKey = String(session.sessionKey || "").trim();
  const sessId = Number(session.activeSessionId || session.sessionId || 1);
  const actor = String(session.displayName || session.username || "Admin").trim();

  const rawClasses = policyRoot?.classes && typeof policyRoot.classes === "object" ? policyRoot.classes : {};
  const cleanClasses = {};
  for (const [k, v] of Object.entries(rawClasses)) {
    const cid = Number(v?.classId || k);
    const norm = normalizeClassProfilePermissionWeb(cid, v);
    if (norm) {
      cleanClasses[String(cid)] = {
        ...norm,
        updatedAt: Number(norm.updatedAt || now) || now,
        updatedBy: norm.updatedBy || actor
      };
    }
  }

  // Patch existing session Class Profiles (never create orphan stub class nodes)
  let patchedClassCount = 0;
  if (sessKey) {
    const existingClasses = await fetchSchoolEntity(session, "classes", true).catch(() => []);
    const existingClassIds = new Set(
      (Array.isArray(existingClasses) ? existingClasses : [])
        .map((c) => Number(c?.id || 0))
        .filter((id) => id > 0)
    );
    const patchPromises = [];
    for (const [k, pol] of Object.entries(cleanClasses)) {
      const cid = Number(k);
      if (!existingClassIds.has(cid)) continue;
      patchedClassCount += 1;
      patchPromises.push(
        rtdbPatch(
          session.dataUrl,
          `${session.nodeName}/${sessKey}/classes/${cid}`,
          {
            studentProfilePermissions: pol,
            currentSessionId: sessId,
            updatedAt: pol.updatedAt || now
          },
          session.webApiKey
        )
      );
    }
    if (patchPromises.length > 0) {
      await Promise.all(patchPromises);
    }
  }

  const payload = {
    updatedAt: now,
    classes: cleanClasses
  };

  if (sessKey) {
    await rtdbPut(
      session.dataUrl,
      `${session.nodeName}/${sessKey}/system_config/student_profile_permissions`,
      payload,
      session.webApiKey
    );
  }
  await rtdbPut(
    session.dataUrl,
    `${session.nodeName}/system_config/student_profile_permissions`,
    payload,
    session.webApiKey
  );

  clearEntityCache(session, "classes");
  if (sessKey) {
    if (patchedClassCount > 0) {
      await emitLiveSignal(session, "classes", `${sessKey}/classes`).catch(() => {});
    }
    await emitLiveSignal(
      session,
      "student_profile_permissions",
      `${sessKey}/system_config/student_profile_permissions`
    ).catch(() => {});
  } else {
    await emitLiveSignal(session, "student_profile_permissions", "system_config/student_profile_permissions").catch(() => {});
  }

  logWebActivity(
    session,
    "UPDATE_STUDENT_PROFILE_PERMISSIONS",
    "कक्षा अध्यापक विद्यार्थी प्रोफ़ाइल अनुमतियां अपडेट की गईं",
    `Session: ${session.activeSessionName || sessKey || "-"} | Classes: ${Object.keys(cleanClasses).length}`
  ).catch(() => {});
  return payload;
}

export function getWebStudentFieldAccess(policyRoot, classId, fieldKey, isAdminOrStandardUser) {
  if (isAdminOrStandardUser) return "EDITABLE";
  const clsPol = policyRoot?.classes?.[String(Number(classId || 0))];
  if (!clsPol) return "HIDDEN";
  if (clsPol.allFieldsEditable) return "EDITABLE";
  const raw = String(clsPol.fields?.[fieldKey] || "HIDDEN").trim().toUpperCase();
  if (raw === "EDITABLE" || raw === "EDIT") return "EDITABLE";
  if (raw === "VIEW_ONLY" || raw === "VIEW" || raw === "READ_ONLY") return "VIEW_ONLY";
  return "HIDDEN";
}

export function canClassTeacherOpenStudentEditWeb(policyRoot, classId) {
  const clsPol = policyRoot?.classes?.[String(Number(classId || 0))];
  if (!clsPol) return false;
  if (clsPol.allFieldsEditable) return true;
  return STUDENT_PROFILE_FIELD_SPECS.some(
    (sp) => sp.isFormEditableField && String(clsPol.fields?.[sp.key] || "").toUpperCase() === "EDITABLE"
  );
}

export function hasAnyVisibleStudentFieldForTeacherWeb(policyRoot, classId) {
  const clsPol = policyRoot?.classes?.[String(Number(classId || 0))];
  if (!clsPol) return false;
  if (clsPol.allFieldsEditable) return true;
  return STUDENT_PROFILE_FIELD_SPECS.some((sp) => {
    const acc = String(clsPol.fields?.[sp.key] || "HIDDEN").toUpperCase();
    return acc !== "HIDDEN";
  });
}

export function initWebSchoolBellEngine(session) {
  if (!session || session.role === "PARENTS") return;
  _bellState.session = session;
  _bellState.cachedKeys = { ...bellLoadMeta().keyToUrl };
  bellUpdateHeaderButtonUi();

  const unlockOnce = () => {
    unlockBellAudioContext();
    if (_bellState.unlocked && _bellSpeechUnlocked) {
      window.removeEventListener("touchend", unlockOnce);
      window.removeEventListener("click", unlockOnce);
      window.removeEventListener("pointerdown", unlockOnce);
      window.removeEventListener("keydown", unlockOnce);
    }
  };
  window.addEventListener("touchend", unlockOnce, { passive: true });
  window.addEventListener("click", unlockOnce, { passive: true });
  window.addEventListener("pointerdown", unlockOnce, { passive: true });
  window.addEventListener("keydown", unlockOnce, { passive: true });

  if (!window.__vtBellVisBound) {
    window.__vtBellVisBound = true;
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) checkBellTicker();
    });
  }

  const isNonTeacher = session.role === "STANDARD_USER" || Boolean(session.isAdminModeOn);
  refreshVidyaTrackBellEngine({ triggerOfflineDownload: isNonTeacher }).catch(() => {});

  if (_bellState.timerId) clearInterval(_bellState.timerId);
  _bellState.timerId = setInterval(() => {
    checkBellTicker();
  }, 12000);
}

// ================= REAL-TIME TEACHER ONLINE/OFFLINE PRESENCE (ANDROID PARITY) =================
const WEB_PRESENCE_GRACE_MS = 120000;
const WEB_PRESENCE_HEARTBEAT_MS = 45000;
const _webPresenceState = {
  timerId: null,
  activeTeacherId: 0,
  activeSession: null,
  lastOwnWriteMs: 0,
  boundUnload: false
};

export function isWebTeacherOnline(info, nowMs = getWebTrustedNowMsAlways()) {
  if (!info || !info.isOnline) return false;
  const lastSeen = Number(info.lastSeenMs || 0);
  if (lastSeen <= 0) return false;
  const ageMs = nowMs - lastSeen;
  return ageMs >= -90000 && ageMs <= WEB_PRESENCE_GRACE_MS;
}

export function formatWebTeacherLastSeen(lastSeenMs, nowMs = getWebTrustedNowMsAlways()) {
  const ts = Number(lastSeenMs || 0);
  if (ts <= 0) return "";
  const diffMs = Math.max(0, nowMs - ts);
  const totalMin = Math.floor(diffMs / 60000);
  if (totalMin < 1) return "Just now";
  if (totalMin < 60) return `${totalMin}m ago`;
  if (totalMin < 600) {
    const hours = Math.floor(totalMin / 60);
    const mins = totalMin % 60;
    return mins === 0 ? `${hours}h ago` : `${hours}h ${mins}m ago`;
  }
  if (totalMin < 1440) {
    const hours = Math.floor(totalMin / 60);
    const quantizedMins = Math.floor((totalMin % 60) / 5) * 5;
    return quantizedMins === 0 ? `${hours}h ago` : `${hours}h ${quantizedMins}m ago`;
  }
  if (totalMin < 10080) {
    const totalHours = Math.floor(totalMin / 60);
    const days = Math.floor(totalHours / 24);
    const remHours = totalHours % 24;
    return remHours === 0 ? `${days}d ago` : `${days}d ${remHours}h ago`;
  }
  const totalDays = Math.floor(totalMin / 1440);
  const weeks = Math.floor(totalDays / 7);
  const remDays = totalDays % 7;
  return remDays === 0 ? `${weeks}w ago` : `${weeks}w ${remDays}d ago`;
}

function _resolvePresenceTargetBases(baseUrl) {
  const trimmed = String(baseUrl || "").trim().replace(/\/+$/, "");
  if (!trimmed || isManagedDualRtdbUrl(trimmed)) {
    const active = getActiveDualRtdbUrl();
    const list = [active, PRIMARY_RTDB_URL, SECONDARY_RTDB_URL];
    return Array.from(new Set(list.filter(Boolean)));
  }
  return [trimmed];
}

function _anchorWebEpochFromResponse(resp) {
  try {
    const dateHdr = resp?.headers?.get?.("Date");
    if (dateHdr) {
      const parsedMs = Date.parse(dateHdr);
      if (Number.isFinite(parsedMs) && parsedMs >= WEB_MIN_VALID_EPOCH_MS) {
        _anchorWebTrustedEpoch(parsedMs);
      }
    }
  } catch (_) {}
}

export async function pushWebTeacherPresence(session, teacherId, isOnline, useKeepalive = false) {
  const tid = Number(teacherId || 0);
  if (!session || !session.nodeName || tid <= 0) return;
  if (!useKeepalive) {
    await refreshDualFirebaseActiveConfig(false).catch(() => {});
  }
  const nowMs = getWebTrustedNowMsAlways();
  if (isOnline) _webPresenceState.lastOwnWriteMs = nowMs;
  const payload = {
    teacherId: tid,
    isOnline: Boolean(isOnline),
    platform: "WEB",
    deviceName: getWebDeviceLabel(),
    appVersion: `Web v${WEB_PORTAL_VERSION}`,
    lastLoginMs: Number(session.loggedInAt || nowMs),
    lastSeenMs: { ".sv": "timestamp" }
  };
  const cleanPath = `${String(session.nodeName).replace(/^\/+|\/+$/g, "")}/teacher_presence/${tid}`;
  const bases = _resolvePresenceTargetBases(session.dataUrl);
  const bodyStr = JSON.stringify(payload);
  await Promise.all(bases.map(async (cleanBase) => {
    try {
      const matchedProj = _findManagedProjectByUrl(cleanBase);
      const apiKey = cleanBase === SECONDARY_RTDB_URL ? (SECONDARY_FIREBASE_CONFIG?.apiKey || "") : (isPrimaryRtdbUrl(cleanBase) ? "" : (matchedProj?.webApiKey || session.webApiKey || ""));
      const token = await getAuthTokenForUrl(cleanBase, apiKey);
      const url = `${cleanBase}/${cleanPath}.json?auth=${encodeURIComponent(token)}`;
      const resp = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: bodyStr,
        keepalive: Boolean(useKeepalive)
      });
      _anchorWebEpochFromResponse(resp);
      if (resp && resp.ok && !useKeepalive && isOnline) {
        const data = await resp.json().catch(() => null);
        const serverTs = Number(data?.lastSeenMs || 0);
        if (serverTs > 0) {
          _anchorWebTrustedEpoch(serverTs);
          if (serverTs > _webPresenceState.lastOwnWriteMs) {
            _webPresenceState.lastOwnWriteMs = serverTs;
          }
        }
      }
    } catch (_) {}
  }));
}

export async function fetchTeacherPresenceMap(session) {
  const map = new Map();
  if (!session || !session.nodeName) return map;
  await refreshDualFirebaseActiveConfig(false).catch(() => {});
  const cleanNode = String(session.nodeName).replace(/^\/+|\/+$/g, "");
  const bases = _resolvePresenceTargetBases(session.dataUrl);
  const results = await Promise.all(bases.map(async (cleanBase) => {
    try {
      const apiKey = cleanBase === SECONDARY_RTDB_URL ? (SECONDARY_FIREBASE_CONFIG?.apiKey || "") : (isPrimaryRtdbUrl(cleanBase) ? "" : (session.webApiKey || ""));
      const token = await getAuthTokenForUrl(cleanBase, apiKey);
      const url = `${cleanBase}/${cleanNode}/teacher_presence.json?auth=${encodeURIComponent(token)}`;
      const res = await fetch(url, { method: "GET" });
      _anchorWebEpochFromResponse(res);
      if (!res.ok) return null;
      return await res.json().catch(() => null);
    } catch (_) {
      return null;
    }
  }));
  // Merge BOTH Dual Firebase projects, strictly keeping the newest server-time lastSeenMs (App or Web!)
  results.forEach((raw) => {
    if (!raw || typeof raw !== "object") return;
    Object.entries(raw).forEach(([k, v]) => {
      if (!v || typeof v !== "object") return;
      const tid = Number(v.teacherId || k || 0);
      if (tid <= 0) return;
      const incoming = {
        teacherId: tid,
        isOnline: Boolean(v.isOnline),
        platform: String(v.platform || "").trim().toUpperCase(),
        deviceName: String(v.deviceName || "").trim(),
        appVersion: String(v.appVersion || "").trim(),
        lastLoginMs: Number(v.lastLoginMs || 0),
        lastSeenMs: Number(v.lastSeenMs || 0)
      };
      const existing = map.get(tid);
      if (!existing || incoming.lastSeenMs > existing.lastSeenMs ||
          (incoming.lastSeenMs === existing.lastSeenMs && incoming.isOnline && !existing.isOnline)) {
        map.set(tid, incoming);
      }
    });
  });
  if (_webPresenceState.activeTeacherId > 0 && _webPresenceState.lastOwnWriteMs > 0) {
    const ownId = _webPresenceState.activeTeacherId;
    const remote = map.get(ownId);
    if (!remote || Number(remote.lastSeenMs || 0) < _webPresenceState.lastOwnWriteMs) {
      map.set(ownId, {
        teacherId: ownId,
        isOnline: true,
        lastSeenMs: _webPresenceState.lastOwnWriteMs
      });
    }
  }
  return map;
}

export function startWebTeacherPresence(session) {
  const tid = Number(session?.teacherId || 0);
  if (!session || tid <= 0) return;
  _webPresenceState.activeSession = session;
  _webPresenceState.activeTeacherId = tid;
  if (_webPresenceState.timerId) {
    clearInterval(_webPresenceState.timerId);
    _webPresenceState.timerId = null;
  }
  pushWebTeacherPresence(session, tid, true, false).catch(() => {});
  _webPresenceState.timerId = setInterval(() => {
    if (document.visibilityState !== "hidden" && _webPresenceState.activeTeacherId > 0) {
      pushWebTeacherPresence(_webPresenceState.activeSession, _webPresenceState.activeTeacherId, true, false).catch(() => {});
    }
  }, WEB_PRESENCE_HEARTBEAT_MS);

  if (!_webPresenceState.boundUnload) {
    _webPresenceState.boundUnload = true;
    const markOfflineBestEffort = () => {
      const s = _webPresenceState.activeSession;
      const id = _webPresenceState.activeTeacherId;
      if (s && id > 0) {
        pushWebTeacherPresence(s, id, false, true).catch(() => {});
      }
    };
    window.addEventListener("pagehide", markOfflineBestEffort);
    window.addEventListener("beforeunload", markOfflineBestEffort);
    document.addEventListener("visibilitychange", () => {
      const s = _webPresenceState.activeSession;
      const id = _webPresenceState.activeTeacherId;
      if (!s || id <= 0) return;
      if (document.visibilityState === "visible") {
        pushWebTeacherPresence(s, id, true, false).catch(() => {});
      }
    });
  }
}

export async function stopWebTeacherPresence(session = null) {
  const targetSession = session || _webPresenceState.activeSession;
  const targetId = Number(session?.teacherId || _webPresenceState.activeTeacherId || 0);
  if (_webPresenceState.timerId) {
    clearInterval(_webPresenceState.timerId);
    _webPresenceState.timerId = null;
  }
  _webPresenceState.activeTeacherId = 0;
  _webPresenceState.lastOwnWriteMs = 0;
  if (targetSession && targetId > 0) {
    await pushWebTeacherPresence(targetSession, targetId, false, true).catch(() => {});
  }
}

// ================= ALL-USER MULTI-DEVICE WEB PRESENCE (ANDROID ADMIN PARITY) =================
const WEB_USER_DEVICE_KEY = "vt_web_device_id_v1";
const _webUserPresenceState = {
  timerId: null,
  activeSession: null,
  activeUserKey: "",
  boundUnload: false
};

export function safeUserPresenceKey(username) {
  const raw = String(username || "").trim().toLowerCase();
  if (!raw) return "";
  return raw.replace(/[.#$\[\]\/\s]+/g, "_");
}

export function getOrCreateWebDeviceId() {
  try {
    let id = localStorage.getItem(WEB_USER_DEVICE_KEY) || "";
    if (!id || !id.startsWith("web_")) {
      const rand = (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function")
        ? crypto.randomUUID().replace(/-/g, "").slice(0, 12)
        : (Date.now().toString(36) + Math.random().toString(36).slice(2, 8)).slice(0, 12);
      id = `web_${rand}`;
      localStorage.setItem(WEB_USER_DEVICE_KEY, id);
    }
    return id;
  } catch (_) {
    return `web_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function getWebDeviceLabel() {
  try {
    const ua = String(navigator.userAgent || "");
    let browser = "Web Browser";
    if (/Edg\//i.test(ua)) browser = "Edge";
    else if (/OPR\/|Opera/i.test(ua)) browser = "Opera";
    else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = "Chrome";
    else if (/Firefox\//i.test(ua)) browser = "Firefox";
    else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = "Safari";

    let os = "";
    if (/iPhone/i.test(ua)) os = "iPhone";
    else if (/iPad/i.test(ua)) os = "iPad";
    else if (/Android/i.test(ua)) os = "Android";
    else if (/Windows/i.test(ua)) os = "Windows";
    else if (/Mac OS X|Macintosh/i.test(ua)) os = "Mac";
    else if (/Linux/i.test(ua)) os = "Linux";

    return os ? `${browser} • ${os}` : browser;
  } catch (_) {
    return "Web Browser";
  }
}

export async function pushWebUserPresence(session, isOnline, useKeepalive = false) {
  const uKey = safeUserPresenceKey(session?.username);
  if (!session || !uKey) return;
  if (!useKeepalive) {
    await refreshDualFirebaseActiveConfig(false).catch(() => {});
  }
  const nowMs = getWebTrustedNowMsAlways();
  const deviceId = getOrCreateWebDeviceId();
  const loginEmail = String(auth.currentUser?.email || session.firebaseEmail || "").trim();
  const payload = {
    username: String(session.username || "").trim(),
    displayName: String(session.displayName || session.username || "").trim(),
    role: String(session.baseRole || session.role || "").trim().toUpperCase(),
    schoolCode: String(session.schoolCodeNumber || "").trim(),
    platform: "WEB",
    deviceId,
    deviceName: getWebDeviceLabel(),
    appVersion: `Web v${WEB_PORTAL_VERSION}`,
    loginEmail,
    isOnline: Boolean(isOnline),
    lastSeenMs: { ".sv": "timestamp" },
    lastLoginMs: Number(session.loggedInAt || nowMs)
  };
  const cleanPath = `User_Presence/${uKey}/${deviceId}`;
  const bases = _resolvePresenceTargetBases("");
  const bodyStr = JSON.stringify(payload);
  await Promise.all(bases.map(async (cleanBase) => {
    try {
      const matchedProj = _findManagedProjectByUrl(cleanBase);
      const apiKey = cleanBase === SECONDARY_RTDB_URL ? (SECONDARY_FIREBASE_CONFIG?.apiKey || "") : (matchedProj?.webApiKey || "");
      const token = await getAuthTokenForUrl(cleanBase, apiKey);
      const url = `${cleanBase}/${cleanPath}.json?auth=${encodeURIComponent(token)}`;
      const resp = await fetch(url, {
        method: "PUT",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: bodyStr,
        keepalive: Boolean(useKeepalive)
      });
      _anchorWebEpochFromResponse(resp);
      if (resp && resp.ok && !useKeepalive) {
        const data = await resp.json().catch(() => null);
        const serverTs = Number(data?.lastSeenMs || 0);
        if (serverTs > 0) _anchorWebTrustedEpoch(serverTs);
      }
    } catch (_) {}
  }));
}

export function startWebUserPresence(session) {
  const uKey = safeUserPresenceKey(session?.username);
  if (!session || !uKey) return;
  if (_webUserPresenceState.activeUserKey && _webUserPresenceState.activeUserKey !== uKey && _webUserPresenceState.activeSession) {
    pushWebUserPresence(_webUserPresenceState.activeSession, false, false).catch(() => {});
  }
  _webUserPresenceState.activeSession = session;
  _webUserPresenceState.activeUserKey = uKey;
  if (_webUserPresenceState.timerId) {
    clearInterval(_webUserPresenceState.timerId);
    _webUserPresenceState.timerId = null;
  }
  pushWebUserPresence(session, true, false).catch(() => {});
  _webUserPresenceState.timerId = setInterval(() => {
    if (document.visibilityState !== "hidden" && _webUserPresenceState.activeSession) {
      pushWebUserPresence(_webUserPresenceState.activeSession, true, false).catch(() => {});
    }
  }, WEB_PRESENCE_HEARTBEAT_MS);

  if (!_webUserPresenceState.boundUnload) {
    _webUserPresenceState.boundUnload = true;
    const markUserOfflineBestEffort = () => {
      const s = _webUserPresenceState.activeSession;
      if (s && _webUserPresenceState.activeUserKey) {
        pushWebUserPresence(s, false, true).catch(() => {});
      }
    };
    window.addEventListener("pagehide", markUserOfflineBestEffort);
    window.addEventListener("beforeunload", markUserOfflineBestEffort);
    document.addEventListener("visibilitychange", () => {
      const s = _webUserPresenceState.activeSession;
      if (!s || !_webUserPresenceState.activeUserKey) return;
      if (document.visibilityState === "visible") {
        pushWebUserPresence(s, true, false).catch(() => {});
      }
    });
  }
}

export async function stopWebUserPresence(session = null) {
  const targetSession = session || _webUserPresenceState.activeSession;
  if (_webUserPresenceState.timerId) {
    clearInterval(_webUserPresenceState.timerId);
    _webUserPresenceState.timerId = null;
  }
  _webUserPresenceState.activeUserKey = "";
  _webUserPresenceState.activeSession = null;
  if (targetSession) {
    await pushWebUserPresence(targetSession, false, true).catch(() => {});
  }
}

export async function fetchAllUserPresenceMap(session) {
  const map = new Map();
  if (!session) return map;
  await refreshDualFirebaseActiveConfig(false).catch(() => {});
  const bases = _resolvePresenceTargetBases(session.dataUrl || "");
  const results = await Promise.all(bases.map(async (cleanBase) => {
    try {
      const matchedProj = _findManagedProjectByUrl(cleanBase);
      const apiKey = cleanBase === SECONDARY_RTDB_URL ? (SECONDARY_FIREBASE_CONFIG?.apiKey || "") : (matchedProj?.webApiKey || "");
      const token = await getAuthTokenForUrl(cleanBase, apiKey);
      const url = `${cleanBase}/User_Presence.json?auth=${encodeURIComponent(token)}`;
      const res = await fetch(url, { method: "GET" });
      _anchorWebEpochFromResponse(res);
      if (!res.ok) return null;
      return await res.json().catch(() => null);
    } catch (_) {
      return null;
    }
  }));
  results.forEach((root) => {
    if (!root || typeof root !== "object") return;
    Object.entries(root).forEach(([uKey, devices]) => {
      if (!devices || typeof devices !== "object") return;
      const cleanUKey = String(uKey).trim().toLowerCase();
      if (!map.has(cleanUKey)) map.set(cleanUKey, new Map());
      const devMap = map.get(cleanUKey);
      Object.entries(devices).forEach(([devId, raw]) => {
        if (!raw || typeof raw !== "object") return;
        const incoming = {
          username: String(raw.username || cleanUKey).trim(),
          displayName: String(raw.displayName || "").trim(),
          role: String(raw.role || "").trim().toUpperCase(),
          schoolCode: String(raw.schoolCode || "").trim(),
          platform: String(raw.platform || "APP").trim().toUpperCase(),
          deviceId: String(raw.deviceId || devId).trim(),
          deviceName: String(raw.deviceName || "").trim(),
          appVersion: String(raw.appVersion || "").trim(),
          isOnline: Boolean(raw.isOnline),
          lastSeenMs: Number(raw.lastSeenMs || 0),
          lastLoginMs: Number(raw.lastLoginMs || 0)
        };
        const existing = devMap.get(incoming.deviceId);
        if (!existing || incoming.lastSeenMs > existing.lastSeenMs ||
            (incoming.lastSeenMs === existing.lastSeenMs && incoming.isOnline && !existing.isOnline)) {
          devMap.set(incoming.deviceId, incoming);
        }
      });
    });
  });
  const out = new Map();
  map.forEach((devMap, uKey) => {
    out.set(uKey, Array.from(devMap.values()));
  });
  return out;
}

export function initAppShell(session, activeKey, pageTitle, onRefresh = null) {
  document.body.classList.add("has-app-shell");
  const navItems = buildNavigationItems(session.role);
  const bottomItems = navItems.slice(0, 5);
  const isAdminAccount = isWebAdminRole(session.role, session.username);
  const showAdminToggle = session.baseRole === "TEACHER" && Boolean(session.isTeacherAdminEligible);
  const isAdminModeOn = showAdminToggle && Boolean(session.isAdminModeOn);
  const canSwitchSession = session.role === "STANDARD_USER" || isAdminAccount || isAdminModeOn;
  const isPersonalSessView = Boolean(session.isPersonalSessionOverride);
  const showBellBtn = session.role === "TEACHER" || session.role === "STANDARD_USER" || isAdminAccount || isAdminModeOn;

  const headerHtml = `
    <header class="app-header">
      <div class="header-left">
        <button type="button" class="menu-btn" id="openDrawerBtn" aria-label="मेनू खोलें">☰</button>
        <div class="header-title-wrap">
          <h1 class="header-title">${escapeHtml(pageTitle)}</h1>
          <div class="header-subtitle">${escapeHtml(session.schoolName)} • सत्र ${escapeHtml(session.activeSessionName)}${isPersonalSessView ? " (व्यक्तिगत दृश्य)" : ""}${isAdminModeOn ? " • 🛡️ Admin Mode ON" : ""}</div>
        </div>
      </div>
      <div class="header-actions">
        <div class="header-quick-group">
          <button type="button" class="icon-btn hdr-notif-btn" id="shellNotifHubBtn" title="नोटिफिकेशन कंट्रोल सेंटर व अलर्ट" aria-label="नोटिफिकेशन कंट्रोल सेंटर">
            <span aria-hidden="true">📬</span><span class="hdr-btn-label">सूचना</span>
          </button>
          ${onRefresh ? `<button type="button" class="icon-btn hdr-square-btn" id="shellRefreshBtn" title="डेटा रीफ़्रेश करें" aria-label="डेटा रीफ़्रेश करें">↻</button>` : ""}
          <button type="button" class="icon-btn hdr-more-btn" id="shellMoreToggleBtn" aria-haspopup="true" aria-expanded="false" aria-controls="shellHeaderOverflowPanel" aria-label="अन्य विकल्प" title="सत्र, बेल, मदद व लॉगआउट">
            <span aria-hidden="true">⋮</span>${(isPersonalSessView || isAdminModeOn) ? `<span class="hdr-more-dot" aria-hidden="true"></span>` : ""}
          </button>
        </div>
        <div class="header-overflow-panel" id="shellHeaderOverflowPanel" role="menu" aria-label="शीर्ष बार विकल्प">
          ${canSwitchSession ? `
            <button type="button" class="icon-btn hdr-session-btn ${isPersonalSessView ? "is-personal" : ""}" id="shellSessionSwitchBtn" title="शैक्षणिक सत्र बदलें (केवल मेरे लिए या सभी यूजर्स के लिए)">
              📅 ${escapeHtml(session.activeSessionName)} ▾
            </button>
          ` : ""}
          ${showAdminToggle ? `
            <button type="button" class="admin-mode-toggle ${isAdminModeOn ? "on" : ""}" id="shellAdminModeToggleBtn" role="switch" aria-checked="${isAdminModeOn ? "true" : "false"}" title="${isAdminModeOn ? "Admin Mode बंद करें (Teacher Portal)" : "Admin Mode चालू करें (Home Page)"}">
              <span class="amt-label">🛡️ Admin</span>
              <span class="amt-track"><span class="amt-knob"></span></span>
            </button>
          ` : ""}
          ${showBellBtn ? `<button type="button" class="icon-btn" id="shellBellBtn" title="स्वचालित स्कूल बेल व वॉयस अलर्ट">🔔 बेल</button>` : ""}
          <button type="button" class="icon-btn" id="shellLangToggleBtn" data-vt-lang-toggle="1" title="Switch Language (हिन्दी / English)">${getWebLang() === "en" ? "🌐 हिन्दी" : "🌐 English"}</button>
          <a href="./help.html" class="icon-btn ${activeKey === "help" ? "active" : ""}" id="shellHelpBtn" title="सहायता व चरणबद्ध गाइड (Help & FAQ)">❓ मदद</a>
          <button type="button" class="icon-btn hdr-logout-btn" id="shellLogoutBtn" title="लॉगआउट">🚪 बाहर</button>
        </div>
      </div>
    </header>

    <div class="drawer-backdrop" id="drawerBackdrop"></div>
    <aside class="nav-drawer" id="navDrawer">
      <div class="drawer-header">
        <div class="drawer-school">${escapeHtml(session.schoolName)}</div>
        <div class="drawer-user">
          👤 ${escapeHtml(session.displayName)} (${escapeHtml(isAdminModeOn ? "Admin Mode" : getDisplayRoleLabel(session.role))})<br>
          📧 ${escapeHtml(session.firebaseEmail)}<br>
          🏫 कोड: ${escapeHtml(session.schoolCodeNumber || "-")} • सत्र: ${escapeHtml(session.activeSessionName)}${isPersonalSessView ? " (व्यक्तिगत)" : ""}
        </div>
        ${canSwitchSession ? `
          <button type="button" class="btn btn-sm btn-block" id="drawerSessionSwitchBtn" style="margin-top:8px;background:${isPersonalSessView ? "#d97706" : "#0284c7"};color:#ffffff;font-weight:700;">
            📅 सत्र बदलें: ${escapeHtml(session.activeSessionName)}${isPersonalSessView ? " (व्यक्तिगत)" : ""}
          </button>
        ` : ""}
        ${showAdminToggle ? `
          <button type="button" class="btn btn-sm btn-block" id="drawerAdminModeToggleBtn" style="margin-top:8px;background:${isAdminModeOn ? "#b91c1c" : "#0f766e"};color:#ffffff;font-weight:700;">
            ${isAdminModeOn ? "🛡️ Admin Mode बंद करें (Teacher Portal)" : "🛡️ Admin Mode चालू करें (Home Page)"}
          </button>
        ` : ""}
      </div>
      <nav class="drawer-links">
        ${navItems.map((item) => `
          <a href="${item.href}" class="drawer-link ${item.key === activeKey ? "active" : ""}">
            <span>${item.icon}</span><span>${escapeHtml(item.label)}</span>
          </a>`).join("")}
        ${(session.role === "STANDARD_USER" || isAdminAccount || isAdminModeOn) ? `
          <a href="./dashBoard.html?openSchoolProfile=1" class="drawer-link">
            <span>⚙️</span><span>विद्यालय प्रोफ़ाइल व एडमिन मोबाइल</span>
          </a>
        ` : ""}
        <a href="./userProfile.html#subscription" id="drawerSubscriptionLink" class="drawer-link" style="display:none;">
          <span>💳</span><span>मेरा सब्सक्रिप्शन व प्लान</span>
        </a>
        <a href="${BOARD_RESULTS_URL}" target="_blank" rel="noopener" class="drawer-link">
          <span>🌐</span><span>RBSE बोर्ड रिज़ल्ट वेब पेज ↗</span>
        </a>
      </nav>
      <div class="drawer-footer">
        <button type="button" class="btn btn-outline btn-block btn-sm" id="drawerLangToggleBtn" data-vt-lang-toggle="1" style="margin-bottom:6px;font-weight:800;">
          ${getWebLang() === "en" ? "🌐 हिन्दी" : "🌐 English"}
        </button>
        <div id="drawerWebVersionLabel" style="text-align:center;font-size:11.5px;font-weight:800;color:var(--text-muted);margin-bottom:8px;padding:4px 8px;border-radius:8px;background:var(--surface-alt);border:1px solid var(--border);letter-spacing:0.2px;">
          Version ${escapeHtml(WEB_PORTAL_VERSION)}
        </div>
        <button type="button" class="btn btn-outline btn-block btn-sm" id="switchUserBtn" style="margin-bottom:6px;">
          🔄 यूज़र बदलें (Step 2)
        </button>
        <button type="button" class="btn btn-danger btn-block btn-sm" id="drawerFullLogoutBtn">
          🚪 पूर्ण लॉगआउट (Email + User)
        </button>
      </div>
    </aside>

    ${canSwitchSession ? `
      <div class="modal-backdrop" id="vtSessionSwitcherModal" style="z-index:9998;">
        <div class="modal-card" style="max-width:540px;width:94vw;">
          <div class="modal-head">
            <h3>📅 शैक्षणिक सत्र बदलें (Academic Session Switcher)</h3>
            <button type="button" class="icon-btn" id="closeSessionSwitcherBtn" aria-label="बंद करें">✕</button>
          </div>
          <div class="modal-body" id="vtSessionSwitcherBody" style="max-height:70vh;overflow-y:auto;">
            <p class="muted">सत्र सूची लोड हो रही है...</p>
          </div>
          <div class="modal-foot" style="display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;">
            <button type="button" class="btn btn-outline btn-sm" id="cancelSessionSwitcherBtn">रद्द करें</button>
            <button type="button" class="btn btn-sm" id="applySessionForMeBtn" disabled style="background:#0284c7;color:#ffffff;font-weight:700;">
              👤 केवल मेरे लिए बदलें
            </button>
            <button type="button" class="btn btn-sm" id="applySessionForAllBtn" disabled style="background:#0f766e;color:#ffffff;font-weight:700;">
              🏫 सभी यूजर्स के लिए बदलें
            </button>
          </div>
        </div>
      </div>
    ` : ""}

    <nav class="bottom-nav">
      ${bottomItems.map((item) => `
        <a href="${item.href}" class="${item.key === activeKey ? "active" : ""}">
          <span class="nav-ico">${item.icon}</span>
          <span>${escapeHtml(item.label.split(" ")[0])}</span>
        </a>`).join("")}
    </nav>
  `;

  document.body.insertAdjacentHTML("afterbegin", headerHtml);

  const drawer = document.getElementById("navDrawer");
  const backdrop = document.getElementById("drawerBackdrop");
  const toggleDrawer = (open) => {
    drawer?.classList.toggle("open", open);
    backdrop?.classList.toggle("open", open);
  };
  document.getElementById("openDrawerBtn")?.addEventListener("click", () => toggleDrawer(true));
  backdrop?.addEventListener("click", () => toggleDrawer(false));

  // Responsive Top-Bar Overflow Menu (Mobile / Tablet prevents overlapping buttons)
  const moreBtn = document.getElementById("shellMoreToggleBtn");
  const overflowPanel = document.getElementById("shellHeaderOverflowPanel");
  const setOverflowOpen = (open) => {
    if (!overflowPanel || !moreBtn) return;
    overflowPanel.classList.toggle("open", open);
    moreBtn.setAttribute("aria-expanded", open ? "true" : "false");
  };
  moreBtn?.addEventListener("click", (ev) => {
    ev.stopPropagation();
    setOverflowOpen(!overflowPanel?.classList.contains("open"));
  });
  overflowPanel?.addEventListener("click", (ev) => {
    if (ev.target.closest("button, a")) {
      setOverflowOpen(false);
    }
  });
  document.addEventListener("click", (ev) => {
    if (!overflowPanel?.classList.contains("open")) return;
    if (!overflowPanel.contains(ev.target) && !moreBtn?.contains(ev.target)) {
      setOverflowOpen(false);
    }
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") setOverflowOpen(false);
  });

  document.getElementById("shellLogoutBtn")?.addEventListener("click", () => logoutSchoolUserOnly());
  document.getElementById("switchUserBtn")?.addEventListener("click", () => logoutSchoolUserOnly());
  document.getElementById("drawerFullLogoutBtn")?.addEventListener("click", () => fullLogout());
  document.getElementById("shellLangToggleBtn")?.addEventListener("click", () => toggleWebLang());
  document.getElementById("drawerLangToggleBtn")?.addEventListener("click", () => toggleWebLang());
  if (getWebLang() === "en") {
    applyWebLanguageToDom(document.body);
    _ensureWebLangObserver();
  }

  if (canSwitchSession) {
    const sessModal = document.getElementById("vtSessionSwitcherModal");
    const sessBody = document.getElementById("vtSessionSwitcherBody");
    const btnForMe = document.getElementById("applySessionForMeBtn");
    const btnForAll = document.getElementById("applySessionForAllBtn");
    let loadedSessions = [];
    let selectedSessId = Number(session.activeSessionId || 0);

    const closeSessModal = () => sessModal?.classList.remove("open");
    document.getElementById("closeSessionSwitcherBtn")?.addEventListener("click", closeSessModal);
    document.getElementById("cancelSessionSwitcherBtn")?.addEventListener("click", closeSessModal);
    sessModal?.addEventListener("click", (ev) => {
      if (ev.target === sessModal) closeSessModal();
    });

    const renderSessionPicker = () => {
      if (!sessBody) return;
      if (!loadedSessions.length) {
        sessBody.innerHTML = `<div class="alert alert-warning">क्लाउड पर कोई शैक्षणिक सत्र उपलब्ध नहीं है।</div>`;
        if (btnForMe) btnForMe.disabled = true;
        if (btnForAll) btnForAll.disabled = true;
        return;
      }
      const schoolDefaultSess = loadedSessions.find((s) => s.isCurrent === true) || loadedSessions[loadedSessions.length - 1];
      sessBody.innerHTML = `
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;margin-bottom:12px;font-size:12.5px;color:#1e293b;line-height:1.5;">
          <div><strong>👤 केवल मेरे लिए बदलें:</strong> सिर्फ़ आपके इस ब्राउज़र/लॉगिन में सत्र बदलेगा — ऐप व अन्य यूजर्स का सत्र नहीं बदलेगा।</div>
          <div style="margin-top:4px;"><strong>🏫 सभी यूजर्स के लिए बदलें:</strong> पूरे विद्यालय के सभी ऐप व वेब यूजर्स का सक्रिय सत्र क्लाउड पर बदल जाएगा।</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${loadedSessions.map((s) => {
            const sid = Number(s.id || 0);
            const isSel = sid === selectedSessId;
            const isViewing = String(s.sessionName || "").trim() === String(session.activeSessionName || "").trim();
            const isSchoolDefault = schoolDefaultSess && Number(schoolDefaultSess.id) === sid;
            return `
              <label style="display:flex;align-items:center;gap:10px;padding:11px 12px;border-radius:10px;cursor:pointer;border:${isSel ? "2px solid #0284c7" : "1px solid #cbd5e1"};background:${isSel ? "#e0f2fe" : "#ffffff"};color:#0f172a;">
                <input type="radio" name="vtSessionChoice" value="${sid}" ${isSel ? "checked" : ""} style="width:18px;height:18px;accent-color:#0284c7;" />
                <div style="flex:1;min-width:0;">
                  <div style="font-weight:800;font-size:14.5px;color:#0f172a;">📅 सत्र ${escapeHtml(s.sessionName || String(sid))}</div>
                  <div style="font-size:11.5px;color:#475569;margin-top:2px;">
                    ${escapeHtml(s.startDate || "")}${s.startDate && s.endDate ? " से " : ""}${escapeHtml(s.endDate || "")}
                  </div>
                </div>
                <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
                  ${isSchoolDefault ? `<span style="background:#dcfce7;color:#166534;font-size:10.5px;font-weight:800;padding:2px 7px;border-radius:999px;border:1px solid #86efac;">स्कूल मुख्य सत्र</span>` : ""}
                  ${isViewing ? `<span style="background:#fef3c7;color:#92400e;font-size:10.5px;font-weight:800;padding:2px 7px;border-radius:999px;border:1px solid #fcd34d;">अभी खुला है</span>` : ""}
                </div>
              </label>
            `;
          }).join("")}
        </div>
      `;
      sessBody.querySelectorAll('input[name="vtSessionChoice"]').forEach((inp) => {
        inp.addEventListener("change", () => {
          selectedSessId = Number(inp.value || 0);
          renderSessionPicker();
        });
      });
      const chosen = loadedSessions.find((s) => Number(s.id) === selectedSessId);
      if (btnForMe) btnForMe.disabled = !chosen;
      if (btnForAll) btnForAll.disabled = !chosen;
    };

    const openSessModal = async () => {
      toggleDrawer(false);
      if (!sessModal || !sessBody) return;
      sessModal.classList.add("open");
      sessBody.innerHTML = `<p class="muted" style="padding:12px;">क्लाउड से सत्र सूची लोड हो रही है...</p>`;
      if (btnForMe) btnForMe.disabled = true;
      if (btnForAll) btnForAll.disabled = true;
      try {
        const raw = await rtdbGet(session.dataUrl, `${session.nodeName}/sessions`, session.webApiKey);
        loadedSessions = sortSessionsChronologicallyWeb(normalizeFirebaseCollection(raw)).reverse();
        const curMatch = loadedSessions.find((s) =>
          String(s.sessionName || "").trim() === String(session.activeSessionName || "").trim()
        ) || loadedSessions.find((s) => Number(s.id) === Number(session.activeSessionId || 0));
        selectedSessId = Number(curMatch?.id || loadedSessions[0]?.id || 0);
        renderSessionPicker();
      } catch (err) {
        sessBody.innerHTML = `<div class="alert alert-danger">सत्र सूची लोड करने में त्रुटि: ${escapeHtml(err?.message || "नेटवर्क समस्या")}</div>`;
      }
    };

    btnForMe?.addEventListener("click", () => {
      const target = loadedSessions.find((s) => Number(s.id) === selectedSessId);
      if (!target) return;
      const newKey = sanitizeSessionKeyWeb(target.sessionName);
      clearEntityCache(session);
      const updatedSession = {
        ...session,
        activeSessionId: Number(target.id || 1),
        activeSessionName: target.sessionName,
        sessionKey: newKey,
        isPersonalSessionOverride: target.isCurrent !== true
      };
      saveWebSession(updatedSession, session.rememberSession !== false);
      clearEntityCache(updatedSession);
      showToast(`👤 केवल आपके लिए सत्र '${target.sessionName}' लागू किया गया (अन्य यूजर्स अप्रभावित)।`);
      setTimeout(() => window.location.reload(), 350);
    });

    btnForAll?.addEventListener("click", async () => {
      const target = loadedSessions.find((s) => Number(s.id) === selectedSessId);
      if (!target) return;
      if (!window.confirm(`क्या आप वाकई पूरे विद्यालय के सभी यूजर्स (ऐप व वेब) का सक्रिय सत्र '${target.sessionName}' पर बदलना चाहते हैं?`)) {
        return;
      }
      btnForAll.disabled = true;
      btnForMe.disabled = true;
      btnForAll.textContent = "⏳ क्लाउड पर बदल रहा है...";
      try {
        const now = Date.now();
        for (const s of loadedSessions) {
          const isTarget = Number(s.id) === Number(target.id);
          const sKey = s._fbKey || String(s.id);
          const cleanSess = { ...s, isCurrent: isTarget, updatedAt: now };
          delete cleanSess._fbKey;
          await rtdbPut(session.dataUrl, `${session.nodeName}/sessions/${sKey}`, cleanSess, session.webApiKey);
        }
        await rtdbPut(
          session.dataUrl,
          `${session.nodeName}/system_config/current_session`,
          {
            id: Number(target.id || 1),
            sessionName: target.sessionName,
            startDate: target.startDate || "",
            endDate: target.endDate || "",
            isCurrent: true,
            updatedAt: now
          },
          session.webApiKey
        ).catch(() => {});
        await rtdbPatch(
          session.dataUrl,
          `${session.nodeName}/system_config/meta_versions/_root`,
          { sessions: now },
          session.webApiKey
        ).catch(() => {});

        const newKey = sanitizeSessionKeyWeb(target.sessionName);
        clearEntityCache(session);
        const updatedSession = {
          ...session,
          activeSessionId: Number(target.id || 1),
          activeSessionName: target.sessionName,
          sessionKey: newKey,
          isPersonalSessionOverride: false
        };
        saveWebSession(updatedSession, session.rememberSession !== false);
        clearEntityCache(updatedSession);
        logWebActivity(
          updatedSession,
          "SWITCH_SESSION",
          `सभी यूजर्स के लिए सक्रिय सत्र '${target.sessionName}' किया गया`,
          `School: ${session.schoolName} • Session: ${target.sessionName}`
        ).catch(() => {});
        showToast(`🏫 सभी यूजर्स के लिए सक्रिय सत्र '${target.sessionName}' कर दिया गया ✓`);
        setTimeout(() => window.location.reload(), 450);
      } catch (err) {
        showToast(`सत्र बदलने में त्रुटि: ${err?.message || "पुनः प्रयास करें"}`, true);
        btnForAll.disabled = false;
        btnForMe.disabled = false;
        btnForAll.textContent = "🏫 सभी यूजर्स के लिए बदलें";
      }
    });

    document.getElementById("shellSessionSwitchBtn")?.addEventListener("click", openSessModal);
    document.getElementById("drawerSessionSwitchBtn")?.addEventListener("click", openSessModal);
  }

  if (showAdminToggle) {
    const handleAdminSwitch = async (btn) => {
      if (btn) btn.disabled = true;
      await setWebTeacherAdminMode(session, !isAdminModeOn);
    };
    const topBtn = document.getElementById("shellAdminModeToggleBtn");
    const drawerBtn = document.getElementById("drawerAdminModeToggleBtn");
    topBtn?.addEventListener("click", () => handleAdminSwitch(topBtn));
    drawerBtn?.addEventListener("click", () => handleAdminSwitch(drawerBtn));
  }
  if (onRefresh) {
    document.getElementById("shellRefreshBtn")?.addEventListener("click", () => {
      clearEntityCache(session);
      showToast("ताज़ा डेटा लोड किया जा रहा है...");
      onRefresh();
    });
  }

  installGlobalModalScrollLock();
  initGlobalWebDateTimePickers();
  injectPrintBrandingForCurrentPage(session, pageTitle);
  flushPendingWebActivityLogs(session).catch(() => {});
  try {
    const visitKey = `vt_visit_${activeKey}`;
    if (!sessionStorage.getItem(visitKey)) {
      sessionStorage.setItem(visitKey, "1");
      logWebActivity(
        session,
        "WEB_PAGE_VIEW",
        `${pageTitle || activeKey} पेज खोला गया`,
        `Page: ${activeKey} • Role: ${getDisplayRoleLabel(session.role)}`
      ).catch(() => {});
    }
  } catch (_) {}
  maybeShowAndroidApkPopup();
  if (showBellBtn) {
    document.getElementById("shellBellBtn")?.addEventListener("click", () => {
      openBellStatusModal();
    });
    initWebSchoolBellEngine(session);
  }
  if (session.role === "TEACHER") {
    startTeacherLiveNotificationWatcher(session);
  }
  if (session.role === "PARENTS") {
    startParentLiveNotificationWatcher(session);
  }
  syncWebInternetTime(1200).catch(() => {});
  if (Number(session.teacherId || 0) > 0) {
    startWebTeacherPresence(session);
  }
  startWebUserPresence(session);
  checkWebSubscriptionStatus(session).then((subStatus) => {
    if (!subStatus || isMandatoryPasswordChangeActive(session)) return;
    const drawerSubLink = document.getElementById("drawerSubscriptionLink");
    if (drawerSubLink) {
      const expiryMs = Number(subStatus.expiryMs || 0);
      const remMs = expiryMs - Date.now();
      const tenDaysMs = 10 * 24 * 60 * 60 * 1000;
      const showSubLink = Boolean(subStatus.expired) || (expiryMs > 0 && remMs > 0 && remMs < tenDaysMs);
      drawerSubLink.style.display = showSubLink ? "" : "none";
    }
    if (subStatus.expired) {
      renderWebSubscriptionExpiredUi(subStatus);
    } else {
      renderWebPreExpiryReminderBanner(subStatus);
    }
  }).catch(() => {});
  if (!isMandatoryPasswordChangeActive(session)) {
    startAdminSystemAlertWatcher(session);
    import("./web-ads-manager.js")
      .then((m) => m.initWebAdsForSession(session, activeKey))
      .catch(() => {});
    import("./web-experience-hub.js")
      .then((m) => m.initWebExperienceHub(session, activeKey, onRefresh))
      .catch(() => {});
  }
}

// ==================== ANONYMOUS ADMIN SYSTEM ALERT POPUP (TTS + AUTO-CLOSE + UNCLOSABLE) ====================
let _vtSysAlertWatcherStarted = false;
let _vtSysAlertActiveId = "";

function vtSpeakSystemAlert(text) {
  try {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text || ""));
    u.lang = "hi-IN";
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
  } catch (_) {}
}

function vtStopSystemAlertSpeech() {
  try {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  } catch (_) {}
}

function vtSysAlertStorageKey(prefix, session, alertId) {
  const uKey = String(session?.username || session?.uid || "user").trim().toLowerCase();
  return `vt_sys_alert_${prefix}_${uKey}_${alertId}`;
}

function vtResolveWebAlertRoute(targetScreen) {
  const k = String(targetScreen || "").toUpperCase();
  if (k === "TEACHER_PORTAL") return "./teacherPortal.html";
  if (k === "ATTENDANCE_MANAGER") return "./attendance.html";
  if (k === "HOMEWORK_TRACKER") return "./homework.html";
  if (k === "HELP_MANUAL") return "./help.html";
  if (k === "SUBSCRIPTION") return "./userProfile.html#subscription";
  if (k === "ABOUT_APP") return ANDROID_APK_DOWNLOAD_URL;
  return "./dashBoard.html";
}

function renderWebAdminSystemAlert(session, alert) {
  if (!alert || _vtSysAlertActiveId === alert.id) return;
  _vtSysAlertActiveId = alert.id;
  document.getElementById("vtAdminSysAlertModal")?.remove();

  const title = String(alert.title || "System Alert").trim() || "System Alert";
  const message = String(alert.message || "").trim();
  const closeMode = String(alert.closeMode || "CLOSABLE").toUpperCase();
  const isUnclosable = closeMode === "UNCLOSABLE";
  const isAutoClose = closeMode === "AUTO_CLOSE";
  const autoSecs = Math.min(300, Math.max(5, Number(alert.autoCloseSeconds) || 15));
  const actionType = String(alert.actionType || "NONE").toUpperCase();
  const actionLabel = String(alert.actionLabel || (actionType === "UPDATE_APP" ? "ऐप अपडेट करें" : actionType === "LOGOUT" ? "लॉगआउट करें" : "खोलें")).trim();

  const overlay = document.createElement("div");
  overlay.id = "vtAdminSysAlertModal";
  overlay.style.cssText = "position:fixed;inset:0;z-index:10050;background:rgba(15,23,42,0.68);display:flex;align-items:center;justify-content:center;padding:16px;";

  const accent = isUnclosable ? "#b91c1c" : "#1d4ed8";
  const boxBg = isUnclosable ? "#fef2f2" : "#eff6ff";
  const boxColor = isUnclosable ? "#7f1d1d" : "#0f172a";

  overlay.innerHTML = `
    <div style="background:#ffffff;color:#0f172a;width:100%;max-width:440px;border-radius:18px;padding:20px;box-shadow:0 24px 60px rgba(0,0,0,0.35);font-family:inherit;">
      <div style="text-align:center;font-size:28px;line-height:1;margin-bottom:8px;" aria-hidden="true">📢</div>
      <h2 style="margin:0 0 12px 0;font-size:19px;font-weight:800;text-align:center;color:${accent};">${escapeHtml(title)}</h2>
      <div style="background:${boxBg};color:${boxColor};border:1px solid ${isUnclosable ? "#fecaca" : "#bfdbfe"};border-radius:12px;padding:14px;font-size:14.5px;line-height:1.55;max-height:42vh;overflow-y:auto;white-space:pre-wrap;">${escapeHtml(message)}</div>
      ${alert.ttsEnabled ? `
        <div style="display:flex;gap:8px;margin-top:12px;">
          <button type="button" id="vtSysAlertReplayBtn" style="flex:1;min-height:44px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fafc;color:#0f172a;font-weight:700;cursor:pointer;">🔊 पुनः सुनें</button>
          <button type="button" id="vtSysAlertStopTtsBtn" style="min-height:44px;padding:0 14px;border:1px solid #cbd5e1;border-radius:10px;background:#f8fafc;color:#0f172a;font-weight:700;cursor:pointer;">⏹ रोकें</button>
        </div>
      ` : ""}
      ${isAutoClose ? `
        <div id="vtSysAlertCountdown" style="margin-top:12px;font-size:12.5px;color:#475569;text-align:center;font-weight:600;">यह सूचना ${autoSecs} सेकंड में स्वतः बंद हो जाएगी।</div>
      ` : ""}
      <div style="margin-top:14px;display:flex;gap:8px;justify-content:flex-end;">
        ${isUnclosable && actionType !== "NONE"
          ? `<button type="button" id="vtSysAlertActionBtn" style="width:100%;min-height:48px;border:none;border-radius:12px;background:#b91c1c;color:#ffffff;font-size:15px;font-weight:800;cursor:pointer;">${escapeHtml(actionLabel)}</button>`
          : `<button type="button" id="vtSysAlertCloseBtn" style="min-height:48px;padding:0 20px;border:none;border-radius:12px;background:#1d4ed8;color:#ffffff;font-size:14.5px;font-weight:800;cursor:pointer;">${isAutoClose ? `बंद करें (${autoSecs}s)` : "ठीक है / बंद करें"}</button>`
        }
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  let timerId = null;
  const finishClose = (markDone = false) => {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    vtStopSystemAlertSpeech();
    try {
      const sk = vtSysAlertStorageKey("shown", session, alert.id);
      localStorage.setItem(sk, String((Number(localStorage.getItem(sk) || "0") || 0) + 1));
      if (markDone) {
        localStorage.setItem(vtSysAlertStorageKey("done", session, alert.id), "1");
      }
    } catch (_) {}
    overlay.remove();
    _vtSysAlertActiveId = "";
  };

  if (alert.ttsEnabled) {
    vtSpeakSystemAlert(`${title}. ${message}`);
    document.getElementById("vtSysAlertReplayBtn")?.addEventListener("click", () => {
      vtSpeakSystemAlert(`${title}. ${message}`);
    });
    document.getElementById("vtSysAlertStopTtsBtn")?.addEventListener("click", () => {
      vtStopSystemAlertSpeech();
    });
  }

  if (isAutoClose) {
    let left = autoSecs;
    timerId = setInterval(() => {
      left -= 1;
      const cdEl = document.getElementById("vtSysAlertCountdown");
      const btnEl = document.getElementById("vtSysAlertCloseBtn");
      if (left <= 0) {
        finishClose(false);
        return;
      }
      if (cdEl) cdEl.textContent = `यह सूचना ${left} सेकंड में स्वतः बंद हो जाएगी।`;
      if (btnEl) btnEl.textContent = `बंद करें (${left}s)`;
    }, 1000);
  }

  document.getElementById("vtSysAlertCloseBtn")?.addEventListener("click", () => finishClose(false));
  document.getElementById("vtSysAlertActionBtn")?.addEventListener("click", async () => {
    if (actionType === "LOGOUT") {
      finishClose(true);
      await fullLogout();
      return;
    }
    if (actionType === "UPDATE_APP") {
      finishClose(true);
      window.open(ANDROID_APK_DOWNLOAD_URL, "_blank", "noopener");
      return;
    }
    finishClose(true);
    window.location.href = vtResolveWebAlertRoute(alert.actionTargetScreen);
  });
}

async function checkAdminSystemAlertsForWeb(session) {
  if (!session || _vtSysAlertActiveId) return;
  try {
    const activeUrl = getActiveDualRtdbUrl();
    const matchedProj = _findManagedProjectByUrl(activeUrl);
    const apiKey = activeUrl === SECONDARY_RTDB_URL ? (SECONDARY_FIREBASE_CONFIG?.apiKey || "") : (matchedProj?.webApiKey || "");
    const map = await rtdbGet(activeUrl, "Admin_Settings/system_alerts", apiKey);
    if (!map || typeof map !== "object") return;
    const nowMs = Date.now();
    const uKey = String(session.username || "").trim().toLowerCase();
    const tKey = Number(session.teacherId || 0) > 0 ? `teacher_${Number(session.teacherId)}` : "";

    const candidates = Object.entries(map)
      .map(([k, v]) => (v && typeof v === "object" ? { ...v, id: v.id || k } : null))
      .filter(Boolean)
      .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));

    for (const a of candidates) {
      if (!a.isActive || !String(a.message || "").trim()) continue;
      if (Number(a.validFromMs || 0) > 0 && nowMs < Number(a.validFromMs)) continue;
      if (Number(a.validUntilMs || 0) > 0 && nowMs > Number(a.validUntilMs)) continue;
      if (String(a.targetMode || "ALL").toUpperCase() === "SELECTED") {
        const list = Array.isArray(a.targetUserKeys) ? a.targetUserKeys.map((x) => String(x || "").trim().toLowerCase()) : [];
        const matched = list.includes(uKey) || (tKey && list.includes(tKey));
        if (!matched) continue;
      }
      const closeMode = String(a.closeMode || "CLOSABLE").toUpperCase();
      if (closeMode === "UNCLOSABLE") {
        const done = localStorage.getItem(vtSysAlertStorageKey("done", session, a.id)) === "1";
        if (done && String(a.actionType || "").toUpperCase() === "OPEN_SCREEN") continue;
      } else {
        const maxCount = Number(a.maxShowCount || 0);
        if (maxCount > 0) {
          const shown = Number(localStorage.getItem(vtSysAlertStorageKey("shown", session, a.id)) || "0") || 0;
          if (shown >= maxCount) continue;
        }
      }
      renderWebAdminSystemAlert(session, a);
      break;
    }
  } catch (_) {}
}

function startAdminSystemAlertWatcher(session) {
  if (_vtSysAlertWatcherStarted) return;
  _vtSysAlertWatcherStarted = true;
  setTimeout(() => checkAdminSystemAlertsForWeb(session), 1800);
  setInterval(() => checkAdminSystemAlertsForWeb(session), 60000);
}

// ==================== GLOBAL WEB ANALOG CLOCK & CALENDAR PICKERS (NO MANUAL TYPING) ====================
const VT_PICKER_TIME_IDS = new Set(["pStartTime", "pEndTime"]);
const VT_PICKER_DMY_IDS = new Set([
  "fDob", "fAdmissionDate",
  "sAdmissionDate", "sDob",
  "tDob", "tJoiningDate", "tServiceJoin", "tSchoolJoin", "tRelievingDate",
  "tpDob", "tpServiceJoin", "tpSchoolJoin"
]);
const VT_PICKER_DATETIME_IDS = new Set([
  "feeTxnDateTimeInput", "feeBankDateTimeInput",
  "salTxnDateTimeInput", "salBankDateTimeInput"
]);

function vtPad2(n) {
  return String(Math.max(0, Number(n) || 0)).padStart(2, "0");
}

function vtParseFlexibleTime(rawVal) {
  const s = String(rawVal || "").trim();
  const m12 = s.match(/^(\d{1,2})\s*:\s*(\d{1,2})(?:\s*:\s*\d{1,2})?\s*(AM|PM)$/i);
  if (m12) {
    let h = Number(m12[1]);
    const min = Math.min(59, Math.max(0, Number(m12[2])));
    const ap = m12[3].toUpperCase();
    if (h < 1 || h > 12) h = 12;
    return { hour12: h, minute: min, ampm: ap };
  }
  const m24 = s.match(/(\d{1,2})\s*:\s*(\d{1,2})/);
  if (m24) {
    let h24 = Number(m24[1]);
    const min = Math.min(59, Math.max(0, Number(m24[2])));
    if (h24 >= 0 && h24 <= 23) {
      const ap = h24 >= 12 ? "PM" : "AM";
      const h12 = (h24 % 12) || 12;
      return { hour12: h12, minute: min, ampm: ap };
    }
  }
  return { hour12: 8, minute: 0, ampm: "AM" };
}

function vtFormatTimeFromParts(hour12, minute, ampm, formatMode = "12h") {
  const h12 = ((Number(hour12) - 1 + 12) % 12) + 1;
  const m = Math.min(59, Math.max(0, Number(minute) || 0));
  const ap = String(ampm || "AM").toUpperCase() === "PM" ? "PM" : "AM";
  if (formatMode === "24h") {
    let h24 = h12 % 12;
    if (ap === "PM") h24 += 12;
    return `${vtPad2(h24)}:${vtPad2(m)}`;
  }
  return `${vtPad2(h12)}:${vtPad2(m)} ${ap}`;
}

function vtParseFlexibleDate(rawVal) {
  const s = String(rawVal || "").trim();
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    return { year: Number(iso[1]), month: Number(iso[2]) - 1, day: Number(iso[3]) };
  }
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmy) {
    return { year: Number(dmy[3]), month: Number(dmy[2]) - 1, day: Number(dmy[1]) };
  }
  return null;
}

function vtFormatDateFromParts(year, month0, day, formatMode = "iso") {
  const y = Number(year);
  const m = Number(month0) + 1;
  const d = Number(day);
  if (formatMode === "dmy") return `${vtPad2(d)}/${vtPad2(m)}/${y}`;
  return `${y}-${vtPad2(m)}-${vtPad2(d)}`;
}

function vtEnsurePickerStyles() {
  if (document.getElementById("vtDateTimePickerStyles")) return;
  const style = document.createElement("style");
  style.id = "vtDateTimePickerStyles";
  style.textContent = `
    .vt-picker-overlay {
      position: fixed;
      inset: 0;
      z-index: 99999;
      background: rgba(15, 23, 42, 0.58);
      backdrop-filter: blur(2px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 14px;
    }
    .vt-picker-card {
      width: 100%;
      max-width: 356px;
      background: #ffffff;
      color: #0f172a;
      border-radius: 18px;
      overflow: hidden;
      box-shadow: 0 22px 50px rgba(15, 23, 42, 0.35);
      border: 1px solid #cbd5e1;
      font-family: inherit;
    }
    .vt-picker-header {
      background: linear-gradient(135deg, #1d4ed8 0%, #1e40af 100%);
      color: #ffffff;
      padding: 14px 16px;
    }
    .vt-picker-title {
      font-size: 12px;
      font-weight: 700;
      opacity: 0.92;
      margin-bottom: 6px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    .vt-clock-readout {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
    }
    .vt-clock-digit-btn {
      background: rgba(255, 255, 255, 0.16);
      color: #ffffff;
      border: 1.5px solid transparent;
      border-radius: 10px;
      font-size: 32px;
      font-weight: 800;
      padding: 4px 12px;
      min-width: 68px;
      cursor: pointer;
      line-height: 1.15;
    }
    .vt-clock-digit-btn.active {
      background: #ffffff;
      color: #1e3a8a;
      border-color: #fde047;
    }
    .vt-clock-colon {
      font-size: 30px;
      font-weight: 800;
      color: #ffffff;
    }
    .vt-clock-ampm-col {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-left: 6px;
    }
    .vt-clock-ampm-btn {
      border: 1.5px solid rgba(255, 255, 255, 0.45);
      background: rgba(255, 255, 255, 0.14);
      color: #ffffff;
      border-radius: 8px;
      font-size: 12px;
      font-weight: 800;
      padding: 5px 10px;
      cursor: pointer;
    }
    .vt-clock-ampm-btn.active {
      background: #fde047;
      color: #0f172a;
      border-color: #fde047;
    }
    .vt-clock-dial-wrap {
      padding: 16px 14px 10px;
      display: flex;
      flex-direction: column;
      align-items: center;
      background: #ffffff;
    }
    .vt-clock-svg {
      width: 248px;
      height: 248px;
      max-width: 100%;
      touch-action: none;
      user-select: none;
      cursor: pointer;
    }
    .vt-picker-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: 10px 14px 14px;
      border-top: 1px solid #e2e8f0;
      background: #f8fafc;
    }
    .vt-cal-controls {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 10px 12px 6px;
      background: #ffffff;
    }
    .vt-cal-nav-btn {
      width: 36px;
      height: 36px;
      border-radius: 9px;
      border: 1px solid #cbd5e1;
      background: #f1f5f9;
      color: #0f172a;
      font-weight: 800;
      font-size: 15px;
      cursor: pointer;
    }
    .vt-cal-select {
      padding: 6px 8px;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: #0f172a;
      font-weight: 700;
      font-size: 13px;
      min-height: 36px;
    }
    .vt-cal-grid {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      gap: 4px;
      padding: 6px 12px 12px;
      background: #ffffff;
    }
    .vt-cal-dow {
      text-align: center;
      font-size: 11px;
      font-weight: 800;
      color: #475569;
      padding: 4px 0;
    }
    .vt-cal-dow.sun { color: #b91c1c; }
    .vt-cal-day {
      height: 36px;
      border-radius: 9px;
      border: 1px solid transparent;
      background: transparent;
      color: #0f172a;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
    }
    .vt-cal-day:hover:not(:disabled) {
      background: #dbeafe;
      color: #1e3a8a;
    }
    .vt-cal-day.sun { color: #b91c1c; }
    .vt-cal-day.today {
      border-color: #1d4ed8;
      color: #1d4ed8;
      background: #eff6ff;
    }
    .vt-cal-day.selected {
      background: #1d4ed8 !important;
      color: #ffffff !important;
      border-color: #1e40af !important;
    }
    .vt-cal-day:disabled {
      opacity: 0.32;
      cursor: not-allowed;
    }
    input[data-vt-picker-bound="1"] {
      cursor: pointer !important;
      caret-color: transparent !important;
    }
  `;
  document.head.appendChild(style);
}

export function openAnalogClockPicker({
  initialValue = "",
  formatMode = "12h",
  title = "🕒 समय चुनें (Analog Clock)",
  allowClear = false,
  onSelect = null
} = {}) {
  vtEnsurePickerStyles();
  document.getElementById("vtAnalogClockModal")?.remove();

  const parsed = vtParseFlexibleTime(initialValue);
  let selHour = parsed.hour12;
  let selMin = parsed.minute;
  let selAmPm = parsed.ampm;
  let mode = "HOUR"; // "HOUR" | "MINUTE"

  const overlay = document.createElement("div");
  overlay.id = "vtAnalogClockModal";
  overlay.className = "vt-picker-overlay";

  overlay.innerHTML = `
    <div class="vt-picker-card" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
      <div class="vt-picker-header">
        <div class="vt-picker-title">
          <span>${escapeHtml(title)}</span>
          <span id="vtClockModeHint" style="font-size:11px;background:rgba(255,255,255,0.2);padding:2px 8px;border-radius:999px;">घंटा चुनें</span>
        </div>
        <div class="vt-clock-readout">
          <button type="button" class="vt-clock-digit-btn active" id="vtClockHourBtn">${vtPad2(selHour)}</button>
          <span class="vt-clock-colon">:</span>
          <button type="button" class="vt-clock-digit-btn" id="vtClockMinBtn">${vtPad2(selMin)}</button>
          <div class="vt-clock-ampm-col">
            <button type="button" class="vt-clock-ampm-btn ${selAmPm === "AM" ? "active" : ""}" id="vtClockAmBtn">AM</button>
            <button type="button" class="vt-clock-ampm-btn ${selAmPm === "PM" ? "active" : ""}" id="vtClockPmBtn">PM</button>
          </div>
        </div>
      </div>
      <div class="vt-clock-dial-wrap">
        <svg class="vt-clock-svg" id="vtClockSvg" viewBox="0 0 240 240" aria-label="एनालॉग घड़ी डायल"></svg>
        <div style="font-size:11.5px;color:#475569;font-weight:600;margin-top:6px;">
          घड़ी की सुई को घुमाएं या संख्या पर क्लिक करें
        </div>
      </div>
      <div class="vt-picker-footer">
        <div>
          ${allowClear ? `<button type="button" class="btn btn-soft btn-sm" id="vtClockClearBtn">साफ़ करें</button>` : ""}
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-soft btn-sm" id="vtClockCancelBtn">रद्द करें</button>
          <button type="button" class="btn btn-primary btn-sm" id="vtClockOkBtn">✓ चुनें</button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const svg = overlay.querySelector("#vtClockSvg");
  const hourBtn = overlay.querySelector("#vtClockHourBtn");
  const minBtn = overlay.querySelector("#vtClockMinBtn");
  const amBtn = overlay.querySelector("#vtClockAmBtn");
  const pmBtn = overlay.querySelector("#vtClockPmBtn");
  const hintEl = overlay.querySelector("#vtClockModeHint");

  const renderDial = () => {
    hourBtn.textContent = vtPad2(selHour);
    minBtn.textContent = vtPad2(selMin);
    hourBtn.classList.toggle("active", mode === "HOUR");
    minBtn.classList.toggle("active", mode === "MINUTE");
    amBtn.classList.toggle("active", selAmPm === "AM");
    pmBtn.classList.toggle("active", selAmPm === "PM");
    hintEl.textContent = mode === "HOUR" ? "1. घंटा चुनें" : "2. मिनट चुनें";

    const cx = 120;
    const cy = 120;
    const rOuter = 94;
    const angleDeg = mode === "HOUR" ? (selHour % 12) * 30 : selMin * 6;
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    const hx = cx + rOuter * Math.cos(rad);
    const hy = cy + rOuter * Math.sin(rad);

    let ticksHtml = "";
    for (let i = 0; i < 60; i++) {
      const a = ((i * 6 - 90) * Math.PI) / 180;
      const isMajor = i % 5 === 0;
      const r1 = isMajor ? 110 : 113;
      const r2 = 116;
      ticksHtml += `<line x1="${(cx + r1 * Math.cos(a)).toFixed(1)}" y1="${(cy + r1 * Math.sin(a)).toFixed(1)}" x2="${(cx + r2 * Math.cos(a)).toFixed(1)}" y2="${(cy + r2 * Math.sin(a)).toFixed(1)}" stroke="${isMajor ? "#94a3b8" : "#cbd5e1"}" stroke-width="${isMajor ? "2" : "1"}" />`;
    }

    let labelsHtml = "";
    for (let i = 0; i < 12; i++) {
      const a = ((i * 30 - 90) * Math.PI) / 180;
      const lx = cx + rOuter * Math.cos(a);
      const ly = cy + rOuter * Math.sin(a);
      const val = mode === "HOUR" ? (i === 0 ? 12 : i) : i * 5;
      const isSelected = mode === "HOUR" ? selHour === val : selMin === val;
      const lbl = mode === "HOUR" ? String(val) : vtPad2(val);
      labelsHtml += `
        <g>
          ${isSelected ? `<circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="17" fill="#1d4ed8" />` : ""}
          <text x="${lx.toFixed(1)}" y="${(ly + 5).toFixed(1)}" text-anchor="middle" font-size="14" font-weight="800" fill="${isSelected ? "#ffffff" : "#0f172a"}">${lbl}</text>
        </g>
      `;
    }

    const showSmallSelDot = mode === "MINUTE" && selMin % 5 !== 0;

    svg.innerHTML = `
      <circle cx="${cx}" cy="${cy}" r="118" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="2" />
      ${ticksHtml}
      <line x1="${cx}" y1="${cy}" x2="${hx.toFixed(1)}" y2="${hy.toFixed(1)}" stroke="#1d4ed8" stroke-width="3" stroke-linecap="round" />
      <circle cx="${cx}" cy="${cy}" r="5.5" fill="#1d4ed8" />
      ${showSmallSelDot ? `<circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="11" fill="#1d4ed8" fill-opacity="0.92" /><circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="3.5" fill="#ffffff" />` : ""}
      ${labelsHtml}
    `;
  };

  const applyPointer = (clientX, clientY, commitModeSwitch = false) => {
    const rect = svg.getBoundingClientRect();
    const x = clientX - (rect.left + rect.width / 2);
    const y = clientY - (rect.top + rect.height / 2);
    let deg = (Math.atan2(y, x) * 180) / Math.PI + 90;
    if (deg < 0) deg += 360;
    if (mode === "HOUR") {
      const h = Math.round(deg / 30) % 12;
      selHour = h === 0 ? 12 : h;
      if (commitModeSwitch) mode = "MINUTE";
    } else {
      selMin = Math.round(deg / 6) % 60;
    }
    renderDial();
  };

  let dragging = false;
  svg.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    dragging = true;
    try { svg.setPointerCapture(e.pointerId); } catch (_) {}
    applyPointer(e.clientX, e.clientY, false);
  });
  svg.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    e.preventDefault();
    applyPointer(e.clientX, e.clientY, false);
  });
  svg.addEventListener("pointerup", (e) => {
    if (!dragging) return;
    dragging = false;
    applyPointer(e.clientX, e.clientY, true);
  });
  svg.addEventListener("pointercancel", () => { dragging = false; });

  hourBtn.addEventListener("click", () => { mode = "HOUR"; renderDial(); });
  minBtn.addEventListener("click", () => { mode = "MINUTE"; renderDial(); });
  amBtn.addEventListener("click", () => { selAmPm = "AM"; renderDial(); });
  pmBtn.addEventListener("click", () => { selAmPm = "PM"; renderDial(); });

  overlay.querySelector("#vtClockCancelBtn")?.addEventListener("click", () => overlay.remove());
  overlay.querySelector("#vtClockClearBtn")?.addEventListener("click", () => {
    overlay.remove();
    if (typeof onSelect === "function") onSelect("");
  });
  overlay.querySelector("#vtClockOkBtn")?.addEventListener("click", () => {
    const formatted = vtFormatTimeFromParts(selHour, selMin, selAmPm, formatMode);
    overlay.remove();
    if (typeof onSelect === "function") onSelect(formatted);
  });
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });

  renderDial();
}

export function openCalendarDatePicker({
  initialValue = "",
  formatMode = "iso",
  minIso = "",
  maxIso = "",
  title = "📅 दिनांक चुनें (Calendar)",
  allowClear = false,
  onSelect = null
} = {}) {
  vtEnsurePickerStyles();
  document.getElementById("vtCalendarDateModal")?.remove();

  const today = new Date();
  const todayIso = vtFormatDateFromParts(today.getFullYear(), today.getMonth(), today.getDate(), "iso");
  const parsed = vtParseFlexibleDate(initialValue);
  let viewYear = parsed ? parsed.year : today.getFullYear();
  let viewMonth = parsed ? parsed.month : today.getMonth();
  let selectedIso = parsed ? vtFormatDateFromParts(parsed.year, parsed.month, parsed.day, "iso") : "";

  const MONTHS_HI = [
    "जनवरी (Jan)", "फरवरी (Feb)", "मार्च (Mar)", "अप्रैल (Apr)",
    "मई (May)", "जून (Jun)", "जुलाई (Jul)", "अगस्त (Aug)",
    "सितंबर (Sep)", "अक्टूबर (Oct)", "नवंबर (Nov)", "दिसंबर (Dec)"
  ];
  const DOW_HI = ["रवि", "सोम", "मंगल", "बुध", "गुरु", "शुक्र", "शनि"];

  const overlay = document.createElement("div");
  overlay.id = "vtCalendarDateModal";
  overlay.className = "vt-picker-overlay";

  const minYear = 1940;
  const maxYear = Math.max(today.getFullYear() + 15, 2040);

  const renderCal = () => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const selDisplay = selectedIso
      ? (() => {
          const p = vtParseFlexibleDate(selectedIso);
          return p ? `${vtPad2(p.day)}/${vtPad2(p.month + 1)}/${p.year}` : "कोई दिनांक नहीं";
        })()
      : "दिनांक चुनें";

    let yearOpts = "";
    for (let y = maxYear; y >= minYear; y--) {
      yearOpts += `<option value="${y}" ${y === viewYear ? "selected" : ""}>${y}</option>`;
    }
    let monthOpts = MONTHS_HI.map((m, idx) => `<option value="${idx}" ${idx === viewMonth ? "selected" : ""}>${m}</option>`).join("");

    let cells = DOW_HI.map((d, i) => `<div class="vt-cal-dow ${i === 0 ? "sun" : ""}">${d}</div>`).join("");
    for (let b = 0; b < firstDay; b++) {
      cells += `<div></div>`;
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = vtFormatDateFromParts(viewYear, viewMonth, d, "iso");
      const dow = new Date(viewYear, viewMonth, d).getDay();
      const disabled = (minIso && iso < minIso) || (maxIso && iso > maxIso);
      const cls = [
        "vt-cal-day",
        dow === 0 ? "sun" : "",
        iso === todayIso ? "today" : "",
        iso === selectedIso ? "selected" : ""
      ].filter(Boolean).join(" ");
      cells += `<button type="button" class="${cls}" data-iso="${iso}" ${disabled ? "disabled" : ""}>${d}</button>`;
    }

    const todayDisabled = (minIso && todayIso < minIso) || (maxIso && todayIso > maxIso);

    overlay.innerHTML = `
      <div class="vt-picker-card" role="dialog" aria-modal="true" aria-label="${escapeHtml(title)}">
        <div class="vt-picker-header">
          <div class="vt-picker-title">
            <span>${escapeHtml(title)}</span>
          </div>
          <div style="font-size:22px;font-weight:800;letter-spacing:0.3px;">${escapeHtml(selDisplay)}</div>
        </div>
        <div class="vt-cal-controls">
          <button type="button" class="vt-cal-nav-btn" id="vtCalPrevBtn" aria-label="पिछला महीना">‹</button>
          <div style="display:flex;gap:6px;flex:1;justify-content:center;">
            <select class="vt-cal-select" id="vtCalMonthSel" aria-label="महीना">${monthOpts}</select>
            <select class="vt-cal-select" id="vtCalYearSel" aria-label="वर्ष">${yearOpts}</select>
          </div>
          <button type="button" class="vt-cal-nav-btn" id="vtCalNextBtn" aria-label="अगला महीना">›</button>
        </div>
        <div class="vt-cal-grid">${cells}</div>
        <div class="vt-picker-footer">
          <div style="display:flex;gap:6px;">
            ${!todayDisabled ? `<button type="button" class="btn btn-soft btn-sm" id="vtCalTodayBtn">आज</button>` : ""}
            ${allowClear ? `<button type="button" class="btn btn-soft btn-sm" id="vtCalClearBtn">साफ़</button>` : ""}
          </div>
          <button type="button" class="btn btn-soft btn-sm" id="vtCalCancelBtn">बंद करें</button>
        </div>
      </div>
    `;

    overlay.querySelector("#vtCalPrevBtn")?.addEventListener("click", () => {
      viewMonth--;
      if (viewMonth < 0) { viewMonth = 11; viewYear = Math.max(minYear, viewYear - 1); }
      renderCal();
    });
    overlay.querySelector("#vtCalNextBtn")?.addEventListener("click", () => {
      viewMonth++;
      if (viewMonth > 11) { viewMonth = 0; viewYear = Math.min(maxYear, viewYear + 1); }
      renderCal();
    });
    overlay.querySelector("#vtCalMonthSel")?.addEventListener("change", (e) => {
      viewMonth = Number(e.target.value);
      renderCal();
    });
    overlay.querySelector("#vtCalYearSel")?.addEventListener("change", (e) => {
      viewYear = Number(e.target.value);
      renderCal();
    });
    overlay.querySelector("#vtCalTodayBtn")?.addEventListener("click", () => {
      const out = vtFormatDateFromParts(today.getFullYear(), today.getMonth(), today.getDate(), formatMode);
      overlay.remove();
      if (typeof onSelect === "function") onSelect(out);
    });
    overlay.querySelector("#vtCalClearBtn")?.addEventListener("click", () => {
      overlay.remove();
      if (typeof onSelect === "function") onSelect("");
    });
    overlay.querySelector("#vtCalCancelBtn")?.addEventListener("click", () => overlay.remove());
    overlay.querySelectorAll(".vt-cal-day[data-iso]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const iso = btn.getAttribute("data-iso");
        const p = vtParseFlexibleDate(iso);
        const out = p ? vtFormatDateFromParts(p.year, p.month, p.day, formatMode) : "";
        overlay.remove();
        if (typeof onSelect === "function") onSelect(out);
      });
    });
  };

  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) overlay.remove();
  });

  document.body.appendChild(overlay);
  renderCal();
}

function vtApplyInputValueAndFire(input, newValue) {
  if (!input) return;
  const prev = input.value;
  input.value = newValue;
  if (prev !== newValue) {
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

function vtDetectPickerKind(el) {
  if (!el || el.tagName !== "INPUT" || el.disabled) return null;
  if (el.classList.contains("col-filter-input")) return null;
  const id = String(el.id || "");
  if (el.hasAttribute("data-vt-clock") || el.type === "time" || VT_PICKER_TIME_IDS.has(id)) {
    const mode = el.getAttribute("data-vt-clock") || (el.type === "time" ? "24h" : "12h");
    return { kind: "TIME", formatMode: mode };
  }
  if (el.hasAttribute("data-vt-datetime") || VT_PICKER_DATETIME_IDS.has(id)) {
    return { kind: "DATETIME", formatMode: "dmy24" };
  }
  if (el.hasAttribute("data-vt-calendar") || el.type === "date" || VT_PICKER_DMY_IDS.has(id)) {
    const mode = el.getAttribute("data-vt-calendar") || (el.type === "date" ? "iso" : "dmy");
    return { kind: "DATE", formatMode: mode };
  }
  return null;
}

function vtPreparePickerElement(el) {
  const info = vtDetectPickerKind(el);
  if (!info) return;
  if (el.getAttribute("data-vt-picker-bound") === "1") return;
  el.setAttribute("data-vt-picker-bound", "1");
  el.setAttribute("inputmode", "none");
  el.setAttribute("autocomplete", "off");
  if (el.type === "text") {
    el.readOnly = true;
  }
}

function vtOpenPickerForInput(el) {
  const info = vtDetectPickerKind(el);
  if (!info || el.disabled) return;
  const lbl = el.id
    ? (document.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent || "").trim()
    : "";

  if (info.kind === "TIME") {
    openAnalogClockPicker({
      initialValue: el.value,
      formatMode: info.formatMode,
      title: lbl ? `🕒 ${lbl}` : "🕒 समय चुनें (Analog Clock)",
      allowClear: !el.required,
      onSelect: (val) => vtApplyInputValueAndFire(el, val)
    });
    return;
  }

  if (info.kind === "DATE") {
    const minIso = el.getAttribute("min") || "";
    const maxIso = el.getAttribute("max") || "";
    openCalendarDatePicker({
      initialValue: el.value,
      formatMode: info.formatMode,
      minIso,
      maxIso,
      title: lbl ? `📅 ${lbl}` : "📅 दिनांक चुनें (Calendar)",
      allowClear: !el.required,
      onSelect: (val) => vtApplyInputValueAndFire(el, val)
    });
    return;
  }

  if (info.kind === "DATETIME") {
    const parts = String(el.value || "").trim().split(/\s+/);
    const curDate = parts[0] || "";
    const curTime = parts.slice(1).join(" ") || "";
    openCalendarDatePicker({
      initialValue: curDate,
      formatMode: "dmy",
      title: lbl ? `📅 ${lbl} — दिनांक चुनें` : "📅 दिनांक चुनें",
      allowClear: !el.required,
      onSelect: (pickedDate) => {
        if (!pickedDate) {
          vtApplyInputValueAndFire(el, "");
          return;
        }
        openAnalogClockPicker({
          initialValue: curTime,
          formatMode: "24h",
          title: `🕒 ${pickedDate} — समय चुनें`,
          allowClear: false,
          onSelect: (pickedTime) => {
            vtApplyInputValueAndFire(el, `${pickedDate} ${pickedTime}`);
          }
        });
      }
    });
  }
}

let _vtGlobalPickersInstalled = false;

export function initGlobalWebDateTimePickers() {
  if (typeof document === "undefined") return;
  vtEnsurePickerStyles();

  const scanInputs = (root = document) => {
    try {
      root.querySelectorAll?.("input").forEach((inp) => vtPreparePickerElement(inp));
    } catch (_) {}
  };
  scanInputs(document);

  if (_vtGlobalPickersInstalled) return;
  _vtGlobalPickersInstalled = true;

  // Prevent native browser date/time popup and open custom Analog Clock / Calendar immediately
  document.addEventListener("mousedown", (e) => {
    const target = e.target?.closest?.("input");
    if (!target) return;
    const info = vtDetectPickerKind(target);
    if (!info) return;
    vtPreparePickerElement(target);
    if (target.type === "date" || target.type === "time") {
      e.preventDefault();
    }
  }, true);

  document.addEventListener("click", (e) => {
    const target = e.target?.closest?.("input");
    if (!target) return;
    const info = vtDetectPickerKind(target);
    if (!info) return;
    vtPreparePickerElement(target);
    e.preventDefault();
    try { target.blur(); } catch (_) {}
    vtOpenPickerForInput(target);
  }, true);

  // Strictly block manual keyboard typing or pasting on all date/time inputs
  document.addEventListener("keydown", (e) => {
    const target = e.target?.closest?.("input");
    if (!target) return;
    const info = vtDetectPickerKind(target);
    if (!info) return;
    if (e.key === "Tab" || e.key === "Escape") return;
    e.preventDefault();
    if (e.key === "Enter" || e.key === " ") {
      vtOpenPickerForInput(target);
    }
  }, true);

  document.addEventListener("paste", (e) => {
    const target = e.target?.closest?.("input");
    if (!target) return;
    if (vtDetectPickerKind(target)) e.preventDefault();
  }, true);

  // Auto-enhance dynamically injected modals/tables (e.g. Bus Route Timing, Homework slot date)
  try {
    const obs = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes?.forEach((node) => {
          if (node && node.nodeType === 1) {
            if (node.tagName === "INPUT") vtPreparePickerElement(node);
            else scanInputs(node);
          }
        });
      }
    });
    if (document.body) {
      obs.observe(document.body, { childList: true, subtree: true });
    }
  } catch (_) {}
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => initGlobalWebDateTimePickers());
  } else {
    initGlobalWebDateTimePickers();
  }
}

export {
  PRIMARY_RTDB_URL,
  BOARD_RESULTS_URL,
  ANDROID_APK_DOWNLOAD_URL,
  RESULT_VERIFICATION_RTDB_URL,
  RESULT_VERIFICATION_ROOT,
  RAJASTHAN_2011_GEOJSON_BASE,
  RAJASTHAN_2011_TREE_API
};
