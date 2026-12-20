// Pure JS, offline, zero-DB-change English -> Hindi (Devanagari) phonetic transliterator
// Mirrors Android HindiNameTransliterator.kt including trailing 'i' -> big 'ी'/'ई' rule.

const DEVANAGARI_RE = /[\u0900-\u097F]/;
const LATIN_RE = /[A-Za-z]/;
const SALUTATION_PREFIXES = ["श्रीमती ", "स्वर्गीय ", "सुश्री ", "श्री ", "स्व. ", "स्व.", "कु. ", "कु."];

const EXACT_WORD_DICT = {
  aakash: "आकाश", akash: "आकाश", aaryan: "आर्यन", aryan: "आर्यन", aariyan: "आरियन",
  aayush: "आयुष", ayush: "आयुष", abhishek: "अभिषेक", abhinandan: "अभिनंदन", aditya: "आदित्य",
  ajay: "अजय", ajit: "अजीत", amit: "अमित", anand: "आनंद", anil: "अनिल", anita: "अनीता",
  anjali: "अंजली", ankit: "अंकित", ankita: "अंकिता", anushka: "अनुष्का", arjun: "अर्जुन",
  arvind: "अरविंद", asha: "आशा", ashish: "आशीष", ashok: "अशोक", ashvin: "अश्विन", ashwin: "अश्विन",
  bablu: "बबलू", babu: "बाबू", babulal: "बाबूलाल", badri: "बद्री", bajrang: "बजरंग",
  baldev: "बलदेव", bhagwan: "भगवान", bhanwar: "भंवर", bhanwarlal: "भंवरलाल", bharat: "भारत",
  bhavesh: "भावेश", bhawani: "भवानी", bhim: "भीम", bhola: "भोला", bhupendra: "भूपेंद्र", bhuri: "भूरी",
  chanda: "चंदा", chandra: "चंद्र", chandraprakash: "चंद्रप्रकाश", chatra: "छतरा", chetan: "चेतन",
  choutha: "चौथा", dalpat: "दलपत", deepak: "दीपक", dev: "देव", devendra: "देवेंद्र", devi: "देवी",
  dhanna: "धन्ना", dharam: "धरम", dharmendra: "धर्मेंद्र", dinesh: "दिनेश", divya: "दिव्या", durga: "दुर्गा",
  gajendra: "गजेंद्र", ganesh: "गणेश", ganga: "गंगा", gaurav: "गौरव", geeta: "गीता", gita: "गीता",
  gopal: "गोपाल", govind: "गोविंद", gulab: "गुलाब", hanuman: "हनुमान", hansa: "हंसा", hari: "हरी",
  harish: "हरीश", hema: "हेमा", hemant: "हेमंत", himanshu: "हिमांशु", indra: "इंद्रा", ishwar: "ईश्वर",
  jagdish: "जगदीश", jai: "जय", jaipal: "जयपाल", jaswant: "जसवंत", jetha: "जेठा", jhini: "झीनी",
  jitendra: "जितेंद्र", jyoti: "ज्योति", kailash: "कैलाश", kamla: "कमला", kamlesh: "कमलेश",
  kanhaiya: "कन्हैया", kapil: "कपिल", karan: "करण", kavita: "कविता", keshar: "केशर", keshav: "केशव",
  khem: "खेम", kiran: "किरण", kishan: "किशन", kishore: "किशोर", komal: "कोमल", krishna: "कृष्ण",
  kuldeep: "कुलदीप", kumar: "कुमार", kumari: "कुमारी", lakhan: "लखन", lakshman: "लक्ष्मण",
  laxman: "लक्ष्मण", laxmi: "लक्ष्मी", lokesh: "लोकेश", madan: "मदन", madhu: "मधु", mahendra: "महेंद्र",
  mahesh: "महेश", mamta: "ममता", manish: "मनीष", manisha: "मनीषा", manju: "मंजू", manoj: "मनोज",
  maya: "माया", meera: "मीरा", mohan: "मोहन", monika: "मोनिका", mukesh: "मुकेश", mool: "मूल",
  narayan: "नारायण", naresh: "नरेश", naringa: "नरिंगा", naveen: "नवीन", neetu: "नीतू", neha: "नेहा",
  nikita: "निकिता", nirmala: "निर्मला", nitin: "नितिन", om: "ओम", omprakash: "ओमप्रकाश",
  pankaj: "पंकज", pankhu: "पंखू", parvati: "पार्वती", pawan: "पवन", pinki: "पिंकी", pinky: "पिंकी",
  pooja: "पूजा", puja: "पूजा", pradeep: "प्रदीप", prakash: "प्रकाश", pramod: "प्रमोद", prashant: "प्रशांत",
  pravin: "प्रवीण", praveen: "प्रवीण", prem: "प्रेम", priya: "प्रिया", priyanka: "प्रियंका", pushpa: "पुष्पा",
  radha: "राधा", raghav: "राघव", rahul: "राहुल", raj: "राज", raja: "राजा", rajan: "राजन",
  rajendra: "राजेंद्र", rajesh: "राजेश", rajkumar: "राजकुमार", rakesh: "राकेश", ram: "राम", ramesh: "रमेश",
  ramkishan: "रामकिशन", ramlal: "रामलाल", ramniwas: "रामनिवास", ramnivas: "रामनिवास", ramprasad: "रामप्रसाद",
  rani: "रानी", ratan: "रतन", ravi: "रवी", ravindra: "रविंद्र", rekha: "रेखा", renu: "रेणू",
  rinku: "रिंकू", ritu: "ऋतु", rohit: "रोहित", rupa: "रूपा", roopa: "रूपा", sachin: "सचिन",
  sagar: "सागर", sandeep: "संदीप", sangeeta: "संगीता", sanjay: "संजय", santosh: "संतोष", sarita: "सरिता",
  saroj: "सरोज", satish: "सतीश", satyanarayan: "सत्यनारायण", savita: "सविता", seema: "सीमा", shankar: "शंकर",
  shanti: "शांती", sharda: "शारदा", shashi: "शशी", sheela: "शीला", shiv: "शिव", shivam: "शिवम",
  shyam: "श्याम", sita: "सीता", sneha: "स्नेहा", sohan: "सोहन", sonali: "सोनाली", soniya: "सोनिया",
  sonu: "सोनू", subhash: "सुभाष", sudha: "सुधा", sujata: "सुजाता", sukhdev: "सुखदेव", suman: "सुमन",
  sumit: "सुमित", sunil: "सुनील", sunita: "सुनीता", suraj: "सूरज", surendra: "सुरेंद्र", suresh: "सुरेश",
  sushila: "सुशीला", sushma: "सुषमा", swati: "स्वाती", tarun: "तरुण", teja: "तेजा", tejpal: "तेजपाल",
  tikam: "टीकम", tulsiram: "तुलसीराम", uday: "उदय", uma: "उमा", umesh: "उमेश", usha: "उषा",
  vaga: "वागा", vandana: "वंदना", varsha: "वर्षा", ved: "वेद", vijay: "विजय", vikas: "विकास",
  vikram: "विक्रम", vimla: "विमला", vinod: "विनोद", vipin: "विपिन", vishal: "विशाल", vishnu: "विष्णु",
  vivek: "विवेक", yogesh: "योगेश",
  agarwal: "अग्रवाल", agrawal: "अग्रवाल", ahir: "अहीर", bairwa: "बैरवा", bhati: "भाटी",
  bishnoi: "बिश्नोई", vishnoi: "विश्नोई", bohra: "बोहरा", chaudhary: "चौधरी", choudhary: "चौधरी",
  chowdhury: "चौधरी", chouhan: "चौहान", chauhan: "चौहान", darji: "दर्जी", devasi: "देवासी", dewasi: "देवासी",
  dhakad: "धाकड़", gahlot: "गहलोत", gehlot: "गहलोत", garg: "गर्ग", goyal: "गोयल", gupta: "गुप्ता",
  gurjar: "गुर्जर", jain: "जैन", jangid: "जांगिड़", jat: "जाट", joshi: "जोशी", kalbi: "कलबी",
  khandelwal: "खंडेलवाल", khatri: "खत्री", kumawat: "कुमावत", kumhar: "कुम्हार", lal: "लाल", lohar: "लोहार",
  maheshwari: "माहेश्वरी", mali: "माली", meena: "मीणा", meghwal: "मेघवाल", mishra: "मिश्रा", nagar: "नागर",
  nai: "नाई", nath: "नाथ", paliwal: "पालीवाल", pandey: "पांडेय", panwar: "पंवार", pareek: "पारीक",
  parmar: "परमार", patel: "पटेल", pathan: "पठान", prajapat: "प्रजापत", prajapati: "प्रजापती",
  purohit: "पुरोहित", raika: "राइका", rajput: "राजपूत", rathore: "राठौड़", rawat: "रावत", saini: "सैनी",
  sen: "सेन", seth: "सेठ", sharma: "शर्मा", shekhawat: "शेखावत", shukla: "शुक्ला", singh: "सिंह",
  sisodia: "सिसोदिया", solanki: "सोलंकी", soni: "सोनी", suthar: "सुथार", swami: "स्वामी", tailor: "टेलर",
  tak: "टाक", thakur: "ठाकुर", tiwari: "तिवारी", trivedi: "त्रिवेदी", vaishnav: "वैष्णव", verma: "वर्मा",
  vyas: "व्यास", yadav: "यादव", rao: "राव", khan: "खान", ali: "अली", sheikh: "शेख", khatun: "खातून",
  banu: "बानो", bano: "बानो", begum: "बेगम", sain: "सैन", banjara: "बंजारा", bhil: "भील",
  garasia: "गरासिया", koli: "कोली", regra: "रेगर", regar: "रेगर", saran: "सारण", beniwal: "बेनीवाल",
  godara: "गोदारा", poonia: "पूनिया", sihag: "सिहाग", jakhar: "जाखड़", kaswan: "कस्वां", delu: "डेलू",
  chahar: "चाहर", dudi: "डूडी", burdak: "बुरड़क", khokhar: "खोखर", sindhi: "सिंधी", lohia: "लोहिया",
  baid: "बैद", giri: "गिरी", bharti: "भारती", goswami: "गोस्वामी", upadhyay: "उपाध्याय", dubey: "दुबे",
  ojha: "ओझा", dave: "दवे", mehta: "मेहता", shah: "शाह", desai: "देसाई", chawla: "चावला",
  arora: "अरोड़ा", bhatia: "भाटिया", malhotra: "मल्होत्रा", kapoor: "कपूर", khanna: "खन्ना",
  saxena: "सक्सेना", srivastava: "श्रीवास्तव", shrivastava: "श्रीवास्तव", maurya: "मौर्य",
  kushwaha: "कुशवाहा", pal: "पाल", das: "दास", prasad: "प्रसाद", ramdev: "रामदेव", bishan: "बिशन"
};

