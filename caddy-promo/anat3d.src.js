// Anatomies 3D réalistes (three.js) — phare LED, moteur TDI, freinage.
// Bundled with esbuild into anat3d.js (global window.A3D).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const W3 = 1080, H3 = 1200;
let renderer, envTex;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const prog = (t, a, b) => clamp((t - a) / (b - a));
const eio = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
const lerp = (a, b, k) => a + (b - a) * k;

// ------------------------------------------------------------ textures
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4; return t;
}
let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const T = {};
function makeTextures() {
  // brushed / cast noise for roughness
  T.cast = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#8a8a8a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { const v = 100 + rnd() * 90 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
  }, false);
  T.cast.wrapS = T.cast.wrapT = THREE.RepeatWrapping; T.cast.repeat.set(3, 3);
  T.brushed = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#777'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { const v = 80 + rnd() * 120 | 0; g.strokeStyle = `rgba(${v},${v},${v},.6)`; g.beginPath(); const y = rnd() * h; g.moveTo(0, y); g.lineTo(w, y + rnd() * 2); g.stroke(); }
  }, false);
  T.brushed.wrapS = T.brushed.wrapT = THREE.RepeatWrapping;
  // machined disc: concentric grooves (planar UV mapped on the disc face)
  T.discMap = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#b4b7ba'; g.fillRect(0, 0, w, h);
    for (let r = 290; r < 512; r += 1.5) {
      const v = 150 + rnd() * 60 | 0; g.strokeStyle = `rgba(${v},${v},${v + 3},.55)`; g.lineWidth = 1;
      g.beginPath(); g.arc(512, 512, r, 0, Math.PI * 2); g.stroke();
    }
    // slight heat tint ring
    const gr = g.createRadialGradient(512, 512, 300, 512, 512, 512);
    gr.addColorStop(0, 'rgba(90,80,120,0.0)'); gr.addColorStop(.6, 'rgba(110,90,140,0.10)'); gr.addColorStop(1, 'rgba(0,0,0,0.15)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  T.discRough = canvasTex(1024, 1024, (g, w, h) => {
    g.fillStyle = '#555'; g.fillRect(0, 0, w, h);
    for (let r = 290; r < 512; r += 2) { const v = 40 + rnd() * 70 | 0; g.strokeStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.arc(512, 512, r, 0, Math.PI * 2); g.stroke(); }
  }, false);
  T.fins = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#9ea3a8'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 6) { g.fillStyle = '#2c2f33'; g.fillRect(0, y, w, 2); }
    for (let x = 0; x < w; x += 64) { g.fillStyle = '#c9ced3'; g.fillRect(x, 0, 6, h); }
  });
  T.tdi = canvasTex(1024, 256, (g, w, h) => {
    g.fillStyle = '#121315'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) { const v = 20 + rnd() * 18 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(rnd() * w, rnd() * h, 2, 2); }
    g.font = 'italic 900 150px "Inter Display", Inter, sans-serif'; g.textBaseline = 'middle'; g.textAlign = 'center';
    const gr = g.createLinearGradient(0, 60, 0, 200); gr.addColorStop(0, '#f4f6f8'); gr.addColorStop(.5, '#8d939a'); gr.addColorStop(1, '#e9ecef');
    g.fillStyle = gr; g.fillText('TDI', 400, 134);
    g.font = '600 56px "Inter", sans-serif'; g.fillStyle = '#9aa1a8'; g.fillText('16V', 690, 150);
  });
}

