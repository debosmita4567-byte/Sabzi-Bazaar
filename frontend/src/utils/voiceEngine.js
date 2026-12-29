/* ============================================================================
 * Web Speech API Engine + Natural Multilingual Bazaar Fallback Parser
 * Supports English (en-IN), Bengali (bn-IN), Hindi (hi-IN) + Banglish/Hinglish
 * Pairs with backend Google Gemini AI when configured, with full local fallback.
 * ============================================================================ */

const BENGALI_DIGITS = { '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4', '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9' };
const HINDI_DIGITS = { '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9' };

const SPOKEN_NUMBERS = {
  'আধা': 0.5, 'হাফ': 0.5, 'অর্ধেক': 0.5, 'দেড়': 1.5, 'আড়াই': 2.5,
  'आधा': 0.5, 'आधी': 0.5, 'डेढ़': 1.5, 'ढाई': 2.5, 'सवा': 1.25, 'पौने': 0.75,
  'half': 0.5, 'quarter': 0.25, 'adha': 0.5, 'adhaa': 0.5, 'aadha': 0.5, 'der': 1.5, 'dedh': 1.5, 'arai': 2.5, 'adhai': 2.5,
  'শূন্য': 0, 'এক': 1, 'একটি': 1, 'একটা': 1, 'দু': 2, 'দুই': 2, 'দুটো': 2, 'দুটি': 2,
  'তিন': 3, 'তিনটে': 3, 'চার': 4, 'চারটে': 4, 'পাঁচ': 5, 'পাঁচটা': 5, 'ছয়': 6, 'ছয়': 6,
  'সাত': 7, 'আট': 8, 'নয়': 9, 'নয়': 9, 'দশ': 10,
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पाँच': 5, 'पांच': 5, 'छह': 6, 'छै': 6,
  'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10,
  'zero': 0, 'one': 1, 'ek': 1, 'ekta': 1, 'ekti': 1,
  'two': 2, 'du': 2, 'dui': 2, 'duto': 2, 'duti': 2, 'do': 2,
  'three': 3, 'tin': 3, 'teen': 3, 'tinte': 3,
  'four': 4, 'char': 4, 'chaar': 4, 'charte': 4,
  'five': 5, 'pach': 5, 'paanch': 5, 'panch': 5,
  'six': 6, 'choy': 6, 'chhay': 6, 'chhe': 6,
  'seven': 7, 'sat': 7, 'saat': 7,
  'eight': 8, 'aat': 8, 'aath': 8, 'ath': 8,
  'nine': 9, 'noy': 9, 'nau': 9,
  'ten': 10, 'dosh': 10, 'das': 10,
  'eleven': 11, 'twelve': 12, 'baro': 12, 'barah': 12, 'বারো': 12, 'बारह': 12,
  'fifteen': 15, 'ponero': 15, 'pandrah': 15, 'পনেরো': 15, 'पंद्रह': 15,
  'twenty': 20, 'kuri': 20, 'bish': 20, 'bees': 20, 'কুড়ি': 20, 'বিশ': 20, 'बीस': 20,
  'twenty five': 25, 'pochish': 25, 'pachis': 25, 'পঁচিশ': 25, 'पच्चीस': 25,
  'thirty': 30, 'tirish': 30, 'tees': 30, 'ত্রিশ': 30, 'तीस': 30,
  'forty': 40, 'chollish': 40, 'chalis': 40, 'চল্লিশ': 40, 'चालीस': 40,
  'fifty': 50, 'ponchash': 50, 'pachas': 50, 'পঞ্চাশ': 50, 'पचास': 50,
  'sixty': 60, 'shat': 60, 'saath': 60, 'ষাট': 60, 'साठ': 60,
  'seventy': 70, 'shottor': 70, 'sattar': 70, 'সত্তর': 70, 'सत्तर': 70,
  'eighty': 80, 'ashi': 80, 'assi': 80, 'আশি': 80, 'अस्सी': 80,
  'ninety': 90, 'nobboi': 90, 'nabbe': 90, 'নব্বই': 90, 'नब्बे': 90,
  'hundred': 100, 'eksho': 100, 'sau': 100, 'একশো': 100, 'একশ': 100, 'सौ': 100
};

const UNIT_MAP = {
  kg: 'kg', kgs: 'kg', kilo: 'kg', kilos: 'kg', kilogram: 'kg', kilograms: 'kg',
  'কেজি': 'kg', 'কেজির': 'kg', 'কিলো': 'kg', 'किलो': 'kg', 'किलोग्राम': 'kg',
  gm: 'gm', gms: 'gm', g: 'gm', gram: 'gm', grams: 'gm', 'গ্রাম': 'gm', 'গ্রামের': 'gm', 'ग्राम': 'gm',
  bunch: 'bunch', bunches: 'bunch', bundle: 'bunch', 'আঁটি': 'bunch', 'গোছা': 'bunch', 'বান্ডিল': 'bunch', 'गुच्छा': 'bunch', 'aati': 'bunch', 'guchha': 'bunch',
  dozen: 'dozen', dozens: 'dozen', 'ডজন': 'dozen', 'দরজন': 'dozen', 'ডজনের': 'dozen', 'दर्जन': 'dozen', 'dorjon': 'dozen', 'darjan': 'dozen',
  piece: 'piece', pieces: 'piece', pc: 'piece', pcs: 'piece', 'পিস': 'piece', 'টা': 'piece', 'টি': 'piece', 'नग': 'piece', 'पीस': 'piece',
  packet: 'packet', packets: 'packet', pkt: 'packet', 'প্যাকেট': 'packet', 'पैकेट': 'packet',
  litre: 'litre', liter: 'litre', liters: 'litre', litres: 'litre', ltr: 'litre', 'লিটার': 'litre', 'लीटर': 'litre'
};

const COLLOQUIAL_ALIASES = {
  alu: 'potato', alur: 'potato', aalu: 'potato', aloo: 'potato', potatoes: 'potato',
  pyaj: 'onion', peyaj: 'onion', peyajer: 'onion', piyaj: 'onion', pyaz: 'onion', pyaaz: 'onion', onions: 'onion', kanda: 'onion',
  tamatar: 'tomato', tamater: 'tomato', tomato: 'tomato', tomatoes: 'tomato',
  begun: 'brinjal', beguner: 'brinjal', baingan: 'brinjal', eggplant: 'brinjal',
  phulkopi: 'cauliflower', gobhi: 'cauliflower', gobi: 'cauliflower', phoolgobhi: 'cauliflower',
  bandhakopi: 'cabbage', pattagobhi: 'cabbage', patagobhi: 'cabbage',
  gajar: 'carrot', gajor: 'carrot', carrots: 'carrot',
  mula: 'radish', mooli: 'radish', mulo: 'radish',
  shosha: 'cucumber', kheera: 'cucumber', khira: 'cucumber', kakdi: 'cucumber',
  kumro: 'pumpkin', kaddu: 'pumpkin',
  lau: 'bottle gourd', lauki: 'bottle gourd', ghiya: 'bottle gourd',
  korola: 'bitter gourd', uchhe: 'bitter gourd', karela: 'bitter gourd',
  jhinge: 'ridge gourd', torai: 'ridge gourd', turai: 'ridge gourd',
  dhundul: 'sponge gourd', nenua: 'sponge gourd',
  potol: 'pointed gourd', potoler: 'pointed gourd', parwal: 'pointed gourd',
  dherosh: 'okra', bhindi: 'okra', ladysfinger: 'okra',
  lonka: 'green chilli', lanka: 'green chilli', mirch: 'green chilli', mirchi: 'green chilli', chillies: 'green chilli', chilies: 'green chilli',
  shimla: 'capsicum',
  motorshuti: 'green peas', matar: 'green peas', peas: 'green peas',
  borboti: 'cowpea', beans: 'french beans',
  palong: 'spinach', palak: 'spinach',
  dhonepata: 'coriander leaves', dhaniya: 'coriander leaves', coriander: 'coriander leaves',
  pudina: 'mint leaves', mint: 'mint leaves',
  ada: 'ginger', adrak: 'ginger',
  roshun: 'garlic', lahsun: 'garlic', lehsun: 'garlic',
  lebu: 'lemon', nimbu: 'lemon', neembu: 'lemon', lemons: 'lemon',
  kola: 'banana', kolar: 'banana', kela: 'banana', bananas: 'banana',
  aam: 'mango', mangoes: 'mango',
  apel: 'apple', seb: 'apple', apples: 'apple',
  komolalebu: 'orange', santra: 'orange', narangi: 'orange', oranges: 'orange',
  angur: 'grapes', angoor: 'grapes',
  pepe: 'papaya', papita: 'papaya',
  peyara: 'guava', amrud: 'guava', amrood: 'guava',
  tormuj: 'watermelon', tarbooj: 'watermelon',
  anar: 'pomegranate', dalim: 'pomegranate', bedana: 'pomegranate',
  anaras: 'pineapple', ananas: 'pineapple',
  narkel: 'coconut', nariyal: 'coconut',
  lichu: 'litchi', lichi: 'litchi',
  mushroom: 'button mushroom', mushrooms: 'button mushroom'
};

