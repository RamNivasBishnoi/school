// Shared BSER & REET Marksheet / Certificate HTML renderers (Web parity with Android BoardCertificateViews.kt)
// STRICT RULE: ZERO sample data from reference photos. Serial/Enrol Nos on Teacher 10th remain BLANK.

import { escapeHtml } from "./vidyatrack-core.js";

export function parseReetQual(raw) {
  const s = String(raw || "").trim();
  if (!s) return null;
  const p = s.split("|").map((x) => x.trim());
  const isLegacy = p.length > 0 && p.length <= 6;
  const g = (i) => p[i] || "";
  const obj = {
    level1Year: g(0),
    level1Roll: isLegacy ? "" : g(1),
    level1Total: isLegacy ? "" : g(2),
    level1Obtained: isLegacy ? g(1) : g(3),
    level1Percent: isLegacy ? "" : g(4),
    level2Year: isLegacy ? g(2) : g(5),
    level2Roll: isLegacy ? "" : g(6),
    level2Total: isLegacy ? "" : g(7),
    level2Obtained: isLegacy ? g(4) : g(8),
    level2Percent: isLegacy ? "" : g(9),
    serialNo: isLegacy ? "" : g(10),
    registrationNo: isLegacy ? "" : g(11),
    levelLabel: isLegacy ? "" : g(12),
    category: isLegacy ? "" : g(13),
    subCategory: isLegacy ? "" : g(14),
    refNo: isLegacy ? "" : g(15),
    motherName: isLegacy ? "" : g(16),
    address: isLegacy ? "" : g(17),
    district: isLegacy ? "" : g(18),
    state: isLegacy ? "" : g(19),
    examDate: isLegacy ? "" : g(20),
    lang1: isLegacy ? "" : g(21),
    lang2: isLegacy ? "" : g(22),
    areaSpecialization: isLegacy ? g(3) : g(23),
    medium: isLegacy ? "" : g(24),
    issueDate: isLegacy ? "" : g(25),
    place: isLegacy ? "" : g(26),
    husbandName: isLegacy ? "" : g(27)
  };
  const explicit = String(obj.levelLabel || "").toUpperCase();
  const hasL1 = Boolean(obj.level1Year || obj.level1Roll || obj.level1Obtained);
  const hasL2 = Boolean(obj.level2Year || obj.level2Roll || obj.level2Obtained);
  obj.resolvedLevel = (explicit === "LEVEL-I" || explicit === "LEVEL-II" || explicit === "BOTH")
    ? explicit
    : (hasL1 && hasL2 ? "BOTH" : (hasL1 ? "LEVEL-I" : (hasL2 ? "LEVEL-II" : "")));
  obj.hasL1 = hasL1 || obj.resolvedLevel === "LEVEL-I" || obj.resolvedLevel === "BOTH";
  obj.hasL2 = hasL2 || obj.resolvedLevel === "LEVEL-II" || obj.resolvedLevel === "BOTH";
  return Object.values(obj).some((v) => typeof v === "string" && v.trim().length > 0) ? obj : null;
}

export function dobToWords(dob) {
  const parts = String(dob || "").trim().split(/[\/.\-]/).map((x) => parseInt(x, 10)).filter((n) => !Number.isNaN(n));
  if (parts.length < 3) return "";
  const [d, m, y] = parts[0] > 1900 ? [parts[2], parts[1], parts[0]] : [parts[0], parts[1], parts[2]];
  if (d < 1 || d > 31 || m < 1 || m > 12 || y < 1900 || y > 2100) return "";
  const ord = ["","FIRST","SECOND","THIRD","FOURTH","FIFTH","SIXTH","SEVENTH","EIGHTH","NINTH","TENTH","ELEVENTH","TWELFTH","THIRTEENTH","FOURTEENTH","FIFTEENTH","SIXTEENTH","SEVENTEENTH","EIGHTEENTH","NINETEENTH","TWENTIETH","TWENTY FIRST","TWENTY SECOND","TWENTY THIRD","TWENTY FOURTH","TWENTY FIFTH","TWENTY SIXTH","TWENTY SEVENTH","TWENTY EIGHTH","TWENTY NINTH","THIRTIETH","THIRTY FIRST"];
  const mon = ["","JANUARY","FEBRUARY","MARCH","APRIL","MAY","JUNE","JULY","AUGUST","SEPTEMBER","OCTOBER","NOVEMBER","DECEMBER"];
  const ones = ["","ONE","TWO","THREE","FOUR","FIVE","SIX","SEVEN","EIGHT","NINE","TEN","ELEVEN","TWELVE","THIRTEEN","FOURTEEN","FIFTEEN","SIXTEEN","SEVENTEEN","EIGHTEEN","NINETEEN"];
  const tens = ["","","TWENTY","THIRTY","FORTY","FIFTY","SIXTY","SEVENTY","EIGHTY","NINETY"];
  const under1000 = (n) => {
    let s = "";
    if (n >= 100) { s += ones[Math.floor(n / 100)] + " HUNDRED" + (n % 100 ? " " : ""); }
    const r = n % 100;
    if (r > 0 && r < 20) s += ones[r];
    else if (r >= 20) s += tens[Math.floor(r / 10)] + (r % 10 ? " " + ones[r % 10] : "");
    return s;
  };
  const yw = y >= 2000
    ? "TWO THOUSAND" + (y % 1000 ? " " + under1000(y % 1000) : "")
    : under1000(Math.floor(y / 100) * 100) + (y % 100 ? " " + under1000(y % 100) : "");
  return `${ord[d]} ${mon[m]} ${yw}`.trim();
}

