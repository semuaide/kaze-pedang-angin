import { useEffect, useRef, useState } from "react";
import { KazeGame, HudState, Mode } from "./game/game";
import { sfx } from "./game/audio";
import { AdaptResult, loadAdaptive, levelOf, recordRun } from "./game/adaptive";
import { Book, LenteraPustaka, RakPustaka, loadUnlocked, pickBooks, saveUnlocked, BOOKS } from "./ui/books";

type Screen = "title" | "game" | "end" | "rak";
const ADAPT_KEY = "kaze-adaptive-v1";

const MODES: { id: Mode; name: string; sub: string }[] = [
  { id: "senja", name: "Kuil Senja", sub: "Standar" },
  { id: "badai", name: "Badai Sakura", sub: "Cepat" },
  { id: "ujian", name: "Ujian Penjaga", sub: "Bos cepat" },
];

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const vignetteRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<KazeGame | null>(null);
  const [screen, setScreen] = useState<Screen>("title");
  const screenRef = useRef<Screen>("title");
  const [mode, setMode] = useState<Mode>("senja");
  const [hud, setHud] = useState<HudState | null>(null);
  const [toast, setToast] = useState<{ title: string; sub: string; id: number } | null>(null);
  const [banner, setBanner] = useState<{ text: string; sub?: string; id: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [unlocked, setUnlocked] = useState<number[]>(() => loadUnlocked());
  const unlockedRef = useRef(unlocked);
  const [adapt, setAdapt] = useState<AdaptResult | null>(null);
  const [adaptLv, setAdaptLv] = useState(() => levelOf(loadAdaptive(ADAPT_KEY)));
  const [reward, setReward] = useState<{ books: Book[]; won: boolean; stats: { kills: number; best: number; time: number } } | null>(null);
  const [rakFrom, setRakFrom] = useState<Screen>("title");
  const [hint, setHint] = useState(false);

  const go = (s: Screen) => { screenRef.current = s; setScreen(s); };

  useEffect(() => {
    const g = new KazeGame(canvasRef.current!, overlayRef.current!, vignetteRef.current!, {
      hud: (h) => setHud({ ...h }),
      toast: (title, sub) => {
        const id = Date.now();
        setToast({ title, sub, id });
        window.setTimeout(() => setToast((t) => (t && t.id === id ? null : t)), 2600);
      },
      banner: (text, sub) => {
        const id = Date.now();
        setBanner({ text, sub, id });
        window.setTimeout(() => setBanner((b) => (b && b.id === id ? null : b)), 2400);
      },
      end: (won, stats) => {
        const progress = Math.min(1, stats.wave / Math.max(1, stats.waves));
        const perf = won ? Math.min(1, 0.3 + (stats.hp / 5) * 0.45 + Math.min(stats.best, 10) / 10 * 0.25) : Math.min(1, progress * 0.6 + Math.min(stats.best, 8) / 8 * 0.2);
        const ar = recordRun(ADAPT_KEY, { win: won, perf, progress: won ? 1 : progress });
        setAdapt(ar); setAdaptLv(ar.level);
        const cur = unlockedRef.current;
        const n = won ? 3 + (Math.random() < 0.5 ? 1 : 0) : 1;
        const books = pickBooks(cur, n);
        const next = Array.from(new Set([...cur, ...books.map((b) => b.id)]));
        unlockedRef.current = next;
        saveUnlocked(next);
        setUnlocked(next);
        window.setTimeout(() => { setReward({ books, won, stats }); go("end"); sfx.windChime(); }, won ? 1600 : 1100);
      },
    });
    gameRef.current = g;
    (window as unknown as { __kaze: KazeGame }).__kaze = g;
    let last = performance.now();
    let raf = 0;
    const loop = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      g.update(dt);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const startGame = (m: Mode) => {
    sfx.unlock(); sfx.startAmbient(); sfx.click();
    setPaused(false);
    setReward(null);
    setAdapt(null);
    if (gameRef.current) gameRef.current.adapt = loadAdaptive(ADAPT_KEY);
    gameRef.current?.start(m);
    go("game");
    setHint(true);
    window.setTimeout(() => setHint(false), 5200);
  };

  const toMenu = () => {
    sfx.click();
    setPaused(false);
    setReward(null);
    gameRef.current?.toTitle();
    go("title");
  };

  const toggleMute = () => {
    sfx.unlock();
    const m = !muted;
    setMuted(m);
    sfx.setMuted(m);
  };

  const hearts = hud ? Array.from({ length: hud.maxHp }, (_, i) => i < hud.hp) : [];

  return (
    <div className="app">
      <canvas ref={canvasRef} className="stage" />
      <div ref={overlayRef} className="fx-overlay" />
      <div ref={vignetteRef} className="vignette" />

      {screen === "title" && (
        <div className="title">
          <div className="title-top">
            <div className="brand-seal">風</div>
            <span className="gh-badge"><i />SEMUAIDE GITHUB</span>
            <button className="round-btn" aria-label={muted ? "Nyalakan suara" : "Matikan suara"} onClick={toggleMute}>{muted ? <MuteIcon /> : <SoundIcon />}</button>
          </div>
          <div className="title-card">
            <div className="kicker"><span />DIORAMA KUIL MELAYANG<span /></div>
            <h1 className="logo"><span className="logo-k">KAZE</span><span className="logo-s">Pedang Angin</span></h1>
            <p className="tagline">Tarik, incar dalam gerak lambat, lalu lepas untuk melesat menebas.</p>
            <span className="adapt-chip"><i />Tingkat Adaptif {adaptLv}/10</span>
            <div className="modes" role="radiogroup" aria-label="Mode permainan">
              {MODES.map((m) => (
                <button key={m.id} role="radio" aria-checked={mode === m.id} className={"mode" + (mode === m.id ? " on" : "")} onClick={() => { sfx.unlock(); sfx.click(); setMode(m.id); }}>
                  <b>{m.name}</b><small>{m.sub}</small>
                </button>
              ))}
            </div>
            <button className="btn primary big" onClick={() => startGame(mode)}>Mulai Bertarung</button>
            <button className="btn ghost wide" onClick={() => { sfx.unlock(); sfx.click(); setRakFrom("title"); go("rak"); }}>
              <span>Rak Pustaka</span><em>{unlocked.length}/{BOOKS.length}</em>
            </button>
          </div>
        </div>
      )}

      {screen === "game" && hud && (
        <div className="hud">
          <div className="hud-top">
            <div className="hearts" aria-label={`Nyawa ${hud.hp} dari ${hud.maxHp}`}>
              {hearts.map((on, i) => <Heart key={i} on={on} />)}
              {hud.shield > 0 && <span className="shield-badge">✿ {hud.shield}</span>}
            </div>
            <div className="wave-pill"><small>GELOMBANG</small><b>{hud.wave}<i>/{hud.waves}</i></b></div>
            <div className="hud-btns">
              <button className="round-btn sm" aria-label={muted ? "Nyalakan suara" : "Matikan suara"} onClick={toggleMute}>{muted ? <MuteIcon /> : <SoundIcon />}</button>
              <button className="round-btn sm" aria-label="Jeda" onClick={() => { gameRef.current?.pause(); setPaused(true); }}>❚❚</button>
            </div>
          </div>
          {hud.bossHp !== null && (
            <div className="boss-bar"><span>Penjaga Kuil</span><div className="boss-track"><i style={{ width: (hud.bossHp / hud.bossMax) * 100 + "%" }} /></div></div>
          )}
          {hud.combo >= 2 && <div className="combo-badge" key={hud.combo}><b>{hud.combo}</b><span>KOMBO</span></div>}
          {banner && (
            <div className="banner" key={banner.id}><b>{banner.text}</b>{banner.sub && <small>{banner.sub}</small>}</div>
          )}
          {toast && (
            <div className="toast" key={toast.id}><span className="toast-ico">✦</span><div><b>{toast.title}</b><small>{toast.sub}</small></div></div>
          )}
          {hint && !paused && <div className="hint">Tarik ke arah musuh · waktu melambat · lepas untuk menebas</div>}
          {paused && (
            <div className="pause">
              <div className="pause-card">
                <small className="lentera-kicker">JEDA</small>
                <h2>KAZE</h2>
                <button className="btn primary" onClick={() => { gameRef.current?.resume(); setPaused(false); }}>Lanjutkan</button>
                <button className="btn ghost" onClick={() => startGame(mode)}>Ulangi</button>
                <button className="btn ghost" onClick={toMenu}>Kembali ke Menu</button>
              </div>
            </div>
          )}
        </div>
      )}

      {screen === "end" && reward && (
        <LenteraPustaka books={reward.books} won={reward.won} stats={reward.stats} unlockedCount={unlocked.length}
          adapt={adapt} onAgain={() => startGame(mode)} onMenu={toMenu} onRak={() => { setRakFrom("end"); go("rak"); }} />
      )}

      {screen === "rak" && (
        <RakPustaka unlocked={unlocked} onClose={() => go(rakFrom)} />
      )}
    </div>
  );
}

function Heart({ on }: { on: boolean }) {
  return <svg className={"heart" + (on ? "" : " off")} viewBox="0 0 24 24" width="22" height="22"><path d="M12 21s-7.5-4.6-9.6-9.2C.8 8.2 3 4.5 6.6 4.5c2 0 3.4 1 4.4 2.4l1 1.3 1-1.3c1-1.4 2.4-2.4 4.4-2.4 3.6 0 5.8 3.7 4.2 7.3C19.5 16.4 12 21 12 21z" /></svg>;
}
function SoundIcon() { return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M16.5 8.5a5 5 0 0 1 0 7" /><path d="M19 6a8.5 8.5 0 0 1 0 12" /></svg>; }
function MuteIcon() { return <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M4 9v6h4l5 4V5L8 9H4z" /><path d="M17 9l5 6M22 9l-5 6" /></svg>; }
