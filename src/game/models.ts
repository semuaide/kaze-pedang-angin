import * as THREE from "three";

const M = (color: number, o: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.75, ...o });

function shadow(o: THREE.Object3D) { o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { c.castShadow = true; } }); return o; }

export interface HeroModel {
  root: THREE.Group;
  body: THREE.Group;
  arm: THREE.Group;
  blade: THREE.Mesh;
  scarf: THREE.Mesh[];
  hat: THREE.Mesh;
}

export function makeHero(): HeroModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const indigo = M(0x2f3a5c, { roughness: 0.8 });
  const indigoDark = M(0x232c48);
  const cream = M(0xf1e2c6);
  const crimson = M(0xc2302c, { roughness: 0.6, side: THREE.DoubleSide });
  const skin = M(0xf2cfae, { roughness: 0.7 });
  const straw = M(0xd9b46e, { roughness: 0.95 });

  // hakama legs
  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.55, 8), indigoDark);
    leg.position.set(sx * 0.14, 0.3, 0);
    body.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 0.3), M(0x3a2a22));
    foot.position.set(sx * 0.14, 0.04, 0.05);
    body.add(foot);
  }
  // kimono skirt
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.4, 0.55, 12), indigo);
  skirt.position.y = 0.62;
  body.add(skirt);
  // torso
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 0.62, 12), indigo);
  torso.position.y = 1.15;
  body.add(torso);
  // collar V
  const collar = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.36, 4), cream);
  collar.position.set(0, 1.32, 0.13);
  collar.rotation.set(Math.PI, Math.PI / 4, 0);
  body.add(collar);
  // obi sash
  const obi = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.16, 12), crimson);
  obi.position.y = 0.9;
  body.add(obi);
  // left arm
  const larm = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.36, 3, 8), indigo);
  larm.position.set(-0.32, 1.12, 0.02);
  larm.rotation.z = 0.25;
  body.add(larm);
  // right arm holding katana
  const arm = new THREE.Group();
  arm.position.set(0.3, 1.36, 0.02);
  const rarm = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.34, 3, 8), indigo);
  rarm.position.set(0.05, -0.2, 0.06);
  rarm.rotation.x = -0.5;
  arm.add(rarm);
  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), skin);
  hand.position.set(0.06, -0.4, 0.2);
  arm.add(hand);
  // katana
  const sword = new THREE.Group();
  sword.position.set(0.06, -0.4, 0.2);
  const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.3, 8), M(0x1f1a22));
  hilt.position.y = -0.1;
  sword.add(hilt);
  const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.025, 12), M(0xd8a94a, { metalness: 0.7, roughness: 0.3 }));
  guard.position.y = 0.06;
  sword.add(guard);
  const blade = new THREE.Mesh(
    new THREE.BoxGeometry(0.035, 1.25, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xfff1c4, emissive: 0xffc95a, emissiveIntensity: 1.4, metalness: 0.6, roughness: 0.2 }),
  );
  blade.position.y = 0.7;
  sword.add(blade);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(0.012, 1.22, 0.02), new THREE.MeshBasicMaterial({ color: 0xb8f0d0 }));
  edge.position.set(0, 0.7, 0.04);
  sword.add(edge);
  sword.rotation.x = 0.9;
  sword.rotation.z = -0.35;
  arm.add(sword);
  body.add(arm);

  // head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), skin);
  head.position.y = 1.62;
  body.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.205, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), M(0x1d1a22));
  hair.position.y = 1.64;
  body.add(hair);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), M(0x1d1a22));
  knot.position.set(0, 1.66, -0.2);
  body.add(knot);

  // kasa straw hat
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.78, 0.34, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0xdcb878, roughness: 0.95, side: THREE.DoubleSide }));
  hat.position.y = 1.86;
  body.add(hat);
  const hatUnder = new THREE.Mesh(new THREE.ConeGeometry(0.76, 0.32, 24, 1, true), straw);
  hatUnder.position.y = 1.85;
  body.add(hatUnder);
  const hatRim = new THREE.Mesh(new THREE.TorusGeometry(0.77, 0.025, 6, 32), M(0xb8904e));
  hatRim.rotation.x = Math.PI / 2;
  hatRim.position.y = 1.69;
  body.add(hatRim);
  const hatTop = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), M(0xb8904e));
  hatTop.position.y = 2.03;
  body.add(hatTop);
  // hat band ribbon
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 6, 20), crimson);
  band.rotation.x = Math.PI / 2;
  band.position.y = 1.9;
  body.add(band);

  // scarf collar
  const scarfNeck = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.07, 8, 16), crimson);
  scarfNeck.rotation.x = Math.PI / 2;
  scarfNeck.position.y = 1.47;
  body.add(scarfNeck);

  shadow(root);

  // scarf segments live in world space (added by game to scene)
  const scarf: THREE.Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const w = 0.2 - i * 0.012;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(w, 0.035, 0.2), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xc9302b : 0xd83a33, roughness: 0.6 }));
    seg.castShadow = true;
    scarf.push(seg);
  }
  return { root, body, arm, blade, scarf, hat };
}