const STOP_FILLER_REGEX = /\b(please|kindly|tell me|show me|give me|check|check the|i want to|we need to|customer wants|customer ordered|for this customer|for customer|in the|to the|into the|of the|into|from|with|and|are|is|there|left|remaining|currently|available|right now|today|tomorrow|please add|do we have|how many|how much)\b/gi;

export function normalizeDigitsAndNumbers(rawText) {
  let s = (rawText || '').trim();
  for (const [bn, d] of Object.entries(BENGALI_DIGITS)) s = s.replaceAll(bn, d);
  for (const [hi, d] of Object.entries(HINDI_DIGITS)) s = s.replaceAll(hi, d);

  s = s
    .replace(/['’]/g, ' ')
    .replace(/(\d)(kg|kgs|kilo|kilos|kilogram|gm|gms|g|gram|grams|ltr|litre|liter|pc|pcs|piece|pieces|pkt|packet|dozen|bunch|কেজি|কিলো|গ্রাম|পিস|ডজন|দরজন|আঁটি|किलो|ग्राम)/gi, '$1 $2')
    .replace(/(^|\s)(এক|দু|দুই|তিন|চার|পাঁচ|ছয়|সাত|আট|নয়|দশ|एक|दो|तीन|चार|पाँच|पांच|छह|सात|आठ|नौ|दस)(কেজি|কিলো|গ্রাম|পিস|টা|টি|আঁটি|ডজন|দরজন|किलो|ग्राम|पीस)/g, '$1$2 $3')
    .replace(/(^|\s)(পোয়া|poa|pao|पाव)(\s|$)/gi, ' 250 gm ')
    .replace(/(^|\s)(আধ|half)\s*(কেজি|kilo|kg)(\s|$)/gi, ' 0.5 kg ')
    .replace(/(^|\s)(?:do|to|too|tu)\s+(kg|kgs|kilo|kilos|gm|gram|grams|piece|pieces|dozen|bunch|packet|litre)(\s|$)/gi, '$12 $2$3');

  const sortedWords = Object.entries(SPOKEN_NUMBERS).sort((a, b) => b[0].length - a[0].length);
  for (const [word, val] of sortedWords) {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(^|[\\s,])${escaped}(?=[\\s,]|$)`, 'gi');
    s = s.replace(regex, `$1${val}`);
  }

  return s.replace(/\s+/g, ' ').trim();
}

function singularizeWord(w) {
  if (!w || w.length <= 2) return w;
  if (w.endsWith('oes') && w.length > 4) return w.slice(0, -2);
  if (w.endsWith('ies') && w.length > 4) return `${w.slice(0, -3)}y`;
  if (w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  // Strip common Bengali case suffixes ("আলুর" -> "আলু", "টমেটোটা" -> "টমেটো")
  if (/[\u0980-\u09FF]/.test(w)) {
    const stripped = w.replace(/(গুলো|গুলি|টার|টির|ের|টা|টি|র|কে)$/, '');
    if (stripped.length >= 2) return stripped;
  }
  return w;
}

function expandColloquial(text) {
  const words = (text || '').toLowerCase().split(/\s+/).filter(Boolean);
  const expanded = [];
  for (const w of words) {
    const sing = singularizeWord(w);
    expanded.push(w);
    if (sing !== w) expanded.push(sing);
    if (COLLOQUIAL_ALIASES[w]) expanded.push(COLLOQUIAL_ALIASES[w]);
    if (COLLOQUIAL_ALIASES[sing]) expanded.push(COLLOQUIAL_ALIASES[sing]);
  }
  return [...new Set(expanded)].join(' ');
}

export function matchProductFromCatalog(candidateText, products = []) {
  const cleanRaw = (candidateText || '').trim().toLowerCase().replace(/[?,।!+;:]/g, ' ').replace(/\s+/g, ' ');
  if (!cleanRaw || cleanRaw.length < 2) return null;

  const expandedText = expandColloquial(cleanRaw);
  const cleanPadded = ` ${expandedText} `;

  const GENERIC = new Set([
    'red', 'green', 'white', 'yellow', 'small', 'long', 'round', 'raw', 'sweet', 'fresh', 'dry',
    'desi', 'hybrid', 'water', 'star', 'tree', 'leaf', 'leaves', 'fruit', 'fruits', 'vegetable', 'vegetables',
    'new', 'item', 'items', 'product', 'products', 'stock', 'price', 'rate', 'cost', 'unit', 'qty', 'quantity'
  ]);
  const cleanWords = expandedText
    .split(/\s+/)
    .map(singularizeWord)
    .filter(w => w.length >= 2 && !GENERIC.has(w));

  let best = null;
  let bestScore = 0;

  for (const p of products) {
    const tokens = [
      p.englishName,
      ...(p.englishName || '').split(/[\/()]/).map(s => s.trim()),
      p.bengaliName,
      ...(p.bengaliName || '').split(/[\/]/).map(s => s.trim()),
      p.transliteration,
      ...(p.transliteration || '').split(/[\/]/).map(s => s.trim()),
      p.hindiName,
      ...(p.hindiName ? p.hindiName.split(/[\/]/).map(s => s.trim()) : []),
      ...(p.regionalNames || []),
      ...(p.varieties || [])
    ].filter(Boolean).map(t => t.toLowerCase().replace(/\s+/g, ' ').trim());

    for (const tok of tokens) {
      if (tok.length < 2 || GENERIC.has(tok)) continue;
      let score = 0;
      if (cleanRaw === tok || expandedText === tok) score = 100;
      else if (cleanPadded.includes(` ${tok} `)) score = 82 + Math.min(tok.length, 18);
      else if (cleanWords.length > 0) {
        const tokWords = tok.split(/[\s,]+/).filter(w => w.length >= 2 && !GENERIC.has(w));
        let matchedCount = 0;
        for (const cw of cleanWords) {
          const isIndic = /[\u0980-\u09FF\u0900-\u097F]/.test(cw);
          if ((isIndic || cw.length >= 3) && tokWords.some(tw => tw === cw || (cw.length >= 4 && tw.startsWith(cw)))) {
            matchedCount += 1;
          }
        }
        if (matchedCount > 0) {
          score = 62 + matchedCount * 8 - Math.max(0, tokWords.length - matchedCount) * 3;
        }
      }
      // Strongly prefer active in-shop stocked products over 0-stock rare varieties
      if (score > 0) {
        if (p.inShop) score += 22;
        if ((p.stockQty || 0) > 0) score += 15;
      }
      if (score > bestScore) {
        bestScore = score;
        best = p;
      }
    }
  }
  return bestScore >= 60 ? best : null;
}

function extractUnitAndNumbers(text) {
  let working = ` ${text.toLowerCase()} `;
  let detectedUnit = null;
  for (const [alias, std] of Object.entries(UNIT_MAP)) {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const reg = new RegExp(`(^|\\s)${escaped}(?=\\s|$)`, 'i');
    if (reg.test(working)) {
      detectedUnit = std;
      working = working.replace(reg, ' ');
      break;
    }
  }

  let explicitPrice = null;
  const priceMatch = working.match(/(\d+(?:\.\d+)?)\s*(rupees|rupee|rupaye|rs|taka|tk|টাকা|টাকার|रुपये|रुपए)\b/i)
    || working.match(/(?:price|rate|cost|দাম|দর|कीमत|भाव|₹)\s*(?:is|to|at|of|=)?\s*(\d+(?:\.\d+)?)/i);

  if (priceMatch) {
    explicitPrice = parseFloat(priceMatch[1]);
    working = working.replace(priceMatch[0], ' ');
  }

  const numbers = [...working.matchAll(/\b(\d+(?:\.\d+)?)\b/g)].map(m => parseFloat(m[1]));
  return { working, detectedUnit, explicitPrice, numbers };
}

function stripNoiseForName(text) {
  return text
    .replace(/\b(\d+(?:\.\d+)?)\b/g, ' ')
    .replace(STOP_FILLER_REGEX, ' ')
    .replace(/\b(add|new|product|item|stock|to|into|set|update|change|make|mark|price|rate|cost|rupees|rupee|rs|taka|per|for|of|a|an|the|at|as|me|my|this|that|dao|de|do|koro|karo|lagbe|chai|chahiye)\b/gi, ' ')
    .replace(/(দাম|স্টক|যোগ|করো|করুন|দাও|দিন|চাই|লাগবে|হলো|টাকা|টাকার|কিলো|কেজি|নতুন|পণ্য|সবজি|ফল|বিল|বানাও|बनाओ|जोड़ो|कीमत|रुपये|नया|स्टॉक|में|को|का|की|के|हैं|है|दो|दीजिए|चाहिए)/g, ' ')
    .replace(/[?,।!+:;₹]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getFriendlyFallbackReply(lang, rawSpeech) {
  if (lang === 'bn') {
    return `আওয়াজের জন্য "${rawSpeech}" ঠিক শুনতে পাইনি — অনুগ্রহ করে একটু স্পষ্ট করে বলুন।`;
  }
  if (lang === 'hi') {
    return `शोर के कारण "${rawSpeech}" साफ सुनाई नहीं दिया — कृपया थोड़ा स्पष्ट बोलें।`;
  }
  return `Couldn't hear "${rawSpeech}" clearly due to background noise — please speak clearly near the mic.`;
}

/**
 * Built-in Multilingual Fallback Parser (English, Bengali, Hindi, Banglish, Hinglish)
 */
export function parseVoiceUtterance(rawSpeech, lang = 'en', products = [], hasPendingConfirm = false, hasPendingPricePrompt = false) {
  const normalized = normalizeDigitsAndNumbers(rawSpeech);
  const lower = normalized.toLowerCase().trim();

  // -1. Answering an open price prompt ("What is the rate of Pointed Gourd?")
  if (hasPendingPricePrompt) {
    const cancelRe = /\b(cancel|skip|nevermind|never mind|leave it|na|thak)\b|(বাতিল|থাক|দরকার নেই|छोड़ो|नहीं)/i;
    if (cancelRe.test(normalized)) {
      return { intent: 'CANCEL_PENDING_ACTION', raw: normalized };
    }
    const priceOnlyMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(?:rupees|rupee|rupaye|rs|taka|tk|per|\/|টাকা|টাকার|रुपये|रुपए)?/i);
    if (priceOnlyMatch && normalized.split(/\s+/).length <= 6) {
      const val = parseFloat(priceOnlyMatch[1]);
      if (val > 0) return { intent: 'PROVIDE_ITEM_PRICE', priceValue: val, raw: normalized };
    }
  }

  // 0. Pending confirmation response (Yes / No)
  if (hasPendingConfirm) {
    if (
      /\b(yes|yeah|yep|confirm|confirmed|ok|okay|sure|proceed|do it|go ahead|approve|save it|thik ache|ha|han|haan|koro|karo|baniye dao|bana do)\b/i.test(lower) ||
      /(হ্যাঁ|হ্যা|ঠিক আছে|করো|করুন|নিশ্চিত|বানিয়ে দাও|কনফার্ম|ইয়েস|ওকে|হা|हाँ|जी|ठीक है|कन्फर्म|करो|बना दो)/.test(normalized)
    ) {
      return { intent: 'CONFIRM_PENDING_ACTION', raw: normalized };
    }
    if (
      /\b(no|nope|cancel|stop|abort|reject|don't|dont|na|nahi|thak|lagbe na)\b/i.test(lower) ||
      /(না|বাতিল|থামো|থাক|লাগবে না|দরকার নেই|ক্যানসেল|নहीं|कैंसिल|रद्द|मत)/.test(normalized)
    ) {
      return { intent: 'CANCEL_PENDING_ACTION', raw: normalized };
    }
  }

  // 1. Update Order Status ("the order is delivered", "cannot take the order", "cancel order because no stock")
  const orderIdMatch = normalized.match(/\b(?:ord[-\s]?)?(\d{4,})\b/i);
  const statusMap = [
    { re: /\b(out for delivery|out of delivery|dispatch|dispatched|ডেলিভারিতে|ডেলিভারি বের|डिलीवरी के लिए)\b/i, status: 'Out for Delivery' },
    { re: /\b(delivered|deliver|complete|completed)\b|(ডেলিভারি হয়েছে|ডেলিভার হয়েছে|ডেলিভার হয়ে গেছে|পৌঁছে গেছে|डिलीवर हो गया|डिलीवर)/i, status: 'Delivered' },
    { re: /\b(packing|pack)\b|(প্যাকিং|पैक|पैकिंग)/i, status: 'Packing' },
    { re: /\b(confirm|confirmed|accept|accepted)\b|(কনফার্ম|অর্ডার নাও|कन्फर्म)/i, status: 'Confirmed' },
    { re: /\b(cannot take|can't take|cant take|unable to take|cancel|cancelled|canceled|reject|decline)\b|(নিতে পারবো না|নিতে পারছি না|বাতিল|ক্যানসেল|नहीं ले सकते|कैंसिल|रद्द)/i, status: 'Cancelled' }
  ];
  if (/\border\b|অর্ডার|ऑर्डर/i.test(normalized)) {
    const matchedStatus = statusMap.find(s => s.re.test(normalized));
    if (matchedStatus) {
      let cancelReason = '';
      if (matchedStatus.status === 'Cancelled') {
        const becauseMatch = normalized.match(/\b(?:because|since|due to|reason|কারণ|কেননা|क्योंकि)\s+(.+)$/i);
        if (becauseMatch) cancelReason = becauseMatch[1].trim();
        else if (/\b(no stock|out of stock|stock empty|stock is not|নেই|স্টক শেষ|खत्म)\b/i.test(normalized)) {
          cancelReason = 'Insufficient stock';
        }
      }
      return {
        intent: 'REQUEST_UPDATE_ORDER_STATUS',
        orderNumber: orderIdMatch ? `ORD-${orderIdMatch[1]}` : null,
        useLatest: !orderIdMatch,
        status: matchedStatus.status,
        cancelReason,
        raw: normalized
      };
    }
  }

  // 2. Restocking / Purchase Reminders
  if (
    /\b(restock|restocking|reorder|need to buy|need to purchase|purchase tomorrow|buy tomorrow|what to buy|what to purchase|shortage)\b/i.test(lower) ||
    /(কিনতে হবে|রিস্টক|আগামীকাল কিনতে|কাল কী কিনতে|माल खरीदना|कल क्या खरीद|स्टॉक मंगाना|रीस्टॉक)/.test(normalized)
  ) {
    return { intent: 'QUERY_RESTOCK_SUGGESTIONS', raw: normalized };
  }

  // 3. List all available products with prices & quantities
  if (
    /\b(list|show|all|what)\b.*\b(available products|available items|all products|all items|in shop|inventory|catalog|catalogue|remaining stock|items with prices)\b/i.test(lower) ||
    (/\b(available|remaining)\b/i.test(lower) && /\b(products|items|vegetables|fruits|list|stock)\b/i.test(lower) && !matchProductFromCatalog(stripNoiseForName(normalized), products)) ||
    /(সব পণ্য|সব সবজি|কী কী আছে|কি কি আছে|তালিকা দেখাও|দোকানে কী আছে|सभी आइटम|सभी प्रोडक्ट|लिस्ट दिखाओ|क्या क्या है)/.test(normalized)
  ) {
    return { intent: 'LIST_AVAILABLE_PRODUCTS', raw: normalized };
  }

  // 4. Low-stock & Out-of-stock queries
  if (
    /\b(running low|low stock|low items|getting low|almost empty|kom stock)\b/i.test(lower) ||
    /(কম স্টক|স্টক কম|কম আছে|ফুরিয়ে আসছে|कम स्टॉक|स्टॉक कम|कम है)/.test(normalized)
  ) {
    return { intent: 'QUERY_LOW_STOCK', raw: normalized };
  }

  if (
    (/\b(out of stock|out-of-stock|no stock|zero stock|empty stock|finished items|sold out|khatam|shes)\b/i.test(lower) ||
      /(স্টক শেষ|শেষ হয়ে|একদম নেই|ফুরিয়ে গেছে|খালি হয়ে|खत्म हो|स्टॉक खत्म|खत्म है)/.test(normalized)) &&
    !/\b(fill|add|got|received|collect|refill|restock)\b|(ভরে দাও|যোগ করো|মাল এসেছে|भर दो|जोड़ो|आ गया)/.test(normalized)
  ) {
    return { intent: 'QUERY_OUT_OF_STOCK', raw: normalized };
  }

  // 5. Today's Sales Report / Combined Summary / Orders / Sales
  if (
    /\b(generate|create|make|prepare)\b.*\b(sales report|daily report|report)\b/i.test(lower) ||
    /(রিপোর্ট তৈরি|আজকের রিপোর্ট|সেইলস রিপোর্ট|सेल्स रिपोर्ट बनाओ|आज की रिपोर्ट)/.test(normalized)
  ) {
    return { intent: 'GENERATE_SALES_REPORT', raw: normalized };
  }

  if (
    (/\b(order|orders)\b/i.test(lower) && /\b(sale|sales|revenue|earning)\b/i.test(lower)) ||
    /\b(shop summary|today summary|daily summary|overall status)\b/i.test(lower)
  ) {
    return { intent: 'QUERY_SHOP_SUMMARY', raw: normalized };
  }

  if (
    /\b(total sales|today s sales|todays sales|today sales|revenue|earning|earned|kitna becha|koto bikri)\b/i.test(lower) ||
    /(আজকের বিক্রি|মোট বিক্রি|কত বিক্রি|আজ কত সেল|आज की बिक्री|कुल बिक्री|कितनी बिक्री)/.test(normalized)
  ) {
    return { intent: 'QUERY_TODAY_SALES', raw: normalized };
  }

  if (
    /\b(today s orders|todays orders|today orders|show orders|list orders|recent orders|pending orders|how many orders)\b/i.test(lower) ||
    /(আজকের অর্ডার|অর্ডার দেখাও|কতগুলো অর্ডার|आज के ऑर्डर|ऑर्डर दिखाओ|कितने ऑर्डर)/.test(normalized)
  ) {
    return { intent: 'QUERY_TODAY_ORDERS', raw: normalized };
  }

  // 6. Ask Product Availability / Price
  const isAvailabilityQuestion =
    /\b(how much|how many|available|left|remaining|stock of|in stock|koto|kitna|kitni|baki|ache|hai kya|check)\b/i.test(lower) ||
    /(কতটা আছে|কত আছে|কত কেজি আছে|কত স্টক|বাকি আছে|আছে কি|কতগুলো আছে|कितना है|कितनी है|कितना बचा|कितना स्टॉक)/.test(normalized);

  const isPriceQuestion =
    (/\b(what is the price|price of|rate of|cost of|how much is|koto dam|kitne ka|kya bhav)\b/i.test(lower) ||
      /(দাম কত|কত টাকা|কত দর|कितने का|भाव क्या|कीमत क्या)/.test(normalized)) &&
    !/\b(update|change|set|make)\b/i.test(lower);

  if (isAvailabilityQuestion && !/\b(add|put|increase|restock|set)\b/i.test(lower)) {
    const match = matchProductFromCatalog(stripNoiseForName(normalized), products) || matchProductFromCatalog(normalized, products);
    return { intent: 'QUERY_PRODUCT_STOCK', product: match, raw: normalized };
  }

  if (isPriceQuestion) {
    const match = matchProductFromCatalog(stripNoiseForName(normalized), products) || matchProductFromCatalog(normalized, products);
    return { intent: 'QUERY_PRODUCT_PRICE', product: match, raw: normalized };
  }

  // 7. Create New Product
  if (/\b(new product|new item|create product|create item|add new)\b/i.test(lower) || /(নতুন পণ্য|নতুন আইটেম|নতুন সবজি|নতুন ফল|नया प्रोडक्ट|नया आइटम)/.test(normalized)) {
    const { working, detectedUnit, explicitPrice, numbers } = extractUnitAndNumbers(normalized);
    const cleanedName = working
      .replace(/\b(add new product|new product|new item|create product|create item|add new|vegetable|fruit|in shop|with|price|rate|cost|stock|quantity|qty|per|is|of)\b/gi, ' ')
      .replace(/(\d+(?:\.\d+)?)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const isFruit = /\b(fruit|fruits|ফল|फल)\b/i.test(lower);
    let stockQty = 0;
    let price = explicitPrice !== null ? explicitPrice : 0;
    if (explicitPrice !== null) {
      stockQty = numbers.length >= 1 ? numbers[0] : 0;
    } else if (numbers.length >= 2) {
      price = numbers[0];
      stockQty = numbers[1];
    } else if (numbers.length === 1) {
      price = numbers[0];
    }

    return {
      intent: 'REQUEST_CREATE_PRODUCT',
      productData: {
        englishName: cleanedName ? cleanedName.replace(/\b\w/g, c => c.toUpperCase()) : '',
        type: isFruit ? 'fruit' : 'vegetable',
        unit: detectedUnit || 'kg',
        price,
        stockQty
      },
      raw: normalized
    };
  }

  // 8. Update Existing Product Details
  if (
    (/\b(update|change|set|modify|edit)\b/i.test(lower) && /\b(price|rate|cost|unit|min|minimum|max|maximum|available|unavailable|hide|show|disable|enable)\b/i.test(lower)) ||
    (/(দাম বদলাও|দাম করো|দাম সেট|দাম আপডেট|कीमत बदल|दाम कर)/.test(normalized))
  ) {
    const { working, detectedUnit, explicitPrice, numbers } = extractUnitAndNumbers(normalized);
    const product = matchProductFromCatalog(stripNoiseForName(working), products) || matchProductFromCatalog(normalized, products);
    if (product) {
      const updates = {};
      if (/\b(price|rate|cost|দাম|দর|कीमत|भाव)\b/i.test(lower)) {
        const val = explicitPrice !== null ? explicitPrice : (numbers[0] ?? null);
        if (val !== null) updates.price = val;
      }
      if (/\b(min|minimum)\b/i.test(lower) && numbers[0] !== undefined) updates.minStockQty = numbers[0];
      if (/\b(max|maximum)\b/i.test(lower) && numbers[0] !== undefined) updates.maxStockQty = numbers[0];
      if (detectedUnit && /\b(unit)\b/i.test(lower)) updates.unit = detectedUnit;
      if (/\b(hide|disable|unavailable|remove from shop)\b/i.test(lower)) updates.inShop = false;
      if (/\b(show|enable|in shop|activate)\b/i.test(lower)) updates.inShop = true;

      if (Object.keys(updates).length > 0) {
        return { intent: 'REQUEST_UPDATE_PRODUCT', product, updates, raw: normalized };
      }
    }
  }

  // 9. Add / Collect / Fill up Stock
  if (
    /\b(to the stock|to stock|in the stock|in stock|into stock|stock add|add stock|incoming stock|received|restock|set stock|update stock|fill up|fill the stock|collect|got the materials|got materials|arrived)\b/i.test(lower) ||
    (/\b(add|received|got|fill)\b/i.test(lower) && /\b(stock|godown|inventory|empty|items|materials)\b/i.test(lower)) ||
    /(স্টকে যোগ|স্টকে ঢোকাও|স্টক বাড়াও|স্টক আপডেট|ভরে দাও|মাল এসেছে|স্টক খালি|स्टॉक में जोड़|स्टॉक बढ़ा|स्टॉक अपडेट|भर दो|माल आया)/.test(normalized)
  ) {
    const { working, detectedUnit, numbers } = extractUnitAndNumbers(normalized);
    const qty = numbers.length > 0 ? numbers[0] : 0;
    const match = matchProductFromCatalog(stripNoiseForName(working), products) || matchProductFromCatalog(normalized, products);
    if (match && qty > 0) {
      const isSetMode = /\b(set stock|update stock to|stock is now|stock to)\b/i.test(lower) && !/\badd\b/i.test(lower);
      return {
        intent: 'REQUEST_STOCK_CHANGE',
        mode: isSetMode ? 'set' : 'add',
        product: match,
        qty,
        unit: detectedUnit || match.unit || 'kg',
        raw: normalized
      };
    }
    // General phrase like "fill up empty stock, I got the materials" -> tell user what's empty/low & ask item+qty
    if (!match) {
      return { intent: 'QUERY_RESTOCK_SUGGESTIONS', raw: normalized };
    }
  }

  // 10. POS Billing Commands: Delete / Bill Total / Prepare Bill (English + Mixed Bengali + Hindi!)
  if (
    /\b(delete|remove|clear item|drop)\b/i.test(lower) ||
    /(বাদ দাও|মুছে ফেলো|সরিয়ে দাও|বাদ দিন|हटाओ|निकाल दो)/.test(normalized)
  ) {
    const numMatch = normalized.match(/\b\d+\b/);
    const match = matchProductFromCatalog(stripNoiseForName(normalized), products);
    return {
      intent: 'DELETE_ITEM',
      product: match,
      targetIndex: numMatch ? parseInt(numMatch[0], 10) : null,
      raw: normalized
    };
  }

  if (
    /\b(total bill|bill total|how much total|grand total|total amount|koto holo|kitna hua)\b/i.test(lower) ||
    /(মোট বিল|কত টাকা হলো|বিল কত|সব মিলিয়ে কত|कुल बिल|कितना हुआ|टोटल कितना)/.test(normalized)
  ) {
    return { intent: 'QUERY_BILL_TOTAL', raw: normalized };
  }

  if (
    // Natural English: "prepare the bill", "make a bill", "form the bill", "move to the next customer"
    /\b(prepare|make|form|create|finalize|finish|print|save|generate|complete|do|ready)\b.*\b(bill|invoice)\b/i.test(lower) ||
    /\b(bill|invoice)\b.*\b(ready|prepare|make|form|create|save|done|banao|ready koro|prepare koro|koro)\b/i.test(lower) ||
    /\b(move to (?:the )?next customer|next customer|next bill|new bill|clear bill)\b/i.test(lower) ||
    // Bengali / mixed Bengali-English: "বিলটা তৈরি করো", "বিল বানাও", "পরের কাস্টমার"
    /(বিল|বিলটা|বিলের|হিসাব|হিসাবটা|কাস্টমারের বিল).*(তৈরি|বানাও|বানান|বানিয়ে|রেডি|প্রিপেয়ার|প্রস্তুত|দাও|দিন|করো|করুন|করে দাও|সেভ|রিভিউ|ready|prepare)/.test(normalized) ||
    /(তৈরি|বানাও|বানান|বানিয়ে|রেডি|প্রিপেয়ার|প্রস্তুত|দাও|সেভ).*(বিল|বিলটা|হিসাব|bill)/.test(normalized) ||
    /(পরের কাস্টমার|নতুন বিল|বিল দাও|বিল করো|বিলটা করো)/.test(normalized) ||
    // Hindi / Hinglish: "बिल बनाओ", "अगला ग्राहक"
    /(बिल|हिसाब).*(बनाओ|बना दो|तैयार|प्रिंट|सेव|करो|रेडी)/.test(normalized) ||
    /(अगला ग्राहक|नया बिल)/.test(normalized)
  ) {
    const moveToNextCustomer = /\b(next customer|next bill|new bill)\b|পরের কাস্টমার|अगला ग्राहक/i.test(normalized);
    return { intent: 'REQUEST_PREPARE_BILL', moveToNextCustomer, raw: normalized };
  }

  // 11. POS Add Item(s) to Bill — supports multi-item sentences
  const segments = normalized
    .split(/\s*(?:,|\band\b|\baur\b|\bar\b|এবং|আর|और|तथा)\s*/i)
    .map(s => s.trim())
    .filter(Boolean);

  const parsedLines = [];
  for (const seg of segments) {
    const line = parseSingleBillItem(seg, lang, products);
    if (line) parsedLines.push(line);
  }

  if (parsedLines.length > 0) {
    return { intent: 'ADD_ITEMS', items: parsedLines, raw: normalized };
  }

  return { intent: 'UNKNOWN_OR_CONVERSATION', raw: normalized };
}

function parseSingleBillItem(segment, lang, products) {
  const { working, detectedUnit, explicitPrice, numbers } = extractUnitAndNumbers(segment);
  const candidate = stripNoiseForName(working);
  const product = matchProductFromCatalog(candidate, products);
  if (!product) return null;

  // Guard against random background noise / bystander talk: require either an explicit qty/unit/price OR a clear give/add/buy verb
  const hasQtyOrUnitOrPrice = numbers.length > 0 || explicitPrice !== null || !!detectedUnit;
  const hasOrderVerb = /\b(add|give|put|bill|take|buy|want|need|order|dao|de|do|din|lagbe|chai|chahiye|dijiye)\b/i.test(segment) ||
    /(দাও|দিন|চাই|লাগবে|যোগ|বিল|दो|दीजिए|चाहिए|जोड़ो)/.test(segment);
  if (!hasQtyOrUnitOrPrice && !hasOrderVerb) {
    return null;
  }

  let qty = 1;
  let price = explicitPrice !== null ? explicitPrice : 0;
  if (explicitPrice !== null) {
    if (numbers.length >= 1) qty = numbers[0];
  } else {
    if (numbers.length === 1) qty = numbers[0];
    else if (numbers.length >= 2) {
      qty = numbers[0];
      price = numbers[1];
    }
  }

  let finalQty = Math.max(0.05, qty);
  let finalUnit = detectedUnit || product.unit || 'kg';
  const normalizedPair = normalizeUnitAndQty(product, finalQty, finalUnit);
  finalQty = normalizedPair.qty;
  finalUnit = normalizedPair.unit;

  const isRateSpecified = /\b(rate|at|per|দর|भाव)\b/i.test(segment);
  let unitPrice = product.price || 0;
  let lineTotal = 0;

  if (price > 0) {
    if (isRateSpecified) {
      unitPrice = price;
      lineTotal = Math.round(finalQty * unitPrice * 100) / 100;
    } else if (finalQty > 1 && price > 25 && explicitPrice !== null) {
      lineTotal = price;
      unitPrice = Math.round((lineTotal / finalQty) * 100) / 100;
    } else {
      unitPrice = price;
      lineTotal = Math.round(finalQty * unitPrice * 100) / 100;
    }
  } else if (unitPrice > 0) {
    lineTotal = Math.round(finalQty * unitPrice * 100) / 100;
  }

  const spokenName = lang === 'bn'
    ? product.bengaliName
    : (lang === 'hi' ? (product.hindiName || product.englishName) : product.englishName);

  return {
    product,
    name: `${product.englishName} – ${product.bengaliName}`,
    spokenName,
    qty: finalQty,
    unit: finalUnit,
    unitPrice,
    total: lineTotal
  };
}

export function normalizeUnitAndQty(product, qty, unit) {
  const prodUnit = String(product?.unit || 'kg').toLowerCase();
  const reqUnit = String(unit || prodUnit).toLowerCase();
  const num = Number(qty) || 1;
  if (prodUnit === 'kg' && (reqUnit === 'gm' || reqUnit === 'g' || reqUnit === 'gram' || reqUnit === 'grams')) {
    return { qty: Math.max(0.05, Math.round((num / 1000) * 1000) / 1000), unit: 'kg' };
  }
  if ((prodUnit === 'litre' || prodUnit === 'liter') && reqUnit === 'ml') {
    return { qty: Math.max(0.05, Math.round((num / 1000) * 1000) / 1000), unit: prodUnit };
  }
  return { qty: Math.max(0.05, num), unit: reqUnit || prodUnit };
}

export function isSimpleFastCommand(parsed) {
  if (!parsed || !parsed.intent) return false;
  const instantIntents = new Set([
    'PROVIDE_ITEM_PRICE',
    'CONFIRM_PENDING_ACTION',
    'CANCEL_PENDING_ACTION',
    'ADD_ITEMS',
    'DELETE_ITEM',
    'QUERY_BILL_TOTAL',
    'REQUEST_PREPARE_BILL',
    'NEXT_CUSTOMER_RESET',
    'QUERY_LOW_STOCK',
    'QUERY_OUT_OF_STOCK',
    'QUERY_TODAY_SALES',
    'QUERY_TODAY_ORDERS',
    'QUERY_RESTOCK_SUGGESTIONS',
    'LIST_AVAILABLE_PRODUCTS',
    'GENERATE_SALES_REPORT'
  ]);
  if (instantIntents.has(parsed.intent)) return true;
  if (parsed.intent === 'REQUEST_UPDATE_ORDER_STATUS' && parsed.status) return true;
  if ((parsed.intent === 'QUERY_PRODUCT_STOCK' || parsed.intent === 'QUERY_PRODUCT_PRICE' || parsed.intent === 'REQUEST_STOCK_CHANGE') && parsed.product) {
    return true;
  }
  return false;
}

export function cleanTextForSpeech(text) {
  return String(text || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/₹\s*(\d+(?:\.\d+)?)/g, '$1 rupees')
    .replace(/\s+/g, ' ')
    .trim();
}

export class ContinuousSpeechEngine {
  constructor(options = {}) {
    this.currentLang = options.lang || 'en';
    this.onCommand = options.onCommand || (() => {});
    this.onInterim = options.onInterim || (() => {});
    this.onStatus = options.onStatus || (() => {});
    this.onError = options.onError || (() => {});
    this.onNoiseFiltered = options.onNoiseFiltered || (() => {});
    this.isActive = false;
    this.isMutedForTTS = false;
    this.isProcessing = false;
    this.ttsCooldownUntil = 0;
    this.restartCooldown = false;
    this.recognition = null;
    this.sessionSeq = 0;
    this.lastText = '';
    this.lastTime = 0;
    this.recentSpoken = [];
    this.processedResultKeys = new Set();
  }

  getLangCode() {
    if (this.currentLang === 'bn') return 'bn-IN';
    if (this.currentLang === 'hi') return 'hi-IN';
    return 'en-IN';
  }

  setProcessing(flag) {
    this.isProcessing = !!flag;
    if (!this.isProcessing && this.isActive && !this.isMutedForTTS && !this.recognition) {
      this.spawnSession();
    }
  }

  recordSpokenText(text) {
    const clean = cleanTextForSpeech(text).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    const now = Date.now();
    this.recentSpoken = [
      ...this.recentSpoken.filter(item => now - item.at < 25000).slice(-5),
      { text: clean, tokens: clean.split(' ').filter(w => w.length >= 2), at: now }
    ];
  }

  isEchoOfBotSpeech(heardText) {
    const norm = cleanTextForSpeech(heardText).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (!norm) return true;

    // Explicit bot reply phrase signatures that must NEVER be fed back as commands
    if (
      /^(added \d|bill total is|ready to save|please confirm|sorry that failed|couldn t hear|hold on customer|alert |heads up |updated |good news)/i.test(norm) ||
      /(বানাতে হবে না|ঠিক শুনতে পাইনি|বিলটা সেভ করে|যোগ করা হলো|साफ सुनाई नहीं दिया)/.test(norm)
    ) {
      return true;
    }

    const heardTokens = norm.split(' ').filter(w => w.length >= 2);
    if (heardTokens.length === 0) return false;

    const now = Date.now();
    for (const spoken of this.recentSpoken) {
      if (now - spoken.at > 20000) continue;
      if (spoken.text.includes(norm) && heardTokens.length >= 2) return true;
      const overlap = heardTokens.filter(t => spoken.tokens.includes(t)).length;
      const ratio = overlap / heardTokens.length;
      if (ratio >= 0.65 && overlap >= 2) return true;
    }
    return false;
  }

  start() {
    if (this.isActive) return;
    this.isActive = true;
    this.restartCooldown = false;
    this.onStatus('listening');
    this.spawnSession();
  }

  stop() {
    this.isActive = false;
    this.restartCooldown = false;
    this.sessionSeq += 1;
    this.onStatus('idle');
    this.teardownRecognition();
  }

  teardownRecognition() {
    if (this.recognition) {
      try {
        this.recognition.onstart = null;
        this.recognition.onend = null;
        this.recognition.onerror = null;
        this.recognition.onresult = null;
        this.recognition.abort();
      } catch (e) {}
      this.recognition = null;
    }
  }

  toggle() {
    if (this.isActive) this.stop();
    else this.start();
  }

  restartWithLanguage(nextLang) {
    this.currentLang = nextLang;
    if (this.isActive) {
      this.stop();
      setTimeout(() => this.start(), 260);
    }
  }

  spawnSession() {
    if (!this.isActive || this.isMutedForTTS || this.isProcessing || this.restartCooldown) return;
    if (typeof window !== 'undefined' && window.speechSynthesis?.speaking) {
      setTimeout(() => this.spawnSession(), 350);
      return;
    }

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      this.isActive = false;
      this.onStatus('idle');
      this.onError('Web Speech API is not supported in this browser. Please use Google Chrome or Microsoft Edge.');
      return;
    }

    this.teardownRecognition();
    const mySeq = ++this.sessionSeq;
    this.processedResultKeys.clear();

    try {
      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 3;
      rec.lang = this.getLangCode();

      rec.onstart = () => {
        if (mySeq !== this.sessionSeq) return;
        this.onStatus('listening');
      };

      rec.onresult = (event) => {
        if (mySeq !== this.sessionSeq) return;
        if (this.isMutedForTTS || this.isProcessing || Date.now() < this.ttsCooldownUntil) return;
        if (typeof window !== 'undefined' && window.speechSynthesis?.speaking) return;

        let interim = '';
        let finalTxt = '';
        let lowConfidenceSkipped = false;

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const res = event.results[i];
          const primaryAlt = res[0];
          if (!primaryAlt || !primaryAlt.transcript) continue;

          if (res.isFinal) {
            const conf = typeof primaryAlt.confidence === 'number' ? primaryAlt.confidence : 0;
            // Filter out noisy background murmur when browser explicitly reports low confidence (< 0.42)
            if (conf > 0 && conf < 0.42) {
              lowConfidenceSkipped = true;
              continue;
            }
            const cleanPiece = primaryAlt.transcript.trim();
            const key = `${i}:${cleanPiece.toLowerCase()}`;
            if (this.processedResultKeys.has(key)) continue;
            this.processedResultKeys.add(key);
            if (cleanPiece) finalTxt += ` ${cleanPiece}`;
          } else {
            interim += primaryAlt.transcript;
          }
        }

        if (interim.trim()) this.onInterim(interim.trim());

        const clean = finalTxt.trim();
        if (!clean) {
          if (lowConfidenceSkipped) this.onNoiseFiltered();
          return;
        }

        // Drop acoustic echo of the assistant's own voice
        if (this.isEchoOfBotSpeech(clean)) {
          return;
        }

        // Longer debounce window (8.5s) prevents Chrome continuous replay/echo loops from re-adding the same bill item
        const now = Date.now();
        const normClean = clean.toLowerCase().replace(/\s+/g, ' ');
        if (normClean === this.lastText && (now - this.lastTime < 8500)) {
          return;
        }

        this.lastText = normClean;
        this.lastTime = now;
        this.onCommand(clean);
      };

      rec.onerror = (event) => {
        if (mySeq !== this.sessionSeq) return;
        if (event.error === 'no-speech' || event.error === 'aborted') return;
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          this.stop();
          this.onError('Microphone permission denied. Please allow microphone access in your browser settings.');
          return;
        }
        if (event.error === 'audio-capture') {
          this.stop();
          this.onError('No microphone detected. Please check your microphone device.');
          return;
        }
        if (event.error === 'network') {
          this.onError('Speech service requires an active internet connection in Chrome/Edge.');
        }
      };

      rec.onend = () => {
        if (mySeq !== this.sessionSeq) return;
        this.recognition = null;
        if (this.isActive && !this.isMutedForTTS && !this.isProcessing) {
          this.restartCooldown = true;
          setTimeout(() => {
            this.restartCooldown = false;
            if (mySeq === this.sessionSeq && this.isActive && !this.isMutedForTTS && !this.isProcessing) {
              this.spawnSession();
            }
          }, 350);
        }
      };

      this.recognition = rec;
      rec.start();
    } catch (err) {
      if (mySeq === this.sessionSeq && this.isActive && !this.isMutedForTTS && !this.isProcessing) {
        setTimeout(() => this.spawnSession(), 900);
      }
    }
  }

  speak(text, onDone) {
    const cleanSpeech = cleanTextForSpeech(text);
    this.recordSpokenText(cleanSpeech);
    if (!('speechSynthesis' in window) || !cleanSpeech) {
      if (onDone) onDone();
      return;
    }

    this.isMutedForTTS = true;
    this.sessionSeq += 1;
    this.teardownRecognition();

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanSpeech);
      const targetLang = this.getLangCode();
      utterance.lang = targetLang;
      utterance.rate = 1.05;
      try {
        const voices = window.speechSynthesis.getVoices() || [];
        const preferred = voices.find(v => v.lang === targetLang && /natural|google|microsoft/i.test(v.name))
          || voices.find(v => v.lang === targetLang)
          || voices.find(v => v.lang?.startsWith(targetLang.split('-')[0]));
        if (preferred) utterance.voice = preferred;
      } catch {}

      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        const waitSilent = () => {
          if (window.speechSynthesis?.speaking) {
            setTimeout(waitSilent, 180);
            return;
          }
          setTimeout(() => {
            this.isMutedForTTS = false;
            this.ttsCooldownUntil = Date.now() + 550;
            if (onDone) onDone();
            if (this.isActive && !this.isProcessing) this.spawnSession();
          }, 350);
        };
        setTimeout(waitSilent, 200);
      };

      utterance.onend = finish;
      utterance.onerror = finish;
      setTimeout(finish, Math.min(12000, Math.max(3000, cleanSpeech.length * 75)));
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      this.isMutedForTTS = false;
      if (this.isActive && !this.isProcessing) this.spawnSession();
    }
  }
}