const CONSONANTS = [
  ["chh", "छ"], ["shh", "ष"], ["ksh", "क्ष"], ["kh", "ख"], ["gh", "घ"],
  ["ch", "च"], ["jh", "झ"], ["th", "थ"], ["dh", "ध"], ["ph", "फ"], ["bh", "भ"],
  ["sh", "श"], ["ng", "ङ"],
  ["k", "क"], ["g", "ग"], ["c", "क"], ["j", "ज"], ["t", "त"], ["d", "द"],
  ["n", "न"], ["p", "प"], ["f", "फ"], ["b", "ब"], ["m", "म"], ["y", "य"],
  ["r", "र"], ["l", "ल"], ["v", "व"], ["w", "व"], ["s", "स"], ["h", "ह"],
  ["z", "ज़"], ["q", "क"], ["x", "क्स"]
];

const INDEPENDENT_VOWELS = [
  ["aa", "आ"], ["ee", "ई"], ["oo", "ऊ"], ["ai", "ऐ"], ["au", "औ"], ["ou", "औ"], ["ei", "ऐ"],
  ["a", "अ"], ["i", "इ"], ["u", "उ"], ["e", "ए"], ["o", "ओ"]
];

const MATRAS = [
  ["aa", "ा"], ["ee", "ी"], ["oo", "ू"], ["ai", "ै"], ["au", "ौ"], ["ou", "ौ"], ["ei", "ै"],
  ["a", ""], ["i", "ि"], ["u", "ु"], ["e", "े"], ["o", "ो"]
];