// ------------------------------------------------------------ materials
const M = {};
function makeMaterials() {
  const std = o => new THREE.MeshStandardMaterial(o);
  const phy = o => new THREE.MeshPhysicalMaterial(o);
  M.castIron = std({ color: 0x4b4e52, metalness: .85, roughness: .62, roughnessMap: T.cast });
  M.alu = std({ color: 0xc3c7cc, metalness: 1, roughness: .38, roughnessMap: T.cast });
  M.aluBrushed = std({ color: 0xd0d4d8, metalness: 1, roughness: .3, roughnessMap: T.brushed });
  M.steel = std({ color: 0xa4a8ad, metalness: 1, roughness: .26 });
  M.darkSteel = std({ color: 0x3a3c40, metalness: .9, roughness: .4 });
  M.chrome = std({ color: 0xffffff, metalness: 1, roughness: .05 });
  M.blackPlastic = std({ color: 0x141518, metalness: 0, roughness: .55 });
  M.gloss = phy({ color: 0x0d0e10, metalness: .1, roughness: .3, clearcoat: 1, clearcoatRoughness: .08 });
  M.rubber = std({ color: 0x0b0b0c, metalness: 0, roughness: .85 });
  M.hot = std({ color: 0x5e4a3e, metalness: .8, roughness: .62, roughnessMap: T.cast });
  M.cut = phy({ color: 0xd3232c, metalness: .1, roughness: .45, clearcoat: .6 });
  M.copper = std({ color: 0xc98a52, metalness: 1, roughness: .3 });
  M.disc = std({ color: 0xffffff, map: T.discMap, metalness: 1, roughness: .32, roughnessMap: T.discRough });
  M.discHat = std({ color: 0x6c7075, metalness: .9, roughness: .5, roughnessMap: T.cast });
  M.caliper = phy({ color: 0x2b2d31, metalness: .6, roughness: .45, clearcoat: .5, roughnessMap: T.cast });
  M.padFric = std({ color: 0x2a2522, metalness: .2, roughness: .95 });
  M.padBack = std({ color: 0x18191b, metalness: .6, roughness: .5 });
  M.fins = std({ map: T.fins, metalness: .9, roughness: .45 });
  M.cover = phy({ map: T.tdi, metalness: .1, roughness: .55, clearcoat: .3 });
  M.lens = phy({ color: 0xffffff, metalness: 0, roughness: .02, transmission: 1, thickness: .35, ior: 1.5, transparent: true });
  M.glass = phy({ color: 0xffffff, metalness: 0, roughness: .03, transparent: true, opacity: .045, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: .8, depthWrite: false });
  M.lampInner = std({ color: 0x7d838a, metalness: 1, roughness: .22 });
  M.amber = phy({ color: 0xff9420, metalness: .2, roughness: .25, emissive: 0x6a2a00, emissiveIntensity: .6, clearcoat: 1 });
  M.led = std({ color: 0xffffff, emissive: 0xdff6ff, emissiveIntensity: 4.5, roughness: .2 });
  M.ledGuide = phy({ color: 0xdff3ff, roughness: .1, transparent: true, opacity: .35, emissive: 0x9fdcff, emissiveIntensity: 1.2 });
  M.cyanGlow = std({ color: 0x3ec5ff, emissive: 0x3ec5ff, emissiveIntensity: 1.4 });
}

// ------------------------------------------------------------ helpers
function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  if (parent) parent.add(m); return m;
}
function annulusShape(R, r, holes = []) {
  const s = new THREE.Shape(); s.absarc(0, 0, R, 0, Math.PI * 2, false);
  const h = new THREE.Path(); h.absarc(0, 0, r, 0, Math.PI * 2, true); s.holes.push(h);
  holes.forEach(([x, y, hr]) => { const p = new THREE.Path(); p.absarc(x, y, hr, 0, Math.PI * 2, true); s.holes.push(p); });
  return s;
}
function sectorShape(R, r, a0, a1) {
  const s = new THREE.Shape();
  s.absarc(0, 0, R, a0, a1, false);
  s.lineTo(r * Math.cos(a1), r * Math.sin(a1));
  s.absarc(0, 0, r, a1, a0, true);
  s.closePath(); return s;
}
function extrude(shape, depth, bevel = .02, segs = 48) {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: segs });
  g.translate(0, 0, -depth / 2); return g;
}
function planarUV(geo, R) { // map x,y in [-R,R] to uv
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * R) + .5, p.getY(i) / (2 * R) + .5);
  uv.needsUpdate = true;
}
function makeStage(shadowY, lightPos = V(4, 9, 6)) {
  const scene = new THREE.Scene();
  scene.environment = envTex;
  scene.environmentIntensity = .9;
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.copy(lightPos);
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024);
  const sc = key.shadow.camera; sc.left = -8; sc.right = 8; sc.top = 8; sc.bottom = -8; sc.near = .5; sc.far = 40;
  key.shadow.bias = -0.0004; key.shadow.radius = 4;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x8fd6ff, 2.6); rim.position.set(-6, 4, -8); scene.add(rim);
  const fill = new THREE.DirectionalLight(0xffffff, .5); fill.position.set(-6, 1, 6); scene.add(fill);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ opacity: .5 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = shadowY; floor.receiveShadow = true; scene.add(floor);
  const cam = new THREE.PerspectiveCamera(28, W3 / H3, .1, 100);
  return { scene, cam, floor };
}
// explode part registry
function part(obj, dir) { obj.userData.base = obj.position.clone(); obj.userData.dir = dir; return obj; }
function applyExplode(list, e) { list.forEach(o => o.position.copy(o.userData.base).addScaledVector(o.userData.dir, e)); }
function orbit(cam, target, yaw, pitch, dist) {
  const y = yaw * Math.PI / 180, p = pitch * Math.PI / 180;
  cam.position.set(target.x + dist * Math.cos(p) * Math.sin(y), target.y + dist * Math.sin(p), target.z + dist * Math.cos(p) * Math.cos(y));
  cam.lookAt(target);
}

