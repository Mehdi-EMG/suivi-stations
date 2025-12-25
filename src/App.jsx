import { useEffect, useMemo, useState } from "react";
import "./App.css";

/* ===== STATIONS → AGENTS ===== */
const AGENTS_PAR_STATION = {
  "SR1 AIN AOUDA": ["ABDELKADER", "HAMZA"],
  "SR2 NKHILA": ["MOUNIR", "BOUAZZA"],
  "SR3 BRACHOUA": ["SAID", "ABDELAZIZ"],
  "SP TAMESNA": ["RACHID_TAMESNA", "HASSAN"],
  "SP EL MENZEH": ["HASSAN"],
};

/* ===== NB POMPES PAR STATION ===== */
const POMPES_PAR_STATION = {
  "SR1 AIN AOUDA": 4,
  "SR2 NKHILA": 3,
  "SR3 BRACHOUA": 3,
  "SP TAMESNA": 4,
  "SP EL MENZEH": 5,
};

const CHLORE_OPTIONS = Array.from({ length: 11 }, (_, i) => (i / 10).toFixed(1));
const STORAGE_KEY = "suivi-stations-enregistrements";

/* ===== ADMIN PIN ===== */
const ADMIN_PIN = "1234";
const ADMIN_KEY = "suivi-stations-admin";