export type EnemyKind = "oni" | "lentera" | "golem" | "boss";

export interface EnemyModel {
  root: THREE.Group;
  body: THREE.Group;
  parts: THREE.Object3D[];
  flash: THREE.MeshStandardMaterial[];
  radius: number;
  height: number;
}

function collectMats(o: THREE.Object3D) {
  const out: THREE.MeshStandardMaterial[] = [];
  o.traverse((c) => {
    const m = (c as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial && !out.includes(m)) out.push(m);
  });
  return out;
}

export function makeOni(): EnemyModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const terra = M(0xc8643e, { roughness: 0.7 });
  const dark = M(0x5a2a22);
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), terra);
  belly.scale.set(1, 0.95, 0.9);
  belly.position.y = 0.55;
  body.add(belly);
  const tummy = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 10), M(0xf0c49a));
  tummy.scale.set(1, 0.9, 0.4);
  tummy.position.set(0, 0.48, 0.36);
  body.add(tummy);
  // mask face
  const mask = new THREE.Mesh(new THREE.SphereGeometry(0.36, 16, 12), M(0xf3e3c8, { roughness: 0.6 }));
  mask.scale.set(1, 1.05, 0.55);
  mask.position.set(0, 0.78, 0.26);
  body.add(mask);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshStandardMaterial({ color: 0x2a1010, emissive: 0xff4a1a, emissiveIntensity: 1.2 }));
    eye.position.set(sx * 0.13, 0.84, 0.45);
    body.add(eye);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.32, 8), M(0xf5ead2));
    horn.position.set(sx * 0.2, 1.18, 0.05);
    horn.rotation.z = -sx * 0.35;
    body.add(horn);
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), dark);
    foot.scale.set(1, 0.6, 1.3);
    foot.position.set(sx * 0.24, 0.08, 0.08);
    body.add(foot);
    const armM = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.25, 3, 6), terra);
    armM.position.set(sx * 0.5, 0.55, 0.1);
    armM.rotation.z = sx * 0.9;
    body.add(armM);
  }
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.04), M(0x8a1e1a));
  mouth.position.set(0, 0.66, 0.46);
  body.add(mouth);
  // red mane
  const mane = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), M(0x8e2a24));
  mane.position.set(0, 0.86, -0.05);
  mane.scale.set(1.05, 0.8, 1);
  body.add(mane);
  shadow(root);
  return { root, body, parts: [], flash: collectMats(body), radius: 0.55, height: 1.1 };
}

export function makeLentera(): EnemyModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paper = new THREE.MeshStandardMaterial({ color: 0x4a3550, emissive: 0x8a4a2a, emissiveIntensity: 0.35, roughness: 0.6 });
  const lan = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), paper);
  lan.scale.set(1, 1.25, 1);
  lan.position.y = 1.3;
  body.add(lan);
  const glowCore = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffb85a }));
  glowCore.position.y = 1.3;
  body.add(glowCore);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.425, 0.425, 0.16, 16), new THREE.MeshStandardMaterial({ color: 0xd8543a, emissive: 0xff7a3a, emissiveIntensity: 0.6 }));
  band.scale.set(1, 1, 1);
  band.position.y = 1.3;
  body.add(band);
  const ribMat = M(0x3a2418);
  for (let k = 0; k < 4; k++) {
    const rib = new THREE.Mesh(new THREE.TorusGeometry(0.4 - Math.abs(k - 1.5) * 0.05, 0.018, 4, 20), ribMat);
    rib.rotation.x = Math.PI / 2;
    rib.position.y = 1.0 + k * 0.2;
    body.add(rib);
  }
  const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.1, 12), ribMat);
  capT.position.y = 1.84;
  body.add(capT);
  const capB = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.1, 12), ribMat);
  capB.position.y = 0.76;
  body.add(capB);
  const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.35, 6), M(0x6b3fa0));
  tassel.rotation.x = Math.PI;
  tassel.position.y = 0.55;
  body.add(tassel);
  // glowing eyes
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), new THREE.MeshBasicMaterial({ color: 0xfff1c0 }));
    eye.position.set(sx * 0.13, 1.36, 0.39);
    body.add(eye);
  }
  const flame = new THREE.PointLight(0xffa04a, 1.4, 4);
  flame.position.y = 1.3;
  body.add(flame);
  shadow(root);
  return { root, body, parts: [lan], flash: collectMats(body), radius: 0.5, height: 1.8 };
}

