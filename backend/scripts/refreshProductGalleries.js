/**
 * Verified Image Fixer & Multi-Photo Gallery Populator
 * Usage:
 *   node scripts/refreshProductGalleries.js --verify
 *   node scripts/refreshProductGalleries.js --apply
 */

const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const cloudinary = require('cloudinary').v2;
const Product = require('../models/Product');
const { initCloudinary } = require('../config/cloudinary');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const USER_AGENT = 'SabziBazarImageImporter/2.0 (https://github.com/sabzibazar; contact@sabzibazar.local)';
const delay = (ms) => new Promise(r => setTimeout(r, ms));

// Exact clean replacement primary files for previously blurry, botanical-drawing, cooked-dish, or mismatched items
const PRIMARY_REPLACEMENTS = {
  'FRT-002': 'File:2019-09-18 banaan om op te eten.jpg',
  'FRT-014': 'File:02 Citrus x limon.jpg',
  'FRT-020': 'File:Annona squamosa fruit from Myanmar.jpg',
  'FRT-023': 'File:Aegle marmelos fruit 06.JPG',
  'FRT-038': 'File:(Syzygium cumini) Jamun fruits at Vivekanada Park in Kakinada.jpg',
  'FRT-044': 'File:Aata by Mayeenul Islam.jpg',
  'FRT-049': 'File:Buah-Manggis.jpg',
  'FRT-051': 'File:08947jfPhilippine Fruits Foods Bulacanfvf 30.jpg',
  'FRT-054': 'File:Jambo-rosa maduro.jpg',
  'FRT-063': 'File:2014-01-04-Figen (11748534465).jpg',
  'FRT-070': 'File:Macadamia nuts.jpg',
  'FRT-074': 'File:Euryale ferox 2.jpg',
  'FRT-080': 'File:2021-10-22 19 08 18 Cranberries in the Franklin Farm section of Oak Hill, Fairfax County, Virginia.jpg',
  'FRT-082': 'File:20120603南京紫金山骑行随拍-桑椹熟了 - panoramio.jpg',
  'FRT-087': 'File:Cape gooseberries (20241004).jpg',
  'FRT-096': 'File:2014-03-07 18-04-33 figue-36f.jpg',
  'FRT-098': 'File:A Box of Yellow Dragon Fruit.jpg',
  'FRT-105': 'File:03 Quittenkorb.jpg',
  'FRT-109': 'File:Artocarpus lacucha 249618900.jpg',
  'FRT-111': 'File:Diospyros malabarica (Desr.) Kostel. (15591066874).jpg',
  'FRT-114': 'File:Bassia latifolia 11.JPG',
  'FRT-121': 'File:Diospyros melanoxylon (8502208783).jpg',
  'FRT-125': 'File:Banane plantain en vente.jpg',
  'FRT-128': 'File:2016 366 253 Ripe (29575004875).jpg',
  'FRT-129': 'File:181 365+1 Banana (7623220032).jpg',
  'FRT-130': 'File:10.5 inch banana.JPG',
  'FRT-132': 'File:Banane plantain en vente.jpg',
  'FRT-136': 'File:"Amarapalli Mango".jpg',
  'FRT-139': 'File:"Aesthetic Alphonso Mango".jpg',
  'FRT-143': 'File:"Aesthetic Banganapalli Mango".jpg',
  'FRT-163': 'File:BlackSapote Cupidon1 Asit.jpg',
  'VEG-011': 'File:Su kabakları.jpg',
  'VEG-022': 'File:774Spinach leaves 01.jpg',
  'VEG-026': 'File:Allam (maamidi) 1.JPG',
  'VEG-027': 'File:A garlic clove and its head.jpg',
  'VEG-030': 'File:2301Moringa oleifera pod (seedpod) textures 01.jpg',
  'VEG-038': 'File:Carefully picked Malunggay leaves in a bowl.jpg',
  'VEG-048': 'File:Murraya koenigii 02.JPG',
  'VEG-058': 'File:20170703Daucus carota1.jpg',
  'VEG-062': 'File:Curcuma longa roots.jpg',
  'VEG-068': 'File:YosriUbiKayu.jpg',
  'VEG-069': 'File:Lotus root.jpg',
  'VEG-070': 'File:20150518Pastinaca sativa2.jpg',
  'VEG-072': 'File:Helianthus tuberosus kz6.jpg',
  'VEG-073': 'File:Chinese-potato sprouts 12.jpg',
  'VEG-077': 'File:Tindas 2017 A1.jpg',
  'VEG-086': 'File:Cluster bean.jpg',
  'VEG-098': 'File:Arhar (Hindi- अरहर) (11984400424).jpg',
  'VEG-103': 'File:Napa Cabbage.jpg',
  'VEG-107': 'File:Freshly washed green tomatoes covered in droplets shine brightly after being watered in a home garden.jpg',
  'VEG-109': 'File:Auf dem Markt - Gelbe Tomaten - Bild 001.jpg',
  'VEG-110': 'File:(Bell pepper, also known as Jon\'s Head or a pepper in the United Kingdom, Canada and Ireland).JPG',
  'VEG-114': 'File:A Baby corn.jpg',
  'VEG-124': 'File:Arya.jantung.pisang.jpeg',
  'VEG-126': 'File:JaRenkonLotus07CR.jpg',
  'VEG-139': 'File:Button mushroom and winter mushroom.jpg',
  'VEG-151': 'File:7367-Brassica oleracea var. botrytis.JPG',
  'VEG-160': 'File:Liat Portal for Foodie Disorder - Purple potato.jpg',
  'VEG-161': 'File:774Spinach leaves 01.jpg',
  'VEG-163': 'File:Green-Mango Rezowan.JPG',
  'VEG-172': 'File:Graines de luzerne bio germées - 002.JPG',
  'VEG-174': 'File:Brassica juncea kz01.jpg',
};

