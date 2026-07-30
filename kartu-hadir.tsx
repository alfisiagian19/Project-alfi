import React, { useState, useEffect, useCallback, useRef } from "react";

const STATUS = {
  Hadir: { color: "#4C8DFF", ink: "#4C8DFF", label: "HADIR" },
  Izin: { color: "#9AA5B1", ink: "#9AA5B1", label: "IZIN" },
  Sakit: { color: "#5C6B84", ink: "#5C6B84", label: "SAKIT" },
  Libur: { color: "#FFFFFF", ink: "#FFFFFF", label: "LIBUR" },
};

const DAY_NAMES = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

const HOLIDAYS_2026 = {
  "01-01": "Tahun Baru Masehi",
  "01-16": "Isra Mi'raj Nabi Muhammad SAW",
  "02-16": "Cuti Bersama Imlek",
  "02-17": "Tahun Baru Imlek 2577 Kongzili",
  "03-18": "Cuti Bersama Nyepi",
  "03-19": "Hari Raya Nyepi",
  "03-20": "Cuti Bersama Idul Fitri",
  "03-21": "Hari Raya Idul Fitri",
  "03-22": "Hari Raya Idul Fitri",
  "03-23": "Cuti Bersama Idul Fitri",
  "03-24": "Cuti Bersama Idul Fitri",
  "04-03": "Wafat Yesus Kristus",
  "04-05": "Kebangkitan Yesus Kristus (Paskah)",
  "05-01": "Hari Buruh Internasional",
  "05-14": "Kenaikan Yesus Kristus",
  "05-15": "Cuti Bersama Kenaikan Yesus Kristus",
  "05-27": "Hari Raya Idul Adha",
  "05-28": "Cuti Bersama Idul Adha",
  "05-31": "Hari Raya Waisak",
  "06-01": "Hari Lahir Pancasila",
  "06-16": "Tahun Baru Islam",
  "08-17": "Hari Kemerdekaan RI",
  "08-25": "Maulid Nabi Muhammad SAW",
  "12-24": "Cuti Bersama Natal",
  "12-25": "Hari Raya Natal",
};

function pad(n) { return String(n).padStart(2, "0"); }
function toKey(y, m, d) { return `${y}-${pad(m + 1)}-${pad(d)}`; }
function todayKey() { const t = new Date(); return toKey(t.getFullYear(), t.getMonth(), t.getDate()); }
function slugify(name) { return name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""); }
function monthStorageKey(account, y, m) { return `attendance:${account}:${y}-${pad(m + 1)}`; }
function salaryKey(account) { return `salary-settings:${account}`; }
function simpleObfuscate(pw) {
  // Bukan enkripsi kriptografis sungguhan - hanya agar tidak tersimpan sebagai teks polos.
  return btoa(unescape(encodeURIComponent(pw)));
}
const ACCOUNTS_KEY = "accounts-list";

function holidayName(y, m, d) {
  if (y !== 2026) return null;
  return HOLIDAYS_2026[`${pad(m + 1)}-${pad(d)}`] || null;
}
function formatRupiah(n) {
  const v = Number.isFinite(n) ? n : 0;
  return "Rp" + Math.round(v).toLocaleString("id-ID");
}
function resizeImageToDataUrl(file, maxWidth = 320, quality = 0.6) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width);
        const canvas = document.createElement("canvas");
        canvas.width = img.width * scale;
        canvas.height = img.height * scale;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

const SYS_FONT = "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Helvetica Neue', Arial, sans-serif";
const LEMBUR_MULTIPLIER = 1.5;
const JAM_KERJA_PER_HARI = 8;

export default function App() {
  const [currentAccount, setCurrentAccount] = useState(null);
  if (!currentAccount) return <LoginScreen onLogin={setCurrentAccount} />;
  return <KartuAbsensi account={currentAccount} onLogout={() => setCurrentAccount(null)} />;
}

