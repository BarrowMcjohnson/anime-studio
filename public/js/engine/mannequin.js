/* The original Pose-Studio procedural mannequin (kept as a built-in "character"). Ported from the v1 single file. */
import * as THREE from 'three';

const DEFS = {
  hips: [null, 0, 0.95, 0], spine: ['hips', 0, 0.08, 0], chest: ['spine', 0, 0.14, 0], neck: ['chest', 0, 0.22, 0], head: ['neck', 0, 0.07, 0],
  leftShoulder: ['chest', 0.03, 0.18, 0], leftUpperArm: ['leftShoulder', 0.1, 0, 0], leftLowerArm: ['leftUpperArm', 0.28, 0, 0], leftHand: ['leftLowerArm', 0.26, 0, 0],
  rightShoulder: ['chest', -0.03, 0.18, 0], rightUpperArm: ['rightShoulder', -0.1, 0, 0], rightLowerArm: ['rightUpperArm', -0.28, 0, 0], rightHand: ['rightLowerArm', -0.26, 0, 0],
  leftUpperLeg: ['hips', 0.09, -0.05, 0], leftLowerLeg: ['leftUpperLeg', 0, -0.42, 0], leftFoot: ['leftLowerLeg', 0, -0.42, 0],
  rightUpperLeg: ['hips', -0.09, -0.05, 0], rightLowerLeg: ['rightUpperLeg', 0, -0.42, 0], rightFoot: ['rightLowerLeg', 0, -0.42, 0],
};

export const MANN_CATS = [
  { key: 'top', label: 'Top', opts: [['none', 'None'], ['tee', 'T-shirt'], ['tank', 'Tank'], ['long', 'Long sleeve'], ['hoodie', 'Hoodie'], ['uniform', 'Uniform']] },
  { key: 'bottom', label: 'Bottom', opts: [['none', 'None'], ['jeans', 'Jeans'], ['shorts', 'Shorts'], ['skirt', 'Skirt']] },
  { key: 'shoes', label: 'Shoes', opts: [['none', 'Barefoot'], ['sneakers', 'Sneakers'], ['boots', 'Boots']] },
  { key: 'hair', label: 'Hair', opts: [['none', 'Bald'], ['short', 'Short'], ['long', 'Long'], ['bun', 'Bun'], ['pony', 'Ponytail'], ['twin', 'Twin tails'], ['bob', 'Bob']] },
];
export const MANN_ACC = [['cap', 'Cap'], ['glasses', 'Glasses'], ['scarf', 'Scarf'], ['pack', 'Backpack'], ['bow', 'Bow'], ['ears', 'Cat ears'], ['phones', 'Headphones']];