// Extra distinct crisp photos for multi-image swipeable carousels (keeps primary photo first!)
const EXTRA_GALLERY_FILES = {
  'FRT-001': ['File:\'Claque pépin\'.jpg', 'File:16.8.20 1 Borovany Poklady z diecéze 154 (50236237482).jpg'],
  'FRT-002': ['File:2019-02-07 13 29 06 A single partially unpeeled Chiquita banana in the Franklin Farm section of Oak Hill, Fairfax County, Virginia.jpg', 'File:10.5 inch banana.JPG'],
  'FRT-003': ['File:Mango and cross section edit.jpg', 'File:"Aesthetic Mango Slices".jpg'],
  'FRT-004': ['File:(330-365) Healthy (6195816251).jpg'],
  'FRT-005': ['File:(Citrus limetta) Mosambi at a market in Seethammadhara.jpg'],
  'FRT-006': ['File:Papaya iftar sell.JPG'],
  'FRT-007': ['File:Agric Guava.jpg'],
  'FRT-008': ['File:(20250329) Berlin 24.jpg'],
  'FRT-009': ['File:"Black Grapes of Salem District".jpg'],
  'FRT-012': ['File:"Pineapples".jpg', 'File:20180526-153042pineapple.jpg'],
  'FRT-014': ['File:03 Citrus x limon.jpg'],
  'FRT-023': ['File:Aegle marmelos (L.) Corrêa (52521577632).jpg'],
  'FRT-038': ['File:02145jfDuhat, Cats in the Philippinesfvf 02.jpg'],
  'FRT-049': ['File:Clusiaceae- Garcinia mangostana (mangosteen) - 20238790523.jpg'],
  'FRT-054': ['File:Frutos do jambo.jpg'],
  'FRT-076': ['File:13 small strawberries (e-citizen).JPG', 'File:2019-09-20 aardbeien.jpg'],
  'FRT-087': ['File:Cape gooseberries with skin.jpg'],
  'FRT-091': ['File:Hardy-Kiwi-Comparison-3.jpg', 'File:2005kiwi fruit.PNG'],
  'FRT-098': ['File:20260317 Selenicereus megalanthus.jpg'],
  'FRT-139': ['File:Mangoes in Bangalore (2025) 19.jpg'],
  'VEG-001': ['File:110303 CNPP LSC 0409 (13065204745) (2).jpg'],
  'VEG-002': ['File:Oignon rosé de roscoffP1000686.jpg'],
  'VEG-003': ['File:"domates".JPG', 'File:2010 in Photos (5000032419).jpg'],
  'VEG-004': ['File:An aubergine-eggplant-brinjal plant with a hanging fruit..jpg', 'File:025 Oberschiene.JPG'],
  'VEG-005': ['File:Bloemkool.jpg', 'File:7367-Brassica oleracea var. botrytis.JPG'],
  'VEG-006': ['File:2010-06-19-supermarkt-by-RalfR-37.jpg'],
  'VEG-007': ['File:Carrots of many colors.jpg', 'File:10 heriloom carrots.jpg'],
  'VEG-009': ['File:2010-06-19-supermarkt-by-RalfR-39.jpg'],
  'VEG-011': ['File:-2020-08-08 Vietnamese zucchini (Upo), Trimingham, Norfolk.JPG'],
  'VEG-017': ['File:Abelmoschus esculentus 2.jpg', 'File:Bamija.jpg'],
  'VEG-018': ['File:990515 (15) - Green Slim Peppers.jpg'],
  'VEG-019': ['File:Colorful Bell Peppers.JPG'],
  'VEG-020': ['File:1-Green peas.jpg'],
  'VEG-025': ['File:Minze.jpg'],
  'VEG-026': ['File:Gingebre 20170903 114847.jpg', 'File:Cultivando el Jengibre (Zingiber officinale) 11.jpg'],
  'VEG-027': ['File:All Garlic Ail Ajo.jpg', 'File:Allium sativum. Restra de allos de Oroso- Galiza.jpg'],
  'VEG-030': ['File:2301Moringa oleifera pod (seedpod) textures 02.jpg'],
  'VEG-038': ['File:Malunggay leaves.jpg'],
  'VEG-048': ['File:Bergera koenigii (4666867392).jpg'],
  'VEG-058': ['File:20170704Daucus carota1.jpg'],
  'VEG-061': ['File:CSA-Tokyo-Turnips.jpg'],
  'VEG-068': ['File:Manihot esculenta dsc07325.jpg'],
  'VEG-069': ['File:JaRenkonLotus07CR.jpg', 'File:Yeongeun.jpg'],
  'VEG-077': ['File:Tindas 2017 A2.jpg'],
  'VEG-086': ['File:Cluster bean for sale.JPG'],
  'VEG-114': ['File:Baby corn 1.jpg', 'File:Baby corn 2.jpg'],
  'VEG-115': ['File:MatureSweetCorn.jpg'],
  'VEG-124': ['File:Thanin market banana flowers and leaves.jpg'],
  'VEG-163': ['File:Green mango.jpg', 'File:Close up of immature mango fruit.jpg'],
};

