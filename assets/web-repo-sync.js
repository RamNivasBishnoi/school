// VidyaTrack Web — Authorized Teacher Read-Only Private -> Public GitHub File Copy Module
// Strictly Read-Only: NEVER displays or edits tokens, repo settings, or authorized mobile lists.
// Decrypts Admin-encrypted AES-256-GCM ("v1:...") GitHub tokens strictly in memory only at copy time.

import { PRIMARY_RTDB_URL } from "./firebase-config.js";
import { rtdbGet, normalizeMobile10, escapeHtml, showToast } from "./vidyatrack-core.js";

const RBSE_KDF_CONTEXT = "VidyaTrack::RBSE::AdminSettings::GitHub_Tok::AES256GCM::2026";
const VALID_OWNER_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const VALID_REPO_RE = /^[A-Za-z0-9._-]{1,100}$/;
const VALID_BRANCH_RE = /^[A-Za-z0-9._\/-]{1,100}$/;

function base64ToBytes(b64) {
  const clean = String(b64 || "").replace(/\s+/g, "");
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function decryptAdminTokenV1(encPayload) {
  const raw = String(encPayload || "").trim();
  if (!raw || !raw.startsWith("v1:")) return "";
  try {
    const encoded = raw.slice(3);
    const bytes = base64ToBytes(encoded);
    if (bytes.length <= 28) return ""; // 12-byte IV + 16-byte GCM tag minimum
    const iv = bytes.slice(0, 12);
    const cipherBytes = bytes.slice(12);
    const keyMaterial = new TextEncoder().encode(RBSE_KDF_CONTEXT);
    const keyHash = await crypto.subtle.digest("SHA-256", keyMaterial);
    const cryptoKey = await crypto.subtle.importKey(
      "raw",
      keyHash,
      { name: "AES-GCM" },
      false,
      ["decrypt"]
    );
    const plainBuf = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      cryptoKey,
      cipherBytes
    );
    return new TextDecoder("utf-8").decode(plainBuf).trim();
  } catch (_) {
    return "";
  }
}

export function updateTargetRepoOwner(currentTargetRepo, newOwner) {
  const cleanOwner = String(newOwner || "").trim();
  const cleanRepo = String(currentTargetRepo || "").trim().replace(/^\/+|\/+$/g, "");
  if (!cleanOwner) return cleanRepo;
  if (!cleanRepo) return `${cleanOwner}/`;
  const slashIdx = cleanRepo.lastIndexOf("/");
  const repoPart = slashIdx >= 0 ? cleanRepo.slice(slashIdx + 1).trim() : cleanRepo;
  return repoPart ? `${cleanOwner}/${repoPart}` : `${cleanOwner}/`;
}

function parseOwnerAndRepo(input, defaultOwner) {
  const clean = String(input || "").trim().replace(/^\/+|\/+$/g, "");
  if (!clean) return null;
  let owner = "";
  let repo = "";
  if (clean.includes("/")) {
    const parts = clean.split("/");
    if (parts.length !== 2) return null;
    owner = parts[0].trim();
    repo = parts[1].trim();
  } else {
    owner = String(defaultOwner || "").trim();
    repo = clean;
  }
  if (!VALID_OWNER_RE.test(owner) || !VALID_REPO_RE.test(repo)) return null;
  return { owner, repo };
}

function sanitizeRelativePath(raw, allowEmpty = false) {
  const clean = String(raw || "").trim().replace(/^\/+|\/+$/g, "");
  if (!clean) return allowEmpty ? "" : null;
  if (clean === ".") return allowEmpty ? "." : null;
  if (clean.includes("..") || clean.includes("\\") || clean.includes("//")) return null;
  if (!/^[A-Za-z0-9._\/\- ]+$/.test(clean)) return null;
  return clean;
}

function parseAuthorizedMobiles(obj) {
  if (!obj || typeof obj !== "object") return [];
  const set = new Set();
  const arr = obj.authorizedTeacherMobiles;
  if (Array.isArray(arr)) {
    arr.forEach((v) => {
      const m = normalizeMobile10(v);
      if (m.length === 10) set.add(m);
    });
  } else if (arr && typeof arr === "object") {
    Object.values(arr).forEach((v) => {
      const m = normalizeMobile10(v);
      if (m.length === 10) set.add(m);
    });
  }
  const csv = String(obj.authorizedTeacherMobilesCsv || "");
  if (csv) {
    csv.split(/[,\n;\s]+/).forEach((v) => {
      const m = normalizeMobile10(v);
      if (m.length === 10) set.add(m);
    });
  }
  return Array.from(set);
}

