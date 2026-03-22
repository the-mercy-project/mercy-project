import { useState, useEffect, useRef, useContext, createContext, useCallback } from "react";
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell
} from "recharts";

// ═══════════════════════════════════════════════════
// SUPABASE CONFIG
// ═══════════════════════════════════════════════════
const SB_URL = "https://lcijbatlcxfixzleihay.supabase.co";
const SB_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxjaWpiYXRsY3hmaXh6bGVpaGF5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQxNzk5MTMsImV4cCI6MjA4OTc1NTkxM30.yl39xtkZLgTwnNQaaNAIzH7eUaP8DdV90H5DstIxR9A";

const sbHeaders = (token) => ({
  "apikey": SB_KEY,
  "Authorization": `Bearer ${token || SB_KEY}`,
  "Content-Type": "application/json",
});

// ── AUTH ─────────────────────────────────────────
const sbSignUp = async (email, password) => {
  const r = await fetch(`${SB_URL}/auth/v1/signup`, {
    method: "POST", headers: sbHeaders(), body: JSON.stringify({ email, password })
  });
  return r.json();
};

const sbSignIn = async (email, password) => {
  const r = await fetch(`${SB_URL}/auth/v1/token?grant_type=password`, {
    method: "POST", headers: sbHeaders(), body: JSON.stringify({ email, password })
  });
  return r.json();
};

const sbSignOut = async (token) => {
  await fetch(`${SB_URL}/auth/v1/logout`, {
    method: "POST", headers: sbHeaders(token)
  });
};

