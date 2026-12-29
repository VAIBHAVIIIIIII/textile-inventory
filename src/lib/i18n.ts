/**
 * Every word on the screens in English, Hindi and Marathi. Staff choose a language and each page
 * loads fully in it; codes, numbers and names stay as they are.
 *
 * Words are looked up by short keys (below) or by their English text (TEXT in i18n-text.ts), with
 * {name} placeholders for values. Anything missing falls back to English, so a new English line
 * still shows while its translation is added.
 */
import { TEXT } from "./i18n-text";
import { COPY_EN, COPY_LOCAL } from "./i18n-copy";

export type Lang = "en" | "hi" | "mr";
export const LANGS: { key: Lang; label: string; short: string }[] = [
  { key: "en", label: "English", short: "EN" },
  { key: "hi", label: "हिंदी", short: "हिं" },
  { key: "mr", label: "मराठी", short: "मरा" },
];

const dict = {
  home: { en: "Home", hi: "होम", mr: "होम" },
  scan: { en: "Scan", hi: "स्कैन", mr: "स्कॅन" },
  scanAnything: { en: "Scan any label", hi: "कोई भी लेबल स्कैन करें", mr: "कोणतेही लेबल स्कॅन करा" },
  scanHint: { en: "Scan, or type the code here", hi: "स्कैनर चलाएँ, या कोड लिखकर Enter दबाएँ", mr: "स्कॅनर वापरा, किंवा कोड टाइप करून Enter दाबा" },
  camera: { en: "Camera", hi: "कैमरा", mr: "कॅमेरा" },
  inward: { en: "New rolls", hi: "नए रोल", mr: "नवीन रोल" },
  inwardSub: { en: "Roll came in", hi: "माल आया", mr: "माल आला" },
  putAway: { en: "Put in rack", hi: "रैक में रखें", mr: "रॅकमध्ये ठेवा" },
  putAwaySub: { en: "Roll, then location", hi: "पहले रैक, फिर रोल", mr: "आधी रॅक, मग रोल" },
  takeOut: { en: "Take out", hi: "बाहर निकालें", mr: "बाहेर काढा" },
  takeOutSub: { en: "Take out, then cut or move", hi: "निकालें, फिर काटें या जगह बदलें", mr: "काढा, मग कापा किंवा जागा बदला" },
  cut: { en: "Cut", hi: "कटिंग", mr: "कटिंग" },
  cutSub: { en: "Make a piece", hi: "पीस बनाएँ", mr: "पीस बनवा" },
  send: { en: "Send", hi: "भेजें", mr: "पाठवा" },
  sendSub: { en: "Retail, online, godown, sample", hi: "डिस्पैच, ऑनलाइन, सैंपल", mr: "डिस्पॅच, ऑनलाइन, सॅम्पल" },
  returnPiece: { en: "Return", hi: "वापसी", mr: "परत आले" },
  returnSub: { en: "Piece came back", hi: "माल वापस आया", mr: "माल परत आला" },
  move: { en: "Move", hi: "जगह बदलें", mr: "जागा बदला" },
  moveSub: { en: "To another rack", hi: "दूसरी रैक में", mr: "दुसऱ्या रॅकमध्ये" },
  find: { en: "Find stock", hi: "स्टॉक देखें", mr: "स्टॉक पहा" },
  racks: { en: "Racks", hi: "रैक", mr: "रॅक" },
  today: { en: "Today", hi: "आज", mr: "आज" },
  todaySub: { en: "Daily report", hi: "रोज़ की रिपोर्ट", mr: "रोजचा अहवाल" },
  labels: { en: "Labels", hi: "लेबल", mr: "लेबल" },
  settings: { en: "Settings", hi: "सेटिंग", mr: "सेटिंग" },
  signOut: { en: "Sign out", hi: "लॉग आउट", mr: "लॉग आउट" },
  history: { en: "Full history", hi: "पूरी कुंडली", mr: "पूर्ण कुंडली" },
  printLabel: { en: "Print label", hi: "लेबल छापें", mr: "लेबल छापा" },
  print: { en: "Print", hi: "छापें", mr: "छापा" },
  confirm: { en: "Confirm", hi: "पक्का करें", mr: "पक्के करा" },
  cancel: { en: "Cancel", hi: "रद्द करें", mr: "रद्द करा" },
  next: { en: "Next", hi: "आगे", mr: "पुढे" },
  back: { en: "Back", hi: "पीछे", mr: "मागे" },
  done: { en: "Done", hi: "हो गया", mr: "झाले" },
  startAgain: { en: "Start again", hi: "फिर से शुरू", mr: "पुन्हा सुरू" },
  stepRack: { en: "Scan the RACK or SPOT label", hi: "रैक या जगह का लेबल स्कैन करें", mr: "रॅक किंवा जागेचे लेबल स्कॅन करा" },
  stepRoll: { en: "Scan the ROLL label", hi: "रोल का लेबल स्कैन करें", mr: "रोलचे लेबल स्कॅन करा" },
  stepRollOrRack: { en: "Scan the ROLL or the RACK", hi: "रोल या रैक स्कैन करें", mr: "रोल किंवा रॅक स्कॅन करा" },
  dispatchType: { en: "Dispatch type", hi: "डिस्पैच का तरीका", mr: "डिस्पॅचचा प्रकार" },
  stepPiece: { en: "Scan the PIECE label", hi: "पीस का लेबल स्कैन करें", mr: "पीसचे लेबल स्कॅन करा" },
  stepRolls: { en: "Now scan the rolls", hi: "अब रोल स्कैन करें", mr: "आता रोल स्कॅन करा" },
  stepRackOut: { en: "Now scan the rack it came from", hi: "अब वह रैक स्कैन करें जहाँ से निकाला", mr: "आता ज्या रॅकमधून काढला ते स्कॅन करा" },
  meters: { en: "Meters", hi: "मीटर", mr: "मीटर" },
  metersLeft: { en: "Meters left", hi: "बचे मीटर", mr: "उरलेले मीटर" },
  howMany: { en: "How many meters are you cutting?", hi: "कितने मीटर काट रहे हैं?", mr: "किती मीटर कापत आहात?" },
  whatKind: { en: "What are you making?", hi: "क्या बना रहे हैं?", mr: "काय बनवत आहात?" },
  whereGoing: { en: "Where is it going?", hi: "कहाँ जा रहा है?", mr: "कुठे जात आहे?" },
  notKnown: { en: "Not known yet", hi: "अभी पता नहीं", mr: "अजून माहीत नाही" },
  restOfRoll: { en: "Where does the rest of the roll go?", hi: "बाकी रोल कहाँ जाएगा?", mr: "उरलेला रोल कुठे जाईल?" },
  backToRack: { en: "Back to a rack", hi: "वापस रैक में", mr: "परत रॅकमध्ये" },
  keepAtTable: { en: "Keep at the table", hi: "टेबल पर रखें", mr: "टेबलवर ठेवा" },
  condition: { en: "What condition is it in?", hi: "माल की हालत कैसी है?", mr: "मालाची स्थिती कशी आहे?" },
  good: { en: "Good", hi: "ठीक है", mr: "चांगला" },
  damaged: { en: "Damaged", hi: "खराब", mr: "खराब" },
  short: { en: "Short", hi: "कम आया", mr: "कमी आला" },
  why: { en: "Why did it come back?", hi: "क्यों वापस आया?", mr: "का परत आला?" },
  piecesScanned: { en: "Pieces scanned", hi: "स्कैन किए पीस", mr: "स्कॅन केलेले पीस" },
  reference: { en: "Reference", hi: "संदर्भ", mr: "संदर्भ" },
  rack: { en: "Rack", hi: "रैक", mr: "रॅक" },
  status: { en: "Status", hi: "स्थिति", mr: "स्थिती" },
  category: { en: "Category", hi: "कैटेगरी", mr: "कॅटेगरी" },
  count: { en: "Count", hi: "काउंट", mr: "काउंट" },
  code: { en: "Code", hi: "कोड", mr: "कोड" },
  kind: { en: "Kind", hi: "प्रकार", mr: "प्रकार" },
  search: { en: "Search", hi: "खोजें", mr: "शोधा" },
  lookAgain: { en: "Put it back, look again", hi: "वापस रखें, फिर देखें", mr: "परत ठेवा, पुन्हा पहा" },
  foundHere: { en: "It was really here", hi: "यह सच में यहीं था", mr: "हा खरंच इथेच होता" },
  pinPrompt: { en: "Enter your PIN", hi: "अपना पिन डालें", mr: "तुमचा पिन टाका" },
  whoAreYou: { en: "Who are you?", hi: "आप कौन हैं?", mr: "तुम्ही कोण आहात?" },
  // statuses
  st_RECEIVED: { en: "No location yet", hi: "रैक में नहीं", mr: "रॅकमध्ये नाही" },
  st_IN_RACK: { en: "In location", hi: "रैक में", mr: "रॅकमध्ये" },
  st_OUT_OF_RACK: { en: "Out of location", hi: "रैक से बाहर", mr: "रॅकबाहेर" },
  st_SENT: { en: "Sent", hi: "भेजा गया", mr: "पाठवले" },
  st_AT_VADGAON: { en: "At warehouse", hi: "वडगांव में", mr: "वडगावला" },
  st_RETURNED: { en: "Rebook", hi: "वापस आया", mr: "परत आले" },
  st_DAMAGED: { en: "Damaged", hi: "खराब", mr: "खराब" },
  st_FINISHED: { en: "Finished", hi: "खत्म", mr: "संपले" },
  // kinds
  k_ROLL: { en: "Roll", hi: "रोल", mr: "रोल" },
  k_SUITING: { en: "Suiting", hi: "सूटिंग", mr: "सूटिंग" },
  k_TAGA: { en: "Lump", hi: "तागा", mr: "तागा" },
  k_THAAN: { en: "Book fold", hi: "थान", mr: "थान" },
  k_CUT: { en: "Small length", hi: "कट पीस", mr: "कट पीस" },
  // destinations
  d_dispatch: { en: "Dispatch", hi: "डिस्पैच", mr: "डिस्पॅच" },
  d_retail: { en: "Retail", hi: "रिटेल", mr: "रिटेल" },
  d_online: { en: "Online", hi: "ऑनलाइन", mr: "ऑनलाइन" },
  d_sample: { en: "Sample", hi: "सैंपल", mr: "सॅम्पल" },
  d_vadgaon: { en: "Vadgaon", hi: "वडगांव", mr: "वडगाव" },
  d_other: { en: "Other", hi: "अन्य", mr: "इतर" },
  d_storage: { en: "Storage (rack or spot)", hi: "स्टोरेज (रैक या जगह)", mr: "स्टोरेज (रॅक किंवा जागा)" },
} as const;