// ======================================================================
// HEADLIGHT
// ======================================================================
function buildHead() {
  const st = makeStage(-1.9, V(3, 8, 9));
  const root = new THREE.Group(); st.scene.add(root);
  const P = (x, y) => [(x - 505) / 220, -(y - 300) / 220];
  const outline = () => {
    const s = new THREE.Shape(), m = (x, y) => P(x, y);
    s.moveTo(...m(70, 210));
    s.bezierCurveTo(...m(300, 175), ...m(560, 140), ...m(760, 118));
    s.bezierCurveTo(...m(860, 108), ...m(930, 140), ...m(945, 210));
    s.lineTo(...m(930, 340));
    s.bezierCurveTo(...m(920, 420), ...m(870, 450), ...m(800, 455));
    s.lineTo(...m(230, 490));
    s.bezierCurveTo(...m(130, 496), ...m(75, 460), ...m(66, 390));
    s.closePath(); return s;
  };
  const parts = [];
  // housing (black, deep)
  const housing = new THREE.Group(); root.add(housing);
  mesh(extrude(outline(), .9, .07), M.blackPlastic, 0, 0, -.45, housing);
  mesh(new THREE.ShapeGeometry(outline(), 48), M.lampInner, 0, 0, .02, housing);
  // mounting tabs
  mesh(new RoundedBoxGeometry(.5, .25, .5, 3, .05), M.blackPlastic, -1.7, .65, -.6, housing);
  mesh(new RoundedBoxGeometry(.5, .25, .5, 3, .05), M.blackPlastic, 1.9, .9, -.6, housing);
  mesh(new THREE.CylinderGeometry(.22, .22, .3, 32).rotateX(Math.PI / 2), M.rubber, .9, .2, -1.05, housing);
  part(housing, V(0, 0, -1.4)); parts.push(housing);

  // reflector module (high beam)
  const refl = new THREE.Group(); root.add(refl);
  const [rx, ry] = P(675, 290);
  const pts = []; for (let i = 0; i <= 20; i++) { const r = i / 20 * .62; pts.push(new THREE.Vector2(r, r * r * 1.1)); }
  const parab = new THREE.LatheGeometry(pts, 64); parab.rotateX(-Math.PI / 2);
  mesh(parab, M.chrome, rx, ry, -.42, refl).material = M.chrome;
  const frameS = new THREE.Shape(); frameS.moveTo(-.72, -.55); frameS.lineTo(.72, -.55); frameS.lineTo(.72, .55); frameS.lineTo(-.72, .55); frameS.closePath();
  const hole = new THREE.Path(); hole.absarc(0, 0, .6, 0, Math.PI * 2, true); frameS.holes.push(hole);
  mesh(extrude(frameS, .06, .015), M.chrome, rx, ry, .0, refl);
  mesh(new THREE.CylinderGeometry(.07, .07, .2, 24).rotateX(Math.PI / 2), M.led, rx, ry, -.25, refl);
  part(refl, V(0, .05, .55)); parts.push(refl);

  // projector module with lens
  const proj = new THREE.Group(); root.add(proj);
  const [px, py] = P(380, 300);
  mesh(new THREE.CylinderGeometry(.42, .36, .8, 48).rotateX(Math.PI / 2), M.darkSteel, px, py, -.35, proj);
  mesh(new THREE.TorusGeometry(.47, .055, 16, 64), M.chrome, px, py, .06, proj);
  mesh(new THREE.CylinderGeometry(.5, .5, .12, 48, 1, true).rotateX(Math.PI / 2), M.chrome, px, py, .02, proj);
  const lens = new THREE.SphereGeometry(.62, 64, 32, 0, Math.PI * 2, 0, .82); lens.rotateX(Math.PI / 2); lens.translate(0, 0, -.42);
  mesh(lens, M.lens, px, py, .12, proj);
  mesh(new THREE.CylinderGeometry(.43, .43, .02, 48).rotateX(Math.PI / 2), M.lampInner, px, py, -.02, proj);
  part(proj, V(0, -.05, .9)); parts.push(proj);

  // indicator (amber)
  const ind = new THREE.Group(); root.add(ind);
  const [ix, iy] = P(180, 330);
  mesh(new RoundedBoxGeometry(.42, .72, .12, 3, .03), M.amber, ix, iy, .04, ind);
  for (let k = 0; k < 5; k++) mesh(new THREE.BoxGeometry(.38, .03, .05), M.chrome, ix, iy - .28 + k * .14, .12, ind);
  part(ind, V(-.1, 0, .7)); parts.push(ind);

  // LED daytime light guide
  const drl = new THREE.Group(); root.add(drl);
  const cpts = [[170, 440], [470, 423], [780, 405], [850, 392], [875, 345], [880, 300], [888, 230]].map(([x, y]) => { const [a, b] = P(x, y); return V(a, b, .12); });
  const curve = new THREE.CatmullRomCurve3(cpts);
  mesh(new THREE.TubeGeometry(curve, 160, .045, 16), M.led, 0, 0, 0, drl);
  mesh(new THREE.TubeGeometry(curve, 160, .1, 16), M.ledGuide, 0, 0, 0, drl);
  // LED chips along guide
  for (let i = 0; i < 9; i++) { const p = curve.getPoint(i / 8); mesh(new THREE.BoxGeometry(.08, .08, .04), M.cyanGlow, p.x, p.y, p.z - .12, drl); }
  part(drl, V(0, -.1, 1.5)); parts.push(drl);

  // outer lens (glass)
  const glass = new THREE.Group(); root.add(glass);
  const gGeo = extrude(outline(), .05, .03);
  gGeo.scale(1.04, 1.06, 1);
  mesh(gGeo, M.glass, .0, .0, .38, glass).castShadow = false;
  part(glass, V(0, .75, 1.7)); parts.push(glass);

  root.rotation.set(0, 0, 0);
  const anchors = [
    { n: 1, obj: drl, p: cpts[2].clone() },
    { n: 2, obj: proj, p: V(px, py + .3, .2) },
    { n: 3, obj: refl, p: V(rx + .4, ry + .35, .02) },
    { n: 4, obj: ind, p: V(ix, iy - .2, .1) },
    { n: 5, obj: glass, p: V(...P(900, 160), .4) },
  ];
  const target = V(0, -.05, .3);
  return {
    st, anchors, glow: true,
    update(t) {
      const e = eio(prog(t, 2.4, 3.6));
      applyExplode(parts, e);
      const k = eio(prog(t, 0, 1.6));
      const yaw = lerp(46, 28, k) + Math.sin(t * .35) * 4 - 10 * e;
      const pitch = lerp(14, 14, k) + 4 * e;
      const dist = lerp(9.4, 11.2, k) + 2.8 * e;
      orbit(st.cam, target.clone().add(V(0, 0, e * .8)), yaw, pitch, dist);
      M.led.emissiveIntensity = 4.5 + Math.sin(t * 6) * .3;
    },
  };
}