function isCommercialLicenseOk(extmetadata = {}) {
  const shortName = (extmetadata.LicenseShortName?.value || '').toLowerCase();
  const usage = (extmetadata.UsageTerms?.value || '').toLowerCase();
  const combined = `${shortName} ${usage}`;
  if (!shortName && !usage) return { ok: false };
  if (/non-?commercial|\bnc\b|-nc|fair use|all rights reserved|unknown/i.test(combined)) return { ok: false };
  if (/cc0|public domain|\bpd\b|pdm|cc[\s-]by|attribution|gfdl|free art|fal|gnu free|no restrictions/i.test(combined)) {
    return { ok: true, license: extmetadata.LicenseShortName?.value || extmetadata.UsageTerms?.value };
  }
  return { ok: false };
}

async function fetchJsonRetry(url, retries = 3) {
  for (let i = 0; i <= retries; i++) {
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
    if (res.ok) return res.json();
    if ((res.status === 429 || res.status >= 500) && i < retries) {
      await delay(900 * (i + 1));
      continue;
    }
    throw new Error(`HTTP ${res.status}`);
  }
}

async function batchResolveFiles(fileTitles) {
  const map = new Map();
  const unique = [...new Set(fileTitles.map(f => f.startsWith('File:') ? f : `File:${f}`))];
  for (let i = 0; i < unique.length; i += 25) {
    const chunk = unique.slice(i, i + 25);
    const params = new URLSearchParams({
      action: 'query', format: 'json', prop: 'imageinfo',
      titles: chunk.join('|'), iiprop: 'url|mime|size|extmetadata', iiurlwidth: '900',
    });
    const data = await fetchJsonRetry(`https://commons.wikimedia.org/w/api.php?${params.toString()}`);
    const norm = new Map((data.query?.normalized || []).map(n => [n.from, n.to]));
    const byTitle = new Map();
    for (const pg of Object.values(data.query?.pages || {})) {
      const ii = pg.imageinfo?.[0];
      if (!ii) continue;
      const mime = (ii.mime || '').toLowerCase();
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) continue;
      if ((ii.width || 0) < 480 || (ii.height || 0) < 360) continue;
      const lic = isCommercialLicenseOk(ii.extmetadata);
      if (!lic.ok) continue;
      byTitle.set(pg.title, {
        fileTitle: pg.title,
        sourceUrl: ii.thumburl || ii.url,
        mime,
        width: ii.width,
        height: ii.height,
        license: lic.license,
      });
    }
    for (const orig of chunk) {
      const key = norm.get(orig) || orig;
      if (byTitle.has(key)) map.set(orig, byTitle.get(key));
    }
    await delay(100);
  }
  return map;
}