const LETTER_NAMES = {
  a: "ए", b: "बी", c: "सी", d: "डी", e: "ई", f: "एफ", g: "जी", h: "एच", i: "आई",
  j: "जे", k: "के", l: "एल", m: "एम", n: "एन", o: "ओ", p: "पी", q: "क्यू", r: "आर",
  s: "एस", t: "टी", u: "यू", v: "वी", w: "डब्ल्यू", x: "एक्स", y: "वाई", z: "जेड"
};

const ANUSVARA_FOLLOWERS = new Set(["k", "g", "c", "j", "t", "d", "p", "b"]);

function transliterateWord(rawWord) {
  const trimmed = String(rawWord || "").trim();
  if (trimmed.includes(".")) {
    const parts = trimmed.split(".");
    const nonBlank = parts.filter((s) => s.trim().length > 0);
    if (nonBlank.length > 0 && nonBlank.every((s) => s.length === 1 && /[A-Za-z]/.test(s))) {
      return parts.map((seg) => LETTER_NAMES[seg.toLowerCase()] || seg).join(".");
    }
  }
  const cleanLower = trimmed.toLowerCase().replace(/[^a-z]/g, "");
  if (!cleanLower) return rawWord;
  if (EXACT_WORD_DICT[cleanLower]) return EXACT_WORD_DICT[cleanLower];

  let out = "";
  let i = 0;
  const len = cleanLower.length;
  while (i < len) {
    if (cleanLower.startsWith("gya", i)) {
      out += "ज्ञा";
      i += 3;
      continue;
    }
    const vMatch = INDEPENDENT_VOWELS.find(([k]) => cleanLower.startsWith(k, i));
    if (vMatch) {
      out += (vMatch[0] === "i" && i + 1 === len) ? "ई" : vMatch[1];
      i += vMatch[0].length;
      continue;
    }
    const cMatch = CONSONANTS.find(([k]) => cleanLower.startsWith(k, i));
    if (cMatch) {
      const [ck, cons] = cMatch;
      i += ck.length;
      const mMatch = MATRAS.find(([k]) => cleanLower.startsWith(k, i));
      if (mMatch) {
        const [mk, mv] = mMatch;
        let matra = mv;
        if (mk === "a" && i + 1 === len && len > 2) matra = "ा";
        else if (mk === "i" && i + 1 === len) matra = "ी";
        out += cons + matra;
        i += mk.length;
      } else {
        const nextIsCons = i < len && CONSONANTS.some(([k]) => cleanLower.startsWith(k, i));
        if (nextIsCons) {
          const isNasal = ck === "n" || ck === "m";
          if (isNasal && ANUSVARA_FOLLOWERS.has(cleanLower[i])) {
            out += "ं";
          } else if (isNasal) {
            out += cons;
          } else {
            out += cons + "्";
          }
        } else {
          out += cons;
        }
      }
      continue;
    }
    i++;
  }
  return out || rawWord;
}

export function getHindiNameSubtitle(rawText) {
  const trimmed = String(rawText || "").trim();
  if (!trimmed) return "";
  let core = trimmed;
  const bIdx = core.indexOf(" [");
  if (bIdx > 0) core = core.slice(0, bIdx).trim();
  const pIdx = core.indexOf(" (");
  if (pIdx > 0) core = core.slice(0, pIdx).trim();

  let prefix = "";
  for (const sal of SALUTATION_PREFIXES) {
    if (core.startsWith(sal)) {
      prefix = sal;
      core = core.slice(sal.length).trim();
      break;
    }
  }
  if (!core || !LATIN_RE.test(core) || DEVANAGARI_RE.test(core)) return "";
  const converted = core.split(/\s+/).map(transliterateWord).join(" ").trim();
  if (!converted || !DEVANAGARI_RE.test(converted)) return "";
  return `${prefix}${converted}`.trim();
}