export function renderTeacher10thTealMarksheet(teacher, q10) {
  const year = escapeHtml(q10?.year || "");
  const name = escapeHtml(String(teacher?.fullName || "").toUpperCase());
  const father = escapeHtml(String(teacher?.fatherName || "").toUpperCase());
  const roll = escapeHtml(q10?.rollNo || "");
  const dob = escapeHtml(teacher?.dob || "");
  const tot = escapeHtml(q10?.totalMarks || "");
  const obt = escapeHtml(q10?.obtainedMarks || "");
  const pct = escapeHtml(q10?.percentage ? (String(q10.percentage).endsWith("%") ? q10.percentage : `${q10.percentage}%`) : "");
  const res = escapeHtml(q10?.summary ? String(q10.summary).split("•")[0].trim() : "");
  return `
    <div style="overflow-x:auto;border:2px solid #0a6c89;border-radius:6px;background:#f1f7f9;padding:10px;color:#1a1a1a;font-family:system-ui,sans-serif;">
      <div style="min-width:660px;">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
          <div style="width:46px;height:46px;border-radius:50%;border:1.5px solid #0a6c89;background:#e3f0f4;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#0a6c89;font-weight:800;font-size:8px;flex-shrink:0;">BSER<br><span style="font-size:6px;">AJMER</span></div>
          <div style="flex:1;text-align:center;color:#0a6c89;">
            <div style="font-size:15px;font-weight:800;">माध्यमिक शिक्षा बोर्ड, राजस्थान</div>
            <div style="font-size:12px;font-weight:700;">Board of Secondary Education, Rajasthan</div>
            <div style="font-size:11px;font-weight:700;">माध्यमिक परीक्षा${year ? `, ${year}` : ""} • Secondary School Examination${year ? ` ${year}` : ""}</div>
            <div style="font-size:10.5px;font-weight:700;">अंक-तालिका / Mark Sheet</div>
          </div>
          <div style="width:145px;font-size:8.5px;color:#0a6c89;font-weight:700;">
            <div style="display:flex;align-items:center;gap:4px;margin-bottom:4px;"><span>क्रमांक / Serial No.</span><span style="flex:1;height:18px;border:1px solid #88b8c7;background:#fff;"></span></div>
            <div style="display:flex;align-items:center;gap:4px;"><span>पंजीयन सं. / Enrol.</span><span style="flex:1;height:18px;border:1px solid #88b8c7;background:#fff;"></span></div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:9.5px;margin-bottom:6px;">
          <thead><tr style="background:#0a6c89;color:#fff;">
            <th style="border:1px solid #0a6c89;padding:3px;">नामांक</th><th style="border:1px solid #0a6c89;padding:3px;">केन्द्र</th><th style="border:1px solid #0a6c89;padding:3px;">जिला</th>
            <th style="border:1px solid #0a6c89;padding:3px;">विद्यालय/अग्रे. अधि.</th><th style="border:1px solid #0a6c89;padding:3px;">जन्म दिनांक</th><th style="border:1px solid #0a6c89;padding:3px;">स्वयंपाठी/नियमित</th>
            <th style="border:1px solid #0a6c89;padding:3px;">परीक्षा श्रेणी</th><th style="border:1px solid #0a6c89;padding:3px;">संदर्भ संख्या</th>
          </tr></thead>
          <tbody><tr style="background:#fff;text-align:center;">
            <td style="border:1px solid #0a6c89;padding:4px;font-weight:800;">${roll}</td><td style="border:1px solid #0a6c89;padding:4px;"></td><td style="border:1px solid #0a6c89;padding:4px;"></td>
            <td style="border:1px solid #0a6c89;padding:4px;"></td><td style="border:1px solid #0a6c89;padding:4px;">${dob}</td><td style="border:1px solid #0a6c89;padding:4px;"></td>
            <td style="border:1px solid #0a6c89;padding:4px;"></td><td style="border:1px solid #0a6c89;padding:4px;"></td>
          </tr></tbody>
        </table>
        <div style="font-size:10px;font-weight:700;margin-bottom:6px;line-height:1.5;">
          परीक्षार्थी का नाम: ${name}<br>पिता का नाम: ${father}<br>माता का नाम:
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:9px;background:#fff;">
          <thead><tr style="background:#0a6c89;color:#fff;">
            <th style="border:1px solid #0a6c89;padding:3px;">हिन्दी 100/33</th><th style="border:1px solid #0a6c89;padding:3px;">अंग्रेजी 100/33</th><th style="border:1px solid #0a6c89;padding:3px;">विज्ञान 100/33</th>
            <th style="border:1px solid #0a6c89;padding:3px;">सामाजिक विज्ञान 100/33</th><th style="border:1px solid #0a6c89;padding:3px;">गणित 100/33</th><th style="border:1px solid #0a6c89;padding:3px;">तृतीय भाषा 100/33</th>
          </tr></thead>
          <tbody><tr style="height:26px;">
            <td style="border:1px solid #0a6c89;"></td><td style="border:1px solid #0a6c89;"></td><td style="border:1px solid #0a6c89;"></td>
            <td style="border:1px solid #0a6c89;"></td><td style="border:1px solid #0a6c89;"></td><td style="border:1px solid #0a6c89;"></td>
          </tr></tbody>
        </table>
        <table style="width:100%;border-collapse:collapse;font-size:9.5px;margin-top:5px;">
          <tr>
            <td style="border:1px solid #0a6c89;background:#e3f0f4;color:#0a6c89;font-weight:800;padding:4px;">कुल पूर्णांक: ${tot}</td>
            <td style="border:1px solid #0a6c89;background:#fff;font-weight:800;padding:4px;">कुल प्राप्तांक: ${obt} &nbsp; ${pct}</td>
            <td style="border:1px solid #0a6c89;background:#fff;color:#0a6c89;font-weight:800;padding:4px;">परिणाम: ${res}</td>
          </tr>
        </table>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:8px;font-size:9px;color:#0a6c89;font-weight:700;">
          <div>अजमेर / Ajmer<br>दिनांक / Date:</div><div>(विशेष विवरण हेतु कृ. पृ. उ.)</div><div>निदेशक (परीक्षा)</div>
        </div>
      </div>
    </div>
  `;
}