async function uploadToCloudinary(resolved, publicIdShort, overwrite = false) {
  let imgRes = null;
  for (let i = 0; i < 3; i++) {
    imgRes = await fetch(resolved.sourceUrl, { headers: { 'User-Agent': USER_AGENT } });
    if (imgRes.ok) break;
    await delay(800 * (i + 1));
  }
  if (!imgRes || !imgRes.ok) throw new Error(`Download failed ${imgRes?.status}`);
  const buf = Buffer.from(await imgRes.arrayBuffer());
  const dataUri = `data:${resolved.mime};base64,${buf.toString('base64')}`;
  const up = await cloudinary.uploader.upload(dataUri, {
    folder: 'sabzibazar/products',
    public_id: publicIdShort,
    overwrite,
    invalidate: overwrite,
    resource_type: 'image',
    transformation: [{ width: 900, height: 900, crop: 'limit', quality: 'auto', fetch_format: 'auto' }],
  });
  return { url: up.secure_url, publicId: up.public_id };
}

(async () => {
  const args = process.argv.slice(2);
  const isVerify = args.includes('--verify');
  const isApply = args.includes('--apply');
  if (!isVerify && !isApply) {
    console.log('Usage: node scripts/refreshProductGalleries.js [--verify | --apply]');
    process.exit(0);
  }

  const allWanted = [
    ...Object.values(PRIMARY_REPLACEMENTS),
    ...Object.values(EXTRA_GALLERY_FILES).flat(),
  ];
  const fileMap = await batchResolveFiles(allWanted);

  const missingPrimary = [];
  for (const [pid, ft] of Object.entries(PRIMARY_REPLACEMENTS)) {
    if (!fileMap.has(ft)) missingPrimary.push(`${pid} -> ${ft}`);
  }
  const missingExtra = [];
  for (const [pid, list] of Object.entries(EXTRA_GALLERY_FILES)) {
    for (const ft of list) {
      if (!fileMap.has(ft)) missingExtra.push(`${pid} -> ${ft}`);
    }
  }

  console.log(`Verified ${fileMap.size} unique Wikimedia files.`);
  console.log(`Missing primary (${missingPrimary.length}):`, missingPrimary);
  console.log(`Missing extra (${missingExtra.length}):`, missingExtra);

  if (isVerify) {
    process.exit(0);
  }

  if (!initCloudinary()) throw new Error('Cloudinary not configured.');
  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'sabzibazar' });

  const existingCloud = new Set();
  let nextCursor;
  do {
    const r = await cloudinary.api.resources({
      type: 'upload', prefix: 'sabzibazar/products', max_results: 500, next_cursor: nextCursor,
    });
    for (const item of r.resources || []) existingCloud.add(item.public_id);
    nextCursor = r.next_cursor;
  } while (nextCursor);

  const products = await Product.find({}).sort({ inShop: -1, productId: 1 });
  let replacedCount = 0;
  let multiGalleryCount = 0;
  let syncedSingleCount = 0;
  let errorCount = 0;

  for (const p of products) {
    try {
      let primaryUrl = p.imageUrl;
      let primaryPublicId = p.imagePublicId || `sabzibazar/products/${p.productId}`;
      let changed = false;

      // 1. Replace primary image if flagged
      const repFile = PRIMARY_REPLACEMENTS[p.productId];
      if (repFile && fileMap.has(repFile)) {
        const uploaded = await uploadToCloudinary(fileMap.get(repFile), p.productId, true);
        primaryUrl = uploaded.url;
        primaryPublicId = uploaded.publicId;
        p.imageUrl = primaryUrl;
        p.imagePublicId = primaryPublicId;
        replacedCount++;
        changed = true;
        console.log(`REPLACED | ${p.productId} (${p.englishName}) -> ${repFile}`);
      }

      // 2. Build images array starting cleanly with primary image
      const gallery = [];
      if (primaryUrl) {
        gallery.push({ url: primaryUrl, publicId: primaryPublicId });
      }

      const extras = EXTRA_GALLERY_FILES[p.productId] || [];
      for (let i = 0; i < extras.length; i++) {
        const resolved = fileMap.get(extras[i]);
        if (!resolved) continue;
        const subIdShort = `${p.productId}_g${i + 2}`;
        const subFullId = `sabzibazar/products/${subIdShort}`;
        if (existingCloud.has(subFullId)) {
          const url = cloudinary.url(subFullId, {
            secure: true, width: 900, height: 900, crop: 'limit', quality: 'auto', fetch_format: 'auto',
          });
          gallery.push({ url, publicId: subFullId });
        } else {
          const up = await uploadToCloudinary(resolved, subIdShort, false);
          existingCloud.add(up.publicId);
          gallery.push({ url: up.url, publicId: up.publicId });
        }
      }

      if (gallery.length > 1) multiGalleryCount++;
      else if (gallery.length === 1 && (!p.images || p.images.length === 0)) syncedSingleCount++;

      if (changed || JSON.stringify(p.images?.map(x => x.url) || []) !== JSON.stringify(gallery.map(x => x.url))) {
        await Product.updateOne(
          { _id: p._id },
          { $set: { imageUrl: primaryUrl, imagePublicId: primaryPublicId, images: gallery } }
        );
      }
    } catch (err) {
      errorCount++;
      console.warn(`ERR | ${p.productId} (${p.englishName}): ${err.message}`);
    }
  }

  console.log('DONE:', JSON.stringify({
    totalProducts: products.length,
    replacedPrimary: replacedCount,
    multiGalleryProducts: multiGalleryCount,
    syncedSingleProducts: syncedSingleCount,
    errors: errorCount,
  }, null, 2));

  await mongoose.disconnect();
})();