const sbRefresh = async (refresh_token) => {
  const r = await fetch(`${SB_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST", headers: sbHeaders(), body: JSON.stringify({ refresh_token })
  });
  return r.json();
};

// ── DATA ─────────────────────────────────────────
const sbLoadAll = async (token) => {
  const r = await fetch(`${SB_URL}/rest/v1/app_data?select=key,value`, {
    headers: sbHeaders(token)
  });
  if (!r.ok) return {};
  const rows = await r.json();
  const out = {};
  rows.forEach(({ key, value }) => { out[key] = value; });
  return out;
};

const sbUpsert = async (token, userId, key, value) => {
  await fetch(`${SB_URL}/rest/v1/app_data`, {
    method: "POST",
    headers: { ...sbHeaders(token), "Prefer": "resolution=merge-duplicates" },
    body: JSON.stringify({ user_id: userId, key, value, updated_at: new Date().toISOString() })
  });
};

// ── STORAGE ─────────────────────────────────────
const sbUploadPhoto = async (token, userId, folder, filename, file) => {
  const path = `${userId}/${folder}/${filename}`;
  const r = await fetch(`${SB_URL}/storage/v1/object/mercy-photos/${path}`, {
    method: "POST",
    headers: { "apikey": SB_KEY, "Authorization": `Bearer ${token}`, "x-upsert": "true", "Content-Type": file.type },
    body: file
  });
  if (!r.ok) throw new Error("Upload failed");
  return path;
};

const sbSignedUrl = async (token, path) => {
  const r = await fetch(`${SB_URL}/storage/v1/object/sign/mercy-photos/${path}`, {
    method: "POST",
    headers: sbHeaders(token),
    body: JSON.stringify({ expiresIn: 3600 })
  });
  if (!r.ok) return null;
  const d = await r.json();
  return `${SB_URL}/storage/v1${d.signedURL}`;
};

const sbListPhotos = async (token, userId, folder) => {
  const r = await fetch(`${SB_URL}/storage/v1/object/list/mercy-photos`, {
    method: "POST",
    headers: sbHeaders(token),
    body: JSON.stringify({ prefix: `${userId}/${folder}/`, sortBy: { column: "created_at", order: "desc" } })
  });
  if (!r.ok) return [];
  return r.json();
};

// ═══════════════════════════════════════════════════
// THEME & CONSTANTS
// ═══════════════════════════════════════════════════
const C = {
  cream: "#F5EDD6", terra: "#C4614A", saffron: "#E8A83E",
  olive: "#6B7C3A", blue: "#2B4590", teal: "#3A8B8B",
  rose: "#C4726A", dark: "#2A1810", sand: "#DDD0A0", white: "#FDFAF4",
};

const WORKOUT_SPLIT = [
  { day: "Monday", label: "Glutes & Posterior" },
  { day: "Tuesday", label: "Back & Biceps" },
  { day: "Wednesday", label: "Cardio & Core" },
  { day: "Thursday", label: "Legs (Quad Dominant) & Glutes" },
  { day: "Friday", label: "Shoulders, Chest & Triceps" },
  { day: "Saturday", label: "Rest Day" },
  { day: "Sunday", label: "Rest Day" },
];

const DAYS = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const TODAY = () => new Date().toISOString().split("T")[0];
const FMT = (d) => new Date(d + "T12:00:00").toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" });
const uid = () => Math.random().toString(36).slice(2, 9);

// ═══════════════════════════════════════════════════
// CONTEXTS
// ═══════════════════════════════════════════════════
const AuthContext = createContext(null);
const DataContext = createContext(null);

// ── useStore — reads/writes from shared Supabase-backed cache ─
function useStore(key, init) {
  const ctx = useContext(DataContext);
  const initVal = typeof init === "function" ? init() : init;
  const val = ctx && key in ctx.cache ? ctx.cache[key] : initVal;
  const save = useCallback((v) => {
    if (!ctx) return;
    const nv = typeof v === "function" ? v(val) : v;
    ctx.setKey(key, nv);
  }, [ctx, key, val]);
  return [val, save];
}

// ═══════════════════════════════════════════════════
// CSS
// ═══════════════════════════════════════════════════
const CSS_TEXT = `
  *, *::before, *::after { box-sizing:border-box; margin:0; padding:0; }
  body { background:#F5EDD6; font-family:'Lora',serif; color:#2A1810; min-height:100vh; }
  .mp-root { min-height:100vh; background:#F5EDD6; }
  .fd { font-family:'Abril Fatface',serif; }
  .fui { font-family:'Josefin Sans',sans-serif; }
  .flabel { font-family:'Josefin Sans',sans-serif; font-size:11px; letter-spacing:0.1em; text-transform:uppercase; color:#2A181060; font-weight:600; display:block; margin-bottom:6px; }
  .tile { border-radius:22px; cursor:pointer; transition:transform 0.25s cubic-bezier(.34,1.56,.64,1), box-shadow 0.25s; position:relative; overflow:hidden; box-shadow:3px 4px 0 #2A181035, 0 8px 28px #2A181018; }
  .tile::after { content:''; position:absolute; inset:0; border-radius:22px; border:2px solid rgba(255,255,255,0.22); pointer-events:none; z-index:2; }
  .tile:hover { transform:translateY(-7px) rotate(0.8deg); box-shadow:5px 14px 0 #2A181030, 0 20px 44px #2A181022; }
  .tile-inner { position:relative; z-index:1; }
  .card { background:#FDFAF4; border-radius:16px; border:1.5px solid #2A181012; box-shadow:2px 2px 0 #2A181010; }
  .inp { width:100%; background:#FDFAF4; border:2px solid #2A181018; border-radius:10px; padding:10px 14px; font-family:'Lora',serif; font-size:14px; color:#2A1810; outline:none; transition:border-color 0.2s; }
  .inp:focus { border-color:#C4614A; }
  .inp::placeholder { color:#2A181040; }
  textarea.inp { resize:vertical; min-height:80px; }
  select.inp { cursor:pointer; appearance:auto; }
  .btn { display:inline-flex; align-items:center; justify-content:center; gap:6px; padding:10px 20px; border-radius:10px; font-family:'Josefin Sans',sans-serif; font-size:12px; font-weight:600; letter-spacing:0.06em; text-transform:uppercase; cursor:pointer; border:2px solid transparent; transition:all 0.15s; white-space:nowrap; }
  .btn:disabled { opacity:0.45; cursor:not-allowed; }
  .b-terra { background:#C4614A; color:white; border-color:#C4614A; }
  .b-terra:hover:not(:disabled) { background:#a84d3a; }
  .b-olive { background:#6B7C3A; color:white; border-color:#6B7C3A; }
  .b-olive:hover:not(:disabled) { background:#556030; }
  .b-blue { background:#2B4590; color:white; border-color:#2B4590; }
  .b-blue:hover:not(:disabled) { background:#1e3470; }
  .b-teal { background:#3A8B8B; color:white; border-color:#3A8B8B; }
  .b-teal:hover:not(:disabled) { background:#2d6e6e; }
  .b-saffron { background:#E8A83E; color:#2A1810; border-color:#E8A83E; }
  .b-saffron:hover:not(:disabled) { background:#c98e2a; }
  .b-ghost { background:transparent; color:#2A1810; border-color:#2A181030; }
  .b-ghost:hover:not(:disabled) { border-color:#2A1810; background:#2A181008; }
  .b-danger { background:transparent; color:#C4614A; border-color:#C4614A30; }
  .b-danger:hover:not(:disabled) { background:#C4614A0d; border-color:#C4614A; }
  .b-sm { padding:6px 12px; font-size:11px; border-radius:8px; }
  .stab { padding:8px 16px; border-radius:8px; font-family:'Josefin Sans',sans-serif; font-size:11px; font-weight:600; letter-spacing:0.06em; text-transform:uppercase; cursor:pointer; transition:all 0.15s; border:none; background:transparent; color:#2A181060; white-space:nowrap; }
  .stab.on { background:#2A1810; color:white; }
  .stab:hover:not(.on) { background:#2A181010; color:#2A1810; }
  .ptrack { height:10px; background:#2A181015; border-radius:100px; overflow:hidden; }
  .pfill { height:100%; border-radius:100px; transition:width 0.5s cubic-bezier(.34,1.2,.64,1); }
  .chk { width:22px; height:22px; border-radius:6px; border:2px solid #2A181030; background:#FDFAF4; cursor:pointer; display:flex; align-items:center; justify-content:center; flex-shrink:0; transition:all 0.15s; }
  .chk.on { background:#6B7C3A; border-color:#6B7C3A; }
  .badge { display:inline-flex; align-items:center; padding:3px 10px; border-radius:100px; font-family:'Josefin Sans',sans-serif; font-size:11px; font-weight:600; letter-spacing:0.04em; text-transform:uppercase; }
  @keyframes fadeUp { from { opacity:0; transform:translateY(16px); } to { opacity:1; transform:translateY(0); } }
  @keyframes popIn { from { opacity:0; transform:scale(0.9); } to { opacity:1; transform:scale(1); } }
  @keyframes spinIn { from { opacity:0; transform:rotate(-4deg) scale(0.95); } to { opacity:1; transform:rotate(0) scale(1); } }
  @keyframes pulse { 0%,100% { opacity:1; } 50% { opacity:0.5; } }
  .a-fade { animation:fadeUp 0.38s ease both; }
  .a-pop { animation:popIn 0.28s cubic-bezier(.34,1.56,.64,1) both; }
  .a-spin { animation:spinIn 0.4s cubic-bezier(.34,1.2,.64,1) both; }
  .a-pulse { animation:pulse 1.5s ease-in-out infinite; }
  .overlay { position:fixed; inset:0; background:#2A181060; display:flex; align-items:center; justify-content:center; z-index:9999; padding:20px; backdrop-filter:blur(4px); }
  .modal-box { background:#F5EDD6; border-radius:22px; width:100%; max-width:560px; max-height:88vh; overflow-y:auto; box-shadow:0 24px 64px #2A181050; }
  hr.mp-hr { border:none; border-top:1.5px solid #2A181010; margin:16px 0; }
  .star { cursor:pointer; transition:transform 0.1s; user-select:none; }
  .star:hover { transform:scale(1.25); }
  input[type=range] { -webkit-appearance:none; width:100%; height:6px; border-radius:3px; background:#2A181020; outline:none; cursor:pointer; }
  input[type=range]::-webkit-slider-thumb { -webkit-appearance:none; width:18px; height:18px; border-radius:50%; background:#C4614A; cursor:pointer; }
  ::-webkit-scrollbar { width:5px; height:5px; }
  ::-webkit-scrollbar-thumb { background:#C4614A45; border-radius:3px; }
  .pat-health { background-image:radial-gradient(circle at 20px 20px,#6B7C3A22 2px,transparent 2px),radial-gradient(circle at 60px 60px,#6B7C3A16 2px,transparent 2px); background-size:80px 80px; }
  .pat-finance { background-image:repeating-linear-gradient(45deg,transparent,transparent 10px,#2B459010 10px,#2B459010 11px); }
  .pat-social { background-image:radial-gradient(circle at 25px 25px,#C4726A20 3px,transparent 3px),radial-gradient(circle at 75px 75px,#C4726A14 3px,transparent 3px); background-size:100px 100px; }
  .pat-personal { background-image:repeating-linear-gradient(90deg,transparent,transparent 15px,#3A8B8B10 15px,#3A8B8B10 16px),repeating-linear-gradient(0deg,transparent,transparent 15px,#3A8B8B10 15px,#3A8B8B10 16px); }
  @media (max-width:680px) { .tile-grid { grid-template-columns:1fr 1fr !important; gap:12px !important; } }
  @media (max-width:420px) { .tile-grid { grid-template-columns:1fr !important; } }
  .sync-dot { width:7px; height:7px; border-radius:50%; background:#6B7C3A; display:inline-block; margin-left:6px; }
  .sync-dot.syncing { background:#E8A83E; animation:pulse 1s infinite; }
  .sync-dot.error { background:#C4614A; }
`;

function injectStyles() {
  if (document.getElementById("mp-font")) return;
  const link = document.createElement("link");
  link.id = "mp-font"; link.rel = "stylesheet";
  link.href = "https://fonts.googleapis.com/css2?family=Abril+Fatface&family=Lora:ital,wght@0,400;0,600;1,400&family=Josefin+Sans:wght@300;400;600;700&display=swap";
  document.head.appendChild(link);
  const el = document.createElement("style");
  el.id = "mp-styles"; el.textContent = CSS_TEXT;
  document.head.appendChild(el);
}

// ═══════════════════════════════════════════════════
// SHARED MICRO-COMPONENTS
// ═══════════════════════════════════════════════════
const Chk = ({ on, toggle }) => (
  <div className={`chk ${on ? "on" : ""}`} onClick={toggle}>
    {on && <span style={{ color:"white", fontSize:13, lineHeight:1 }}>✓</span>}
  </div>
);

const PBar = ({ val, max, color = C.terra }) => {
  const pct = Math.min(100, max ? Math.round((val / max) * 100) : 0);
  return <div className="ptrack"><div className="pfill" style={{ width:`${pct}%`, background:color }} /></div>;
};

const StarRating = ({ val, onChange }) => (
  <div style={{ display:"flex", gap:3 }}>
    {[1,2,3,4,5].map((s) => (
      <span key={s} className="star" style={{ fontSize:24, color:s<=val?C.saffron:"#2A181022" }} onClick={() => onChange && onChange(s)}>★</span>
    ))}
  </div>
);

function Modal({ title, onClose, children, wide }) {
  return (
    <div className="overlay" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal-box a-pop" style={{ maxWidth:wide?700:540 }}>
        <div style={{ padding:"22px 24px 0", display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
          <span className="fd" style={{ fontSize:22 }}>{title}</span>
          <button className="btn b-ghost b-sm" onClick={onClose}>✕</button>
        </div>
        <div style={{ padding:"0 24px 24px" }}>{children}</div>
      </div>
    </div>
  );
}

const Label = ({ children }) => <span className="flabel">{children}</span>;
const Divider = () => <hr className="mp-hr" />;
const Empty = ({ icon, msg }) => (
  <div style={{ textAlign:"center", padding:"36px 16px", color:`${C.dark}50` }}>
    <div style={{ fontSize:38, marginBottom:10 }}>{icon}</div>
    <p style={{ fontStyle:"italic", fontSize:15 }}>{msg}</p>
  </div>
);
const Badge = ({ children, color = C.terra }) => (
  <span className="badge" style={{ background:color+"18", color }}>{children}</span>
);
function SubTabs({ tabs, active, onChange }) {
  return (
    <div style={{ display:"flex", gap:4, flexWrap:"wrap", padding:"4px", background:"#2A181008", borderRadius:12, marginBottom:24 }}>
      {tabs.map((t) => <button key={t} className={`stab ${active===t?"on":""}`} onClick={() => onChange(t)}>{t}</button>)}
    </div>
  );
}

// ═══════════════════════════════════════════════════
// PHOTO COMPONENTS (real Supabase storage)
// ═══════════════════════════════════════════════════
function PhotoGallery({ folder, label }) {
  const { session } = useContext(AuthContext);
  const [photos, setPhotos] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [urls, setUrls] = useState({});
  const inputRef = useRef();

  useEffect(() => {
    (async () => {
      const list = await sbListPhotos(session.access_token, session.user.id, folder);
      setPhotos(list.filter(Boolean));
    })();
  }, [folder]);

  useEffect(() => {
    photos.slice(0,6).forEach(async (p) => {
      if (!urls[p.name]) {
        const url = await sbSignedUrl(session.access_token, `${session.user.id}/${folder}/${p.name}`);
        if (url) setUrls((u) => ({ ...u, [p.name]: url }));
      }
    });
  }, [photos]);

  const handleUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploading(true);
    try {
      const fname = `${TODAY()}-${uid()}.${file.name.split(".").pop()}`;
      await sbUploadPhoto(session.access_token, session.user.id, folder, fname, file);
      const refreshed = await sbListPhotos(session.access_token, session.user.id, folder);
      setPhotos(refreshed.filter(Boolean));
    } catch {}
    setUploading(false);
  };

  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}>
        <Label>{label || "Progress Photos"}</Label>
        <button className="btn b-terra b-sm" onClick={() => inputRef.current.click()} disabled={uploading}>
          {uploading ? "Uploading..." : "📷 Upload Photo"}
        </button>
        <input ref={inputRef} type="file" accept="image/*" style={{ display:"none" }} onChange={handleUpload} />
      </div>
      {photos.length === 0 ? (
        <Empty icon="📸" msg="No photos yet. Upload your first progress photo." />
      ) : (
        <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(130px,1fr))", gap:10 }}>
          {photos.slice(0,6).map((p) => (
            <div key={p.name} style={{ borderRadius:12, overflow:"hidden", aspectRatio:"3/4", background:`${C.dark}08`, position:"relative" }}>
              {urls[p.name] ? (
                <img src={urls[p.name]} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }} />
              ) : (
                <div style={{ height:"100%", display:"flex", alignItems:"center", justifyContent:"center", fontSize:24 }} className="a-pulse">⏳</div>
              )}
              <div style={{ position:"absolute", bottom:0, left:0, right:0, padding:"4px 8px", background:"rgba(42,24,16,0.55)", color:"white", fontSize:10, fontFamily:"'Josefin Sans',sans-serif" }}>
                {p.name.slice(0,10)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════
// LOGIN SCREEN
// ═══════════════════════════════════════════════════
function LoginScreen({ onAuth }) {
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handle = async () => {
    setError(""); setLoading(true);
    try {
      if (mode === "signup") {
        if (password !== confirm) { setError("Passwords don't match."); setLoading(false); return; }
        if (password.length < 6) { setError("Password must be at least 6 characters."); setLoading(false); return; }
        const d = await sbSignUp(email, password);
        if (d.error) { setError(d.error.message || "Signup failed."); setLoading(false); return; }
        // auto sign in after signup
        const d2 = await sbSignIn(email, password);
        if (d2.error || !d2.access_token) { setError("Account created! Please log in."); setMode("login"); setLoading(false); return; }
        onAuth(d2);
      } else {
        const d = await sbSignIn(email, password);
        if (d.error || !d.access_token) { setError(d.error?.message || "Incorrect email or password."); setLoading(false); return; }
        onAuth(d);
      }
    } catch { setError("Network error. Please try again."); }
    setLoading(false);
  };

  return (
    <div style={{ minHeight:"100vh", background:C.cream, display:"flex", alignItems:"center", justifyContent:"center", padding:24 }}>
      <div className="a-fade" style={{ width:"100%", maxWidth:400 }}>
        <div style={{ textAlign:"center", marginBottom:36 }}>
          <div className="fd a-spin" style={{ fontSize:11, letterSpacing:"0.25em", textTransform:"uppercase", color:C.terra, marginBottom:10, fontFamily:"'Josefin Sans',sans-serif" }}>✦ Welcome to ✦</div>
          <h1 className="fd" style={{ fontSize:52, lineHeight:1, color:C.dark }}>The Mercy<br />Project</h1>
          <p style={{ marginTop:12, fontSize:14, color:`${C.dark}70`, fontStyle:"italic" }}>Your personal life sanctuary.</p>
        </div>

        <div className="card" style={{ padding:28 }}>
          <div style={{ display:"flex", background:`${C.dark}08`, borderRadius:12, padding:4, marginBottom:22 }}>
            {["login","signup"].map((m) => (
              <button key={m} style={{ flex:1, padding:"8px", borderRadius:9, border:"none", cursor:"pointer", fontFamily:"'Josefin Sans',sans-serif", fontSize:12, fontWeight:600, letterSpacing:"0.06em", textTransform:"uppercase", transition:"all 0.15s", background:mode===m?C.dark:"transparent", color:mode===m?"white":`${C.dark}70` }} onClick={() => { setMode(m); setError(""); }}>
                {m === "login" ? "Sign In" : "Create Account"}
              </button>
            ))}
          </div>

          <div style={{ display:"grid", gap:14 }}>
            <div><Label>Email Address</Label><input className="inp" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" onKeyDown={(e) => e.key==="Enter" && handle()} /></div>
            <div><Label>Password</Label><input className="inp" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" onKeyDown={(e) => e.key==="Enter" && handle()} /></div>
            {mode === "signup" && <div><Label>Confirm Password</Label><input className="inp" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="••••••••" onKeyDown={(e) => e.key==="Enter" && handle()} /></div>}

            {error && <div style={{ background:`${C.terra}12`, border:`1.5px solid ${C.terra}30`, borderRadius:10, padding:"10px 14px", fontSize:13, color:C.terra }}>{error}</div>}

            <button className="btn b-terra" style={{ width:"100%", padding:14 }} onClick={handle} disabled={loading || !email || !password}>
              {loading ? "Please wait..." : mode === "login" ? "Sign In →" : "Create My Project →"}
            </button>
          </div>
        </div>

        <p style={{ textAlign:"center", fontSize:12, color:`${C.dark}50`, marginTop:16, fontStyle:"italic" }}>Your data is end-to-end secured via Supabase Row Level Security.</p>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════
// LOADING SCREEN
// ═══════════════════════════════════════════════════
function LoadingScreen() {
  return (
    <div style={{ minHeight:"100vh", background:C.cream, display:"flex", alignItems:"center", justifyContent:"center" }}>
      <div style={{ textAlign:"center" }}>
        <div className="fd a-pulse" style={{ fontSize:48, color:C.terra, marginBottom:16 }}>✦</div>
        <p className="fui" style={{ fontSize:12, letterSpacing:"0.14em", textTransform:"uppercase", color:`${C.dark}60` }}>Loading your data...</p>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════
// TOP NAV
// ═══════════════════════════════════════════════════
function TopNav({ section, onNav, onHome, syncStatus }) {
  const { signOut, session } = useContext(AuthContext);
  return (
    <nav style={{ background:C.white, borderBottom:`1.5px solid #2A181012`, padding:"12px 24px", display:"flex", alignItems:"center", gap:12, position:"sticky", top:0, zIndex:100, boxShadow:"0 2px 12px #2A181010" }}>
      <button className="btn b-ghost b-sm" onClick={onHome} style={{ flexShrink:0 }}>
        <span style={{ fontFamily:"'Abril Fatface',serif", fontSize:15 }}>✦ Mercy</span>
      </button>
      <div style={{ flex:1, display:"flex", gap:4, flexWrap:"wrap" }}>
        {["Health","Finance","Social","Personal"].map((n) => (
          <button key={n} className={`stab ${section===n?"on":""}`} onClick={() => onNav(n)}>{n}</button>
        ))}
      </div>
      <div style={{ display:"flex", alignItems:"center", gap:8, flexShrink:0 }}>
        <span title={syncStatus==="synced"?"Synced":syncStatus==="syncing"?"Syncing...":"Sync error"} className={`sync-dot ${syncStatus==="syncing"?"syncing":syncStatus==="error"?"error":""}`} />
        <span className="fui" style={{ fontSize:10, color:`${C.dark}50`, letterSpacing:"0.05em" }} title={session?.user?.email}>{session?.user?.email?.split("@")[0]}</span>
        <button className="btn b-ghost b-sm" onClick={signOut}>Sign Out</button>
      </div>
    </nav>
  );
}

// ═══════════════════════════════════════════════════
// LANDING
// ═══════════════════════════════════════════════════
function Landing({ onNav }) {
  const [quote, setQuote] = useStore("quote", "You are capable of more than you know. Begin today.");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(quote);
  const [ironLog] = useStore("iron_log", []);
  const [waterLog] = useStore("water_log", []);
  const [gymLog] = useStore("gym_log", []);

  const ironCount = ironLog.filter((d) => d.taken).length;
  const todayWater = waterLog.find((d) => d.date === TODAY())?.amount || 0;
  const gymToday = gymLog.find((e) => e.date === TODAY());
  const todaySplit = WORKOUT_SPLIT[new Date().getDay() === 0 ? 6 : new Date().getDay() - 1];

  const tiles = [
    { key:"Health", label:"Health & Wellness", icon:"🫀", color:C.olive, pattern:"pat-health", desc:"Iron · Macros · Gym · Body · Skincare · Oral" },
    { key:"Finance", label:"Finances", icon:"💛", color:C.blue, pattern:"pat-finance", desc:"Budget · Spending · Savings · Credit Score" },
    { key:"Social", label:"Social & Relationships", icon:"🌸", color:C.rose, pattern:"pat-social", desc:"Family · Friends · Relationship Audit" },
    { key:"Personal", label:"Personal Development", icon:"📖", color:C.teal, pattern:"pat-personal", desc:"Books · Reflection · Meditation · Courses" },
  ];

  return (
    <div style={{ minHeight:"100vh", background:C.cream }}>
      <div style={{ background:`linear-gradient(160deg, ${C.terra}18 0%, ${C.saffron}14 50%, ${C.olive}10 100%)`, borderBottom:`2px solid #2A181012`, padding:"60px 32px 40px" }}>
        <div style={{ maxWidth:800, margin:"0 auto", textAlign:"center" }}>
          <div className="fd a-spin" style={{ fontSize:11, letterSpacing:"0.25em", textTransform:"uppercase", color:C.terra, marginBottom:12, fontFamily:"'Josefin Sans',sans-serif" }}>✦ The Mercy Project ✦</div>
          <h1 className="fd a-fade" style={{ fontSize:"clamp(42px,8vw,80px)", lineHeight:1.05, color:C.dark, marginBottom:20 }}>Your Life,<br />Beautifully Tracked.</h1>
          <div style={{ background:C.white, borderRadius:16, padding:"20px 28px", maxWidth:560, margin:"0 auto 32px", border:`1.5px solid ${C.terra}25` }}>
            {editing ? (
              <div>
                <textarea className="inp" value={draft} onChange={(e) => setDraft(e.target.value)} style={{ marginBottom:10, fontSize:16, fontStyle:"italic", textAlign:"center", minHeight:60 }} />
                <div style={{ display:"flex", gap:8, justifyContent:"center" }}>
                  <button className="btn b-terra b-sm" onClick={() => { setQuote(draft); setEditing(false); }}>Save</button>
                  <button className="btn b-ghost b-sm" onClick={() => setEditing(false)}>Cancel</button>
                </div>
              </div>
            ) : (
              <div>
                <p style={{ fontStyle:"italic", fontSize:17, lineHeight:1.6, color:C.dark }}>" {quote} "</p>
                <button className="btn b-ghost b-sm" style={{ marginTop:10, fontSize:10 }} onClick={() => { setDraft(quote); setEditing(true); }}>Edit affirmation</button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div style={{ maxWidth:860, margin:"0 auto", padding:"28px 24px 0" }}>
        <div className="card" style={{ padding:"18px 22px", marginBottom:32 }}>
          <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:14 }}>
            <span className="fd" style={{ fontSize:16 }}>Today's Snapshot</span>
            <span className="fui" style={{ fontSize:11, color:`${C.dark}55`, letterSpacing:"0.06em", textTransform:"uppercase" }}>{new Date().toLocaleDateString("en-ZA", { weekday:"long", day:"numeric", month:"long" })}</span>
          </div>
          <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(120px,1fr))", gap:10 }}>
            {[
              { label:"Iron", val:`${ironCount}/180`, icon:"💊", color:C.terra },
              { label:"Water", val:`${todayWater}ml / 2500ml`, icon:"💧", color:C.teal },
              { label:"Today", val:todaySplit.label.split(" ")[0], icon:"🏋️", color:C.olive },
              { label:"Session", val:gymToday?"✓ Done":"Not yet", icon:"📋", color:gymToday?C.olive:`${C.dark}60` },
            ].map((s) => (
              <div key={s.label} style={{ background:`${s.color}10`, borderRadius:12, padding:"12px 14px", border:`1.5px solid ${s.color}25` }}>
                <div style={{ fontSize:20, marginBottom:4 }}>{s.icon}</div>
                <div className="fui" style={{ fontSize:10, color:`${C.dark}60`, letterSpacing:"0.08em", textTransform:"uppercase", marginBottom:2 }}>{s.label}</div>
                <div style={{ fontSize:13, fontWeight:600, color:s.color }}>{s.val}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="fd" style={{ fontSize:13, letterSpacing:"0.12em", textTransform:"uppercase", color:`${C.dark}60`, marginBottom:16 }}>Choose your section</div>
        <div className="tile-grid" style={{ display:"grid", gridTemplateColumns:"repeat(2,1fr)", gap:18, marginBottom:48 }}>
          {tiles.map((t, i) => (
            <div key={t.key} className={`tile ${t.pattern}`} style={{ background:`${t.color}18`, animationDelay:`${i*0.07}s` }} onClick={() => onNav(t.key)}>
              <div className="tile-inner" style={{ padding:"clamp(24px,4vw,36px)" }}>
                <div style={{ position:"absolute", top:16, right:16, width:40, height:40, borderRadius:"50%", background:`${t.color}20`, border:`1.5px solid ${t.color}30`, display:"flex", alignItems:"center", justifyContent:"center", fontSize:20 }}>{t.icon}</div>
                <div style={{ position:"absolute", bottom:12, left:18, width:28, height:28, borderRadius:"50%", background:`${t.color}15`, border:`1px solid ${t.color}25` }} />
                <div style={{ position:"absolute", bottom:22, left:34, width:16, height:16, borderRadius:"50%", background:`${t.color}12` }} />
                <div className="fd" style={{ fontSize:"clamp(22px,3.5vw,30px)", color:C.dark, lineHeight:1.1, marginBottom:10, marginRight:48 }}>{t.label}</div>
                <p className="fui" style={{ fontSize:11, color:`${C.dark}65`, letterSpacing:"0.04em", lineHeight:1.6 }}>{t.desc}</p>
                <div style={{ marginTop:18, display:"inline-flex", alignItems:"center", gap:6, background:t.color, color:"white", padding:"7px 14px", borderRadius:8, fontSize:11, fontFamily:"'Josefin Sans',sans-serif", fontWeight:600, letterSpacing:"0.06em", textTransform:"uppercase" }}>Open →</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════
// HEALTH — all sub-trackers
// ═══════════════════════════════════════════════════
function IronTracker() {
  const [log, setLog] = useStore("iron_log", []);
  const taken = log.filter((d) => d.taken).length;
  const todayEntry = log.find((d) => d.date === TODAY());
  const toggle = () => {
    if (todayEntry) setLog(log.map((d) => d.date===TODAY()?{...d,taken:!d.taken}:d));
    else setLog([...log, { date:TODAY(), taken:true }]);
  };
  return (
    <div className="card" style={{ padding:22 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:16 }}>
        <div><div className="fd" style={{ fontSize:20, marginBottom:4 }}>💊 Iron Supplement</div><span className="fui" style={{ fontSize:11, color:`${C.dark}60`, letterSpacing:"0.06em", textTransform:"uppercase" }}>Daily · 6 Month Course</span></div>
        <div style={{ textAlign:"right" }}><div className="fd" style={{ fontSize:32, color:C.terra }}>{taken}<span style={{ fontSize:16, color:`${C.dark}50` }}>/180</span></div><span className="fui" style={{ fontSize:10, color:`${C.dark}55`, letterSpacing:"0.08em", textTransform:"uppercase" }}>days taken</span></div>
      </div>
      <PBar val={taken} max={180} color={C.terra} />
      <div style={{ marginTop:16, display:"flex", alignItems:"center", gap:12 }}>
        <Chk on={todayEntry?.taken||false} toggle={toggle} />
        <span style={{ fontSize:14 }}>Taken today — {TODAY()}</span>
      </div>
      <p style={{ marginTop:10, fontSize:13, color:`${C.dark}60`, fontStyle:"italic" }}>{180-taken} days remaining · {Math.round((taken/180)*100)}% complete</p>
    </div>
  );
}

function VitaminDTracker() {
  const [log, setLog] = useStore("vitd_log", []);
  const getWeekStart = () => { const d = new Date(); d.setDate(d.getDate()-d.getDay()); return d.toISOString().split("T")[0]; };
  const weekKey = getWeekStart();
  const thisWeek = log.find((w) => w.week===weekKey);
  const toggle = () => {
    if (thisWeek) setLog(log.map((w) => w.week===weekKey?{...w,taken:!w.taken}:w));
    else setLog([...log, { week:weekKey, taken:true }]);
  };
  return (
    <div className="card" style={{ padding:22 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:16 }}>
        <div><div className="fd" style={{ fontSize:20, marginBottom:4 }}>☀️ Vitamin D</div><span className="fui" style={{ fontSize:11, color:`${C.dark}60`, letterSpacing:"0.06em", textTransform:"uppercase" }}>Weekly Supplement</span></div>
        <div className="fd" style={{ fontSize:28, color:C.saffron }}>{log.filter((w)=>w.taken).length} <span style={{ fontSize:14, color:`${C.dark}50` }}>weeks</span></div>
      </div>
      <div style={{ display:"flex", alignItems:"center", gap:12 }}>
        <Chk on={thisWeek?.taken||false} toggle={toggle} />
        <span style={{ fontSize:14 }}>Taken this week (w/c {weekKey})</span>
      </div>
    </div>
  );
}

function WaterTracker() {
  const [data, setData] = useStore("water_log", []);
  const goal = 2500;
  const todayEntry = data.find((d)=>d.date===TODAY()) || { date:TODAY(), amount:0 };
  const update = (val) => {
    const exists = data.find((d)=>d.date===TODAY());
    if (exists) setData(data.map((d)=>d.date===TODAY()?{...d,amount:Math.max(0,val)}:d));
    else setData([...data, { date:TODAY(), amount:Math.max(0,val) }]);
  };
  const pct = Math.min(100, Math.round((todayEntry.amount/goal)*100));
  return (
    <div className="card" style={{ padding:22 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:16 }}>
        <div><div className="fd" style={{ fontSize:20, marginBottom:4 }}>💧 Water Intake</div><span className="fui" style={{ fontSize:11, color:`${C.dark}60`, letterSpacing:"0.06em", textTransform:"uppercase" }}>Daily Goal: 2,500ml</span></div>
        <div style={{ textAlign:"right" }}><div className="fd" style={{ fontSize:28, color:C.teal }}>{todayEntry.amount}<span style={{ fontSize:14, color:`${C.dark}50` }}>ml</span></div><span className="fui" style={{ fontSize:10, color:`${C.dark}55`, textTransform:"uppercase", letterSpacing:"0.08em" }}>{pct}%</span></div>
      </div>
      <PBar val={todayEntry.amount} max={goal} color={C.teal} />
      <div style={{ marginTop:16, display:"flex", gap:8, flexWrap:"wrap" }}>
        {[250,500,-250].map((inc) => <button key={inc} className={`btn b-sm ${inc>0?"b-teal":"b-ghost"}`} onClick={() => update(todayEntry.amount+inc)}>{inc>0?`+${inc}ml`:`${inc}ml`}</button>)}
        <input type="number" className="inp" placeholder="Custom ml" style={{ width:120 }} onKeyDown={(e) => { if(e.key==="Enter"){ update(todayEntry.amount+Number(e.target.value)); e.target.value=""; }}} />
      </div>
      <div style={{ marginTop:12 }}>
        {data.slice(-7).map((d) => (
          <div key={d.date} style={{ display:"flex", alignItems:"center", gap:10, fontSize:13, marginBottom:6 }}>
            <span style={{ color:`${C.dark}60`, minWidth:80 }}>{FMT(d.date)}</span>
            <div style={{ flex:1 }}><PBar val={d.amount} max={goal} color={C.teal} /></div>
            <span style={{ color:C.teal, minWidth:55, textAlign:"right" }}>{d.amount}ml</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function MacroTracker() {
  const [entries, setEntries] = useStore("macro_log", []);
  const [goals, setGoals] = useStore("macro_goals", { calories:2000, protein:150, carbs:200, fibre:30, fats:65 });
  const [showAdd, setShowAdd] = useState(false);
  const [showGoals, setShowGoals] = useState(false);
  const [form, setForm] = useState({ name:"", calories:"", protein:"", carbs:"", fibre:"", fats:"" });
  const [draftGoals, setDraftGoals] = useState(goals);
  const todayEntries = entries.filter((e) => e.date===TODAY());
  const totals = todayEntries.reduce((acc,e) => ({ calories:acc.calories+(Number(e.calories)||0), protein:acc.protein+(Number(e.protein)||0), carbs:acc.carbs+(Number(e.carbs)||0), fibre:acc.fibre+(Number(e.fibre)||0), fats:acc.fats+(Number(e.fats)||0) }), { calories:0, protein:0, carbs:0, fibre:0, fats:0 });
  const MACROS = [
    { key:"calories", label:"Calories", unit:"kcal", color:C.terra },
    { key:"protein", label:"Protein", unit:"g", color:C.blue },
    { key:"carbs", label:"Carbs", unit:"g", color:C.saffron },
    { key:"fibre", label:"Fibre", unit:"g", color:C.olive },
    { key:"fats", label:"Fats", unit:"g", color:C.rose },
  ];
  const getWeekEval = () => {
    const days = [];
    for(let i=6;i>=0;i--){ const d=new Date(); d.setDate(d.getDate()-i); const key=d.toISOString().split("T")[0]; const de=entries.filter((e)=>e.date===key); const dt=de.reduce((acc,e)=>({calories:acc.calories+(Number(e.calories)||0),protein:acc.protein+(Number(e.protein)||0)}),{calories:0,protein:0}); days.push({date:key,...dt,logged:de.length>0}); }
    return days;
  };
  const weekData = getWeekEval();
  const loggedDays = weekData.filter((d)=>d.logged).length;
  const avgCalories = loggedDays ? Math.round(weekData.filter((d)=>d.logged).reduce((a,d)=>a+d.calories,0)/loggedDays) : 0;
  const weekPass = loggedDays>=5 && avgCalories>=goals.calories*0.85 && avgCalories<=goals.calories*1.15;
  return (
    <div className="card" style={{ padding:22 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:18 }}>
        <div className="fd" style={{ fontSize:20 }}>🥗 Macro Tracker</div>
        <div style={{ display:"flex", gap:8 }}>
          <button className="btn b-ghost b-sm" onClick={() => { setDraftGoals(goals); setShowGoals(true); }}>Set Goals</button>
          <button className="btn b-terra b-sm" onClick={() => setShowAdd(true)}>+ Log Food</button>
        </div>
      </div>
      <div style={{ marginBottom:18 }}>
        <Label>Today's Progress</Label>
        {MACROS.map((m) => (
          <div key={m.key} style={{ marginBottom:8 }}>
            <div style={{ display:"flex", justifyContent:"space-between", fontSize:13, marginBottom:4 }}><span style={{ color:`${C.dark}80` }}>{m.label}</span><span style={{ color:m.color, fontWeight:600 }}>{totals[m.key]}{m.unit} / {goals[m.key]}{m.unit}</span></div>
            <PBar val={totals[m.key]} max={goals[m.key]} color={m.color} />
          </div>
        ))}
      </div>
      {todayEntries.length>0 && <div style={{ marginBottom:16 }}><Label>Today's Food Log</Label>{todayEntries.map((e) => (<div key={e.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 12px", background:`${C.dark}05`, borderRadius:8, marginBottom:6, fontSize:13 }}><span style={{ fontWeight:600 }}>{e.name}</span><div style={{ display:"flex", gap:10, color:`${C.dark}70` }}><span>{e.calories}kcal</span><span>{e.protein}g P</span><button className="btn b-danger b-sm" style={{ padding:"2px 6px", fontSize:10 }} onClick={() => setEntries(entries.filter((x)=>x.id!==e.id))}>×</button></div></div>))}</div>}
      <div style={{ background:weekPass?`${C.olive}12`:`${C.terra}12`, borderRadius:12, padding:14, border:`1.5px solid ${weekPass?C.olive:C.terra}25` }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}><span className="fui" style={{ fontSize:12, fontWeight:600, letterSpacing:"0.05em", textTransform:"uppercase", color:weekPass?C.olive:C.terra }}>{weekPass?"✓ On Track This Week":"⚠ Needs Attention"}</span><Badge color={weekPass?C.olive:C.terra}>{loggedDays}/7 days logged</Badge></div>
        <p style={{ fontSize:13, color:`${C.dark}75`, fontStyle:"italic" }}>{weekPass?"Great consistency! Your average calorie intake is within range.":`Logged ${loggedDays} of 7 days. Average: ${avgCalories}kcal vs goal ${goals.calories}kcal.`}</p>
      </div>
      {showAdd && <Modal title="Log Food" onClose={() => setShowAdd(false)}><div style={{ display:"grid", gap:12 }}><div><Label>Food / Meal Name</Label><input className="inp" value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})} placeholder="e.g. Chicken breast + rice" /></div><div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>{MACROS.map((m) => <div key={m.key}><Label>{m.label} ({m.unit})</Label><input type="number" className="inp" value={form[m.key]} onChange={(e)=>setForm({...form,[m.key]:e.target.value})} placeholder="0" /></div>)}</div><div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}><button className="btn b-ghost" onClick={()=>setShowAdd(false)}>Cancel</button><button className="btn b-terra" onClick={()=>{ if(form.name){setEntries([...entries,{id:uid(),date:TODAY(),...form}]);setForm({name:"",calories:"",protein:"",carbs:"",fibre:"",fats:""});setShowAdd(false);} }}>Log Food</button></div></div></Modal>}
      {showGoals && <Modal title="Set Macro Goals" onClose={()=>setShowGoals(false)}><div style={{ display:"grid", gap:12 }}>{MACROS.map((m) => <div key={m.key}><Label>{m.label} ({m.unit}/day)</Label><input type="number" className="inp" value={draftGoals[m.key]} onChange={(e)=>setDraftGoals({...draftGoals,[m.key]:Number(e.target.value)})} /></div>)}<div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}><button className="btn b-ghost" onClick={()=>setShowGoals(false)}>Cancel</button><button className="btn b-terra" onClick={()=>{setGoals(draftGoals);setShowGoals(false);}}>Save Goals</button></div></div></Modal>}
    </div>
  );
}

function GymTracker() {
  const [log, setLog] = useStore("gym_log", []);
  const [showLog, setShowLog] = useState(false);
  const [activeTab, setActiveTab] = useState("Today");
  const todaySplit = WORKOUT_SPLIT[new Date().getDay()===0?6:new Date().getDay()-1];
  const isRest = todaySplit.day==="Saturday"||todaySplit.day==="Sunday";
  const [form, setForm] = useState({ date:TODAY(), duration:"", completed:true, notes:"", exercises:[{name:"",sets:"",reps:"",weight:""}] });
  const addEx = () => setForm({...form,exercises:[...form.exercises,{name:"",sets:"",reps:"",weight:""}]});
  const updEx = (i,f,v) => { const ex=[...form.exercises]; ex[i]={...ex[i],[f]:v}; setForm({...form,exercises:ex}); };
  const remEx = (i) => setForm({...form,exercises:form.exercises.filter((_,idx)=>idx!==i)});
  const saveSession = () => {
    if(!form.date) return;
    const exists = log.find((l)=>l.date===form.date);
    if(exists) setLog(log.map((l)=>l.date===form.date?{...l,...form,id:l.id}:l));
    else setLog([{id:uid(),...form},...log]);
    setShowLog(false);
  };
  const sorted = [...log].sort((a,b)=>b.date.localeCompare(a.date));
  const allExercises = [...new Set(log.flatMap((s)=>s.exercises?.map((e)=>e.name)||[]).filter(Boolean))];
  const [selEx, setSelEx] = useState("");
  const progressData = log.filter((s)=>s.exercises?.some((e)=>e.name===selEx)).sort((a,b)=>a.date.localeCompare(b.date)).map((s) => { const ex=s.exercises.find((e)=>e.name===selEx); return {date:s.date.slice(5),weight:Number(ex?.weight)||0,reps:Number(ex?.reps)||0}; });
  const todayLogged = log.find((l)=>l.date===TODAY());
  return (
    <div className="card" style={{ padding:22 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:16 }}>
        <div><div className="fd" style={{ fontSize:20, marginBottom:4 }}>🏋️ Gym Tracker</div><div style={{ display:"flex", gap:8, alignItems:"center" }}><Badge color={isRest?C.rose:C.olive}>{isRest?"Rest Day":todaySplit.day}</Badge>{!isRest&&<span style={{ fontSize:13, color:`${C.dark}70`, fontStyle:"italic" }}>{todaySplit.label}</span>}</div></div>
        {!isRest&&<button className="btn b-terra b-sm" onClick={()=>{ setForm({date:TODAY(),duration:"",completed:true,notes:"",exercises:[{name:"",sets:"",reps:"",weight:""}]}); setShowLog(true); }}>+ Log Session</button>}
      </div>
      <SubTabs tabs={["Today","History","Progress"]} active={activeTab} onChange={setActiveTab} />
      {activeTab==="Today"&&(isRest?<Empty icon="🛋️" msg="Rest day — recover well." />:<div>{todayLogged?<div><Badge color={C.olive}>✓ Session logged</Badge><div style={{ marginTop:12 }}>{todayLogged.exercises?.filter((e)=>e.name).map((e,i)=><div key={i} style={{ fontSize:13, padding:"6px 0", borderBottom:`1px solid ${C.dark}08`, display:"flex", gap:16 }}><span style={{ fontWeight:600, minWidth:130 }}>{e.name}</span><span style={{ color:`${C.dark}70` }}>{e.sets}s · {e.reps}r · {e.weight}kg</span></div>)}</div><button className="btn b-ghost b-sm" style={{ marginTop:12 }} onClick={()=>{setForm({...todayLogged});setShowLog(true);}}>Edit</button></div>:<Empty icon="📋" msg="No session logged yet today." />}</div>)}
      {activeTab==="History"&&(sorted.length===0?<Empty icon="📚" msg="No sessions logged yet." />:sorted.slice(0,10).map((s)=><div key={s.id} style={{ padding:"12px 14px", background:`${C.dark}04`, borderRadius:12, marginBottom:8 }}><div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:6 }}><span className="fd" style={{ fontSize:15 }}>{FMT(s.date)}</span><div style={{ display:"flex", gap:8 }}>{s.duration&&<Badge color={C.blue}>{s.duration} min</Badge>}<button className="btn b-danger b-sm" onClick={()=>setLog(log.filter((l)=>l.id!==s.id))}>×</button></div></div>{s.exercises?.filter((e)=>e.name).map((e,i)=><div key={i} style={{ fontSize:12, color:`${C.dark}70`, display:"flex", gap:12 }}><span style={{ fontWeight:600 }}>{e.name}</span><span>{e.sets&&`${e.sets}s`} {e.reps&&`${e.reps}r`} {e.weight&&`${e.weight}kg`}</span></div>)}{s.notes&&<p style={{ fontSize:12, fontStyle:"italic", color:`${C.dark}60`, marginTop:6 }}>{s.notes}</p>}</div>))}
      {activeTab==="Progress"&&<div><div style={{ marginBottom:14 }}><Label>Track an exercise</Label><select className="inp" value={selEx} onChange={(e)=>setSelEx(e.target.value)}><option value="">Select exercise...</option>{allExercises.map((e)=><option key={e} value={e}>{e}</option>)}</select></div>{selEx&&progressData.length>1?<ResponsiveContainer width="100%" height={200}><LineChart data={progressData}><CartesianGrid strokeDasharray="3 3" stroke={`${C.dark}10`} /><XAxis dataKey="date" tick={{fontSize:11}} /><YAxis tick={{fontSize:11}} /><Tooltip /><Line type="monotone" dataKey="weight" stroke={C.terra} strokeWidth={2} dot={{fill:C.terra,r:4}} name="Weight (kg)" /></LineChart></ResponsiveContainer>:selEx?<Empty icon="📈" msg="Log at least 2 sessions with this exercise." />:<Empty icon="🏋️" msg="Select an exercise to view progressive overload." />}</div>}
      {showLog&&<Modal title="Log Gym Session" onClose={()=>setShowLog(false)} wide><div style={{ display:"grid", gap:14 }}><div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}><div><Label>Date</Label><input type="date" className="inp" value={form.date} onChange={(e)=>setForm({...form,date:e.target.value})} /></div><div><Label>Duration (min)</Label><input type="number" className="inp" value={form.duration} onChange={(e)=>setForm({...form,duration:e.target.value})} placeholder="e.g. 60" /></div></div><div><div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}><Label>Exercises</Label><button className="btn b-ghost b-sm" onClick={addEx}>+ Add</button></div>{form.exercises.map((ex,i)=><div key={i} style={{ display:"grid", gridTemplateColumns:"2fr 1fr 1fr 1fr auto", gap:6, marginBottom:8, alignItems:"center" }}><input className="inp" placeholder="Exercise" value={ex.name} onChange={(e)=>updEx(i,"name",e.target.value)} /><input type="number" className="inp" placeholder="Sets" value={ex.sets} onChange={(e)=>updEx(i,"sets",e.target.value)} /><input type="number" className="inp" placeholder="Reps" value={ex.reps} onChange={(e)=>updEx(i,"reps",e.target.value)} /><input type="number" className="inp" placeholder="kg" value={ex.weight} onChange={(e)=>updEx(i,"weight",e.target.value)} /><button className="btn b-danger b-sm" onClick={()=>remEx(i)}>×</button></div>)}</div><div><Label>Notes</Label><textarea className="inp" value={form.notes} onChange={(e)=>setForm({...form,notes:e.target.value})} placeholder="How did it feel?" /></div><div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}><button className="btn b-ghost" onClick={()=>setShowLog(false)}>Cancel</button><button className="btn b-terra" onClick={saveSession}>Save Session</button></div></div></Modal>}
    </div>
  );
}

function BodyTracker() {
  const [entries, setEntries] = useStore("body_entries", []);
  const [showAdd, setShowAdd] = useState(false);
  const [activeTab, setActiveTab] = useState("Measurements");
  const [form, setForm] = useState({ date:TODAY(), weight:"", waist:"", hips:"", arm:"", thigh:"", notes:"" });
  const METRICS = ["weight","waist","hips","arm","thigh"];
  const LABELS = { weight:"Weight (kg)", waist:"Waist (cm)", hips:"Hips (cm)", arm:"Arm (cm)", thigh:"Thigh (cm)" };
  const COLORS = { weight:C.terra, waist:C.blue, hips:C.rose, arm:C.saffron, thigh:C.teal };
  const sorted = [...entries].sort((a,b)=>b.date.localeCompare(a.date));
  const chartData = [...entries].sort((a,b)=>a.date.localeCompare(b.date)).map((e)=>({date:e.date.slice(5),...e}));
  const save = () => {
    const exists = entries.find((e)=>e.date===form.date);
    if(exists) setEntries(entries.map((e)=>e.date===form.date?{...form,id:e.id}:e));
    else setEntries([...entries,{id:uid(),...form}]);
    setShowAdd(false);
  };
  return (
    <div className="card" style={{ padding:22 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
        <div><div className="fd" style={{ fontSize:20 }}>📐 Body Tracking</div><p style={{ fontSize:13, color:`${C.dark}65`, fontStyle:"italic" }}>Measurements every 2 weeks · Photos monthly</p></div>
        <button className="btn b-terra b-sm" onClick={()=>setShowAdd(true)}>+ Log</button>
      </div>
      <SubTabs tabs={["Measurements","Charts","Photos"]} active={activeTab} onChange={setActiveTab} />
      {activeTab==="Measurements"&&(sorted.length===0?<Empty icon="📏" msg="No measurements logged yet." />:sorted.slice(0,6).map((e)=><div key={e.id} style={{ padding:"12px 14px", background:`${C.dark}04`, borderRadius:12, marginBottom:8 }}><div style={{ display:"flex", justifyContent:"space-between", marginBottom:6 }}><span className="fd" style={{ fontSize:15 }}>{FMT(e.date)}</span><button className="btn b-danger b-sm" onClick={()=>setEntries(entries.filter((x)=>x.id!==e.id))}>×</button></div><div style={{ display:"flex", gap:8, flexWrap:"wrap" }}>{METRICS.filter((m)=>e[m]).map((m)=><span key={m} className="badge" style={{ background:`${COLORS[m]}15`, color:COLORS[m] }}>{LABELS[m].split(" ")[0]}: {e[m]}</span>)}</div>{e.notes&&<p style={{ fontSize:12, fontStyle:"italic", color:`${C.dark}60`, marginTop:6 }}>{e.notes}</p>}</div>))}
      {activeTab==="Charts"&&(chartData.length<2?<Empty icon="📈" msg="Log at least 2 entries to see charts." />:METRICS.map((m)=><div key={m} style={{ marginBottom:20 }}><Label>{LABELS[m]}</Label><ResponsiveContainer width="100%" height={160}><LineChart data={chartData.filter((d)=>d[m])}><CartesianGrid strokeDasharray="3 3" stroke={`${C.dark}10`} /><XAxis dataKey="date" tick={{fontSize:10}} /><YAxis tick={{fontSize:10}} domain={["auto","auto"]} /><Tooltip /><Line type="monotone" dataKey={m} stroke={COLORS[m]} strokeWidth={2} dot={{fill:COLORS[m],r:4}} /></LineChart></ResponsiveContainer></div>))}
      {activeTab==="Photos"&&<PhotoGallery folder="body" label="Progress Photos (monthly)" />}
      {showAdd&&<Modal title="Log Measurements" onClose={()=>setShowAdd(false)}><div style={{ display:"grid", gap:12 }}><div><Label>Date</Label><input type="date" className="inp" value={form.date} onChange={(e)=>setForm({...form,date:e.target.value})} /></div><div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>{METRICS.map((m)=><div key={m}><Label>{LABELS[m]}</Label><input type="number" className="inp" value={form[m]} onChange={(e)=>setForm({...form,[m]:e.target.value})} placeholder="0" /></div>)}</div><div><Label>Notes</Label><textarea className="inp" value={form.notes} onChange={(e)=>setForm({...form,notes:e.target.value})} /></div><div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}><button className="btn b-ghost" onClick={()=>setShowAdd(false)}>Cancel</button><button className="btn b-terra" onClick={save}>Save</button></div></div></Modal>}
    </div>
  );
}

function SkincareTracker() {
  const [amItems, setAmItems] = useStore("skincare_am", ["Cleanse","Vitamin C serum","Moisturiser","SPF"]);
  const [pmItems, setPmItems] = useStore("skincare_pm", ["Double cleanse","Toner","Retinol","Night cream"]);
  const [amLog, setAmLog] = useStore("skincare_am_log", {});
  const [pmLog, setPmLog] = useStore("skincare_pm_log", {});
  const [products, setProducts] = useStore("skincare_products", []);
  const [activeTab, setActiveTab] = useState("AM Routine");
  const [newItem, setNewItem] = useState("");
  const [showAddProd, setShowAddProd] = useState(false);
  const [np, setNp] = useState({ name:"", category:"", notes:"" });
  const todayKey = TODAY();
  const amToday = amLog[todayKey]||{};
  const pmToday = pmLog[todayKey]||{};
  const RoutineList = ({ items, setItems, log, toggle, label, color }) => {
    const done = items.filter((i)=>log[i]).length;
    return <div><div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:14 }}><div><div className="fd" style={{ fontSize:17 }}>{label}</div><span style={{ fontSize:12, color }}>{done}/{items.length} complete</span></div></div><div style={{ display:"grid", gap:8, marginBottom:14 }}>{items.map((item)=><div key={item} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 14px", background:log[item]?`${color}10`:`${C.dark}04`, borderRadius:10, border:`1.5px solid ${log[item]?color+"25":"transparent"}`, transition:"all 0.2s" }}><Chk on={log[item]||false} toggle={()=>toggle(item)} /><span style={{ fontSize:14, flex:1, textDecoration:log[item]?"line-through":"none", color:log[item]?`${C.dark}70`:C.dark }}>{item}</span><button className="btn b-danger b-sm" style={{ padding:"2px 6px" }} onClick={()=>setItems(items.filter((i)=>i!==item))}>×</button></div>)}</div><div style={{ display:"flex", gap:8 }}><input className="inp" placeholder={`Add ${label} step...`} value={newItem} onChange={(e)=>setNewItem(e.target.value)} onKeyDown={(e)=>{if(e.key==="Enter"&&newItem.trim()){setItems([...items,newItem.trim()]);setNewItem("");}}} style={{ flex:1 }} /><button className="btn b-ghost b-sm" onClick={()=>{if(newItem.trim()){setItems([...items,newItem.trim()]);setNewItem("");}}}>Add</button></div></div>;
  };
  return (
    <div className="card" style={{ padding:22 }}>
      <div className="fd" style={{ fontSize:20, marginBottom:16 }}>✨ Skincare</div>
      <SubTabs tabs={["AM Routine","PM Routine","Products","Photos"]} active={activeTab} onChange={setActiveTab} />
      {activeTab==="AM Routine"&&<RoutineList items={amItems} setItems={setAmItems} log={amToday} toggle={(item)=>setAmLog({...amLog,[todayKey]:{...amToday,[item]:!amToday[item]}})} label="AM Routine" color={C.saffron} />}
      {activeTab==="PM Routine"&&<RoutineList items={pmItems} setItems={setPmItems} log={pmToday} toggle={(item)=>setPmLog({...pmLog,[todayKey]:{...pmToday,[item]:!pmToday[item]}})} label="PM Routine" color={C.blue} />}
      {activeTab==="Products"&&<div><div style={{ display:"flex", justifyContent:"flex-end", marginBottom:14 }}><button className="btn b-terra b-sm" onClick={()=>setShowAddProd(true)}>+ Add Product</button></div>{products.length===0?<Empty icon="🧴" msg="Add your skincare products here." />:products.map((p)=><div key={p.id} style={{ padding:"10px 14px", background:`${C.dark}04`, borderRadius:10, marginBottom:8, display:"flex", justifyContent:"space-between", alignItems:"center" }}><div><div style={{ fontWeight:600, fontSize:14 }}>{p.name}</div>{p.category&&<Badge color={C.saffron}>{p.category}</Badge>}{p.notes&&<p style={{ fontSize:12, color:`${C.dark}60`, marginTop:4, fontStyle:"italic" }}>{p.notes}</p>}</div><button className="btn b-danger b-sm" onClick={()=>setProducts(products.filter((x)=>x.id!==p.id))}>×</button></div>)}{showAddProd&&<Modal title="Add Product" onClose={()=>setShowAddProd(false)}><div style={{ display:"grid", gap:12 }}><div><Label>Product Name</Label><input className="inp" value={np.name} onChange={(e)=>setNp({...np,name:e.target.value})} /></div><div><Label>Category</Label><input className="inp" value={np.category} onChange={(e)=>setNp({...np,category:e.target.value})} placeholder="AM / PM / Both" /></div><div><Label>Notes</Label><textarea className="inp" value={np.notes} onChange={(e)=>setNp({...np,notes:e.target.value})} /></div><div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}><button className="btn b-ghost" onClick={()=>setShowAddProd(false)}>Cancel</button><button className="btn b-terra" onClick={()=>{if(np.name){setProducts([...products,{id:uid(),...np}]);setNp({name:"",category:"",notes:""});setShowAddProd(false);}}}>Save</button></div></div></Modal>}</div>}
      {activeTab==="Photos"&&<PhotoGallery folder="skincare" label="Skin Progress Photos" />}
    </div>
  );
}

function OralHealthTracker() {
  const [routineItems, setRoutineItems] = useStore("oral_routine", ["Brush (morning)","Floss","Mouthwash","Brush (evening)","Tongue scrape"]);
  const [log, setLog] = useStore("oral_log", {});
  const [notes, setNotes] = useStore("oral_notes", []);
  const [newItem, setNewItem] = useState("");
  const [noteText, setNoteText] = useState("");
  const todayLog = log[TODAY()]||{};
  const done = routineItems.filter((i)=>todayLog[i]).length;
  return (
    <div className="card" style={{ padding:22 }}>
      <div className="fd" style={{ fontSize:20, marginBottom:4 }}>🦷 Oral Health</div>
      <div style={{ marginBottom:16 }}><span style={{ fontSize:12, color:C.blue }}>{done}/{routineItems.length} steps today</span><div style={{ marginTop:6 }}><PBar val={done} max={routineItems.length} color={C.blue} /></div></div>
      <div style={{ display:"grid", gap:8, marginBottom:14 }}>{routineItems.map((item)=><div key={item} style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 14px", background:todayLog[item]?`${C.blue}08`:`${C.dark}04`, borderRadius:10, border:`1.5px solid ${todayLog[item]?C.blue+"25":"transparent"}` }}><Chk on={todayLog[item]||false} toggle={()=>setLog({...log,[TODAY()]:{...todayLog,[item]:!todayLog[item]}})} /><span style={{ fontSize:14, flex:1, textDecoration:todayLog[item]?"line-through":"none", color:todayLog[item]?`${C.dark}70`:C.dark }}>{item}</span><button className="btn b-danger b-sm" style={{ padding:"2px 6px" }} onClick={()=>setRoutineItems(routineItems.filter((i)=>i!==item))}>×</button></div>)}</div>
      <div style={{ display:"flex", gap:8, marginBottom:20 }}><input className="inp" placeholder="Add routine step..." value={newItem} onChange={(e)=>setNewItem(e.target.value)} onKeyDown={(e)=>{if(e.key==="Enter"&&newItem.trim()){setRoutineItems([...routineItems,newItem.trim()]);setNewItem("");}}} style={{ flex:1 }} /><button className="btn b-ghost b-sm" onClick={()=>{if(newItem.trim()){setRoutineItems([...routineItems,newItem.trim()]);setNewItem("");}}}>Add</button></div>
      <Divider />
      <div className="fd" style={{ fontSize:16, marginBottom:10 }}>Notes</div>
      <div style={{ display:"flex", gap:8, marginBottom:12 }}><input className="inp" placeholder="Add a note..." value={noteText} onChange={(e)=>setNoteText(e.target.value)} style={{ flex:1 }} onKeyDown={(e)=>{if(e.key==="Enter"&&noteText.trim()){setNotes([{id:uid(),date:TODAY(),text:noteText.trim()},...notes]);setNoteText("");}}} /><button className="btn b-blue b-sm" onClick={()=>{if(noteText.trim()){setNotes([{id:uid(),date:TODAY(),text:noteText.trim()},...notes]);setNoteText("");}}}>+</button></div>
      {notes.slice(0,5).map((n)=><div key={n.id} style={{ fontSize:13, padding:"8px 12px", background:`${C.dark}04`, borderRadius:8, marginBottom:6, display:"flex", justifyContent:"space-between" }}><span><span style={{ color:`${C.dark}50`, marginRight:8 }}>{FMT(n.date)}</span>{n.text}</span><button className="btn b-danger b-sm" style={{ padding:"1px 5px" }} onClick={()=>setNotes(notes.filter((x)=>x.id!==n.id))}>×</button></div>)}
    </div>
  );
}

function HealthSection() {
  const [tab, setTab] = useState("Iron");
  const tabs = ["Iron","Vitamin D","Water","Macros","Gym","Body","Skincare","Oral"];
  return (
    <div style={{ maxWidth:860, margin:"0 auto", padding:"24px 20px" }} className="a-fade">
      <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:20 }}>
        <span style={{ fontSize:32 }}>🫀</span>
        <div><h1 className="fd" style={{ fontSize:32, lineHeight:1 }}>Health & Wellness</h1><p style={{ fontSize:14, color:`${C.dark}65`, fontStyle:"italic" }}>Your body is your home. Tend to it daily.</p></div>
      </div>
      <div style={{ overflowX:"auto", paddingBottom:4 }}>
        <div style={{ display:"flex", gap:4, padding:"4px", background:"#2A181008", borderRadius:12, width:"fit-content", minWidth:"100%", marginBottom:20 }}>
          {tabs.map((t)=><button key={t} className={`stab ${tab===t?"on":""}`} onClick={()=>setTab(t)}>{t}</button>)}
        </div>
      </div>
      {tab==="Iron"&&<IronTracker />}
      {tab==="Vitamin D"&&<VitaminDTracker />}
      {tab==="Water"&&<WaterTracker />}
      {tab==="Macros"&&<MacroTracker />}
      {tab==="Gym"&&<GymTracker />}
      {tab==="Body"&&<BodyTracker />}
      {tab==="Skincare"&&<SkincareTracker />}
      {tab==="Oral"&&<OralHealthTracker />}
    </div>
  );
}

// ═══════════════════════════════════════════════════
// FINANCE SECTION
// ═══════════════════════════════════════════════════
function FinanceSection() {
  const [tab, setTab] = useState("Overview");
  const [budget, setBudget] = useStore("budget", { income:"", standardBank:{}, capitec:{}, fixed:[] });
  const [spending, setSpending] = useStore("spending_log", []);
  const [pots, setPots] = useStore("savings_pots", []);
  const [creditLog, setCreditLog] = useStore("credit_log", []);
  const getFinancialMonth = () => { const now=new Date(); const day=now.getDate(); if(day>=25) return `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`; const prev=new Date(now.getFullYear(),now.getMonth()-1,1); return `${prev.getFullYear()}-${String(prev.getMonth()+1).padStart(2,"0")}`; };
  const currentMonth = getFinancialMonth();
  const monthSpending = spending.filter((s)=>s.month===currentMonth);
  const totalSpent = monthSpending.reduce((a,s)=>a+(Number(s.amount)||0),0);
  const income = Number(budget.income)||0;
  return (
    <div style={{ maxWidth:860, margin:"0 auto", padding:"24px 20px" }} className="a-fade">
      <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:20 }}><span style={{ fontSize:32 }}>💛</span><div><h1 className="fd" style={{ fontSize:32, lineHeight:1 }}>Finances</h1><p style={{ fontSize:14, color:`${C.dark}65`, fontStyle:"italic" }}>Financial month resets on the 25th · ZAR (R)</p></div></div>
      <div style={{ overflowX:"auto", paddingBottom:4, marginBottom:20 }}><div style={{ display:"flex", gap:4, padding:"4px", background:"#2A181008", borderRadius:12, width:"fit-content" }}>{["Overview","Budget Setup","Spending Log","Savings Pots","Credit Score"].map((t)=><button key={t} className={`stab ${tab===t?"on":""}`} onClick={()=>setTab(t)}>{t}</button>)}</div></div>
      {tab==="Overview"&&<FinanceOverview monthSpending={monthSpending} income={income} totalSpent={totalSpent} currentMonth={currentMonth} />}
      {tab==="Budget Setup"&&<BudgetSetup budget={budget} setBudget={setBudget} />}
      {tab==="Spending Log"&&<SpendingLog spending={spending} setSpending={setSpending} currentMonth={currentMonth} />}
      {tab==="Savings Pots"&&<SavingsPots pots={pots} setPots={setPots} />}
      {tab==="Credit Score"&&<CreditScore log={creditLog} setLog={setCreditLog} />}
    </div>
  );
}

function FinanceOverview({ monthSpending, income, totalSpent, currentMonth }) {
  const remaining = income - totalSpent;
  const byCategory = monthSpending.reduce((acc,s) => { acc[s.category]=(acc[s.category]||0)+Number(s.amount); return acc; }, {});
  const PIE_COLORS = [C.terra,C.blue,C.olive,C.teal,C.rose,C.saffron,"#8B5CF6","#EC4899"];
  const pieData = Object.entries(byCategory).map(([name,value])=>({name,value}));
  const noSpendDays = () => { const days=new Set(monthSpending.map((s)=>s.date)); const allDays=[]; const start=new Date(currentMonth+"-25"); const now=new Date(); for(let d=new Date(start);d<=now;d.setDate(d.getDate()+1)) allDays.push(d.toISOString().split("T")[0]); return allDays.filter((d)=>!days.has(d)).length; };
  return (
    <div style={{ display:"grid", gap:16 }}>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))", gap:12 }}>
        {[{label:"Monthly Income",val:`R ${income.toLocaleString()}`,color:C.olive},{label:"Total Spent",val:`R ${totalSpent.toLocaleString()}`,color:C.terra},{label:"Remaining",val:`R ${remaining.toLocaleString()}`,color:remaining>=0?C.blue:C.terra},{label:"No-Spend Days",val:`${noSpendDays()} days`,color:C.teal}].map((s)=><div key={s.label} className="card" style={{ padding:"16px 18px" }}><div className="fui" style={{ fontSize:10, color:`${C.dark}60`, letterSpacing:"0.08em", textTransform:"uppercase", marginBottom:6 }}>{s.label}</div><div className="fd" style={{ fontSize:24, color:s.color }}>{s.val}</div></div>)}
      </div>
      {pieData.length>0&&<div className="card" style={{ padding:20 }}><div className="fd" style={{ fontSize:18, marginBottom:16 }}>Spending by Category</div><div style={{ display:"flex", alignItems:"center", gap:16, flexWrap:"wrap" }}><ResponsiveContainer width={200} height={200}><PieChart><Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} dataKey="value">{pieData.map((_,i)=><Cell key={i} fill={PIE_COLORS[i%PIE_COLORS.length]} />)}</Pie><Tooltip formatter={(v)=>`R ${v.toLocaleString()}`} /></PieChart></ResponsiveContainer><div style={{ flex:1 }}>{pieData.map((d,i)=><div key={d.name} style={{ display:"flex", alignItems:"center", gap:8, marginBottom:6, fontSize:13 }}><div style={{ width:10, height:10, borderRadius:"50%", background:PIE_COLORS[i%PIE_COLORS.length], flexShrink:0 }} /><span style={{ flex:1 }}>{d.name}</span><span style={{ color:`${C.dark}70`, fontWeight:600 }}>R {d.value.toLocaleString()}</span></div>)}</div></div></div>}
    </div>
  );
}

function BudgetSetup({ budget, setBudget }) {
  const [draft, setDraft] = useState({...budget});
  const [newFixed, setNewFixed] = useState({ name:"", amount:"" });
  return (
    <div style={{ display:"grid", gap:16 }}>
      <div className="card" style={{ padding:22 }}><div className="fd" style={{ fontSize:18, marginBottom:16 }}>Monthly Income</div><div><Label>Total Income (R)</Label><input type="number" className="inp" value={draft.income} onChange={(e)=>setDraft({...draft,income:e.target.value})} placeholder="e.g. 15000" /></div></div>
      <div className="card" style={{ padding:22 }}><div className="fd" style={{ fontSize:18, marginBottom:4 }}>Standard Bank — Main Account</div><p style={{ fontSize:13, color:`${C.dark}60`, fontStyle:"italic", marginBottom:16 }}>Adult / essential spending</p><div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>{["Rent","Groceries","Petrol","Insurance","Utilities","Other"].map((cat)=><div key={cat}><Label>{cat} (R)</Label><input type="number" className="inp" value={draft.standardBank?.[cat]||""} onChange={(e)=>setDraft({...draft,standardBank:{...draft.standardBank,[cat]:e.target.value}})} placeholder="0" /></div>)}</div></div>
      <div className="card" style={{ padding:22 }}><div className="fd" style={{ fontSize:18, marginBottom:4 }}>Capitec — Petty Cash</div><p style={{ fontSize:13, color:`${C.dark}60`, fontStyle:"italic", marginBottom:16 }}>Social, takeout, personal</p><div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>{["Social","Takeout","Clothing","Entertainment","Other"].map((cat)=><div key={cat}><Label>{cat} (R)</Label><input type="number" className="inp" value={draft.capitec?.[cat]||""} onChange={(e)=>setDraft({...draft,capitec:{...draft.capitec,[cat]:e.target.value}})} placeholder="0" /></div>)}</div></div>
      <div className="card" style={{ padding:22 }}><div className="fd" style={{ fontSize:18, marginBottom:16 }}>Fixed Expenses</div>{(draft.fixed||[]).map((f)=><div key={f.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"8px 12px", background:`${C.dark}04`, borderRadius:8, marginBottom:8, fontSize:13 }}><span>{f.name}</span><span style={{ color:C.terra, fontWeight:600 }}>R {Number(f.amount).toLocaleString()}</span><button className="btn b-danger b-sm" style={{ padding:"2px 6px" }} onClick={()=>setDraft({...draft,fixed:draft.fixed.filter((x)=>x.id!==f.id)})}>×</button></div>)}<div style={{ display:"grid", gridTemplateColumns:"1fr 1fr auto", gap:8, marginTop:12 }}><input className="inp" placeholder="Name (e.g. Netflix)" value={newFixed.name} onChange={(e)=>setNewFixed({...newFixed,name:e.target.value})} /><input type="number" className="inp" placeholder="Amount (R)" value={newFixed.amount} onChange={(e)=>setNewFixed({...newFixed,amount:e.target.value})} /><button className="btn b-terra" onClick={()=>{if(newFixed.name&&newFixed.amount){setDraft({...draft,fixed:[...(draft.fixed||[]),{id:uid(),...newFixed}]});setNewFixed({name:"",amount:""});}}}>Add</button></div></div>
      <button className="btn b-olive" style={{ justifySelf:"flex-end" }} onClick={()=>setBudget(draft)}>Save Budget</button>
    </div>
  );
}

function SpendingLog({ spending, setSpending, currentMonth }) {
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ date:TODAY(), description:"", amount:"", category:"Groceries", account:"Standard Bank", redundant:false });
  const CATS = ["Groceries","Petrol","Social","Takeout","Clothing","Entertainment","Insurance","Subscriptions","Utilities","Other"];
  const monthEntries = spending.filter((s)=>s.month===currentMonth).sort((a,b)=>b.date.localeCompare(a.date));
  const totalSpent = monthEntries.reduce((a,s)=>a+(Number(s.amount)||0),0);
  const add = () => {
    if(!form.description||!form.amount) return;
    setSpending([...spending,{id:uid(),month:currentMonth,...form}]);
    setForm({date:TODAY(),description:"",amount:"",category:"Groceries",account:"Standard Bank",redundant:false});
    setShowAdd(false);
  };
  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}><div><div className="fd" style={{ fontSize:20 }}>Spending Log</div><span style={{ fontSize:13, color:`${C.dark}60` }}>Month: {currentMonth} · Total: <strong style={{ color:C.terra }}>R {totalSpent.toLocaleString()}</strong></span></div><button className="btn b-terra b-sm" onClick={()=>setShowAdd(true)}>+ Add Expense</button></div>
      {monthEntries.length===0?<Empty icon="💸" msg="No expenses logged this month yet." />:<div style={{ display:"grid", gap:8 }}>{monthEntries.map((s)=><div key={s.id} className="card" style={{ padding:"12px 16px", display:"flex", justifyContent:"space-between", alignItems:"center" }}><div style={{ flex:1 }}><div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:4 }}><span style={{ fontWeight:600, fontSize:14 }}>{s.description}</span>{s.redundant&&<Badge color={C.rose}>Redundant</Badge>}</div><div style={{ display:"flex", gap:8, fontSize:12, color:`${C.dark}65` }}><span>{FMT(s.date)}</span><span>·</span><span>{s.category}</span><span>·</span><span>{s.account}</span></div></div><div style={{ display:"flex", alignItems:"center", gap:10 }}><span className="fd" style={{ fontSize:17, color:C.terra }}>R {Number(s.amount).toLocaleString()}</span><button className="btn b-danger b-sm" style={{ padding:"3px 7px" }} onClick={()=>setSpending(spending.filter((x)=>x.id!==s.id))}>×</button></div></div>)}</div>}
      {showAdd&&<Modal title="Log Expense" onClose={()=>setShowAdd(false)}><div style={{ display:"grid", gap:12 }}><div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}><div><Label>Date</Label><input type="date" className="inp" value={form.date} onChange={(e)=>setForm({...form,date:e.target.value})} /></div><div><Label>Amount (R)</Label><input type="number" className="inp" value={form.amount} onChange={(e)=>setForm({...form,amount:e.target.value})} placeholder="0.00" /></div></div><div><Label>Description</Label><input className="inp" value={form.description} onChange={(e)=>setForm({...form,description:e.target.value})} /></div><div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}><div><Label>Category</Label><select className="inp" value={form.category} onChange={(e)=>setForm({...form,category:e.target.value})}>{CATS.map((c)=><option key={c}>{c}</option>)}</select></div><div><Label>Account</Label><select className="inp" value={form.account} onChange={(e)=>setForm({...form,account:e.target.value})}><option>Standard Bank</option><option>Capitec</option></select></div></div><div style={{ display:"flex", alignItems:"center", gap:10 }}><Chk on={form.redundant} toggle={()=>setForm({...form,redundant:!form.redundant})} /><span style={{ fontSize:14 }}>Mark as redundant purchase</span></div><div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}><button className="btn b-ghost" onClick={()=>setShowAdd(false)}>Cancel</button><button className="btn b-terra" onClick={add}>Log Expense</button></div></div></Modal>}
    </div>
  );
}

function SavingsPots({ pots, setPots }) {
  const [showAdd, setShowAdd] = useState(false);
  const [showDeposit, setShowDeposit] = useState(null);
  const [form, setForm] = useState({ name:"", target:"", current:"" });
  const [depositAmt, setDepositAmt] = useState("");
  const COLORS_POT = [C.olive,C.blue,C.teal,C.rose,C.saffron,C.terra];
  const addPot = () => { if(!form.name) return; setPots([...pots,{id:uid(),...form,target:Number(form.target),current:Number(form.current),history:[]}]); setForm({name:"",target:"",current:""}); setShowAdd(false); };
  const deposit = (id,amt) => { setPots(pots.map((p)=>p.id===id?{...p,current:(Number(p.current)||0)+Number(amt),history:[...(p.history||[]),{date:TODAY(),amount:Number(amt)}]}:p)); setShowDeposit(null); setDepositAmt(""); };
  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}><div className="fd" style={{ fontSize:20 }}>Savings Pots</div><button className="btn b-blue b-sm" onClick={()=>setShowAdd(true)}>+ New Pot</button></div>
      {pots.length===0?<Empty icon="🏺" msg="Create your first savings pot." />:<div style={{ display:"grid", gap:14 }}>{pots.map((pot,i)=>{ const color=COLORS_POT[i%COLORS_POT.length]; const pct=pot.target?Math.min(100,Math.round((pot.current/pot.target)*100)):0; return <div key={pot.id} className="card" style={{ padding:20, borderLeft:`4px solid ${color}` }}><div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:12 }}><div><div className="fd" style={{ fontSize:18 }}>{pot.name}</div>{pot.target>0&&<span style={{ fontSize:12, color:`${C.dark}60` }}>Goal: R {Number(pot.target).toLocaleString()}</span>}</div><div style={{ textAlign:"right" }}><div className="fd" style={{ fontSize:24, color }}> R {Number(pot.current).toLocaleString()}</div>{pot.target>0&&<span className="fui" style={{ fontSize:11, color:`${C.dark}60` }}>{pct}% of goal</span>}</div></div>{pot.target>0&&<div style={{ marginBottom:12 }}><PBar val={pot.current} max={pot.target} color={color} /></div>}<div style={{ display:"flex", gap:8 }}><button className="btn b-sm" style={{ background:color+"18", color, border:`1.5px solid ${color}30` }} onClick={()=>setShowDeposit(pot.id)}>+ Deposit</button><button className="btn b-ghost b-sm" onClick={()=>{ const n=prompt("New name:",pot.name); if(n) setPots(pots.map((p)=>p.id===pot.id?{...p,name:n}:p)); }}>Rename</button><button className="btn b-danger b-sm" onClick={()=>setPots(pots.filter((p)=>p.id!==pot.id))}>Delete</button></div>{showDeposit===pot.id&&<div style={{ marginTop:12, display:"flex", gap:8 }}><input type="number" className="inp" placeholder="Deposit amount (R)" value={depositAmt} onChange={(e)=>setDepositAmt(e.target.value)} style={{ flex:1 }} /><button className="btn b-sm" style={{ background:color, color:"white" }} onClick={()=>deposit(pot.id,depositAmt)}>Save</button><button className="btn b-ghost b-sm" onClick={()=>setShowDeposit(null)}>Cancel</button></div>}</div>; })}</div>}
      {showAdd&&<Modal title="New Savings Pot" onClose={()=>setShowAdd(false)}><div style={{ display:"grid", gap:12 }}><div><Label>Pot Name</Label><input className="inp" value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})} placeholder={`e.g. "Apartment Deposit"`} /></div><div><Label>Target Amount (R) — optional</Label><input type="number" className="inp" value={form.target} onChange={(e)=>setForm({...form,target:e.target.value})} placeholder="0" /></div><div><Label>Starting Balance (R)</Label><input type="number" className="inp" value={form.current} onChange={(e)=>setForm({...form,current:e.target.value})} placeholder="0" /></div><div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}><button className="btn b-ghost" onClick={()=>setShowAdd(false)}>Cancel</button><button className="btn b-blue" onClick={addPot}>Create Pot</button></div></div></Modal>}
    </div>
  );
}

function CreditScore({ log, setLog }) {
  const [score, setScore] = useState("");
  const [note, setNote] = useState("");
  const sorted = [...log].sort((a,b)=>a.date.localeCompare(b.date));
  const latest = sorted[sorted.length-1];
  const getColor = (s) => s>=700?C.olive:s>=580?C.saffron:C.terra;
  return (
    <div>
      <div className="fd" style={{ fontSize:20, marginBottom:16 }}>Credit Score Log</div>
      {latest&&<div className="card" style={{ padding:20, marginBottom:16, borderLeft:`4px solid ${getColor(latest.score)}` }}><div className="fui" style={{ fontSize:11, color:`${C.dark}60`, letterSpacing:"0.08em", textTransform:"uppercase", marginBottom:4 }}>Current Score</div><div className="fd" style={{ fontSize:40, color:getColor(latest.score) }}>{latest.score}</div><span style={{ fontSize:12, color:`${C.dark}60` }}>{FMT(latest.date)}</span></div>}
      {sorted.length>=2&&<div className="card" style={{ padding:16, marginBottom:16 }}><ResponsiveContainer width="100%" height={180}><LineChart data={sorted.map((e)=>({date:e.date.slice(5),score:e.score}))}><CartesianGrid strokeDasharray="3 3" stroke={`${C.dark}10`} /><XAxis dataKey="date" tick={{fontSize:11}} /><YAxis tick={{fontSize:11}} domain={["auto","auto"]} /><Tooltip /><Line type="monotone" dataKey="score" stroke={C.blue} strokeWidth={2} dot={{fill:C.blue,r:4}} /></LineChart></ResponsiveContainer></div>}
      <div className="card" style={{ padding:18 }}><div className="fd" style={{ fontSize:16, marginBottom:12 }}>Log New Score</div><div style={{ display:"grid", gap:10 }}><div><Label>Credit Score</Label><input type="number" className="inp" value={score} onChange={(e)=>setScore(e.target.value)} placeholder="e.g. 680" /></div><div><Label>Note (optional)</Label><input className="inp" value={note} onChange={(e)=>setNote(e.target.value)} /></div><button className="btn b-blue" onClick={()=>{ if(score){setLog([...log,{id:uid(),date:TODAY(),score:Number(score),note}]);setScore("");setNote("");} }}>Log Score</button></div></div>
    </div>
  );
}

// ═══════════════════════════════════════════════════
// SOCIAL SECTION
// ═══════════════════════════════════════════════════
function SocialSection() {
  const [tab, setTab] = useState("Family");
  const [pots] = useStore("savings_pots", []);
  return (
    <div style={{ maxWidth:860, margin:"0 auto", padding:"24px 20px" }} className="a-fade">
      <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:20 }}><span style={{ fontSize:32 }}>🌸</span><div><h1 className="fd" style={{ fontSize:32, lineHeight:1 }}>Social & Relationships</h1><p style={{ fontSize:14, color:`${C.dark}65`, fontStyle:"italic" }}>The people who make life richer.</p></div></div>
      <div style={{ overflowX:"auto", paddingBottom:4, marginBottom:20 }}><div style={{ display:"flex", gap:4, padding:"4px", background:"#2A181008", borderRadius:12, width:"fit-content" }}>{["Family","Friends","Relationship"].map((t)=><button key={t} className={`stab ${tab===t?"on":""}`} onClick={()=>setTab(t)}>{t}</button>)}</div></div>
      {tab==="Family"&&<FamilyTracker pots={pots} />}
      {tab==="Friends"&&<FriendTracker />}
      {tab==="Relationship"&&<RelationshipAudit />}
    </div>
  );
}

function FamilyTracker({ pots }) {
  const [members, setMembers] = useStore("family_members", ["Mom","Dad","Sister","Aunt"]);
  const [callLog, setCallLog] = useStore("family_calls", []);
  const [journal, setJournal] = useStore("family_journal", []);
  const [visits, setVisits] = useStore("family_visits", []);
  const [activeTab, setActiveTab] = useState("Calls");
  const [showJournal, setShowJournal] = useState(false);
  const [jForm, setJForm] = useState({ member:"Mom", date:TODAY(), what:"", appreciated:"" });
  const [newMember, setNewMember] = useState("");
  const getWeekStr = () => { const d=new Date(); d.setDate(d.getDate()-d.getDay()); return d.toISOString().split("T")[0]; };
  const currentWeek = getWeekStr();
  const toggleCall = (member) => { const key=`${member}-${currentWeek}`; const exists=callLog.find((c)=>c.key===key); if(exists) setCallLog(callLog.map((c)=>c.key===key?{...c,done:!c.done}:c)); else setCallLog([...callLog,{key,member,week:currentWeek,done:true}]); };
  const parentDatePot = pots?.find((p)=>p.name?.toLowerCase().includes("parent")||p.name?.toLowerCase().includes("date"));
  return (
    <div>
      <SubTabs tabs={["Calls","Visits","Journal","Members"]} active={activeTab} onChange={setActiveTab} />
      {activeTab==="Calls"&&<div>
        <p style={{ fontSize:14, color:`${C.dark}65`, fontStyle:"italic", marginBottom:16 }}>Weekly call tracker per family member.</p>
        {members.map((m) => { const wc=callLog.find((c)=>c.member===m&&c.week===currentWeek); return <div key={m} className="card" style={{ padding:16, marginBottom:12, display:"flex", justifyContent:"space-between", alignItems:"center" }}><div><div className="fd" style={{ fontSize:18 }}>{m}</div><span style={{ fontSize:12, color:`${C.dark}60` }}>Week of {FMT(currentWeek)}</span></div><div style={{ display:"flex", alignItems:"center", gap:10 }}>{wc?.done?<Badge color={C.olive}>✓ Called</Badge>:<Badge color={C.terra}>Not yet</Badge>}<Chk on={wc?.done||false} toggle={()=>toggleCall(m)} /></div></div>; })}
        {parentDatePot&&<div className="card" style={{ padding:16, marginTop:16, borderLeft:`4px solid ${C.rose}`, background:`${C.rose}08` }}><div className="fd" style={{ fontSize:15, marginBottom:4 }}>💕 Parent Date Fund</div><div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}><span style={{ fontSize:13, color:`${C.dark}70` }}>R {Number(parentDatePot.current).toLocaleString()} saved</span>{parentDatePot.target>0&&<Badge color={C.rose}>{Math.round((parentDatePot.current/parentDatePot.target)*100)}% of goal</Badge>}</div><p style={{ fontSize:12, color:`${C.dark}55`, marginTop:4, fontStyle:"italic" }}>Manage in Finances → Savings Pots</p></div>}
      </div>}
      {activeTab==="Visits"&&<div>
        <p style={{ fontSize:14, color:`${C.dark}65`, fontStyle:"italic", marginBottom:16 }}>Quarterly visit planner.</p>
        {["Q1 (Jan–Mar)","Q2 (Apr–Jun)","Q3 (Jul–Sep)","Q4 (Oct–Dec)"].map((q) => { const visit=visits.find((v)=>v.quarter===q); return <div key={q} className="card" style={{ padding:14, marginBottom:10, display:"flex", justifyContent:"space-between", alignItems:"center" }}><span className="fui" style={{ fontWeight:600, fontSize:14 }}>{q}</span><div style={{ display:"flex", gap:8, alignItems:"center" }}>{visit?<Badge color={C.olive}>✓ {FMT(visit.date)}</Badge>:<input type="date" className="inp" style={{ width:150 }} onChange={(e)=>setVisits([...visits.filter((v)=>v.quarter!==q),{quarter:q,date:e.target.value}])} />}{visit&&<button className="btn b-danger b-sm" onClick={()=>setVisits(visits.filter((v)=>v.quarter!==q))}>×</button>}</div></div>; })}
      </div>}
      {activeTab==="Journal"&&<div>
        <div style={{ display:"flex", justifyContent:"space-between", marginBottom:14 }}><p style={{ fontSize:14, color:`${C.dark}65`, fontStyle:"italic" }}>Appreciation entries compile into letters at 6 months.</p><button className="btn b-sm" style={{ background:C.rose, color:"white" }} onClick={()=>setShowJournal(true)}>+ Add Entry</button></div>
        {journal.length===0?<Empty icon="💌" msg="Start logging moments of appreciation." />:[...journal].reverse().map((e)=><div key={e.id} className="card" style={{ padding:14, marginBottom:10 }}><div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:6 }}><div style={{ display:"flex", gap:8, alignItems:"center" }}><Badge color={C.rose}>{e.member}</Badge><span style={{ fontSize:12, color:`${C.dark}60` }}>{FMT(e.date)}</span></div><button className="btn b-danger b-sm" style={{ padding:"2px 6px" }} onClick={()=>setJournal(journal.filter((x)=>x.id!==e.id))}>×</button></div><p style={{ fontSize:14, marginBottom:6 }}><strong>What happened:</strong> {e.what}</p><p style={{ fontSize:14, fontStyle:"italic", color:`${C.dark}70` }}><strong>Appreciated:</strong> {e.appreciated}</p></div>)}
        {showJournal&&<Modal title="Appreciation Entry" onClose={()=>setShowJournal(false)}><div style={{ display:"grid", gap:12 }}><div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}><div><Label>Family Member</Label><select className="inp" value={jForm.member} onChange={(e)=>setJForm({...jForm,member:e.target.value})}>{members.map((m)=><option key={m}>{m}</option>)}</select></div><div><Label>Date</Label><input type="date" className="inp" value={jForm.date} onChange={(e)=>setJForm({...jForm,date:e.target.value})} /></div></div><div><Label>What happened?</Label><textarea className="inp" value={jForm.what} onChange={(e)=>setJForm({...jForm,what:e.target.value})} placeholder="Describe the moment..." /></div><div><Label>What did you appreciate?</Label><textarea className="inp" value={jForm.appreciated} onChange={(e)=>setJForm({...jForm,appreciated:e.target.value})} placeholder="What specifically touched you?" /></div><div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}><button className="btn b-ghost" onClick={()=>setShowJournal(false)}>Cancel</button><button className="btn" style={{ background:C.rose, color:"white" }} onClick={()=>{ if(jForm.what){setJournal([...journal,{id:uid(),...jForm}]);setShowJournal(false);} }}>Save</button></div></div></Modal>}
      </div>}
      {activeTab==="Members"&&<div>
        {members.map((m)=><div key={m} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"10px 14px", background:`${C.dark}04`, borderRadius:10, marginBottom:8 }}><span style={{ fontSize:15 }}>{m}</span><button className="btn b-danger b-sm" onClick={()=>setMembers(members.filter((x)=>x!==m))}>Remove</button></div>)}
        <div style={{ display:"flex", gap:8, marginTop:12 }}><input className="inp" placeholder="Add family member..." value={newMember} onChange={(e)=>setNewMember(e.target.value)} style={{ flex:1 }} onKeyDown={(e)=>{if(e.key==="Enter"&&newMember.trim()){setMembers([...members,newMember.trim()]);setNewMember("");}}} /><button className="btn b-terra" onClick={()=>{ if(newMember.trim()){setMembers([...members,newMember.trim()]);setNewMember("");} }}>Add</button></div>
      </div>}
    </div>
  );
}

function FriendTracker() {
  const [friends, setFriends] = useStore("friends_list", []);
  const [visitLog, setVisitLog] = useStore("friend_visits", []);
  const [journal, setJournal] = useStore("friend_journal", []);
  const [activeTab, setActiveTab] = useState("Visits");
  const [newFriend, setNewFriend] = useState("");
  const [showJournal, setShowJournal] = useState(false);
  const [jForm, setJForm] = useState({ friend:"", date:TODAY(), what:"", appreciated:"" });
  const currentMonth = new Date().toISOString().slice(0,7);
  const toggleVisit = (name) => { const key=`${name}-${currentMonth}`; const exists=visitLog.find((v)=>v.key===key); if(exists) setVisitLog(visitLog.map((v)=>v.key===key?{...v,visited:!v.visited}:v)); else setVisitLog([...visitLog,{key,friend:name,month:currentMonth,visited:true,date:TODAY()}]); };
  const getVisit = (name) => visitLog.find((v)=>v.friend===name&&v.month===currentMonth);
  return (
    <div>
      <SubTabs tabs={["Visits","Journal","Friends List"]} active={activeTab} onChange={setActiveTab} />
      {activeTab==="Visits"&&<div><p style={{ fontSize:14, color:`${C.dark}65`, fontStyle:"italic", marginBottom:14 }}>Monthly visit tracker — {currentMonth}</p>{friends.length===0?<Empty icon="👋" msg="Add friends in the Friends List tab." />:friends.map((f)=>{ const visit=getVisit(f.name); return <div key={f.id} className="card" style={{ padding:14, marginBottom:10, display:"flex", justifyContent:"space-between", alignItems:"center" }}><div><div className="fd" style={{ fontSize:16 }}>{f.name}</div>{f.notes&&<span style={{ fontSize:12, color:`${C.dark}60`, fontStyle:"italic" }}>{f.notes}</span>}</div><div style={{ display:"flex", alignItems:"center", gap:10 }}>{visit?.visited?<Badge color={C.olive}>✓ Visited</Badge>:<Badge color={`${C.dark}50`}>Not yet</Badge>}<Chk on={visit?.visited||false} toggle={()=>toggleVisit(f.name)} /></div></div>; })}</div>}
      {activeTab==="Journal"&&<div><div style={{ display:"flex", justifyContent:"space-between", marginBottom:14 }}><p style={{ fontSize:14, color:`${C.dark}65`, fontStyle:"italic" }}>Log appreciations for your friends.</p>{friends.length>0&&<button className="btn b-sm" style={{ background:C.rose, color:"white" }} onClick={()=>{ setJForm({...jForm,friend:friends[0]?.name||""}); setShowJournal(true); }}>+ Add</button>}</div>{journal.length===0?<Empty icon="💌" msg="Start logging moments of appreciation." />:[...journal].reverse().map((e)=><div key={e.id} className="card" style={{ padding:14, marginBottom:10 }}><div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:8 }}><div style={{ display:"flex", gap:8 }}><Badge color={C.rose}>{e.friend}</Badge><span style={{ fontSize:12, color:`${C.dark}60` }}>{FMT(e.date)}</span></div><button className="btn b-danger b-sm" style={{ padding:"2px 6px" }} onClick={()=>setJournal(journal.filter((x)=>x.id!==e.id))}>×</button></div><p style={{ fontSize:13, marginBottom:4 }}>{e.what}</p><p style={{ fontSize:13, fontStyle:"italic", color:`${C.dark}70` }}>Appreciated: {e.appreciated}</p></div>)}{showJournal&&<Modal title="Friend Appreciation" onClose={()=>setShowJournal(false)}><div style={{ display:"grid", gap:12 }}><div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}><div><Label>Friend</Label><select className="inp" value={jForm.friend} onChange={(e)=>setJForm({...jForm,friend:e.target.value})}>{friends.map((f)=><option key={f.id}>{f.name}</option>)}</select></div><div><Label>Date</Label><input type="date" className="inp" value={jForm.date} onChange={(e)=>setJForm({...jForm,date:e.target.value})} /></div></div><div><Label>What happened?</Label><textarea className="inp" value={jForm.what} onChange={(e)=>setJForm({...jForm,what:e.target.value})} /></div><div><Label>What did you appreciate?</Label><textarea className="inp" value={jForm.appreciated} onChange={(e)=>setJForm({...jForm,appreciated:e.target.value})} /></div><div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}><button className="btn b-ghost" onClick={()=>setShowJournal(false)}>Cancel</button><button className="btn" style={{ background:C.rose, color:"white" }} onClick={()=>{ if(jForm.what&&jForm.friend){setJournal([...journal,{id:uid(),...jForm}]);setShowJournal(false);} }}>Save</button></div></div></Modal>}</div>}
      {activeTab==="Friends List"&&<div>{friends.map((f)=><div key={f.id} style={{ display:"flex", justifyContent:"space-between", alignItems:"center", padding:"12px 14px", background:`${C.dark}04`, borderRadius:10, marginBottom:8 }}><div><div style={{ fontWeight:600 }}>{f.name}</div>{f.notes&&<span style={{ fontSize:12, color:`${C.dark}60`, fontStyle:"italic" }}>{f.notes}</span>}</div><button className="btn b-danger b-sm" onClick={()=>setFriends(friends.filter((x)=>x.id!==f.id))}>×</button></div>)}<div style={{ display:"grid", gridTemplateColumns:"2fr 1fr", gap:8, marginTop:12 }}><input className="inp" placeholder="Friend's name" value={newFriend} onChange={(e)=>setNewFriend(e.target.value)} /><button className="btn b-terra" onClick={()=>{ if(newFriend.trim()){setFriends([...friends,{id:uid(),name:newFriend.trim()}]);setNewFriend("");} }}>Add Friend</button></div></div>}
    </div>
  );
}

function RelationshipAudit() {
  const [audits, setAudits] = useStore("rel_audits", []);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ date:TODAY(), myComm:3, partnerComm:3, feltValued:3, madePartnerFeel:3, physicalIntimacy:3, emotionalIntimacy:3, myConflict:3, partnerConflict:3, timeQuality:3, futureAlignment:3, myHappiness:3, myCommNotes:"", partnerCommNotes:"", feltValuedNotes:"", madePartnerFeelNotes:"", physicalNotes:"", emotionalNotes:"", myConflictNotes:"", partnerConflictNotes:"", timeNotes:"", futureNotes:"", happinessNotes:"", improvements:"" });
  const DIMS = [
    { key:"myComm", notesKey:"myCommNotes", label:"How I communicated", prompt:"Were you clear, kind and open?" },
    { key:"partnerComm", notesKey:"partnerCommNotes", label:"How my partner communicated", prompt:"Did you feel heard and understood?" },
    { key:"feltValued", notesKey:"feltValuedNotes", label:"How valued I felt", prompt:"Did your partner show appreciation?" },
    { key:"madePartnerFeel", notesKey:"madePartnerFeelNotes", label:"How valued I made my partner feel", prompt:"How well did you show up for them?" },
    { key:"physicalIntimacy", notesKey:"physicalNotes", label:"Physical intimacy", prompt:"Connection, affection, closeness." },
    { key:"emotionalIntimacy", notesKey:"emotionalNotes", label:"Emotional intimacy", prompt:"Depth, vulnerability, feeling safe." },
    { key:"myConflict", notesKey:"myConflictNotes", label:"How I handled conflict", prompt:"Were you calm, fair, constructive?" },
    { key:"partnerConflict", notesKey:"partnerConflictNotes", label:"How my partner handled conflict", prompt:"Did they engage with care?" },
    { key:"timeQuality", notesKey:"timeNotes", label:"Quality of time together", prompt:"Were your interactions meaningful?" },
    { key:"futureAlignment", notesKey:"futureNotes", label:"Alignment on future goals", prompt:"Are you building toward the same things?" },
    { key:"myHappiness", notesKey:"happinessNotes", label:"My happiness in the relationship", prompt:"Overall, how do you feel?" },
  ];
  const avgScore = (audit) => { const scores=DIMS.map((d)=>audit[d.key]).filter(Boolean); return scores.length?Math.round(scores.reduce((a,b)=>a+b,0)/scores.length*10)/10:0; };
  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}><div><div className="fd" style={{ fontSize:20 }}>Relationship Audit</div><p style={{ fontSize:13, color:`${C.dark}65`, fontStyle:"italic" }}>Both your actions and feelings, honestly.</p></div><button className="btn b-sm" style={{ background:C.rose, color:"white" }} onClick={()=>setShowNew(true)}>+ New Audit</button></div>
      {audits.length===0?<Empty icon="💑" msg="No audits yet. Do your first check-in." />:[...audits].reverse().map((a)=><div key={a.id} className="card" style={{ padding:16, marginBottom:12 }}><div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}><span className="fd" style={{ fontSize:17 }}>{FMT(a.date)}</span><div style={{ display:"flex", gap:8, alignItems:"center" }}><Badge color={C.rose}>Avg: {avgScore(a)}/5</Badge><button className="btn b-danger b-sm" onClick={()=>setAudits(audits.filter((x)=>x.id!==a.id))}>×</button></div></div><div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fit,minmax(140px,1fr))", gap:8 }}>{DIMS.slice(0,6).map((d)=><div key={d.key} style={{ background:`${C.rose}08`, borderRadius:8, padding:"8px 10px" }}><div style={{ fontSize:11, color:`${C.dark}60`, marginBottom:4 }}>{d.label}</div><div className="fd" style={{ fontSize:20, color:C.rose }}>{a[d.key]}<span style={{ fontSize:11, color:`${C.dark}50` }}>/5</span></div></div>)}</div>{a.improvements&&<p style={{ fontSize:13, fontStyle:"italic", color:`${C.dark}70`, marginTop:10, padding:"8px 12px", background:`${C.dark}04`, borderRadius:8 }}><strong>Areas to grow:</strong> {a.improvements}</p>}</div>)}
      {showNew&&<Modal title="Relationship Audit" onClose={()=>setShowNew(false)} wide><div style={{ display:"grid", gap:16 }}><div><Label>Date</Label><input type="date" className="inp" value={form.date} onChange={(e)=>setForm({...form,date:e.target.value})} /></div>{DIMS.map((d)=><div key={d.key} style={{ padding:14, background:`${C.rose}06`, borderRadius:12, border:`1.5px solid ${C.rose}15` }}><div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:6 }}><div><div style={{ fontWeight:600, fontSize:14 }}>{d.label}</div><div style={{ fontSize:12, color:`${C.dark}60`, fontStyle:"italic" }}>{d.prompt}</div></div><div style={{ display:"flex", gap:6 }}>{[1,2,3,4,5].map((s)=><button key={s} onClick={()=>setForm({...form,[d.key]:s})} style={{ width:28, height:28, borderRadius:6, border:`1.5px solid ${form[d.key]>=s?C.rose:C.dark+"20"}`, background:form[d.key]>=s?C.rose:"transparent", color:form[d.key]>=s?"white":`${C.dark}60`, fontSize:12, cursor:"pointer", fontFamily:"'Josefin Sans',sans-serif", fontWeight:600 }}>{s}</button>)}</div></div><input className="inp" placeholder="Notes..." value={form[d.notesKey]||""} onChange={(e)=>setForm({...form,[d.notesKey]:e.target.value})} style={{ fontSize:13 }} /></div>)}<div><Label>Areas I want to improve in</Label><textarea className="inp" value={form.improvements} onChange={(e)=>setForm({...form,improvements:e.target.value})} /></div><div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}><button className="btn b-ghost" onClick={()=>setShowNew(false)}>Cancel</button><button className="btn" style={{ background:C.rose, color:"white" }} onClick={()=>{setAudits([...audits,{id:uid(),...form}]);setShowNew(false);}}>Save Audit</button></div></div></Modal>}
    </div>
  );
}

// ═══════════════════════════════════════════════════
// PERSONAL DEVELOPMENT
// ═══════════════════════════════════════════════════
function PersonalDevSection() {
  const [tab, setTab] = useState("Books");
  return (
    <div style={{ maxWidth:860, margin:"0 auto", padding:"24px 20px" }} className="a-fade">
      <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:20 }}><span style={{ fontSize:32 }}>📖</span><div><h1 className="fd" style={{ fontSize:32, lineHeight:1 }}>Personal Development</h1><p style={{ fontSize:14, color:`${C.dark}65`, fontStyle:"italic" }}>Grow with intention, one day at a time.</p></div></div>
      <div style={{ overflowX:"auto", paddingBottom:4, marginBottom:20 }}><div style={{ display:"flex", gap:4, padding:"4px", background:"#2A181008", borderRadius:12, width:"fit-content" }}>{["Books","Reflection","Meditation","Courses"].map((t)=><button key={t} className={`stab ${tab===t?"on":""}`} onClick={()=>setTab(t)}>{t}</button>)}</div></div>
      {tab==="Books"&&<BookTracker />}
      {tab==="Reflection"&&<WeeklyReflection />}
      {tab==="Meditation"&&<MeditationTracker />}
      {tab==="Courses"&&<CourseTracker />}
    </div>
  );
}

function BookTracker() {
  const [books, setBooks] = useStore("books", []);
  const [showAdd, setShowAdd] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [form, setForm] = useState({ title:"", author:"", genre:"", status:"Reading", startDate:TODAY(), endDate:"", summary:"", likes:"", dislikes:"", takeaways:"", rating:0 });
  const readThisMonth = books.filter((b)=>b.status==="Finished"&&b.endDate?.slice(0,7)===new Date().toISOString().slice(0,7)).length;
  const save = () => { if(!form.title) return; setBooks([...books,{id:uid(),...form}]); setForm({title:"",author:"",genre:"",status:"Reading",startDate:TODAY(),endDate:"",summary:"",likes:"",dislikes:"",takeaways:"",rating:0}); setShowAdd(false); };
  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}><div><div className="fd" style={{ fontSize:20 }}>📚 Reading Tracker</div><span style={{ fontSize:13, color:`${C.dark}60` }}>Goal: 1 book/month · This month: {readThisMonth}</span></div><button className="btn b-teal b-sm" onClick={()=>setShowAdd(true)}>+ Add Book</button></div>
      {books.length===0?<Empty icon="📖" msg="Add your first book." />:<div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(200px,1fr))", gap:14 }}>{books.map((b)=><div key={b.id} className="card" style={{ padding:16, cursor:"pointer", borderTop:`4px solid ${b.status==="Finished"?C.olive:b.status==="Reading"?C.teal:`${C.dark}30`}` }} onClick={()=>setViewing(b)}><div style={{ display:"flex", justifyContent:"space-between", marginBottom:6 }}><Badge color={b.status==="Finished"?C.olive:b.status==="Reading"?C.teal:`${C.dark}60`}>{b.status}</Badge><button className="btn b-danger b-sm" style={{ padding:"1px 5px" }} onClick={(e)=>{e.stopPropagation();setBooks(books.filter((x)=>x.id!==b.id));}}>×</button></div><div className="fd" style={{ fontSize:16, lineHeight:1.2, marginBottom:4 }}>{b.title}</div><div style={{ fontSize:12, color:`${C.dark}65`, marginBottom:8 }}>{b.author}</div>{b.rating>0&&<StarRating val={b.rating} />}</div>)}</div>}
      {showAdd&&<Modal title="Add Book" onClose={()=>setShowAdd(false)} wide><div style={{ display:"grid", gap:12 }}><div style={{ display:"grid", gridTemplateColumns:"2fr 1fr", gap:10 }}><div><Label>Title</Label><input className="inp" value={form.title} onChange={(e)=>setForm({...form,title:e.target.value})} /></div><div><Label>Author</Label><input className="inp" value={form.author} onChange={(e)=>setForm({...form,author:e.target.value})} /></div></div><div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:10 }}><div><Label>Genre</Label><input className="inp" value={form.genre} onChange={(e)=>setForm({...form,genre:e.target.value})} /></div><div><Label>Status</Label><select className="inp" value={form.status} onChange={(e)=>setForm({...form,status:e.target.value})}>{["To Read","Reading","Finished","DNF"].map((s)=><option key={s}>{s}</option>)}</select></div><div><Label>Start Date</Label><input type="date" className="inp" value={form.startDate} onChange={(e)=>setForm({...form,startDate:e.target.value})} /></div></div>{form.status==="Finished"&&<div><Label>Finish Date</Label><input type="date" className="inp" value={form.endDate} onChange={(e)=>setForm({...form,endDate:e.target.value})} /></div>}<div><Label>Summary</Label><textarea className="inp" value={form.summary} onChange={(e)=>setForm({...form,summary:e.target.value})} /></div><div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}><div><Label>Likes</Label><textarea className="inp" value={form.likes} onChange={(e)=>setForm({...form,likes:e.target.value})} style={{ minHeight:60 }} /></div><div><Label>Dislikes</Label><textarea className="inp" value={form.dislikes} onChange={(e)=>setForm({...form,dislikes:e.target.value})} style={{ minHeight:60 }} /></div></div><div><Label>Key Takeaways</Label><textarea className="inp" value={form.takeaways} onChange={(e)=>setForm({...form,takeaways:e.target.value})} /></div><div><Label>Rating</Label><StarRating val={form.rating} onChange={(r)=>setForm({...form,rating:r})} /></div><div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}><button className="btn b-ghost" onClick={()=>setShowAdd(false)}>Cancel</button><button className="btn b-teal" onClick={save}>Add Book</button></div></div></Modal>}
      {viewing&&<Modal title={viewing.title} onClose={()=>setViewing(null)} wide><div style={{ display:"grid", gap:12 }}><div style={{ display:"flex", gap:10 }}><Badge color={C.teal}>{viewing.author}</Badge>{viewing.genre&&<Badge color={C.dark}>{viewing.genre}</Badge>}<Badge color={viewing.status==="Finished"?C.olive:C.teal}>{viewing.status}</Badge></div>{viewing.rating>0&&<StarRating val={viewing.rating} />}{viewing.summary&&<div><Label>Summary</Label><p style={{ fontSize:14, lineHeight:1.7 }}>{viewing.summary}</p></div>}{viewing.likes&&<div><Label>Likes</Label><p style={{ fontSize:14 }}>{viewing.likes}</p></div>}{viewing.dislikes&&<div><Label>Dislikes</Label><p style={{ fontSize:14 }}>{viewing.dislikes}</p></div>}{viewing.takeaways&&<div><Label>Key Takeaways</Label><p style={{ fontSize:14, fontStyle:"italic" }}>{viewing.takeaways}</p></div>}</div></Modal>}
    </div>
  );
}