export function renderTeacher12thPinkMarksheet(teacher, q12) {
  const year = escapeHtml(q12?.year || "");
  const name = escapeHtml(String(teacher?.fullName || "").toUpperCase());
  const father = escapeHtml(String(teacher?.fatherName || "").toUpperCase());
  const stream = escapeHtml(q12?.stream || "");
  const roll = escapeHtml(q12?.rollNo || "");
  const tot = escapeHtml(q12?.totalMarks || "");
  const obt = escapeHtml(q12?.obtainedMarks || "");
  const pct = escapeHtml(q12?.percentage ? (String(q12.percentage).endsWith("%") ? q12.percentage : `${q12.percentage}%`) : "");
  const res = escapeHtml(q12?.summary ? String(q12.summary).split("•")[0].trim() : "");
  const subs = String(q12?.subjects || "").split(/[,;/]+/).map((x) => x.trim()).filter(Boolean);
  const subRows = (subs.length ? subs : ["", "", "", "", ""]).map((sb) => `
    <tr style="background:#fff;height:20px;">
      <td style="border:1px solid #af517a;padding:2px 5px;font-weight:600;">${escapeHtml(sb.toUpperCase())}</td>
      <td style="border:1px solid #af517a;"></td><td style="border:1px solid #af517a;"></td><td style="border:1px solid #af517a;"></td>
      <td style="border:1px solid #af517a;"></td><td style="border:1px solid #af517a;"></td><td style="border:1px solid #af517a;"></td>
      <td style="border:1px solid #af517a;"></td><td style="border:1px solid #af517a;"></td><td style="border:1px solid #af517a;"></td>
    </tr>`).join("");
  return `
    <div style="overflow-x:auto;border:2px solid #af517a;border-radius:6px;background:#fcf1f5;padding:10px;color:#1a1a1a;font-family:system-ui,sans-serif;">
      <div style="min-width:660px;">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
          <div style="width:46px;height:46px;border-radius:50%;border:1.5px solid #af517a;background:#f6dfe7;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#af517a;font-weight:800;font-size:8px;flex-shrink:0;">BSER<br><span style="font-size:6px;">AJMER</span></div>
          <div style="flex:1;text-align:center;color:#af517a;">
            <div style="font-size:15px;font-weight:800;">माध्यमिक शिक्षा बोर्ड, राजस्थान</div>
            <div style="font-size:12px;font-weight:700;">Board of Secondary Education, Rajasthan</div>
            <div style="font-size:11px;font-weight:700;">उच्च माध्यमिक परीक्षा${year ? ` ${year}` : ""} • Senior Secondary Examination${year ? ` ${year}` : ""}</div>
            <div style="font-size:10.5px;font-weight:700;">अंक-तालिका / Mark Sheet</div>
          </div>
          <div style="width:145px;font-size:8.5px;color:#af517a;font-weight:700;">
            <div style="display:flex;align-items:center;gap:4px;margin-bottom:4px;"><span>क्रमांक / Serial No.</span><span style="flex:1;height:18px;border:1px solid #d49bb3;background:#fff;"></span></div>
            <div style="display:flex;align-items:center;gap:4px;"><span>पंजीयन सं. / Enrol.</span><span style="flex:1;height:18px;border:1px solid #d49bb3;background:#fff;"></span></div>
          </div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:9.5px;margin-bottom:6px;">
          <thead><tr style="background:#af517a;color:#fff;">
            <th style="border:1px solid #af517a;padding:3px;">नामांक</th><th style="border:1px solid #af517a;padding:3px;">केन्द्र</th><th style="border:1px solid #af517a;padding:3px;">जिला</th>
            <th style="border:1px solid #af517a;padding:3px;">विद्यालय/अग्रे. अधि.</th><th style="border:1px solid #af517a;padding:3px;">स्वयंपाठी/नियमित</th>
            <th style="border:1px solid #af517a;padding:3px;">परीक्षा श्रेणी</th><th style="border:1px solid #af517a;padding:3px;">संदर्भ संख्या</th>
          </tr></thead>
          <tbody><tr style="background:#fff;text-align:center;">
            <td style="border:1px solid #af517a;padding:4px;font-weight:800;">${roll}</td><td style="border:1px solid #af517a;padding:4px;"></td><td style="border:1px solid #af517a;padding:4px;"></td>
            <td style="border:1px solid #af517a;padding:4px;"></td><td style="border:1px solid #af517a;padding:4px;"></td><td style="border:1px solid #af517a;padding:4px;"></td><td style="border:1px solid #af517a;padding:4px;"></td>
          </tr></tbody>
        </table>
        <div style="font-size:10px;font-weight:700;margin-bottom:6px;line-height:1.5;">
          परीक्षार्थी का नाम: ${name}<br>पिता का नाम: ${father}<br><span style="color:#af517a;">संकाय (Stream): ${stream}</span>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:8.5px;">
          <thead><tr style="background:#af517a;color:#fff;">
            <th style="border:1px solid #fff;padding:3px;">अनिवार्य/ऐच्छिक विषय</th>
            <th style="border:1px solid #fff;padding:3px;">सैद्धा.</th><th style="border:1px solid #fff;padding:3px;">सत्रांक</th><th style="border:1px solid #fff;padding:3px;">प्रायो.</th>
            <th style="border:1px solid #fff;padding:3px;">न्यूनतम</th>
            <th style="border:1px solid #fff;padding:3px;">प्राप्तांक I</th><th style="border:1px solid #fff;padding:3px;">II</th><th style="border:1px solid #fff;padding:3px;">सत्रांक</th><th style="border:1px solid #fff;padding:3px;">प्रायो.</th><th style="border:1px solid #fff;padding:3px;">योग</th>
          </tr></thead>
          <tbody>${subRows}</tbody>
        </table>
        <table style="width:100%;border-collapse:collapse;font-size:9.5px;margin-top:5px;">
          <tr>
            <td style="border:1px solid #af517a;background:#f6dfe7;color:#af517a;font-weight:800;padding:4px;">कुल पूर्णांक: ${tot}</td>
            <td style="border:1px solid #af517a;background:#fff;font-weight:800;padding:4px;">कुल प्राप्तांक: ${obt} &nbsp; ${pct}</td>
            <td style="border:1px solid #af517a;background:#fff;color:#af517a;font-weight:800;padding:4px;">परिणाम: ${res}</td>
          </tr>
        </table>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:8px;font-size:9px;color:#af517a;font-weight:700;">
          <div>अजमेर / Ajmer<br>दिनांक / Date:</div><div>(विशेष विवरण हेतु - कृ. पृ. उ.)</div><div>सहायक निदेशक (परीक्षा)</div>
        </div>
      </div>
    </div>
  `;
}

