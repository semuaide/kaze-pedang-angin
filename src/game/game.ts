import * as THREE from "three";
import { World, ARENA_R, petalTexture, softCircleTexture } from "./world";
import { makeHero, makeOni, makeLentera, makeGolem, makeBoss, HeroModel, EnemyModel, EnemyKind } from "./models";
import { sfx } from "./audio";
import { AdaptiveState, liveMul } from "./adaptive";

export type Mode = "senja" | "badai" | "ujian";
export type Phase = "title" | "play" | "paused" | "won" | "lost";

export interface HudState {
  hp: number; maxHp: number; wave: number; waves: number; combo: number; best: number;
  kills: number; bossHp: number | null; bossMax: number; time: number; shield: number; phase: Phase;
}

export interface GameEvents {
  hud: (h: HudState) => void;
  toast: (title: string, sub: string) => void;
  banner: (text: string, sub?: string) => void;
  end: (won: boolean, stats: { kills: number; best: number; time: number; hp: number; wave: number; waves: number; hits: number }) => void;
}

interface Enemy {
  kind: EnemyKind; m: EnemyModel; x: number; z: number; hp: number; max: number; r: number;
  vx: number; vz: number; t: number; cd: number; state: number; dead: boolean; spawn: number;
  flash: number; hopY: number; kx: number; kz: number; hitLock: number; windup: number;
}
interface Orb { m: THREE.Mesh; x: number; z: number; vx: number; vz: number; life: number }
interface Ring { m: THREE.Mesh; r: number; speed: number; hit: boolean; warn: number }
interface Particle { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; s: number; rot: number; kind: number }
interface FloatText { el: HTMLDivElement; x: number; y: number; z: number; life: number; vy: number }
interface Upgrades { range: number; wave: number; shield: number; storm: number; heal: number }

const UPGRADES = [
  { key: "range", name: "Jarak Tebas +", sub: "Jangkauan luncuran lebih panjang" },
  { key: "wave", name: "Gelombang Angin", sub: "Tebasan melepaskan gelombang angin" },
  { key: "shield", name: "Perisai Kelopak", sub: "Menahan satu serangan" },
  { key: "storm", name: "Badai Sakura", sub: "Kombo besar memicu badai kelopak" },
  { key: "heal", name: "Embun Kuil", sub: "Pulihkan 1 hati" },
] as const;

