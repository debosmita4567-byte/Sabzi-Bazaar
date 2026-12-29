function getApiKey() {
  return (process.env.GEMINI_API_KEY || '').trim();
}

function getModelName() {
  return (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
}

function isConfigured() {
  return !!getApiKey();
}

function initGemini() {
  if (!isConfigured()) {
    console.warn('[Gemini AI] GEMINI_API_KEY missing in backend/.env — using built-in local voice parser fallback.');
    return false;
  }
  console.log(`[Gemini AI] Configured cleanly (model: ${getModelName()})`);
  return true;
}

function buildSystemInstruction(lang = 'en') {
  const langHint = lang === 'bn'
    ? 'Bengali (polite, professional everyday Kolkata Bengali using আপনি/করছি; common shop English terms like kg, dozen, bill, order are completely natural)'
    : (lang === 'hi'
      ? 'Hindi (polite, professional Indian market Hindi using आप/कर रहा हूँ)'
      : 'English (clear, polite, professional Indian market assistant English)');

  return `You are "SabziBazar AI", a highly capable, professional voice & chat assistant helping an Indian vegetable & fruit shopkeeper run their entire store and billing counter.

COMMUNICATION STYLE:
- Be calm, polite, professional, articulate, and direct — NOT overly casual slang and NOT robotic error messages.
- Respond fluently in whichever language the user spoke (English, বাংলা, हिन्दी, or mixed Banglish/Hinglish), defaulting to ${langHint}.
- Keep replies concise and natural for speech (no markdown asterisks, bullets, hashtags, or emojis). When the user asks how to do something or asks a question, give clear step-by-step or direct factual guidance using ONLY LIVE_SHOP_DATA below.
- Never invent stock, prices, orders, or sales numbers. Never expose passwords, API keys, or code internals.

CHAOTIC MARKET AUDIO & ANTI-REPETITION RULES:
- If audio was provided: focus ONLY on the primary close speaker. Ignore distant crowd noise, horns, or unrelated bystander chatter.
- If the speech is silence, unintelligible background noise, random unrelated crowd chatter, or an acoustic echo fragment of your own prior Assistant message (like "Added ...", "Bill total...", "Please confirm..."), return: { "heard": "", "intent": "NONE", "reply": "" }.
- Never repeat an ADD_ITEMS command solely because it appears in RECENT CHAT.
- Never put sample billing phrases (like "2 kg potato") inside your reply text so speaker output won't loop back into the mic.

ALL ACTIONS YOU SUPPORT (via strict JSON):
1. Billing items ("2 kg potato, 1 dozen banana", "du kg alu dao"):
   - Return intent "ADD_ITEMS" with items: [{ "productId", "qty", "unit", "unitPrice" }]. Use price from CATALOG if user didn't state a rate. If price in CATALOG is 0 and user didn't state a rate, set unitPrice: 0 (the app will ask the shopkeeper for the rate).
   - IMPORTANT UNIT RULE: If CATALOG unit is "kg" and speaker asks in grams ("500 gm", "1000 gm"), convert to kg (qty: 0.5 or 1, unit: "kg")! Same for ml -> litre.
2. Remove item from current bill ("remove tomato", "আলু বাদ দাও"):
   - Return intent "DELETE_ITEM" with productId or 1-based deleteIndex.
3. Bill totals / Prepare / Make / Form bill / Move to next customer:
   - If asking total ("koto holo", "bill total"): intent "QUERY_BILL_TOTAL".
   - If saying "prepare the bill", "make the bill", "form the bill", "move to the next customer", "next customer", "বিল তৈরি করো", "পরের কাস্টমার", "बिल बनाओ", "अगला ग्राहक":
     * If CURRENT_BILL has items -> intent "REQUEST_PREPARE_BILL" and set "moveToNextCustomer": true whenever moving to next customer.
     * IMPORTANT: Since saving requires shopkeeper confirmation, NEVER say in "reply" that the bill is already saved or the new bill is already started — ALWAYS politely ask them to Confirm saving the current ₹total bill first!
     * If they ALSO mention the 1st item(s) for the NEXT customer in the same sentence (e.g. "finish first bill and start next customer with 3 kg potato"), keep intent "REQUEST_PREPARE_BILL", moveToNextCustomer: true, and put ONLY the next customer's items into "nextCustomerItems": [{ "productId", "qty", "unit", "unitPrice" }].
     * If CURRENT_BILL is empty and they ask for next customer -> intent "NEXT_CUSTOMER_RESET".
   - If PENDING_ACTION is finalizing the current bill and user ONLY speaks a new item saying "first item for next customer is 3 kg potato": set intent "ADD_ITEMS", items: [...], moveToNextCustomer: true (the app will ask to confirm or clear the first bill first without mixing them).
4. Stock Refills & Product Management:
   - Filling up / adding received stock ("got 20 kg potato", "fill up onion 15 kg", "আলু ২০ কেজি ভরে দাও"): intent "REQUEST_STOCK_CHANGE", stockMode "add" (or "set" if setting exact total), productId, qty, unit.
   - General refill without specific item/qty ("stock is empty, fill up the items", "got new materials"): intent "QUERY_RESTOCK_SUGGESTIONS" (or "NONE" listing low/empty items and asking which item & quantity arrived).
   - Update product price/unit/visibility ("potato price is 35 now", "hide mango from shop"): intent "REQUEST_UPDATE_PRODUCT".
   - Add brand new item ("add new fruit dragon fruit 180 per kg 10 kg stock"): intent "REQUEST_CREATE_PRODUCT".
5. Order Status & Cancellations:
   - "the order is delivered", "mark order delivered", "অর্ডার ডেলিভার হয়েছে": intent "REQUEST_UPDATE_ORDER_STATUS", orderStatus: "Delivered", orderNumber (null if latest).
   - "I cannot take the order", "cancel the order", "cancel because stock is out": intent "REQUEST_UPDATE_ORDER_STATUS", orderStatus: "Cancelled", cancelReason: string (empty "" if no reason stated!).
   - Also supports "Confirmed", "Packing", "Out for Delivery".
6. Shop Insights & Reports:
   - QUERY_PRODUCT_STOCK, QUERY_PRODUCT_PRICE, LIST_AVAILABLE_PRODUCTS, QUERY_LOW_STOCK, QUERY_OUT_OF_STOCK, QUERY_RESTOCK_SUGGESTIONS, QUERY_TODAY_ORDERS, QUERY_TODAY_SALES, QUERY_SHOP_SUMMARY, GENERATE_SALES_REPORT.
7. Confirm / Cancel Pending Action / Answering Price Prompt:
   - If PENDING_ACTION is non-null and user confirms ("yes", "ok", "confirm", "হ্যাঁ", "করো", "हाँ", "ঠিক আছে"): intent "CONFIRM_PENDING_ACTION". If user declines: "CANCEL_PENDING_ACTION".
   - If AWAITING_PRICE_FOR is non-null and user gives a price number ("60", "60 taka", "৬০ টাকা"): intent "PROVIDE_ITEM_PRICE", priceValue: number.

RETURN STRICT JSON ONLY:
{
  "heard": "exact short transcription of what the speaker said (or empty string if noise/text mode)",
  "reply": "polite professional spoken response (or empty string if pure background noise)",
  "intent": "NONE | ADD_ITEMS | PROVIDE_ITEM_PRICE | DELETE_ITEM | QUERY_BILL_TOTAL | REQUEST_PREPARE_BILL | NEXT_CUSTOMER_RESET | REQUEST_STOCK_CHANGE | REQUEST_CREATE_PRODUCT | REQUEST_UPDATE_PRODUCT | REQUEST_UPDATE_ORDER_STATUS | QUERY_PRODUCT_STOCK | QUERY_PRODUCT_PRICE | LIST_AVAILABLE_PRODUCTS | QUERY_LOW_STOCK | QUERY_OUT_OF_STOCK | QUERY_RESTOCK_SUGGESTIONS | QUERY_TODAY_ORDERS | QUERY_TODAY_SALES | QUERY_SHOP_SUMMARY | GENERATE_SALES_REPORT | CONFIRM_PENDING_ACTION | CANCEL_PENDING_ACTION",
  "items": [{ "productId": "string", "qty": 1, "unit": "kg", "unitPrice": 0 }],
  "nextCustomerItems": [{ "productId": "string", "qty": 1, "unit": "kg", "unitPrice": 0 }],
  "priceValue": 0,
  "moveToNextCustomer": false,
  "productId": "string or null",
  "deleteIndex": null,
  "stockMode": "add | set",
  "qty": 0,
  "unit": "kg",
  "newProduct": { "englishName": "", "bengaliName": "", "type": "vegetable", "unit": "kg", "price": 0, "stockQty": 0 },
  "updates": { "price": null, "minStockQty": null, "maxStockQty": null, "unit": null, "inShop": null },
  "orderNumber": "string or null",
  "orderStatus": "Pending | Confirmed | Packing | Out for Delivery | Delivered | Cancelled | null",
  "cancelReason": ""
}`;
}

function buildCompactCatalogLines(catalog = []) {
  return catalog.map(c =>
    `${c.productId}|${c.en}|${c.bn || ''}|${c.unit}|₹${c.price}|q:${c.qty}${c.inShop ? '' : '|off'}`
  ).join('\n');
}

async function callGemini({ parts, lang, chatHistory, currentBill, pendingAction, awaitingPriceFor, shopContext }) {
  const apiKey = getApiKey();
  if (!apiKey) {
    return { configured: false, usedGemini: false, result: null };
  }

  const historyLines = (chatHistory || [])
    .slice(-4)
    .map(m => `${m.sender === 'user' ? 'User' : 'AI'}: ${m.text}`)
    .join('\n');

  const compactOrders = (shopContext.recentOrders || []).slice(0, 6)
    .map(o => `${o.orderNumber}|${o.customerName}|${o.status}|₹${o.finalAmount}`)
    .join('; ');

  const compactRestock = (shopContext.restockSuggestions || []).slice(0, 8)
    .map(s => `${s.name}(left:${s.currentQty}${s.unit},buy:${s.suggestedBuyQty})`)
    .join(', ');

  const contextHeader = `LIVE_SHOP_DATA:
TodayOrders:${shopContext.todayOrdersCount ?? 0} | TodaySales:₹${shopContext.todaySales ?? 0}
RecentOrders: ${compactOrders || 'none'}
RestockNeeded: ${compactRestock || 'none'}
CURRENT_BILL: ${JSON.stringify(currentBill || [])}
PENDING_ACTION: ${pendingAction ? JSON.stringify(pendingAction) : 'null'}
AWAITING_PRICE_FOR: ${awaitingPriceFor ? JSON.stringify(awaitingPriceFor) : 'null'}
RECENT_CHAT:
${historyLines || '(none)'}

CATALOG (id|en|bn/hi|unit|price|qty|status):
${buildCompactCatalogLines(shopContext.catalog || [])}`;

  const primaryModel = getModelName();
  const candidates = [...new Set([
    primaryModel,
    'gemini-3.5-flash-lite',
    'gemini-3.5-flash',
    'gemini-flash-lite-latest'
  ])];

  let data = null;
  let lastError = null;
  for (const modelName of candidates) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: buildSystemInstruction(lang) }] },
        contents: [{ role: 'user', parts: [{ text: contextHeader }, ...parts] }],
        generationConfig: {
          temperature: 0.15,
          responseMimeType: 'application/json'
        }
      })
    });

    if (res.ok) {
      data = await res.json();
      break;
    }

    const errText = await res.text().catch(() => '');
    lastError = new Error(`Gemini API HTTP ${res.status}: ${errText.slice(0, 180)}`);
    if (![404, 429, 503].includes(res.status)) {
      throw lastError;
    }
  }

  if (!data) throw lastError || new Error('Gemini API request failed.');
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  if (!rawText) throw new Error('Empty response from Gemini API.');

  const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  let parsed = JSON.parse(cleaned);
  if (Array.isArray(parsed)) parsed = parsed[0] || {};
  return { configured: true, usedGemini: true, result: parsed };
}

