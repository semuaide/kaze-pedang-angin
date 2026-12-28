import { useMemo, useState } from "react";
import data from "../data/books.json";
import { sfx } from "../game/audio";

export interface Book { id: number; title: string; author: string; category: string; summary: string; chapters: { title: string; summary: string; takeaway: string }[] }
export const BOOKS = data as Book[];
const KEY = "kaze-pustaka-v1-tema";
const BASE = import.meta.env.BASE_URL;

export function loadUnlocked(): number[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "number") : []; } catch { return []; }
}
export function saveUnlocked(ids: number[]) { try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch { /* ignore */ } }
export function pickBooks(cur: number[], n: number): Book[] {
  const left = BOOKS.filter((b) => !cur.includes(b.id));
  const pool = left.length >= n ? [...left] : [...BOOKS];
  const out: Book[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  return out;
}

export function Cover({ b, locked }: { b: Book; locked?: boolean }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={"cover" + (locked ? " locked" : "")}>
      {!locked && !failed ? (
        <img src={BASE + "covers/" + b.id + ".jpg"} alt={"Sampul " + b.title} loading="eager" decoding="async" draggable={false} onError={() => setFailed(true)} />
      ) : (
        <div className="cover-fallback">
          <span className="cf-no">{String(b.id).padStart(2, "0")}</span>
          {!locked && <b>{b.title}</b>}
        </div>
      )}
      {locked && <div className="cover-lock"><LockIcon /><span>Terkunci</span></div>}
    </div>
  );
}

export function LockIcon() {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
}