const MODE_CFG: Record<Mode, { speed: number; bossWave: number; hpMul: number }> = {
  senja: { speed: 1, bossWave: 5, hpMul: 1 },
  badai: { speed: 1.35, bossWave: 5, hpMul: 0.9 },
  ujian: { speed: 1.15, bossWave: 3, hpMul: 1 },
};

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class KazeGame {
  renderer: THREE.WebGLRenderer;
  world = new World();
  camera: THREE.PerspectiveCamera;
  hero: HeroModel;
  events: GameEvents;
  overlay: HTMLDivElement;

  phase: Phase = "title";
  mode: Mode = "senja";
  enemies: Enemy[] = [];
  orbs: Orb[] = [];
  rings: Ring[] = [];
  parts: Particle[] = [];
  texts: FloatText[] = [];

  px = 0; pz = 3.5; face = Math.PI;
  hp = 5; maxHp = 5;
  wave = 0; waves = 5;
  combo = 0; best = 0; kills = 0; xp = 0; level = 0;
  runTime = 0;
  ups: Upgrades = { range: 0, wave: 0, shield: 0, storm: 0, heal: 0 };
  shieldHits = 0;
  invuln = 0;
  adapt: AdaptiveState | null = null;
  flow = 0;
  hitsTaken = 0;
  liveUpShown = false;
  liveDownShown = false;
  get ch() { return this.adapt ? liveMul(this.adapt, this.flow) : 1; }

  // aiming
  aiming = false;
  aimId = -1;
  aimStart = new THREE.Vector2();
  aimCur = new THREE.Vector2();
  aimDir = new THREE.Vector2(0, -1);
  aimLen = 0;
  timeScale = 1;
  targetScale = 1;

  // dashing
  dashing = false;
  dashFrom = new THREE.Vector2();
  dashTo = new THREE.Vector2();
  dashT = 0; dashDur = 0.16;
  dashHits = 0;
  dashHitSet = new Set<Enemy>();
  hitStop = 0;
  dashQueueWind = false;

  shake = 0; shakeDir = new THREE.Vector2();
  trail: { x: number; z: number; t: number }[] = [];
  trailMesh: THREE.Mesh;
  aimLine: THREE.Mesh;
  aimDots: THREE.InstancedMesh;
  reticle: THREE.Group;
  slashArc: THREE.Mesh;
  slashArcT = 0;
  shieldMesh: THREE.Mesh;
  petalBurst!: THREE.InstancedMesh;
  sparkMesh!: THREE.InstancedMesh;
  scarfPts: THREE.Vector3[] = [];
  shadowBlob: THREE.Mesh;

  camTarget = new THREE.Vector3();
  titleAngle = 0;
  hudT = 0;
  waveDelay = 0;
  bossRef: Enemy | null = null;
  frozen = false;
  slowmoFlash = 0;
  vignette: HTMLDivElement;

  constructor(canvas: HTMLCanvasElement, overlay: HTMLDivElement, vignette: HTMLDivElement, events: GameEvents) {
    this.events = events;
    this.overlay = overlay;
    this.vignette = vignette;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 600);
    this.hero = makeHero();
    this.world.scene.add(this.hero.root);
    for (const s of this.hero.scarf) this.world.scene.add(s);
    for (let i = 0; i < 10; i++) this.scarfPts.push(new THREE.Vector3(0, 1.45, 3.5 + i * 0.18));

    // blob shadow under hero
    this.shadowBlob = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), new THREE.MeshBasicMaterial({ color: 0x5a2a1a, transparent: true, opacity: 0.22, depthWrite: false }));
    this.shadowBlob.rotation.x = -Math.PI / 2;
    this.shadowBlob.position.y = 0.012;
    this.world.scene.add(this.shadowBlob);

    // trail ribbon
    this.trailMesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({
      color: 0xffffff, vertexColors: true, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false,
    }));
    this.trailMesh.frustumCulled = false;
    this.world.scene.add(this.trailMesh);

    // aim line
    this.aimLine = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
      color: 0xffd36a, transparent: true, opacity: 0.0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.aimLine.rotation.x = -Math.PI / 2;
    this.aimLine.frustumCulled = false;
    this.world.scene.add(this.aimLine);
    this.aimDots = new THREE.InstancedMesh(new THREE.CircleGeometry(0.11, 12), new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.95, depthWrite: false }), 24);
    this.aimDots.frustumCulled = false;
    this.aimDots.count = 0;
    this.world.scene.add(this.aimDots);

    this.reticle = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.78, 40), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    this.reticle.add(ring);
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.0, 40), new THREE.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false }));
    ring2.rotation.x = -Math.PI / 2;
    this.reticle.add(ring2);
    for (let i = 0; i < 4; i++) {
      const tick = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.3), new THREE.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
      const a = (i / 4) * Math.PI * 2;
      tick.rotation.x = -Math.PI / 2;
      tick.rotation.z = -a;
      tick.position.set(Math.cos(a) * 1.15, 0, Math.sin(a) * 1.15);
      this.reticle.add(tick);
    }
    this.reticle.position.y = 0.04;
    this.reticle.visible = false;
    this.world.scene.add(this.reticle);

    this.slashArc = new THREE.Mesh(new THREE.RingGeometry(1.2, 2.3, 32, 1, -0.9, 1.8), new THREE.MeshBasicMaterial({
      color: 0xfff4cc, transparent: true, opacity: 0, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.slashArc.rotation.x = -Math.PI / 2;
    this.slashArc.position.y = 0.9;
    this.world.scene.add(this.slashArc);

    this.shieldMesh = new THREE.Mesh(new THREE.SphereGeometry(1.05, 20, 14), new THREE.MeshBasicMaterial({
      color: 0xffc2d1, transparent: true, opacity: 0.22, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.shieldMesh.position.y = 1;
    this.shieldMesh.visible = false;
    this.hero.root.add(this.shieldMesh);

    // particles
    const petalGeo = new THREE.PlaneGeometry(0.36, 0.36);
    this.petalBurst = new THREE.InstancedMesh(petalGeo, new THREE.MeshBasicMaterial({ map: petalTexture(), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }), 400);
    this.petalBurst.frustumCulled = false;
    this.petalBurst.count = 0;
    this.world.scene.add(this.petalBurst);
    this.sparkMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshBasicMaterial({ map: softCircleTexture(), color: 0xffe08a, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 300);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.count = 0;
    this.world.scene.add(this.sparkMesh);

    this.bindInput(canvas);
    this.resize();
    window.addEventListener("resize", () => this.resize());
    this.toTitle();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.8 ? 44 : 38;
    this.camera.updateProjectionMatrix();
  }

  // ---------------- input ----------------
  private bindInput(canvas: HTMLCanvasElement) {
    const down = (e: PointerEvent) => {
      sfx.unlock();
      if (this.phase !== "play" || this.dashing || this.aiming) return;
      if ((e.target as HTMLElement).closest("button")) return;
      this.aiming = true;
      this.aimId = e.pointerId;
      this.aimStart.set(e.clientX, e.clientY);
      this.aimCur.copy(this.aimStart);
      this.targetScale = 0.22;
      sfx.aim();
      this.updateAim();
    };
    const move = (e: PointerEvent) => {
      if (!this.aiming || e.pointerId !== this.aimId) return;
      this.aimCur.set(e.clientX, e.clientY);
      this.updateAim();
    };
    const up = (e: PointerEvent) => {
      if (!this.aiming || e.pointerId !== this.aimId) return;
      this.aimCur.set(e.clientX, e.clientY);
      this.updateAim();
      this.aiming = false;
      this.targetScale = 1;
      this.hideAim();
      if (this.aimLen > 1.2) this.startDash();
    };
    const cancel = (e: PointerEvent) => {
      if (!this.aiming || e.pointerId !== this.aimId) return;
      this.aiming = false; this.targetScale = 1; this.hideAim();
    };
    window.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    canvas.style.touchAction = "none";
  }

  get maxRange() { return 7.5 + this.ups.range * 1.6; }

  /** Convert screen drag to ground-plane direction using camera basis. */
  private updateAim() {
    const dx = this.aimCur.x - this.aimStart.x;
    const dy = this.aimCur.y - this.aimStart.y;
    const len = Math.hypot(dx, dy);
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    fwd.y = 0; fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0));
    // screen up = forward
    const wx = right.x * dx - fwd.x * dy;
    const wz = right.z * dx - fwd.z * dy;
    const wl = Math.hypot(wx, wz) || 1;
    if (len > 6) this.aimDir.set(wx / wl, wz / wl);
    const minDim = Math.min(window.innerWidth, window.innerHeight);
    this.aimLen = clamp((len / (minDim * 0.42)) * this.maxRange, 0, this.maxRange);
    if (len <= 6) this.aimLen = 0;
  }

  private aimEnd() {
    let ex = this.px + this.aimDir.x * this.aimLen;
    let ez = this.pz + this.aimDir.y * this.aimLen;
    const d = Math.hypot(ex, ez);
    if (d > ARENA_R - 0.8) { ex *= (ARENA_R - 0.8) / d; ez *= (ARENA_R - 0.8) / d; }
    return { ex, ez };
  }

  private hideAim() {
    this.aimLine.visible = false;
    this.aimDots.count = 0;
    this.reticle.visible = false;
  }

  private drawAim() {
    if (!this.aiming || this.aimLen < 0.3) { this.hideAim(); return; }
    const { ex, ez } = this.aimEnd();
    const dx = ex - this.px, dz = ez - this.pz;
    const L = Math.hypot(dx, dz);
    this.aimLine.visible = true;
    const mat = this.aimLine.material as THREE.MeshBasicMaterial;
    mat.opacity = 0.55 + Math.sin(this.world.time * 8) * 0.12;
    this.aimLine.geometry.dispose();
    this.aimLine.geometry = new THREE.PlaneGeometry(0.22, L);
    this.aimLine.position.set(this.px + dx / 2, 0.05, this.pz + dz / 2);
    this.aimLine.rotation.set(-Math.PI / 2, 0, Math.atan2(dx, dz));
    // dots along the line, highlight enemies near path
    const n = Math.min(24, Math.floor(L / 0.55));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const s = 0.7 + 0.5 * t;
      m.compose(new THREE.Vector3(this.px + dx * t, 0.07, this.pz + dz * t), q, new THREE.Vector3(s, s, s));
      this.aimDots.setMatrixAt(i, m);
    }
    this.aimDots.count = n;
    this.aimDots.instanceMatrix.needsUpdate = true;
    this.reticle.visible = true;
    this.reticle.position.set(ex, 0.04, ez);
    this.reticle.rotation.y += 0.01;
  }

  // ---------------- flow ----------------
  toTitle() {
    this.phase = "title";
    this.clearEntities();
    this.px = 0; this.pz = 2.5;
    this.hero.root.visible = true;
    this.hero.root.scale.setScalar(1.3);
    for (const s of this.hero.scarf) s.visible = true;
    // decorative enemies for the title diorama
    this.spawnEnemy("oni", -5.2, -1.2);
    this.spawnEnemy("lentera", 5.4, -2.6);
    this.spawnEnemy("golem", 4.2, -7.2);
    this.spawnEnemy("oni", -3.4, -6.2);
    this.spawnEnemy("oni", 1.6, -4.6);
    for (const e of this.enemies) e.spawn = 1;
    this.emitHud();
  }

  start(mode: Mode) {
    this.mode = mode;
    this.clearEntities();
    this.phase = "play";
    this.px = 0; this.pz = 3; this.face = Math.PI;
    this.hp = this.maxHp = 5;
    this.wave = 0; this.waves = MODE_CFG[mode].bossWave;
    this.combo = 0; this.best = 0; this.kills = 0; this.xp = 0; this.level = 0;
    this.runTime = 0;
    this.ups = { range: 0, wave: 0, shield: 0, storm: 0, heal: 0 };
    this.shieldHits = 0; this.invuln = 0; this.hitsTaken = 0; this.flow = 0; this.liveUpShown = false; this.liveDownShown = false;
    this.dashing = false; this.aiming = false; this.targetScale = 1; this.timeScale = 1;
    this.trail = [];
    this.scarfPts.forEach((p, i) => p.set(this.px, 1.45, this.pz + i * 0.18));
    this.nextWave();
    this.emitHud();
  }

  pause() { if (this.phase === "play") { this.phase = "paused"; this.aiming = false; this.targetScale = 1; this.hideAim(); this.emitHud(); } }
  resume() { if (this.phase === "paused") { this.phase = "play"; this.emitHud(); } }

  private clearEntities() {
    for (const e of this.enemies) this.world.scene.remove(e.m.root);
    for (const o of this.orbs) this.world.scene.remove(o.m);
    for (const r of this.rings) this.world.scene.remove(r.m);
    for (const t of this.texts) t.el.remove();
    this.enemies = []; this.orbs = []; this.rings = []; this.texts = []; this.parts = [];
    this.bossRef = null;
  }

  private nextWave() {
    this.wave++;
    const cfg = MODE_CFG[this.mode];
    const w = this.wave;
    sfx.wave();
    if (w >= this.waves) {
      this.events.banner("PENJAGA KUIL", "Bos terakhir — hindari cincin gelombang kejut!");
      const b = this.spawnEnemy("boss", 0, -7);
      b.hp = b.max = Math.round(46 * cfg.hpMul * this.ch);
      this.bossRef = b;
      const adds = this.mode === "ujian" ? 3 : 2;
      for (let i = 0; i < adds; i++) this.spawnEnemy(i % 2 ? "lentera" : "oni", (i - 1) * 6, -2 + i);
    } else {
      this.events.banner(`GELOMBANG ${w}`, w === 1 ? "Tarik & lepas untuk melesat menebas" : undefined);
      const count = Math.max(3, Math.round((3 + w * 2) * (0.8 + 0.2 * this.ch)) + (this.ch > 1.15 ? 1 : 0));
      for (let i = 0; i < count; i++) {
        let kind: EnemyKind = "oni";
        if (w >= 2 && i % 3 === 2) kind = "lentera";
        if (w >= 3 && i % 4 === 3) kind = "golem";
        if (w >= 4 && i % 5 === 4) kind = "golem";
        const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
        const rr = 6 + Math.random() * 4.5;
        let x = this.px + Math.cos(a) * rr, z = this.pz + Math.sin(a) * rr;
        const d = Math.hypot(x, z);
        if (d > ARENA_R - 1.5) { x *= (ARENA_R - 1.5) / d; z *= (ARENA_R - 1.5) / d; }
        const e = this.spawnEnemy(kind, x, z);
        if (kind === "golem") e.hp = e.max = Math.round(3 * cfg.hpMul) || 3;
      }
    }
    this.emitHud();
  }

  spawnEnemy(kind: EnemyKind, x: number, z: number) {
    const m = kind === "oni" ? makeOni() : kind === "lentera" ? makeLentera() : kind === "golem" ? makeGolem() : makeBoss();
    m.root.position.set(x, 0, z);
    m.root.scale.setScalar(0.01);
    this.world.scene.add(m.root);
    const hp = kind === "oni" ? 1 : kind === "lentera" ? 1 : kind === "golem" ? 3 : 46;
    const e: Enemy = { kind, m, x, z, hp, max: hp, r: m.radius, vx: 0, vz: 0, t: Math.random() * 6, cd: 1.5 + Math.random() * 2, state: 0, dead: false, spawn: 0, flash: 0, hopY: 0, kx: 0, kz: 0, hitLock: 0, windup: 0 };
    this.enemies.push(e);
    return e;
  }

  // ---------------- dash ----------------
  startDash() {
    const { ex, ez } = this.aimEnd();
    this.dashing = true;
    this.dashFrom.set(this.px, this.pz);
    this.dashTo.set(ex, ez);
    const L = Math.hypot(ex - this.px, ez - this.pz);
    this.dashDur = 0.11 + L * 0.012;
    this.dashT = 0;
    this.dashHits = 0;
    this.dashHitSet.clear();
    this.face = Math.atan2(ex - this.px, ez - this.pz);
    sfx.dash(1);
    this.trail.push({ x: this.px, z: this.pz, t: 0 });
  }

  private dashWidth() { return 1.15 + this.ups.wave * 0.25; }

  private updateDash(dt: number) {
    this.dashT += dt / this.dashDur;
    const t = clamp(this.dashT, 0, 1);
    const e = 1 - Math.pow(1 - t, 2.2);
    const nx = lerp(this.dashFrom.x, this.dashTo.x, e);
    const nz = lerp(this.dashFrom.y, this.dashTo.y, e);
    // segment from previous pos to new pos
    const ax = this.px, az = this.pz;
    this.px = nx; this.pz = nz;
    this.trail.push({ x: nx, z: nz, t: 0 });
    const w = this.dashWidth();
    for (const en of this.enemies) {
      if (en.dead || this.dashHitSet.has(en) || en.spawn < 0.6) continue;
      const d = segDist(en.x, en.z, ax, az, nx, nz);
      if (d < w + en.r * 0.8) {
        this.dashHitSet.add(en);
        this.damageEnemy(en, en.kind === "boss" ? 3 : en.kind === "golem" ? 2 : 1, true);
      }
    }
    // destroy orbs in path
    for (const o of this.orbs) {
      if (segDist(o.x, o.z, ax, az, nx, nz) < w + 0.3) { o.life = 0; this.burst(o.x, 1, o.z, 6, 1); }
    }
    if (t >= 1) this.endDash();
  }

  private endDash() {
    this.dashing = false;
    const hits = this.dashHits;
    if (hits > 0) {
      this.combo += hits;
      this.best = Math.max(this.best, this.combo);
      const label = hits >= 5 ? "ANGIN SAKTI!" : hits >= 3 ? `TEBAS x${hits}!` : hits === 2 ? "TEBAS x2!" : "TEBAS!";
      this.floatText(label, this.px, 2.6, this.pz, hits >= 3 ? "big" : "");
      if (hits >= 2) { this.hitStop = 0.04 + Math.min(hits, 5) * 0.006; sfx.taiko(0.55 + hits * 0.1); }
      this.shake = 0.18 + hits * 0.05;
      this.shakeDir.set(this.dashTo.x - this.dashFrom.x, this.dashTo.y - this.dashFrom.y).normalize();
      this.slashArcT = 0.28;
      this.slashArc.position.set(this.px, 0.9, this.pz);
      this.slashArc.rotation.z = -this.face + Math.PI;
      if (this.ups.storm > 0 && hits >= 3) this.sakuraStorm();
      this.checkUpgrades();
    } else {
      this.combo = 0;
    }
    if (this.ups.wave > 0) this.windWave();
    this.emitHud();
  }

  private damageEnemy(en: Enemy, dmg: number, fromDash: boolean) {
    if (en.dead) return;
    en.hp -= dmg;
    en.flash = 1;
    sfx.hit();
    const dx = en.x - this.px, dz = en.z - this.pz;
    const dl = Math.hypot(dx, dz) || 1;
    if (en.kind !== "boss") { en.kx += (dx / dl) * 3; en.kz += (dz / dl) * 3; }
    this.burst(en.x, en.kind === "boss" ? 2.6 : 0.9, en.z, 10, 0);
    this.burst(en.x, en.kind === "boss" ? 2.6 : 0.9, en.z, 6, 1);
    if (fromDash) {
      this.dashHits++;
      sfx.chime(this.combo + this.dashHits - 1);
    }
    if (en.hp <= 0) this.killEnemy(en);
  }

  private killEnemy(en: Enemy) {
    en.dead = true;
    this.kills++;
    this.xp += en.kind === "golem" ? 2 : en.kind === "boss" ? 8 : 1;
    this.burst(en.x, 0.9, en.z, en.kind === "boss" ? 80 : 18, 0);
    this.burst(en.x, 0.9, en.z, en.kind === "boss" ? 40 : 8, 1);
    if (en.kind === "boss") {
      sfx.taiko(1);
      this.shake = 0.6;
    }
    this.world.scene.remove(en.m.root);
  }

  private windWave() {
    const R = 2.6 + this.ups.wave * 0.6;
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.9, 40), new THREE.MeshBasicMaterial({ color: 0xd8f4ff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(this.px, 0.08, this.pz);
    this.world.scene.add(ring);
    const start = performance.now();
    const anim = () => {
      const t = (performance.now() - start) / 450;
      if (t >= 1) { this.world.scene.remove(ring); ring.geometry.dispose(); return; }
      const s = 1 + t * R;
      ring.scale.setScalar(s);
      (ring.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - t);
      requestAnimationFrame(anim);
    };
    anim();
    for (const en of this.enemies) {
      if (en.dead || en.spawn < 0.6) continue;
      if (Math.hypot(en.x - this.px, en.z - this.pz) < R + en.r) this.damageEnemy(en, 1, false);
    }
  }

  private sakuraStorm() {
    this.floatText("BADAI SAKURA!", this.px, 3.4, this.pz, "big");
    for (const en of this.enemies) {
      if (en.dead || en.spawn < 0.6) continue;
      if (Math.hypot(en.x - this.px, en.z - this.pz) < 5.5 + this.ups.storm) {
        this.burst(en.x, 1, en.z, 14, 0);
        this.damageEnemy(en, 1, false);
      }
    }
  }

  private checkUpgrades() {
    const need = 5 + this.level * 4;
    if (this.xp >= need) {
      this.xp -= need;
      const order = ["range", "shield", "wave", "storm", "range", "heal", "wave", "shield"] as const;
      const key = order[this.level % order.length];
      this.level++;
      const u = UPGRADES.find((x) => x.key === key)!;
      if (key === "shield") { this.ups.shield++; this.shieldHits = Math.min(2, this.shieldHits + 1); }
      else if (key === "heal") { this.hp = Math.min(this.maxHp, this.hp + 1); }
      else this.ups[key]++;
      this.events.toast(u.name, u.sub);
      sfx.upgrade();
    }
  }

  hurtPlayer(dmg: number) {
    if (this.invuln > 0 || this.phase !== "play") return;
    if (this.dashing) return; // i-frames during dash
    if (this.shieldHits > 0) {
      this.shieldHits--;
      this.invuln = 0.8;
      this.burst(this.px, 1, this.pz, 20, 0);
      this.floatText("PERISAI!", this.px, 2.6, this.pz, "");
      sfx.chime(6);
      this.emitHud();
      return;
    }
    this.hp -= dmg;
    this.hitsTaken++;
    this.invuln = 1.1;
    this.combo = 0;
    this.shake = 0.35;
    sfx.hurt();
    this.vignette.classList.remove("hurt");
    void this.vignette.offsetWidth;
    this.vignette.classList.add("hurt");
    if (this.hp <= 0) {
      this.hp = 0;
      this.phase = "lost";
      sfx.defeat();
      this.events.end(false, this.runStats());
    }
    this.emitHud();
  }

  // ---------------- enemies ----------------
  private updateEnemies(dt: number) {
    const cfg = MODE_CFG[this.mode];
    const sp = cfg.speed * (0.82 + 0.18 * this.ch);
    this.updateFlow(dt);
    for (const en of this.enemies) {
      if (en.dead) continue;
      en.t += dt;
      if (en.spawn < 1) {
        en.spawn = Math.min(1, en.spawn + dt * 2.2);
        const s = easeOutBack(en.spawn);
        en.m.root.scale.setScalar(Math.max(0.01, s));
      }
      en.flash = Math.max(0, en.flash - dt * 5);
      for (const fm of en.m.flash) {
        fm.emissive.setRGB(en.flash, en.flash * 0.9, en.flash * 0.7);
        if (en.flash > 0) fm.emissiveIntensity = 1; else if (!fm.userData.keepEm) { fm.emissiveIntensity = fm.userData.ei ?? fm.emissiveIntensity; }
      }
      // knockback decay
      en.x += en.kx * dt; en.z += en.kz * dt;
      en.kx *= Math.exp(-dt * 8); en.kz *= Math.exp(-dt * 8);
      const dx = this.px - en.x, dz = this.pz - en.z;
      const dist = Math.hypot(dx, dz) || 1;
      const active = en.spawn >= 1 && this.phase === "play";
      if (active) {
        if (en.kind === "oni") {
          const hop = Math.max(0, Math.sin(en.t * 5 * sp));
          en.hopY = hop * 0.45;
          if (hop > 0.2) { en.x += (dx / dist) * 2.3 * sp * dt; en.z += (dz / dist) * 2.3 * sp * dt; }
          if (dist < en.r + 0.55) this.hurtPlayer(1);
        } else if (en.kind === "lentera") {
          const want = 6.5;
          const mv = dist > want + 0.5 ? 1.2 : dist < want - 1 ? -1.0 : 0;
          en.x += (dx / dist) * mv * sp * dt + Math.cos(en.t * 0.8) * 0.4 * dt;
          en.z += (dz / dist) * mv * sp * dt;
          en.cd -= dt * sp;
          if (en.cd < 0.9 && en.windup <= 0 && en.state === 0) { en.state = 1; en.windup = 0.9; en.m.body.userData.tx = this.px; en.m.body.userData.tz = this.pz; }
          if (en.state === 1) {
            en.windup -= dt * sp;
            if (en.windup <= 0) {
              en.state = 0; en.cd = 3.2 + Math.random();
              const tx = en.m.body.userData.tx as number, tz = en.m.body.userData.tz as number;
              const ox = tx - en.x, oz = tz - en.z, ol = Math.hypot(ox, oz) || 1;
              this.spawnOrb(en.x, en.z, (ox / ol) * 3.6 * sp, (oz / ol) * 3.6 * sp);
            }
          }
        } else if (en.kind === "golem") {
          en.cd -= dt * sp;
          if (en.state === 0) {
            en.x += (dx / dist) * 1.0 * sp * dt; en.z += (dz / dist) * 1.0 * sp * dt;
            if (en.cd <= 0 && dist < 7) { en.state = 1; en.windup = 0.8; }
          } else if (en.state === 1) {
            en.windup -= dt;
            if (en.windup <= 0) { en.state = 2; en.windup = 0.55; en.vx = dx / dist; en.vz = dz / dist; }
          } else {
            en.windup -= dt;
            en.x += en.vx * 7 * dt; en.z += en.vz * 7 * dt;
            if (en.windup <= 0) { en.state = 0; en.cd = 3.5; }
          }
          if (dist < en.r + 0.5) this.hurtPlayer(1);
        } else if (en.kind === "boss") {
          en.x += (dx / dist) * 0.55 * sp * dt; en.z += (dz / dist) * 0.55 * sp * dt;
          en.cd -= dt * sp;
          if (en.cd <= 0 && en.state === 0) { en.state = 1; en.windup = 1.1; }
          if (en.state === 1) {
            en.windup -= dt;
            if (en.windup <= 0) {
              en.state = 0; en.cd = 3.6;
              this.spawnRing(en.x, en.z);
              sfx.taiko(0.8);
              if (en.hp < en.max * 0.5) window.setTimeout(() => { if (!en.dead && this.phase === "play") this.spawnRing(en.x, en.z); }, 700);
            }
          }
          if (dist < en.r + 0.5) this.hurtPlayer(1);
          // arms swing
          en.m.parts.forEach((p, i) => { if (i < 2) p.rotation.x = Math.sin(en.t * 1.5 + i) * 0.25 - (en.state === 1 ? 0.8 * (1 - en.windup / 1.1) : 0); else p.rotation.z += dt * 0.4; });
        }
      }
      // separation
      for (const o of this.enemies) {
        if (o === en || o.dead) continue;
        const sx = en.x - o.x, sz = en.z - o.z;
        const sd = Math.hypot(sx, sz);
        const min = en.r + o.r;
        if (sd < min && sd > 0.001) { en.x += (sx / sd) * (min - sd) * 0.5 * dt * 6; en.z += (sz / sd) * (min - sd) * 0.5 * dt * 6; }
      }
      const dd = Math.hypot(en.x, en.z);
      const lim = ARENA_R - en.r * 0.6;
      if (dd > lim) { en.x *= lim / dd; en.z *= lim / dd; }

      // visuals
      const bob = en.kind === "lentera" ? Math.sin(en.t * 2) * 0.15 + 0.1 : en.hopY;
      en.m.root.position.set(en.x, bob, en.z);
      const faceTo = Math.atan2(dx, dz);
      en.m.root.rotation.y = faceTo;
      if (en.kind === "golem") en.m.body.rotation.z = Math.sin(en.t * 3) * 0.05;
      if (en.kind === "lentera") {
        en.m.body.rotation.z = Math.sin(en.t * 1.7) * 0.08;
        const tele = en.state === 1 ? 1 + (1 - en.windup / 0.9) * 0.25 : 1;
        en.m.body.scale.setScalar(tele);
      }
      if (en.kind === "boss") {
        en.m.body.position.y = Math.sin(en.t * 1.2) * 0.06;
        if (en.state === 1) en.m.body.scale.setScalar(1 + Math.sin(en.t * 30) * 0.015);
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead);

    // orbs
    for (const o of this.orbs) {
      o.x += o.vx * dt; o.z += o.vz * dt; o.life -= dt;
      o.m.position.set(o.x, 1.1, o.z);
      o.m.rotation.y += dt * 4;
      if (Math.hypot(o.x - this.px, o.z - this.pz) < 0.75) { this.hurtPlayer(1); o.life = 0; this.burst(o.x, 1, o.z, 8, 1); }
      if (Math.hypot(o.x, o.z) > ARENA_R + 1) o.life = 0;
    }
    for (const o of this.orbs) if (o.life <= 0) this.world.scene.remove(o.m);
    this.orbs = this.orbs.filter((o) => o.life > 0);

    // rings
    for (const r of this.rings) {
      if (r.warn > 0) { r.warn -= dt; (r.m.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.sin(r.warn * 30) * 0.2; continue; }
      r.r += r.speed * dt;
      r.m.scale.setScalar(Math.max(0.01, r.r));
      const pd = Math.hypot(this.px - r.m.position.x, this.pz - r.m.position.z);
      if (!r.hit && Math.abs(pd - r.r) < 0.55) { r.hit = true; this.hurtPlayer(1); }
      if (r.hit && pd < r.r - 0.8) r.hit = false;
      if (r.r > ARENA_R + 4) { this.world.scene.remove(r.m); r.r = -1; }
    }
    this.rings = this.rings.filter((r) => r.r >= 0);
  }

  private spawnOrb(x: number, z: number, vx: number, vz: number) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), new THREE.MeshStandardMaterial({ color: 0xc9a0ff, emissive: 0x8a4cff, emissiveIntensity: 1.6, flatShading: true }));
    m.position.set(x, 1.1, z);
    this.world.scene.add(m);
    this.orbs.push({ m, x, z, vx, vz, life: 6 });
  }

  private spawnRing(x: number, z: number) {
    const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.0, 64), new THREE.MeshBasicMaterial({ color: 0xffc45a, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, 0.06, z);
    m.scale.setScalar(0.01);
    this.world.scene.add(m);
    this.rings.push({ m, r: 1.2, speed: 6.5, hit: false, warn: 0.0 });
  }

  // ---------------- fx ----------------
  burst(x: number, y: number, z: number, n: number, kind: number) {
    for (let i = 0; i < n; i++) {
      if (this.parts.length > 600) break;
      const a = Math.random() * Math.PI * 2, sp = 1.5 + Math.random() * 4;
      this.parts.push({
        x, y: y + Math.random() * 0.4, z,
        vx: Math.cos(a) * sp, vy: 1.5 + Math.random() * 3, vz: Math.sin(a) * sp,
        life: 0, max: kind === 0 ? 0.9 + Math.random() * 0.6 : 0.35 + Math.random() * 0.3,
        s: kind === 0 ? 0.7 + Math.random() * 0.7 : 0.6 + Math.random() * 1.2, rot: Math.random() * 6, kind,
      });
    }
  }

  private updateParts(dt: number, realDt: number) {
    const mp = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
    let pi = 0, si = 0;
    for (const pt of this.parts) {
      pt.life += realDt;
      pt.x += pt.vx * dt; pt.z += pt.vz * dt; pt.y += pt.vy * dt;
      pt.vy -= (pt.kind === 0 ? 3.2 : 0.5) * dt;
      pt.vx *= Math.exp(-dt * 1.5); pt.vz *= Math.exp(-dt * 1.5);
      if (pt.kind === 0) pt.vx += Math.sin(pt.life * 6 + pt.rot) * dt * 1.2;
      pt.rot += realDt * 5;
      const k = 1 - pt.life / pt.max;
      if (k <= 0) continue;
      p.set(pt.x, Math.max(0.05, pt.y), pt.z);
      e.set(pt.rot, pt.rot * 0.7, pt.rot * 0.3);
      q.setFromEuler(e);
      if (pt.kind === 0) { if (pi >= 400) continue; sc.setScalar(pt.s * (0.4 + 0.6 * k)); mp.compose(p, q, sc); this.petalBurst.setMatrixAt(pi++, mp); }
      else {
        if (si >= 300) continue;
        q.copy(this.camera.quaternion);
        sc.setScalar(pt.s * k); mp.compose(p, q, sc); this.sparkMesh.setMatrixAt(si++, mp);
      }
    }
    this.parts = this.parts.filter((pt) => pt.life < pt.max);
    this.petalBurst.count = pi; this.petalBurst.instanceMatrix.needsUpdate = true;
    this.sparkMesh.count = si; this.sparkMesh.instanceMatrix.needsUpdate = true;
  }

  floatText(text: string, x: number, y: number, z: number, cls: string) {
    const el = document.createElement("div");
    el.className = "float-txt " + cls;
    el.textContent = text;
    this.overlay.appendChild(el);
    this.texts.push({ el, x, y, z, life: 0, vy: 0.9 });
  }

  private updateTexts(dt: number) {
    const v = new THREE.Vector3();
    const w = window.innerWidth, h = window.innerHeight;
    for (const t of this.texts) {
      t.life += dt;
      t.y += t.vy * dt;
      v.set(t.x, t.y, t.z).project(this.camera);
      const sx = (v.x * 0.5 + 0.5) * w, sy = (-v.y * 0.5 + 0.5) * h;
      const k = t.life / 1.1;
      const pop = t.life < 0.15 ? 0.6 + (t.life / 0.15) * 0.5 : 1.1 - Math.min(0.1, (t.life - 0.15) * 0.2);
      t.el.style.transform = `translate(-50%,-50%) translate(${sx}px,${sy}px) scale(${pop})`;
      t.el.style.opacity = String(k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3);
    }
    for (const t of this.texts) if (t.life > 1.1) t.el.remove();
    this.texts = this.texts.filter((t) => t.life <= 1.1);
  }

  private updateTrail(dt: number) {
    for (const p of this.trail) p.t += dt;
    this.trail = this.trail.filter((p) => p.t < 0.9);
    const pts = this.trail;
    const geo = this.trailMesh.geometry;
    if (pts.length < 2) { geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(0), 3)); geo.setIndex([]); return; }
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const prev = pts[Math.max(0, i - 1)], next = pts[Math.min(pts.length - 1, i + 1)];
      let dx = next.x - prev.x, dz = next.z - prev.z;
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const fade = 1 - p.t / 0.9;
      const wdt = 0.8 * Math.sqrt(fade) * (0.25 + 0.75 * (i / pts.length));
      pos.push(p.x - dz * wdt, 0.75, p.z + dx * wdt, p.x + dz * wdt, 0.75, p.z - dx * wdt);
      const edge = 0.55 + 0.45 * fade;
      col.push(1, 0.78 * edge + 0.1, 0.32 * edge, 1, 0.95, 0.8, );
      if (i < pts.length - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    void col;
  }

  private updateScarf(dt: number) {
    // anchor at neck, world space
    const anchor = new THREE.Vector3(0, 1.46, -0.18).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.hero.root.rotation.y).add(this.hero.root.position);
    const pts = this.scarfPts;
    pts[0].copy(anchor);
    const segLen = 0.17;
    const wind = new THREE.Vector3(0.6, 0, 0.25);
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i];
      p.x += wind.x * dt * 0.6; p.z += wind.z * dt * 0.6;
      p.y -= dt * 0.9;
      p.y += Math.sin(this.world.time * 5 + i) * dt * 0.25;
      const d = p.clone().sub(pts[i - 1]);
      const l = d.length() || 1;
      p.copy(pts[i - 1]).add(d.multiplyScalar(segLen / l));
      if (p.y < 0.25) p.y = 0.25;
    }
    for (let i = 0; i < this.hero.scarf.length; i++) {
      const a = pts[i], b = pts[Math.min(pts.length - 1, i + 1)];
      const s = this.hero.scarf[i];
      s.position.copy(a).add(b).multiplyScalar(0.5);
      s.lookAt(b);
      s.rotateZ(Math.sin(this.world.time * 6 + i * 0.8) * 0.35);
    }
  }

  // ---------------- camera ----------------
  private updateCamera(dt: number, realDt: number) {
    const portrait = this.camera.aspect < 0.8;
    if (this.phase === "title") {
      this.titleAngle += realDt * 0.06;
      const sw = Math.sin(this.titleAngle) * 3.2;
      this.camera.position.set(sw, portrait ? 12.5 : 11, portrait ? 30 : 27);
      this.camera.lookAt(sw * 0.3, portrait ? -3.2 : -1, -3);
    } else {
      const rr = portrait ? 21 : 20;
      const hgt = portrait ? 19.5 : 18;
      const tx = this.px * 0.35, tz = this.pz * 0.35 + (portrait ? 2.2 : 0);
      const desired = new THREE.Vector3(tx, hgt, tz + rr * 0.78);
      this.camera.position.lerp(desired, 1 - Math.exp(-realDt * 3));
      this.camTarget.lerp(new THREE.Vector3(tx, 0.5, tz - 1.2), 1 - Math.exp(-realDt * 3));
      if (this.shake > 0) {
        this.shake = Math.max(0, this.shake - realDt * 1.6);
        const s = this.shake * this.shake * 1.2;
        this.camera.position.x += (Math.random() - 0.5) * s + this.shakeDir.x * s * 0.5;
        this.camera.position.y += (Math.random() - 0.5) * s;
      }
      this.camera.lookAt(this.camTarget);
    }
    void dt;
  }

  // ---------------- loop ----------------
  private updateFlow(dt: number) {
    if (!this.adapt) return;
    const hpR = this.hp / this.maxHp;
    let target = (hpR - 0.6) * 1.8 + Math.min(this.combo, 8) / 8 * 0.5 - Math.min(this.hitsTaken, 4) * 0.12;
    target = Math.max(-1, Math.min(1, target));
    this.flow += (target - this.flow) * Math.min(1, dt * 0.4);
    if (this.flow > 0.6 && !this.liveUpShown && this.wave >= 2) {
      this.liveUpShown = true;
      this.events.toast("Tingkat Adaptif Naik", "Tebasanmu mengalir — musuh sedikit lebih gesit!");
    } else if (this.flow < -0.6 && !this.liveDownShown) {
      this.liveDownShown = true;
      this.events.toast("Santai saja!", "Angin sedikit mereda — tarik napas dan incar lagi.");
    }
  }

  runStats() { return { kills: this.kills, best: this.best, time: this.runTime, hp: this.hp, wave: this.wave, waves: this.waves, hits: this.hitsTaken }; }

  update(realDt: number) {
    realDt = Math.min(realDt, 0.05);
    if (this.frozen) { this.renderer.render(this.world.scene, this.camera); return; }
    if (this.phase === "paused") { this.renderer.render(this.world.scene, this.camera); return; }

    this.timeScale = lerp(this.timeScale, this.targetScale, 1 - Math.exp(-realDt * 10));
    let dt = realDt * this.timeScale;
    if (this.hitStop > 0) { this.hitStop -= realDt; dt = 0; }

    this.world.update(this.phase === "play" ? dt : realDt);

    if (this.phase === "play") {
      this.runTime += realDt;
      this.invuln = Math.max(0, this.invuln - realDt);
      if (this.dashing) this.updateDash(realDt); // dash runs in real time, fast
      this.updateEnemies(dt);
      // wave progression
      if (this.enemies.length === 0) {
        this.waveDelay += realDt;
        if (this.waveDelay > 1.4) {
          this.waveDelay = 0;
          if (this.wave >= this.waves) {
            this.phase = "won";
            sfx.victory();
            this.events.end(true, this.runStats());
          } else this.nextWave();
        }
      } else this.waveDelay = 0;
      this.hudT += realDt;
      if (this.hudT > 0.2) { this.hudT = 0; this.emitHud(); }
    } else if (this.phase === "title") {
      // idle enemies bob
      for (const en of this.enemies) {
        en.t += realDt;
        en.m.root.position.y = en.kind === "lentera" ? Math.sin(en.t * 2) * 0.15 + 0.1 : Math.max(0, Math.sin(en.t * 3)) * 0.25;
        en.m.root.scale.setScalar(1);
        en.m.root.rotation.y = Math.sin(en.t * 0.5) * 0.4 + Math.PI;
      }
    }

    // hero visuals
    const h = this.hero;
    h.root.position.set(this.px, 0, this.pz);
    let df = this.face - h.root.rotation.y;
    while (df > Math.PI) df -= Math.PI * 2;
    while (df < -Math.PI) df += Math.PI * 2;
    h.root.rotation.y += df * (1 - Math.exp(-realDt * 14));
    const tt = this.world.time;
    if (this.dashing) {
      h.body.rotation.x = 0.45;
      h.body.position.y = 0.1;
      h.arm.rotation.x = -1.2;
    } else {
      h.body.rotation.x = lerp(h.body.rotation.x, this.aiming ? -0.12 : 0, 0.15);
      h.body.position.y = Math.sin(tt * 2.2) * 0.03;
      h.arm.rotation.x = lerp(h.arm.rotation.x, this.aiming ? -0.6 : 0, 0.15);
    }
    h.root.visible = !(this.invuln > 0 && Math.floor(this.invuln * 12) % 2 === 0);
    this.shieldMesh.visible = this.shieldHits > 0;
    if (this.shieldMesh.visible) this.shieldMesh.rotation.y += realDt;
    this.shadowBlob.position.set(this.px, 0.012, this.pz);
    this.updateScarf(realDt);
    this.updateTrail(realDt);
    this.drawAim();

    if (this.slashArcT > 0) {
      this.slashArcT -= realDt;
      const k = clamp(this.slashArcT / 0.28, 0, 1);
      (this.slashArc.material as THREE.MeshBasicMaterial).opacity = k * 0.9;
      this.slashArc.scale.setScalar(1 + (1 - k) * 0.6);
    } else (this.slashArc.material as THREE.MeshBasicMaterial).opacity = 0;

    this.updateParts(dt, realDt);
    this.updateCamera(dt, realDt);
    this.updateTexts(realDt);
    this.vignette.classList.toggle("slow", this.aiming && this.phase === "play");
    this.renderer.render(this.world.scene, this.camera);
  }

  emitHud() {
    const b = this.bossRef && !this.bossRef.dead ? this.bossRef : null;
    this.events.hud({
      hp: this.hp, maxHp: this.maxHp, wave: Math.min(this.wave, this.waves), waves: this.waves, combo: this.combo, best: this.best,
      kills: this.kills, bossHp: b ? b.hp : null, bossMax: b ? b.max : 1, time: this.runTime, shield: this.shieldHits, phase: this.phase,
    });
  }
}

function segDist(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax, dz = bz - az;
  const l2 = dx * dx + dz * dz;
  let t = l2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / l2 : 0;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}

function easeOutBack(x: number) {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}