export function renderTeacherReetCertificate(teacher, reet, photoUrl = "") {
  if (!reet) return "";
  const yr = escapeHtml(reet.level1Year || reet.level2Year || "");
  const roll = escapeHtml([...new Set([reet.level1Roll, reet.level2Roll].filter(Boolean))].join(" / "));
  const name = escapeHtml(String(teacher?.fullName || "").toUpperCase());
  const father = escapeHtml(String(teacher?.fatherName || "").toUpperCase());
  const mother = escapeHtml(String(reet.motherName || "").toUpperCase());
  const husband = escapeHtml(String(reet.husbandName || teacher?.husbandName || "").toUpperCase());
  const dob = escapeHtml(teacher?.dob || "");
  const cat = escapeHtml(String(reet.category || teacher?.category || "").toUpperCase());
  const addr = escapeHtml(String(reet.address || teacher?.permanentAddress || teacher?.currentAddress || "").toUpperCase());
  const eligText = reet.resolvedLevel === "BOTH"
    ? "ELIGIBLE FOR BOTH LEVEL के लिये पात्र"
    : reet.resolvedLevel === "LEVEL-I"
      ? "ELIGIBLE FOR LEVEL-I (Class I to V) के लिये पात्र"
      : reet.resolvedLevel === "LEVEL-II"
        ? "ELIGIBLE FOR LEVEL-II (Class VI to VIII) के लिये पात्र"
        : "ELIGIBLE FOR — के लिये पात्र";

  return `
    <div style="border:3px solid #7b1e26;border-radius:6px;background:#faf2df;padding:5px;color:#1a1a1a;font-family:Georgia,serif;">
      <div style="border:1px solid #b5893d;border-radius:4px;padding:12px;">
        <div style="display:flex;align-items:flex-start;gap:8px;margin-bottom:6px;">
          <div style="width:44px;height:44px;border-radius:50%;border:1.5px solid #7b1e26;background:rgba(181,137,61,0.16);display:flex;flex-direction:column;align-items:center;justify-content:center;color:#7b1e26;font-weight:800;font-size:8px;flex-shrink:0;">BSER<br><span style="font-size:6px;">AJMER</span></div>
          <div style="flex:1;text-align:center;color:#7b1e26;">
            <div style="font-size:14px;font-weight:800;">माध्यमिक शिक्षा बोर्ड, राजस्थान, अजमेर</div>
            <div style="font-size:10.5px;font-weight:700;">Board of Secondary Education, Rajasthan, Ajmer</div>
            <div style="font-size:11px;font-weight:700;margin-top:2px;">राजस्थान अध्यापक पात्रता परीक्षा (REET)${yr ? ` - ${yr}` : ""}</div>
            <div style="font-size:9.5px;font-weight:600;">Rajasthan Eligibility Examination for Teachers (REET)${yr ? ` - ${yr}` : ""}</div>
            <div style="font-size:12.5px;font-weight:800;margin-top:2px;">पात्रता - प्रमाणपत्र • ELIGIBILITY CERTIFICATE</div>
          </div>
          <div style="width:52px;height:62px;border:1px solid #7b1e26;background:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;">
            ${photoUrl ? `<img src="${escapeHtml(photoUrl)}" alt="Photo" style="width:100%;height:100%;object-fit:cover;" />` : `<span style="font-size:7px;color:#999;">Photo</span>`}
          </div>
        </div>
        <div style="font-size:11px;font-weight:800;color:#7b1e26;margin-bottom:5px;">क्रमांक / Serial No. : ${escapeHtml(reet.serialNo)}</div>
        <div style="overflow-x:auto;">
          <table style="width:100%;min-width:520px;border-collapse:collapse;font-size:9px;margin-bottom:7px;">
            <thead><tr style="background:rgba(181,137,61,0.2);color:#7b1e26;">
              <th style="border:1px solid #7b1e26;padding:3px;">पंजीयन संख्या<br>Reg. No.</th><th style="border:1px solid #7b1e26;padding:3px;">नामांक<br>Roll No.</th>
              <th style="border:1px solid #7b1e26;padding:3px;">स्तर<br>Level</th><th style="border:1px solid #7b1e26;padding:3px;">श्रेणी<br>Category</th>
              <th style="border:1px solid #7b1e26;padding:3px;">उप-श्रेणी<br>Sub-Category</th><th style="border:1px solid #7b1e26;padding:3px;">संदर्भ संख्या<br>Ref.No.</th>
            </tr></thead>
            <tbody><tr style="background:rgba(255,255,255,0.68);text-align:center;font-weight:700;">
              <td style="border:1px solid #7b1e26;padding:4px;">${escapeHtml(reet.registrationNo)}</td><td style="border:1px solid #7b1e26;padding:4px;">${roll}</td>
              <td style="border:1px solid #7b1e26;padding:4px;color:#7b1e26;font-weight:800;">${escapeHtml(reet.resolvedLevel)}</td><td style="border:1px solid #7b1e26;padding:4px;">${cat}</td>
              <td style="border:1px solid #7b1e26;padding:4px;">${escapeHtml(reet.subCategory)}</td><td style="border:1px solid #7b1e26;padding:4px;">${escapeHtml(reet.refNo)}</td>
            </tr></tbody>
          </table>
        </div>
        <div style="font-size:10px;line-height:1.55;margin-bottom:7px;">
          यह प्रमाणित किया जाता है कि / It is certified that <strong>${name}</strong><br>
          पुत्र/पुत्री Son/Daughter of <strong>${father}</strong> (Father पिता)${mother ? ` • <strong>${mother}</strong> (Mother माता)` : ""}<br>
          पत्नी/विधवा Wife/Widow of <strong>${husband}</strong> (Husband पति)<br>
          जन्म दिनांक Date of Birth: <strong>${dob}</strong><br>
          पता Address: <strong>${addr}</strong><br>
          जिला District: <strong>${escapeHtml(String(reet.district || "").toUpperCase())}</strong> &nbsp;&nbsp; राज्य State: <strong>${escapeHtml(String(reet.state || "").toUpperCase())}</strong><br>
          <span style="color:#7b1e26;">ने दिनांक <strong>${escapeHtml(reet.examDate)}</strong> को आयोजित राजस्थान अध्यापक पात्रता परीक्षा (REET) ${yr} निम्नानुसार उत्तीर्ण की है :</span>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:9.5px;margin-bottom:7px;">
          <thead><tr style="background:rgba(181,137,61,0.22);color:#7b1e26;">
            <th style="border:1px solid #7b1e26;padding:4px;text-align:left;">परीक्षा का स्तर / Level of Examination</th>
            <th style="border:1px solid #7b1e26;padding:4px;">पूर्णांक / Max</th><th style="border:1px solid #7b1e26;padding:4px;">प्राप्तांक / Obt.</th><th style="border:1px solid #7b1e26;padding:4px;">प्रतिशत / %</th>
          </tr></thead>
          <tbody>
            ${reet.hasL1 ? `<tr style="background:rgba(255,255,255,0.68);"><td style="border:1px solid #7b1e26;padding:4px;">स्तर-प्रथम (कक्षा I से V) Level - I (Class I to V)</td><td style="border:1px solid #7b1e26;text-align:center;font-weight:700;">${escapeHtml(reet.level1Total)}</td><td style="border:1px solid #7b1e26;text-align:center;font-weight:700;">${escapeHtml(reet.level1Obtained)}</td><td style="border:1px solid #7b1e26;text-align:center;font-weight:700;">${escapeHtml(reet.level1Percent)}</td></tr>` : ""}
            ${reet.hasL2 ? `<tr style="background:rgba(255,255,255,0.68);"><td style="border:1px solid #7b1e26;padding:4px;">स्तर-द्वितीय (कक्षा VI से VIII) Level - II (Class VI to VIII)</td><td style="border:1px solid #7b1e26;text-align:center;font-weight:700;">${escapeHtml(reet.level2Total)}</td><td style="border:1px solid #7b1e26;text-align:center;font-weight:700;">${escapeHtml(reet.level2Obtained)}</td><td style="border:1px solid #7b1e26;text-align:center;font-weight:700;">${escapeHtml(reet.level2Percent)}</td></tr>` : ""}
          </tbody>
        </table>
        <div style="border:1px solid #7b1e26;margin-bottom:7px;">
          <div style="background:rgba(181,137,61,0.16);text-align:center;font-weight:800;font-size:9.5px;color:#7b1e26;padding:3px;">${eligText}</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));background:rgba(255,255,255,0.68);font-size:8.5px;font-weight:700;text-align:center;">
            <div style="border-top:1px solid #7b1e26;border-right:1px solid #7b1e26;padding:4px;">LANG-I: ${escapeHtml(String(reet.lang1 || "").toUpperCase())}</div>
            <div style="border-top:1px solid #7b1e26;border-right:1px solid #7b1e26;padding:4px;">LANG-II: ${escapeHtml(String(reet.lang2 || "").toUpperCase())}</div>
            <div style="border-top:1px solid #7b1e26;border-right:1px solid #7b1e26;padding:4px;">SPECIALIZATION: ${escapeHtml(String(reet.areaSpecialization || "").toUpperCase())}</div>
            <div style="border-top:1px solid #7b1e26;padding:4px;">MEDIUM: ${escapeHtml(String(reet.medium || "").toUpperCase())}</div>
          </div>
        </div>
        <div style="font-size:8px;color:#7b1e26;line-height:1.45;margin-bottom:8px;">
          1. This eligibility certificate is valid for life time from the date of issuance.<br>
          2. Issued on the basis of self declaration and information furnished by the candidate.<br>
          3. Qualifying the REET will not confer any right for recruitment/employment as it is only an eligibility certificate.
        </div>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;font-size:9px;color:#7b1e26;font-weight:700;">
          <div>स्थान Place: ${escapeHtml(reet.place || "अजमेर Ajmer")}<br>जारी दिनांक Date of Issue: ${escapeHtml(reet.issueDate)}</div>
          <div style="text-align:center;">समन्वयक, रा.अ.पा. परीक्षा<br>एवं सचिव मा.शि.बोर्ड, राजस्थान</div>
        </div>
      </div>
    </div>
  `;
}