/**
 * Direct Gemini Audio Engine (MediaRecorder + Adaptive Voice Activity Detection)
 * Captures foreground speech cleanly even in chaotic Indian markets mixing English, Bengali, and Hindi,
 * then sends audio directly to backend Gemini Multimodal API (/api/voice/audio).
 */
export class GeminiAudioEngine {
  constructor(options = {}) {
    this.currentLang = options.lang || 'en';
    this.onAudioReady = options.onAudioReady || (() => {});
    this.onStatus = options.onStatus || (() => {}); // 'idle' | 'calibrating' | 'listening' | 'recording' | 'processing'
    this.onLevel = options.onLevel || (() => {});
    this.onError = options.onError || (() => {});

    this.isActive = false;
    this.isMuted = false;
    this.stream = null;
    this.audioCtx = null;
    this.analyser = null;
    this.rafId = null;
    this.recorder = null;
    this.chunks = [];
    this.isRecordingSpeech = false;
    this.speechStartAt = 0;
    this.lastVoiceAt = 0;
    this.noiseFloor = 0.015;
    this.calibrationSamples = [];
    this.recentSpoken = [];
  }

  getLangCode() {
    if (this.currentLang === 'bn') return 'bn-IN';
    if (this.currentLang === 'hi') return 'hi-IN';
    return 'en-IN';
  }

