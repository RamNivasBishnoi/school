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
  FIREBASE_CONFIG,
  PRIMARY_RTDB_URL,
  BOARD_RESULTS_URL,
  ANDROID_APK_METADATA_URL,
  ANDROID_APK_DOWNLOAD_URL,
  FALLBACK_APK_VERSION,
  RESULT_VERIFICATION_RTDB_URL,
  RESULT_VERIFICATION_ROOT,
  RAJASTHAN_2011_GEOJSON_BASE,
  RAJASTHAN_2011_TREE_API
} from "./firebase-config.js";

export const firebaseApp = initializeApp(FIREBASE_CONFIG);
export const auth = getAuth(firebaseApp);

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
  return out;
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
  const cur = getWebSession();
  if (cur) {
    try {
      await logWebActivity(cur, "WEB_LOGOUT", `${cur.displayName || cur.username} ने वेब पोर्टल से पूर्ण लॉगआउट किया`, `Role: ${cur.role}`);
    } catch (_) {}
  }
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
  sessionStorage.clear();
  try { await signOut(auth); } catch (_) {}
  window.location.href = "./index.html";
}

export async function logoutSchoolUserOnly() {
  const cur = getWebSession();
  if (cur) {
    try {
      await logWebActivity(cur, "WEB_LOGOUT", `${cur.displayName || cur.username} ने वेब पोर्टल से यूज़र लॉगआउट किया`, `Role: ${cur.role}`);
    } catch (_) {}
  }
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(SESSION_KEY);
  sessionStorage.clear();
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
  if (webApiKey) {
    const customTok = await getCustomRtdbToken(webApiKey, user.email || "");
    if (customTok) return customTok;
  }
  return user.getIdToken();
}

// Low-level RTDB REST Helpers
export async function rtdbGet(baseUrl, path, webApiKey = "") {
  const cleanBase = (baseUrl || PRIMARY_RTDB_URL).replace(/\/+$/, "");
  const cleanPath = String(path || "").replace(/^\/+/, "").replace(/\.json$/, "");
  const token = await getAuthTokenForUrl(cleanBase, webApiKey);
  const url = `${cleanBase}/${cleanPath}.json?auth=${encodeURIComponent(token)}`;
  const res = await fetch(url, { method: "GET" });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`क्लाउड डेटा पढ़ने में त्रुटि (${res.status}): ${txt.slice(0, 140)}`);
  }
  return res.json();
}