export function renderStudentClass10MaroonCertificate(student, boardRec, photoUrl = "") {
  const year = escapeHtml(boardRec?.examYear || (String(boardRec?.sessionName || "").match(/(\d{4})$/) || [])[1] || "");
  const roll = escapeHtml(boardRec?.rollNo || "");
  const name = escapeHtml(String(boardRec?.studentName || student?.fullName || "").toUpperCase());
  const mother = escapeHtml(String(boardRec?.motherName || student?.motherName || "").toUpperCase());
  const father = escapeHtml(String(boardRec?.fatherName || student?.fatherName || "").toUpperCase());
  const dob = String(boardRec?.dob || student?.dob || "").trim();
  const dobW = escapeHtml(dobToWords(dob));
  const schoolLine = escapeHtml([boardRec?.schoolCode ? `(${boardRec.schoolCode})` : "", String(boardRec?.schoolName || "").toUpperCase()].filter(Boolean).join(" "));
  const centre = escapeHtml(boardRec?.centreCode || "");
  const district = escapeHtml(String(boardRec?.districtCode || "").toUpperCase());
  const cat = escapeHtml(String(boardRec?.category || "").toUpperCase());
  const maxM = Number(boardRec?.maxMarks || 0) > 0 ? escapeHtml(String(boardRec.maxMarks)) : "";
  const obtM = Number(boardRec?.obtainedMarks || 0) > 0 ? escapeHtml(String(boardRec.obtainedMarks)) : "";
  const pct = escapeHtml(boardRec?.percentageText || (Number(boardRec?.percentage || 0) > 0 ? `${Number(boardRec.percentage).toFixed(2)}%` : ""));
  const res = escapeHtml([...new Set([boardRec?.division, boardRec?.resultStatus].map((x) => String(x || "").trim()).filter(Boolean))].join(" • "));
  return `
    <div style="border:3px solid #6b2822;border-radius:6px;background:#f6ecea;padding:5px;color:#1a1a1a;font-family:Georgia,serif;margin-top:8px;">
      <div style="border:1px solid #8a3d34;border-radius:4px;padding:10px;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;">
          <div style="width:62px;font-size:10px;font-weight:800;"></div>
          <div style="flex:1;text-align:center;color:#6b2822;">
            <div style="font-size:15px;font-weight:800;">माध्यमिक शिक्षा बोर्ड, राजस्थान</div>
            <div style="font-size:11px;font-weight:700;">Board of Secondary Education, Rajasthan</div>
            <div style="width:42px;height:42px;margin:4px auto;border-radius:50%;border:1.5px solid #6b2822;background:#ecd8d5;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:7.5px;font-weight:800;">BSER<br><span style="font-size:5.5px;">AJMER</span></div>
            <div style="font-size:12.5px;font-weight:800;">प्रमाण-पत्र अंकतालिका सहित • Certificate with Mark-Sheet</div>
            <div style="font-size:11.5px;font-weight:700;">माध्यमिक परीक्षा${year ? ` - ${year}` : ""} • Secondary Examination${year ? ` - ${year}` : ""}</div>
          </div>
          <div style="width:52px;height:62px;border:1px solid #6b2822;background:#fff;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;">
            ${photoUrl ? `<img src="${escapeHtml(photoUrl)}" alt="Photo" style="width:100%;height:100%;object-fit:cover;" />` : `<span style="font-size:7px;color:#999;">Photo</span>`}
          </div>
        </div>
        <div style="overflow-x:auto;margin-top:6px;">
          <table style="width:100%;min-width:500px;border-collapse:collapse;font-size:9px;">
            <thead><tr style="background:#6b2822;color:#fff;">
              <th style="border:1px solid #fff;padding:3px;">नामांक<br>Roll No.</th><th style="border:1px solid #fff;padding:3px;">केन्द्र<br>Centre</th>
              <th style="border:1px solid #fff;padding:3px;">जिला<br>District</th><th style="border:1px solid #fff;padding:3px;">नियमित/स्वयंपाठी</th>
              <th style="border:1px solid #fff;padding:3px;">श्रेणी<br>Category</th><th style="border:1px solid #fff;padding:3px;">संदर्भ संख्या<br>Ref. No.</th>
            </tr></thead>
            <tbody><tr style="background:#ecd8d5;text-align:center;font-weight:800;">
              <td style="border:1px solid #6b2822;padding:4px;">${roll}</td><td style="border:1px solid #6b2822;padding:4px;">${centre}</td>
              <td style="border:1px solid #6b2822;padding:4px;">${district}</td><td style="border:1px solid #6b2822;padding:4px;"></td>
              <td style="border:1px solid #6b2822;padding:4px;">${cat}</td><td style="border:1px solid #6b2822;padding:4px;"></td>
            </tr></tbody>
          </table>
        </div>
        <div style="font-size:9.8px;line-height:1.5;margin:7px 0;">
          प्रमाणित किया जाता है कि / This is to certify that <strong>${name}</strong><br>
          माता का नाम / Mother's Name: <strong>${mother}</strong> • पिता का नाम / Father's Name: <strong>${father}</strong><br>
          जन्म दिनांक / Date of Birth: <strong>${escapeHtml(dob)}</strong>${dobW ? ` (${dobW})` : ""}<br>
          <span style="color:#6b2822;">ने माह मार्च ${year} में आयोजित माध्यमिक परीक्षा ${schoolLine} से प्रविष्ट होकर निम्नांकित विषयों में दर्शाये गये अंको सहित उत्तीर्ण की :</span>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:9.2px;">
          <tr>
            <td style="border:1px solid #6b2822;background:#ecd8d5;color:#6b2822;font-weight:800;padding:4px;">कुल पूर्णांक: ${maxM}</td>
            <td style="border:1px solid #6b2822;background:#fff;font-weight:800;padding:4px;">कुल प्राप्तांक: ${obtM} &nbsp; ${pct}</td>
            <td style="border:1px solid #6b2822;background:#fff;color:#6b2822;font-weight:800;padding:4px;">परिणाम: ${res}</td>
          </tr>
        </table>
        <div style="display:flex;justify-content:space-between;align-items:flex-end;margin-top:8px;font-size:8.8px;color:#6b2822;font-weight:700;">
          <div>अजमेर / AJMER<br>दिनांक / DATE: ${escapeHtml(String(boardRec?.resultVerifiedDateTime || "").split(" ")[0])}</div>
          <div style="font-style:italic;font-weight:400;">(विशेष विवरण हेतु कृपया पृष्ठ उलटिए)</div>
          <div>सचिव / Secretary</div>
        </div>
      </div>
    </div>
  `;
}