export function makeGolem(): EnemyModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const stone = M(0x8f867a, { roughness: 1, flatShading: true });
  const stoneD = M(0x6e675e, { roughness: 1, flatShading: true });
  const moss = M(0x6f8a45, { roughness: 1, flatShading: true });
  const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7, 0), stone);
  torso.scale.set(1.1, 1, 0.9);
  torso.position.y = 1.05;
  body.add(torso);
  const mossCap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.5, 0), moss);
  mossCap.scale.set(1.2, 0.35, 1);
  mossCap.position.y = 1.62;
  body.add(mossCap);
  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), stoneD);
  head.position.set(0, 1.55, 0.42);
  body.add(head);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xffb040, emissiveIntensity: 1.5 }));
    eye.position.set(sx * 0.13, 1.58, 0.74);
    body.add(eye);
    const armM = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 0), stoneD);
    armM.scale.set(0.9, 1.6, 0.9);
    armM.position.set(sx * 0.85, 0.95, 0.05);
    body.add(armM);
    const leg = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 0), stoneD);
    leg.position.set(sx * 0.35, 0.28, 0);
    body.add(leg);
  }
  // armor plate
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.12), M(0xa8743e, { metalness: 0.4, roughness: 0.5 }));
  plate.position.set(0, 1.05, 0.6);
  body.add(plate);
  shadow(root);
  return { root, body, parts: [], flash: collectMats(body), radius: 0.85, height: 1.9 };
}

export function makeBoss(): EnemyModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const stone = M(0xa39a8a, { roughness: 0.95, flatShading: true });
  const stoneD = M(0x7d756a, { roughness: 0.95, flatShading: true });
  const gold = M(0xd9a441, { metalness: 0.75, roughness: 0.3 });
  const parts: THREE.Object3D[] = [];

  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 1.3, 8), stoneD);
    leg.position.set(sx * 0.6, 0.65, 0);
    body.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.35, 1.2), stone);
    foot.position.set(sx * 0.62, 0.18, 0.15);
    body.add(foot);
  }
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.35, 0.9, 8), stone);
  skirt.position.y = 1.6;
  body.add(skirt);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.12, 6, 16), gold);
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 2.0;
  body.add(belt);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 0.95, 1.7, 8), stone);
  torso.position.y = 2.9;
  body.add(torso);
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 16), gold);
  chest.rotation.x = Math.PI / 2;
  chest.position.set(0, 3.05, 1.12);
  body.add(chest);
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), new THREE.MeshStandardMaterial({ color: 0xfff0b0, emissive: 0xffb43a, emissiveIntensity: 2 }));
  core.position.set(0, 3.05, 1.2);
  body.add(core);

  for (const sx of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.7, 0), gold);
    sh.scale.set(1.1, 0.7, 1);
    sh.position.set(sx * 1.55, 3.65, 0);
    body.add(sh);
    const armG = new THREE.Group();
    armG.position.set(sx * 1.7, 3.4, 0);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 1.3, 8), stoneD);
    upper.position.y = -0.65;
    armG.add(upper);
    const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), stone);
    fist.position.y = -1.55;
    armG.add(fist);
    const bracer = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.08, 6, 12), gold);
    bracer.rotation.x = Math.PI / 2;
    bracer.position.y = -1.15;
    armG.add(bracer);
    armG.rotation.z = sx * 0.15;
    body.add(armG);
    parts.push(armG);
  }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 0.4, 8), stoneD);
  neck.position.y = 3.9;
  body.add(neck);
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.95, 0.9), stone);
  head.position.y = 4.5;
  body.add(head);
  // mask
  const mask = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.8, 0.1), M(0xc8452f, { roughness: 0.5 }));
  mask.position.set(0, 4.48, 0.48);
  body.add(mask);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.06), new THREE.MeshStandardMaterial({ color: 0xfff2a0, emissive: 0xffc040, emissiveIntensity: 2.5 }));
    eye.position.set(sx * 0.22, 4.58, 0.55);
    eye.rotation.z = sx * 0.25;
    body.add(eye);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.9, 8), gold);
    horn.position.set(sx * 0.45, 5.25, 0);
    horn.rotation.z = -sx * 0.4;
    body.add(horn);
  }
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.55, 0.25, 8), gold);
  crown.position.y = 5.05;
  body.add(crown);
  // floating halo ring behind
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.07, 8, 40), new THREE.MeshStandardMaterial({ color: 0xffd77a, emissive: 0xffb840, emissiveIntensity: 1.2, metalness: 0.6, roughness: 0.3 }));
  halo.position.set(0, 4.4, -0.7);
  body.add(halo);
  parts.push(halo);
  // rope shimenawa
  const rope = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.1, 6, 20), M(0xe8d8b0, { roughness: 1 }));
  rope.rotation.x = Math.PI / 2;
  rope.position.y = 2.35;
  body.add(rope);

  shadow(root);
  root.scale.setScalar(1.0);
  return { root, body, parts, flash: collectMats(body), radius: 1.7, height: 5.4 };
}
