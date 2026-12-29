/**
 * Automated Produce Image Importer (Wikimedia Commons Commercial-Safe -> Cloudinary -> MongoDB)
 * Modes:
 *   node scripts/importProduceImages.js --verify          (Read-only verification across all products)
 *   node scripts/importProduceImages.js --pilot=8         (Upload & save 8 verified products as pilot test)
 *   node scripts/importProduceImages.js --apply           (Bulk upload remaining verified products missing images)
 */

const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const cloudinary = require('cloudinary').v2;
const Product = require('../models/Product');
const { initCloudinary } = require('../config/cloudinary');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const REPORT_PATH = path.resolve(
  'C:/Users/DEBASMITA CHATTERJEE/.gemini/antigravity/brain/e20445e7-dab1-46a0-ad56-e7cf0d60856d/scratch/image_verification_report.json'
);

const WIKI_OVERRIDES = {
  'Apple': 'Apple',
  'Banana': 'Banana',
  'Mango': 'Mango',
  'Orange': 'Orange (fruit)',
  'Papaya': 'Papaya',
  'Coconut': 'Coconut',
  'Guava': 'Guava',
  'Pomegranate': 'Pomegranate',
  'Muskmelon': 'Cantaloupe',
  'Brinjal / Eggplant': 'Eggplant',
  'Black-eyed Peas': 'Black-eyed pea',
  'Okra / Lady\'s Finger': 'Okra',
  'Bottle Gourd': 'Calabash',
  'Bitter Gourd': 'Momordica charantia',
  'Ridge Gourd': 'Luffa acutangula',
  'Sponge Gourd': 'Luffa aegyptiaca',
  'Pointed Gourd': 'Trichosanthes dioica',
  'Snake Gourd': 'Trichosanthes cucumerina',
  'Ash Gourd / Winter Melon': 'Winter melon',
  'Winter Melon': 'Winter melon',
  'Round Gourd': 'Praecitrullus fistulosus',
  'Ivy Gourd': 'Coccinia grandis',
  'Teasel Gourd / Spine Gourd': 'Momordica dioica',
  'Chayote': 'Chayote',
  'Yellow Cucumber': 'Cucumber',
  'Snake Melon': 'Armenian cucumber',
  'Green Peas': 'Pea',
  'French Beans': 'Green bean',
  'Broad Beans / Hyacinth Beans': 'Broad bean',
  'Flat Beans': 'Lablab purpureus',
  'Cluster Beans': 'Guar',
  'Cowpea / Yardlong Beans': 'Yardlong bean',
  'Runner Beans': 'Phaseolus coccineus',
  'Sword Beans': 'Canavalia gladiata',
  'Snow Peas': 'Snow pea',
  'Sugar Snap Peas': 'Snap pea',
  'Chickpeas (Green)': 'Chickpea',
  'Fresh Pigeon Peas': 'Pigeon pea',
  'Soybean Pods': 'Edamame',
  'Red Amaranth': 'Amaranthus cruentus',
  'Green Amaranth': 'Amaranthus viridis',
  'Amaranth Stem': 'Amaranthus viridis',
  'Malabar Spinach': 'Basella alba',
  'Mustard Greens': 'Brassica juncea',
  'Mustard Cabbage': 'Brassica juncea',
  'Santol': 'Sandoricum koetjape',
  'Noni Fruit': 'Morinda citrifolia',
  'Fennel Bulb': 'Fennel',
  'Fenugreek Leaves': 'Fenugreek',
  'Fenugreek Sprouts': 'Fenugreek',
  'Bathua Leaves (Chenopodium)': 'Chenopodium album',
  'Chenopodium': 'Chenopodium album',
  'Water Spinach': 'Ipomoea aquatica',
  'Jute Leaves': 'Corchorus olitorius',
  'Drumstick': 'Moringa oleifera',
  'Drumstick Leaves': 'Moringa oleifera',
  'Colocasia Leaves / Taro Leaves': 'Colocasia esculenta',
  'Colocasia Corm': 'Taro',
  'Colocasia Stem': 'Taro',
  'Colocasia Stolons': 'Taro',
  'Taro Root': 'Taro',
  'Taro': 'Taro',
  'Dill Leaves': 'Dill',
  'Celery Leaves': 'Celery',
  'Red Radish': 'Radish',
  'Mung Beans': 'Mung bean',
  'Romanesco': 'Romanesco broccoli',
  'Iceberg Lettuce': 'Lettuce',
  'Elephant Foot Yam': 'Amorphophallus paeoniifolius',
  'Greater Yam': 'Dioscorea alata',
  'Chinese Potato': 'Coleus rotundifolius',
  'Water Chestnut': 'Water caltrop',
  'Turmeric Root': 'Turmeric',
  'Kohlrabi Root': 'Kohlrabi',
  'Knol-Khol': 'Kohlrabi',
  'Kohlrabi': 'Kohlrabi',
  'Green Cabbage': 'Cabbage',
  'Red Cabbage': 'Red cabbage',
  'Bok Choy / Pak Choi': 'Bok choy',
  'Napa Cabbage': 'Napa cabbage',
  'Green Chilli': 'Chili pepper',
  'Capsicum': 'Bell pepper',
  'Green Capsicum': 'Bell pepper',
  'Red Capsicum': 'Bell pepper',
  'Yellow Capsicum': 'Bell pepper',
  'Orange Capsicum': 'Bell pepper',
  'Coriander Leaves': 'Coriander',
  'Mint Leaves': 'Mentha',
  'Curry Leaves': 'Curry tree',
  'Spring Onion Greens': 'Scallion',
  'Agathi Leaves': 'Sesbania grandiflora',
  'Agathi': 'Sesbania grandiflora',
  'Agathi Flowers': 'Sesbania grandiflora',
  'Purslane': 'Portulaca oleracea',
  'Gongura Leaves': 'Hibiscus sabdariffa',
  'Raw Banana': 'Cooking banana',
  'Raw Papaya': 'Papaya',
  'Raw Jackfruit (Echor)': 'Jackfruit',
  'Tender Jackfruit': 'Jackfruit',
  'Green Jackfruit': 'Jackfruit',
  'Brinjal (Round)': 'Eggplant',
  'Brinjal (Long)': 'Eggplant',
  'White Brinjal': 'Eggplant',
  'Green Brinjal': 'Eggplant',
  'Small Brinjal': 'Eggplant',
  'Banana Flower / Blossom': 'Musa acuminata flower',
  'Banana Stem': 'Banana stem',
  'Lotus Stem': 'Nelumbo nucifera',
  'Lotus Root': 'Nelumbo nucifera',
  'Pumpkin Flower': 'Squash blossom',
  'Pumpkin Leaves': 'Pumpkin',
  'Pumpkin Stem': 'Pumpkin',
  'Cauliflower Stem': 'Cauliflower',
  'Broccoli Stem': 'Broccoli',
  'Carrot Leaves': 'Carrot',
  'Radish Leaves': 'Radish',
  'Turnip Greens': 'Turnip',
  'Beetroot Leaves': 'Beetroot',
  'Sweet Potato Leaves': 'Sweet potato',
  'Pointed Gourd Leaves': 'Trichosanthes dioica',
  'Bamboo Shoots': 'Bamboo shoot',
  'Tender Bamboo Shoots': 'Bamboo shoot',
  'Fiddlehead Fern': 'Fiddlehead fern',
  'Kachnar Buds': 'Bauhinia variegata',
  'Kachnar': 'Bauhinia variegata',
  'Hog Plum': 'Spondias mombin',
  'Elephant Apple': 'Dillenia indica',
  'Indian Olive': 'Elaeocarpus serratus',
  'Malabar Tamarind': 'Garcinia gummi-gutta',
  'Raw Mango': 'Mango',
  'Tender Tamarind': 'Tamarind',
  'Sweet Tamarind': 'Tamarind',
  'Tamarind': 'Tamarind',
  'Wood Apple / Bael': 'Aegle marmelos',
  'Indian Gooseberry (Amla)': 'Phyllanthus emblica',
  'Indian Jujube (Ber)': 'Ziziphus mauritiana',
  'Sapodilla': 'Manilkara zapota',
  'Custard Apple': 'Annona squamosa',
  'Sugar Apple': 'Annona squamosa',
  'Sweet Lime': 'Citrus limetta',
  'Lime (Kagzi)': 'Key lime',
  'Gondhoraj Lime': 'Persian lime',
  'Assam Lemon': 'Lemon',
  'Galgal Lemon': 'Lemon',
  'Jamun (Black Plum)': 'Syzygium cumini',
  'Phalsa': 'Grewia asiatica',
  'Palm Fruit (Taal)': 'Borassus flabellifer',
  'Palm Kernel (Ice Apple)': 'Borassus flabellifer',
  'Rose Apple': 'Syzygium jambos',
  'Wax Apple / Water Apple': 'Syzygium samarangense',
  'Velvet Apple': 'Diospyros blancoi',
  'Fox Nuts (Makhana)': 'Euryale ferox',
  'Dry Coconut': 'Copra',
  'Dates': 'Date palm',
  'Dried Figs': 'Fig',
  'Fig (Fresh)': 'Fig',
  'Apricot (Dried)': 'Apricot',
  'Apricot (Fresh)': 'Apricot',
  'Dried Cranberries': 'Dried cranberry',
  'Pine Nuts': 'Pine nut',
  'Peanuts': 'Peanut',
  'Black Raisins': 'Raisin',
  'Raisins': 'Raisin',
  'Prunes': 'Prune',
  'Monkey Jack': 'Artocarpus lacucha',
  'Burmese Grape': 'Baccaurea ramiflora',
  'Indian Persimmon': 'Diospyros malabarica',
  'Garcinia': 'Garcinia indica',
  'Kokum': 'Garcinia indica',
  'Mahua Fruit': 'Madhuca longifolia',
  'Wild Mango': 'Mangifera indica',
  'Karonda': 'Carissa carandas',
  'Kafal': 'Myrica esculenta',
  'Hisalu': 'Rubus ellipticus',
  'Chironji Fruit': 'Buchanania lanzan',
  'Lasoda': 'Cordia dichotoma',
  'Tendu Fruit': 'Diospyros melanoxylon',
  'Snake Fruit (Salak)': 'Salak',
  'Star Fruit': 'Carambola',
  'Bilimbi': 'Averrhoa bilimbi',
  'Paddy Straw Mushroom': 'Volvariella volvacea',
  'Straw Mushroom': 'Volvariella volvacea',
  'Milky Mushroom': 'Calocybe indica',
  'King Oyster Mushroom': 'Pleurotus eryngii',
  'Oyster Mushroom': 'Pleurotus ostreatus',
  'Button Mushroom': 'Agaricus bisporus',
  'Shiitake Mushroom': 'Shiitake',
  'Portobello Mushroom': 'Agaricus bisporus',
  'Enoki Mushroom': 'Enokitake',
  'Wood Ear Mushroom': 'Auricularia heimuer',
  'Chini Champa Banana': 'Lady Finger banana',
  'Nendran Banana': 'Plantain',
  'Cavendish Banana': 'Cavendish banana',
  'Robusta Banana': 'Cavendish banana',
  'Red Banana': 'Red banana',
  'Monthan Banana': 'Saba banana',
  'Sabri Banana': 'Banana',
  'Malbhog Banana': 'Banana',
  'Elaichi Banana': 'Lady Finger banana',
  'Martaman Banana': 'Banana',
  'Himsagar Mango': 'Himsagar',
  'Langra Mango': 'Langra',
  'Alphonso Mango': 'Alphonso mango',
  'Kesar Mango': 'Gir Kesar',
  'Dasheri Mango': 'Dasheri',
  'Totapuri Mango': 'Totapuri',
  'Banganapalli Mango': 'Banganapalli',
  'Blackcurrant': 'Blackcurrant',
  'Redcurrant': 'Redcurrant',
  'White Currant': 'White currant',
  'Kiwi': 'Kiwifruit',
  'Golden Kiwi': 'Kiwifruit',
  'Green Kiwi': 'Kiwifruit',
  'Baby Pineapple': 'Pineapple',
  'Yellow Dragon Fruit': 'Pitaya',
  'Red Dragon Fruit': 'Pitaya',
  'Dragon Fruit': 'Pitaya',
  'Cape Gooseberry': 'Physalis peruviana',
  'Acai Berry': 'Açaí palm',
  'Purple Cauliflower': 'Cauliflower',
  'Purple Carrot': 'Carrot',
  'Red Carrot': 'Carrot',
  'Yellow Carrot': 'Carrot',
  'Purple Potato': 'Potato',
  'Baby Spinach': 'Spinach',
  'Green Tomato': 'Tomato',
  'Yellow Tomato': 'Tomato',
  'Moong Sprouts': 'Mung bean sprout',
  'Chickpea Sprouts': 'Sprouting',
  'Moth Bean Sprouts': 'Moth bean',
  'Alfalfa Sprouts': 'Alfalfa sprouts',
  'Radish Microgreens': 'Microgreen',
  'Mustard Microgreens': 'Microgreen',
  'Sunflower Microgreens': 'Microgreen',
  'Broccoli Microgreens': 'Microgreen',
  'Pea Shoots': 'Pea',
  'Baby Corn': 'Baby corn',
  'Sweet Corn': 'Sweet corn',
  'Jalapeño': 'Jalapeño',
  'Jerusalem Artichoke': 'Jerusalem artichoke',
  'Macadamia Nut': 'Macadamia',
  'Goji Berry': 'Goji',
  'Nectarine': 'Peach',
  'Peach': 'Peach',
  'Prickly Pear': 'Opuntia',
  'Baobab Fruit': 'Adansonia digitata',
  'Mammee Apple': 'Mammea americana',
  'Kei Apple': 'Dovyalis caffra',
  'Governor\'s Plum': 'Flacourtia indica',
  'Sea Grape': 'Coccoloba uvifera',
  'Jabong': 'Pomelo'
};