function WeeklyReflection() {
  const [entries, setEntries] = useStore("reflections", []);
  const [showNew, setShowNew] = useState(false);
  const [showMonthly, setShowMonthly] = useState(false);
  const [form, setForm] = useState({ dayRating:3, goodThings:"", challenges:"", learnings:"", proudOf:"", notProudOf:"", nextWeekIntention:"" });
  const getWeekOf = () => { const d=new Date(); d.setDate(d.getDate()-d.getDay()); return d.toISOString().split("T")[0]; };
  const save = () => { setEntries([...entries,{id:uid(),weekOf:getWeekOf(),...form}]); setShowNew(false); };
  const month = new Date().toISOString().slice(0,7);
  const monthEntries = entries.filter((e)=>e.weekOf?.slice(0,7)===month);
  const avgRating = monthEntries.length?(monthEntries.reduce((a,e)=>a+Number(e.dayRating),0)/monthEntries.length).toFixed(1):null;
  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}><div className="fd" style={{ fontSize:20 }}>Weekly Reflection</div><div style={{ display:"flex", gap:8 }}><button className="btn b-ghost b-sm" onClick={()=>setShowMonthly(true)}>Monthly Summary</button><button className="btn b-teal b-sm" onClick={()=>setShowNew(true)}>+ New Reflection</button></div></div>
      {entries.length===0?<Empty icon="🌿" msg="Start your first weekly reflection." />:[...entries].reverse().slice(0,5).map((e)=><div key={e.id} className="card" style={{ padding:16, marginBottom:12 }}><div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:10 }}><span className="fd" style={{ fontSize:16 }}>Week of {FMT(e.weekOf)}</span><div style={{ display:"flex", gap:8, alignItems:"center" }}><div style={{ display:"flex", gap:2 }}>{[1,2,3,4,5].map((s)=><span key={s} style={{ fontSize:14, color:s<=e.dayRating?C.saffron:"#2A181022" }}>★</span>)}</div><button className="btn b-danger b-sm" onClick={()=>setEntries(entries.filter((x)=>x.id!==e.id))}>×</button></div></div>{e.goodThings&&<p style={{ fontSize:13, marginBottom:6 }}><strong>Good things:</strong> {e.goodThings}</p>}{e.learnings&&<p style={{ fontSize:13, marginBottom:6, fontStyle:"italic", color:`${C.dark}75` }}><strong>Learnings:</strong> {e.learnings}</p>}{e.proudOf&&<p style={{ fontSize:13, color:C.olive }}><strong>Proud of:</strong> {e.proudOf}</p>}</div>)}
      {showNew&&<Modal title="Weekly Reflection" onClose={()=>setShowNew(false)} wide><div style={{ display:"grid", gap:14 }}><div><Label>How would you rate this week overall?</Label><div style={{ display:"flex", gap:8, alignItems:"center", marginTop:6 }}>{[1,2,3,4,5].map((s)=><button key={s} onClick={()=>setForm({...form,dayRating:s})} style={{ width:40, height:40, borderRadius:8, border:`2px solid ${form.dayRating>=s?C.saffron:C.dark+"20"}`, background:form.dayRating>=s?C.saffron+"20":"transparent", fontSize:16, cursor:"pointer" }}>★</button>)}<span style={{ fontSize:13, color:`${C.dark}70` }}>{["","Rough","Okay","Decent","Good","Great!"][form.dayRating]}</span></div></div><div><Label>What did this week give you?</Label><textarea className="inp" value={form.goodThings} onChange={(e)=>setForm({...form,goodThings:e.target.value})} placeholder="Moments, wins, joys, surprises..." /></div><div><Label>What were the challenges?</Label><textarea className="inp" value={form.challenges} onChange={(e)=>setForm({...form,challenges:e.target.value})} placeholder="What was hard?" /></div><div><Label>What did you learn?</Label><textarea className="inp" value={form.learnings} onChange={(e)=>setForm({...form,learnings:e.target.value})} /></div><div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}><div><Label>What are you proud of?</Label><textarea className="inp" value={form.proudOf} onChange={(e)=>setForm({...form,proudOf:e.target.value})} style={{ minHeight:70 }} /></div><div><Label>What are you not proud of?</Label><textarea className="inp" value={form.notProudOf} onChange={(e)=>setForm({...form,notProudOf:e.target.value})} style={{ minHeight:70 }} /></div></div><div><Label>Intention for next week</Label><textarea className="inp" value={form.nextWeekIntention} onChange={(e)=>setForm({...form,nextWeekIntention:e.target.value})} /></div><div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}><button className="btn b-ghost" onClick={()=>setShowNew(false)}>Cancel</button><button className="btn b-teal" onClick={save}>Save Reflection</button></div></div></Modal>}
      {showMonthly&&<Modal title={`Monthly Summary — ${new Date().toLocaleDateString("en-ZA",{month:"long",year:"numeric"})}`} onClose={()=>setShowMonthly(false)} wide>{monthEntries.length===0?<Empty icon="📋" msg="No reflections logged this month yet." />:<div style={{ display:"grid", gap:16 }}><div className="card" style={{ padding:16 }}><div style={{ display:"flex", gap:20, alignItems:"center" }}><div style={{ textAlign:"center" }}><div className="fd" style={{ fontSize:36, color:C.saffron }}>{avgRating}</div><div style={{ fontSize:11, color:`${C.dark}60`, fontFamily:"'Josefin Sans',sans-serif", letterSpacing:"0.08em", textTransform:"uppercase" }}>Avg Week Rating</div></div><div style={{ textAlign:"center" }}><div className="fd" style={{ fontSize:36, color:C.teal }}>{monthEntries.length}</div><div style={{ fontSize:11, color:`${C.dark}60`, fontFamily:"'Josefin Sans',sans-serif", letterSpacing:"0.08em", textTransform:"uppercase" }}>Weeks Reflected</div></div></div></div><div><Label>Things that gave life this month</Label>{monthEntries.filter((e)=>e.goodThings).map((e,i)=><p key={i} style={{ fontSize:13, padding:"6px 10px", background:`${C.olive}08`, borderRadius:6, marginBottom:4 }}>· {e.goodThings}</p>)}</div><div><Label>Learnings</Label>{monthEntries.filter((e)=>e.learnings).map((e,i)=><p key={i} style={{ fontSize:13, padding:"6px 10px", background:`${C.teal}08`, borderRadius:6, marginBottom:4, fontStyle:"italic" }}>· {e.learnings}</p>)}</div><div><Label>Proud moments</Label>{monthEntries.filter((e)=>e.proudOf).map((e,i)=><p key={i} style={{ fontSize:13, padding:"6px 10px", background:`${C.saffron}12`, borderRadius:6, marginBottom:4 }}>· {e.proudOf}</p>)}</div><div><Label>Areas to grow</Label>{monthEntries.filter((e)=>e.notProudOf).map((e,i)=><p key={i} style={{ fontSize:13, padding:"6px 10px", background:`${C.terra}08`, borderRadius:6, marginBottom:4 }}>· {e.notProudOf}</p>)}</div></div>}</Modal>}
    </div>
  );
}