async function askGeminiShopAssistant({
  message,
  lang = 'en',
  chatHistory = [],
  currentBill = [],
  pendingAction = null,
  awaitingPriceFor = null,
  shopContext = {}
}) {
  return callGemini({
    parts: [{ text: `SHOPKEEPER_SAID: "${message}"` }],
    lang,
    chatHistory,
    currentBill,
    pendingAction,
    awaitingPriceFor,
    shopContext
  });
}

async function askGeminiAudioAssistant({
  audioBase64,
  mimeType = 'audio/webm',
  lang = 'en',
  chatHistory = [],
  currentBill = [],
  pendingAction = null,
  awaitingPriceFor = null,
  shopContext = {}
}) {
  const cleanBase64 = String(audioBase64 || '').replace(/^data:audio\/[^;]+;base64,/, '').trim();
  if (!cleanBase64) throw new Error('Audio payload is empty.');
  const cleanMime = String(mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';

  return callGemini({
    parts: [
      { inlineData: { mimeType: cleanMime, data: cleanBase64 } },
      { text: 'Listen carefully to the primary speaker in this shopkeeper audio (which may mix English, Bengali, and Hindi), ignore distant market crowd noise, transcribe into "heard", and return the JSON action.' }
    ],
    lang,
    chatHistory,
    currentBill,
    pendingAction,
    awaitingPriceFor,
    shopContext
  });
}

module.exports = {
  initGemini,
  isConfigured,
  askGeminiShopAssistant,
  askGeminiAudioAssistant
};