// ======================================================================
// ENGINE (inline-4 TDI, cutaway)
// ======================================================================
function buildEngine() {
  const st = makeStage(-1.35, V(5, 10, 7));
  const root = new THREE.Group(); st.scene.add(root);
  const parts = [], spin = {};
  const XS = [-1.2, -.4, .4, 1.2], BR = .34;

  // --- block (cutaway, front open)
  const block = new THREE.Group(); root.add(block);
  mesh(new THREE.BoxGeometry(3.4, 2.15, .12), M.castIron, 0, .53, -.55, block);       // back wall
  [-1.68, 1.68].forEach(x => mesh(new THREE.BoxGeometry(.12, 2.15, 1.22), M.castIron, x, .53, 0, block)); // ends
  for (let i = 0; i < 5; i++) mesh(new THREE.BoxGeometry(.09, 2.0, .1), M.castIron, -1.6 + i * .8, .55, -.66, block); // ribs
  // deck with bores
  const deckS = new THREE.Shape(); deckS.moveTo(-1.74, -.61); deckS.lineTo(1.74, -.61); deckS.lineTo(1.74, .61); deckS.lineTo(-1.74, .61); deckS.closePath();
  XS.forEach(x => { const h = new THREE.Path(); h.absarc(x, 0, BR, 0, Math.PI * 2, true); deckS.holes.push(h); });
  const deck = extrude(deckS, .12, .01); deck.rotateX(-Math.PI / 2);
  mesh(deck, M.castIron, 0, 1.56, 0, block);
  // bore liners (back halves) + cut edges
  XS.forEach(x => {
    const l = new THREE.CylinderGeometry(BR, BR, 1.25, 48, 1, true, Math.PI / 2, Math.PI);
    const m = mesh(l, new THREE.MeshStandardMaterial({ color: 0x8e9398, metalness: 1, roughness: .3, side: THREE.DoubleSide }), x, .97, 0, block);
    m.rotation.y = Math.PI;
  });
  // red cutaway faces along the open front
  mesh(new THREE.BoxGeometry(3.48, .06, .04), M.cut, 0, 1.62, .62, block);
  mesh(new THREE.BoxGeometry(3.48, .06, .04), M.cut, 0, -.53, .62, block);
  [-1.71, 1.71].forEach(x => mesh(new THREE.BoxGeometry(.06, 2.15, .04), M.cut, x, .53, .62, block));
  // crank bearings
  [-1.6, -.8, 0, .8, 1.6].forEach(x => mesh(new THREE.BoxGeometry(.16, .3, .9), M.castIron, x, -.3, -.05, block));
  part(block, V(0, 0, 0)); parts.push(block);

  // --- crankshaft, rods, pistons (dynamic)
  const crank = new THREE.Group(); block.add(crank); crank.position.set(0, 0, 0);
  mesh(new THREE.CylinderGeometry(.11, .11, 3.6, 24).rotateZ(Math.PI / 2), M.steel, 0, 0, 0, crank);
  const R = .28, L = 1.0;
  const webs = [];
  XS.forEach((x, i) => {
    const ph = (i === 0 || i === 3) ? 0 : Math.PI;
    const g = new THREE.Group(); g.position.x = x; g.userData.ph = ph; crank.add(g);
    [-.16, .16].forEach(dx => {
      mesh(new RoundedBoxGeometry(.08, .78, .5, 2, .05), M.steel, dx, -.08, 0, g);
    });
    mesh(new THREE.CylinderGeometry(.09, .09, .3, 20).rotateZ(Math.PI / 2), M.chrome, 0, R, 0, g);
    webs.push(g);
  });
  const pistons = [], rods = [];
  XS.forEach((x, i) => {
    const p = new THREE.Group(); block.add(p); p.position.x = x;
    mesh(new THREE.CylinderGeometry(BR - .02, BR - .02, .42, 48), M.alu, 0, 0, 0, p);
    [.12, .06, 0].forEach(y => mesh(new THREE.TorusGeometry(BR - .015, .012, 8, 48).rotateX(Math.PI / 2), M.darkSteel, 0, y + .05, 0, p));
    mesh(new THREE.CylinderGeometry(.05, .05, .5, 16).rotateZ(Math.PI / 2), M.chrome, 0, -.08, 0, p);
    pistons.push(p);
    const rod = new THREE.Group(); block.add(rod);
    mesh(new RoundedBoxGeometry(.11, L, .07, 2, .03), M.steel, 0, L / 2, 0, rod);
    mesh(new THREE.TorusGeometry(.12, .035, 12, 32).rotateY(Math.PI / 2), M.steel, 0, 0, 0, rod);
    rods.push(rod);
  });
  function setCrank(th) {
    crank.rotation.x = th;
    XS.forEach((x, i) => {
      const a = th + webs[i].userData.ph;
      webs[i].rotation.x = webs[i].userData.ph;
      const pz = R * Math.sin(a), pyy = R * Math.cos(a);
      const py = pyy + Math.sqrt(L * L - pz * pz);
      pistons[i].position.set(x, py + .1, 0);
      rods[i].position.set(x, pyy, pz);
      rods[i].rotation.x = Math.atan2(pz, Math.sqrt(L * L - pz * pz));
      rods[i].rotation.x = Math.asin(pz / L);
    });
  }
  spin.setCrank = setCrank;

  // --- oil pan
  const pan = new THREE.Group(); root.add(pan);
  const panS = new THREE.Shape(); panS.moveTo(-1.72, 0); panS.lineTo(1.72, 0); panS.lineTo(1.5, -.6); panS.lineTo(-1.3, -.6); panS.closePath();
  mesh(extrude(panS, 1.18, .05), M.alu, 0, -.58, 0, pan);
  mesh(new THREE.CylinderGeometry(.09, .09, .12, 6), M.chrome, .9, -1.22, .2, pan);
  part(pan, V(0, -1.1, 0)); parts.push(pan);

  // --- cylinder head
  const head = new THREE.Group(); root.add(head);
  mesh(new RoundedBoxGeometry(3.5, .58, 1.3, 3, .05), M.alu, 0, 1.92, 0, head);
  XS.forEach(x => [-.13, .13].forEach(dx => mesh(new THREE.CylinderGeometry(.08, .08, .05, 20), M.darkSteel, x + dx, 2.23, .3, head)));
  part(head, V(0, .75, 0)); parts.push(head);

  // --- camshafts (DOHC) with lobes
  const cams = new THREE.Group(); root.add(cams);
  const camShafts = [];
  [-.28, .28].forEach(z => {
    const c = new THREE.Group(); c.position.set(0, 2.38, z); cams.add(c);
    mesh(new THREE.CylinderGeometry(.07, .07, 3.4, 20).rotateZ(Math.PI / 2), M.steel, 0, 0, 0, c);
    XS.forEach((x, i) => [-.13, .13].forEach(dx => {
      const lobe = mesh(new THREE.CylinderGeometry(.13, .13, .07, 24).rotateZ(Math.PI / 2), M.chrome, x + dx, 0, 0, c);
      lobe.scale.set(1, 1, .75); lobe.position.y = 0; lobe.rotation.x = i * 1.2;
    }));
    camShafts.push(c);
  });
  part(cams, V(0, 1.45, 0)); parts.push(cams);

  // --- engine cover "TDI"
  const cover = new THREE.Group(); root.add(cover);
  mesh(new RoundedBoxGeometry(3.4, .34, 1.3, 4, .14), M.gloss, 0, 2.62, 0, cover);
  const plate = mesh(new THREE.PlaneGeometry(2.0, .5), M.cover, -.3, 2.8, .1, cover); plate.rotation.x = -Math.PI / 2; plate.castShadow = false;
  part(cover, V(0, 2.3, 0)); parts.push(cover);

  // --- common rail + injectors
  const rail = new THREE.Group(); root.add(rail);
  mesh(new THREE.CylinderGeometry(.075, .075, 3.0, 24).rotateZ(Math.PI / 2), M.steel, 0, 2.22, .82, rail);
  mesh(new THREE.SphereGeometry(.09, 16, 12), M.steel, 1.5, 2.22, .82, rail);
  XS.forEach(x => {
    const inj = mesh(new THREE.CylinderGeometry(.065, .045, .62, 20), M.aluBrushed, x, 2.08, .62, rail); inj.rotation.x = .45;
    mesh(new THREE.CylinderGeometry(.09, .09, .12, 20), M.blackPlastic, x, 2.34, .74, rail).rotation.x = .45;
    const tube = new THREE.CatmullRomCurve3([V(x, 2.22, .82), V(x, 2.36, .86), V(x, 2.38, .78)]);
    mesh(new THREE.TubeGeometry(tube, 12, .022, 8), M.steel, 0, 0, 0, rail);
  });
  // HP pump feed
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-1.5, 2.22, .82), V(-1.9, 2.0, .9), V(-2.0, 1.2, .7)]), 20, .03, 8), M.steel, 0, 0, 0, rail);
  part(rail, V(0, 1.05, .95)); parts.push(rail);

  // --- timing belt end
  const belt = new THREE.Group(); root.add(belt);
  const bx = -1.95;
  mesh(new THREE.CylinderGeometry(.42, .42, .16, 48).rotateZ(Math.PI / 2), M.darkSteel, bx, 0, 0, belt);
  mesh(new THREE.CylinderGeometry(.52, .52, .16, 48).rotateZ(Math.PI / 2), M.darkSteel, bx, 2.38, 0, belt);
  mesh(new THREE.CylinderGeometry(.2, .2, .18, 32).rotateZ(Math.PI / 2), M.steel, bx, 1.3, .48, belt);
  const beltPath = new THREE.CatmullRomCurve3([V(bx, -.44, 0), V(bx, 0, .45), V(bx, 1.3, .7), V(bx, 2.38, .55), V(bx, 2.92, 0), V(bx, 2.38, -.55), V(bx, 1.2, -.46), V(bx, 0, -.45)], true);
  mesh(new THREE.TubeGeometry(beltPath, 120, .05, 8, true), M.rubber, 0, 0, 0, belt).scale.set(1, 1, 1);
  part(belt, V(-1.25, 0, 0)); parts.push(belt);

  // --- turbo
  const turbo = new THREE.Group(); root.add(turbo); turbo.position.set(2.35, 1.5, .1);
  const comp = new THREE.Group(); turbo.add(comp); comp.position.z = .35;
  mesh(new THREE.TorusGeometry(.42, .2, 24, 48), M.alu, 0, 0, 0, comp);
  mesh(new THREE.CylinderGeometry(.28, .28, .3, 48, 1, true).rotateX(Math.PI / 2), M.alu, 0, 0, .2, comp).material = M.alu;
  mesh(new THREE.CylinderGeometry(.14, .14, .6, 24).rotateZ(Math.PI / 2), M.alu, .5, .42, 0, comp);
  const wheel = new THREE.Group(); wheel.position.z = .2; comp.add(wheel);
  for (let k = 0; k < 9; k++) { const b = mesh(new THREE.BoxGeometry(.02, .24, .2), M.chrome, 0, 0, 0, wheel); b.rotation.z = k * Math.PI * 2 / 9; b.position.set(Math.cos(k * .698) * .12, Math.sin(k * .698) * .12, 0); b.rotation.y = .5; }
  spin.wheel = wheel;
  mesh(new THREE.CylinderGeometry(.18, .18, .5, 32).rotateX(Math.PI / 2), M.steel, 0, 0, -.05, turbo);
  const turb = new THREE.Group(); turbo.add(turb); turb.position.z = -.4;
  mesh(new THREE.TorusGeometry(.33, .17, 24, 48), M.hot, 0, 0, 0, turb);
  mesh(new THREE.CylinderGeometry(.06, .06, .5, 12).rotateZ(Math.PI / 2), M.steel, -.3, -.35, 0, turb);
  part(turbo, V(1.25, .3, 0)); parts.push(turbo);

  // --- catalyst / DPF
  const cat = new THREE.Group(); root.add(cat); cat.position.set(2.4, .1, -.45);
  mesh(new THREE.CylinderGeometry(.36, .36, 1.4, 48), M.aluBrushed, 0, 0, 0, cat);
  [-.55, .55].forEach(y => mesh(new THREE.TorusGeometry(.36, .03, 12, 48).rotateX(Math.PI / 2), M.steel, 0, y, 0, cat));
  mesh(new THREE.CylinderGeometry(.36, .14, .3, 48), M.aluBrushed, 0, .85, 0, cat);
  mesh(new THREE.CylinderGeometry(.14, .36, .3, 48), M.aluBrushed, 0, -.85, 0, cat);
  part(cat, V(1.35, -.4, -.2)); parts.push(cat);

  // --- intercooler
  const ic = new THREE.Group(); root.add(ic); ic.position.set(-.3, .6, 1.85);
  mesh(new THREE.BoxGeometry(2.4, 1.0, .18), M.fins, 0, 0, 0, ic);
  [-1.3, 1.3].forEach(x => mesh(new RoundedBoxGeometry(.22, 1.1, .28, 3, .05), M.blackPlastic, x, 0, 0, ic));
  part(ic, V(0, -.2, 1.5)); parts.push(ic);

  // --- hoses (only when assembled)
  const hoses = new THREE.Group(); root.add(hoses);
  const h1 = new THREE.CatmullRomCurve3([V(2.85, 1.92, .45), V(3.0, 1.2, 1.3), V(2.2, .7, 1.9), V(1.45, .6, 1.85)]);
  const h2 = new THREE.CatmullRomCurve3([V(-1.45, .6, 1.85), V(-2.2, .9, 1.6), V(-2.1, 1.9, .9), V(-1.6, 2.0, .62)]);
  mesh(new THREE.TubeGeometry(h1, 40, .11, 16), M.rubber, 0, 0, 0, hoses);
  mesh(new THREE.TubeGeometry(h2, 40, .11, 16), M.rubber, 0, 0, 0, hoses);

  const anchors = [
    { n: 1, obj: comp, p: V(0, .45, .1) },
    { n: 2, obj: ic, p: V(.4, .2, .1) },
    { n: 3, obj: rail, p: V(-.8, 2.22, .9) },
    { n: 4, obj: head, p: V(.6, 2.2, .66) },
    { n: 5, obj: block, p: V(-.4, 1.2, .3) },
    { n: 6, obj: cat, p: V(.2, .1, .3) },
  ];
  const target = V(.25, 1.0, .2);
  return {
    st, anchors,
    update(t) {
      const e = eio(prog(t, 3.0, 4.4));
      applyExplode(parts, e);
      hoses.visible = e < .02;
      const th = t * 7.5;
      setCrank(th);
      camShafts.forEach(c => c.rotation.x = th / 2);
      wheel.rotation.z = t * 40;
      const k = eio(prog(t, 0, 1.6));
      const yaw = lerp(48, 34, k) + Math.sin(t * .3) * 5;
      const pitch = lerp(34, 18, k) + 2 * e;
      const dist = lerp(15, 16.5, k) + 6.5 * e;
      orbit(st.cam, target.clone().add(V(-.1 * e, .55 * e, .3 * e)), yaw, pitch, dist);
    },
  };
}

