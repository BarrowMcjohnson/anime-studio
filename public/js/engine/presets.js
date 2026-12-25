/* Ready-made looks for the library (outfits + hairstyles) and colour palettes. */
export const HAIR_COLORS = ['#1b1a22', '#3a2a22', '#6b4429', '#c8782a', '#e8c46a', '#f4f4fa', '#9aa3b2', '#e8a0b8', '#f06aa8', '#c43c48', '#7a4ae0', '#2a6adf', '#3ac9c0', '#4caf6a'];
export const EYE_COLORS = ['#3a2a22', '#6b4429', '#2a6adf', '#3ac9c0', '#4caf6a', '#7a4ae0', '#c43c48', '#e8c46a', '#9aa3b2'];
export const CLOTH_COLORS = ['#ffffff', '#1b1b20', '#c43c48', '#e8a0b8', '#2b4a8f', '#3b5b8f', '#4caf6a', '#e8c46a', '#7a4ae0', '#6b4429', '#9aa3b2'];

const o = (type, color, extra = {}) => ({ type, color, ...extra });

export const OUTFIT_PRESETS = [
  { id: 'casual-hoodie', name: 'Casual hoodie', tags: ['casual', 'hoodie', 'street', 'jeans'], outfit: { top: o('hoodie', '#6a5acd', { fit: 'loose' }), bottom: o('jeans', '#3b5b8f'), shoes: o('sneakers', '#f4f4f4'), legwear: null, outer: null, dress: null } },
  { id: 'school-uniform', name: 'School uniform', tags: ['school', 'uniform', 'sailor', 'skirt'], outfit: { top: o('sailor_top', '#ffffff', { accent: '#1f3a7a' }), bottom: o('pleated_skirt', '#1f3a7a', { accent: '#8aa0d8' }), legwear: o('knee_socks', '#ffffff'), shoes: o('loafers', '#2a2024'), outer: null, dress: null } },
  { id: 'blazer-uniform', name: 'Blazer uniform', tags: ['school', 'uniform', 'blazer', 'formal'], outfit: { top: o('shirt', '#ffffff'), outer: o('blazer', '#2b3350', { accent: '#c43c48' }), bottom: o('pleated_skirt', '#3b3f5c', { accent: '#c43c48' }), legwear: o('tights', '#17171c'), shoes: o('loafers', '#2a2024'), dress: null }, acc: [o('tie', '#c43c48')] },
  { id: 'summer-dress', name: 'Summer dress', tags: ['summer', 'dress', 'cute', 'sundress'], outfit: { dress: o('sundress', '#f4b6c8'), shoes: o('sandals', '#ffffff'), top: null, bottom: null, outer: null, legwear: null } },
  { id: 'streetwear', name: 'Streetwear', tags: ['street', 'jacket', 'leather', 'cool'], outfit: { top: o('tee', '#ffffff'), outer: o('leather_jacket', '#2b2024'), bottom: o('jeans', '#2a3550'), shoes: o('boots', '#2a2024'), legwear: null, dress: null } },
  { id: 'oversized-black', name: 'Oversized black hoodie', tags: ['hoodie', 'oversized', 'black', 'skirt', 'stockings', 'goth'], outfit: { top: o('hoodie', '#1b1b20', { fit: 'oversized' }), bottom: o('mini_skirt', '#c92a3a'), legwear: o('thigh_highs', '#111116'), shoes: o('sneakers', '#f4f4f4'), outer: null, dress: null } },
  { id: 'gothic', name: 'Gothic', tags: ['gothic', 'dark', 'black', 'goth', 'dress'], outfit: { dress: o('long_dress', '#17171c', { accent: '#7a1a2a' }), legwear: o('tights', '#17171c'), shoes: o('high_boots', '#111116'), top: null, bottom: null, outer: null }, acc: [o('choker', '#17171c')] },
  { id: 'sporty', name: 'Sporty', tags: ['sport', 'gym', 'shorts', 'athletic'], outfit: { top: o('tank', '#2a6adf', { fit: 'tight' }), bottom: o('short_shorts', '#1b1b20'), shoes: o('sneakers', '#f4f4f4'), legwear: o('ankle_socks', '#ffffff'), outer: null, dress: null }, acc: [o('wristbands', '#ffffff'), o('headband', '#c43c48')] },
  { id: 'winter', name: 'Winter coat', tags: ['winter', 'coat', 'scarf', 'warm'], outfit: { top: o('sweater', '#f2e8e8', { fit: 'loose' }), outer: o('coat', '#7a5a42'), bottom: o('pants', '#2b2d3a'), shoes: o('boots', '#2a2024'), legwear: null, dress: null }, acc: [o('scarf', '#c43c48'), o('beanie', '#2b2d3a')] },
  { id: 'cardigan-skirt', name: 'Cardigan & skirt', tags: ['cute', 'cardigan', 'skirt', 'soft'], outfit: { top: o('blouse', '#ffffff'), outer: o('cardigan', '#e8c8a8'), bottom: o('long_skirt', '#6b4429'), shoes: o('loafers', '#2a2024'), legwear: null, dress: null } },
  { id: 'business', name: 'Business', tags: ['business', 'office', 'formal', 'suit'], outfit: { top: o('shirt', '#ffffff'), outer: o('blazer', '#2b2d3a'), bottom: o('pants', '#2b2d3a'), shoes: o('loafers', '#17171c'), legwear: null, dress: null }, acc: [o('tie', '#2b4a8f')] },
  { id: 'cargo-crop', name: 'Cargo & crop top', tags: ['street', 'cargo', 'crop', 'cool'], outfit: { top: o('crop_top', '#e8e8ee'), outer: o('bomber_jacket', '#4a5a3a'), bottom: o('cargo_pants', '#6b6a58'), shoes: o('sneakers', '#1b1b20'), legwear: null, dress: null } },
];