const COMMONS_SEARCH_OVERRIDES = {
  'Raw Papaya': 'green papaya fruit',
  'Broad Beans / Hyacinth Beans': 'Vicia faba broad bean pods',
  'Peanuts': 'Arachis hypogaea peanuts',
  'Black-eyed Peas': 'Vigna unguiculata black eyed pea',
  'Banana Flower / Blossom': 'banana blossom flower',
  'Banana Stem': 'banana pseudostem pith',
  'Bathua Leaves (Chenopodium)': 'Chenopodium album plant leaves',
  'Red Carrot': 'red carrots vegetable',
  'Baby Spinach': 'baby spinach leaves',
  'Radish Microgreens': 'radish microgreens',
  'Mustard Microgreens': 'mustard microgreens',
  'Sunflower Microgreens': 'sunflower microgreens',
  'Broccoli Microgreens': 'broccoli microgreens',
  'Santol': 'Sandoricum koetjape fruit',
  'Noni Fruit': 'Morinda citrifolia noni fruit',
  'Baobab Fruit': 'Adansonia baobab fruit',
  'Mammee Apple': 'Mammea americana fruit',
  'Colocasia Leaves / Taro Leaves': 'Colocasia esculenta leaves',
  'Celery Leaves': 'Apium graveolens celery',
  'Red Radish': 'Raphanus sativus red radish',
  'Mung Beans': 'Vigna radiata mung bean',
  'Romanesco': 'Romanesco broccoli',
  'Mustard Greens': 'mustard greens vegetable'
};