export async function rtdbPut(baseUrl, path, dataObj, webApiKey = "") {
  const cleanBase = (baseUrl || PRIMARY_RTDB_URL).replace(/\/+$/, "");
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
  const cleanBase = (baseUrl || PRIMARY_RTDB_URL).replace(/\/+$/, "");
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
              const curSess = sessArr.find((s) => s.isCurrent === true) || sessArr[sessArr.length - 1];
              const sSessKey = String(curSess?.sessionName || "2025-26").trim().replace(/[.#$\[\]\/]/g, "_");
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

  const fbUser = auth.currentUser;
  const sessionObj = {
    firebaseEmail: fbUser?.email || "",
    username: userRec.username,
    baseRole: roleNorm,
    role: roleNorm,
    rawRole: userRec.role || roleNorm,
    teacherId: resolvedTeacherId,
    displayName: resolvedDisplayName,
    mobileNumber: userRec.mobileNumber || "",
    userProfileMobile: credMobileForAdminCheck || "",
    adminMobileNumbers,
    isTeacherAdminEligible,
    isAdminModeOn: false,
    schoolCodeNumber: chosenCode || schoolInfo?.schoolCodeNumber || "",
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
  logWebActivity(
    sessionObj,
    "WEB_LOGIN",
    `${sessionObj.displayName || sessionObj.username} (${getDisplayRoleLabel(sessionObj.role)}) ने वेब पोर्टल पर लॉगिन किया`,
    `School: ${sessionObj.schoolName} (${sessionObj.schoolCodeNumber || "-"}) • Session: ${sessionObj.activeSessionName}`
  ).catch(() => {});
  return { needsSchoolSelection: false, session: sessionObj };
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
    for (const item of list) {
      const d = await decodeExamMarkRecord(item);
      if (d) decoded.push(d);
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
    await rtdbPatch(
      session.dataUrl,
      `${session.nodeName}/system_config/live_meta`,
      { entity: entityKey, op: "put", path: `/${subPathRelative}`, scope: session.sessionKey, sender: "vidyatrack_web", ts: now },
      session.webApiKey
    );
    const versionPatch = { [entityKey]: now };
    if (entityKey === "exam_marks") versionPatch.exams = now;
    await rtdbPatch(
      session.dataUrl,
      `${session.nodeName}/system_config/meta_versions/${session.sessionKey}`,
      versionPatch,
      session.webApiKey
    );
  } catch (_) {}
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

export async function saveSchoolEntityItem(session, entityName, id, payloadObj) {
  const path = resolveSchoolPath(session, `${entityName}/${id}`);
  await rtdbPut(session.dataUrl, path, payloadObj, session.webApiKey);
  clearEntityCache(session, entityName);
  await emitLiveSignal(session, entityName, `${session.sessionKey}/${entityName}/${id}`);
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
  await rtdbPut(session.dataUrl, path, payloadObj, session.webApiKey);
  clearEntityCache(session, "attendance");
  await emitLiveSignal(session, "attendance", `${session.sessionKey}/attendance/student_attendance/${attKey}`);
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
  await rtdbPut(session.dataUrl, path, payloadObj, session.webApiKey);
  clearEntityCache(session, "attendance");
  await emitLiveSignal(session, "attendance", `${session.sessionKey}/attendance/teacher_attendance/${attKey}`);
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
  return relPath;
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

export async function logWebActivity(session, actionType, description, targetDetails = "") {
  if (!session || !session.dataUrl || !session.nodeName) return false;
  const now = Date.now();
  _activitySeq = (_activitySeq + 1) % 90;
  const logId = now * 100 + 10 + _activitySeq;
  const sessId = Number(session.activeSessionId || 1);
  const cleanTarget = String(targetDetails || "").trim();
  const taggedTarget = cleanTarget ? `${cleanTarget} [Web]` : "[Web]";

  const plainLog = {
    id: logId,
    currentSessionId: sessId,
    sessionId: sessId,
    userId: 0,
    username: String(session.username || "").trim(),
    teacherId: Number(session.teacherId || 0),
    teacherName: String(session.displayName || session.username || "Web User").trim(),
    actionType: String(actionType || "WEB_ACTION").trim().toUpperCase(),
    description: String(description || "").trim().slice(0, 260),
    targetDetails: taggedTarget.slice(0, 240),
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

  const queueItem = {
    id: logId,
    dataUrl: session.dataUrl,
    webApiKey: session.webApiKey || "",
    nodeName: session.nodeName,
    sessionKey: session.sessionKey,
    path: resolveSchoolPath(session, `activity_logs/${logId}`),
    payload: payloadToSend
  };

  const q = loadActivityQueue();
  q.push(queueItem);
  saveActivityQueue(q);

  return flushPendingWebActivityLogs(session);
}

let _flushingLogs = false;
export async function flushPendingWebActivityLogs(session = null) {
  if (_flushingLogs) return true;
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
  activityLabel = "",
  extraCss = ""
} = {}) {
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
      size: A4 ${landscape ? "landscape" : "portrait"};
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
      margin-top: 28px;
      padding-top: 16px;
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
    if (running || document.getElementById("vtLiveTeacherPopup")) return;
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

// Global Modal / Drawer Background Scroll Lock
let _scrollLockInstalled = false;
export function syncModalScrollLock() {
  const hasOpen = Boolean(
    document.querySelector(".modal-overlay.open, .vt-live-popup-overlay, .nav-drawer.open, .vt-map-stage.fullscreen, .map-stage.fullscreen")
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
  if (!isAndroidMobile() || isStandaloneInstalled()) return;
  const lastDismiss = Number(localStorage.getItem(APK_DISMISS_KEY) || 0);
  if (Date.now() - lastDismiss < 6 * 60 * 60 * 1000) return;

  let versionLabel = FALLBACK_APK_VERSION;
  try {
    const res = await fetch(ANDROID_APK_METADATA_URL, { mode: "cors" });
    if (res.ok) {
      const meta = await res.json();
      const elem = meta?.elements?.[0];
      if (elem?.versionName) versionLabel = `v${elem.versionName} (Code ${elem.versionCode || ""})`;
    }
  } catch (_) {}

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
        <a href="${ANDROID_APK_DOWNLOAD_URL}" class="btn btn-primary btn-sm" target="_blank" rel="noopener">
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
  if (allowedRoles && !allowedRoles.includes(session.role)) {
    window.location.href = getHomeUrlForRole(session.role);
    return null;
  }
  return session;
}

export function buildNavigationItems(role) {
  if (role === "PARENTS") {
    return [
      { key: "parentsPortal", href: "./parentsPortal.html", icon: "👨‍👩‍👧", label: "अभिभावक पोर्टल" },
      { key: "holidays", href: "./holidays.html", icon: "📅", label: "अवकाश" },
      { key: "exams", href: "./exams.html", icon: "📝", label: "परीक्षा व बोर्ड रिज़ल्ट" },
      { key: "rbseMap", href: "./rbseMap.html", icon: "🗺️", label: "RBSE 2011 नक्शा व गाँव" }
    ];
  }
  if (role === "TEACHER") {
    return [
      { key: "teacherPortal", href: "./teacherPortal.html", icon: "👩‍🏫", label: "अध्यापक पोर्टल" },
      { key: "students", href: "./students.html", icon: "🎓", label: "विद्यार्थी" },
      { key: "attendance", href: "./attendance.html", icon: "✅", label: "उपस्थिति" },
      { key: "homework", href: "./homework.html", icon: "📚", label: "गृहकार्य" },
      { key: "periods", href: "./periods.html", icon: "🕒", label: "कालांश" },
      { key: "exams", href: "./exams.html", icon: "📝", label: "परीक्षा व बोर्ड" },
      { key: "rbseMap", href: "./rbseMap.html", icon: "🗺️", label: "RBSE 2011 नक्शा व गाँव" },
      { key: "holidays", href: "./holidays.html", icon: "📅", label: "अवकाश" }
    ];
  }
  return [
    { key: "dashBoard", href: "./dashBoard.html", icon: "🏠", label: "डैशबोर्ड" },
    { key: "students", href: "./students.html", icon: "🎓", label: "विद्यार्थी" },
    { key: "teachers", href: "./teachers.html", icon: "👩‍🏫", label: "अध्यापक" },
    { key: "classes", href: "./classes.html", icon: "🏫", label: "कक्षाएं व विषय" },
    { key: "attendance", href: "./attendance.html", icon: "✅", label: "उपस्थिति" },
    { key: "homework", href: "./homework.html", icon: "📚", label: "गृहकार्य" },
    { key: "money", href: "./money.html", icon: "💰", label: "फीस व वेतन" },
    { key: "exams", href: "./exams.html", icon: "📝", label: "परीक्षा व बोर्ड" },
    { key: "rbseMap", href: "./rbseMap.html", icon: "🗺️", label: "RBSE 2011 नक्शा व गाँव" },
    { key: "periods", href: "./periods.html", icon: "🕒", label: "कालांश" },
    { key: "holidays", href: "./holidays.html", icon: "📅", label: "अवकाश" }
  ];
}

export function initAppShell(session, activeKey, pageTitle, onRefresh = null) {
  const navItems = buildNavigationItems(session.role);
  const bottomItems = navItems.slice(0, 5);
  const showAdminToggle = session.baseRole === "TEACHER" && Boolean(session.isTeacherAdminEligible);
  const isAdminModeOn = showAdminToggle && Boolean(session.isAdminModeOn);

  const headerHtml = `
    <header class="app-header">
      <div class="header-left">
        <button type="button" class="menu-btn" id="openDrawerBtn" aria-label="मेनू खोलें">☰</button>
        <div class="header-title-wrap">
          <h1 class="header-title">${escapeHtml(pageTitle)}</h1>
          <div class="header-subtitle">${escapeHtml(session.schoolName)} • सत्र ${escapeHtml(session.activeSessionName)}${isAdminModeOn ? " • 🛡️ Admin Mode ON" : ""}</div>
        </div>
      </div>
      <div class="header-actions">
        ${showAdminToggle ? `
          <button type="button" class="admin-mode-toggle ${isAdminModeOn ? "on" : ""}" id="shellAdminModeToggleBtn" role="switch" aria-checked="${isAdminModeOn ? "true" : "false"}" title="${isAdminModeOn ? "Admin Mode बंद करें (Teacher Portal)" : "Admin Mode चालू करें (Home Page)"}">
            <span class="amt-label">🛡️ Admin</span>
            <span class="amt-track"><span class="amt-knob"></span></span>
          </button>
        ` : ""}
        ${onRefresh ? `<button type="button" class="icon-btn" id="shellRefreshBtn" title="डेटा रीफ़्रेश करें">↻</button>` : ""}
        <button type="button" class="icon-btn" id="shellLogoutBtn" title="लॉगआउट">बाहर</button>
      </div>
    </header>

    <div class="drawer-backdrop" id="drawerBackdrop"></div>
    <aside class="nav-drawer" id="navDrawer">
      <div class="drawer-header">
        <div class="drawer-school">${escapeHtml(session.schoolName)}</div>
        <div class="drawer-user">
          👤 ${escapeHtml(session.displayName)} (${escapeHtml(isAdminModeOn ? "Admin Mode" : getDisplayRoleLabel(session.role))})<br>
          📧 ${escapeHtml(session.firebaseEmail)}<br>
          🏫 कोड: ${escapeHtml(session.schoolCodeNumber || "-")} • सत्र: ${escapeHtml(session.activeSessionName)}
        </div>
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
        ${session.role === "STANDARD_USER" ? `
          <a href="./dashBoard.html?openSchoolProfile=1" class="drawer-link">
            <span>⚙️</span><span>विद्यालय प्रोफ़ाइल व एडमिन मोबाइल</span>
          </a>
        ` : ""}
        <a href="${BOARD_RESULTS_URL}" target="_blank" rel="noopener" class="drawer-link">
          <span>🌐</span><span>RBSE बोर्ड रिज़ल्ट वेब पेज ↗</span>
        </a>
      </nav>
      <div class="drawer-footer">
        <button type="button" class="btn btn-outline btn-block btn-sm" id="switchUserBtn" style="margin-bottom:6px;">
          🔄 यूज़र बदलें (Step 2)
        </button>
        <button type="button" class="btn btn-danger btn-block btn-sm" id="drawerFullLogoutBtn">
          🚪 पूर्ण लॉगआउट (Email + User)
        </button>
      </div>
    </aside>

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
  document.getElementById("shellLogoutBtn")?.addEventListener("click", () => logoutSchoolUserOnly());
  document.getElementById("switchUserBtn")?.addEventListener("click", () => logoutSchoolUserOnly());
  document.getElementById("drawerFullLogoutBtn")?.addEventListener("click", () => fullLogout());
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
        `Page: ${activeKey} • Role: ${session.role}`
      ).catch(() => {});
    }
  } catch (_) {}
  maybeShowAndroidApkPopup();
  if (session.role === "TEACHER") {
    startTeacherLiveNotificationWatcher(session);
  }
}

export {
  BOARD_RESULTS_URL,
  ANDROID_APK_DOWNLOAD_URL,
  RESULT_VERIFICATION_RTDB_URL,
  RESULT_VERIFICATION_ROOT,
  RAJASTHAN_2011_GEOJSON_BASE,
  RAJASTHAN_2011_TREE_API
};