export type Key = keyof typeof dict;
export type Params = Record<string, string | number | null | undefined>;
/** A message to show in the reader's language: English text with {placeholders}, and their values. */
export type Msg = { k: string; p?: Params };

const SHORT = dict as Record<string, Record<Lang, string>>;
const LONG = TEXT as Record<string, { hi: string; mr: string }>;

function word(lang: Lang, key: string): string | null {
  const updated = lang === "en" ? COPY_EN[key] : COPY_LOCAL[key]?.[lang];
  if (typeof updated === "string") return updated;
  const s = SHORT[key];
  if (s) return s[lang] || s.en;
  if (lang === "en") return LONG[key] ? key : null;
  return LONG[key]?.[lang] ?? null;
}

/**
 * The text for a key in a language. A value starting with @ is itself a key (a status, kind or
 * destination), so it is translated too.
 */
/**
 * The client's own words (Dec 26): a rack or a spot is a "Location", a thaan is a "Book fold"
 * and a cut piece is a "Small piece". Applied to every English line, so the code can keep its names.
 */
const CLIENT_WORDS: [RegExp, string][] = [
  [/\bRACK or SPOT\b/g, "LOCATION"], [/\b[Rr]ack or spot\b/g, "location"], [/\(rack or spot\)/g, "(location)"],
  [/\bNot racked\b/g, "No location yet"], [/\bCan be racked\b/g, "Can go to a location"],
  [/\bSpots \(open area, under the table\)/g, "Open locations (open area, under the table)"],
  [/\bAdd a spot\b/g, "Add an open location"], [/\bthe spot's name\b/g, "the location's name"], [/^Spot$/, "Open location"],
  [/\bRACKS\b/g, "LOCATIONS"], [/\bRACK\b/g, "LOCATION"], [/\bRacks\b/g, "Locations"], [/\bracks\b/g, "locations"],
  [/\bRack\b/g, "Location"], [/\brack\b/g, "location"],
  [/\bThaan\b/g, "Book fold"], [/\bthaan\b/g, "book fold"], [/\bCut piece\b/g, "Small length"], [/\bcut piece\b/g, "small length"],
  [/\bSmall piece\b/g, "Small length"], [/\bTaga\b/g, "Lump"], [/\btaga\b/g, "lump"],
];
// {placeholders} are left alone, so "{rack}" still takes the location's code.
export const clientWords = (s: string) =>
  s.split(/(\{\w+\})/).map((part) => (/^\{\w+\}$/.test(part) ? part : CLIENT_WORDS.reduce((x, [re, to]) => x.replace(re, to), part))).join("");

export function translate(lang: Lang, key: Key | string, params?: Params): string {
  let s = word(lang, key) ?? key;
  if (lang === "en") s = clientWords(s);
  // English only: "1 pieces" → "1 piece" (Hindi and Marathi use the same word for one or many).
  if (lang === "en" && params?.n === 1) s = s.replace(/\{n\} (piece|roll|label|scan|digit|exception)s\b/g, "{n} $1");
  if (params) {
    s = s.replace(/\{(\w+)\}/g, (m, name) => {
      const v = params[name];
      if (v === null || v === undefined) return "";
      const str = String(v);
      return str.startsWith("@") ? translate(lang, str.slice(1)) : str;
    });
  }
  return s;
}

export const render = (lang: Lang, m: Msg) => translate(lang, m.k, m.p);

// English lines with {placeholders} turned into patterns, so saved English notes (and older data)
// can be shown in the chosen language.
const PATTERNS = Object.keys(LONG)
  .filter((k) => k.includes("{"))
  .map((k) => {
    const names: string[] = [];
    const re = new RegExp(
      "^" + k.split(/(\{\w+\})/).map((part) => {
        const m = part.match(/^\{(\w+)\}$/);
        if (m) { names.push(m[1]); return "(.+?)"; }
        return part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      }).join("") + "$",
    );
    return { k, re, names };
  });

function onePart(lang: Lang, text: string): string {
  if (word(lang, text)) return translate(lang, text);
  for (const p of PATTERNS) {
    const m = text.match(p.re);
    if (m) return translate(lang, p.k, Object.fromEntries(p.names.map((n, i) => [n, m[i + 1]])));
  }
  return text;
}

/** Saved English text (an event note, a list item from settings) in the chosen language where known. */
export function translateText(lang: Lang, text: string | null | undefined): string {
  if (!text) return "";
  if (lang === "en") return clientWords(text);
  const whole = onePart(lang, text);
  if (whole !== text) return whole;
  return text.split(/(?<=\.) /).map((part) => {
    const dot = part.endsWith(".");
    const t = onePart(lang, dot ? part.slice(0, -1) : part);
    return dot ? t + "।" : t;
  }).join(" ");
}

/** Dates and times in the chosen language, always with ordinary 0-9 digits. */
export const locale = (lang: Lang) => (lang === "hi" ? "hi-IN-u-nu-latn" : lang === "mr" ? "mr-IN-u-nu-latn" : "en-IN");

export const parseLang = (v: string | undefined): Lang => (v === "hi" || v === "mr" ? v : "en");
