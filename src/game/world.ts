import * as THREE from "three";

export const ARENA_R = 13;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function floorTexture() {
  const R = rng(7);
  const S = 1024, C = S / 2, rad = S / 2;
  return canvasTex(S, S, (g) => {
    g.fillStyle = "#d9b98c";
    g.fillRect(0, 0, S, S);
    // flagstone rings
    const rings = 9;
    for (let r = 0; r < rings; r++) {
      const r0 = (r / rings) * rad, r1 = ((r + 1) / rings) * rad;
      const n = Math.max(6, Math.round((r + 0.5) * 7));
      const off = R() * Math.PI * 2;
      for (let i = 0; i < n; i++) {
        const a0 = off + (i / n) * Math.PI * 2 + 0.006, a1 = off + ((i + 1) / n) * Math.PI * 2 - 0.006;
        const shade = 0.86 + R() * 0.2;
        const base = [226, 196, 150];
        g.fillStyle = `rgb(${Math.min(255, base[0] * shade) | 0},${Math.min(255, base[1] * shade) | 0},${Math.min(255, base[2] * shade) | 0})`;
        g.beginPath();
        g.arc(C, C, r1 - 3, a0, a1);
        g.arc(C, C, r0 + 3, a1, a0, true);
        g.closePath();
        g.fill();
      }
    }
    // center medallion
    g.strokeStyle = "rgba(150,92,52,0.55)";
    g.lineWidth = 5;
    g.beginPath(); g.arc(C, C, rad * 0.2, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(C, C, rad * 0.17, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "rgba(176,78,52,0.16)";
    g.beginPath(); g.arc(C, C, rad * 0.17, 0, Math.PI * 2); g.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.save(); g.translate(C + Math.cos(a) * rad * 0.1, C + Math.sin(a) * rad * 0.1); g.rotate(a);
      g.fillStyle = "rgba(150,92,52,0.35)";
      g.beginPath(); g.ellipse(0, 0, rad * 0.045, rad * 0.018, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
    // inlaid ring near rim
    g.strokeStyle = "rgba(120,110,96,0.45)";
    g.lineWidth = 10;
    g.beginPath(); g.arc(C, C, rad * 0.9, 0, Math.PI * 2); g.stroke();
    // grain
    for (let i = 0; i < 9000; i++) {
      const x = R() * S, y = R() * S;
      g.fillStyle = R() < 0.5 ? "rgba(120,80,40,0.06)" : "rgba(255,240,210,0.08)";
      g.fillRect(x, y, 2, 2);
    }
    // warm vignette toward rim
    const vg = g.createRadialGradient(C, C, rad * 0.55, C, C, rad);
    vg.addColorStop(0, "rgba(120,70,40,0)");
    vg.addColorStop(1, "rgba(120,70,40,0.22)");
    g.fillStyle = vg; g.fillRect(0, 0, S, S);
  });
}

function rockTexture() {
  const R = rng(3);
  return canvasTex(512, 512, (g) => {
    g.fillStyle = "#b9744c"; g.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 26) {
      const shade = 0.85 + R() * 0.25;
      g.fillStyle = `rgb(${190 * shade | 0},${118 * shade | 0},${76 * shade | 0})`;
      g.fillRect(0, y, 512, 22);
      g.fillStyle = "rgba(70,35,20,0.35)";
      g.fillRect(0, y + 22, 512, 4);
      for (let x = R() * 60; x < 512; x += 40 + R() * 50) {
        g.fillStyle = "rgba(70,35,20,0.3)";
        g.fillRect(x, y, 3, 22);
      }
    }
  });
}

function glowTexture(inner: string, outer: string) {
  return canvasTex(128, 128, (g) => {
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, inner);
    grd.addColorStop(0.35, outer);
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  });
}

export function petalTexture() {
  return canvasTex(64, 64, (g) => {
    g.translate(32, 34);
    const grd = g.createLinearGradient(0, -26, 0, 22);
    grd.addColorStop(0, "#fff1f3");
    grd.addColorStop(0.5, "#f9c3cf");
    grd.addColorStop(1, "#ee93a8");
    g.fillStyle = grd;
    g.beginPath();
    g.moveTo(0, 22);
    g.bezierCurveTo(-24, 8, -22, -20, -7, -22);
    g.quadraticCurveTo(0, -14, 7, -22);
    g.bezierCurveTo(22, -20, 24, 8, 0, 22);
    g.fill();
  });
}

export function softCircleTexture() {
  return glowTexture("rgba(255,255,255,1)", "rgba(255,255,255,0.45)");
}

interface Lantern { g: THREE.Group; phase: number }
interface Cloud { m: THREE.Object3D; speed: number; base: number }

export class World {
  scene = new THREE.Scene();
  sun: THREE.DirectionalLight;
  lanterns: Lantern[] = [];
  clouds: Cloud[] = [];
  petals!: THREE.InstancedMesh;
  petalData: { x: number; y: number; z: number; vy: number; ph: number; rx: number; rz: number; s: number }[] = [];
  water!: THREE.Mesh;
  waterTex!: THREE.Texture;
  distant: THREE.Group[] = [];
  time = 0;

  constructor() {
    const s = this.scene;
    s.fog = new THREE.Fog(0xf4c99c, 70, 230);

    // Sky dome
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: new THREE.Color("#fbe3cf") },
        mid: { value: new THREE.Color("#f8c99a") },
        hor: { value: new THREE.Color("#f2a35e") },
        low: { value: new THREE.Color("#d98a6a") },
        sunDir: { value: new THREE.Vector3(-0.55, 0.2, -0.8).normalize() },
      },
      vertexShader: `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `
        varying vec3 vP; uniform vec3 top; uniform vec3 mid; uniform vec3 hor; uniform vec3 low; uniform vec3 sunDir;
        void main(){
          vec3 d = normalize(vP);
          float h = d.y;
          vec3 c = mix(hor, mid, smoothstep(0.0, 0.22, h));
          c = mix(c, top, smoothstep(0.2, 0.75, h));
          c = mix(low, c, smoothstep(-0.35, 0.0, h));
          float sd = max(dot(d, sunDir), 0.0);
          c += vec3(1.0, 0.82, 0.55) * pow(sd, 18.0) * 0.55;
          c += vec3(1.0, 0.9, 0.7) * pow(sd, 400.0) * 1.2;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(260, 32, 20), skyMat);
    s.add(sky);

    // Lights
    const hemi = new THREE.HemisphereLight(0xffe2c4, 0xb8745a, 0.85);
    s.add(hemi);
    this.sun = new THREE.DirectionalLight(0xffd2a0, 2.6);
    this.sun.position.set(-16, 22, -18);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -20; sc.right = 20; sc.top = 20; sc.bottom = -20; sc.near = 1; sc.far = 80;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.sun.shadow.radius = 4;
    s.add(this.sun);
    const fill = new THREE.DirectionalLight(0xffc2b0, 0.45);
    fill.position.set(14, 8, 16);
    s.add(fill);

    this.buildIsland();
    this.buildCloudSea();
    this.buildPetals();
    this.buildDistant();
  }

  private buildIsland() {
    const s = this.scene;
    const stone = new THREE.MeshStandardMaterial({ map: floorTexture(), roughness: 0.92 });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(ARENA_R, ARENA_R, 0.5, 64), stone);
    floor.position.y = -0.25;
    floor.receiveShadow = true;
    s.add(floor);

    // rim curb
    const curbMat = new THREE.MeshStandardMaterial({ color: 0xc9a77c, roughness: 0.85 });
    const curb = new THREE.Mesh(new THREE.TorusGeometry(ARENA_R - 0.05, 0.28, 8, 80), curbMat);
    curb.rotation.x = Math.PI / 2;
    curb.position.y = 0.05;
    curb.castShadow = true; curb.receiveShadow = true;
    s.add(curb);

    // pond channel ring
    this.waterTex = canvasTex(256, 256, (g) => {
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, 256, 256);
      const R = rng(11);
      for (let i = 0; i < 60; i++) {
        g.strokeStyle = `rgba(255,255,255,${0.2 + R() * 0.5})`;
        g.lineWidth = 1 + R() * 2;
        const y = R() * 256, x = R() * 256, l = 10 + R() * 40;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + l / 2, y - 3, x + l, y); g.stroke();
      }
    });
    this.waterTex.wrapS = this.waterTex.wrapT = THREE.RepeatWrapping;
    this.waterTex.repeat.set(6, 1);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x4fb8b0, roughness: 0.08, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.1,
      transparent: true, opacity: 0.92, emissive: 0x1d6a68, emissiveIntensity: 0.25, map: this.waterTex,
    });
    this.water = new THREE.Mesh(new THREE.RingGeometry(ARENA_R + 0.25, ARENA_R + 2.1, 80), waterMat);
    this.water.rotation.x = -Math.PI / 2;
    this.water.position.y = -0.18;
    s.add(this.water);
    const pondBed = new THREE.Mesh(new THREE.RingGeometry(ARENA_R + 0.2, ARENA_R + 2.2, 80), new THREE.MeshStandardMaterial({ color: 0x2f7f7c, roughness: 0.6 }));
    pondBed.rotation.x = -Math.PI / 2; pondBed.position.y = -0.42;
    s.add(pondBed);

    // outer walkway ring
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(ARENA_R + 3.4, ARENA_R + 3.6, 0.6, 64), new THREE.MeshStandardMaterial({ color: 0xd8b58a, roughness: 0.9, map: rockTexture() }));
    outer.position.y = -0.32;
    outer.receiveShadow = true; outer.castShadow = true;
    s.add(outer);
    const outerTop = new THREE.Mesh(new THREE.RingGeometry(ARENA_R + 2.1, ARENA_R + 3.4, 80), new THREE.MeshStandardMaterial({ color: 0xe0c096, roughness: 0.9 }));
    outerTop.rotation.x = -Math.PI / 2; outerTop.position.y = -0.015;
    outerTop.receiveShadow = true;
    s.add(outerTop);

    // cliff underside: stacked tapering rock layers
    const rock = new THREE.MeshStandardMaterial({ map: rockTexture(), roughness: 1, flatShading: true });
    const layers: [number, number, number, number][] = [
      [ARENA_R + 3.6, ARENA_R + 2.6, 2.2, -1.7],
      [ARENA_R + 2.7, ARENA_R + 1.2, 2.6, -4.0],
      [ARENA_R + 1.3, ARENA_R - 2.5, 3.0, -6.8],
      [ARENA_R - 2.4, ARENA_R - 6.5, 3.2, -9.8],
      [ARENA_R - 6.4, 1.2, 3.4, -13.0],
    ];
    for (const [rt, rb, h, y] of layers) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 11, 1), rock);
      m.position.y = y;
      m.rotation.y = y * 0.3;
      m.castShadow = true;
      s.add(m);
    }
    // hanging roots / vines
    const vineMat = new THREE.MeshStandardMaterial({ color: 0x5f7a3e, roughness: 0.9 });
    const R = rng(21);
    for (let i = 0; i < 14; i++) {
      const a = R() * Math.PI * 2;
      const rr = ARENA_R + 2.2 + R() * 1.0;
      const len = 1.5 + R() * 3.5;
      const v = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.02, len, 4), vineMat);
      v.position.set(Math.cos(a) * rr, -1.2 - len / 2, Math.sin(a) * rr);
      s.add(v);
    }

    // Torii gates
    const toriiAngles = [-Math.PI * 0.5, Math.PI * 0.5 - 0.95, Math.PI * 0.5 + 0.95, -Math.PI * 0.5 - 1.05, -Math.PI * 0.5 + 1.05];
    toriiAngles.forEach((a, i) => {
      const t = this.makeTorii(i === 0 ? 1.3 : 1.0);
      const rr = ARENA_R + 2.75;
      t.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr);
      t.rotation.y = -a + Math.PI / 2;
      s.add(t);
    });

    // Lantern posts
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const l = this.makeLanternPost();
      const rr = ARENA_R + 2.7;
      l.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr);
      s.add(l);
    }

    // Stone lanterns (toro) on the walkway
    for (const a of [0.25, Math.PI - 0.25, Math.PI + 0.6, -0.6]) {
      const t = this.makeToro();
      const rr = ARENA_R + 2.75;
      t.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr);
      s.add(t);
    }

    // Sakura trees
    const trees: [number, number][] = [[Math.PI * 0.5 + 0.48, 1.15], [Math.PI * 0.5 - 0.48, 1.1], [Math.PI + 0.15, 1.25], [-0.15, 1.2], [Math.PI * 0.5 + 1.35, 0.95], [Math.PI * 0.5 - 1.35, 0.95]];
    trees.forEach(([a, sc], i) => {
      const t = this.makeSakura(40 + i);
      const rr = ARENA_R + 2.8;
      t.position.set(Math.cos(a) * rr, 0, Math.sin(a) * rr);
      t.scale.setScalar(sc);
      s.add(t);
    });

    // small rocks & shrubs
    const rockM = new THREE.MeshStandardMaterial({ color: 0x9c8a76, roughness: 1, flatShading: true });
    for (let i = 0; i < 10; i++) {
      const a = R() * Math.PI * 2;
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3 + R() * 0.35, 0), rockM);
      const rr = ARENA_R + 2.4 + R() * 0.7;
      m.position.set(Math.cos(a) * rr, 0.1, Math.sin(a) * rr);
      m.rotation.set(R() * 3, R() * 3, 0);
      m.castShadow = true;
      s.add(m);
    }
  }

  makeTorii(scale = 1) {
    const g = new THREE.Group();
    const red = new THREE.MeshStandardMaterial({ color: 0xc8402f, roughness: 0.6 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2e2422, roughness: 0.7 });
    const H = 5.2, W = 4.6;
    for (const sx of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, H, 12), red);
      p.position.set(sx * W / 2, H / 2, 0);
      p.rotation.z = -sx * 0.025;
      p.castShadow = true;
      g.add(p);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.35, 12), dark);
      base.position.set(sx * W / 2, 0.17, 0);
      g.add(base);
    }
    const nuki = new THREE.Mesh(new THREE.BoxGeometry(W + 0.9, 0.28, 0.3), red);
    nuki.position.y = H - 1.05; nuki.castShadow = true;
    g.add(nuki);
    const shimaki = new THREE.Mesh(new THREE.BoxGeometry(W + 1.9, 0.26, 0.5), red);
    shimaki.position.y = H - 0.2;
    g.add(shimaki);
    const kasagi = new THREE.Mesh(new THREE.BoxGeometry(W + 2.3, 0.34, 0.62), dark);
    kasagi.position.y = H + 0.08;
    kasagi.castShadow = true;
    g.add(kasagi);
    for (const sx of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.62), dark);
      tip.position.set(sx * (W + 2.3) / 2, H + 0.2, 0);
      tip.rotation.z = sx * 0.25;
      g.add(tip);
    }
    const gaku = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.12), new THREE.MeshStandardMaterial({ color: 0xf1dcb0, roughness: 0.8 }));
    gaku.position.set(0, H - 0.62, 0.2);
    g.add(gaku);
    g.scale.setScalar(scale);
    return g;
  }

  makeLanternPost() {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: 0x5a3a2a, roughness: 0.8 });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.4, 8), wood);
    post.position.y = 1.7; post.castShadow = true;
    g.add(post);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.09, 0.09), wood);
    arm.position.set(0, 3.3, 0);
    g.add(arm);
    const swing = new THREE.Group();
    swing.position.set(0.42, 3.26, 0);
    const paper = new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xff9a3c, emissiveIntensity: 1.1, roughness: 0.6 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.62, 14), paper);
    body.position.y = -0.5;
    swing.add(body);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.32, 0.1, 14), wood);
    cap.position.y = -0.15;
    swing.add(cap);
    const bot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.2, 0.1, 14), wood);
    bot.position.y = -0.85;
    swing.add(bot);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 4), wood);
    cord.position.y = -0.06;
    swing.add(cord);
    for (let k = 0; k < 3; k++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.305, 0.012, 4, 16), new THREE.MeshStandardMaterial({ color: 0xb8402c }));
      rib.rotation.x = Math.PI / 2;
      rib.position.y = -0.32 - k * 0.18;
      swing.add(rib);
    }
    g.add(swing);
    this.lanterns.push({ g: swing, phase: Math.random() * 6 });
    return g;
  }

  makeToro() {
    const g = new THREE.Group();
    const st = new THREE.MeshStandardMaterial({ color: 0xb9ab98, roughness: 0.95, flatShading: true });
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.25, 6), st);
    base.position.y = 0.12; g.add(base);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.9, 6), st);
    stem.position.y = 0.7; g.add(stem);
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.3, 0.18, 6), st);
    plat.position.y = 1.22; g.add(plat);
    const box = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.42, 6), new THREE.MeshStandardMaterial({ color: 0xffd49a, emissive: 0xffa04a, emissiveIntensity: 0.9 }));
    box.position.y = 1.52; g.add(box);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.42, 6), st);
    roof.position.y = 1.93; g.add(roof);
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), st);
    top.position.y = 2.2; g.add(top);
    g.traverse((o) => { o.castShadow = true; });
    return g;
  }

  makeSakura(seed: number) {
    const g = new THREE.Group();
    const R = rng(seed);
    const bark = new THREE.MeshStandardMaterial({ color: 0x5b3b30, roughness: 0.95, flatShading: true });
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 3.2, 7), bark);
    trunk.position.y = 1.6;
    trunk.rotation.z = (R() - 0.5) * 0.2;
    trunk.castShadow = true;
    g.add(trunk);
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.13, 1.8, 6), bark);
      const a = (i / 4) * Math.PI * 2 + R();
      b.position.set(Math.cos(a) * 0.6, 3.3, Math.sin(a) * 0.6);
      b.rotation.z = Math.cos(a) * 0.7;
      b.rotation.x = -Math.sin(a) * 0.7;
      b.castShadow = true;
      g.add(b);
    }
    const cols = [0xf7b9c8, 0xf4a6ba, 0xfbd0da, 0xefa0b6, 0xfcc9d4];
    const puffGeo = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 11; i++) {
      const m = new THREE.MeshStandardMaterial({ color: cols[i % cols.length], roughness: 0.95, flatShading: true });
      const p = new THREE.Mesh(puffGeo, m);
      const a = R() * Math.PI * 2, rr = R() * 1.5;
      p.position.set(Math.cos(a) * rr, 4.0 + R() * 1.3 - rr * 0.2, Math.sin(a) * rr);
      const sc = 0.9 + R() * 0.7;
      p.scale.set(sc * 1.15, sc * 0.75, sc * 1.15);
      p.rotation.set(R() * 3, R() * 3, R() * 3);
      p.castShadow = true;
      g.add(p);
    }
    return g;
  }

  private buildCloudSea() {
    const R = rng(99);
    const puff = new THREE.SphereGeometry(1, 10, 8);
    const matA = new THREE.MeshStandardMaterial({ color: 0xfff1e2, roughness: 1, flatShading: true });
    const matB = new THREE.MeshStandardMaterial({ color: 0xf6d3bd, roughness: 1, flatShading: true });
    const matC = new THREE.MeshStandardMaterial({ color: 0xf2bfa6, roughness: 1, flatShading: true });
    const mats = [matA, matB, matC];
    for (let i = 0; i < 70; i++) {
      const grp = new THREE.Group();
      const n = 3 + Math.floor(R() * 4);
      for (let k = 0; k < n; k++) {
        const m = new THREE.Mesh(puff, mats[Math.floor(R() * 3)]);
        const sc = 2.5 + R() * 4;
        m.scale.set(sc * 1.4, sc * 0.55, sc);
        m.position.set((k - n / 2) * sc * 0.9, R() * 0.8, (R() - 0.5) * 3);
        grp.add(m);
      }
      const a = R() * Math.PI * 2;
      const rr = 22 + R() * 120;
      grp.position.set(Math.cos(a) * rr, -17 - R() * 9, Math.sin(a) * rr);
      this.scene.add(grp);
      this.clouds.push({ m: grp, speed: 0.15 + R() * 0.3, base: grp.position.x });
    }
    // cloud plane far below for density
    const seaTex = canvasTex(512, 512, (g) => {
      g.fillStyle = "#f3c9ad"; g.fillRect(0, 0, 512, 512);
      const RR = rng(5);
      for (let i = 0; i < 400; i++) {
        const x = RR() * 512, y = RR() * 512, r = 20 + RR() * 60;
        const grd = g.createRadialGradient(x, y, 0, x, y, r);
        grd.addColorStop(0, RR() < 0.5 ? "rgba(255,244,232,0.55)" : "rgba(226,160,130,0.35)");
        grd.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
    });
    seaTex.wrapS = seaTex.wrapT = THREE.RepeatWrapping;
    seaTex.repeat.set(6, 6);
    const sea = new THREE.Mesh(new THREE.CircleGeometry(250, 48), new THREE.MeshBasicMaterial({ map: seaTex, fog: true }));
    sea.rotation.x = -Math.PI / 2;
    sea.position.y = -26;
    this.scene.add(sea);
  }

  private buildDistant() {
    const R = rng(55);
    const rock = new THREE.MeshStandardMaterial({ color: 0xc98a64, roughness: 1, flatShading: true });
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group();
      const top = new THREE.Mesh(new THREE.CylinderGeometry(5 + R() * 3, 4, 1, 8), new THREE.MeshStandardMaterial({ color: 0x7f9a55, roughness: 1, flatShading: true }));
      g.add(top);
      const under = new THREE.Mesh(new THREE.ConeGeometry(4.5 + R() * 2, 7 + R() * 4, 7), rock);
      under.rotation.x = Math.PI;
      under.position.y = -4;
      g.add(under);
      if (i % 2 === 0) {
        const t = this.makeTorii(0.6);
        t.position.y = 0.5;
        g.add(t);
      } else {
        const tr = this.makeSakura(70 + i);
        tr.position.y = 0.4; tr.scale.setScalar(0.9);
        g.add(tr);
      }
      const a = -Math.PI * 0.15 - i * 0.55 + R() * 0.2;
      const rr = 55 + R() * 45;
      g.position.set(Math.cos(a) * rr * (i % 2 ? 1 : -1) * 0.9 - 10 + i * 6, -4 - R() * 8 + (i % 3) * 3, -Math.abs(Math.sin(a)) * rr - 20);
      this.scene.add(g);
      this.distant.push(g);
    }
  }

  private buildPetals() {
    const N = 260;
    const geo = new THREE.PlaneGeometry(0.22, 0.22);
    const mat = new THREE.MeshStandardMaterial({ map: petalTexture(), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.8 });
    this.petals = new THREE.InstancedMesh(geo, mat, N);
    this.petals.frustumCulled = false;
    const R = rng(8);
    for (let i = 0; i < N; i++) {
      this.petalData.push({
        x: (R() - 0.5) * 40, y: R() * 16, z: (R() - 0.5) * 40,
        vy: 0.5 + R() * 0.6, ph: R() * 6.28, rx: R() * 6, rz: R() * 6, s: 0.7 + R() * 0.7,
      });
    }
    this.scene.add(this.petals);
  }

  update(dt: number) {
    this.time += dt;
    const t = this.time;
    for (const l of this.lanterns) {
      l.g.rotation.z = Math.sin(t * 1.3 + l.phase) * 0.09;
      l.g.rotation.x = Math.cos(t * 1.1 + l.phase) * 0.06;
    }
    for (const c of this.clouds) {
      c.m.position.x += c.speed * dt;
      if (c.m.position.x > 150) c.m.position.x = -150;
    }
    this.distant.forEach((d, i) => { d.position.y += Math.sin(t * 0.4 + i) * 0.002; });
    this.waterTex.offset.x += dt * 0.015;
    this.waterTex.offset.y = Math.sin(t * 0.3) * 0.02;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    for (let i = 0; i < this.petalData.length; i++) {
      const d = this.petalData[i];
      d.y -= d.vy * dt;
      d.x += (0.9 + Math.sin(t * 0.7 + d.ph) * 0.6) * dt;
      d.z += Math.cos(t * 0.9 + d.ph) * 0.5 * dt;
      d.rx += dt * 1.5; d.rz += dt * 1.1;
      if (d.y < -14) { d.y = 16; d.x = (Math.random() - 0.5) * 40; }
      if (d.x > 20) d.x = -20;
      p.set(d.x + Math.sin(t + d.ph) * 0.4, d.y, d.z);
      e.set(d.rx, d.ph, d.rz);
      q.setFromEuler(e);
      sc.setScalar(d.s);
      m.compose(p, q, sc);
      this.petals.setMatrixAt(i, m);
    }
    this.petals.instanceMatrix.needsUpdate = true;
  }
}