// Pre-verified exact Wikimedia Commons filenames (resolved in 1 batch call with license verification, avoiding rate limits)
const EXACT_FILE_OVERRIDES = {
  'Papaya': 'File:Papaya - longitudinal section close-up view.jpg',
  'Pomegranate': 'File:Black Pomegranate.JPG',
  'Peanuts': 'File:Arachide1.jpg',
  'Banana Flower / Blossom': 'File:Ensete ventricosum - Flower detail 2.jpg',
  'Coconut': 'File:Coconuts - single and cracked open.jpg',
  'Fenugreek Leaves': 'File:Trigonella foenum-graecum.jpg',
  'Coriander Leaves': 'File:Koriander (Coriandrum sativum) Blätter-- Josef Schlaghecken.jpg',
  'Macadamia Nut': 'File:Macadamia_nuts_on_tree.JPG',
  'Goji Berry': 'File:Lycium_barbarum_-_Wolfberries_China_7-05.jpg',
  'Nectarine': 'File:Nectarine Fruit Development.jpg',
  'Peach': 'File:Starr-160309-4067-Prunus persica var persica-Flordaprince large fruit almost ripe-Hawea Pl Olinda-Maui (26861339822).jpg',
  'Plantain': 'File:Ripe plantains.jpg',
  'Prickly Pear': 'File:Opuntia_littoralis_var_vaseyi_4.jpg',
  'Kei Apple': 'File:Dovyalis_caffra01.jpg',
  'Governor\'s Plum': 'File:Flacourtia_indica_fruit_in_Hyderabad_W_IMG_7482.jpg',
  'Sea Grape': 'File:Coccoloba_uvifera_-_Turner_Brockman_-_613727776.jpeg',
  'Jabong': 'File:Pomelo_fruit.jpg',
  'Dill Leaves': 'File:Aneth FR 2012.jpg',
  'Runner Beans': 'File:Thriving runner beans in the vegetable garden at York Gate. - geograph.org.uk - 1586872.jpg',
  'Mustard Cabbage': 'File:Brassica juncea.jpg',
  'Pumpkin Flower': 'File:Zucchini flowers - stierch.jpg',
  'Kachnar Buds': 'File:Bauhinia variegata flower.jpg',
  'Asparagus': 'File:Asparagus (86899).jpg',
  'Fennel Bulb': 'File:Foeniculum July 2011-1a.jpg',
  'Iceberg Lettuce': 'File:Iceberg lettuce in SB.jpg',
  'Microgreens': 'File:Fenugreek Sprouts.jpg'
};