function MeditationTracker() {
  const [log, setLog] = useStore("meditation_log", []);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ date:TODAY(), duration:"", type:"Breathing", feeling:"" });
  const TYPES = ["Breathing","Guided","Body Scan","Visualization","Mantra","Open Awareness","Other"];
  const save = () => { if(!form.duration) return; setLog([...log,{id:uid(),...form}]); setForm({date:TODAY(),duration:"",type:"Breathing",feeling:""}); setShowAdd(false); };
  const sorted = [...log].sort((a,b)=>b.date.localeCompare(a.date));
  const totalMins = log.reduce((a,e)=>a+(Number(e.duration)||0),0);
  const chartData = [...log].sort((a,b)=>a.date.localeCompare(b.date)).slice(-30).map((e)=>({date:e.date.slice(5),mins:Number(e.duration)}));
  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}><div className="fd" style={{ fontSize:20 }}>🧘 Meditation</div><button className="btn b-teal b-sm" onClick={()=>setShowAdd(true)}>+ Log Session</button></div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:10, marginBottom:16 }}>
        {[{label:"Today",val:log.some((e)=>e.date===TODAY())?"✓ Done":"Not yet",color:log.some((e)=>e.date===TODAY())?C.olive:C.terra},{label:"Total Sessions",val:log.length,color:C.teal},{label:"Total Minutes",val:totalMins,color:C.blue}].map((s)=><div key={s.label} className="card" style={{ padding:14, textAlign:"center" }}><div className="fd" style={{ fontSize:26, color:s.color }}>{s.val}</div><div className="fui" style={{ fontSize:10, color:`${C.dark}60`, letterSpacing:"0.08em", textTransform:"uppercase" }}>{s.label}</div></div>)}
      </div>
      {chartData.length>=3&&<div className="card" style={{ padding:16, marginBottom:16 }}><Label>Session Duration (last 30)</Label><ResponsiveContainer width="100%" height={140}><BarChart data={chartData}><CartesianGrid strokeDasharray="3 3" stroke={`${C.dark}10`} /><XAxis dataKey="date" tick={{fontSize:10}} /><YAxis tick={{fontSize:10}} /><Tooltip formatter={(v)=>[`${v} min`]} /><Bar dataKey="mins" fill={C.teal} radius={[4,4,0,0]} /></BarChart></ResponsiveContainer></div>}
      {sorted.length===0?<Empty icon="🧘" msg="Log your first meditation session." />:sorted.slice(0,5).map((e)=><div key={e.id} style={{ padding:"10px 14px", background:`${C.dark}04`, borderRadius:10, marginBottom:8, display:"flex", justifyContent:"space-between", alignItems:"center" }}><div><div style={{ display:"flex", gap:8, alignItems:"center", marginBottom:4 }}><span style={{ fontWeight:600, fontSize:14 }}>{e.duration} min</span><Badge color={C.teal}>{e.type}</Badge></div>{e.feeling&&<p style={{ fontSize:12, color:`${C.dark}65`, fontStyle:"italic" }}>{e.feeling}</p>}<span style={{ fontSize:11, color:`${C.dark}50` }}>{FMT(e.date)}</span></div><button className="btn b-danger b-sm" onClick={()=>setLog(log.filter((x)=>x.id!==e.id))}>×</button></div>)}
      {showAdd&&<Modal title="Log Meditation" onClose={()=>setShowAdd(false)}><div style={{ display:"grid", gap:12 }}><div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}><div><Label>Date</Label><input type="date" className="inp" value={form.date} onChange={(e)=>setForm({...form,date:e.target.value})} /></div><div><Label>Duration (minutes)</Label><input type="number" className="inp" value={form.duration} onChange={(e)=>setForm({...form,duration:e.target.value})} placeholder="e.g. 15" /></div></div><div><Label>Type</Label><select className="inp" value={form.type} onChange={(e)=>setForm({...form,type:e.target.value})}>{TYPES.map((t)=><option key={t}>{t}</option>)}</select></div><div><Label>How did you feel after?</Label><textarea className="inp" value={form.feeling} onChange={(e)=>setForm({...form,feeling:e.target.value})} placeholder="Calm, scattered, peaceful..." style={{ minHeight:60 }} /></div><div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}><button className="btn b-ghost" onClick={()=>setShowAdd(false)}>Cancel</button><button className="btn b-teal" onClick={save}>Save Session</button></div></div></Modal>}
    </div>
  );
}