export class Mannequin {
  constructor() {
    this.scene = new THREE.Group(); this.scene.name = 'Mannequin';
    this.BONES = {};
    this.look = { anime: false, outline: false };
    this.outfit = { top: 'tee', bottom: 'jeans', shoes: 'sneakers', hair: 'long', face: 'neutral', blush: false, acc: Object.fromEntries(MANN_ACC.map(([k]) => [k, false])) };
    this.colors = { top: '#e6e8ec', bottom: '#34496b', shoes: '#f2f2f2', hair: '#4a3426', eye: '#5a3b24', acc: '#d9544f', skin: '#d8b49b' };
    this.bodyObjs = []; this.outObjs = []; this.collect = null; this.skipOutline = false;
    this.outlineMat = new THREE.MeshBasicMaterial({ color: 0x1a1420, side: THREE.BackSide });
    this.toonGradient = new THREE.DataTexture(new Uint8Array([80, 150, 215, 255]), 4, 1, THREE.RedFormat);
    this.toonGradient.minFilter = this.toonGradient.magFilter = THREE.NearestFilter; this.toonGradient.needsUpdate = true;
    for (const [name, [parent, x, y, z]] of Object.entries(DEFS)) {
      const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z);
      (parent ? this.BONES[parent] : this.scene).add(o); this.BONES[name] = o;
    }
    this.rebuildAll();
  }
  mk(c, r = 0.75) {
    return this.look.anime ? new THREE.MeshToonMaterial({ color: c, gradientMap: this.toonGradient })
      : new THREE.MeshStandardMaterial({ color: c, roughness: r, envMapIntensity: 0.9 });
  }
  reg(mesh, parent) {
    parent.add(mesh); mesh.castShadow = true; mesh.userData.bone = parent.name;
    if (this.collect) this.collect.push(mesh);
    if (this.look.anime && this.look.outline && !this.skipOutline) {
      const o = new THREE.Mesh(mesh.geometry, this.outlineMat); o.scale.setScalar(1.06); mesh.add(o);
    }
    return mesh;
  }
  cylY(p, y0, y1, r0, r1, mat, sz = 1, ox = 0, oz = 0) {
    if (y1 < y0) { [y0, y1] = [y1, y0]; [r0, r1] = [r1, r0]; }
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, y1 - y0, 24), mat);
    m.position.set(ox, (y0 + y1) / 2, oz); m.scale.z = sz; return this.reg(m, p);
  }
  cylX(p, s, x0, x1, r0, r1, mat) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, x1 - x0, 20), mat);
    m.rotation.z = -s * Math.PI / 2; m.position.x = s * (x0 + x1) / 2; return this.reg(m, p);
  }
  ell(p, x, y, z, rx, ry, rz, mat) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), mat); m.position.set(x, y, z); m.scale.set(rx, ry, rz); return this.reg(m, p);
  }
  box(p, x, y, z, w, h, d, mat) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return this.reg(m, p); }

  rebuildAll() {
    for (const m of this.bodyObjs) { m.parent?.remove(m); m.geometry.dispose(); m.material.dispose(); }
    this.bodyObjs = [];
    this.skinMat = this.mk(this.colors.skin, 0.6);
    this.buildBody(); this.rebuildOutfit();
  }
  buildBody() {
    const B = this.BONES, skin = this.skinMat; this.collect = this.bodyObjs;
    this.ell(B.hips, 0, 0, 0, 0.15, 0.11, 0.1, skin);
    this.cylY(B.spine, 0, 0.14, 0.12, 0.13, skin, 0.7);
    this.cylY(B.chest, 0, 0.22, 0.135, 0.15, skin, 0.7);
    this.cylY(B.neck, 0, 0.08, 0.04, 0.04, skin);
    this.ell(B.head, 0, 0.09, 0, 0.095, 0.11, 0.1, skin);
    for (const [side, s] of [['left', 1], ['right', -1]]) {
      this.ell(B[side + 'UpperArm'], 0, 0, 0, 0.05, 0.05, 0.05, skin);
      this.cylX(B[side + 'UpperArm'], s, 0, 0.28, 0.045, 0.04, skin);
      this.cylX(B[side + 'LowerArm'], s, 0, 0.26, 0.038, 0.03, skin);
      this.ell(B[side + 'Hand'], s * 0.05, 0, 0, 0.055, 0.022, 0.035, skin);
      this.cylY(B[side + 'UpperLeg'], 0, -0.42, 0.075, 0.055, skin);
      this.ell(B[side + 'LowerLeg'], 0, 0, 0, 0.055, 0.055, 0.055, skin);
      this.cylY(B[side + 'LowerLeg'], 0, -0.42, 0.055, 0.04, skin);
      this.box(B[side + 'Foot'], 0, -0.03, 0.05, 0.075, 0.055, 0.2, skin);
    }
    this.collect = null;
  }
  rebuildOutfit() {
    for (const m of this.outObjs) { m.parent?.remove(m); m.geometry.dispose(); m.material.dispose(); }
    this.outObjs = [];
    const { outfit, colors, look, BONES: B } = this, mk = (c, r) => this.mk(c, r);
    this.skinMat.color.set(colors.skin);
    this.collect = this.outObjs;
    const cylY = this.cylY.bind(this), cylX = this.cylX.bind(this), ell = this.ell.bind(this), box = this.box.bind(this), reg = this.reg.bind(this);
    const top = mk(colors.top), bot = mk(colors.bottom, 0.85), shoe = mk(colors.shoes, 0.6), hair = mk(colors.hair, 0.7), acc = mk(colors.acc, 0.6);

    if (outfit.top !== 'none') {
      cylY(B.spine, -0.02, 0.14, 0.142, 0.138, top, 0.7);
      cylY(B.chest, 0, 0.22, 0.15, 0.162, top, 0.7);
      const sl = outfit.top === 'tank' ? 0 : (outfit.top === 'tee' || outfit.top === 'uniform') ? 0.14 : 0.28;
      const low = outfit.top === 'long' || outfit.top === 'hoodie' ? 0.25 : 0;
      for (const [side, s] of [['left', 1], ['right', -1]]) {
        if (sl) cylX(B[side + 'UpperArm'], s, 0, sl, 0.056, 0.05, top);
        if (low) cylX(B[side + 'LowerArm'], s, 0, low, 0.048, 0.042, top);
      }
      if (outfit.top === 'hoodie') ell(B.chest, 0, 0.23, -0.075, 0.09, 0.07, 0.08, top);
      if (outfit.top === 'uniform') {
        const collar = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.014, 8, 24), mk(colors.bottom));
        collar.rotation.x = Math.PI / 2; collar.position.y = 0.02; reg(collar, B.neck);
        ell(B.chest, 0, 0.18, 0.115, 0.03, 0.02, 0.012, acc); ell(B.chest, 0.025, 0.15, 0.115, 0.012, 0.03, 0.01, acc); ell(B.chest, -0.025, 0.15, 0.115, 0.012, 0.03, 0.01, acc);
      }
    }
    if (outfit.bottom !== 'none') {
      if (outfit.bottom === 'skirt') cylY(B.hips, -0.32, 0.09, 0.27, 0.152, bot, 0.9); else cylY(B.hips, -0.1, 0.09, 0.158, 0.148, bot, 0.7);
      for (const side of ['left', 'right']) {
        if (outfit.bottom === 'jeans') { cylY(B[side + 'UpperLeg'], 0, -0.42, 0.085, 0.066, bot); cylY(B[side + 'LowerLeg'], 0, -0.42, 0.066, 0.054, bot); }
        else if (outfit.bottom === 'shorts') cylY(B[side + 'UpperLeg'], 0, -0.22, 0.088, 0.078, bot);
      }
    }
    if (outfit.shoes !== 'none') {
      const sole = mk('#f4f4f4', 0.9);
      for (const side of ['left', 'right']) {
        box(B[side + 'Foot'], 0, -0.02, 0.055, 0.098, 0.05, 0.255, shoe); box(B[side + 'Foot'], 0, -0.052, 0.055, 0.1, 0.016, 0.26, sole);
        if (outfit.shoes === 'boots') cylY(B[side + 'LowerLeg'], -0.42, -0.2, 0.064, 0.07, shoe);
      }
    }
    if (outfit.hair !== 'none') {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.108, 24, 16, 0, Math.PI * 2, 0, 1.95), hair); m.position.set(0, 0.092, -0.006); m.rotation.x = -0.18; reg(m, B.head);
      ell(B.head, 0, 0.17, 0.065, 0.098, 0.04, 0.04, hair);
      for (const s of [1, -1]) cylY(B.head, 0.0, 0.13, 0.012, 0.02, hair, 1, s * 0.1, 0.02);
      if (outfit.hair === 'twin') for (const s of [1, -1]) cylY(B.head, -0.2, 0.13, 0.014, 0.035, hair, 1, s * 0.115, -0.03);
      if (outfit.hair === 'bob') ell(B.head, 0, 0.04, -0.02, 0.116, 0.095, 0.105, hair);
      if (outfit.hair === 'long') ell(B.head, 0, -0.03, -0.05, 0.105, 0.17, 0.07, hair);
      if (outfit.hair === 'bun') ell(B.head, 0, 0.2, -0.05, 0.05, 0.05, 0.05, hair);
      if (outfit.hair === 'pony') cylY(B.head, -0.16, 0.06, 0.016, 0.03, hair, 1, 0, -0.105);
    }
    const a = outfit.acc;
    if (a.cap) {
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.114, 24, 12, 0, Math.PI * 2, 0, 1.5), acc); dome.position.set(0, 0.098, -0.004); dome.rotation.x = -0.08; reg(dome, B.head);
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.012, 24, 1, false, 0, Math.PI), acc); brim.rotation.y = -Math.PI / 2; brim.position.set(0, 0.125, 0.06); reg(brim, B.head);
    }
    if (a.glasses) {
      const fr = mk('#15151a', 0.4);
      for (const x of [-0.036, 0.036]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.027, 0.004, 8, 24), fr); t.position.set(x, 0.1, 0.097); reg(t, B.head); }
      box(B.head, 0, 0.1, 0.098, 0.02, 0.004, 0.004, fr);
    }
    if (a.scarf) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.024, 12, 28), acc); t.rotation.x = Math.PI / 2; t.position.set(0, 0.03, 0); reg(t, B.neck); box(B.chest, 0.03, 0.08, 0.085, 0.05, 0.16, 0.02, acc); }
    if (a.pack) box(B.chest, 0, 0.1, -0.125, 0.22, 0.28, 0.1, acc);
    if (a.bow) { ell(B.head, 0.06, 0.172, 0.048, 0.012, 0.012, 0.012, acc); ell(B.head, 0.036, 0.172, 0.05, 0.024, 0.012, 0.01, acc); ell(B.head, 0.084, 0.172, 0.05, 0.024, 0.012, 0.01, acc); }
    if (a.ears) for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.075, 4), acc); m.position.set(s * 0.06, 0.205, 0); m.rotation.z = -s * 0.3; reg(m, B.head); }
    if (a.phones) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.108, 0.007, 8, 28, Math.PI), acc); band.position.set(0, 0.092, 0); reg(band, B.head);
      for (const s of [1, -1]) { const cup = cylX(B.head, s, 0.098, 0.125, 0.036, 0.036, acc); cup.position.y = 0.092; }
    }
    // face
    this.skipOutline = true;
    const flat = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: o < 1, opacity: o });
    for (const s of [1, -1]) {
      if (look.anime) {
        ell(B.head, s * 0.037, 0.098, 0.088, 0.024, 0.03, 0.01, flat('#ffffff')); ell(B.head, s * 0.037, 0.097, 0.096, 0.017, 0.024, 0.006, flat(colors.eye));
        ell(B.head, s * 0.037, 0.097, 0.101, 0.008, 0.014, 0.004, flat('#101018')); ell(B.head, s * 0.03, 0.108, 0.104, 0.006, 0.006, 0.003, flat('#ffffff'));
      } else {
        ell(B.head, s * 0.036, 0.1, 0.089, 0.015, 0.0095, 0.008, flat('#ece8e2')); ell(B.head, s * 0.036, 0.1, 0.094, 0.0075, 0.0075, 0.004, flat(colors.eye)); ell(B.head, s * 0.036, 0.1, 0.0975, 0.0035, 0.0035, 0.003, flat('#0b0b0e'));
      }
      const brow = box(B.head, s * 0.037, 0.134, 0.086, 0.03, 0.005, 0.004, flat(colors.hair)); brow.rotation.z = s * 0.12;
      if (outfit.blush) { const b = ell(B.head, s * 0.058, 0.07, 0.077, 0.016, 0.009, 0.004, flat('#ff8fa3', 0.55)); b.rotation.y = s * 0.55; }
    }
    const mouth = flat(look.anime ? '#7a3b3b' : '#a85a58');
    if (outfit.face === 'smile') { const t = new THREE.Mesh(new THREE.TorusGeometry(0.016, 0.0022, 6, 16, Math.PI), mouth); t.rotation.z = Math.PI; t.position.set(0, 0.066, 0.098); reg(t, B.head); }
    else if (outfit.face === 'open') ell(B.head, 0, 0.062, 0.096, 0.012, 0.009, 0.005, flat('#5a2328'));
    else if (look.anime) box(B.head, 0, 0.062, 0.098, 0.02, 0.003, 0.003, mouth);
    else ell(B.head, 0, 0.062, 0.095, 0.017, 0.005, 0.005, mouth);
    if (!look.anime) ell(B.head, 0, 0.075, 0.1, 0.011, 0.015, 0.012, this.mk(colors.skin, 0.6));
    this.skipOutline = false; this.collect = null;
  }
  setLook(anime, outline) { this.look.anime = anime; this.look.outline = outline; this.rebuildAll(); }
  dispose() { for (const m of [...this.bodyObjs, ...this.outObjs]) { m.geometry.dispose(); m.material.dispose(); } }
}