function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function fetchJsonWithRetry(url, retries = 5) {
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'SabziBazarImageVerifier/1.0 (https://github.com/sabzibazar; contact@sabzibazar.local)' }
    });
    if (res.ok) return res.json();
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      await delay(1000 * (attempt + 1));
      continue;
    }
    throw new Error(`HTTP ${res.status}`);
  }
}

function isCommercialLicenseOk(extmetadata = {}) {
  const shortName = (extmetadata.LicenseShortName?.value || '').toLowerCase();
  const usage = (extmetadata.UsageTerms?.value || '').toLowerCase();
  const licenseUrl = (extmetadata.LicenseUrl?.value || '').toLowerCase();
  const combined = `${shortName} ${usage} ${licenseUrl}`;

  if (!shortName && !usage) return { ok: false, reason: 'missing_license' };
  if (/non-?commercial|\bnc\b|-nc|fair use|all rights reserved|unknown/i.test(combined)) {
    return { ok: false, reason: `restricted: ${shortName || usage}` };
  }
  if (/cc0|public domain|\bpd\b|pdm|cc[\s-]by|attribution|gfdl|free art|fal|gnu free|no restrictions/i.test(combined)) {
    return { ok: true, license: extmetadata.LicenseShortName?.value || extmetadata.UsageTerms?.value };
  }
  return { ok: false, reason: `unverified: ${shortName || usage}` };
}