function CourseTracker() {
  const [courses, setCourses] = useStore("courses", []);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name:"", platform:"", topic:"", totalLessons:"", completedLessons:"", startDate:TODAY(), notes:"", status:"In Progress" });
  const save = () => { if(!form.name) return; setCourses([...courses,{id:uid(),...form}]); setForm({name:"",platform:"",topic:"",totalLessons:"",completedLessons:"",startDate:TODAY(),notes:"",status:"In Progress"}); setShowAdd(false); };
  return (
    <div>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}><div><div className="fd" style={{ fontSize:20 }}>🎓 Courses & Learning</div><p style={{ fontSize:13, color:`${C.dark}60`, fontStyle:"italic" }}>Grammar, language, professional development</p></div><button className="btn b-blue b-sm" onClick={()=>setShowAdd(true)}>+ Add Course</button></div>
      {courses.length===0?<Empty icon="🎓" msg="Add a course you're working on." />:courses.map((c)=>{ const pct=c.totalLessons?Math.round((Number(c.completedLessons)/Number(c.totalLessons))*100):0; return <div key={c.id} className="card" style={{ padding:18, marginBottom:12 }}><div style={{ display:"flex", justifyContent:"space-between", alignItems:"flex-start", marginBottom:10 }}><div><div className="fd" style={{ fontSize:17 }}>{c.name}</div><div style={{ display:"flex", gap:8, marginTop:4 }}>{c.platform&&<Badge color={C.blue}>{c.platform}</Badge>}{c.topic&&<Badge color={C.teal}>{c.topic}</Badge>}<Badge color={c.status==="Completed"?C.olive:C.saffron}>{c.status}</Badge></div></div><button className="btn b-danger b-sm" onClick={()=>setCourses(courses.filter((x)=>x.id!==c.id))}>×</button></div>{c.totalLessons>0&&<div style={{ marginBottom:10 }}><div style={{ display:"flex", justifyContent:"space-between", fontSize:12, color:`${C.dark}70`, marginBottom:4 }}><span>Lessons: {c.completedLessons||0}/{c.totalLessons}</span><span>{pct}%</span></div><PBar val={Number(c.completedLessons)} max={Number(c.totalLessons)} color={C.blue} /><div style={{ display:"flex", gap:6, marginTop:8 }}><button className="btn b-blue b-sm" onClick={()=>setCourses(courses.map((x)=>x.id===c.id?{...x,completedLessons:Math.min(Number(x.totalLessons),(Number(x.completedLessons)||0)+1)}:x))}>+ 1 Lesson</button></div></div>}{c.notes&&<p style={{ fontSize:13, fontStyle:"italic", color:`${C.dark}70` }}>{c.notes}</p>}</div>; })}
      {showAdd&&<Modal title="Add Course" onClose={()=>setShowAdd(false)}><div style={{ display:"grid", gap:12 }}><div><Label>Course Name</Label><input className="inp" value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})} /></div><div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}><div><Label>Platform</Label><input className="inp" value={form.platform} onChange={(e)=>setForm({...form,platform:e.target.value})} placeholder="e.g. Duolingo" /></div><div><Label>Topic</Label><input className="inp" value={form.topic} onChange={(e)=>setForm({...form,topic:e.target.value})} placeholder="e.g. French" /></div></div><div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:10 }}><div><Label>Total Lessons</Label><input type="number" className="inp" value={form.totalLessons} onChange={(e)=>setForm({...form,totalLessons:e.target.value})} /></div><div><Label>Completed</Label><input type="number" className="inp" value={form.completedLessons} onChange={(e)=>setForm({...form,completedLessons:e.target.value})} /></div><div><Label>Status</Label><select className="inp" value={form.status} onChange={(e)=>setForm({...form,status:e.target.value})}><option>In Progress</option><option>Completed</option><option>Paused</option></select></div></div><div><Label>Notes</Label><textarea className="inp" value={form.notes} onChange={(e)=>setForm({...form,notes:e.target.value})} /></div><div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}><button className="btn b-ghost" onClick={()=>setShowAdd(false)}>Cancel</button><button className="btn b-blue" onClick={save}>Add Course</button></div></div></Modal>}
    </div>
  );
}