export const HAIR_PRESETS = [
  { id: 'long-white', name: 'Long white', tags: ['long', 'white', 'straight'], hair: { style: 'long', color: '#f4f4fa', bangs: 'straight' } },
  { id: 'pink-twin', name: 'Pink twin tails', tags: ['twin', 'pink', 'tails', 'cute'], hair: { style: 'twin_tails', color: '#f06aa8', bangs: 'parted' } },
  { id: 'purple-bob', name: 'Purple ombré bob', tags: ['bob', 'purple', 'ombre', 'short'], hair: { style: 'bob', color: '#2b1d4a', tip: '#8a5cf0', bangs: 'side' } },
  { id: 'ginger-pony', name: 'Ginger ponytail', tags: ['ponytail', 'orange', 'ginger'], hair: { style: 'ponytail', color: '#c8782a', bangs: 'straight' } },
  { id: 'black-short', name: 'Black short', tags: ['short', 'black', 'boy'], hair: { style: 'short', color: '#222226', bangs: 'side' } },
  { id: 'blue-spiky', name: 'Blue spiky', tags: ['spiky', 'blue', 'boy', 'anime'], hair: { style: 'spiky', color: '#2a6adf', bangs: 'parted' } },
  { id: 'brown-bun', name: 'Brown bun', tags: ['bun', 'brown', 'updo'], hair: { style: 'bun', color: '#7a3a22', bangs: 'straight' } },
  { id: 'silver-vlong', name: 'Silver very long', tags: ['very long', 'silver', 'grey'], hair: { style: 'very_long', color: '#9aa3b2', bangs: 'parted' } },
  { id: 'red-braid', name: 'Red braid', tags: ['braid', 'red'], hair: { style: 'braid', color: '#c43c48', bangs: 'side' } },
  { id: 'teal-undercut', name: 'Teal undercut', tags: ['undercut', 'teal', 'punk'], hair: { style: 'undercut', color: '#3ac9c0', bangs: 'side' } },
];

export const label = (s) => String(s).replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
