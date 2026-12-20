/**
 * Button and heading words in English, Hindi and Marathi. Codes, numbers and names stay as
 * they are. Missing words fall back to English. Staff pick their language on the home screen.
 */
export type Lang = "en" | "hi" | "mr";
export const LANGS: { key: Lang; label: string }[] = [
  { key: "en", label: "English" },
  { key: "hi", label: "हिंदी" },
  { key: "mr", label: "मराठी" },
];

const dict = {
  home: { en: "Home", hi: "होम", mr: "होम" },
  scan: { en: "Scan", hi: "स्कैन", mr: "स्कॅन" },
  scanAnything: { en: "Scan any label", hi: "कोई भी लेबल स्कैन करें", mr: "कोणतेही लेबल स्कॅन करा" },
  scanHint: { en: "Use the scanner, or type the code and press Enter", hi: "स्कैनर चलाएँ, या कोड लिखकर Enter दबाएँ", mr: "स्कॅनर वापरा, किंवा कोड टाइप करून Enter दाबा" },
  camera: { en: "Camera", hi: "कैमरा", mr: "कॅमेरा" },
  inward: { en: "New rolls", hi: "नए रोल", mr: "नवीन रोल" },
  inwardSub: { en: "Roll came in", hi: "माल आया", mr: "माल आला" },
  putAway: { en: "Put in rack", hi: "रैक में रखें", mr: "रॅकमध्ये ठेवा" },
  putAwaySub: { en: "Rack, then roll", hi: "पहले रैक, फिर रोल", mr: "आधी रॅक, मग रोल" },
  takeOut: { en: "Take out", hi: "बाहर निकालें", mr: "बाहेर काढा" },
  takeOutSub: { en: "Roll, then rack", hi: "पहले रोल, फिर रैक", mr: "आधी रोल, मग रॅक" },
  cut: { en: "Cut", hi: "कटिंग", mr: "कटिंग" },
  cutSub: { en: "Make a piece", hi: "पीस बनाएँ", mr: "पीस बनवा" },
  send: { en: "Send", hi: "भेजें", mr: "पाठवा" },
  sendSub: { en: "Dispatch, online, sample", hi: "डिस्पैच, ऑनलाइन, सैंपल", mr: "डिस्पॅच, ऑनलाइन, सॅम्पल" },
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
  st_RECEIVED: { en: "Not racked", hi: "रैक में नहीं", mr: "रॅकमध्ये नाही" },
  st_IN_RACK: { en: "In rack", hi: "रैक में", mr: "रॅकमध्ये" },
  st_OUT_OF_RACK: { en: "Out of rack", hi: "रैक से बाहर", mr: "रॅकबाहेर" },
  st_SENT: { en: "Sent", hi: "भेजा गया", mr: "पाठवले" },
  st_AT_VADGAON: { en: "At Vadgaon", hi: "वडगांव में", mr: "वडगावला" },
  st_RETURNED: { en: "Returned", hi: "वापस आया", mr: "परत आले" },
  st_DAMAGED: { en: "Damaged", hi: "खराब", mr: "खराब" },
  st_FINISHED: { en: "Used up", hi: "खत्म", mr: "संपले" },
  // kinds
  k_ROLL: { en: "Roll", hi: "रोल", mr: "रोल" },
  k_SUITING: { en: "Suiting", hi: "सूटिंग", mr: "सूटिंग" },
  k_TAGA: { en: "Taga", hi: "तागा", mr: "तागा" },
  k_THAAN: { en: "Thaan", hi: "थान", mr: "थान" },
  k_CUT: { en: "Cut piece", hi: "कट पीस", mr: "कट पीस" },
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

export function translate(lang: Lang, key: Key | string): string {
  const e = (dict as Record<string, Record<Lang, string>>)[key];
  if (!e) return key;
  return e[lang] || e.en;
}

/** English plus the chosen language underneath, for the big buttons. */
export function both(lang: Lang, key: Key) {
  const en = translate("en", key);
  return lang === "en" ? { main: en, sub: null } : { main: translate(lang, key), sub: en };
}

export const parseLang = (v: string | undefined): Lang => (v === "hi" || v === "mr" ? v : "en");