function extractGitHubErrorMessage(bodyText, statusCode) {
  let msg = "";
  let docUrl = "";
  try {
    const parsed = JSON.parse(bodyText || "{}");
    msg = String(parsed.message || "").trim();
    docUrl = String(parsed.documentation_url || "").trim();
    if (Array.isArray(parsed.errors) && parsed.errors.length > 0) {
      const extra = parsed.errors
        .map((e) => (typeof e === "string" ? e : (e?.message || e?.code || "")))
        .filter(Boolean)
        .join("; ");
      if (extra) msg = msg ? `${msg} (${extra})` : extra;
    }
  } catch (_) {}
  if (!msg) {
    msg = String(bodyText || "").replace(/\s+/g, " ").trim().slice(0, 180) || "Unknown GitHub API error";
  }
  return docUrl ? `HTTP ${statusCode}: ${msg} [${docUrl}]` : `HTTP ${statusCode}: ${msg}`;
}

function encodePathSegments(path) {
  return String(path || "")
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
}

/**
 * Mounts the strictly Read-Only Private -> Public GitHub File Copy card ONLY for Teachers
 * whose 10-digit mobile number is authorized by Admin in `Admin_Settings/WebRepo_GitHub_Config`.
 * Never renders tokens or editable fields in the DOM.
 */
