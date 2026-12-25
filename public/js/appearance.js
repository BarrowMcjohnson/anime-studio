/* Glue: applies studio.S (outfit / hair / appearance / body) to the loaded character via the engine modules. */
import { studio } from './studio.js';
import * as outfit from './engine/outfit.js';
import { applyBody } from './engine/body.js';

export function applyLook() {
  const c = studio.char; if (!c) return;
  c.scan = outfit.manager.scan || c.scan;
  applyBody(c, studio.S.body);
  outfit.applyAppearance(studio.S);
  outfit.applyOutfit(studio.S);
  studio.emit('look');
}
studio.hooks.beforePose = (c) => { outfit.resetFor(c); };
studio.hooks.afterLoad = async (c) => { applyLook(); };
studio.hooks.reapply = async () => { applyLook(); };
export { outfit };