function isBadFilename(titleOrUrl = '', productName = '') {
  const s = titleOrUrl.toLowerCase();
  if (/\.(svg|tif|tiff|pdf|ogg|ogv|webm|gif)/i.test(s)) return true;
  const allowFlower = /\b(flower|blossom|bud|buds)\b/i.test(productName);
  if (!allowFlower && /\b(flower|flowers)\b/i.test(s)) return true;
  return /\b(map|range|distribution|flag|coat_of_arms|logo|icon|diagram|chart|stamp|coin|portrait|person|people|herbarium|illustration|drawing|sketch|köhler|kohler|medizinal|flora_von|blossom_and_leaf_plate|juice|concert|paris|vip_room|observes|chokha|seikei|zusetsu|blanco|peanut_butter_fruit|chopping)\b/i.test(s);
}

function getWikipediaLookupTitle(product) {
  const en = product.englishName.trim();
  if (WIKI_OVERRIDES[en]) return WIKI_OVERRIDES[en];
  return en.replace(/\([^)]*\)/g, '').split('/')[0].trim();
}

async function batchWikipediaPageImages(titles) {
  const resultMap = new Map();
  for (let i = 0; i < titles.length; i += 25) {
    const chunk = [...new Set(titles.slice(i, i + 25))];
    const url = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(chunk.join('|'))}&redirects=1&prop=pageimages&pithumbsize=640&format=json`;
    const data = await fetchJsonWithRetry(url);
    const normalized = new Map((data?.query?.normalized || []).map(n => [n.from, n.to]));
    const redirects = new Map((data?.query?.redirects || []).map(r => [r.from, r.to]));
    const pagesByTitle = new Map();
    for (const pg of Object.values(data?.query?.pages || {})) {
      if (pg.title && pg.pageimage) {
        pagesByTitle.set(pg.title, { pageTitle: pg.title, pageimage: pg.pageimage });
      }
    }

    for (const orig of chunk) {
      let cur = orig;
      if (normalized.has(cur)) cur = normalized.get(cur);
      for (let hop = 0; hop < 4 && redirects.has(cur); hop++) cur = redirects.get(cur);
      const hit = pagesByTitle.get(cur);
      if (hit && !isBadFilename(hit.pageimage)) {
        resultMap.set(orig, hit);
      }
    }
    await delay(120);
  }
  return resultMap;
}

async function batchCommonsFileInfo(fileNames) {
  const fileMap = new Map();
  const unique = [...new Set(fileNames.map(f => f.startsWith('File:') ? f : `File:${f}`))];
  for (let i = 0; i < unique.length; i += 25) {
    const chunk = unique.slice(i, i + 25);
    const url = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(chunk.join('|'))}&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiurlwidth=640&format=json`;
    const data = await fetchJsonWithRetry(url);
    const normalized = new Map((data?.query?.normalized || []).map(n => [n.from, n.to]));
    const byTitle = new Map();

    for (const pg of Object.values(data?.query?.pages || {})) {
      const info = pg?.imageinfo?.[0];
      if (!info) continue;
      const mime = (info.mime || '').toLowerCase();
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) continue;
      if ((info.width || 0) < 200 || (info.height || 0) < 150) continue;
      const lic = isCommercialLicenseOk(info.extmetadata);
      if (!lic.ok) continue;

      byTitle.set(pg.title, {
        fileTitle: pg.title,
        sourceUrl: info.thumburl || info.url,
        originalUrl: info.url,
        mime,
        license: lic.license
      });
    }

    for (const orig of chunk) {
      const target = normalized.get(orig) || orig;
      if (byTitle.has(target)) fileMap.set(orig, byTitle.get(target));
    }
    await delay(120);
  }
  return fileMap;
}