function LoginScreen({ onLogin }) {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState("pilih"); // pilih | daftar | masuk
  const [selected, setSelected] = useState(null);
  const [nameInput, setNameInput] = useState("");
  const [passInput, setPassInput] = useState("");
  const [error, setError] = useState("");
  const [googleNotice, setGoogleNotice] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await window.storage.get(ACCOUNTS_KEY, true);
        setAccounts(res && res.value ? JSON.parse(res.value) : []);
      } catch (e) { setAccounts([]); }
      setLoading(false);
    })();
  }, []);

  function chooseExisting(acc) {
    setSelected(acc);
    setPassInput("");
    setError("");
    setMode("masuk");
  }

  async function submitLogin() {
    if (!selected) return;
    if (simpleObfuscate(passInput) !== selected.password) {
      setError("Kata sandi salah.");
      return;
    }
    onLogin(selected);
  }

  async function submitRegister() {
    const name = nameInput.trim();
    if (!name) { setError("Nama wajib diisi."); return; }
    if (!passInput || passInput.length < 4) { setError("Kata sandi minimal 4 karakter."); return; }
    const slug = slugify(name);
    if (!slug) { setError("Nama tidak valid."); return; }
    if (accounts.find((a) => a.slug === slug)) { setError("Nama ini sudah terdaftar. Silakan masuk."); return; }
    const newAcc = { name, slug, password: simpleObfuscate(passInput) };
    const next = [...accounts, newAcc];
    try {
      const ok = await window.storage.set(ACCOUNTS_KEY, JSON.stringify(next), true);
      if (!ok) { setError("Gagal membuat akun."); return; }
      setAccounts(next);
      onLogin(newAcc);
    } catch (e) { setError("Gagal membuat akun."); }
  }

  return (
    <div style={{ minHeight: "100vh", background: "#0B0D10", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, fontFamily: SYS_FONT }}>
      <div style={{ width: "100%", maxWidth: 400, background: "#15181D", border: "1px solid #2A2E36", borderRadius: 10, padding: "30px 26px", boxShadow: "0 10px 30px rgba(0,0,0,0.45)" }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div style={{ width: 44, height: 44, borderRadius: 10, background: "#1E2530", margin: "0 auto 12px", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>🕘</div>
          <h1 style={{ fontSize: 20, fontWeight: 700, color: "#F2F4F7", margin: 0 }}>Sistem Absensi Karyawan</h1>
          <div style={{ fontSize: 12, color: "#9AA3B0", marginTop: 4 }}>Silakan masuk untuk melanjutkan</div>
        </div>

        {/* Tombol Google - dinonaktifkan, transparan ke pengguna */}
        <button
          onClick={() => setGoogleNotice(true)}
          style={{
            width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: 10,
            background: "#0F1216", border: "1px solid #2A2E36", borderRadius: 8, padding: "11px 14px",
            color: "#C7CDD6", fontSize: 14, fontWeight: 500, cursor: "pointer", fontFamily: "inherit", marginBottom: 10,
          }}
        >
          <span style={{ fontSize: 16 }}>G</span> Masuk dengan Google
        </button>
        {googleNotice && (
          <div style={{ fontSize: 11, color: "#E8A0A0", background: "#1A1416", border: "1px solid #3A2A2C", borderRadius: 6, padding: "8px 10px", marginBottom: 14 }}>
            Login Google tidak tersedia di lingkungan ini karena keterbatasan teknis (tidak ada server otentikasi). Silakan gunakan nama dan kata sandi di bawah.
          </div>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "6px 0 18px" }}>
          <div style={{ flex: 1, height: 1, background: "#2A2E36" }} />
          <span style={{ fontSize: 11, color: "#5C6472" }}>ATAU</span>
          <div style={{ flex: 1, height: 1, background: "#2A2E36" }} />
        </div>

        {mode === "pilih" && (
          <>
            {loading ? (
              <div style={{ textAlign: "center", color: "#7B8492", fontSize: 13 }}>Memuat akun…</div>
            ) : accounts.length > 0 ? (
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 11, color: "#7B8492", letterSpacing: 0.5, marginBottom: 8, fontWeight: 700 }}>AKUN TERDAFTAR</div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {accounts.map((a) => (
                    <button
                      key={a.slug}
                      onClick={() => chooseExisting(a)}
                      style={{ display: "flex", alignItems: "center", gap: 10, background: "#0F1216", border: "1px solid #2A2E36", borderRadius: 6, padding: "10px 14px", cursor: "pointer", fontFamily: "inherit", textAlign: "left" }}
                    >
                      <span style={{ width: 30, height: 30, borderRadius: "50%", background: "#1E2530", display: "flex", alignItems: "center", justifyContent: "center", color: "#4C8DFF", fontWeight: 700, fontSize: 13 }}>
                        {a.name.trim().charAt(0).toUpperCase()}
                      </span>
                      <span style={{ color: "#F2F4F7", fontSize: 14, fontWeight: 500 }}>{a.name}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ fontSize: 12, color: "#7B8492", marginBottom: 14 }}>Belum ada akun terdaftar.</div>
            )}
            <button
              onClick={() => { setMode("daftar"); setError(""); setNameInput(""); setPassInput(""); }}
              style={{ width: "100%", background: "#4C8DFF", border: "none", borderRadius: 8, padding: "11px 14px", color: "#0B0D10", fontWeight: 700, fontSize: 14, cursor: "pointer", fontFamily: "inherit" }}
            >
              Daftar Akun Baru
            </button>
          </>
        )}

        {mode === "masuk" && selected && (
          <div>
            <div style={{ fontSize: 13, color: "#C7CDD6", marginBottom: 10 }}>Masuk sebagai <strong style={{ color: "#F2F4F7" }}>{selected.name}</strong></div>
            <label style={{ fontSize: 12, color: "#9AA3B0", display: "block", marginBottom: 4 }}>Kata Sandi</label>
            <input
              type="password"
              value={passInput}
              onChange={(e) => setPassInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") submitLogin(); }}
              autoFocus
              style={{ width: "100%", background: "#0F1216", border: "1px solid #2A2E36", borderRadius: 6, padding: "10px 12px", color: "#F2F4F7", fontSize: 14, fontFamily: "inherit", outline: "none", boxSizing: "border-box" }}
            />
            {error && <div style={{ fontSize: 12, color: "#E8A0A0", marginTop: 8 }}>{error}</div>}
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <button onClick={() => setMode("pilih")} style={{ flex: 1, background: "none", border: "1px solid #2A2E36", borderRadius: 6, padding: "10px", color: "#9AA3B0", fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}>Kembali</button>
              <button onClick={submitLogin} style={{ flex: 1, background: "#4C8DFF", border: "none", borderRadius: 6, padding: "10px", color: "#0B0D10", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}>Masuk</button>
            </div>
          </div>
        )}

        {mode === "daftar" && (
          <div>
            <label style={{ fontSize: 12, color: "#9AA3B0", display: "block", marginBottom: 4 }}>Nama Lengkap</label>
            <input
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              style={{ width: "100%", background: "#0F1216", border: "1px solid #2A2E36", borderRadius: 6, padding: "10px 12px", color: "#F2F4F7", fontSize: 14, fontFamily: "inherit", outline: "none", boxSizing: "border-box", marginBottom: 12 }}
            />
            <label style={{ fontSize: 12, color: "#9AA3B0", display: "block", marginBottom: 4 }}>Buat Kata Sandi</label>
            <input
              type="password"
              value={passInput}
              onChange={(e) => setPassInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") submitRegister(); }}
              style={{ width: "100%", background: "#0F1216", border: "1px solid #2A2E36", borderRadius: 6, padding: "10px 12px", color: "#F2F4F7", fontSize: 14, fontFamily: "inherit", outline: "none", boxSizing: "border-box" }}
            />
            {error && <div style={{ fontSize: 12, color: "#E8A0A0", marginTop: 8 }}>{error}</div>}
            <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
              <button onClick={() => setMode("pilih")} style={{ flex: 1, background: "none", border: "1px solid #2A2E36", borderRadius: 6, padding: "10px", color: "#9AA3B0", fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}>Kembali</button>
              <button onClick={submitRegister} style={{ flex: 1, background: "#4C8DFF", border: "none", borderRadius: 6, padding: "10px", color: "#0B0D10", fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: "inherit" }}>Daftar & Masuk</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function KartuAbsensi({ account, onLogout }) {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [records, setRecords] = useState({});
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState(null);
  const [stamping, setStamping] = useState(null);
  const [error, setError] = useState("");
  const [gajiPokok, setGajiPokok] = useState(0);
  const [tunjangan, setTunjangan] = useState(0);
  const [salaryLoaded, setSalaryLoaded] = useState(false);
  const fileInputRef = useRef(null);

  const loadMonth = useCallback(async (y, m) => {
    setLoading(true); setError("");
    try {
      const res = await window.storage.get(monthStorageKey(account.slug, y, m), true);
      setRecords(res && res.value ? JSON.parse(res.value) : {});
    } catch (e) { setRecords({}); }
    setLoading(false);
  }, [account.slug]);

  useEffect(() => { loadMonth(viewYear, viewMonth); }, [viewYear, viewMonth, loadMonth]);

  useEffect(() => {
    setSalaryLoaded(false);
    (async () => {
      try {
        const res = await window.storage.get(salaryKey(account.slug), true);
        if (res && res.value) {
          const parsed = JSON.parse(res.value);
          setGajiPokok(parsed.gajiPokok || 0);
          setTunjangan(parsed.tunjangan || 0);
        } else { setGajiPokok(0); setTunjangan(0); }
      } catch (e) { setGajiPokok(0); setTunjangan(0); }
      setSalaryLoaded(true);
    })();
  }, [account.slug]);

  async function persistSalary(nextGajiPokok, nextTunjangan) {
    setGajiPokok(nextGajiPokok); setTunjangan(nextTunjangan);
    try {
      await window.storage.set(salaryKey(account.slug), JSON.stringify({ gajiPokok: nextGajiPokok, tunjangan: nextTunjangan }), true);
    } catch (e) { setError("Gagal menyimpan data gaji."); }
  }

  async function persist(next) {
    setRecords(next);
    try {
      const ok = await window.storage.set(monthStorageKey(account.slug, viewYear, viewMonth), JSON.stringify(next), true);
      if (!ok) setError("Gagal menyimpan. Coba lagi.");
    } catch (e) { setError("Gagal menyimpan. Coba lagi."); }
  }

  function markStatus(dateKey, status, patch) {
    const time = new Date().toTimeString().slice(0, 5);
    const existing = records[dateKey] || {};
    const next = { ...records, [dateKey]: { ...existing, status, time: existing.time || time, ...patch } };
    persist(next);
    setStamping(dateKey);
    setTimeout(() => setStamping(null), 550);
  }

  function checkOut(dateKey) {
    const time = new Date().toTimeString().slice(0, 5);
    const existing = records[dateKey];
    if (!existing) return;
    persist({ ...records, [dateKey]: { ...existing, jamPulang: time } });
  }

  function updateField(dateKey, field, value) {
    if (!records[dateKey]) return;
    persist({ ...records, [dateKey]: { ...records[dateKey], [field]: value } });
  }

  function removeEntry(dateKey) {
    const next = { ...records };
    delete next[dateKey];
    persist(next);
  }

  async function handlePhotoUpload(dateKey, file) {
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      updateField(dateKey, "photo", dataUrl);
    } catch (e) {
      setError("Gagal memproses foto.");
    }
  }

  function changeMonth(delta) {
    let m = viewMonth + delta, y = viewYear;
    if (m < 0) { m = 11; y -= 1; }
    if (m > 11) { m = 0; y += 1; }
    setViewMonth(m); setViewYear(y); setSelectedDate(null);
  }

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDow = new Date(viewYear, viewMonth, 1).getDay();
  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const tKey = todayKey();
  const isCurrentMonthView = viewYear === now.getFullYear() && viewMonth === now.getMonth();
  const todayEntry = records[tKey];

  const counts = { Hadir: 0, Izin: 0, Sakit: 0, Libur: 0 };
  let totalMarked = 0, totalLemburJam = 0;
  Object.values(records).forEach((r) => {
    if (counts[r.status] !== undefined) { counts[r.status] += 1; totalMarked += 1; }
    totalLemburJam += Number(r.lembur) || 0;
  });
  const pct = totalMarked > 0 ? Math.round((counts.Hadir / totalMarked) * 100) : 0;

  const streakEndDay = isCurrentMonthView ? now.getDate() : daysInMonth;
  let currentStreak = 0;
  for (let d = streakEndDay; d >= 1; d--) {
    const entry = records[toKey(viewYear, viewMonth, d)];
    if (entry && entry.status === "Hadir") currentStreak += 1; else break;
  }
  let longestStreak = 0, running = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const entry = records[toKey(viewYear, viewMonth, d)];
    if (entry && entry.status === "Hadir") { running += 1; longestStreak = Math.max(longestStreak, running); }
    else running = 0;
  }
  const daysPassed = isCurrentMonthView ? now.getDate() : daysInMonth;
  const daysBelumTercatat = Math.max(daysPassed - totalMarked, 0);

  let hariKerja = 0;
  for (let d = 1; d <= daysInMonth; d++) {
    const dow = new Date(viewYear, viewMonth, d).getDay();
    const isSunday = dow === 0;
    const isHoliday = !!holidayName(viewYear, viewMonth, d);
    const entry = records[toKey(viewYear, viewMonth, d)];
    const isLiburManual = entry && entry.status === "Libur";
    if (!isSunday && !isHoliday && !isLiburManual) hariKerja += 1;
  }

  const jumlahTidakHadir = counts.Izin + counts.Sakit;
  const gajiPerHari = hariKerja > 0 ? gajiPokok / hariKerja : 0;
  const gajiPerJam = gajiPerHari / JAM_KERJA_PER_HARI;
  const potongan = jumlahTidakHadir * gajiPerHari;
  const upahLembur = totalLemburJam * gajiPerJam * LEMBUR_MULTIPLIER;
  const gajiPokokSetelahPotongan = Math.max(gajiPokok - potongan, 0);
  const totalGajiDiterima = gajiPokokSetelahPotongan + tunjangan + upahLembur;

  const selectedEntry = selectedDate ? records[selectedDate] : null;
  const selectedDow = selectedDate ? new Date(selectedDate).getDay() : null;
  const selectedHoliday = selectedDate ? holidayName(viewYear, viewMonth, Number(selectedDate.split("-")[2])) : null;

  return (
    <div style={{ minHeight: "100vh", background: "#0B0D10", padding: "24px 16px", fontFamily: SYS_FONT }}>
      <style>{`
        @keyframes stampHit {
          0% { transform: scale(2.2) rotate(-14deg); opacity: 0; }
          55% { transform: scale(0.92) rotate(-8deg); opacity: 1; }
          75% { transform: scale(1.05) rotate(-10deg); }
          100% { transform: scale(1) rotate(-8deg); opacity: 1; }
        }
        .stamp-anim { animation: stampHit 0.5s cubic-bezier(.2,1.4,.4,1); }
        .day-cell:hover .day-num { text-decoration: underline; }
        input[type="number"]::-webkit-outer-spin-button, input[type="number"]::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
        input[type="number"] { -moz-appearance: textfield; }
      `}</style>

      <div style={{ maxWidth: 480, margin: "0 auto" }}>
        {/* Header */}
        <div style={{ background: "#15181D", border: "1px solid #2A2E36", borderRadius: 4, padding: "20px 22px", boxShadow: "0 1px 0 #2A2E36, 0 8px 24px rgba(0,0,0,0.4)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
            <div>
              <h1 style={{ fontWeight: 700, fontSize: 22, color: "#F2F4F7", margin: 0, letterSpacing: -0.2 }}>Kartu Absensi {account.name}</h1>
              <div style={{ fontSize: 13, color: "#9AA3B0", marginTop: 4 }}>Sistem Pencatatan Kehadiran</div>
            </div>
            <button onClick={onLogout} style={{ background: "none", border: "1px solid #2A2E36", borderRadius: 6, color: "#9AA3B0", fontSize: 11, padding: "5px 10px", cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
              Keluar
            </button>
          </div>

          <div style={{ marginTop: 16, borderTop: "1px solid #2A2E36", paddingTop: 14 }}>
            <div style={{ fontSize: 12, color: "#7B8492", marginBottom: 6, fontWeight: 600, letterSpacing: 0.3 }}>
              HARI INI · {DAY_NAMES[now.getDay()] === "Min" ? "Minggu" : DAY_NAMES[now.getDay()]}, {now.getDate()} {MONTH_NAMES[now.getMonth()]} {now.getFullYear()}
            </div>

            {todayEntry ? (
              <div>
                <div style={{ position: "relative", display: "inline-block" }}>
                  <div
                    key={stamping === tKey ? "anim" : "static"}
                    className={stamping === tKey ? "stamp-anim" : ""}
                    style={{ display: "inline-flex", alignItems: "center", gap: 10, border: `3px solid ${STATUS[todayEntry.status].ink}`, color: STATUS[todayEntry.status].ink, padding: "8px 16px", borderRadius: 6, transform: "rotate(-8deg)", fontWeight: 800, fontSize: 18, letterSpacing: 2 }}
                  >
                    {STATUS[todayEntry.status].label}
                    <span style={{ fontSize: 12, fontWeight: 500, letterSpacing: 0 }}>{todayEntry.time}</span>
                  </div>
                </div>
                <div style={{ marginTop: 10, fontSize: 12, color: "#9AA3B0" }}>
                  Jam masuk: <strong style={{ color: "#F2F4F7" }}>{todayEntry.time}</strong>
                  {todayEntry.jamPulang && <> · Jam pulang: <strong style={{ color: "#F2F4F7" }}>{todayEntry.jamPulang}</strong></>}
                </div>
                <div style={{ marginTop: 8, display: "flex", gap: 12 }}>
                  {!todayEntry.jamPulang && todayEntry.status === "Hadir" && (
                    <button onClick={() => checkOut(tKey)} style={{ background: "none", border: "1px solid #4C8DFF", color: "#4C8DFF", borderRadius: 6, padding: "6px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit" }}>
                      Absen Pulang
                    </button>
                  )}
                  <button onClick={() => setSelectedDate(tKey)} style={{ background: "none", border: "none", color: "#9AA3B0", fontSize: 12, textDecoration: "underline", cursor: "pointer", fontFamily: "inherit", padding: 0 }}>
                    ubah / lengkapi data
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div style={{ fontSize: 13, color: "#C7CDD6", marginBottom: 8 }}>Belum absen. Pilih status:</div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {Object.keys(STATUS).map((s) => (
                    <button key={s} onClick={() => markStatus(tKey, s, {})} style={{ border: `2px solid ${STATUS[s].color}`, color: STATUS[s].color, background: "#15181D", borderRadius: 6, padding: "8px 14px", fontWeight: 700, fontSize: 13, letterSpacing: 0.5, cursor: "pointer", fontFamily: "inherit" }}>
                      {STATUS[s].label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {error && <div style={{ marginTop: 10, fontSize: 12, color: "#E8A0A0" }}>{error}</div>}

        {/* Calendar */}
        <div style={{ background: "#15181D", border: "1px solid #2A2E36", borderRadius: 4, padding: "18px 20px", marginTop: 16 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <button onClick={() => changeMonth(-1)} style={navBtnStyle}>‹</button>
            <div style={{ fontWeight: 700, fontSize: 15, color: "#F2F4F7" }}>{MONTH_NAMES[viewMonth]} {viewYear}</div>
            <button onClick={() => changeMonth(1)} style={navBtnStyle}>›</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 4, marginBottom: 6 }}>
            {DAY_NAMES.map((d, i) => (
              <div key={d} style={{ textAlign: "center", fontSize: 10, color: i === 0 ? "#E8646E" : "#7B8492", letterSpacing: 0.5, fontWeight: 600 }}>{d}</div>
            ))}
          </div>
          {loading ? (
            <div style={{ textAlign: "center", fontSize: 12, color: "#7B8492", padding: "20px 0" }}>Memuat…</div>
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: 4 }}>
              {cells.map((d, i) => {
                if (d === null) return <div key={`e${i}`} />;
                const key = toKey(viewYear, viewMonth, d);
                const entry = records[key];
                const isToday = isCurrentMonthView && d === now.getDate();
                const dow = new Date(viewYear, viewMonth, d).getDay();
                const isSunday = dow === 0;
                const holiday = holidayName(viewYear, viewMonth, d);
                const isRedDate = isSunday || !!holiday;
                return (
                  <button key={key} className="day-cell" onClick={() => setSelectedDate(key)}
                    style={{ aspectRatio: "1", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", background: entry ? `${STATUS[entry.status].color}22` : "transparent", border: isToday ? "2px solid #4C8DFF" : "1px solid #23262D", borderRadius: 5, cursor: "pointer", fontFamily: "inherit", padding: 2 }}
                    title={(holiday ? `${holiday} · ` : "") + (entry ? `${entry.status} · ${entry.time}` : "Belum ada catatan")}
                  >
                    <span className="day-num" style={{ fontSize: 12, fontWeight: isRedDate ? 700 : 400, color: isRedDate ? "#E8646E" : "#C7CDD6" }}>{d}</span>
                    <div style={{ display: "flex", gap: 2, marginTop: 2 }}>
                      {entry && <span style={{ width: 6, height: 6, borderRadius: "50%", background: STATUS[entry.status].color, border: entry.status === "Libur" ? "1px solid #5C6472" : "none" }} />}
                      {entry && entry.photo && <span style={{ fontSize: 7 }}>📷</span>}
                      {entry && Number(entry.lembur) > 0 && <span style={{ fontSize: 7 }}>⏱</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          <div style={{ display: "flex", gap: 14, marginTop: 12, fontSize: 11, color: "#7B8492" }}>
            <span><span style={{ color: "#E8646E", fontWeight: 700 }}>●</span> Minggu / Libur Nasional</span>
          </div>
        </div>

        {/* Detail / edit panel */}
        {selectedDate && (
          <div style={{ background: "#15181D", border: "1px solid #2A2E36", borderRadius: 4, padding: "16px 20px", marginTop: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: selectedDow === 0 ? "#E8646E" : "#F2F4F7" }}>{selectedDate.split("-").reverse().join("/")}</div>
              <button onClick={() => setSelectedDate(null)} style={{ background: "none", border: "none", color: "#7B8492", cursor: "pointer", fontSize: 16, fontFamily: "inherit" }}>×</button>
            </div>
            {selectedHoliday && <div style={{ fontSize: 12, color: "#E8646E", marginTop: 4 }}>🔴 {selectedHoliday}</div>}

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10 }}>
              {Object.keys(STATUS).map((s) => (
                <button key={s} onClick={() => markStatus(selectedDate, s, {})}
                  style={{ border: `2px solid ${STATUS[s].color}`, background: selectedEntry?.status === s ? STATUS[s].color : "#15181D", color: selectedEntry?.status === s ? "#0B0D10" : STATUS[s].color, borderRadius: 6, padding: "6px 12px", fontWeight: 700, fontSize: 12, letterSpacing: 0.5, cursor: "pointer", fontFamily: "inherit" }}
                >
                  {STATUS[s].label}
                </button>
              ))}
            </div>

            {selectedEntry && (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 14 }}>
                  <div>
                    <label style={{ fontSize: 11, color: "#7B8492", display: "block", marginBottom: 4 }}>Jam Masuk</label>
                    <input type="time" value={selectedEntry.time || ""} onChange={(e) => updateField(selectedDate, "time", e.target.value)}
                      style={{ width: "100%", background: "#0F1216", border: "1px solid #2A2E36", borderRadius: 5, padding: "7px 8px", color: "#F2F4F7", fontSize: 13, fontFamily: "inherit", boxSizing: "border-box" }} />
                  </div>
                  <div>
                    <label style={{ fontSize: 11, color: "#7B8492", display: "block", marginBottom: 4 }}>Jam Pulang</label>
                    <input type="time" value={selectedEntry.jamPulang || ""} onChange={(e) => updateField(selectedDate, "jamPulang", e.target.value)}
                      style={{ width: "100%", background: "#0F1216", border: "1px solid #2A2E36", borderRadius: 5, padding: "7px 8px", color: "#F2F4F7", fontSize: 13, fontFamily: "inherit", boxSizing: "border-box" }} />
                  </div>
                </div>

                <div style={{ marginTop: 10 }}>
                  <label style={{ fontSize: 11, color: "#7B8492", display: "block", marginBottom: 4 }}>Lembur (jam)</label>
                  <input type="number" min="0" step="0.5" value={selectedEntry.lembur || ""} onChange={(e) => updateField(selectedDate, "lembur", Number(e.target.value) || 0)}
                    placeholder="0" style={{ width: "100%", background: "#0F1216", border: "1px solid #2A2E36", borderRadius: 5, padding: "7px 8px", color: "#F2F4F7", fontSize: 13, fontFamily: "inherit", boxSizing: "border-box" }} />
                </div>

                <div style={{ marginTop: 10 }}>
                  <label style={{ fontSize: 11, color: "#7B8492", display: "block", marginBottom: 4 }}>Foto Absensi</label>
                  {selectedEntry.photo ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                      <img src={selectedEntry.photo} alt="Foto absensi" style={{ width: 56, height: 56, objectFit: "cover", borderRadius: 6, border: "1px solid #2A2E36" }} />
                      <button onClick={() => updateField(selectedDate, "photo", "")} style={{ background: "none", border: "none", color: "#E8646E", fontSize: 12, textDecoration: "underline", cursor: "pointer", fontFamily: "inherit", padding: 0 }}>
                        hapus foto
                      </button>
                    </div>
                  ) : (
                    <button onClick={() => fileInputRef.current && fileInputRef.current.click()} style={{ background: "#0F1216", border: "1px dashed #2A2E36", borderRadius: 5, padding: "10px", color: "#9AA3B0", fontSize: 12, cursor: "pointer", fontFamily: "inherit", width: "100%" }}>
                      📷 Unggah foto
                    </button>
                  )}
                  <input ref={fileInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={(e) => handlePhotoUpload(selectedDate, e.target.files[0])} />
                </div>

                <textarea
                  value={selectedEntry.note || ""}
                  onChange={(e) => updateField(selectedDate, "note", e.target.value)}
                  placeholder="Catatan tambahan (opsional)"
                  style={{ width: "100%", marginTop: 12, minHeight: 50, resize: "vertical", border: "1px solid #2A2E36", borderRadius: 5, padding: 8, fontFamily: "inherit", fontSize: 13, color: "#F2F4F7", background: "#0F1216", boxSizing: "border-box" }}
                />
                <div style={{ marginTop: 8 }}>
                  <button onClick={() => { removeEntry(selectedDate); setSelectedDate(null); }} style={{ background: "none", border: "none", color: "#8FA6C7", fontSize: 12, textDecoration: "underline", cursor: "pointer", fontFamily: "inherit", padding: 0 }}>
                    hapus catatan hari ini
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Stats */}
        <div style={{ background: "#15181D", border: "1px solid #2A2E36", borderRadius: 4, padding: "18px 20px", marginTop: 16 }}>
          <div style={{ fontSize: 11, color: "#7B8492", marginBottom: 10, letterSpacing: 0.5, fontWeight: 700 }}>REKAP BULAN INI</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8, textAlign: "center" }}>
            {Object.keys(STATUS).map((s) => (
              <div key={s}>
                <div style={{ fontSize: 20, fontWeight: 700, color: STATUS[s].color }}>{counts[s]}</div>
                <div style={{ fontSize: 10, color: "#7B8492", letterSpacing: 0.3 }}>{s}</div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 14, borderTop: "1px solid #2A2E36", paddingTop: 12, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 12, color: "#9AA3B0" }}>Tingkat kehadiran</span>
            <span style={{ fontSize: 18, fontWeight: 700, color: "#4C8DFF" }}>{pct}%</span>
          </div>
          <div style={{ marginTop: 8, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ fontSize: 12, color: "#9AA3B0" }}>Total jam lembur</span>
            <span style={{ fontSize: 14, fontWeight: 700, color: "#F2F4F7" }}>{totalLemburJam} jam</span>
          </div>
        </div>

        {/* Info tambahan */}
        <div style={{ background: "#15181D", border: "1px solid #2A2E36", borderRadius: 4, padding: "18px 20px", marginTop: 16 }}>
          <div style={{ fontSize: 11, color: "#7B8492", marginBottom: 12, letterSpacing: 0.5, fontWeight: 700 }}>INFO KEHADIRAN</div>
          <Row label="🔥 Streak hadir saat ini" value={`${currentStreak} hari`} valueColor="#4C8DFF" />
          <Row label="🏆 Streak terpanjang bulan ini" value={`${longestStreak} hari`} />
          <Row label="📋 Total hari tercatat" value={`${totalMarked} / ${daysPassed}`} />
          {isCurrentMonthView && daysBelumTercatat > 0 && (
            <div style={{ marginTop: 10, background: "#0F1216", border: "1px solid #2A2E36", borderRadius: 5, padding: "8px 12px", fontSize: 12, color: "#9AA3B0" }}>
              Masih ada {daysBelumTercatat} hari yang belum diisi statusnya bulan ini.
            </div>
          )}
        </div>

        {/* Perhitungan gaji */}
        <div style={{ background: "#15181D", border: "1px solid #2A2E36", borderRadius: 4, padding: "18px 20px", marginTop: 16 }}>
          <div style={{ fontSize: 11, color: "#7B8492", marginBottom: 12, letterSpacing: 0.5, fontWeight: 700 }}>PERHITUNGAN GAJI · {MONTH_NAMES[viewMonth].toUpperCase()} {viewYear}</div>

          <div style={{ marginBottom: 12 }}>
            <label style={{ fontSize: 12, color: "#9AA3B0", display: "block", marginBottom: 4 }}>Gaji Pokok</label>
            <div style={{ display: "flex", alignItems: "center", border: "1px solid #2A2E36", borderRadius: 5, background: "#0F1216", padding: "6px 10px" }}>
              <span style={{ fontSize: 14, color: "#7B8492", marginRight: 6 }}>Rp</span>
              <input type="number" value={gajiPokok === 0 ? "" : gajiPokok} onChange={(e) => persistSalary(Number(e.target.value) || 0, tunjangan)} placeholder="0"
                style={{ flex: 1, background: "none", border: "none", outline: "none", color: "#F2F4F7", fontSize: 14, fontFamily: "inherit" }} />
            </div>
          </div>

          <div style={{ marginBottom: 14 }}>
            <label style={{ fontSize: 12, color: "#9AA3B0", display: "block", marginBottom: 4 }}>Tunjangan</label>
            <div style={{ display: "flex", alignItems: "center", border: "1px solid #2A2E36", borderRadius: 5, background: "#0F1216", padding: "6px 10px" }}>
              <span style={{ fontSize: 14, color: "#7B8492", marginRight: 6 }}>Rp</span>
              <input type="number" value={tunjangan === 0 ? "" : tunjangan} onChange={(e) => persistSalary(gajiPokok, Number(e.target.value) || 0)} placeholder="0"
                style={{ flex: 1, background: "none", border: "none", outline: "none", color: "#F2F4F7", fontSize: 14, fontFamily: "inherit" }} />
            </div>
          </div>

          {salaryLoaded && gajiPokok > 0 ? (
            <div style={{ borderTop: "1px dashed #2A2E36", paddingTop: 12 }}>
              <Row label="Hari kerja bulan ini" value={`${hariKerja} hari`} />
              <Row label="Gaji pokok per hari" value={formatRupiah(gajiPerHari)} />
              <Row label="Jumlah tidak hadir (Izin + Sakit)" value={`${jumlahTidakHadir} hari`} />
              <Row label="Potongan" value={`- ${formatRupiah(potongan)}`} valueColor="#E8646E" />
              <Row label="Gaji pokok setelah potongan" value={formatRupiah(gajiPokokSetelahPotongan)} />
              <Row label={`Upah lembur (${totalLemburJam} jam × 1.5)`} value={`+ ${formatRupiah(upahLembur)}`} valueColor="#4C8DFF" />
              <Row label="Tunjangan" value={formatRupiah(tunjangan)} />
              <div style={{ marginTop: 12, borderTop: "1px solid #2A2E36", paddingTop: 12, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: 13, color: "#F2F4F7", fontWeight: 600 }}>Total gaji diterima</span>
                <span style={{ fontSize: 20, fontWeight: 700, color: "#4C8DFF" }}>{formatRupiah(totalGajiDiterima)}</span>
              </div>
              <div style={{ fontSize: 10, color: "#5C6472", marginTop: 8 }}>
                Asumsi: 1 hari kerja = {JAM_KERJA_PER_HARI} jam, upah lembur dihitung 1.5× upah per jam normal.
              </div>
            </div>
          ) : (
            <div style={{ fontSize: 12, color: "#7B8492" }}>Masukkan gaji pokok untuk melihat perhitungan.</div>
          )}
        </div>

        <div style={{ textAlign: "center", fontSize: 11, color: "#5C6472", marginTop: 18 }}>
          Data akun "{account.name}" tersimpan di penyimpanan halaman ini
        </div>
      </div>
    </div>
  );
}

function Row({ label, value, valueColor }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
      <span style={{ fontSize: 12, color: "#9AA3B0" }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 600, color: valueColor || "#F2F4F7" }}>{value}</span>
    </div>
  );
}

const navBtnStyle = { background: "none", border: "1px solid #2A2E36", borderRadius: 4, width: 28, height: 28, fontSize: 16, color: "#F2F4F7", cursor: "pointer", fontFamily: "inherit" };