export function Reader({ b, onClose }: { b: Book; onClose: () => void }) {
  return (
    <div className="reader-wrap" onClick={onClose}>
      <div className="reader" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={b.title}>
        <div className="reader-grip" />
        <button className="round-btn reader-x" aria-label="Tutup" onClick={onClose}>✕</button>
        <div className="reader-head">
          <div className="reader-cover"><Cover b={b} /></div>
          <div>
            <span className="tag">{b.category}</span>
            <h2>{b.title}</h2>
            <p className="author">{b.author}</p>
          </div>
        </div>
        <p className="reader-sum">{b.summary}</p>
        <h3 className="reader-h3">Kerangka &amp; Ringkasan Bab</h3>
        <ol className="chapters">
          {b.chapters.map((c, i) => (
            <li key={i}>
              <span className="ch-n">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h4>{c.title}</h4>
                <p>{c.summary}</p>
                <p className="take"><b>Inti:</b> {c.takeaway}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

export function RakPustaka({ unlocked, onClose }: { unlocked: number[]; onClose: () => void }) {
  const [cat, setCat] = useState("Semua");
  const [open, setOpen] = useState<Book | null>(null);
  const cats = useMemo(() => ["Semua", "Terbuka", ...Array.from(new Set(BOOKS.map((b) => b.category)))], []);
  const list = BOOKS.filter((b) => {
    const u = unlocked.includes(b.id);
    if (cat === "Terbuka") return u;
    if (cat !== "Semua" && b.category !== cat) return false;
    return true;
  });
  return (
    <div className="rak">
      <header className="rak-head">
        <button className="round-btn" aria-label="Kembali" onClick={onClose}>←</button>
        <div className="rak-title"><small>KOLEKSI KAZE</small><h1>Rak Pustaka</h1></div>
        <div className="rak-count"><b>{unlocked.length}</b><span>/{BOOKS.length}</span></div>
      </header>
      <div className="rak-prog"><i style={{ width: (unlocked.length / BOOKS.length) * 100 + "%" }} /></div>
      <p className="rak-note">{unlocked.length === 0 ? "Menangkan satu ronde untuk membuka Lentera Pustaka berisi 3–4 buku. Kalah pun tetap memberi 1 buku penghibur." : "Ketuk buku yang terbuka untuk membaca kerangka dan ringkasan babnya."}</p>
      <div className="chips">{cats.map((c) => <button key={c} className={"chip" + (c === cat ? " on" : "")} onClick={() => { sfx.click(); setCat(c); }}>{c}</button>)}</div>
      <div className="shelf">
        {list.map((b) => {
          const u = unlocked.includes(b.id);
          return (
            <button key={b.id} className="slot" disabled={!u} onClick={() => { sfx.click(); setOpen(b); }} aria-label={u ? b.title : "Buku terkunci"}>
              <Cover b={b} locked={!u} />
              {u && <span className="slot-cap"><b>{b.title}</b><small>{b.author}</small></span>}
            </button>
          );
        })}
        {list.length === 0 && <p className="empty">Belum ada buku yang terbuka.</p>}
      </div>
      {open && <Reader b={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

export function LenteraPustaka({ books, won, stats, unlockedCount, adapt, onAgain, onMenu, onRak }: {
  books: Book[]; won: boolean; stats: { kills: number; best: number; time: number }; unlockedCount: number;
  adapt?: { dir: string; title: string; sub: string; level: number } | null;
  onAgain: () => void; onMenu: () => void; onRak: () => void;
}) {
  const [open, setOpen] = useState<Book | null>(null);
  const [shown, setShown] = useState(false);
  useMemo(() => { const t = window.setTimeout(() => setShown(true), 350); return () => window.clearTimeout(t); }, []);
  return (
    <div className="lentera-wrap">
      <div className={"lentera" + (shown ? " open" : "")}>
        <div className="lantern-ico" aria-hidden>
          <svg viewBox="0 0 64 80" width="54" height="68">
            <rect x="24" y="2" width="16" height="6" rx="2" fill="#5a3a2a" />
            <path d="M32 8v6" stroke="#5a3a2a" strokeWidth="2" />
            <ellipse cx="32" cy="40" rx="24" ry="26" fill="#ffcf86" stroke="#b8402c" strokeWidth="2.5" />
            <path d="M10 32h44M8 40h48M10 48h44" stroke="#d8603f" strokeWidth="1.6" opacity=".7" />
            <rect x="22" y="12" width="20" height="5" rx="2" fill="#5a3a2a" />
            <rect x="22" y="63" width="20" height="5" rx="2" fill="#5a3a2a" />
            <path d="M32 68v8" stroke="#b8402c" strokeWidth="2.5" />
          </svg>
        </div>
        <small className="lentera-kicker">{won ? "PENJAGA KUIL TUMBANG" : "PERJALANAN BERAKHIR"}</small>
        <h2 className="lentera-title">Lentera Pustaka</h2>
        <p className="lentera-sub">{won ? `Cahaya lentera membuka ${books.length} buku untukmu.` : "Meski kalah, lentera tetap memberimu 1 buku penghibur."}</p>
        {adapt && (
          <div className={"adapt-note " + adapt.dir} role="status">
            <b>{adapt.dir === "up" ? "▲ " : adapt.dir === "down" ? "♥ " : "✦ "}{adapt.title}</b>
            <span>{adapt.sub}</span>
            <small>Tingkat Adaptif {adapt.level}/10</small>
          </div>
        )}
        <div className="lentera-stats">
          <span><b>{stats.kills}</b>tebasan</span>
          <span><b>{stats.best}</b>kombo terbaik</span>
          <span><b>{Math.round(stats.time)}s</b>durasi</span>
        </div>
        <div className={"reward-row n" + books.length}>
          {books.map((b, i) => (
            <button key={b.id} className="reward" style={{ animationDelay: 0.5 + i * 0.16 + "s" }} onClick={() => { sfx.click(); setOpen(b); }}>
              <Cover b={b} />
              <span className="reward-cap"><b>{b.title}</b><small>{b.author}</small></span>
              <span className="reward-read">Baca ringkasan</span>
            </button>
          ))}
        </div>
        <div className="lentera-prog">Rak Pustaka: <b>{unlockedCount}</b>/{BOOKS.length} buku terbuka</div>
        <div className="lentera-actions">
          <button className="btn primary" onClick={onAgain}>Main Lagi</button>
          <button className="btn ghost" onClick={onRak}>Rak Pustaka</button>
          <button className="btn ghost" onClick={onMenu}>Menu</button>
        </div>
      </div>
      {open && <Reader b={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
