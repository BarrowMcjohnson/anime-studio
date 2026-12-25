/* Shared vocabulary: used by the browser app AND the Node server (AI schema + validation).
   Keep this file free of browser / three.js imports. */

export const HAIR_STYLES = [
  'original', 'none', 'buzz', 'short', 'spiky', 'undercut', 'bob', 'medium', 'long',
  'very_long', 'ponytail', 'high_ponytail', 'side_ponytail', 'twin_tails', 'low_twin_tails', 'bun', 'braid',
];
export const BANGS = ['none', 'straight', 'side', 'parted', 'long_sides'];
export const HAIR_LENGTH = ['short', 'medium', 'long', 'very_long'];

export const TOPS = ['tee', 'tank', 'crop_top', 'long_sleeve', 'sweater', 'turtleneck', 'hoodie', 'blouse', 'sailor_top', 'shirt'];
export const OUTERS = ['leather_jacket', 'denim_jacket', 'blazer', 'cardigan', 'coat', 'bomber_jacket', 'open_hoodie'];
export const BOTTOMS = ['shorts', 'short_shorts', 'mini_skirt', 'pleated_skirt', 'long_skirt', 'jeans', 'pants', 'leggings', 'cargo_pants'];
export const DRESSES = ['sundress', 'long_dress', 'school_dress'];
export const LEGWEAR = ['thigh_highs', 'knee_socks', 'ankle_socks', 'tights'];
export const SHOES = ['sneakers', 'boots', 'loafers', 'high_boots', 'sandals'];
export const ACCESSORIES = [
  'glasses', 'sunglasses', 'cat_ears', 'bunny_ears', 'headphones', 'ribbon', 'hairclip', 'headband',
  'cap', 'beanie', 'choker', 'scarf', 'tie', 'bow_tie', 'backpack', 'belt', 'wristbands', 'cat_tail', 'halo', 'eyepatch',
];
export const SLOTS = ['top', 'outer', 'bottom', 'dress', 'legwear', 'shoes'];
export const FITS = ['tight', 'regular', 'loose', 'oversized'];
export const PATTERNS = ['plain', 'plaid', 'stripes', 'dots'];
export const LENGTHS = ['micro', 'short', 'knee', 'long']; // for skirts / dresses / sleeves hem

export const EXPRESSIONS = ['neutral', 'happy', 'angry', 'sad', 'relaxed', 'surprised'];
export const VISEMES = ['aa', 'ih', 'ou', 'ee', 'oh'];
export const EXPR_EXTRA = ['blinkLeft', 'blinkRight', 'blink'];

export const POSE_PRESETS = [
  'T-pose', 'A-pose', 'Relaxed', 'Standing', 'Wave', 'Hands on hips', 'Walk', 'Run', 'Sit', 'Sit cross-legged',
  'Kneel', 'Arms crossed', 'Victory', 'Salute', 'Thinking', 'Point', 'Hands behind back', 'Lean', 'Cheer', 'Pray',
  'Stretch', 'Shy', 'Heart hands', 'Fight stance', 'Bow',
];
export const HAND_PRESETS = ['open', 'relaxed', 'fist', 'point', 'peace', 'thumbs_up', 'grip', 'ok'];

export const BODY_KEYS = {
  height: [0.8, 1.25, 1], headSize: [0.8, 1.25, 1], legLength: [0.85, 1.2, 1], armLength: [0.85, 1.2, 1],
  torsoLength: [0.85, 1.2, 1], shoulders: [0.8, 1.3, 1], bust: [0.8, 1.5, 1], waist: [0.75, 1.3, 1], hips: [0.8, 1.4, 1],
  thighs: [0.8, 1.5, 1], arms: [0.8, 1.4, 1], neck: [0.8, 1.3, 1], hands: [0.8, 1.3, 1], feet: [0.8, 1.3, 1],
};

export const SKIN_TONES = {
  porcelain: '#fbe6da', fair: '#f6d5c0', light: '#efc4a8', medium: '#d9a47f', tan: '#bd855d', brown: '#8d5a3b', dark: '#5e3a26',
};

export const CAMERA_FOCUS = ['full', 'upper', 'face', 'hands', 'feet'];
export const BACKGROUNDS = ['studio', 'slate', 'sand', 'sky', 'black', 'white', 'green', 'sunset', 'pink'];

/* Style → hair geometry parameters live in the client (engine/garments.js); AI only picks names. */

export const HEX_RE = /^#[0-9a-fA-F]{6}$/;
export const isHex = (v) => typeof v === 'string' && HEX_RE.test(v);