  restartWithLanguage(nextLang) {
    this.currentLang = nextLang;
  }

  recordSpokenText(text) {
    const clean = cleanTextForSpeech(text).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    this.recentSpoken = [...this.recentSpoken.slice(-4), { text: clean, tokens: clean.split(' ').filter(w => w.length >= 2), at: Date.now() }];
  }

  isEchoOfBotSpeech(heardText) {
    const norm = cleanTextForSpeech(heardText || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    if (!norm) return true;
    const tokens = norm.split(' ').filter(w => w.length >= 2);
    if (!tokens.length) return false;
    const now = Date.now();
    for (const s of this.recentSpoken) {
      if (now - s.at > 18000) continue;
      if (s.text.includes(norm) && tokens.length >= 2) return true;
      const overlap = tokens.filter(t => s.tokens.includes(t)).length;
      if (overlap >= 2 && overlap / tokens.length >= 0.65) return true;
    }
    return false;
  }

  setProcessing(flag) {
    this.isMuted = !!flag;
    if (flag) {
      this.onStatus('processing');
    } else if (this.isActive && !window.speechSynthesis?.speaking) {
      this.onStatus('listening');
    }
  }

  speak(text, onDone) {
    const cleanSpeech = cleanTextForSpeech(text);
    this.recordSpokenText(cleanSpeech);
    if (!('speechSynthesis' in window) || !cleanSpeech) {
      if (onDone) onDone();
      return;
    }
    this.isMuted = true;
    if (this.isRecordingSpeech) this.discardRecording();

    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(cleanSpeech);
      const targetLang = this.getLangCode();
      utterance.lang = targetLang;
      utterance.rate = 1.05;
      try {
        const voices = window.speechSynthesis.getVoices() || [];
        const preferred = voices.find(v => v.lang === targetLang && /natural|google|microsoft/i.test(v.name))
          || voices.find(v => v.lang === targetLang)
          || voices.find(v => v.lang?.startsWith(targetLang.split('-')[0]));
        if (preferred) utterance.voice = preferred;
      } catch {}

      let finished = false;
      const finish = () => {
        if (finished) return;
        finished = true;
        const waitSilent = () => {
          if (window.speechSynthesis?.speaking) {
            setTimeout(waitSilent, 180);
            return;
          }
          setTimeout(() => {
            this.isMuted = false;
            if (this.isActive) this.onStatus('listening');
            if (onDone) onDone();
          }, 420);
        };
        setTimeout(waitSilent, 200);
      };

      utterance.onend = finish;
      utterance.onerror = finish;
      setTimeout(finish, Math.min(12000, Math.max(3000, cleanSpeech.length * 75)));
      window.speechSynthesis.speak(utterance);
    } catch {
      this.isMuted = false;
      if (this.isActive) this.onStatus('listening');
    }
  }

