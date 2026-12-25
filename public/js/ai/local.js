/* Offline interpreter: keyword/phrase based. Produces the same "ops" as the Claude backend (plus optional body_delta).
   Used when no API key is configured or the AI service is unreachable. Much less flexible than the real model. */
import { COLOR_NAMES, COLOR_KEYS } from '../shared/colors.js';
import { SKIN_TONES } from '../shared/vocab.js';

const COLOR_RE = new RegExp('\\b(' + COLOR_KEYS.map((k) => k.replace(/ /g, '[ -]')).join('|') + ')\\b', 'g');
const norm = (s) => s.toLowerCase().replace(/[“”"]/g, '').replace(/[’']/g, "'").replace(/-/g, ' ').replace(/\s+/g, ' ');
const hexOf = (w) => COLOR_NAMES[w.replace(/[ -]/g, ' ')] || null;
const colorsIn = (s) => { const out = []; for (const m of s.matchAll(COLOR_RE)) out.push({ hex: hexOf(m[1]), i: m.index, end: m.index + m[0].length, w: m[1] }); return out; };

/* garment lexicon: [regex, slot, type, extras] — most specific first */
const GARMENTS = [
  [/oversized hoodie|baggy hoodie|big hoodie/, 'top', 'hoodie', { fit: 'oversized' }], [/zip(?:ped)? hoodie|open hoodie/, 'outer', 'open_hoodie'], [/hoodie|hooded sweatshirt/, 'top', 'hoodie'],
  [/sailor (?:top|shirt|uniform|blouse)|seifuku/, 'top', 'sailor_top'], [/crop top|cropped top/, 'top', 'crop_top'], [/tank top|tank|camisole|sleeveless/, 'top', 'tank'], [/turtleneck|polo neck/, 'top', 'turtleneck'],
  [/sweater|jumper|knit(?:ted)? top|pullover/, 'top', 'sweater'], [/long sleeve/, 'top', 'long_sleeve'], [/blouse/, 'top', 'blouse'], [/t shirt|tshirt|tee\b|t-shirt/, 'top', 'tee'], [/dress shirt|button up|button down|\bshirt\b/, 'top', 'shirt'],
  [/leather jacket|biker jacket/, 'outer', 'leather_jacket'], [/denim jacket|jean jacket/, 'outer', 'denim_jacket'], [/bomber/, 'outer', 'bomber_jacket'], [/blazer|suit jacket/, 'outer', 'blazer'], [/cardigan/, 'outer', 'cardigan'],
  [/trench|overcoat|winter coat|\bcoat\b/, 'outer', 'coat'], [/jacket/, 'outer', 'leather_jacket'],
  [/long dress|gown|evening dress|maxi dress/, 'dress', 'long_dress'], [/school dress|pinafore/, 'dress', 'school_dress'], [/sun ?dress|summer dress|\bdress\b/, 'dress', 'sundress'],
  [/pleated skirt|school skirt/, 'bottom', 'pleated_skirt'], [/long skirt|maxi skirt/, 'bottom', 'long_skirt'], [/mini ?skirt|short skirt|micro skirt|skirt/, 'bottom', 'mini_skirt'],
  [/short shorts|hot pants|denim shorts/, 'bottom', 'short_shorts'], [/shorts/, 'bottom', 'shorts'], [/jeans|denim pants/, 'bottom', 'jeans'], [/cargo/, 'bottom', 'cargo_pants'], [/leggings|yoga pants/, 'bottom', 'leggings'], [/pants|trousers|slacks/, 'bottom', 'pants'],
  [/thigh ?high|over the knee socks?|stockings?|garter/, 'legwear', 'thigh_highs'], [/knee ?(?:high )?socks?|knee highs/, 'legwear', 'knee_socks'], [/ankle socks?|short socks?/, 'legwear', 'ankle_socks'], [/tights|pantyhose|hosiery/, 'legwear', 'tights'], [/\bsocks?\b/, 'legwear', 'knee_socks'],
  [/sneakers?|trainers|running shoes|kicks/, 'shoes', 'sneakers'], [/thigh boots|knee boots|high boots|heeled boots|boots?/, 'shoes', 'boots'], [/loafers?|school shoes|oxfords?|mary janes?|dress shoes/, 'shoes', 'loafers'], [/sandals?|flip flops|slippers/, 'shoes', 'sandals'], [/high heels?|heels|pumps/, 'shoes', 'high_boots'],
];
const HIGH_BOOT_RE = /(thigh|knee|high|tall) boots/;
const ACCESSORY_WORDS = [
  [/sun ?glasses|shades/, 'sunglasses'], [/glasses|spectacles/, 'glasses'], [/cat ears|neko ears|kitty ears/, 'cat_ears'], [/bunny ears|rabbit ears/, 'bunny_ears'], [/headphones|headset/, 'headphones'],
  [/hair ?clip|barrette/, 'hairclip'], [/head ?band|hairband/, 'headband'], [/ribbon|hair bow/, 'ribbon'], [/baseball cap|\bcap\b/, 'cap'], [/beanie|knit hat|winter hat|\bhat\b/, 'beanie'], [/choker|collar/, 'choker'], [/scarf/, 'scarf'],
  [/bow ?tie/, 'bow_tie'], [/neck ?tie|\btie\b/, 'tie'], [/backpack|rucksack|school bag/, 'backpack'], [/\bbelt\b/, 'belt'], [/wrist ?bands?|sweatbands?|bracelets?/, 'wristbands'], [/cat tail|\btail\b/, 'cat_tail'], [/halo/, 'halo'], [/eye ?patch/, 'eyepatch'],
];
const HAIR_STYLE_WORDS = [[/twin ?tails?|pig ?tails?|twintails/, 'twin_tails'], [/low (?:twin|pig) ?tails?/, 'low_twin_tails'], [/side ponytail/, 'side_ponytail'], [/high ponytail/, 'high_ponytail'], [/pony ?tail/, 'ponytail'], [/\bbun\b|topknot|updo/, 'bun'],
  [/braid|plait/, 'braid'], [/\bbob\b/, 'bob'], [/spiky|spikes/, 'spiky'], [/undercut/, 'undercut'], [/buzz|shaved|buzzcut/, 'buzz']];
const POSES = [[/cross ?legged|lotus|indian style/, 'Sit cross-legged'], [/sitting|seated|sit down|\bsit\b/, 'Sit'], [/kneel/, 'Kneel'], [/running|\brun\b|sprint/, 'Run'], [/walking|\bwalk\b|stroll/, 'Walk'], [/waving|\bwave\b/, 'Wave'],
  [/arms crossed|crossed arms|fold(?:ed)? arms/, 'Arms crossed'], [/hands on (?:her |his )?hips|akimbo/, 'Hands on hips'], [/peace sign|victory|v sign|peace pose/, 'Victory'], [/salut/, 'Salute'], [/thinking|pondering/, 'Thinking'], [/pointing|\bpoint\b/, 'Point'],
  [/hands behind (?:her |his )?back/, 'Hands behind back'], [/leaning|\blean\b/, 'Lean'], [/cheering|celebrat|arms up|\bcheer\b/, 'Cheer'], [/praying|\bpray/, 'Pray'], [/stretch/, 'Stretch'], [/shy pose|bashful/, 'Shy'], [/heart hands|heart sign/, 'Heart hands'],
  [/fight(?:ing)? stance|combat|battle pose|ready to fight/, 'Fight stance'], [/\bbow(?:ing)?\b(?! tie)/, 'Bow'], [/t ?pose/, 'T-pose'], [/a ?pose/, 'A-pose'], [/relaxed pose|relaxed stance/, 'Relaxed'], [/standing|stand up|stand straight/, 'Standing']];
const EXPR = [[/surpris|shock|astonish/, 'surprised'], [/angry|mad\b|furious|annoyed|scowl/, 'angry'], [/sad|crying|upset|sorrow|unhappy/, 'sad'], [/smil|happy|cheerful|joyful|laugh|grin/, 'happy'], [/relaxed face|calm|sleepy|peaceful|serene/, 'relaxed'], [/neutral face|neutral expression|straight face/, 'neutral']];
const BG = [[/pink background|pink backdrop/, 'pink'], [/sunset/, 'sunset'], [/sky|blue background/, 'sky'], [/black background|dark background/, 'black'], [/white background/, 'white'], [/green background|green screen/, 'green'], [/sand|beige background/, 'sand'], [/slate|grey background|gray background/, 'slate']];

/** nearest colour for a garment/feature word at position `at` in clause `s` */
function colorFor(s, at, len) {
  // only look inside the same clause (split on commas, "and", "with", "wearing"…)
  const seps = [...s.matchAll(/,|;|\band\b|\bwith\b|\bwearing\b|\bplus\b/g)];
  const lo = Math.max(0, ...seps.filter((m) => m.index + m[0].length <= at).map((m) => m.index + m[0].length));
  const hi = Math.min(s.length, ...seps.filter((m) => m.index >= at + len).map((m) => m.index), s.length);
  const cs = colorsIn(s).filter((c) => c.i >= lo && c.end <= hi); if (!cs.length) return null;
  let best = null, bd = 1e9;
  for (const c of cs) {
    const before = at - c.end; // colour precedes the word
    const after = c.i - (at + len);
    const d = before >= 0 && before <= 18 ? before : after >= 0 && after <= 12 && /^\s*(in|colou?red|that is|which is)?\s*$/.test(s.slice(at + len, c.i)) ? after + 4 : 1e9;
    if (d < bd) { bd = d; best = c; }
  }
  return bd < 1e8 ? best.hex : null;
}
const fitFor = (s, at) => { const w = s.slice(Math.max(0, at - 24), at); return /oversized|baggy|big\b/.test(w) ? 'oversized' : /loose|relaxed|roomy/.test(w) ? 'loose' : /tight|fitted|skin ?tight|snug/.test(w) ? 'tight' : null; };
const patternFor = (s, at) => { const w = s.slice(Math.max(0, at - 24), at + 4); return /plaid|checkered|tartan|checked/.test(w) ? 'plaid' : /striped|stripes/.test(w) ? 'stripes' : /polka|dotted|dots/.test(w) ? 'dots' : null; };

export function interpretLocal(raw, ctx = {}) {
  const text = norm(raw), ops = {}, said = [];
  const hasRemove = (re) => new RegExp('(?:remove|take off|without|no|get rid of|delete|lose)\\s+(?:her |his |the |any |a )?(?:\\w+\\s+){0,2}?(?:' + re + ')').test(text);

  /* --- new character / gender --- */
  const creates = /\b(create|make|generate|design|build|give me|new)\b.*\b(girl|boy|woman|man|character|guy|lady|female|male|anime)\b/.test(text) && !/\bchange|\bmake (?:her|him|it|them|the)\b/.test(text.split(/ with | wearing /)[0]);
  if (creates) { ops.new_character = true; said.push('new character'); }
  if (/\b(girl|woman|female|lady|she|her)\b/.test(text)) ops.gender = 'female'; else if (/\b(boy|man|male|guy|he|his|him)\b/.test(text)) ops.gender = 'male';
  if (!creates && !/\b(girl|woman|female|lady|boy|man|male|guy)\b/.test(text)) delete ops.gender; // pronouns alone don't switch model
  for (const c of ctx.characters || []) if (c.name && new RegExp('\\b' + c.name.toLowerCase().split(/[ -]/)[0] + '\\b').test(text) && /switch|load|use|show|change to|swap|character|model/.test(text)) { ops.character_id = c.id; said.push(c.name); }

  /* --- hair --- */
  const hair = {};
  const hm = [...text.matchAll(/\bhair(?:style)?\b/g)];
  for (const m of hm) {
    const before = text.slice(Math.max(0, m.index - 30), m.index), after = text.slice(m.index + m[0].length, m.index + 26);
    const cs = colorsIn(before); const bc = cs.length ? cs.at(-1) : null;
    const am = after.match(/^\s*(?:colou?r\s+)?(?:to|into|in|is|should be|as)?\s*(.*)/); const ac = am ? colorsIn(am[1].split(/[,.]| and /)[0])[0] : null;
    const col = (/^\s*(?:colou?r\s+)?(?:to|into)\b/.test(after) && ac) ? ac : bc || ac;
    if (col) hair.color = col.hex;
    if (/ombre|gradient|two tone|tips?/.test(before + after)) { const all = colorsIn(before + ' ' + after); if (all.length > 1) { hair.color = all[0].hex; hair.tip = all.at(-1).hex; } }
    const ctxw = before + ' ' + after;
    if (/very long|waist length|extra long|hip length/.test(ctxw)) { hair.style = 'very_long'; hair.length = 'very_long'; }
    else if (/\blong\b/.test(before)) { hair.style = hair.style || 'long'; hair.length = 'long'; }
    else if (/shoulder length|medium/.test(ctxw)) { hair.style = hair.style || 'medium'; hair.length = 'medium'; }
    else if (/\bshort\b/.test(before)) { hair.style = hair.style || 'short'; hair.length = 'short'; }
  }
  for (const [re, st] of HAIR_STYLE_WORDS) { const m = text.match(re); if (m && !/bow ?tie/.test(text.replace(re, ''))) { hair.style = st; if (!hair.color) { const pc = colorsIn(text.slice(Math.max(0, m.index - 16), m.index)); if (pc.length) hair.color = pc.at(-1).hex; } break; } }
  if (/\bbald\b/.test(text)) hair.style = 'none';
  if (/no bangs|without bangs|no fringe/.test(text)) hair.bangs = 'none'; else if (/side[- ]swept|side bangs/.test(text)) hair.bangs = 'side'; else if (/parted|middle part|curtain bangs/.test(text)) hair.bangs = 'parted'; else if (/straight bangs|blunt bangs|hime|fringe|bangs/.test(text)) hair.bangs = 'straight';
  if (/original hair|default hair|restore (?:her |his )?hair/.test(text)) { hair.style = 'original'; hair.color = null; }
  if (Object.keys(hair).length) { ops.hair = hair; said.push('hair'); }

  /* --- eyes / skin --- */
  const ap = {};
  for (const m of text.matchAll(/(\w+(?: \w+)?) eyes|eyes (?:to |into |are |colou?r )?(\w+(?: \w+)?)/g)) { const c = colorsIn(m[1] || m[2])[0]; if (c) { ap.eyes = c.hex; break; } }
  const sm = text.match(/(porcelain|fair|pale|light|tan|tanned|brown|dark|medium|olive)(?: toned)? skin|skin (?:tone )?(?:to |into )?(porcelain|fair|pale|light|tan|tanned|brown|dark|medium)/);
  if (sm) { const k = (sm[1] || sm[2]).replace('pale', 'porcelain').replace('tanned', 'tan').replace('olive', 'medium'); if (SKIN_TONES[k]) ap.skin = SKIN_TONES[k]; }
  if (Object.keys(ap).length) { ops.appearance = ap; said.push('appearance'); }

  /* --- clothing --- */
  const outfit = {}; const used = [];
  const clauses = text.split(/,|;|\band\b|\bwith\b|\bwearing\b|\bthen\b|\bplus\b|\bin a\b(?= \w+ \w+)/).map((s) => s.trim()).filter(Boolean);
  // work on the whole text for position-aware colour detection but per garment match
  const taken = new Set();
  for (const [re, slot, type, extra] of GARMENTS) {
    const g = new RegExp(re.source, 'g');
    for (const m of text.matchAll(g)) {
      const key = slot + ':' + m.index; if ([...taken].some((t) => t.slot === slot)) continue;
      if (used.some(([a, b]) => m.index < b && m.index + m[0].length > a)) continue;
      const rem = new RegExp('(?:remove|take off|without|no|get rid of|delete|lose|drop)\\s+(?:her |his |the |any |a |an )?(?:\\w+\\s+){0,2}$').test(text.slice(Math.max(0, m.index - 40), m.index));
      const clause = text; const it = {};
      let t = type; if (slot === 'shoes' && HIGH_BOOT_RE.test(text.slice(Math.max(0, m.index - 12), m.index + m[0].length))) t = 'high_boots';
      if (rem) it.type = 'none'; else {
        it.type = t; const c = colorFor(clause, m.index, m[0].length); if (c) it.color = c;
        const f = extra?.fit || fitFor(clause, m.index); if (f) it.fit = f; const p = patternFor(clause, m.index); if (p) it.pattern = p;
        if (/short|micro|mini/.test(text.slice(Math.max(0, m.index - 10), m.index)) && slot === 'bottom' && t === 'pleated_skirt') it.type = 'pleated_skirt';
      }
      outfit[slot] = it; taken.add({ slot }); used.push([m.index, m.index + m[0].length]);
    }
  }
  if (/barefoot|no shoes|without shoes/.test(text)) outfit.shoes = { type: 'none' };
  if (/school uniform|uniform/.test(text) && !outfit.top && !outfit.dress) {
    outfit.top = { type: 'sailor_top', color: '#ffffff', accent: '#1f3a7a' }; if (!outfit.bottom) outfit.bottom = { type: 'pleated_skirt', color: '#1f3a7a' }; if (!outfit.legwear) outfit.legwear = { type: 'knee_socks', color: '#ffffff' }; if (!outfit.shoes) outfit.shoes = { type: 'loafers', color: '#2a2024' };
  }
  // recolour-only phrasing: "make the skirt blue" / "change her jacket to red" is already handled because the garment word keeps its colour; keep type if user only gave colour
  if (Object.keys(outfit).length) { ops.outfit = outfit; said.push('clothes'); }

  /* --- accessories --- */
  const add = [], rem = [];
  const usedAcc = [];
  for (const [re, type] of ACCESSORY_WORDS) {
    const m = text.match(re); if (!m) continue;
    if (type === 'cap' && /\bcap\b/.test(text) && /cape|escape/.test(text)) continue;
    if (usedAcc.some(([a, b]) => m.index < b && m.index + m[0].length > a)) continue; usedAcc.push([m.index, m.index + m[0].length]);
    const before = text.slice(Math.max(0, m.index - 40), m.index);
    if (/(remove|take off|without|no|get rid of|lose|drop)\s+(?:her |his |the |any |a |an )?(?:\w+\s+){0,2}$/.test(before)) rem.push(type);
    else { const c = colorFor(text, m.index, m[0].length); add.push(c ? { type, color: c } : { type }); }
  }
  if (add.length) { ops.add_accessories = add; said.push('accessories'); } if (rem.length) { ops.remove_accessories = rem; said.push('removed accessories'); }

  /* --- body --- */
  const d = {}; const much = /\b(much|way|a lot|very|super|really)\b/.test(text) ? 2 : 1; const sl = /\ba (little|bit|touch|slightly)\b|slightly/.test(text) ? 0.5 : 1; const k = 0.07 * much * sl;
  if (/\btaller|\bmore tall|increase (?:her |his )?height/.test(text)) d.height = k; if (/\bshorter\b|\bsmaller\b|\bpetite\b|decrease (?:her |his )?height/.test(text)) d.height = -k;
  if (/\bchibi\b/.test(text)) Object.assign(d, { height: -0.18, headSize: 0.22, legLength: -0.1 });
  if (/big head|larger head|bigger head/.test(text)) d.headSize = k * 2; if (/small head|smaller head/.test(text)) d.headSize = -k * 2;
  if (/long(?:er)? legs/.test(text)) d.legLength = k * 2; if (/short(?:er)? legs/.test(text)) d.legLength = -k * 2; if (/long(?:er)? arms/.test(text)) d.armLength = k * 2;
  if (/big(?:ger)? (?:bust|chest|breasts?)|large (?:bust|chest)|busty|bigger boobs/.test(text)) d.bust = 0.2 * much * sl; if (/small(?:er)? (?:bust|chest)|flat chest/.test(text)) d.bust = -0.15 * much * sl;
  if (/wide(?:r)? hips|curvy|thick thighs|thicker/.test(text)) { d.hips = 0.15 * sl; d.thighs = 0.15 * sl; } if (/curvy|hourglass/.test(text)) { d.bust = (d.bust || 0) + 0.15; d.waist = -0.1; }
  if (/slim|skinny|thin\b|slender|lean/.test(text) && !/slim fit/.test(text)) { d.waist = -0.1; d.hips = -0.06; d.thighs = -0.1; d.arms = -0.1; }
  if (/muscular|athletic|buff|toned|strong|fit body/.test(text)) { d.shoulders = 0.1; d.arms = 0.2; d.thighs = 0.15; d.neck = 0.1; }
  if (/broad shoulders|wider shoulders/.test(text)) d.shoulders = 0.12; if (/narrow shoulders/.test(text)) d.shoulders = -0.1;
  if (/small waist|thin waist|narrow waist/.test(text)) d.waist = -0.12;
  if (Object.keys(d).length) { ops.body_delta = d; said.push('body'); }

  /* --- pose / hands / expression / camera / background --- */
  const pose = {};
  for (const [re, name] of POSES) { if (re.test(text)) { pose.preset = name; break; } }
  if (/thumbs? up/.test(text)) pose.right_hand = 'thumbs_up'; if (/\bfist/.test(text)) { pose.right_hand = 'fist'; pose.left_hand = 'fist'; } if (/\bok sign|okay sign/.test(text)) pose.right_hand = 'ok'; if (/peace sign|\bv sign/.test(text)) pose.right_hand = 'peace';
  if (/point(?:ing)? (?:at|forward)|\bpoint\b/.test(text)) pose.right_hand = pose.right_hand || 'point';
  if (Object.keys(pose).length) { ops.pose = pose; said.push('pose'); }
  for (const [re, e] of EXPR) { if (re.test(text)) { ops.expression = e; said.push('expression'); break; } }
  if (/blush|rosy cheeks|embarrassed|shy/.test(text)) { ops.blush = 0.7; if (!said.includes('expression')) said.push('blush'); }
  if (/close ?up|face shot|portrait|headshot/.test(text)) ops.camera = 'face'; else if (/full body|whole body/.test(text)) ops.camera = 'full'; else if (/upper body|waist up|bust shot/.test(text)) ops.camera = 'upper'; else if (/\bhands?\b close/.test(text)) ops.camera = 'hands';
  for (const [re, bg] of BG) if (re.test(text)) { ops.background = bg; said.push('background'); break; }
  if (/start over|reset (?:everything|all|the look|outfit|character)|clear (?:everything|all)/.test(text)) { ops.new_character = true; delete ops.gender; }

  const parts = [...new Set(said)];
  ops.reply = parts.length ? `Offline mode: I understood ${parts.join(', ')} and applied it. (Connect an AI key on the server for full natural-language understanding.)` : "Offline mode: I didn't recognise anything I can change. Try e.g. “long white hair, black hoodie, red mini skirt, sitting pose”.";
  return ops;
}