// ═══════════════════════════════════════════════════
// ROOT APP — Supabase Auth + Data Provider
// ═══════════════════════════════════════════════════
export default function App() {
  useEffect(() => { injectStyles(); }, []);

  // ── Session state ────────────────────────────────
  const [session, setSession] = useState(() => {
    try { const s = localStorage.getItem("mp_session"); return s ? JSON.parse(s) : null; } catch { return null; }
  });
  const [loadingData, setLoadingData] = useState(false);
  const [cache, setCache] = useState({});
  const [syncStatus, setSyncStatus] = useState("synced"); // synced | syncing | error
  const pendingRef = useRef({});
  const debounceTimers = useRef({});

  // ── Sign out ─────────────────────────────────────
  const signOut = async () => {
    if (session) await sbSignOut(session.access_token);
    localStorage.removeItem("mp_session");
    setSession(null); setCache({});
  };

  // ── On session acquired: load all data ──────────
  useEffect(() => {
    if (!session) return;
    setLoadingData(true);
    sbLoadAll(session.access_token).then((data) => {
      setCache(data);
      setLoadingData(false);
    }).catch(() => {
      setLoadingData(false);
    });
  }, [session?.user?.id]);

  // ── setKey: update cache + debounced Supabase upsert ─
  const setKey = useCallback((key, value) => {
    setCache((prev) => ({ ...prev, [key]: value }));
    pendingRef.current[key] = value;
    if (debounceTimers.current[key]) clearTimeout(debounceTimers.current[key]);
    setSyncStatus("syncing");
    debounceTimers.current[key] = setTimeout(async () => {
      const val = pendingRef.current[key];
      try {
        await sbUpsert(session.access_token, session.user.id, key, val);
        delete pendingRef.current[key];
        if (Object.keys(pendingRef.current).length === 0) setSyncStatus("synced");
      } catch {
        setSyncStatus("error");
      }
    }, 800);
  }, [session]);

  // ── Handle auth result ───────────────────────────
  const handleAuth = (data) => {
    const sess = { access_token: data.access_token, refresh_token: data.refresh_token, user: data.user };
    localStorage.setItem("mp_session", JSON.stringify(sess));
    setSession(sess);
  };

  // ── Navigation ───────────────────────────────────
  const [section, setSection] = useState("Home");

  if (!session) return (
    <AuthContext.Provider value={{ session: null, signOut }}>
      <div className="mp-root"><LoginScreen onAuth={handleAuth} /></div>
    </AuthContext.Provider>
  );

  if (loadingData) return (
    <div className="mp-root"><LoadingScreen /></div>
  );

  return (
    <AuthContext.Provider value={{ session, signOut }}>
      <DataContext.Provider value={{ cache, setKey }}>
        <div className="mp-root">
          {section !== "Home" && <TopNav section={section} onNav={setSection} onHome={() => setSection("Home")} syncStatus={syncStatus} />}
          {section === "Home" && (
            <>
              <div style={{ position:"sticky", top:0, zIndex:100, background:"rgba(245,237,214,0.95)", backdropFilter:"blur(8px)", borderBottom:"1.5px solid #2A181010", padding:"10px 24px", display:"flex", alignItems:"center", gap:12 }}>
                <span className="fd" style={{ fontSize:18, color:C.terra }}>✦ The Mercy Project</span>
                <div style={{ flex:1, display:"flex", gap:4 }}>
                  {["Health","Finance","Social","Personal"].map((s)=><button key={s} className="stab" onClick={()=>setSection(s)}>{s}</button>)}
                </div>
                <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                  <span className={`sync-dot ${syncStatus==="syncing"?"syncing":syncStatus==="error"?"error":""}`} title={syncStatus==="synced"?"All synced":syncStatus==="syncing"?"Saving...":"Sync error"} />
                  <span className="fui" style={{ fontSize:10, color:`${C.dark}50` }}>{session.user?.email?.split("@")[0]}</span>
                  <button className="btn b-ghost b-sm" onClick={signOut}>Sign Out</button>
                </div>
              </div>
              <Landing onNav={setSection} />
            </>
          )}
          {section === "Health" && <HealthSection />}
          {section === "Finance" && <FinanceSection />}
          {section === "Social" && <SocialSection />}
          {section === "Personal" && <PersonalDevSection />}
        </div>
      </DataContext.Provider>
    </AuthContext.Provider>
  );
}