/* ===== HELPERS ===== */
function toNumberOrNull(v) {
  if (v === "" || v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function downloadTextFile(filename, text) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function csvEscape(x) {
  const s = x === null || x === undefined ? "" : String(x);
  return `"${s.replaceAll('"', '""')}"`;
}

/* ===== Simple SVG Line Chart (no libs) ===== */
function niceMinMax(values) {
  const arr = values.filter((v) => Number.isFinite(v));
  if (arr.length === 0) return { min: 0, max: 1 };
  let min = Math.min(...arr);
  let max = Math.max(...arr);
  if (min === max) {
    min = min - 1;
    max = max + 1;
  }
  const pad = (max - min) * 0.08;
  return { min: min - pad, max: max + pad };
}

function buildPath(points) {
  if (points.length === 0) return "";
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i++) d += ` L ${points[i].x} ${points[i].y}`;
  return d;
}

function LineChart({ title, labels, series, height = 220 }) {
  const width = 980;
  const padL = 44,
    padR = 18,
    padT = 18,
    padB = 34;

  const allValues = series.flatMap((s) => s.data);
  const { min, max } = niceMinMax(allValues);

  const n = labels.length;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const xAt = (i) => (n <= 1 ? padL : padL + (innerW * i) / (n - 1));
  const yAt = (v) => {
    const t = (v - min) / (max - min);
    return padT + innerH * (1 - t);
  };

  const ticks = 4;
  const yTicks = Array.from({ length: ticks + 1 }, (_, i) => {
    const v = min + ((max - min) * i) / ticks;
    return { v, y: yAt(v) };
  });

  const step = n > 20 ? Math.ceil(n / 10) : 1;

  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ fontWeight: 700, marginBottom: 8 }}>{title}</div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height={height}
        style={{ border: "1px solid #ddd", borderRadius: 8 }}
      >
        {yTicks.map((t, idx) => (
          <g key={idx}>
            <line x1={padL} x2={width - padR} y1={t.y} y2={t.y} stroke="#eee" />
            <text x={padL - 8} y={t.y + 4} fontSize="11" textAnchor="end" fill="#666">
              {t.v.toFixed(1)}
            </text>
          </g>
        ))}

        <line x1={padL} x2={padL} y1={padT} y2={height - padB} stroke="#bbb" />
        <line x1={padL} x2={width - padR} y1={height - padB} y2={height - padB} stroke="#bbb" />

        {labels.map((lab, i) => {
          if (i % step !== 0 && i !== n - 1) return null;
          const x = xAt(i);
          return (
            <text key={lab + i} x={x} y={height - padB + 18} fontSize="11" textAnchor="middle" fill="#666">
              {lab}
            </text>
          );
        })}

        {series.map((s, si) => {
          const pts = [];
          for (let i = 0; i < n; i++) {
            const v = s.data[i];
            if (!Number.isFinite(v)) pts.push(null);
            else pts.push({ x: xAt(i), y: yAt(v) });
          }

          const segments = [];
          let cur = [];
          for (const p of pts) {
            if (p === null) {
              if (cur.length >= 2) segments.push(cur);
              cur = [];
            } else cur.push(p);
          }
          if (cur.length >= 2) segments.push(cur);

          return (
            <g key={si}>
              {segments.map((seg, idx) => (
                <path
                  key={idx}
                  d={buildPath(seg)}
                  fill="none"
                  stroke={s.stroke}
                  strokeWidth="2.5"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}

              {pts.map((p, idx) =>
                p ? <circle key={si + "-" + idx} cx={p.x} cy={p.y} r="2.6" fill={s.stroke} /> : null
              )}
            </g>
          );
        })}

        <g>
          {series.map((s, i) => (
            <g key={s.name} transform={`translate(${padL + i * 160}, ${padT + 2})`}>
              <rect x="0" y="0" width="10" height="10" fill={s.stroke} rx="2" />
              <text x="16" y="10" fontSize="12" fill="#333">
                {s.name}
              </text>
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}

/* ===== Alerts styles ===== */
function cellStyleVolume(v) {
  if (v == null) return {};
  if (v < 0) return { background: "#fee2e2", color: "#991b1b", fontWeight: 700 };
  if (v === 0) return { background: "#ffedd5", color: "#9a3412", fontWeight: 700 };
  return { background: "#dcfce7", color: "#166534", fontWeight: 700 };
}

function cellStyleDelta(v) {
  if (v == null) return {};
  if (v < 0) return { background: "#fee2e2", color: "#991b1b", fontWeight: 700 };
  if (v === 0) return { background: "#ffedd5", color: "#9a3412", fontWeight: 700 };
  return { background: "#dcfce7", color: "#166534", fontWeight: 700 };
}

function cellStyleChlore(vNum) {
  if (!Number.isFinite(vNum)) return {};
  if (vNum < 0.3) return { background: "#fee2e2", color: "#991b1b", fontWeight: 700 };
  if (vNum < 0.5) return { background: "#ffedd5", color: "#9a3412", fontWeight: 700 };
  if (vNum <= 1.0) return { background: "#dcfce7", color: "#166534", fontWeight: 700 };
  return { background: "#fee2e2", color: "#991b1b", fontWeight: 700 };
}

export default function App() {
  /* ===== ADMIN ===== */
  const [isAdmin, setIsAdmin] = useState(false);
  const [pinInput, setPinInput] = useState("");

  useEffect(() => {
    const flag = localStorage.getItem(ADMIN_KEY);
    setIsAdmin(flag === "1");
  }, []);

  const loginAdmin = () => {
    if (pinInput === ADMIN_PIN) {
      setIsAdmin(true);
      localStorage.setItem(ADMIN_KEY, "1");
      setPinInput("");
      alert("Mode Admin activé ✅");
    } else {
      alert("PIN incorrect ❌");
      setPinInput("");
    }
  };

  const logoutAdmin = () => {
    setIsAdmin(false);
    localStorage.removeItem(ADMIN_KEY);
    alert("Mode Admin désactivé ✅");
  };

  /* ===== FORM ===== */
  const [date, setDate] = useState("");
  const [station, setStation] = useState("");
  const [agent, setAgent] = useState("");

  const [indexAuj, setIndexAuj] = useState("");
  const [indexHier, setIndexHier] = useState(null);

  const [chlore8, setChlore8] = useState("0.0");
  const [chlore18, setChlore18] = useState("0.0");

  // Pompes dynamiques
  const [pAuj, setPAuj] = useState([]);
  const [pHier, setPHier] = useState([]);

  // Edition (admin)
  const [editingId, setEditingId] = useState(null);

  /* ===== FILTRES (Année + Mois) ===== */
  const [annee, setAnnee] = useState("ALL");
  const [mois, setMois] = useState("ALL");

  /* ===== DATA ===== */
  const [allRecords, setAllRecords] = useState([]);

  useEffect(() => {
    const all = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    setAllRecords(Array.isArray(all) ? all : []);
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(allRecords));
  }, [allRecords]);

  const nbPompes = station ? POMPES_PAR_STATION[station] || 3 : 3;
  const agentsDispo = station ? AGENTS_PAR_STATION[station] || [] : [];

  /* ===== Records par station ===== */
  const recordsStation = useMemo(() => {
    if (!station) return [];
    return allRecords.filter((r) => r.station === station);
  }, [allRecords, station]);

  /* ===== Calculs station ASC (volume + deltas pompes) ===== */
  const computedStationRowsASC = useMemo(() => {
    if (!station) return [];

    const asc = recordsStation
      .slice()
      .sort((a, b) => (a.date > b.date ? 1 : a.date < b.date ? -1 : 0));

    let prevIndex = null;
    let prevP = Array.from({ length: nbPompes }, () => null);

    return asc.map((r) => {
      const ia = toNumberOrNull(r.indexAuj);

      const volRaw = prevIndex != null && ia != null ? ia - prevIndex : null;
      const volume = volRaw != null ? volRaw : null;

      const p = Array.isArray(r.pAuj) ? r.pAuj : [];
      const pToday = Array.from({ length: nbPompes }, (_, i) => toNumberOrNull(p[i]));

      const deltas = Array.from({ length: nbPompes }, (_, i) => {
        const ph = toNumberOrNull(prevP[i]);
        const pa = toNumberOrNull(pToday[i]);
        if (ph == null || pa == null) return null;
        return pa - ph;
      });

      prevIndex = ia;
      prevP = pToday;

      return {
        ...r,
        volume_jour: volume,
        d_p: deltas,
        pAuj_norm: pToday,
      };
    });
  }, [recordsStation, station, nbPompes]);

  /* ===== Filtrage année/mois ===== */
  const yearsAvailable = useMemo(() => {
    const ys = new Set();
    for (const r of computedStationRowsASC) {
      if (typeof r.date === "string" && r.date.length >= 4) ys.add(r.date.slice(0, 4));
    }
    return Array.from(ys).sort();
  }, [computedStationRowsASC]);

  useEffect(() => {
    setAnnee("ALL");
    setMois("ALL");
    setEditingId(null);
  }, [station]);

  const filteredRows = useMemo(() => {
    return computedStationRowsASC.filter((r) => {
      if (!r.date) return false;
      const y = r.date.slice(0, 4);
      const m = r.date.slice(5, 7);

      const okY = annee === "ALL" ? true : y === annee;
      const okM = mois === "ALL" ? true : m === mois;
      return okY && okM;
    });
  }, [computedStationRowsASC, annee, mois]);

  /* ===== Auto: index HIER & pompes HIER (form only) ===== */
  useEffect(() => {
    if (!station) return;

    setPAuj(Array.from({ length: nbPompes }, () => ""));
    setPHier(Array.from({ length: nbPompes }, () => null));

    const last = recordsStation
      .slice()
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))[0];

    if (last) {
      setIndexHier(toNumberOrNull(last.indexAuj));
      const p = Array.isArray(last.pAuj) ? last.pAuj : [];
      setPHier(Array.from({ length: nbPompes }, (_, i) => toNumberOrNull(p[i])));
    } else {
      setIndexHier(null);
      setPHier(Array.from({ length: nbPompes }, () => null));
    }

    setAgent("");
    setDate("");
    setIndexAuj("");
    setChlore8("0.0");
    setChlore18("0.0");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [station, nbPompes]);

  /* ===== Calculs (form) ===== */
  const volumeJourForm = useMemo(() => {
    const ih = toNumberOrNull(indexHier);
    const ia = toNumberOrNull(indexAuj);
    if (ih == null || ia == null) return null;
    return ia - ih;
  }, [indexHier, indexAuj]);

  const deltasPompesForm = useMemo(() => {
    return pAuj.map((v, i) => {
      const ph = toNumberOrNull(pHier[i]);
      const pa = toNumberOrNull(v);
      if (ph == null || pa == null) return null;
      return pa - ph;
    });
  }, [pAuj, pHier]);

  /* ===== Enregistrer / Modifier ===== */
  const resetForm = () => {
    setEditingId(null);
    setDate("");
    setAgent("");
    setIndexAuj("");
    setPAuj(Array.from({ length: nbPompes }, () => ""));
    setChlore8("0.0");
    setChlore18("0.0");
  };

  const enregistrer = () => {
    if (!station) return alert("Choisir la station");
    if (!date) return alert("Choisir la date");
    if (!agent) return alert("Choisir l’agent");
    if (indexAuj === "") return alert("Saisir l’index d’aujourd’hui");

    if (!agentsDispo.includes(agent)) {
      return alert("Agent غير مطابق لهذه station. اختار Agent صحيح.");
    }

    // anti doublon station+date (sauf si on modifie le même record)
    const exists = allRecords.some((r) => r.station === station && r.date === date && r.id !== editingId);
    if (exists) {
      return alert("⚠️ Cette date existe déjà pour cette station. Supprime/Modifie l’enregistrement existant.");
    }

    if (editingId) {
      if (!isAdmin) return alert("🔒 Seul Admin peut modifier.");
      setAllRecords((prev) =>
        prev.map((r) =>
          r.id === editingId
            ? {
                ...r,
                date,
                station,
                agent,
                indexAuj: Number(indexAuj),
                chlore8,
                chlore18,
                pAuj: pAuj.map((x) => (x === "" ? null : Number(x))),
                updatedAt: new Date().toISOString(),
              }
            : r
        )
      );
      alert("Modifié ✔️");
      resetForm();
      return;
    }

    const record = {
      id: crypto.randomUUID(),
      date,
      station,
      agent,
      indexAuj: Number(indexAuj),
      chlore8,
      chlore18,
      pAuj: pAuj.map((x) => (x === "" ? null : Number(x))),
      createdAt: new Date().toISOString(),
    };

    setAllRecords((prev) => [...prev, record]);
    alert("Enregistré ✔️");
    resetForm();
  };

  const supprimer = (id) => {
    if (!isAdmin) return alert("🔒 Suppression réservée à l’Admin.");
    if (!confirm("Supprimer cet enregistrement ?")) return;
    setAllRecords((prev) => prev.filter((r) => r.id !== id));
  };

  const modifier = (rec) => {
    if (!isAdmin) return alert("🔒 Modification réservée à l’Admin.");
    if (rec.station !== station) return; // sécurité

    setEditingId(rec.id);
    setDate(rec.date || "");
    setAgent(rec.agent || "");
    setIndexAuj(rec.indexAuj != null ? String(rec.indexAuj) : "");
    setChlore8(rec.chlore8 ?? "0.0");
    setChlore18(rec.chlore18 ?? "0.0");

    const p = Array.isArray(rec.pAuj) ? rec.pAuj : [];
    setPAuj(Array.from({ length: nbPompes }, (_, i) => (p[i] == null ? "" : String(p[i]))));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /* ===== Export CSV Station (filtré) ===== */
  const exporterCSVStation = () => {
    if (!station) return alert("Choisir une station");
    if (filteredRows.length === 0) return alert("Aucun enregistrement (filtre)");

    const header = [
      "date",
      "station",
      "agent",
      "index_auj",
      "volume_jour_m3",
      "chlore_8",
      "chlore_18",
      ...Array.from({ length: nbPompes }, (_, i) => `p${i + 1}_auj`),
      ...Array.from({ length: nbPompes }, (_, i) => `d_p${i + 1}`),
    ];

    const rows = filteredRows.map((r) => {
      const line = [
        r.date,
        r.station,
        r.agent,
        r.indexAuj,
        r.volume_jour,
        r.chlore8,
        r.chlore18,
        ...Array.from({ length: nbPompes }, (_, i) => r.pAuj_norm?.[i] ?? ""),
        ...Array.from({ length: nbPompes }, (_, i) => r.d_p?.[i] ?? ""),
      ];
      return line.map(csvEscape).join(",");
    });

    const csv = [header.map(csvEscape).join(","), ...rows].join("\n");
    const tagY = annee === "ALL" ? "ALL" : annee;
    const tagM = mois === "ALL" ? "ALL" : mois;
    downloadTextFile(`export_${station.replaceAll(" ", "_")}_${tagY}_${tagM}.csv`, csv);
  };

  /* ===== Export CSV GLOBAL ===== */
  const exporterCSVGlobal = () => {
    if (allRecords.length === 0) return alert("Aucun enregistrement");

    const header = ["date", "station", "agent", "index_auj", "chlore_8", "chlore_18", "pAuj_array"];
    const asc = allRecords.slice().sort((a, b) => (a.date > b.date ? 1 : -1));

    const rows = asc.map((r) => {
      const line = [r.date, r.station, r.agent, r.indexAuj, r.chlore8, r.chlore18, JSON.stringify(r.pAuj || [])];
      return line.map(csvEscape).join(",");
    });

    const csv = [header.map(csvEscape).join(","), ...rows].join("\n");
    downloadTextFile(`export_GLOBAL.csv`, csv);
  };

  /* ===== DATA for GRAPHS (filtré) ===== */
  const graphLabels = useMemo(() => filteredRows.map((r) => r.date), [filteredRows]);
  const graphVolume = useMemo(
    () => filteredRows.map((r) => (Number.isFinite(r.volume_jour) ? r.volume_jour : null)),
    [filteredRows]
  );

  const graphDeltaPompesSeries = useMemo(() => {
    const palette = ["#16a34a", "#f97316", "#7c3aed", "#0ea5e9", "#ef4444"];
    return Array.from({ length: nbPompes }, (_, i) => ({
      name: `ΔP${i + 1}`,
      data: filteredRows.map((r) => (Number.isFinite(r.d_p?.[i]) ? r.d_p[i] : null)),
      stroke: palette[i % palette.length],
    }));
  }, [filteredRows, nbPompes]);

  const graphChl8 = useMemo(
    () => filteredRows.map((r) => (Number.isFinite(Number(r.chlore8)) ? Number(r.chlore8) : null)),
    [filteredRows]
  );
  const graphChl18 = useMemo(
    () => filteredRows.map((r) => (Number.isFinite(Number(r.chlore18)) ? Number(r.chlore18) : null)),
    [filteredRows]
  );

  const months = [
    { v: "01", n: "Janvier" },
    { v: "02", n: "Février" },
    { v: "03", n: "Mars" },
    { v: "04", n: "Avril" },
    { v: "05", n: "Mai" },
    { v: "06", n: "Juin" },
    { v: "07", n: "Juillet" },
    { v: "08", n: "Août" },
    { v: "09", n: "Septembre" },
    { v: "10", n: "Octobre" },
    { v: "11", n: "Novembre" },
    { v: "12", n: "Décembre" },
  ];

  return (
    <div style={{ padding: 24, maxWidth: 1100 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <h1 style={{ margin: 0 }}>Suivi des Stations — Mehdi EMG</h1>

        {/* ADMIN BAR */}
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {isAdmin ? (
            <>
              <span style={{ padding: "4px 10px", border: "1px solid #ddd", borderRadius: 999, fontSize: 12 }}>
                🔒 Admin
              </span>
              <button onClick={logoutAdmin}>Quitter Admin</button>
            </>
          ) : (
            <>
              <input
                type="password"
                inputMode="numeric"
                placeholder="PIN Admin"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, "").slice(0, 4))}
                style={{ width: 110 }}
              />
              <button onClick={loginAdmin}>Activer Admin</button>
            </>
          )}
        </div>
      </div>

      <p style={{ marginTop: 6, opacity: 0.75 }}>
        Agents: saisie فقط. Admin (PIN 1234): يمكنه <b>Modifier/Supprimer</b>.
      </p>

      <hr />

      {/* ===== FORM ===== */}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
        <label>
          Station :
          <select value={station} onChange={(e) => setStation(e.target.value)} style={{ marginLeft: 6 }}>
            <option value="">— Choisir —</option>
            {Object.keys(AGENTS_PAR_STATION).map((s) => (
              <option key={s} value={s}>
                {s} (Pompes: {POMPES_PAR_STATION[s] || 3})
              </option>
            ))}
          </select>
        </label>

        <label>
          Date :
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            style={{ marginLeft: 6 }}
            disabled={!station}
          />
        </label>

        <label>
          Agent :
          <select value={agent} onChange={(e) => setAgent(e.target.value)} disabled={!station} style={{ marginLeft: 6 }}>
            <option value="">— Choisir —</option>
            {agentsDispo.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </label>

        {editingId && (
          <span style={{ padding: "6px 10px", border: "1px solid #ddd", borderRadius: 8, background: "#f8fafc" }}>
            ✏️ Mode édition (Admin)
            <button style={{ marginLeft: 10 }} onClick={resetForm}>
              Annuler
            </button>
          </span>
        )}
      </div>

      <hr />

      <h3>Compteur</h3>
      <p>Index HIER : {indexHier ?? "—"}</p>
      <input
        type="text"
        placeholder="Index aujourd’hui"
        value={indexAuj}
        onChange={(e) => setIndexAuj(e.target.value.replace(/\D/g, ""))}
        disabled={!station}
      />
      <p>
        Volume du jour (m³) : <b style={cellStyleVolume(volumeJourForm)}>{volumeJourForm ?? "—"}</b>
      </p>

      <hr />

      <h3>Chlore</h3>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <div>
          <div style={{ fontSize: 12, opacity: 0.7 }}>8h</div>
          <select value={chlore8} onChange={(e) => setChlore8(e.target.value)} disabled={!station}>
            {CHLORE_OPTIONS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div style={{ fontSize: 12, opacity: 0.7 }}>18h</div>
          <select value={chlore18} onChange={(e) => setChlore18(e.target.value)} disabled={!station}>
            {CHLORE_OPTIONS.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        </div>
      </div>

      <hr />

      <h3>Pompes (index horaires) — {nbPompes} pompes</h3>
      {Array.from({ length: nbPompes }, (_, i) => (
        <div key={i} style={{ marginBottom: 10 }}>
          <p>
            Pompe {i + 1} — HIER : {pHier[i] ?? "—"} | Δ :{" "}
            <b style={cellStyleDelta(deltasPompesForm[i])}>{deltasPompesForm[i] ?? "—"}</b>
          </p>
          <input
            type="text"
            placeholder="Index aujourd’hui (h)"
            value={pAuj[i] ?? ""}
            onChange={(e) => {
              const n = [...pAuj];
              n[i] = e.target.value.replace(/\D/g, "");
              setPAuj(n);
            }}
            disabled={!station}
          />
        </div>
      ))}

      <button onClick={enregistrer} disabled={!station}>
        {editingId ? "Enregistrer modification" : "Enregistrer"}
      </button>

      <hr />

      {/* ===== FILTRES ===== */}
      <h2>Filtres (Historique + Graphes + Export Station)</h2>
      {!station ? (
        <p>Choisis une station pour activer les filtres.</p>
      ) : (
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
          <label>
            Année :
            <select value={annee} onChange={(e) => setAnnee(e.target.value)} style={{ marginLeft: 6 }}>
              <option value="ALL">Toutes</option>
              {yearsAvailable.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </label>

          <label>
            Mois :
            <select value={mois} onChange={(e) => setMois(e.target.value)} style={{ marginLeft: 6 }}>
              <option value="ALL">Tous</option>
              {months.map((m) => (
                <option key={m.v} value={m.v}>
                  {m.v} — {m.n}
                </option>
              ))}
            </select>
          </label>

          <div style={{ opacity: 0.75 }}>
            Lignes affichées : <b>{filteredRows.length}</b>
          </div>
        </div>
      )}

      <hr />

      {/* ===== EXPORT ===== */}
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <h2 style={{ margin: 0 }}>Export Excel</h2>
        <button onClick={exporterCSVStation} disabled={!station || filteredRows.length === 0}>
          Exporter CSV (Station filtrée)
        </button>
        <button onClick={exporterCSVGlobal} disabled={allRecords.length === 0}>
          Exporter CSV (GLOBAL)
        </button>
      </div>

      <p style={{ opacity: 0.8 }}>* Le fichier .csv s’ouvre directement avec Excel.</p>

      <hr />

      {/* ===== GRAPHS ===== */}
      <h2>Graphes (Station)</h2>
      {!station ? (
        <p>Choisis une station pour afficher les graphes.</p>
      ) : filteredRows.length < 2 ? (
        <p>Ajoute au moins 2 jours (ou enlève les filtres) pour voir les graphes.</p>
      ) : (
        <>
          <LineChart
            title="Graphe Volume / jour (m³)"
            labels={graphLabels}
            series={[{ name: "Volume (m³)", data: graphVolume, stroke: "#2563eb" }]}
          />

          <LineChart title={`Graphe Δ Pompes (heures) — ${nbPompes} courbes`} labels={graphLabels} series={graphDeltaPompesSeries} />

          <LineChart
            title="Graphe Chlore — 8h & 18h"
            labels={graphLabels}
            series={[
              { name: "Chlore 8h", data: graphChl8, stroke: "#0ea5e9" },
              { name: "Chlore 18h", data: graphChl18, stroke: "#ef4444" },
            ]}
          />
        </>
      )}

      <hr />

      {/* ===== HISTORIQUE ===== */}
      <h2>Historique (station) — Dates en croissant</h2>
      {!station ? (
        <p>Choisis une station pour voir l’historique.</p>
      ) : filteredRows.length === 0 ? (
        <p>Aucun enregistrement (selon filtre) pour {station}.</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table border="1" cellPadding="6" style={{ borderCollapse: "collapse", marginTop: 10, minWidth: 980 }}>
            <thead>
              <tr>
                <th>Date</th>
                <th>Agent</th>
                <th>Index AUJ</th>
                <th>Volume (m³)</th>
                <th>Chlore 8h</th>
                <th>Chlore 18h</th>

                {Array.from({ length: nbPompes }, (_, i) => (
                  <th key={"p" + i}>P{i + 1} AUJ</th>
                ))}
                {Array.from({ length: nbPompes }, (_, i) => (
                  <th key={"d" + i}>ΔP{i + 1}</th>
                ))}

                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {filteredRows.map((r) => {
                const chl8 = Number(r.chlore8);
                const chl18 = Number(r.chlore18);

                return (
                  <tr key={r.id}>
                    <td>{r.date}</td>
                    <td>{r.agent}</td>

                    <td>{r.indexAuj ?? "—"}</td>
                    <td style={cellStyleVolume(r.volume_jour)}>{r.volume_jour ?? "—"}</td>

                    <td style={cellStyleChlore(chl8)}>{r.chlore8}</td>
                    <td style={cellStyleChlore(chl18)}>{r.chlore18}</td>

                    {Array.from({ length: nbPompes }, (_, i) => (
                      <td key={"pa" + i}>{r.pAuj_norm?.[i] ?? ""}</td>
                    ))}

                    {Array.from({ length: nbPompes }, (_, i) => (
                      <td key={"dp" + i} style={cellStyleDelta(r.d_p?.[i])}>
                        {r.d_p?.[i] ?? "—"}
                      </td>
                    ))}

                    <td>
                      {isAdmin ? (
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <button onClick={() => modifier(r)}>Modifier</button>
                          <button onClick={() => supprimer(r.id)}>Supprimer</button>
                        </div>
                      ) : (
                        <span style={{ opacity: 0.6 }}>—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <p style={{ marginTop: 10, opacity: 0.75 }}>
            Alertes: Volume rouge (erreur), orange (0), vert (OK). Chlore: rouge &lt; 0.3, orange 0.3–0.5, vert 0.5–1.0.
          </p>
        </div>
      )}
    </div>
  );
}