  async start() {
    if (this.isActive) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      this.onError('Direct audio recording is not supported in this browser. Switching to Browser Speech.');
      return false;
    }

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        }
      });

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.audioCtx = new AudioCtx();
      const source = this.audioCtx.createMediaStreamSource(this.stream);
      this.analyser = this.audioCtx.createAnalyser();
      this.analyser.fftSize = 1024;
      source.connect(this.analyser);

      this.isActive = true;
      this.isMuted = false;
      this.calibrationSamples = [];
      this.onStatus('calibrating');

      const calStart = Date.now();
      const buf = new Float32Array(this.analyser.fftSize);

      const tick = () => {
        if (!this.isActive || !this.analyser) return;
        this.analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        this.onLevel(rms);

        const now = Date.now();
        // Calibrate baseline market noise over first 450ms
        if (now - calStart < 450) {
          this.calibrationSamples.push(rms);
          this.rafId = requestAnimationFrame(tick);
          return;
        }
        if (this.calibrationSamples.length > 0 && now - calStart >= 450 && now - calStart < 600) {
          const avgNoise = this.calibrationSamples.reduce((a, b) => a + b, 0) / this.calibrationSamples.length;
          this.noiseFloor = Math.min(0.08, Math.max(0.012, avgNoise));
          this.calibrationSamples = [];
          if (!this.isMuted) this.onStatus('listening');
        }

        if (!this.isMuted && !window.speechSynthesis?.speaking) {
          const triggerThreshold = Math.max(0.022, this.noiseFloor * 1.9);
          const sustainThreshold = Math.max(0.016, this.noiseFloor * 1.45);

          if (!this.isRecordingSpeech) {
            if (rms >= triggerThreshold) {
              this.beginRecording();
            } else {
              // Slowly adapt noise floor when idle in changing bazaar noise
              this.noiseFloor = this.noiseFloor * 0.985 + Math.min(0.07, rms) * 0.015;
            }
          } else {
            if (rms >= sustainThreshold) {
              this.lastVoiceAt = now;
            }
            const elapsed = now - this.speechStartAt;
            const quietMs = now - this.lastVoiceAt;
            if (quietMs > 650 || elapsed > 12000) {
              this.finishAndEmitRecording();
            }
          }
        }

        this.rafId = requestAnimationFrame(tick);
      };

      this.rafId = requestAnimationFrame(tick);
      return true;
    } catch (err) {
      this.stop();
      this.onError(err?.message || 'Microphone access denied. Please allow mic permission.');
      return false;
    }
  }

  getSupportedMimeType() {
    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    for (const t of types) {
      if (MediaRecorder.isTypeSupported(t)) return t;
    }
    return '';
  }

  beginRecording() {
    if (!this.stream || this.isRecordingSpeech) return;
    try {
      const mimeType = this.getSupportedMimeType();
      this.chunks = [];
      const recOpts = mimeType ? { mimeType, audioBitsPerSecond: 16000 } : { audioBitsPerSecond: 16000 };
      try {
        this.recorder = new MediaRecorder(this.stream, recOpts);
      } catch {
        this.recorder = mimeType ? new MediaRecorder(this.stream, { mimeType }) : new MediaRecorder(this.stream);
      }
      this.recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) this.chunks.push(e.data);
      };
      this.recorder.start(150);
      this.isRecordingSpeech = true;
      this.speechStartAt = Date.now();
      this.lastVoiceAt = Date.now();
      this.onStatus('recording');
    } catch {
      this.isRecordingSpeech = false;
    }
  }

  discardRecording() {
    this.isRecordingSpeech = false;
    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.onstop = null;
        this.recorder.stop();
      } catch {}
    }
    this.recorder = null;
    this.chunks = [];
  }

  finishAndEmitRecording() {
    if (!this.isRecordingSpeech || !this.recorder) return;
    const duration = Date.now() - this.speechStartAt;
    const rec = this.recorder;
    const mime = rec.mimeType || 'audio/webm';
    this.isRecordingSpeech = false;
    this.recorder = null;

    if (duration < 380) {
      try { rec.onstop = null; rec.stop(); } catch {}
      this.chunks = [];
      if (this.isActive && !this.isMuted) this.onStatus('listening');
      return;
    }

    this.isMuted = true;
    this.onStatus('processing');

    rec.onstop = () => {
      const blob = new Blob(this.chunks, { type: mime });
      this.chunks = [];
      if (blob.size < 1200) {
        this.isMuted = false;
        if (this.isActive) this.onStatus('listening');
        return;
      }
      const reader = new FileReader();
      reader.onloadend = () => {
        const resultStr = String(reader.result || '');
        const base64 = resultStr.includes(',') ? resultStr.split(',')[1] : resultStr;
        this.onAudioReady(base64, mime.split(';')[0] || 'audio/webm');
      };
      reader.readAsDataURL(blob);
    };

    try {
      rec.stop();
    } catch {
      this.isMuted = false;
      if (this.isActive) this.onStatus('listening');
    }
  }

  flushAndSendNow() {
    if (this.isRecordingSpeech) {
      this.finishAndEmitRecording();
    }
  }

  stop() {
    this.isActive = false;
    this.isMuted = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = null;
    this.discardRecording();
    if (this.audioCtx) {
      try { this.audioCtx.close(); } catch {}
      this.audioCtx = null;
    }
    this.analyser = null;
    if (this.stream) {
      try { this.stream.getTracks().forEach(t => t.stop()); } catch {}
      this.stream = null;
    }
    this.onStatus('idle');
  }
}