const searchCache = new Map();

async function searchCommonsFiles(queryText, productName = '') {
  const allowFlower = /\b(flower|blossom|bud|buds)\b/i.test(productName);
  const cacheKey = `${queryText}::${allowFlower}`;
  if (searchCache.has(cacheKey)) return searchCache.get(cacheKey);

  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(queryText)}&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url|mime|size|extmetadata&iiurlwidth=640&format=json`;
  const data = await fetchJsonWithRetry(url);
  const pages = Object.values(data?.query?.pages || {}).sort((a, b) => (a.index || 99) - (b.index || 99));

  for (const p of pages) {
    const info = p?.imageinfo?.[0];
    if (!info) continue;
    const mime = (info.mime || '').toLowerCase();
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime)) continue;
    if ((info.width || 0) < 200 || (info.height || 0) < 150) continue;
    if (isBadFilename(p.title, productName)) continue;
    const lic = isCommercialLicenseOk(info.extmetadata);
    if (!lic.ok) continue;

    const hit = {
      fileTitle: p.title,
      sourceUrl: info.thumburl || info.url,
      originalUrl: info.url,
      mime,
      license: lic.license,
      matchedVia: `commons_search:${queryText}`
    };
    searchCache.set(cacheKey, hit);
    return hit;
  }
  searchCache.set(cacheKey, null);
  return null;
}

function getParentSpeciesFallback(product) {
  const en = product.englishName;
  if (/mango/i.test(en) && en !== 'Mango') return 'Mango';
  if (/banana/i.test(en) && en !== 'Banana') return 'Banana';
  if (/lemon|lime/i.test(en)) return 'Lemon';
  if (/mushroom/i.test(en)) return 'Mushroom';
  if (/microgreen/i.test(en)) return 'Microgreen';
  if (/sprout/i.test(en)) return 'Sprouting';
  if (/pepper|capsicum/i.test(en)) return 'Bell pepper';
  if (/tomato/i.test(en)) return 'Tomato';
  if (/carrot/i.test(en)) return 'Carrot';
  if (/brinjal/i.test(en)) return 'Eggplant';
  if (/gourd/i.test(en)) return 'Calabash';
  return null;
}

async function resolveAllProductsVerified(products) {
  const lookupMap = new Map();
  const allTitles = [];
  for (const p of products) {
    const t = getWikipediaLookupTitle(p);
    lookupMap.set(p.productId, t);
    allTitles.push(t);
    const parent = getParentSpeciesFallback(p);
    if (parent) allTitles.push(parent);
  }

  // Batch fetch Wikipedia pageimages + pre-verified exact file overrides
  const wikiPageHits = await batchWikipediaPageImages(allTitles);
  const fileNames = [
    ...[...wikiPageHits.values()].map(v => v.pageimage),
    ...Object.values(EXACT_FILE_OVERRIDES)
  ];
  const commonsMeta = await batchCommonsFileInfo(fileNames);

  const results = [];
  const unresolved = [];

  for (const p of products) {
    const exactOverride = EXACT_FILE_OVERRIDES[p.englishName];
    if (exactOverride && commonsMeta.has(exactOverride)) {
      results.push({
        product: p,
        resolved: { ...commonsMeta.get(exactOverride), matchedVia: 'commons_verified_file', matchQuality: 'exact_botanical' }
      });
      continue;
    }

    const t = lookupMap.get(p.productId);
    const pageHit = wikiPageHits.get(t);
    const rawFile = pageHit ? commonsMeta.get(`File:${pageHit.pageimage}`) : null;
    const fileInfo = (rawFile && !isBadFilename(rawFile.fileTitle, p.englishName) && !COMMONS_SEARCH_OVERRIDES[p.englishName]) ? rawFile : null;

    if (fileInfo) {
      results.push({
        product: p,
        resolved: { ...fileInfo, matchedVia: `wikipedia:${pageHit.pageTitle}`, matchQuality: 'exact_botanical' }
      });
    } else {
      unresolved.push(p);
    }
  }

  // Polite sequential Commons search for remaining items (avoids any 429 rate limits)
  for (const p of unresolved) {
    const clean = getWikipediaLookupTitle(p);
    const customQ = COMMONS_SEARCH_OVERRIDES[p.englishName];
    let hit = null;
    try {
      if (customQ) {
        hit = await searchCommonsFiles(customQ, p.englishName);
        await delay(350);
      }
      if (!hit) {
        hit = await searchCommonsFiles(`${clean} ${p.type}`, p.englishName);
        await delay(350);
      }
      if (!hit && clean !== p.englishName) {
        hit = await searchCommonsFiles(clean, p.englishName);
        await delay(350);
      }
    } catch {}

    if (hit) {
      results.push({ product: p, resolved: { ...hit, matchQuality: 'commons_search' } });
    } else {
      const parentTitle = getParentSpeciesFallback(p);
      const pHit = parentTitle ? wikiPageHits.get(parentTitle) : null;
      const pInfo = pHit ? commonsMeta.get(`File:${pHit.pageimage}`) : null;
      results.push({
        product: p,
        resolved: pInfo ? { ...pInfo, matchedVia: `parent:${pHit.pageTitle}`, matchQuality: 'parent_species' } : null
      });
    }
  }

  return results;
}

async function listAllCloudinaryProducts() {
  const set = new Set();
  let nextCursor = undefined;
  do {
    const res = await cloudinary.api.resources({
      type: 'upload',
      prefix: 'sabzibazar/products',
      max_results: 500,
      next_cursor: nextCursor
    });
    for (const r of (res.resources || [])) set.add(r.public_id);
    nextCursor = res.next_cursor;
  } while (nextCursor);
  return set;
}

async function uploadVerifiedProduct(product, resolved, existingPublicIds) {
  const publicIdShort = product.productId;
  const fullPublicId = `sabzibazar/products/${publicIdShort}`;

  if (product.imageUrl && product.imageUrl.trim() !== '') {
    return { status: 'skipped_already_in_db', url: product.imageUrl };
  }

  if (existingPublicIds.has(fullPublicId)) {
    const existingUrl = cloudinary.url(fullPublicId, { secure: true, width: 640, height: 640, crop: 'limit', quality: 'auto', fetch_format: 'auto' });
    await Product.updateOne(
      { _id: product._id, $or: [{ imageUrl: '' }, { imageUrl: { $exists: false } }] },
      { $set: { imageUrl: existingUrl, imagePublicId: fullPublicId } }
    );
    return { status: 'linked_existing_cloudinary', url: existingUrl };
  }

  let imgRes = null;
  for (let att = 0; att < 3; att++) {
    imgRes = await fetch(resolved.sourceUrl, {
      headers: { 'User-Agent': 'SabziBazarImageImporter/1.0 (contact@sabzibazar.local)' }
    });
    if (imgRes.ok) break;
    if ((imgRes.status === 429 || imgRes.status >= 500) && att < 2) {
      await delay(800 * (att + 1));
      continue;
    }
    break;
  }
  if (!imgRes || !imgRes.ok) throw new Error(`Download HTTP ${imgRes?.status || 'fail'}`);
  const buf = Buffer.from(await imgRes.arrayBuffer());
  const mime = resolved.mime || imgRes.headers.get('content-type')?.split(';')[0] || 'image/jpeg';
  const dataUri = `data:${mime};base64,${buf.toString('base64')}`;

  const uploaded = await cloudinary.uploader.upload(dataUri, {
    folder: 'sabzibazar/products',
    public_id: publicIdShort,
    overwrite: false,
    resource_type: 'image',
    transformation: [{ width: 640, height: 640, crop: 'limit', quality: 'auto', fetch_format: 'auto' }]
  });

  await Product.updateOne(
    { _id: product._id, $or: [{ imageUrl: '' }, { imageUrl: { $exists: false } }] },
    { $set: { imageUrl: uploaded.secure_url, imagePublicId: uploaded.public_id } }
  );

  return { status: 'uploaded', url: uploaded.secure_url };
}

async function runWithConcurrency(items, worker, concurrency = 4) {
  const results = new Array(items.length);
  let idx = 0;
  async function next() {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await worker(items[current], current);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => next()));
  return results;
}

async function main() {
  const args = process.argv.slice(2);
  const isVerify = args.includes('--verify');
  const isApply = args.includes('--apply');
  const pilotArg = args.find(a => a.startsWith('--pilot='));
  const pilotLimit = pilotArg ? Number(pilotArg.split('=')[1]) : 0;

  if (!isVerify && !isApply && !pilotLimit) {
    console.log('Usage: node scripts/importProduceImages.js [--verify | --pilot=8 | --apply]');
    process.exit(0);
  }

  await mongoose.connect(process.env.MONGODB_URI, { dbName: 'sabzibazar' });
  const products = await Product.find({}).sort({ inShop: -1, productId: 1 }).lean();

  if (isVerify) {
    console.log(`Verifying commercial-use Wikimedia images (batched) for ${products.length} products...`);
    const resolvedList = await resolveAllProductsVerified(products);
    const matches = resolvedList.map(({ product: p, resolved }) => ({
      productId: p.productId,
      englishName: p.englishName,
      bengaliName: p.bengaliName,
      category: p.category,
      inShop: p.inShop,
      hasExistingDbImage: !!(p.imageUrl && p.imageUrl.trim()),
      matched: !!resolved,
      matchQuality: resolved?.matchQuality || 'unmatched',
      license: resolved?.license || null,
      mime: resolved?.mime || null,
      fileTitle: resolved?.fileTitle || null,
      sourceUrl: resolved?.sourceUrl || null,
      matchedVia: resolved?.matchedVia || null
    }));

    fs.writeFileSync(REPORT_PATH, JSON.stringify(matches, null, 2));
    const exact = matches.filter(m => m.matchQuality === 'exact_botanical').length;
    const commons = matches.filter(m => m.matchQuality === 'commons_search').length;
    const parent = matches.filter(m => m.matchQuality === 'parent_species').length;
    const unmatched = matches.filter(m => !m.matched);

    console.log(JSON.stringify({
      total: matches.length,
      verifiedTotal: matches.length - unmatched.length,
      exactBotanical: exact,
      commonsSearch: commons,
      parentSpecies: parent,
      unmatchedCount: unmatched.length,
      unmatchedList: unmatched.map(u => `${u.productId}: ${u.englishName}`),
      sampleMatches: matches.slice(0, 15).map(m => ({
        id: m.productId,
        name: m.englishName,
        quality: m.matchQuality,
        license: m.license,
        file: m.fileTitle
      }))
    }, null, 2));
  } else {
    if (!initCloudinary()) throw new Error('Cloudinary not configured in backend/.env');
    if (!fs.existsSync(REPORT_PATH)) throw new Error('Run --verify first to generate verified report.');

    const report = JSON.parse(fs.readFileSync(REPORT_PATH, 'utf8'));
    const reportMap = new Map(report.filter(r => r.matched).map(r => [r.productId, r]));
    const existingPublicIds = await listAllCloudinaryProducts();

    const targets = products.filter(p => (!p.imageUrl || p.imageUrl.trim() === '') && reportMap.has(p.productId));
    const selected = pilotLimit > 0 ? targets.slice(0, pilotLimit) : targets;

    console.log(`Processing ${selected.length} products (pilot=${pilotLimit || 'OFF'})...`);
    const results = await runWithConcurrency(selected, async (p) => {
      try {
        const out = await uploadVerifiedProduct(p, reportMap.get(p.productId), existingPublicIds);
        console.log(`OK | ${p.productId} | ${p.englishName} -> ${out.status}`);
        return { productId: p.productId, englishName: p.englishName, ...out };
      } catch (err) {
        const msg = err?.message || err?.error?.message || JSON.stringify(err);
        console.warn(`ERR | ${p.productId} | ${p.englishName}: ${msg}`);
        return { productId: p.productId, englishName: p.englishName, status: 'error', error: msg };
      }
    }, pilotLimit ? 2 : 4);
    console.log('SUMMARY:', JSON.stringify({
      processed: results.length,
      uploaded: results.filter(r => r.status === 'uploaded').length,
      linkedExisting: results.filter(r => r.status === 'linked_existing_cloudinary').length,
      errors: results.filter(r => r.status === 'error').length
    }));
  }

  await mongoose.disconnect();
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
