const fs = require('fs');
const path = require('path');
const vm = require('vm');
const dotenv = require('dotenv');
const Product = require('../models/Product');
const { connectDatabase } = require('../config/db');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

function loadMasterProduceFromFrontend() {
  const dbPath = path.join(__dirname, '..', '..', 'js', 'produce-db.js');
  const code = fs.readFileSync(dbPath, 'utf8');
  const sandbox = {
    window: {},
    localStorage: { getItem: () => null, setItem: () => {} },
    console
  };
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return sandbox.window.PRODUCE_MASTER_DB || [];
}

async function seedProductsIfNeeded(forceReset = false) {
  const existingCount = await Product.countDocuments();
  if (existingCount > 0 && !forceReset) {
    return { skipped: true, existingCount };
  }

  const master = loadMasterProduceFromFrontend();
  if (!master.length) return { seeded: 0 };

  const ops = master.map(item => {
    const inShop = !!item.defaultInShop;
    const initialStock = inShop ? (item.defaultUnit === 'gm' ? 1000 : 25) : 0;
    const minStock = item.defaultUnit === 'gm' ? 250 : 5;
    const maxStock = item.defaultUnit === 'gm' ? 5000 : 100;
    return {
      updateOne: {
        filter: { productId: item.id },
        update: {
          $setOnInsert: {
            productId: item.id,
            type: item.type,
            englishName: item.englishName,
            bengaliName: item.bengaliName || '',
            transliteration: item.transliteration || '',
            hindiName: item.hindiName || '',
            category: item.category,
            availability: item.availability || 'Common',
            season: item.season || 'Year-round',
            varieties: item.varieties || [],
            regionalNames: item.regionalNames || [],
            unit: item.defaultUnit || 'kg',
            price: 0,
            costPrice: 0,
            stockQty: initialStock,
            minStockQty: minStock,
            maxStockQty: maxStock,
            stockStatus: Product.computeStockStatus(initialStock, minStock, maxStock),
            inShop,
            isCustom: false
          }
        },
        upsert: true
      }
    };
  });

  await Product.bulkWrite(ops);
  const total = await Product.countDocuments();
  console.log(`[Seed] Verified ${total} Indian vegetables & fruits in MongoDB`);
  return { seeded: master.length, total };
}

if (require.main === module) {
  (async () => {
    const ok = await connectDatabase();
    if (!ok) process.exit(1);
    await seedProductsIfNeeded(true);
    process.exit(0);
  })();
}

module.exports = { seedProductsIfNeeded, loadMasterProduceFromFrontend };