// ======================================================================
// BRAKE (ventilated disc, floating caliper, pads, hub, ABS ring)
// ======================================================================
function buildBrake() {
  const st = makeStage(-2.2, V(4, 9, 8));
  const root = new THREE.Group(); st.scene.add(root);
  const parts = [];
  const RO = 1.44, RI = .86;

  // disc
  const discOuter = new THREE.Group(); root.add(discOuter);
  const disc = new THREE.Group(); discOuter.add(disc);
  const plateGeo = () => { const g = extrude(annulusShape(RO, RI), .07, .012, 96); planarUV(g, RO); return g; };
  mesh(plateGeo(), M.disc, 0, 0, .1, disc);
  mesh(plateGeo(), M.disc, 0, 0, -.1, disc);
  for (let k = 0; k < 36; k++) {
    const a = k / 36 * Math.PI * 2, r = (RO + RI) / 2;
    const v = mesh(new THREE.BoxGeometry(RO - RI - .04, .045, .13), M.discHat, r * Math.cos(a), r * Math.sin(a), 0, disc);
    v.rotation.z = a + .25;
  }
  const holes = []; for (let k = 0; k < 5; k++) { const a = Math.PI / 2 + k * Math.PI * 2 / 5; holes.push([.5 * Math.cos(a), .5 * Math.sin(a), .075]); }
  mesh(new THREE.CylinderGeometry(RI - .02, RI - .02, .42, 96, 1, true).rotateX(Math.PI / 2), M.discHat, 0, 0, .34, disc).material.side = THREE.DoubleSide;
  mesh(extrude(annulusShape(RI - .02, .32, holes), .06, .01, 64), M.discHat, 0, 0, .55, disc);
  part(discOuter, V(0, 0, 0)); parts.push(discOuter);

  // hub + studs (behind the hat face, studs go through)
  const hubOuter = new THREE.Group(); root.add(hubOuter);
  const hub = new THREE.Group(); hubOuter.add(hub);
  mesh(extrude(annulusShape(.66, .12), .1, .02, 64), M.steel, 0, 0, .44, hub);
  mesh(new THREE.CylinderGeometry(.34, .38, .9, 48).rotateX(Math.PI / 2), M.darkSteel, 0, 0, -.05, hub);
  mesh(new THREE.CylinderGeometry(.2, .2, .3, 6).rotateX(Math.PI / 2), M.chrome, 0, 0, .55, hub);
  holes.forEach(([x, y]) => mesh(new THREE.CylinderGeometry(.045, .05, .62, 16).rotateX(Math.PI / 2), M.chrome, x, y, .72, hub));
  part(hubOuter, V(0, 0, -2.7)); parts.push(hubOuter);

  // ABS tone ring + sensor
  const absOuter = new THREE.Group(); root.add(absOuter);
  const abs = new THREE.Group(); absOuter.add(abs);
  mesh(extrude(annulusShape(.5, .38), .08, .01, 64), M.copper, 0, 0, -.6, abs);
  for (let k = 0; k < 44; k++) { const a = k / 44 * Math.PI * 2; const tth = mesh(new THREE.BoxGeometry(.06, .07, .1), M.copper, .53 * Math.cos(a), .53 * Math.sin(a), -.6, abs); tth.rotation.z = a; }
  mesh(new THREE.CylinderGeometry(.06, .06, .35, 16), M.blackPlastic, 0, -.75, -.6, abs);
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, -.92, -.6), V(.2, -1.3, -.8), V(.6, -1.5, -1.2)]), 20, .025, 8), M.rubber, 0, 0, 0, abs);
  part(absOuter, V(0, 0, -4.4)); parts.push(absOuter);

  // caliper at top-right
  const A0 = 18 * Math.PI / 180, A1 = 72 * Math.PI / 180, AM = (A0 + A1) / 2;
  const dirR = V(Math.cos(AM), Math.sin(AM), 0);
  const pads = [];
  [.2, -.2].forEach((z, i) => {
    const pad = new THREE.Group(); root.add(pad);
    mesh(extrude(sectorShape(1.42, 1.0, A0 + .06, A1 - .06), .1, .01, 32), M.padFric, 0, 0, z + Math.sign(z) * .02, pad);
    mesh(extrude(sectorShape(1.46, .97, A0 + .03, A1 - .03), .035, .005, 32), M.padBack, 0, 0, z + Math.sign(z) * .1, pad);
    part(pad, dirR.clone().multiplyScalar(1.1).add(V(0, 0, Math.sign(z) * .9))); parts.push(pad); pads.push(pad);
  });
  const cal = new THREE.Group(); root.add(cal);
  mesh(extrude(sectorShape(1.68, 1.18, A0 - .05, A1 + .05), .78, .07, 32), M.caliper, 0, 0, 0, cal);
  // outer fingers / inner piston housing
  const pm = dirR.clone().multiplyScalar(1.22);
  mesh(new THREE.CylinderGeometry(.36, .36, .34, 48).rotateX(Math.PI / 2), M.caliper, pm.x, pm.y, -.5, cal);
  mesh(new THREE.CylinderGeometry(.06, .06, .22, 12).rotateX(Math.PI / 2), M.chrome, pm.x + .3, pm.y + .2, -.62, cal);
  [A0 + .02, A1 - .02].forEach(a => mesh(new THREE.CylinderGeometry(.09, .09, 1.1, 20).rotateX(Math.PI / 2), M.steel, 1.62 * Math.cos(a), 1.62 * Math.sin(a), -.1, cal));
  const notch = mesh(new THREE.BoxGeometry(.5, .08, .02), M.cut, 0, 0, .41, cal);
  notch.position.copy(dirR.clone().multiplyScalar(1.45)).setZ(.41); notch.rotation.z = AM + Math.PI / 2;
  part(cal, dirR.clone().multiplyScalar(2.0).add(V(0, 0, .35))); parts.push(cal);

  const anchors = [
    { n: 1, obj: discOuter, p: V(1.4 * Math.cos(3.9), 1.4 * Math.sin(3.9), .15) },
    { n: 2, obj: pads[0], p: V(1.2 * Math.cos(AM), 1.2 * Math.sin(AM), .3) },
    { n: 3, obj: cal, p: V(1.66 * Math.cos(AM + .2), 1.66 * Math.sin(AM + .2), .4) },
    { n: 4, obj: hubOuter, p: V(0, .62, .44) },
    { n: 5, obj: absOuter, p: V(0, -.53, -.6) },
  ];
  const target = V(.15, .1, 0);
  return {
    st, anchors,
    update(t) {
      const e = eio(prog(t, 2.4, 3.6));
      applyExplode(parts, e);
      // wheel turning then braking to a stop (pads clamp)
      const w0 = 9, stopT = 1.8;
      const ang = t < stopT ? w0 * t - w0 * t * t / (2 * stopT) : w0 * stopT / 2;
      disc.rotation.z = -ang; hub.rotation.z = -ang; abs.rotation.z = -ang;
      const k = eio(prog(t, 0, 1.6));
      const yaw = lerp(-6, -38, k) + Math.sin(t * .3) * 4;
      const pitch = lerp(4, 15, k);
      const dist = lerp(10.5, 13.5, k) + 7.5 * e;
      orbit(st.cam, target.clone().add(V(.5 * e, .3 * e, -1.6 * e)), yaw, pitch, dist);
    },
  };
}

// ======================================================================
const SC = {};
function init() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1); renderer.setSize(W3, H3, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0x000000, 0);
  const pm = new THREE.PMREMGenerator(renderer);
  envTex = pm.fromScene(new RoomEnvironment(), .04).texture;
  makeTextures(); makeMaterials();
  SC.head = buildHead(); SC.engine = buildEngine(); SC.brake = buildBrake();
}
const tmp = new THREE.Vector3();
function render(name, t, opts = {}) {
  const s = SC[name];
  s.update(Math.max(0, t));
  s.st.floor.visible = !opts.noFloor;
  renderer.render(s.st.scene, s.st.cam);
  s.st.scene.updateMatrixWorld();
  const anchors = s.anchors.map(a => {
    tmp.copy(a.p).applyMatrix4(a.obj.matrixWorld).project(s.st.cam);
    return { n: a.n, x: (tmp.x + 1) / 2 * W3, y: (1 - tmp.y) / 2 * H3 };
  });
  return { canvas: renderer.domElement, anchors, glow: !!s.glow };
}
window.A3D = { init, render, W: W3, H: H3 };