export async function mountAuthorizedTeacherGitHubSyncCard(mountEl, session, extraMobiles = []) {
  if (!mountEl || !session) return false;
  mountEl.style.display = "none";

  // Only show for Teachers (not Admin/Standard/Parents)
  const roleUpper = String(session.role || "").toUpperCase();
  const baseRoleUpper = String(session.baseRole || "").toUpperCase();
  const isTeacher = roleUpper === "TEACHER" || baseRoleUpper === "TEACHER";
  if (!isTeacher) return false;

  const candidateMobiles = new Set(
    [
      ...(Array.isArray(extraMobiles) ? extraMobiles : []),
      session.userProfileMobile,
      session.mobileNumber,
      session.username
    ]
      .map((m) => normalizeMobile10(m))
      .filter((m) => m.length === 10)
  );
  if (candidateMobiles.size === 0) return false;

  let cloudObj = null;
  try {
    cloudObj = await rtdbGet(PRIMARY_RTDB_URL, "Admin_Settings/WebRepo_GitHub_Config");
  } catch (_) {
    return false;
  }
  if (!cloudObj || typeof cloudObj !== "object") return false;

  const authorizedMobiles = parseAuthorizedMobiles(cloudObj);
  const isAuthorized = authorizedMobiles.some((m) => candidateMobiles.has(m));
  if (!isAuthorized) {
    mountEl.style.display = "none";
    mountEl.innerHTML = "";
    return false;
  }

  // Extract metadata ONLY (tokens stay inside Firebase fetch during copy click, never stored in DOM)
  const cfg = {
    githubUsername: String(cloudObj.githubUsername || "").trim(),
    sourcePrivateRepo: String(cloudObj.sourcePrivateRepo || "").trim(),
    sourceBranch: String(cloudObj.sourceBranch || "main").trim() || "main",
    sourcePaths: String(cloudObj.sourcePaths || "docs").trim() || "docs",
    targetPublicRepo: String(cloudObj.targetPublicRepo || "").trim(),
    targetBranch: String(cloudObj.targetBranch || "main").trim() || "main",
    targetBasePath: String(cloudObj.targetBasePath || "").trim(),
    useSeparatePublicAccount: Boolean(cloudObj.useSeparatePublicAccount),
    publicGithubUsername: String(cloudObj.publicGithubUsername || "").trim()
  };

  let useSeparatePublic = cfg.useSeparatePublicAccount;
  let isBusy = false;

  const sanitizeForTeacher = (rawText, secrets = []) => {
    let text = String(rawText || "");
    secrets
      .map((s) => String(s || "").trim())
      .filter((s) => s.length >= 2)
      .sort((a, b) => b.length - a.length)
      .forEach((sec) => {
        text = text.split(sec).join("[सुरक्षित]");
      });
    text = text.replace(/https?:\/\/[^\s\]"'<>]+/gi, "");
    text = text.replace(/\[\s*\]/g, "");
    return text.replace(/\s{2,}/g, " ").trim();
  };

  const uid = `vtWebSync_${Math.random().toString(36).slice(2, 8)}`;
  mountEl.style.display = "";
  mountEl.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:10px;margin-bottom:12px;border-bottom:1.5px solid #cbd5e1;">
      <h2 style="margin:0;font-size:16px;font-weight:800;color:#0f4c81;">Web Version Updater</h2>
    </div>

    <label for="${uid}_sepToggle" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 14px;border-radius:11px;border:1.5px solid #bfdbfe;background:#eff6ff;cursor:pointer;margin-bottom:12px;">
      <span style="font-size:14px;font-weight:800;color:#1e3a8a;">Public Repo यूजर बदलें</span>
      <input type="checkbox" id="${uid}_sepToggle" ${useSeparatePublic ? "checked" : ""} style="width:20px;height:20px;accent-color:#1a4d8f;flex-shrink:0;cursor:pointer;" />
    </label>

    <button type="button" id="${uid}_copyBtn" class="btn btn-primary" style="width:100%;min-height:46px;font-size:14.5px;font-weight:800;display:flex;align-items:center;justify-content:center;gap:8px;">
      कॉपी करें
    </button>

    <div id="${uid}_statusBox" style="display:none;margin-top:12px;border-radius:12px;padding:12px;border:1.5px solid #cbd5e1;background:#ffffff;"></div>
  `;

  const sepToggleEl = document.getElementById(`${uid}_sepToggle`);
  const copyBtnEl = document.getElementById(`${uid}_copyBtn`);
  const statusBoxEl = document.getElementById(`${uid}_statusBox`);

  sepToggleEl.addEventListener("change", () => {
    if (isBusy) {
      sepToggleEl.checked = useSeparatePublic;
      return;
    }
    useSeparatePublic = Boolean(sepToggleEl.checked);
  });

  const renderStatusBox = ({
    running = false,
    progressText = "",
    resultOk = null,
    summaryMessage = "",
    errorDetail = "",
    logs = []
  }) => {
    statusBoxEl.style.display = "block";
    const copiedCount = logs.filter((l) => l.status === "COPIED").length;
    const skippedCount = logs.filter((l) => l.status === "SKIPPED").length;
    const failedCount = logs.filter((l) => l.status === "FAILED").length;

    let borderColor = "#93c5fd";
    let bgColor = "#f8fafc";
    let titleColor = "#1e3a8a";
    let titleText = "⏳ अपडेट प्रक्रिया चल रही है...";

    if (!running) {
      if (resultOk === true) {
        borderColor = "#86efac";
        bgColor = "#f0fdf4";
        titleColor = "#166534";
        titleText = "✅ कॉपी प्रक्रिया पूर्ण";
      } else if (resultOk === false) {
        borderColor = "#fca5a5";
        bgColor = "#fef2f2";
        titleColor = "#991b1b";
        titleText = "❌ कॉपी प्रक्रिया में त्रुटि";
      }
    }

    statusBoxEl.style.borderColor = borderColor;
    statusBoxEl.style.background = bgColor;

    const countsHtml = logs.length > 0 ? `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0;">
        <span style="padding:3px 9px;border-radius:999px;background:#dcfce7;color:#166534;font-size:12px;font-weight:800;border:1px solid #86efac;">✅ कॉपी: ${copiedCount}</span>
        <span style="padding:3px 9px;border-radius:999px;background:#e0f2fe;color:#075985;font-size:12px;font-weight:800;border:1px solid #7dd3fc;">⏭️ अपरिवर्तित: ${skippedCount}</span>
        <span style="padding:3px 9px;border-radius:999px;background:#fee2e2;color:#991b1b;font-size:12px;font-weight:800;border:1px solid #fca5a5;">❌ त्रुटि: ${failedCount}</span>
      </div>
    ` : "";

    const errorDetailHtml = errorDetail ? `
      <div style="margin-top:8px;padding:9px 10px;border-radius:8px;background:#fff1f2;border:1px solid #fda4af;color:#881337;font-size:12px;line-height:1.5;word-break:break-word;">
        <div style="font-weight:800;margin-bottom:3px;">त्रुटि विवरण:</div>
        <pre style="margin:0;white-space:pre-wrap;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11.5px;color:#881337;">${escapeHtml(errorDetail)}</pre>
      </div>
    ` : "";

    const logsHtml = logs.length > 0 ? `
      <div style="margin-top:8px;">
        <div style="font-size:12px;font-weight:800;color:#334155;margin-bottom:5px;">फ़ाइल-वार स्थिति (${logs.length}):</div>
        <div style="max-height:260px;overflow-y:auto;border:1px solid #cbd5e1;border-radius:8px;background:#ffffff;padding:6px 8px;display:flex;flex-direction:column;gap:5px;">
          ${logs.map((entry) => {
            const ico = entry.status === "COPIED" ? "✅" : (entry.status === "SKIPPED" ? "⏭️" : "❌");
            const color = entry.status === "COPIED" ? "#166534" : (entry.status === "SKIPPED" ? "#0369a1" : "#b91c1c");
            return `
              <div style="font-size:12px;line-height:1.4;padding-bottom:4px;border-bottom:1px dashed #e2e8f0;word-break:break-word;">
                <span style="font-weight:800;color:${color};">${ico} ${escapeHtml(entry.targetPath)}</span>
                <div style="font-size:11.5px;color:#475569;margin-left:20px;">${escapeHtml(entry.detail)}</div>
              </div>
            `;
          }).join("")}
        </div>
      </div>
    ` : "";

    statusBoxEl.innerHTML = `
      <div style="font-size:13.5px;font-weight:800;color:${titleColor};">${titleText}</div>
      ${progressText ? `<div style="font-size:12.5px;color:#1e293b;margin-top:4px;font-weight:600;">${escapeHtml(progressText)}</div>` : ""}
      ${summaryMessage ? `<div style="font-size:13px;color:#0f172a;margin-top:5px;line-height:1.5;">${escapeHtml(summaryMessage)}</div>` : ""}
      ${countsHtml}
      ${errorDetailHtml}
      ${logsHtml}
    `;
  };

  copyBtnEl.addEventListener("click", async () => {
    if (isBusy) return;
    isBusy = true;
    copyBtnEl.disabled = true;
    sepToggleEl.disabled = true;
    copyBtnEl.textContent = "⏳ कॉपी हो रही है...";
    const logs = [];
    let secretsToRedact = [cfg.githubUsername, cfg.publicGithubUsername, cfg.sourcePrivateRepo, cfg.targetPublicRepo];

    try {
      renderStatusBox({
        running: true,
        progressText: "अपडेट कॉन्फ़िगरेशन व अनुमति सत्यापित की जा रही है...",
        logs
      });

      // Re-verify authorization fresh from Firebase & decrypt tokens ONLY in memory
      const freshObj = await rtdbGet(PRIMARY_RTDB_URL, "Admin_Settings/WebRepo_GitHub_Config");
      if (!freshObj || typeof freshObj !== "object") {
        throw new Error("क्लाउड पर अपडेट कॉन्फ़िगरेशन उपलब्ध नहीं है।");
      }
      const freshAuthMobiles = parseAuthorizedMobiles(freshObj);
      if (!freshAuthMobiles.some((m) => candidateMobiles.has(m))) {
        mountEl.style.display = "none";
        throw new Error("आपका मोबाइल नंबर अब अधिकृत सूची में नहीं है।");
      }

      const freshCfg = {
        githubUsername: String(freshObj.githubUsername || "").trim(),
        sourcePrivateRepo: String(freshObj.sourcePrivateRepo || "").trim(),
        sourceBranch: String(freshObj.sourceBranch || "main").trim() || "main",
        sourcePaths: String(freshObj.sourcePaths || "docs").trim() || "docs",
        targetPublicRepo: String(freshObj.targetPublicRepo || "").trim(),
        targetBranch: String(freshObj.targetBranch || "main").trim() || "main",
        targetBasePath: String(freshObj.targetBasePath || "").trim(),
        publicGithubUsername: String(freshObj.publicGithubUsername || "").trim()
      };

      const srcToken = await decryptAdminTokenV1(freshObj.cipher || "");
      const pubToken = await decryptAdminTokenV1(freshObj.publicCipher || "");
      const dstToken = useSeparatePublic ? pubToken : srcToken;

      const effectivePublicOwner = (useSeparatePublic && freshCfg.publicGithubUsername)
        ? freshCfg.publicGithubUsername
        : freshCfg.githubUsername;
      const adjustedTargetRepo = effectivePublicOwner
        ? updateTargetRepoOwner(freshCfg.targetPublicRepo, effectivePublicOwner)
        : freshCfg.targetPublicRepo;

      const srcPair = parseOwnerAndRepo(freshCfg.sourcePrivateRepo, freshCfg.githubUsername);
      const dstPair = parseOwnerAndRepo(adjustedTargetRepo, effectivePublicOwner);

      secretsToRedact = [
        freshCfg.githubUsername,
        freshCfg.publicGithubUsername,
        freshCfg.sourcePrivateRepo,
        freshCfg.targetPublicRepo,
        adjustedTargetRepo,
        srcPair ? `${srcPair.owner}/${srcPair.repo}` : "",
        srcPair?.owner || "",
        srcPair?.repo || "",
        dstPair ? `${dstPair.owner}/${dstPair.repo}` : "",
        dstPair?.owner || "",
        dstPair?.repo || "",
        srcToken,
        pubToken
      ].filter(Boolean);

      if (!srcToken || !dstToken) {
        renderStatusBox({
          running: false,
          resultOk: false,
          summaryMessage: "अपडेट एक्सेस टोकन उपलब्ध नहीं है। कृपया एडमिन से संपर्क करें।",
          errorDetail: "",
          logs
        });
        return;
      }

      if (!srcPair || !dstPair) {
        renderStatusBox({
          running: false,
          resultOk: false,
          summaryMessage: "अपडेट कॉन्फ़िगरेशन अपूर्ण या अमान्य है। कृपया एडमिन से संपर्क करें।",
          errorDetail: "",
          logs
        });
        return;
      }
      if (!VALID_BRANCH_RE.test(freshCfg.sourceBranch) || !VALID_BRANCH_RE.test(freshCfg.targetBranch)) {
        renderStatusBox({
          running: false,
          resultOk: false,
          summaryMessage: "अपडेट कॉन्फ़िगरेशन अमान्य है। कृपया एडमिन से संपर्क करें।",
          errorDetail: "",
          logs
        });
        return;
      }
      const cleanTargetBase = sanitizeRelativePath(freshCfg.targetBasePath, true);
      if (cleanTargetBase === null) {
        renderStatusBox({
          running: false,
          resultOk: false,
          summaryMessage: "अपडेट पाथ अमान्य है। कृपया एडमिन से संपर्क करें।",
          errorDetail: "",
          logs
        });
        return;
      }

      const requestedPaths = Array.from(
        new Set(
          freshCfg.sourcePaths
            .split(/[,\n]+/)
            .map((p) => sanitizeRelativePath(p, false))
            .filter(Boolean)
        )
      );
      if (requestedPaths.length === 0) {
        renderStatusBox({
          running: false,
          resultOk: false,
          summaryMessage: "कॉपी करने के लिए कोई मान्य फ़ाइल पाथ नहीं मिला।",
          errorDetail: "",
          logs
        });
        return;
      }

      const srcHeaders = {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${srcToken}`,
        "X-GitHub-Api-Version": "2022-11-28"
      };
      const dstHeaders = {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${dstToken}`,
        "X-GitHub-Api-Version": "2022-11-28"
      };

      // 1. Fetch source recursive tree
      renderStatusBox({
        running: true,
        progressText: "फ़ाइल सूची जांची जा रही है...",
        logs
      });

      const srcTreeRes = await fetch(
        `https://api.github.com/repos/${srcPair.owner}/${srcPair.repo}/git/trees/${encodeURIComponent(freshCfg.sourceBranch)}?recursive=1`,
        { headers: srcHeaders }
      );
      const srcTreeText = await srcTreeRes.text();
      if (!srcTreeRes.ok) {
        const apiDetail = sanitizeForTeacher(extractGitHubErrorMessage(srcTreeText, srcTreeRes.status), secretsToRedact);
        const hint = srcTreeRes.status === 401
          ? "एक्सेस प्रमाणीकरण विफल (HTTP 401)।"
          : srcTreeRes.status === 403
            ? "फ़ाइलें पढ़ने की अनुमति नहीं मिली (HTTP 403)।"
            : srcTreeRes.status === 404
              ? "स्रोत फ़ाइल सूची नहीं मिली (HTTP 404)।"
              : `फ़ाइल सूची पढ़ने में त्रुटि (HTTP ${srcTreeRes.status})।`;
        renderStatusBox({
          running: false,
          resultOk: false,
          summaryMessage: hint,
          errorDetail: apiDetail,
          logs
        });
        return;
      }

      const srcTreeJson = JSON.parse(srcTreeText);
      const srcBlobs = new Map();
      (srcTreeJson.tree || []).forEach((item) => {
        if (item?.type === "blob" && item.path && item.sha) {
          srcBlobs.set(String(item.path).trim(), String(item.sha).trim());
        }
      });

      const uniqueMap = new Map();
      requestedPaths.forEach((reqPath) => {
        if (srcBlobs.has(reqPath)) {
          uniqueMap.set(reqPath, srcBlobs.get(reqPath));
        } else {
          const prefix = `${reqPath}/`;
          srcBlobs.forEach((sha, p) => {
            if (p.startsWith(prefix)) uniqueMap.set(p, sha);
          });
        }
      });
      const uniqueFiles = Array.from(uniqueMap.entries());
      if (uniqueFiles.length === 0) {
        renderStatusBox({
          running: false,
          resultOk: false,
          summaryMessage: "अपडेट करने के लिए कोई फ़ाइल नहीं मिली।",
          errorDetail: "",
          logs
        });
        return;
      }

      // 2. Fetch target recursive tree
      renderStatusBox({
        running: true,
        progressText: "लक्ष्य स्थिति जांची जा रही है...",
        logs
      });

      const dstBlobs = new Map();
      const dstTreeRes = await fetch(
        `https://api.github.com/repos/${dstPair.owner}/${dstPair.repo}/git/trees/${encodeURIComponent(freshCfg.targetBranch)}?recursive=1`,
        { headers: dstHeaders }
      );
      const dstTreeText = await dstTreeRes.text();
      if (dstTreeRes.ok) {
        const dstTreeJson = JSON.parse(dstTreeText);
        (dstTreeJson.tree || []).forEach((item) => {
          if (item?.type === "blob" && item.path && item.sha) {
            dstBlobs.set(String(item.path).trim(), String(item.sha).trim());
          }
        });
      } else if (dstTreeRes.status === 401 || dstTreeRes.status === 403) {
        const apiDetail = sanitizeForTeacher(extractGitHubErrorMessage(dstTreeText, dstTreeRes.status), secretsToRedact);
        renderStatusBox({
          running: false,
          resultOk: false,
          summaryMessage: `अपडेट करने की अनुमति नहीं मिली (HTTP ${dstTreeRes.status})।`,
          errorDetail: apiDetail,
          logs
        });
        return;
      } else if (dstTreeRes.status === 404) {
        const apiDetail = sanitizeForTeacher(extractGitHubErrorMessage(dstTreeText, dstTreeRes.status), secretsToRedact);
        renderStatusBox({
          running: false,
          resultOk: false,
          summaryMessage: "लक्ष्य स्थान उपलब्ध नहीं मिला (HTTP 404)।",
          errorDetail: apiDetail,
          logs
        });
        return;
      }

      let copied = 0;
      let skipped = 0;
      let failed = 0;
      const errorLines = [];

      // 3. Copy files one by one
      for (let idx = 0; idx < uniqueFiles.length; idx++) {
        const [srcPath, srcSha] = uniqueFiles[idx];
        let dstPath = srcPath;
        if (cleanTargetBase) {
          const stripped = (requestedPaths.length === 1 && srcPath.startsWith(`${requestedPaths[0]}/`))
            ? srcPath.slice(`${requestedPaths[0]}/`.length)
            : srcPath;
          dstPath = cleanTargetBase === "." ? stripped : `${cleanTargetBase}/${stripped}`;
        }

        const existingDstSha = dstBlobs.get(dstPath);
        if (existingDstSha && existingDstSha === srcSha) {
          skipped++;
          logs.push({
            sourcePath: srcPath,
            targetPath: dstPath,
            status: "SKIPPED",
            detail: "पहले से अप-टू-डेट (कोई बदलाव नहीं)"
          });
          renderStatusBox({
            running: true,
            progressText: `जांच (${idx + 1}/${uniqueFiles.length}): ${dstPath} (अपरिवर्तित)`,
            logs
          });
          continue;
        }

        renderStatusBox({
          running: true,
          progressText: `कॉपी हो रहा है (${idx + 1}/${uniqueFiles.length}): ${dstPath}`,
          logs
        });

        const blobRes = await fetch(
          `https://api.github.com/repos/${srcPair.owner}/${srcPair.repo}/git/blobs/${encodeURIComponent(srcSha)}`,
          { headers: srcHeaders }
        );
        const blobText = await blobRes.text();
        if (!blobRes.ok) {
          failed++;
          const apiErr = sanitizeForTeacher(extractGitHubErrorMessage(blobText, blobRes.status), secretsToRedact);
          const errMsg = `फ़ाइल पढ़ने में त्रुटि (${apiErr})`;
          errorLines.push(`${dstPath} → ${errMsg}`);
          logs.push({ sourcePath: srcPath, targetPath: dstPath, status: "FAILED", detail: errMsg });
          continue;
        }

        const blobJson = JSON.parse(blobText);
        const base64Content = String(blobJson.content || "").replace(/[\r\n]/g, "");

        const putPayload = {
          message: `Sync Web file: ${dstPath}`,
          content: base64Content,
          branch: freshCfg.targetBranch
        };
        if (existingDstSha) putPayload.sha = existingDstSha;

        const putRes = await fetch(
          `https://api.github.com/repos/${dstPair.owner}/${dstPair.repo}/contents/${encodePathSegments(dstPath)}`,
          {
            method: "PUT",
            headers: {
              ...dstHeaders,
              "Content-Type": "application/json; charset=utf-8"
            },
            body: JSON.stringify(putPayload)
          }
        );
        const putText = await putRes.text();
        if (putRes.ok) {
          copied++;
          logs.push({
            sourcePath: srcPath,
            targetPath: dstPath,
            status: "COPIED",
            detail: existingDstSha ? "सफलतापूर्वक अपडेट हुई" : "नई फ़ाइल कॉपी हुई"
          });
        } else {
          failed++;
          const apiErr = sanitizeForTeacher(extractGitHubErrorMessage(putText, putRes.status), secretsToRedact);
          const errMsg = `अपलोड त्रुटि (${apiErr})`;
          errorLines.push(`${dstPath} → ${errMsg}`);
          logs.push({ sourcePath: srcPath, targetPath: dstPath, status: "FAILED", detail: errMsg });
        }
      }

      const fullErrDetail = errorLines.join("\n");
      if (failed === 0) {
        const msg = `कॉपी पूर्ण ✓ — ${copied} फ़ाइलें कॉपी/अपडेट हुईं, ${skipped} पहले से अप-टू-डेट थीं।`;
        renderStatusBox({
          running: false,
          resultOk: true,
          summaryMessage: msg,
          errorDetail: "",
          logs
        });
        showToast(`कॉपी पूर्ण: ${copied} कॉपी, ${skipped} अपरिवर्तित ✓`);
      } else {
        const msg = `आंशिक कॉपी: ${copied} कॉपी, ${skipped} अपरिवर्तित, ${failed} में त्रुटि।`;
        renderStatusBox({
          running: false,
          resultOk: false,
          summaryMessage: msg,
          errorDetail: fullErrDetail,
          logs
        });
        showToast(`${failed} फ़ाइलों में कॉपी त्रुटि आई!`);
      }
    } catch (err) {
      const errMsg = sanitizeForTeacher(err?.message || "अज्ञात नेटवर्क त्रुटि", secretsToRedact);
      renderStatusBox({
        running: false,
        resultOk: false,
        summaryMessage: `कॉपी प्रक्रिया विफल: ${errMsg}`,
        errorDetail: errMsg,
        logs
      });
    } finally {
      isBusy = false;
      copyBtnEl.disabled = false;
      sepToggleEl.disabled = false;
      copyBtnEl.textContent = "कॉपी करें";
    }
  });

  return true;
}
