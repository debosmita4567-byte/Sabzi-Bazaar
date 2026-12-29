import React, { useState, useEffect, useRef } from 'react';
import { apiRequest } from '../config/api';
import {
  ContinuousSpeechEngine,
  GeminiAudioEngine,
  getFriendlyFallbackReply,
  isSimpleFastCommand,
  normalizeUnitAndQty,
  parseVoiceUtterance
} from '../utils/voiceEngine';
import { generateBillPDF } from '../utils/pdfGenerator';

export default function VoicePOS({ products, lang, preloadedOrder, onClearPreload, onRefreshAll }) {
  const [audioMode, setAudioMode] = useState('gemini'); // 'gemini' | 'browser'
  const [audioStatus, setAudioStatus] = useState('idle'); // 'idle' | 'calibrating' | 'listening' | 'recording' | 'processing'
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('"Click START MIC and speak naturally in English, বাংলা, or हिन्दी."');
  const [micError, setMicError] = useState('');
  const [geminiEnabled, setGeminiEnabled] = useState(null);
  const [billItems, setBillItems] = useState([]);
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [discount, setDiscount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('Cash at Store');
  const [lastGeneratedBill, setLastGeneratedBill] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);
  const [awaitingPricePrompt, setAwaitingPricePrompt] = useState(null);
  const [overStockOffer, setOverStockOffer] = useState(null);
  const [busy, setBusy] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [voiceReplyEnabled, setVoiceReplyEnabled] = useState(true);
  const [messages, setMessages] = useState([
    {
      sender: 'bot',
      text: 'Namaskar! Speak naturally in English, Bengali, or Hindi (e.g. billing items, making the bill & moving to the next customer, filling stock, or updating orders). How can I assist you?'
    }
  ]);

  const speechRef = useRef(null);
  const geminiAudioRef = useRef(null);
  const audioModeRef = useRef(audioMode);
  const productsRef = useRef(products);
  const pendingRef = useRef(pendingAction);
  const awaitingPriceRef = useRef(awaitingPricePrompt);
  const billItemsRef = useRef(billItems);
  const customerNameRef = useRef(customerName);
  const customerPhoneRef = useRef(customerPhone);
  const discountRef = useRef(discount);
  const paymentMethodRef = useRef(paymentMethod);
  const messagesRef = useRef(messages);
  const voiceReplyRef = useRef(voiceReplyEnabled);
  const consecutiveUnknownRef = useRef(0);
  const lastMicAddRef = useRef({ sig: '', at: 0 });
  const actionLockRef = useRef(false);
  const handleCommandRef = useRef(null);
  const handleAudioReadyRef = useRef(null);
  const messagesEndRef = useRef(null);

  audioModeRef.current = audioMode;
  productsRef.current = products;
  pendingRef.current = pendingAction;
  awaitingPriceRef.current = awaitingPricePrompt;
  billItemsRef.current = billItems;
  customerNameRef.current = customerName;
  customerPhoneRef.current = customerPhone;
  discountRef.current = discount;
  paymentMethodRef.current = paymentMethod;
  messagesRef.current = messages;
  voiceReplyRef.current = voiceReplyEnabled;

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    apiRequest('/api/health')
      .then(res => {
        const hasGemini = !!res?.integrations?.gemini;
        setGeminiEnabled(hasGemini);
        if (!hasGemini) setAudioMode('browser');
      })
      .catch(() => {
        setGeminiEnabled(false);
        setAudioMode('browser');
      });
  }, []);

  useEffect(() => {
    if (preloadedOrder) {
      setCustomerName(preloadedOrder.customerName || 'Walk-in Customer');
      setCustomerPhone(preloadedOrder.customerPhone || '');
      setBillItems(
        (preloadedOrder.items || []).map((it, idx) => ({
          lineId: `pre_${idx}_${Date.now()}`,
          product: it.product,
          productId: it.productId,
          name: it.name,
          qty: it.qty,
          unit: it.unit,
          unitPrice: it.unitPrice || 0,
          total: it.total || 0
        }))
      );
      pushBot(`Loaded order ${preloadedOrder.orderNumber} into the counter bill.`);
      onClearPreload?.();
    }
  }, [preloadedOrder]);

  useEffect(() => {
    speechRef.current = new ContinuousSpeechEngine({
      lang,
      onInterim: (txt) => setTranscript(`"${txt}..."`),
      onCommand: (txt) => {
        setTranscript(`"${txt}"`);
        handleCommandRef.current?.(txt, false);
      },
      onStatus: (s) => {
        if (audioModeRef.current === 'browser') {
          setIsListening(s === 'listening');
          setAudioStatus(s === 'listening' ? 'listening' : 'idle');
        }
      },
      onError: (err) => setMicError(err),
      onNoiseFiltered: () => setTranscript('(Background noise filtered — speak clearly near the mic)')
    });

    geminiAudioRef.current = new GeminiAudioEngine({
      lang,
      onStatus: (s) => {
        if (audioModeRef.current === 'gemini') {
          setAudioStatus(s);
          setIsListening(s !== 'idle');
        }
      },
      onAudioReady: (audioBase64, mimeType) => {
        handleAudioReadyRef.current?.(audioBase64, mimeType);
      },
      onError: (err) => {
        setMicError(err);
        // Auto-fallback to browser Web Speech if MediaRecorder isn't supported on this device
        if (/not supported/i.test(err)) {
          setAudioMode('browser');
        }
      }
    });

    return () => {
      speechRef.current?.stop();
      geminiAudioRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    speechRef.current?.restartWithLanguage(lang);
    geminiAudioRef.current?.restartWithLanguage(lang);
  }, [lang]);

  function getActiveEngine() {
    return audioModeRef.current === 'gemini' ? geminiAudioRef.current : speechRef.current;
  }

  function pushUser(text) {
    setMessages(prev => [...prev.slice(-45), { sender: 'user', text }]);
  }

  function pushBot(text, speakOut = true) {
    setMessages(prev => [...prev.slice(-45), { sender: 'bot', text }]);
    speechRef.current?.recordSpokenText(text);
    geminiAudioRef.current?.recordSpokenText(text);
    if (speakOut && voiceReplyRef.current) {
      getActiveEngine()?.speak(text);
    }
  }

  function getRemainingForBilling(product) {
    const inBill = billItemsRef.current
      .filter(it => it.productId === product.productId)
      .reduce((sum, it) => sum + (Number(it.qty) || 0), 0);
    return Math.max(0, Math.round(((product.stockQty || 0) - inBill) * 100) / 100);
  }

  function addValidatedLine(line, qtyToAdd) {
    const rate = line.unitPrice > 0 ? line.unitPrice : (line.product.price || 0);
    const lineTotal = Math.round(qtyToAdd * rate * 100) / 100;
    const newLine = {
      lineId: `line_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      product: line.product._id,
      productId: line.product.productId,
      name: line.name,
      qty: qtyToAdd,
      unit: line.unit,
      unitPrice: rate,
      total: lineTotal
    };

    const nextItems = (() => {
      const prev = billItemsRef.current;
      const existing = prev.find(i => i.productId === newLine.productId && i.unit === newLine.unit);
      if (existing) {
        return prev.map(i => i === existing ? {
          ...i,
          qty: Math.round((i.qty + newLine.qty) * 100) / 100,
          unitPrice: newLine.unitPrice > 0 ? newLine.unitPrice : i.unitPrice,
          total: Math.round((i.qty + newLine.qty) * (newLine.unitPrice > 0 ? newLine.unitPrice : i.unitPrice) * 100) / 100
        } : i);
      }
      return [...prev, newLine];
    })();

    billItemsRef.current = nextItems;
    setBillItems(nextItems);
    if (pendingRef.current?.type === 'FINALIZE_BILL') {
      setPendingAction(null);
    }

    const remainingAfter = Math.max(0, Math.round(((line.product.stockQty || 0) - qtyToAdd) * 100) / 100);
    const newGrandTotal = nextItems.reduce((s, i) => s + (i.total || 0), 0);

    if (lang === 'bn') {
      if (remainingAfter <= 0) {
        return `${qtyToAdd} ${line.unit} ${line.spokenName} বিলে যোগ করা হয়েছে (₹${lineTotal.toFixed(0)})। সতর্কতা: ${line.spokenName}-এর স্টক শেষ হয়ে গেছে। মোট বিল ₹${newGrandTotal.toFixed(0)}।`;
      }
      if (remainingAfter <= (line.product.minStockQty || 5)) {
        return `${qtyToAdd} ${line.unit} ${line.spokenName} যোগ হয়েছে (₹${lineTotal.toFixed(0)})। জানিয়ে রাখছি, স্টকে আর মাত্র ${remainingAfter} ${line.product.unit} বাকি আছে। মোট বিল ₹${newGrandTotal.toFixed(0)}।`;
      }
      return `${qtyToAdd} ${line.unit} ${line.spokenName} (₹${lineTotal.toFixed(0)}) যোগ হয়েছে। মোট বিল ₹${newGrandTotal.toFixed(0)}।`;
    }
    if (lang === 'hi') {
      if (remainingAfter <= 0) {
        return `${qtyToAdd} ${line.unit} ${line.spokenName} बिल में जोड़ दिया है (₹${lineTotal.toFixed(0)})। ध्यान दें, इसका स्टॉक अब खत्म हो गया है। कुल बिल ₹${newGrandTotal.toFixed(0)}।`;
      }
      if (remainingAfter <= (line.product.minStockQty || 5)) {
        return `${qtyToAdd} ${line.unit} ${line.spokenName} जोड़ दिया है (₹${lineTotal.toFixed(0)})। स्टॉक में अब केवल ${remainingAfter} ${line.product.unit} बचा है। कुल बिल ₹${newGrandTotal.toFixed(0)}।`;
      }
      return `${qtyToAdd} ${line.unit} ${line.spokenName} (₹${lineTotal.toFixed(0)}) जोड़ दिया है। कुल बिल ₹${newGrandTotal.toFixed(0)}।`;
    }
    if (remainingAfter <= 0) {
      return `Added ${qtyToAdd} ${line.unit} ${line.spokenName} (₹${lineTotal.toFixed(0)}). Reminder: ${line.product.englishName} stock is now empty — please restock soon. Bill total: ₹${newGrandTotal.toFixed(0)}.`;
    }
    if (remainingAfter <= (line.product.minStockQty || 5)) {
      return `Added ${qtyToAdd} ${line.unit} ${line.spokenName} (₹${lineTotal.toFixed(0)}). Friendly reminder: only ${remainingAfter} ${line.product.unit} left in stock. Bill total: ₹${newGrandTotal.toFixed(0)}.`;
    }
    return `Added ${qtyToAdd} ${line.unit} ${line.spokenName} for ₹${lineTotal.toFixed(0)}. Bill total is ₹${newGrandTotal.toFixed(0)}.`;
  }

  async function executeConfirmedAction(actionToRun) {
    const action = actionToRun || pendingRef.current;
    if (!action || actionLockRef.current) return;

    actionLockRef.current = true;
    setBusy(true);
    setPendingAction(null);

    try {
      if (action.type === 'STOCK_CHANGE') {
        const body = action.mode === 'set'
          ? { setQty: action.qty, reason: 'voice_command', note: `Voice confirmed set to ${action.qty} ${action.unit}` }
          : { deltaQty: action.qty, reason: 'voice_command', note: `Voice confirmed +${action.qty} ${action.unit}` };

        const data = await apiRequest(`/api/products/${action.product._id}/stock`, {
          method: 'POST',
          body: JSON.stringify(body)
        });
        pushBot(`Updated! ${action.product.englishName} stock is now ${data.product.stockQty} ${data.product.unit} (${data.product.stockStatus}).`);
        onRefreshAll?.();
      } else if (action.type === 'CREATE_PRODUCT') {
        const data = await apiRequest('/api/products', {
          method: 'POST',
          body: JSON.stringify({ ...action.productData, inShop: true })
        });
        pushBot(`Added ${data.product.englishName} to your shop at ₹${data.product.price} per ${data.product.unit} with ${data.product.stockQty} ${data.product.unit} stock.`);
        onRefreshAll?.();
      } else if (action.type === 'UPDATE_PRODUCT') {
        const data = await apiRequest(`/api/products/${action.product._id}`, {
          method: 'PATCH',
          body: JSON.stringify(action.updates)
        });
        pushBot(`Updated ${data.product.englishName} (₹${data.product.price}/${data.product.unit}, ${data.product.inShop ? 'visible in shop' : 'hidden from shop'}).`);
        onRefreshAll?.();
      } else if (action.type === 'UPDATE_ORDER_STATUS') {
        const body = { status: action.status };
        if (action.reason) body.reason = action.reason;
        const data = await apiRequest(`/api/orders/${action.order._id}/status`, {
          method: 'PATCH',
          body: JSON.stringify(body)
        });
        const reasonNote = action.status === 'Cancelled' && action.reason ? ` (${action.reason})` : '';
        pushBot(`Order ${data.order.orderNumber} is now marked as ${data.order.status}${reasonNote}.`);
        onRefreshAll?.();
      } else if (action.type === 'FINALIZE_BILL') {
        const data = await apiRequest('/api/orders', {
          method: 'POST',
          body: JSON.stringify(action.payload)
        });
        setLastGeneratedBill(data.bill);
        billItemsRef.current = [];
        setBillItems([]);
        setDiscount(0);
        setCustomerName('Walk-in Customer');
        setCustomerPhone('');
        setOverStockOffer(null);
        setAwaitingPricePrompt(null);
        const nextMsg = lang === 'bn'
          ? `বিল ${data.bill.invoiceNumber} (মোট ₹${data.bill.finalAmount.toFixed(2)}) সেভ করা হয়েছে এবং স্টক আপডেট হয়েছে। পরবর্তী কাস্টমারের জন্য নতুন বিল প্রস্তুত।`
          : (lang === 'hi'
            ? `बिल ${data.bill.invoiceNumber} (कुल ₹${data.bill.finalAmount.toFixed(2)}) सेव हो गया है और स्टॉक अपडेट कर दिया गया है। अगले ग्राहक का नया बिल तैयार है।`
            : `Bill ${data.bill.invoiceNumber} for ₹${data.bill.finalAmount.toFixed(2)} is saved and stock has been updated. Ready for the next customer.`);
        pushBot(nextMsg, !(action.queuedNextItems?.length));
        onRefreshAll?.();
        if (action.queuedNextItems?.length > 0) {
          await processBillAdditionLines(action.queuedNextItems, [nextMsg]);
        }
      }
    } catch (err) {
      pushBot(`Sorry, that failed: ${err.message}`);
    } finally {
      actionLockRef.current = false;
      setBusy(false);
    }
  }

  function requestBillConfirmation(customPrompt, moveToNextCustomer = false, nextCustomerItems = []) {
    const items = billItemsRef.current;
    if (items.length === 0) {
      if (moveToNextCustomer) {
        setCustomerName('Walk-in Customer');
        setCustomerPhone('');
        setDiscount(0);
        setAwaitingPricePrompt(null);
        if (nextCustomerItems.length > 0) {
          processBillAdditionLines(nextCustomerItems);
          return;
        }
        pushBot(lang === 'bn'
          ? 'কাউন্টার পরিষ্কার করা হয়েছে, পরবর্তী কাস্টমারের জন্য প্রস্তুত।'
          : (lang === 'hi' ? 'काउंटर साफ है, अगले ग्राहक के लिए तैयार हैं।' : 'Counter cleared and ready for the next customer.'));
        return;
      }
      pushBot(lang === 'bn'
        ? 'বিল এখনো খালি আছে — আগে সবজি বা ফলের নাম বলুন, তারপর বিল তৈরি করছি।'
        : (lang === 'hi' ? 'बिल अभी खाली है — कृपया पहले सामान के नाम बताएं।' : 'The bill is empty right now. Please tell me which items the customer is buying first.'));
      return;
    }

    for (const item of items) {
      const liveProd = productsRef.current.find(p => p._id === item.product || p.productId === item.productId);
      if (liveProd && liveProd.stockQty < item.qty) {
        pushBot(`Hold on — customer ordered ${item.qty} ${item.unit} of ${liveProd.englishName}, but only ${liveProd.stockQty} ${liveProd.unit} is left in stock.`);
        return;
      }
    }

    const sub = items.reduce((s, i) => s + (i.total || 0), 0);
    const disc = Number(discountRef.current) || 0;
    const total = Math.max(0, Math.round((sub - disc) * 100) / 100);

    const payload = {
      source: 'pos_counter',
      customerName: customerNameRef.current || 'Walk-in Customer',
      customerPhone: customerPhoneRef.current || '',
      deliveryType: 'counter',
      paymentMethod: paymentMethodRef.current,
      discount: disc,
      items: items.map(i => ({
        product: i.product,
        productId: i.productId,
        name: i.name,
        qty: i.qty,
        unit: i.unit,
        unitPrice: i.unitPrice
      }))
    };

    const queuedSummary = nextCustomerItems.length > 0
      ? ` (+ then start next customer with ${nextCustomerItems.map(n => `${n.qty} ${n.unit} ${n.spokenName}`).join(', ')})`
      : '';
    const label = `Save bill for ${items.length} items totaling ₹${total.toFixed(2)} (${paymentMethodRef.current}) & deduct stock${queuedSummary}?`;
    setPendingAction({
      id: Date.now(),
      type: 'FINALIZE_BILL',
      payload,
      moveToNextCustomer,
      queuedNextItems: nextCustomerItems,
      label
    });

    if (lang === 'bn') {
      const nextPart = nextCustomerItems.length > 0
        ? ` এবং এরপরে নতুন কাস্টমারের জন্য ${nextCustomerItems.map(n => `${n.qty} ${n.unit} ${n.spokenName}`).join(', ')} যোগ করবো`
        : (moveToNextCustomer ? ' এবং পরের কাস্টমারের বিল শুরু করবো' : '');
      pushBot(`${items.length}টি আইটেমের মোট বিল ₹${total.toFixed(0)} টাকা হয়েছে। আমি কি এই বিলটি সেভ করে স্টক আপডেট করবো${nextPart}? অনুগ্রহ করে Confirm বলুন বা Confirm বাটনে ক্লিক করুন।`);
    } else if (lang === 'hi') {
      const nextPart = moveToNextCustomer ? ' और अगले ग्राहक का बिल शुरू करूँ' : '';
      pushBot(`${items.length} आइटम का कुल बिल ₹${total.toFixed(0)} हुआ है। क्या मैं इस बिल को सेव करके स्टॉक अपडेट करूँ${nextPart}? कृपया Confirm बोलें या दबाएं।`);
    } else {
      const nextPart = nextCustomerItems.length > 0
        ? ` and then start the next customer with ${nextCustomerItems.map(n => `${n.qty} ${n.unit} ${n.spokenName}`).join(', ')}`
        : (moveToNextCustomer ? ' and start the next customer' : '');
      pushBot(`This bill has ${items.length} items totaling ₹${total.toFixed(2)}. Please Confirm to save this bill & deduct stock${nextPart}.`);
    }
  }

  async function fetchFreshProducts() {
    try {
      const res = await apiRequest('/api/products');
      return res.products || productsRef.current;
    } catch {
      return productsRef.current;
    }
  }

  function buildMappedLines(rawItems = [], liveProducts = []) {
    const findProd = (id) => liveProducts.find(p => p.productId === id) || null;
    const lines = [];
    for (const it of rawItems || []) {
      const product = findProd(it.productId);
      if (!product) continue;
      const norm = normalizeUnitAndQty(product, Number(it.qty) || 1, it.unit || product.unit || 'kg');
      const unitPrice = (Number(it.unitPrice) > 0) ? Number(it.unitPrice) : (product.price || 0);
      const spokenName = lang === 'bn'
        ? product.bengaliName
        : (lang === 'hi' ? (product.hindiName || product.englishName) : product.englishName);
      lines.push({
        product,
        name: `${product.englishName} – ${product.bengaliName}`,
        spokenName,
        qty: norm.qty,
        unit: norm.unit,
        unitPrice,
        total: Math.round(norm.qty * unitPrice * 100) / 100
      });
    }
    return lines;
  }

  function mapGeminiResultToParsed(aiRes, liveProducts) {
    const findProd = (id) => liveProducts.find(p => p.productId === id) || null;
    const intent = aiRes.intent || 'NONE';

    if (intent === 'ADD_ITEMS' && Array.isArray(aiRes.items)) {
      return {
        intent: 'ADD_ITEMS',
        items: buildMappedLines(aiRes.items, liveProducts),
        moveToNextCustomer: !!aiRes.moveToNextCustomer,
        aiReply: aiRes.reply
      };
    }

    if (intent === 'PROVIDE_ITEM_PRICE') {
      return { intent: 'PROVIDE_ITEM_PRICE', priceValue: Number(aiRes.priceValue) || 0, aiReply: aiRes.reply };
    }

    if (intent === 'REQUEST_PREPARE_BILL') {
      return {
        intent: 'REQUEST_PREPARE_BILL',
        moveToNextCustomer: !!aiRes.moveToNextCustomer,
        nextCustomerItems: buildMappedLines(aiRes.nextCustomerItems || [], liveProducts),
        aiReply: aiRes.reply
      };
    }

    if (intent === 'NEXT_CUSTOMER_RESET') {
      return { intent: 'NEXT_CUSTOMER_RESET', aiReply: aiRes.reply };
    }

    if (intent === 'REQUEST_STOCK_CHANGE') {
      const product = findProd(aiRes.productId);
      if (product && Number(aiRes.qty) > 0) {
        return {
          intent: 'REQUEST_STOCK_CHANGE',
          mode: aiRes.stockMode === 'set' ? 'set' : 'add',
          product,
          qty: Number(aiRes.qty),
          unit: aiRes.unit || product.unit || 'kg',
          aiReply: aiRes.reply
        };
      }
    }

    if (intent === 'REQUEST_UPDATE_PRODUCT') {
      const product = findProd(aiRes.productId);
      if (product && aiRes.updates) {
        const cleanUpdates = {};
        for (const [k, v] of Object.entries(aiRes.updates)) {
          if (v !== null && v !== undefined && v !== '') cleanUpdates[k] = v;
        }
        if (Object.keys(cleanUpdates).length > 0) {
          return { intent: 'REQUEST_UPDATE_PRODUCT', product, updates: cleanUpdates, aiReply: aiRes.reply };
        }
      }
    }

    if (intent === 'REQUEST_CREATE_PRODUCT' && aiRes.newProduct?.englishName) {
      return { intent: 'REQUEST_CREATE_PRODUCT', productData: aiRes.newProduct, aiReply: aiRes.reply };
    }

    if (intent === 'REQUEST_UPDATE_ORDER_STATUS' && aiRes.orderStatus) {
      return {
        intent: 'REQUEST_UPDATE_ORDER_STATUS',
        orderNumber: aiRes.orderNumber || null,
        useLatest: !aiRes.orderNumber,
        status: aiRes.orderStatus,
        cancelReason: aiRes.cancelReason || '',
        aiReply: aiRes.reply
      };
    }

    if (intent === 'DELETE_ITEM') {
      return {
        intent: 'DELETE_ITEM',
        product: findProd(aiRes.productId),
        targetIndex: aiRes.deleteIndex || null,
        aiReply: aiRes.reply
      };
    }

    return {
      intent,
      product: findProd(aiRes.productId),
      aiReply: aiRes.reply
    };
  }

  function promptForMissingPrice(line, remainingLines = []) {
    setAwaitingPricePrompt({ line, qty: line.qty, remainingLines });
    const msg = lang === 'bn'
      ? `${line.qty} ${line.unit} ${line.spokenName} বিলে যোগ করার আগে অনুগ্রহ করে জানান প্রতি ${line.unit}-এর দাম কত টাকা ধরবো?`
      : (lang === 'hi'
        ? `${line.qty} ${line.unit} ${line.spokenName} बिल में जोड़ने से पहले बताएं, इसकी प्रति ${line.unit} कीमत क्या लगाऊँ?`
        : `Before adding ${line.qty} ${line.unit} ${line.spokenName}, what rate per ${line.unit} should I use for this bill?`);
    pushBot(msg);
  }

  async function processBillAdditionLines(lines = [], initialReplies = []) {
    const replies = [...initialReplies];
    setOverStockOffer(null);
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      const availableLeft = getRemainingForBilling(line.product);
      if (line.product.stockQty <= 0 || availableLeft <= 0) {
        replies.push(lang === 'bn'
          ? `${line.spokenName}-এর স্টক শেষ (০ ${line.product.unit} বাকি)।`
          : (lang === 'hi'
            ? `${line.spokenName} का स्टॉक खत्म है (0 ${line.product.unit} बचा है)।`
            : `Out of stock: ${line.product.englishName} has 0 ${line.product.unit} left.`));
      } else if (line.qty > availableLeft) {
        setOverStockOffer({ line, availableLeft });
        replies.push(`Note: ${line.qty} ${line.unit} of ${line.product.englishName} was requested, but only ${availableLeft} ${line.product.unit} is left in stock.`);
      } else if (!line.unitPrice || line.unitPrice <= 0) {
        if (replies.length > 0) pushBot(replies.join(' '));
        promptForMissingPrice(line, lines.slice(idx + 1));
        return;
      } else {
        replies.push(addValidatedLine(line, line.qty));
      }
    }
    if (replies.length > 0) pushBot(replies.join(' '));
  }

  async function executeParsedResult(parsed, clean, isManualInput) {
    if (!parsed) return;
    if (parsed.intent === 'NONE') {
      consecutiveUnknownRef.current += 1;
      const shouldSpeak = isManualInput || consecutiveUnknownRef.current === 1;
      if (parsed.aiReply) {
        pushBot(parsed.aiReply, shouldSpeak);
      } else if (!isManualInput) {
        setTranscript('(Ignored unclear background noise — waiting for command)');
      }
      return;
    }

    if (parsed.intent === 'UNKNOWN_OR_CONVERSATION') {
      consecutiveUnknownRef.current += 1;
      const shouldSpeak = isManualInput || consecutiveUnknownRef.current === 1;
      pushBot(getFriendlyFallbackReply(lang, clean), shouldSpeak);
      return;
    }

    consecutiveUnknownRef.current = 0;

    switch (parsed.intent) {
      case 'PROVIDE_ITEM_PRICE': {
        const pendingPrice = awaitingPriceRef.current;
        if (!pendingPrice || !(parsed.priceValue > 0)) {
          pushBot(parsed.aiReply || 'Please tell me the rate per unit as a number.');
          break;
        }
        setAwaitingPricePrompt(null);
        const pricedLine = {
          ...pendingPrice.line,
          unitPrice: parsed.priceValue,
          total: Math.round(pendingPrice.qty * parsed.priceValue * 100) / 100
        };
        const msg = addValidatedLine(pricedLine, pendingPrice.qty);
        await processBillAdditionLines(pendingPrice.remainingLines || [], [msg]);
        break;
      }

      case 'CONFIRM_PENDING_ACTION': {
        if (pendingRef.current) await executeConfirmedAction(pendingRef.current);
        else if (parsed.aiReply) pushBot(parsed.aiReply);
        break;
      }

      case 'CANCEL_PENDING_ACTION': {
        setPendingAction(null);
        setAwaitingPricePrompt(null);
        pushBot(parsed.aiReply || 'Okay, cancelled. No changes were made.');
        break;
      }

      case 'NEXT_CUSTOMER_RESET': {
        requestBillConfirmation(parsed.aiReply, true);
        break;
      }

      case 'REQUEST_STOCK_CHANGE': {
        const p = parsed.product;
        if (!p) {
          pushBot(parsed.aiReply || 'Which product stock should I update?');
          break;
        }
        const label = parsed.mode === 'set'
          ? `Set ${p.englishName} stock to ${parsed.qty} ${parsed.unit} (currently ${p.stockQty} ${p.unit})?`
          : `Add +${parsed.qty} ${parsed.unit} to ${p.englishName} (currently ${p.stockQty} ${p.unit})?`;
        setPendingAction({ id: Date.now(), type: 'STOCK_CHANGE', mode: parsed.mode, product: p, qty: parsed.qty, unit: parsed.unit, label });
        pushBot(parsed.aiReply || `Please confirm: ${label} Say "Yes confirm" or click Confirm.`);
        break;
      }

      case 'REQUEST_CREATE_PRODUCT': {
        if (!parsed.productData?.englishName) {
          pushBot('Please tell me the new product name, price, and starting stock.');
          break;
        }
        const d = parsed.productData;
        const label = `Add new ${d.type || 'vegetable'} "${d.englishName}" at ₹${d.price || 0}/${d.unit || 'kg'} with ${d.stockQty || 0} ${d.unit || 'kg'} stock?`;
        setPendingAction({ id: Date.now(), type: 'CREATE_PRODUCT', productData: d, label });
        pushBot(parsed.aiReply || `Please confirm: ${label} Say "Yes confirm" or click Confirm.`);
        break;
      }

      case 'REQUEST_UPDATE_PRODUCT': {
        const p = parsed.product;
        const desc = Object.entries(parsed.updates).map(([k, v]) => `${k}=${v}`).join(', ');
        const label = `Update ${p.englishName} (${desc})?`;
        setPendingAction({ id: Date.now(), type: 'UPDATE_PRODUCT', product: p, updates: parsed.updates, label });
        pushBot(parsed.aiReply || `Please confirm: ${label} Say "Yes confirm" or click Confirm.`);
        break;
      }

      case 'REQUEST_UPDATE_ORDER_STATUS': {
        try {
          const { orders } = await apiRequest('/api/orders');
          let target = null;
          if (parsed.orderNumber) {
            target = orders.find(o => o.orderNumber.toUpperCase() === parsed.orderNumber.toUpperCase());
          } else if (parsed.useLatest && orders.length > 0) {
            target = orders.find(o => !['Delivered', 'Cancelled'].includes(o.status)) || orders[0];
          }
          if (!target) {
            pushBot(`Could not find order ${parsed.orderNumber || ''}.`);
            break;
          }
          const reasonPart = parsed.cancelReason ? ` (Reason: ${parsed.cancelReason})` : '';
          const label = `Mark order ${target.orderNumber} (${target.customerName}) as "${parsed.status}"${reasonPart}?`;
          setPendingAction({
            id: Date.now(),
            type: 'UPDATE_ORDER_STATUS',
            order: target,
            status: parsed.status,
            reason: parsed.cancelReason || '',
            label
          });
          pushBot(parsed.aiReply || `Please confirm: ${label} Say "Yes confirm" or click Confirm.`);
        } catch (err) {
          pushBot(`Could not fetch orders: ${err.message}`);
        }
        break;
      }

      case 'QUERY_PRODUCT_STOCK': {
        if (!parsed.product) {
          pushBot(parsed.aiReply || 'Which vegetable or fruit stock should I check?');
          break;
        }
        const fresh = await fetchFreshProducts();
        const p = fresh.find(x => x._id === parsed.product._id) || parsed.product;
        if (parsed.aiReply) {
          pushBot(parsed.aiReply);
        } else if (p.stockQty <= 0 || p.stockStatus === 'Out of Stock') {
          pushBot(`${p.englishName} is out of stock right now (0 ${p.unit} left).`);
        } else if (p.stockStatus === 'Low Stock') {
          pushBot(`${p.englishName} has ${p.stockQty} ${p.unit} left — running low (minimum ${p.minStockQty} ${p.unit}). Price is ₹${p.price}/${p.unit}.`);
        } else {
          pushBot(`${p.englishName} has ${p.stockQty} ${p.unit} available at ₹${p.price}/${p.unit}.`);
        }
        break;
      }

      case 'QUERY_PRODUCT_PRICE': {
        if (!parsed.product) {
          pushBot(parsed.aiReply || 'Which item price would you like to know?');
          break;
        }
        const fresh = await fetchFreshProducts();
        const p = fresh.find(x => x._id === parsed.product._id) || parsed.product;
        pushBot(parsed.aiReply || `${p.englishName} is ₹${p.price} per ${p.unit}, with ${p.stockQty} ${p.unit} available.`);
        break;
      }

      case 'LIST_AVAILABLE_PRODUCTS': {
        const fresh = await fetchFreshProducts();
        const avail = fresh.filter(p => p.inShop && p.stockQty > 0);
        if (avail.length === 0) {
          pushBot('No stocked products are currently available in the shop.');
          break;
        }
        const preview = avail.slice(0, 12).map(p => `${p.englishName} ₹${p.price}/${p.unit} (${p.stockQty} ${p.unit})`).join(' | ');
        const spokenTop = avail.slice(0, 5).map(p => `${p.englishName} ${p.stockQty} ${p.unit} at ${p.price} rupees`).join(', ');
        setMessages(prev => [...prev.slice(-45), { sender: 'bot', text: `${avail.length} products available:\n${preview}${avail.length > 12 ? ` ...and ${avail.length - 12} more.` : ''}` }]);
        const speechMsg = parsed.aiReply || `You have ${avail.length} available products in stock. Top items: ${spokenTop}.`;
        speechRef.current?.recordSpokenText(speechMsg);
        geminiAudioRef.current?.recordSpokenText(speechMsg);
        if (voiceReplyRef.current) getActiveEngine()?.speak(speechMsg);
        break;
      }

      case 'QUERY_LOW_STOCK': {
        const fresh = await fetchFreshProducts();
        const low = fresh.filter(p => p.inShop && p.stockStatus === 'Low Stock');
        if (low.length === 0) {
          pushBot(parsed.aiReply || 'All stocked items have healthy stock levels right now.');
        } else {
          const list = low.slice(0, 8).map(p => `${p.englishName} (${p.stockQty} ${p.unit})`).join(', ');
          pushBot(parsed.aiReply || `${low.length} products are running low: ${list}${low.length > 8 ? '...' : ''}.`);
        }
        break;
      }

      case 'QUERY_OUT_OF_STOCK': {
        const fresh = await fetchFreshProducts();
        const out = fresh.filter(p => p.inShop && (p.stockStatus === 'Out of Stock' || p.stockQty <= 0));
        if (out.length === 0) {
          pushBot(parsed.aiReply || 'Good news — none of your active shop items are out of stock right now.');
        } else {
          const list = out.slice(0, 8).map(p => p.englishName).join(', ');
          pushBot(parsed.aiReply || `${out.length} shop items are out of stock: ${list}${out.length > 8 ? '...' : ''}.`);
        }
        break;
      }

      case 'QUERY_RESTOCK_SUGGESTIONS': {
        try {
          const { suggestions } = await apiRequest('/api/products/restock-suggestions');
          if (!suggestions || suggestions.length === 0) {
            pushBot(parsed.aiReply || 'No restocking needed right now — all shop items have healthy stock.');
          } else {
            const top = suggestions.slice(0, 6).map(s => `${s.name} (left: ${s.currentQty} ${s.unit}, need ~${s.suggestedBuyQty})`).join(', ');
            pushBot(parsed.aiReply || `These items are empty or running low: ${top}. Tell me the item and quantity received to fill up the stock.`);
          }
        } catch (err) {
          pushBot(`Could not load restock suggestions: ${err.message}`);
        }
        break;
      }

      case 'QUERY_TODAY_ORDERS': {
        try {
          const { orders } = await apiRequest('/api/orders');
          const todayStr = new Date().toISOString().slice(0, 10);
          const todayOrders = orders.filter(o => new Date(o.createdAt).toISOString().slice(0, 10) === todayStr);
          const pending = todayOrders.filter(o => ['Pending', 'Confirmed', 'Packing'].includes(o.status)).length;
          pushBot(parsed.aiReply || `Today's orders: ${todayOrders.length} total (${pending} still active to pack or deliver).`);
        } catch (err) {
          pushBot(`Could not fetch today's orders: ${err.message}`);
        }
        break;
      }

      case 'QUERY_TODAY_SALES': {
        try {
          const { kpis } = await apiRequest('/api/analytics/overview');
          pushBot(parsed.aiReply || `Today's total sales: ₹${(kpis.todaySales || 0).toFixed(2)} across ${kpis.todayOrdersCount || 0} orders.`);
        } catch (err) {
          pushBot(`Could not fetch today's sales: ${err.message}`);
        }
        break;
      }

      case 'QUERY_SHOP_SUMMARY': {
        try {
          const [{ kpis }, fresh] = await Promise.all([
            apiRequest('/api/analytics/overview'),
            fetchFreshProducts()
          ]);
          const inShop = fresh.filter(p => p.inShop && p.stockQty > 0).length;
          const low = fresh.filter(p => p.inShop && p.stockStatus === 'Low Stock').length;
          const out = fresh.filter(p => p.inShop && p.stockQty <= 0).length;
          pushBot(parsed.aiReply || `Today's summary: ${kpis.todayOrdersCount || 0} orders, ₹${(kpis.todaySales || 0).toFixed(2)} sales. Remaining stock: ${inShop} items in stock, ${low} low stock, ${out} out of stock.`);
        } catch (err) {
          pushBot(`Could not load shop summary: ${err.message}`);
        }
        break;
      }

      case 'GENERATE_SALES_REPORT': {
        try {
          const { report } = await apiRequest('/api/analytics/daily-reports/generate', { method: 'POST', body: '{}' });
          pushBot(`Generated Daily Report for ${report.reportDate}: ${report.totalOrders} orders, Total Sales ₹${report.totalSales}, Low Stock: ${report.lowStockProducts.length}, Out of Stock: ${report.outOfStockProducts.length}.`);
          onRefreshAll?.();
        } catch (err) {
          pushBot(`Could not generate report: ${err.message}`);
        }
        break;
      }

      case 'QUERY_BILL_TOTAL': {
        const sub = billItemsRef.current.reduce((s, i) => s + (i.total || 0), 0);
        const tot = Math.max(0, Math.round((sub - (Number(discountRef.current) || 0)) * 100) / 100);
        pushBot(parsed.aiReply || `Current bill has ${billItemsRef.current.length} items totaling ₹${tot.toFixed(2)}.`);
        break;
      }

      case 'DELETE_ITEM': {
        const prev = billItemsRef.current;
        const next = [...prev];
        let removed = null;
        if (parsed.targetIndex && parsed.targetIndex >= 1 && parsed.targetIndex <= next.length) {
          removed = next.splice(parsed.targetIndex - 1, 1)[0];
        } else if (parsed.product) {
          const idx = next.findIndex(it => it.productId === parsed.product.productId);
          if (idx >= 0) removed = next.splice(idx, 1)[0];
        }
        if (removed) {
          billItemsRef.current = next;
          setBillItems(next);
          pushBot(parsed.aiReply || `Removed ${removed.name} from the bill.`);
        } else {
          pushBot('That item is not in the current bill.');
        }
        break;
      }

      case 'REQUEST_PREPARE_BILL': {
        requestBillConfirmation(parsed.aiReply, !!parsed.moveToNextCustomer, parsed.nextCustomerItems || []);
        break;
      }

      case 'ADD_ITEMS': {
        if (!parsed.items || parsed.items.length === 0) {
          pushBot(parsed.aiReply || getFriendlyFallbackReply(lang, clean), isManualInput);
          break;
        }
        // If previous customer's bill is waiting for confirmation AND user said next customer's 1st item, queue it for the NEXT customer instead of adding into previous bill!
        const isStartingNext = parsed.moveToNextCustomer || /\b(first item|1st item|next customer)\b|প্রথম আইটেম|পরের কাস্টমার|নতুন কাস্টমার|पहला आइटम|अगला ग्राहक/i.test(clean);
        if (pendingRef.current?.type === 'FINALIZE_BILL' && isStartingNext) {
          const updatedPending = {
            ...pendingRef.current,
            moveToNextCustomer: true,
            queuedNextItems: [...(pendingRef.current.queuedNextItems || []), ...parsed.items],
            label: `${pendingRef.current.label.replace(/\?$/, '')} (+ queued for next customer: ${parsed.items.map(i => `${i.qty} ${i.unit} ${i.spokenName}`).join(', ')})?`
          };
          setPendingAction(updatedPending);
          const qMsg = lang === 'bn'
            ? `আগের কাস্টমারের বিলটি এখনো কনফার্ম করা হয়নি, তাই ${parsed.items.map(i => `${i.qty} ${i.unit} ${i.spokenName}`).join(', ')} আগের বিলে যোগ করিনি। আগে Confirm চাপুন বা "Confirm" বলুন — আগের বিল সেভ হলেই নতুন কাস্টমারের ১ম আইটেম হিসেবে এটি যোগ হয়ে যাবে।`
            : (lang === 'hi'
              ? `पिछले ग्राहक का बिल अभी कन्फर्म नहीं हुआ है, इसलिए इसे पुराने बिल में नहीं जोड़ा गया है। पहले Confirm करें, उसके बाद यह अगले ग्राहक के पहले आइटम के रूप में जुड़ जाएगा।`
              : `The previous customer's bill is still waiting for confirmation, so I didn't mix ${parsed.items.map(i => `${i.qty} ${i.unit} ${i.spokenName}`).join(', ')} into it. Please say or click Confirm first, and it will be added as the 1st item of the next bill.`);
          pushBot(qMsg);
          break;
        }

        const sig = parsed.items.map(i => `${i.product.productId}:${i.qty}:${i.unit}`).sort().join('|');
        const now = Date.now();
        if (!isManualInput && sig === lastMicAddRef.current.sig && (now - lastMicAddRef.current.at < 8500)) {
          setTranscript('(Duplicate echo prevented — item already added)');
          break;
        }
        lastMicAddRef.current = { sig, at: now };
        await processBillAdditionLines(parsed.items);
        break;
      }

      default: {
        pushBot(parsed.aiReply || getFriendlyFallbackReply(lang, clean));
      }
    }
  }

  async function handleAudioReady(audioBase64, mimeType) {
    const engine = geminiAudioRef.current;
    engine?.setProcessing(true);
    setTranscript('Thinking with Gemini Audio AI...');
    try {
      const aiResp = await apiRequest('/api/voice/audio', {
        method: 'POST',
        body: JSON.stringify({
          audioBase64,
          mimeType,
          lang,
          chatHistory: messagesRef.current.slice(-4),
          currentBill: billItemsRef.current.map(i => ({
            productId: i.productId,
            name: i.name,
            qty: i.qty,
            unit: i.unit,
            unitPrice: i.unitPrice,
            total: i.total
          })),
          pendingAction: pendingRef.current ? { type: pendingRef.current.type, label: pendingRef.current.label } : null,
          awaitingPriceFor: awaitingPriceRef.current ? {
            name: awaitingPriceRef.current.line.product.englishName,
            qty: awaitingPriceRef.current.qty,
            unit: awaitingPriceRef.current.line.unit
          } : null
        })
      });

      const res = aiResp?.result;
      const heard = (res?.heard || '').trim();
      if (!heard && (!res || (res.intent === 'NONE' && !res.reply))) {
        setTranscript('(Ambient noise ignored — listening...)');
        return;
      }
      if (heard && engine?.isEchoOfBotSpeech(heard)) {
        setTranscript('(Echo ignored — listening...)');
        return;
      }

      if (heard) {
        setTranscript(`"${heard}"`);
        pushUser(heard);
      }

      // If Gemini transcribed clearly AND a fast command matches, or execute Gemini's direct parsed action
      const mapped = mapGeminiResultToParsed(res || {}, productsRef.current);
      await executeParsedResult(mapped, heard || '(voice)', false);
    } catch (err) {
      setMicError(err.message || 'Audio request failed — please check connection.');
    } finally {
      engine?.setProcessing(false);
    }
  }

  handleAudioReadyRef.current = handleAudioReady;

  async function handleCommand(rawText, isManualInput = false) {
    const clean = (rawText || '').trim();
    if (!clean) return;

    const activeEngine = getActiveEngine();
    activeEngine?.setProcessing(true);
    try {
      const liveProducts = productsRef.current;
      pushUser(clean);

      // Instant fast-path (<15ms) for unambiguous direct shop/billing/order commands!
      const localParsed = parseVoiceUtterance(
        clean,
        lang,
        liveProducts,
        !!pendingRef.current,
        !!awaitingPriceRef.current
      );
      if (isSimpleFastCommand(localParsed)) {
        await executeParsedResult(localParsed, clean, isManualInput);
        return;
      }

      // Natural conversational queries / ambiguous or mixed statements -> Gemini AI
      let parsed = null;
      try {
        setTranscript('Thinking...');
        const aiResp = await apiRequest('/api/voice/assistant', {
          method: 'POST',
          body: JSON.stringify({
            message: clean,
            lang,
            chatHistory: messagesRef.current.slice(-4),
            currentBill: billItemsRef.current.map(i => ({
              productId: i.productId,
              name: i.name,
              qty: i.qty,
              unit: i.unit,
              unitPrice: i.unitPrice,
              total: i.total
            })),
            pendingAction: pendingRef.current ? { type: pendingRef.current.type, label: pendingRef.current.label } : null,
            awaitingPriceFor: awaitingPriceRef.current ? {
              name: awaitingPriceRef.current.line.product.englishName,
              qty: awaitingPriceRef.current.qty,
              unit: awaitingPriceRef.current.line.unit
            } : null
          })
        });
        setGeminiEnabled(!!aiResp?.configured);
        if (aiResp?.usedGemini && aiResp?.result) {
          parsed = mapGeminiResultToParsed(aiResp.result, liveProducts);
        }
      } catch {
        // Seamless local fallback below
      }

      await executeParsedResult(parsed || localParsed, clean, isManualInput);
    } finally {
      activeEngine?.setProcessing(false);
    }
  }

  handleCommandRef.current = handleCommand;

  async function toggleMicrophone() {
    setMicError('');
    if (isListening) {
      speechRef.current?.stop();
      geminiAudioRef.current?.stop();
      return;
    }
    if (audioMode === 'gemini') {
      speechRef.current?.stop();
      const ok = await geminiAudioRef.current?.start();
      if (!ok) {
        speechRef.current?.start();
      }
    } else {
      geminiAudioRef.current?.stop();
      speechRef.current?.start();
    }
  }

  function switchAudioMode(nextMode) {
    if (nextMode === audioMode) return;
    speechRef.current?.stop();
    geminiAudioRef.current?.stop();
    setAudioMode(nextMode);
    setAudioStatus('idle');
    setIsListening(false);
    setMicError('');
  }

  const subtotal = billItems.reduce((s, i) => s + (i.total || 0), 0);
  const grandTotal = Math.max(0, Math.round((subtotal - (Number(discount) || 0)) * 100) / 100);

  return (
    <div className="max-w-7xl mx-auto w-full p-2 sm:p-3 grid grid-cols-1 lg:grid-cols-12 gap-4">
      {/* Left 7 Cols: Mic + Active Bill */}
      <div className="lg:col-span-7 space-y-4">
        <div className="bg-white rounded-3xl border border-[#E4DEC9] shadow-sm p-4 flex flex-col sm:flex-row items-center gap-4">
          <button
            type="button"
            onClick={toggleMicrophone}
            className={`w-24 h-24 rounded-full flex flex-col items-center justify-center font-extrabold text-[10px] shadow-lg border-4 transition flex-shrink-0 ${
              isListening ? 'mic-active-pulse border-rose-200' : 'bg-[#3B6919] hover:bg-[#2E5614] border-[#DCEAD0] text-white'
            }`}
          >
            <span className="text-3xl mb-1">🎙️</span>
            <span>{isListening ? 'STOP' : 'START MIC'}</span>
          </button>

          <div className="flex-1 w-full space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className={`px-3 py-1 rounded-full font-bold border ${
                  audioStatus === 'recording'
                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                    : audioStatus === 'processing'
                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                      : isListening
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-[#EAF4E2] text-[#2E5614] border-[#C3DEB0]'
                }`}>
                  {audioStatus === 'calibrating'
                    ? '● Adjusting to room sound...'
                    : audioStatus === 'recording'
                      ? '● Hearing You (Speak naturally)'
                      : audioStatus === 'processing'
                        ? '⏳ Processing with Gemini...'
                        : isListening
                          ? `● Listening (${audioMode === 'gemini' ? 'Gemini Audio' : 'Browser Mic'})`
                          : 'Assistant Idle'}
                </span>
                {audioStatus === 'recording' && audioMode === 'gemini' && (
                  <button
                    type="button"
                    onClick={() => geminiAudioRef.current?.flushAndSendNow()}
                    className="px-3 py-1 rounded-full bg-[#EA7A2F] hover:bg-[#D56922] text-white text-[10px] font-extrabold shadow-xs transition"
                  >
                    ⏹ Send Now
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5 flex-wrap">
                {geminiEnabled && (
                  <button
                    type="button"
                    onClick={() => switchAudioMode(audioMode === 'gemini' ? 'browser' : 'gemini')}
                    title="Gemini Audio handles mixed EN/BN/HI in noisy markets; Browser Mic uses Chrome instant recognition"
                    className="px-2.5 py-1 rounded-full text-[10px] font-bold border bg-white hover:bg-[#FAF6EC] border-[#DFD8C2] text-[#2E5614] transition"
                  >
                    {audioMode === 'gemini' ? '🤖 Gemini Audio Mic' : '🌐 Browser Speech Mic'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setVoiceReplyEnabled(v => !v)}
                  title="Mute assistant voice in noisy markets so speaker doesn't echo back into mic"
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold border transition ${
                    voiceReplyEnabled
                      ? 'bg-[#EAF4E2] text-[#2E5614] border-[#C3DEB0]'
                      : 'bg-[#FFF6EB] text-[#9A4D0D] border-[#F0C896]'
                  }`}
                >
                  {voiceReplyEnabled ? '🔊 Voice Reply On' : '🔇 Silent Reply'}
                </button>
                <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${geminiEnabled ? 'bg-[#EAF4E2] text-[#2E5614] border-[#C3DEB0]' : 'bg-[#FFF6EB] text-[#9A4D0D] border-[#F0C896]'}`}>
                  {geminiEnabled ? '🤖 Gemini AI Active' : '⚡ Local Rules'}
                </span>
              </div>
            </div>
            <div className="bg-[#FAF6EC] rounded-2xl p-3 border border-[#E4DEC9] text-xs text-[#3C4A32] italic">
              {transcript}
            </div>
            {micError && <div className="text-xs font-semibold text-[#C25E16]">{micError}</div>}

            {pendingAction && (
              <div className="p-3 rounded-2xl bg-[#FFF6EB] border border-[#ECCFA8] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#8B430C] font-bold">{pendingAction.label}</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => executeConfirmedAction(pendingAction)}
                    className="px-3.5 py-1.5 rounded-xl bg-[#3B6919] hover:bg-[#2E5614] text-white font-bold disabled:opacity-50 shadow-sm"
                  >
                    ✓ Confirm
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => { setPendingAction(null); pushBot('Cancelled. No changes were made.'); }}
                    className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#FAF6EC] border border-[#DFD8C2] text-[#4B5940] font-semibold"
                  >
                    ✕ Cancel
                  </button>
                </div>
              </div>
            )}

            {overStockOffer && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-rose-800 font-semibold">
                  Only {overStockOffer.availableLeft} {overStockOffer.line.product.unit} of {overStockOffer.line.product.englishName} available (asked {overStockOffer.line.qty}).
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const msg = addValidatedLine(overStockOffer.line, overStockOffer.availableLeft);
                      setOverStockOffer(null);
                      pushBot(msg);
                    }}
                    className="px-2.5 py-1 rounded-xl bg-[#EA7A2F] hover:bg-[#D56922] text-white font-bold"
                  >
                    Add Available ({overStockOffer.availableLeft} {overStockOffer.line.unit})
                  </button>
                  <button
                    type="button"
                    onClick={() => setOverStockOffer(null)}
                    className="px-2.5 py-1 rounded-xl bg-white border border-[#DFD8C2] text-[#4B5940]"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bill Table */}
        <div className="bg-white rounded-3xl border border-[#E4DEC9] shadow-sm p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EFEAD9]">
            <h3 className="text-sm font-extrabold text-[#1F2D16]">🧾 Counter POS Bill ({billItems.length} items)</h3>
            <div className="flex gap-2 text-xs">
              <input value={customerName} onChange={e => setCustomerName(e.target.value)} placeholder="Customer Name" className="bg-[#FAF6EC] px-3 py-1.5 rounded-xl border border-[#DFD8C2] text-[#1F2D16] w-36 focus:outline-none focus:border-[#3B6919]" />
              <input value={customerPhone} onChange={e => setCustomerPhone(e.target.value)} placeholder="Phone" className="bg-[#FAF6EC] px-3 py-1.5 rounded-xl border border-[#DFD8C2] text-[#1F2D16] w-28 focus:outline-none focus:border-[#3B6919]" />
            </div>
          </div>

          <div className="overflow-x-auto max-h-64 rounded-2xl border border-[#E4DEC9]">
            <table className="w-full text-left text-xs text-[#2D3B22]">
              <thead className="bg-[#2E5614] text-white">
                <tr>
                  <th className="p-2.5">Item</th>
                  <th className="p-2.5 text-center">Qty</th>
                  <th className="p-2.5 text-right">Rate</th>
                  <th className="p-2.5 text-right">Total</th>
                  <th className="p-2.5 text-center">✕</th>
                </tr>
              </thead>
              <tbody className="bg-white">
                {billItems.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-8 text-center text-[#758269] bg-[#FCF9F2]">
                      <div className="text-3xl mb-1.5">🧺</div>
                      Speak items like &quot;2 kg potato and 1 dozen banana&quot; or &quot;দু কেজি আলু দাও&quot;
                    </td>
                  </tr>
                ) : (
                  billItems.map(it => (
                    <tr key={it.lineId} className="border-b border-[#EFEAD9] hover:bg-[#FAF6EC]">
                      <td className="p-2.5 font-semibold text-[#1F2D16]">{it.name}</td>
                      <td className="p-2.5 text-center font-medium">{it.qty} {it.unit}</td>
                      <td className="p-2.5 text-right">
                        <input
                          type="number"
                          value={it.unitPrice}
                          onChange={e => {
                            const rate = parseFloat(e.target.value) || 0;
                            setBillItems(prev => prev.map(x => x.lineId === it.lineId ? { ...x, unitPrice: rate, total: Math.round(x.qty * rate * 100) / 100 } : x));
                          }}
                          className="w-16 bg-[#FAF6EC] border border-[#DFD8C2] rounded-lg px-1.5 py-0.5 text-right font-mono font-bold text-[#2E5614]"
                        />
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold text-[#2E5614]">₹{(it.total || 0).toFixed(2)}</td>
                      <td className="p-2.5 text-center">
                        <button type="button" onClick={() => setBillItems(prev => prev.filter(x => x.lineId !== it.lineId))} className="text-rose-500 hover:text-rose-700 font-bold">✕</button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="bg-[#FDF5E4] rounded-2xl p-3 border border-[#E7D4AF] flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <label className="text-[#5C533E] font-semibold">
                Discount ₹:
                <input type="number" min="0" value={discount} onChange={e => setDiscount(e.target.value)} className="ml-1.5 w-16 bg-white border border-[#DFD8C2] rounded-lg px-2 py-1 text-right text-[#1F2D16] font-mono" />
              </label>
              <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value)} className="bg-white border border-[#DFD8C2] rounded-lg px-2.5 py-1 text-[#1F2D16] font-medium">
                <option value="Cash at Store">Cash at Store</option>
                <option value="Cash on Delivery">Cash on Delivery</option>
                <option value="UPI on Delivery">UPI on Delivery</option>
              </select>
            </div>
            <div className="text-right">
              <span className="text-[#5C533E] font-semibold mr-2">Grand Total:</span>
              <span className="text-xl font-extrabold font-mono text-[#2E5614]">₹{grandTotal.toFixed(2)}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => requestBillConfirmation()}
              className="flex-1 py-2.5 px-4 rounded-2xl bg-[#3B6919] hover:bg-[#2E5614] text-white font-bold text-xs shadow-sm disabled:opacity-50 transition"
            >
              🧾 Review &amp; Save Bill (Deduct Stock)
            </button>
            {lastGeneratedBill && (
              <>
                <button type="button" onClick={() => generateBillPDF(lastGeneratedBill, 'download')} className="py-2.5 px-3.5 rounded-2xl bg-[#EA7A2F] hover:bg-[#D56922] text-white font-bold text-xs shadow-sm">
                  ⬇ Download PDF ({lastGeneratedBill.invoiceNumber})
                </button>
                <button type="button" onClick={() => generateBillPDF(lastGeneratedBill, 'print')} className="py-2.5 px-3.5 rounded-2xl bg-[#FAF6EC] hover:bg-[#F2EAD8] border border-[#DFD8C2] text-[#2E5614] font-bold text-xs">
                  🖨️ Print PDF
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Right 5 Cols: AI Shopkeeper Voice Assistant */}
      <div className="lg:col-span-5 bg-white rounded-3xl border border-[#DCE5D2] shadow-sm flex flex-col overflow-hidden min-h-[520px]">
        <div className="p-3.5 bg-gradient-to-r from-[#2E5614] via-[#3B6919] to-[#4A7A22] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">🥬 SabziBazar Smart Shop Assistant</h3>
            <p className="text-[11px] text-[#E4F1D8]">English &bull; বাংলা &bull; हिन्दी &bull; Mixed Bazaar Speech</p>
          </div>
        </div>

        <div className="p-2.5 bg-[#F5F8F0] border-b border-[#E3EAD8] flex flex-wrap gap-1.5 text-[10px]">
          {[
            'Make the bill and move to next customer',
            'বিলটা তৈরি করে পরের কাস্টমারে যাও',
            'The order is delivered',
            'Add 10 kg of potatoes to the stock',
            'How many tomatoes are left?',
            'Tell me what I need to purchase tomorrow',
            "Show me today's total sales"
          ].map(cmd => (
            <button key={cmd} type="button" onClick={() => handleCommand(cmd, true)} className="px-2.5 py-1 rounded-full bg-white hover:bg-[#EAF4E2] border border-[#D4E2C6] text-[#2E5614] font-medium shadow-xs transition">
              {cmd}
            </button>
          ))}
        </div>

        <div className="flex-1 p-3.5 space-y-2.5 overflow-y-auto max-h-96 bg-[#FAF8F2]">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`px-3.5 py-2 rounded-2xl text-xs max-w-[88%] whitespace-pre-line shadow-xs ${
                m.sender === 'user'
                  ? 'bg-[#3B6919] text-white'
                  : 'bg-white border border-[#E4DEC9] text-[#1F2D16]'
              }`}>
                {m.text}
              </div>
            </div>
          ))}
          <div ref={messagesEndRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!chatInput.trim()) return;
            const txt = chatInput;
            setChatInput('');
            handleCommand(txt, true);
          }}
          className="p-2.5 bg-[#FAF6EC] border-t border-[#E4DEC9] flex gap-2"
        >
          <input
            value={chatInput}
            onChange={e => setChatInput(e.target.value)}
            placeholder="Talk naturally in English, বাংলা, or हिन्दी..."
            className="flex-1 bg-white text-xs px-3.5 py-2 rounded-xl border border-[#DFD8C2] text-[#1F2D16] focus:outline-none focus:border-[#3B6919]"
          />
          <button type="submit" className="px-4 py-2 rounded-xl bg-[#3B6919] hover:bg-[#2E5614] text-white text-xs font-bold shadow-sm">
            ➤
          </button>
        </form>
      </div>
    </div>
  );
}
