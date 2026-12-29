const mongoose = require('mongoose');

function computeStockStatus(stockQty, minStockQty, maxStockQty) {
  if (stockQty <= 0) return 'Out of Stock';
  if (stockQty <= minStockQty) return 'Low Stock';
  if (maxStockQty > 0 && stockQty > maxStockQty) return 'Overstock';
  return 'Available';
}

const productSchema = new mongoose.Schema({
  productId: { type: String, required: true, unique: true, index: true },
  type: { type: String, enum: ['vegetable', 'fruit'], required: true, index: true },
  englishName: { type: String, required: true, trim: true },
  bengaliName: { type: String, default: '', trim: true },
  transliteration: { type: String, default: '', trim: true },
  hindiName: { type: String, default: '', trim: true },
  category: { type: String, required: true, index: true },
  availability: {
    type: String,
    enum: ['Common', 'Seasonal', 'Uncommon', 'Occasional', 'Exotic', 'Regional'],
    default: 'Common',
    index: true
  },
  season: { type: String, default: 'Year-round' },
  varieties: [{ type: String }],
  regionalNames: [{ type: String }],
  unit: {
    type: String,
    enum: ['kg', 'gm', 'piece', 'bunch', 'dozen', 'packet', 'litre'],
    default: 'kg'
  },
  price: { type: Number, default: 0, min: 0 },
  costPrice: { type: Number, default: 0, min: 0 },
  stockQty: { type: Number, default: 0, min: 0 },
  minStockQty: { type: Number, default: 5, min: 0 },
  maxStockQty: { type: Number, default: 100, min: 0 },
  stockStatus: {
    type: String,
    enum: ['Available', 'Low Stock', 'Out of Stock', 'Overstock'],
    default: 'Out of Stock',
    index: true
  },
  inShop: { type: Boolean, default: false, index: true },
  imageUrl: { type: String, default: '' },
  imagePublicId: { type: String, default: '' },
  images: [{
    url: { type: String, required: true },
    publicId: { type: String, default: '' },
  }],
  ratingAvg: { type: Number, default: 0, min: 0, max: 5 },
  ratingCount: { type: Number, default: 0, min: 0 },
  totalSoldQty: { type: Number, default: 0, min: 0 },
  totalWastedQty: { type: Number, default: 0, min: 0 },
  isCustom: { type: Boolean, default: false }
}, { timestamps: true });

productSchema.pre('save', function (next) {
  this.stockStatus = computeStockStatus(this.stockQty, this.minStockQty, this.maxStockQty);
  next();
});

productSchema.statics.computeStockStatus = computeStockStatus;

module.exports = mongoose.model('Product', productSchema);
