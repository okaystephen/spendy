import { useState, useMemo, useCallback, useRef } from "react";
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, AreaChart, Area
} from "recharts";

// ─── Palette ────────────────────────────────────────────────────────────────
const BRAND = "#4E727E";
const BRAND_LIGHT = "#E8F0F2";
const BRAND_DARK = "#3A5560";

const CAT_PALETTE = [
  "#4E727E", "#E05C2F", "#C94F7A", "#1D9E75",
  "#BA7517", "#185FA5", "#639922", "#7F77DD",
  "#888780", "#0F6E56", "#D85A30", "#4A1B0C",
];

const HEAD_CAT_COLORS = {
  "Food & drinks": "#E05C2F",
  "Entertainment": "#4E727E",
  "Lifestyle": "#C94F7A",
  "Transportation": "#1D9E75",
  "Housing": "#BA7517",
  "Income": "#639922",
  "Miscellaneous": "#888780",
  "Savings": "#185FA5",
};

function catColor(name, index = 0) {
  return HEAD_CAT_COLORS[name] || CAT_PALETTE[index % CAT_PALETTE.length];
}

// ─── CSV / JSON Parser ───────────────────────────────────────────────────────
function parseCSV(text) {
  const sep = text.includes(";") ? ";" : ",";
  const lines = text.trim().split(/\r?\n/);
  const headers = lines[0].split(sep).map((h) => h.trim().replace(/^"|"$/g, ""));
  return lines.slice(1)
    .filter((l) => l.trim())
    .map((line) => {
      const vals = line.split(sep).map((v) => v.trim().replace(/^"|"$/g, ""));
      const obj = {};
      headers.forEach((h, i) => (obj[h] = vals[i] ?? ""));
      return obj;
    });
}

function normalizeRow(r) {
  // Support both Buddy CSV format and generic format
  const date = r.Date || r.date || r.DATE || "";
  const headCat = r["Head category"] || r.head_category || r.HeadCategory || r.Category || "";
  const cat = r.Category || r.category || r.CAT || headCat;
  const note = r.Note || r.note || r.Description || r.description || r.Memo || "";
  const amount = parseFloat(r.Amount || r.amount || r.AMOUNT || 0);
  const currency = r.Currency || r.currency || "PHP";
  return { date, headCat, cat, note, amount, currency };
}

function processRows(rows) {
  return rows
    .map(normalizeRow)
    .filter((r) => r.date && !isNaN(r.amount) && r.amount !== 0 && r.headCat !== "Savings")
    .sort((a, b) => b.date.localeCompare(a.date));
}

// ─── Formatters ──────────────────────────────────────────────────────────────
const fmt = (n, decimals = 0) =>
  "₱" + Math.abs(n).toLocaleString("en-PH", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

const fmtK = (n) => {
  const abs = Math.abs(n);
  if (abs >= 1_000_000) return "₱" + (abs / 1_000_000).toFixed(1) + "M";
  if (abs >= 1_000) return "₱" + (abs / 1_000).toFixed(0) + "k";
  return "₱" + abs.toFixed(0);
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortMonth = (ym) => {
  const [y, m] = ym.split("-");
  return MONTHS[parseInt(m) - 1] + " '" + y.slice(2);
};

// ─── Custom Tooltip ──────────────────────────────────────────────────────────
const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{
      background: "#fff", border: "0.5px solid #4E727E33",
      borderRadius: 10, padding: "10px 14px", fontSize: 12,
      boxShadow: "0 4px 16px rgba(78,114,126,0.12)"
    }}>
      <div style={{ fontWeight: 600, marginBottom: 6, color: BRAND_DARK }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color || BRAND, marginBottom: 2 }}>
          <span style={{ marginRight: 6 }}>{p.name}:</span>
          <strong>{fmt(Math.abs(p.value))}</strong>
        </div>
      ))}
    </div>
  );
};

// ─── Upload Screen ───────────────────────────────────────────────────────────
function UploadScreen({ onData }) {
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef();

  const handle = useCallback((file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const text = ev.target.result;
        let rows;
        if (file.name.endsWith(".json")) {
          rows = JSON.parse(text);
          if (!Array.isArray(rows)) throw new Error("JSON must be an array of objects.");
        } else {
          rows = parseCSV(text);
        }
        const txns = processRows(rows);
        if (!txns.length) throw new Error("No valid transactions found. Check column names.");
        onData(txns);
      } catch (e) {
        setError(e.message);
      }
    };
    reader.readAsText(file);
  }, [onData]);

  const onDrop = (e) => {
    e.preventDefault(); setDragging(false);
    handle(e.dataTransfer.files[0]);
  };

  return (
    <div style={{
      minHeight: "100vh", background: "#F7FAFB",
      display: "flex", alignItems: "center", justifyContent: "center",
      fontFamily: "'Inter', 'Segoe UI', sans-serif"
    }}>
      <div style={{ width: "100%", maxWidth: 480, padding: "0 24px" }}>
        {/* Logo */}
        <div style={{ textAlign: "center", marginBottom: 40 }}>
          <div style={{
            display: "inline-flex", alignItems: "center", gap: 8,
            fontSize: 32, fontWeight: 700, letterSpacing: -1
          }}>
            <span style={{ color: BRAND }}>Spen</span>
            <span style={{ color: "#1a1a1a" }}>dy</span>
          </div>
          <div style={{ fontSize: 14, color: "#6b7280", marginTop: 6 }}>
            Personal finance tracker &amp; analyzer
          </div>
        </div>

        {/* Drop zone */}
        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          onClick={() => inputRef.current.click()}
          style={{
            border: `2px dashed ${dragging ? BRAND : "#4E727E55"}`,
            borderRadius: 16, padding: "48px 32px", textAlign: "center",
            cursor: "pointer", background: dragging ? BRAND_LIGHT : "#fff",
            transition: "all 0.2s", marginBottom: 16
          }}
        >
          <div style={{ fontSize: 40, marginBottom: 12 }}>📂</div>
          <div style={{ fontSize: 16, fontWeight: 600, color: "#1a1a1a", marginBottom: 8 }}>
            Drop your file here
          </div>
          <div style={{ fontSize: 13, color: "#6b7280", marginBottom: 20 }}>
            Supports <strong>.csv</strong> and <strong>.json</strong> exports
          </div>
          <div style={{
            display: "inline-block", background: BRAND, color: "#fff",
            fontSize: 13, fontWeight: 600, padding: "10px 24px",
            borderRadius: 8, cursor: "pointer"
          }}>
            Browse file
          </div>
          <input
            ref={inputRef} type="file" accept=".csv,.json"
            style={{ display: "none" }}
            onChange={(e) => handle(e.target.files[0])}
          />
        </div>

        {error && (
          <div style={{
            background: "#FCEBEB", color: "#A32D2D", border: "0.5px solid #F09595",
            borderRadius: 8, padding: "10px 14px", fontSize: 13
          }}>
            ⚠️ {error}
          </div>
        )}

        {/* Format hint */}
        <div style={{
          background: "#fff", border: "0.5px solid #e5e7eb",
          borderRadius: 12, padding: "16px 20px", marginTop: 16
        }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: BRAND, marginBottom: 8 }}>
            Expected CSV columns (semicolon or comma separated):
          </div>
          <code style={{ fontSize: 11, color: "#374151", display: "block", lineHeight: 1.8 }}>
            Date · Head category · Category · Note · Amount · Currency
          </code>
          <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 8 }}>
            Compatible with Buddy, Money Manager, and similar apps.
            Negative amounts = expenses, positive = income.
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Stat Card ───────────────────────────────────────────────────────────────
function StatCard({ label, value, sub, accent }) {
  return (
    <div style={{
      background: "#fff", borderRadius: 12, padding: "16px 20px",
      border: "0.5px solid #e5e7eb", flex: 1, minWidth: 140
    }}>
      <div style={{ fontSize: 11, color: "#6b7280", marginBottom: 4, fontWeight: 500, textTransform: "uppercase", letterSpacing: 0.5 }}>
        {label}
      </div>
      <div style={{ fontSize: 22, fontWeight: 700, color: accent || "#1a1a1a", letterSpacing: -0.5 }}>
        {value}
      </div>
      {sub && <div style={{ fontSize: 11, color: "#9ca3af", marginTop: 3 }}>{sub}</div>}
    </div>
  );
}

// ─── Section Header ───────────────────────────────────────────────────────────
function SectionHeader({ children }) {
  return (
    <div style={{
      fontSize: 11, fontWeight: 700, color: BRAND,
      textTransform: "uppercase", letterSpacing: 1, marginBottom: 12
    }}>{children}</div>
  );
}

// ─── Card wrapper ─────────────────────────────────────────────────────────────
function Card({ children, style }) {
  return (
    <div style={{
      background: "#fff", borderRadius: 14, border: "0.5px solid #e5e7eb",
      padding: "20px 24px", ...style
    }}>
      {children}
    </div>
  );
}

// ─── Tab Button ───────────────────────────────────────────────────────────────
function Tab({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        padding: "8px 18px", fontSize: 13, fontWeight: active ? 600 : 400,
        color: active ? BRAND : "#6b7280",
        background: active ? BRAND_LIGHT : "transparent",
        border: "none", borderRadius: 8, cursor: "pointer",
        transition: "all 0.15s"
      }}
    >
      {label}
    </button>
  );
}

// ─── Main Dashboard ───────────────────────────────────────────────────────────
function Dashboard({ txns, onClear }) {
  const [tab, setTab] = useState("overview");
  const [search, setSearch] = useState("");
  const [filterCat, setFilterCat] = useState("");
  const [filterMonth, setFilterMonth] = useState("");
  const [filterType, setFilterType] = useState("");
  const [sortBy, setSortBy] = useState("date-desc");
  const [txnPage, setTxnPage] = useState(50);

  // ── Derived analytics ──────────────────────────────────────────────────────
  const { expenses, income, net, avgMonthlySpend, months, monthlySeries, catBreakdown, topSubCats, savingsRates, headCatTrend } = useMemo(() => {
    const expenses = txns.filter((t) => t.amount < 0 && t.headCat !== "Income");
    const income = txns.filter((t) => t.amount > 0);

    const totalExpense = expenses.reduce((s, t) => s + t.amount, 0);
    const totalIncome = income.reduce((s, t) => s + t.amount, 0);
    const net = totalIncome + totalExpense;

    // Monthly aggregation
    const monthMap = {};
    txns.forEach((t) => {
      const m = t.date.slice(0, 7);
      if (!monthMap[m]) monthMap[m] = { income: 0, expense: 0 };
      if (t.amount > 0) monthMap[m].income += t.amount;
      else monthMap[m].expense += Math.abs(t.amount);
    });
    const months = Object.keys(monthMap).sort();
    const monthlySeries = months.map((m) => ({
      month: shortMonth(m),
      Income: Math.round(monthMap[m].income),
      Expenses: Math.round(monthMap[m].expense),
      Net: Math.round(monthMap[m].income - monthMap[m].expense),
    }));

    const avgMonthlySpend = months.length > 0 ? Math.abs(totalExpense) / months.length : 0;

    // Category breakdown (expenses only)
    const catMap = {};
    expenses.forEach((t) => {
      catMap[t.headCat] = (catMap[t.headCat] || 0) + Math.abs(t.amount);
    });
    const catBreakdown = Object.entries(catMap)
      .sort((a, b) => b[1] - a[1])
      .map(([name, value], i) => ({ name, value: Math.round(value), color: catColor(name, i) }));

    // Sub-category breakdown
    const subMap = {};
    expenses.forEach((t) => {
      subMap[t.cat] = (subMap[t.cat] || 0) + Math.abs(t.amount);
    });
    const topSubCats = Object.entries(subMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, value]) => ({ name, value: Math.round(value) }));

    // Savings rate per month
    const savingsRates = months.map((m) => ({
      month: shortMonth(m),
      rate: monthMap[m].income > 0
        ? Math.round((1 - monthMap[m].expense / monthMap[m].income) * 100)
        : 0,
    }));

    // Head category trend (last 6 months)
    const last6 = months.slice(-6);
    const headCats = [...new Set(expenses.map((t) => t.headCat))];
    const headCatTrend = last6.map((m) => {
      const row = { month: shortMonth(m) };
      headCats.forEach((c) => {
        row[c] = Math.round(
          expenses.filter((t) => t.date.startsWith(m) && t.headCat === c)
            .reduce((s, t) => s + Math.abs(t.amount), 0)
        );
      });
      return row;
    });

    return {
      expenses, income, net,
      avgMonthlySpend,
      months, monthlySeries,
      catBreakdown, topSubCats,
      savingsRates, headCatTrend,
      totalExpense, totalIncome,
      headCats,
    };
  }, [txns]);

  const totalExpense = expenses.reduce((s, t) => s + t.amount, 0);
  const totalIncome = income.reduce((s, t) => s + t.amount, 0);
  const headCats = [...new Set(expenses.map((t) => t.headCat))];

  // ── Filtered transactions ──────────────────────────────────────────────────
  const filteredTxns = useMemo(() => {
    let t = [...txns];
    if (search) {
      const q = search.toLowerCase();
      t = t.filter((tx) =>
        `${tx.note} ${tx.cat} ${tx.headCat} ${tx.amount}`.toLowerCase().includes(q)
      );
    }
    if (filterCat) t = t.filter((tx) => tx.headCat === filterCat);
    if (filterMonth) t = t.filter((tx) => tx.date.startsWith(filterMonth));
    if (filterType === "expense") t = t.filter((tx) => tx.amount < 0);
    if (filterType === "income") t = t.filter((tx) => tx.amount > 0);
    t.sort((a, b) => {
      if (sortBy === "date-desc") return b.date.localeCompare(a.date);
      if (sortBy === "date-asc") return a.date.localeCompare(b.date);
      if (sortBy === "amount-desc") return Math.abs(b.amount) - Math.abs(a.amount);
      if (sortBy === "amount-asc") return Math.abs(a.amount) - Math.abs(b.amount);
      return 0;
    });
    return t;
  }, [txns, search, filterCat, filterMonth, filterType, sortBy]);

  const allHeadCats = [...new Set(txns.map((t) => t.headCat))].sort();
  const allMonths = [...new Set(txns.map((t) => t.date.slice(0, 7)))].sort().reverse();
  const biggestExpense = [...txns].filter((t) => t.amount < 0).sort((a, b) => a.amount - b.amount)[0];
  const avgSavRate = savingsRates.length > 0
    ? Math.round(savingsRates.reduce((s, r) => s + r.rate, 0) / savingsRates.length)
    : 0;

  const last12Monthly = monthlySeries.slice(-12);
  const last12Savings = savingsRates.slice(-12);

  const CAT_BG = {
    "Food & drinks": "#FAECE7", "Entertainment": "#E1F5EE", "Lifestyle": "#FBEAF0",
    "Transportation": "#E1F5EE", "Housing": "#FAEEDA", "Income": "#EAF3DE",
    "Miscellaneous": "#F1EFE8", "Savings": "#E6F1FB",
  };
  const CAT_TEXT = {
    "Food & drinks": "#993C1D", "Entertainment": "#0F6E56", "Lifestyle": "#993556",
    "Transportation": "#0F6E56", "Housing": "#854F0B", "Income": "#3B6D11",
    "Miscellaneous": "#5F5E5A", "Savings": "#185FA5",
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div style={{ minHeight: "100vh", background: "#F7FAFB", fontFamily: "'Inter', 'Segoe UI', sans-serif" }}>
      {/* Top bar */}
      <div style={{
        background: "#fff", borderBottom: "0.5px solid #e5e7eb",
        padding: "0 28px", display: "flex", alignItems: "center",
        justifyContent: "space-between", height: 56, position: "sticky", top: 0, zIndex: 100
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: -0.5 }}>
            <span style={{ color: BRAND }}>Spen</span>
            <span style={{ color: "#1a1a1a" }}>dy</span>
          </div>
          <div style={{ display: "flex", gap: 4 }}>
            {["overview", "transactions", "insights"].map((t) => (
              <Tab key={t} label={t.charAt(0).toUpperCase() + t.slice(1)} active={tab === t} onClick={() => setTab(t)} />
            ))}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span style={{ fontSize: 12, color: "#9ca3af" }}>{txns.length.toLocaleString()} transactions</span>
          <button
            onClick={onClear}
            style={{
              fontSize: 12, padding: "6px 14px", border: "0.5px solid #F09595",
              borderRadius: 8, background: "transparent", color: "#A32D2D",
              cursor: "pointer", fontFamily: "inherit"
            }}
          >
            ✕ Clear data
          </button>
        </div>
      </div>

      <div style={{ padding: "24px 28px", maxWidth: 1200, margin: "0 auto" }}>

        {/* ── OVERVIEW TAB ── */}
        {tab === "overview" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {/* Stat row */}
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <StatCard label="Total income" value={fmt(totalIncome)} accent="#1D9E75" />
              <StatCard label="Total expenses" value={fmt(Math.abs(totalExpense))} accent="#D85A30" />
              <StatCard label="Net balance" value={fmt(net)} accent={net >= 0 ? "#1D9E75" : "#E24B4A"} />
              <StatCard label="Avg monthly spend" value={fmtK(avgMonthlySpend)} accent={BRAND} sub={`over ${months.length} months`} />
              <StatCard label="Transactions" value={txns.length.toLocaleString()} />
            </div>

            {/* Monthly bar chart */}
            <Card>
              <SectionHeader>Monthly cash flow (last 12 months)</SectionHeader>
              <div style={{ display: "flex", gap: 16, marginBottom: 12 }}>
                {[["Income", "#1D9E75"], ["Expenses", "#D85A30"]].map(([l, c]) => (
                  <div key={l} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#6b7280" }}>
                    <div style={{ width: 10, height: 10, borderRadius: 2, background: c }} />
                    {l}
                  </div>
                ))}
              </div>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={last12Monthly} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#9ca3af" }} tickLine={false} axisLine={false} />
                  <YAxis tickFormatter={fmtK} tick={{ fontSize: 11, fill: "#9ca3af" }} tickLine={false} axisLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="Income" fill="#1D9E75CC" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="Expenses" fill="#D85A30CC" radius={[4, 4, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </Card>

            {/* Bottom row: pie + top cats */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
              <Card>
                <SectionHeader>Spending by category</SectionHeader>
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie
                      data={catBreakdown} cx="50%" cy="50%"
                      innerRadius={55} outerRadius={90}
                      dataKey="value" nameKey="name"
                      paddingAngle={2}
                    >
                      {catBreakdown.map((entry, i) => (
                        <Cell key={i} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => fmt(v)} />
                  </PieChart>
                </ResponsiveContainer>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 14px", marginTop: 8 }}>
                  {catBreakdown.map((c, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "#6b7280" }}>
                      <div style={{ width: 9, height: 9, borderRadius: 2, background: c.color, flexShrink: 0 }} />
                      {c.name}
                    </div>
                  ))}
                </div>
              </Card>

              <Card>
                <SectionHeader>Top sub-categories</SectionHeader>
                <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 4 }}>
                  {topSubCats.map((c, i) => (
                    <div key={i}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
                        <span style={{ color: "#374151" }}>{c.name}</span>
                        <span style={{ fontWeight: 600, color: "#1a1a1a" }}>{fmt(c.value)}</span>
                      </div>
                      <div style={{ height: 6, background: "#f3f4f6", borderRadius: 3 }}>
                        <div style={{
                          height: 6, borderRadius: 3, background: BRAND,
                          width: `${Math.round(c.value / topSubCats[0].value * 100)}%`,
                          opacity: 0.7 + 0.3 * (1 - i / topSubCats.length)
                        }} />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        )}

        {/* ── TRANSACTIONS TAB ── */}
        {tab === "transactions" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {/* Filters */}
            <Card style={{ padding: "14px 20px" }}>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <input
                  value={search} onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search note, category, amount…"
                  style={{
                    flex: 1, minWidth: 200, fontSize: 13, padding: "7px 12px",
                    border: "0.5px solid #d1d5db", borderRadius: 8,
                    background: "#F7FAFB", color: "#1a1a1a", fontFamily: "inherit", outline: "none"
                  }}
                />
                {[
                  { id: "filter-cat", val: filterCat, set: setFilterCat, opts: allHeadCats, placeholder: "All categories" },
                  { id: "filter-month", val: filterMonth, set: setFilterMonth, opts: allMonths, placeholder: "All months" },
                ].map(({ id, val, set, opts, placeholder }) => (
                  <select key={id} value={val} onChange={(e) => set(e.target.value)}
                    style={{
                      fontSize: 12, padding: "7px 10px", border: "0.5px solid #d1d5db",
                      borderRadius: 8, background: "#F7FAFB", color: "#374151",
                      fontFamily: "inherit", cursor: "pointer", outline: "none"
                    }}>
                    <option value="">{placeholder}</option>
                    {opts.map((o) => <option key={o} value={o}>{o}</option>)}
                  </select>
                ))}
                <select value={filterType} onChange={(e) => setFilterType(e.target.value)}
                  style={{ fontSize: 12, padding: "7px 10px", border: "0.5px solid #d1d5db", borderRadius: 8, background: "#F7FAFB", color: "#374151", fontFamily: "inherit", cursor: "pointer", outline: "none" }}>
                  <option value="">All types</option>
                  <option value="expense">Expenses</option>
                  <option value="income">Income</option>
                </select>
                <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}
                  style={{ fontSize: 12, padding: "7px 10px", border: "0.5px solid #d1d5db", borderRadius: 8, background: "#F7FAFB", color: "#374151", fontFamily: "inherit", cursor: "pointer", outline: "none" }}>
                  <option value="date-desc">Newest first</option>
                  <option value="date-asc">Oldest first</option>
                  <option value="amount-desc">Largest amount</option>
                  <option value="amount-asc">Smallest amount</option>
                </select>
              </div>
            </Card>

            {/* Table */}
            <Card style={{ padding: 0, overflow: "hidden" }}>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: "#F7FAFB" }}>
                      {["Date", "Category", "Sub-category", "Note", "Amount"].map((h) => (
                        <th key={h} style={{
                          padding: "10px 16px", textAlign: h === "Amount" ? "right" : "left",
                          fontSize: 11, fontWeight: 600, color: "#6b7280",
                          textTransform: "uppercase", letterSpacing: 0.4,
                          borderBottom: "0.5px solid #e5e7eb", whiteSpace: "nowrap"
                        }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTxns.slice(0, txnPage).map((t, i) => (
                      <tr key={i} style={{ borderBottom: "0.5px solid #f3f4f6" }}
                        onMouseEnter={(e) => e.currentTarget.style.background = "#F7FAFB"}
                        onMouseLeave={(e) => e.currentTarget.style.background = ""}
                      >
                        <td style={{ padding: "9px 16px", color: "#9ca3af", whiteSpace: "nowrap" }}>{t.date}</td>
                        <td style={{ padding: "9px 16px" }}>
                          <span style={{
                            fontSize: 11, padding: "3px 9px", borderRadius: 20,
                            background: CAT_BG[t.headCat] || "#F1EFE8",
                            color: CAT_TEXT[t.headCat] || "#5F5E5A",
                            fontWeight: 500, whiteSpace: "nowrap"
                          }}>{t.headCat}</span>
                        </td>
                        <td style={{ padding: "9px 16px", color: "#374151" }}>{t.cat}</td>
                        <td style={{ padding: "9px 16px", color: "#9ca3af", maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {t.note || "—"}
                        </td>
                        <td style={{
                          padding: "9px 16px", textAlign: "right", fontWeight: 600, whiteSpace: "nowrap",
                          color: t.amount < 0 ? "#D85A30" : "#1D9E75"
                        }}>
                          {t.amount < 0 ? "−" : "+"}{fmt(Math.abs(t.amount))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {filteredTxns.length > txnPage && (
                <div style={{ padding: "12px 16px", borderTop: "0.5px solid #e5e7eb", display: "flex", alignItems: "center", gap: 12 }}>
                  <span style={{ fontSize: 12, color: "#9ca3af" }}>
                    Showing {txnPage} of {filteredTxns.length}
                  </span>
                  <button
                    onClick={() => setTxnPage((p) => p + 50)}
                    style={{
                      fontSize: 12, padding: "5px 14px", border: `0.5px solid ${BRAND}55`,
                      borderRadius: 7, background: "transparent", color: BRAND,
                      cursor: "pointer", fontFamily: "inherit"
                    }}
                  >
                    Load 50 more
                  </button>
                </div>
              )}
              {filteredTxns.length === 0 && (
                <div style={{ padding: 40, textAlign: "center", color: "#9ca3af", fontSize: 13 }}>
                  No transactions match your filters.
                </div>
              )}
            </Card>
          </div>
        )}

        {/* ── INSIGHTS TAB ── */}
        {tab === "insights" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {/* KPI grid */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 12 }}>
              <Card style={{ padding: "14px 18px" }}>
                <div style={{ fontSize: 11, color: "#6b7280", fontWeight: 500, textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 6 }}>Avg savings rate</div>
                <div style={{ fontSize: 26, fontWeight: 700, color: avgSavRate >= 20 ? "#1D9E75" : avgSavRate > 0 ? "#BA7517" : "#E24B4A" }}>
                  {avgSavRate}%
                </div>
                <div style={{ fontSize: 11, color: "#9ca3af" }}>{avgSavRate >= 20 ? "Healthy" : avgSavRate > 0 ? "Could improve" : "Overspending"}</div>
              </Card>
              <Card style={{ padding: "14px 18px" }}>
                <div style={{ fontSize: 11, color: "#6b7280", fontWeight: 500, textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 6 }}>Largest expense</div>
                <div style={{ fontSize: 22, fontWeight: 700, color: "#D85A30" }}>
                  {biggestExpense ? fmt(Math.abs(biggestExpense.amount)) : "—"}
                </div>
                <div style={{ fontSize: 11, color: "#9ca3af" }}>
                  {biggestExpense ? (biggestExpense.note || biggestExpense.cat) + " · " + biggestExpense.date : ""}
                </div>
              </Card>
              <Card style={{ padding: "14px 18px" }}>
                <div style={{ fontSize: 11, color: "#6b7280", fontWeight: 500, textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 6 }}>Income / expense ratio</div>
                <div style={{ fontSize: 26, fontWeight: 700, color: BRAND }}>
                  {Math.abs(totalExpense) > 0 ? (totalIncome / Math.abs(totalExpense)).toFixed(2) + "×" : "—"}
                </div>
                <div style={{ fontSize: 11, color: "#9ca3af" }}>Higher = better</div>
              </Card>
              <Card style={{ padding: "14px 18px" }}>
                <div style={{ fontSize: 11, color: "#6b7280", fontWeight: 500, textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 6 }}>Top spend category</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: "#1a1a1a" }}>
                  {catBreakdown[0]?.name || "—"}
                </div>
                <div style={{ fontSize: 11, color: "#D85A30" }}>
                  {catBreakdown[0] ? fmt(catBreakdown[0].value) : ""}
                </div>
              </Card>
              <Card style={{ padding: "14px 18px" }}>
                <div style={{ fontSize: 11, color: "#6b7280", fontWeight: 500, textTransform: "uppercase", letterSpacing: 0.4, marginBottom: 6 }}>Months tracked</div>
                <div style={{ fontSize: 26, fontWeight: 700, color: BRAND }}>{months.length}</div>
              </Card>
            </div>

            {/* Savings rate line chart */}
            <Card>
              <SectionHeader>Monthly savings rate</SectionHeader>
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={last12Savings} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="savGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={BRAND} stopOpacity={0.2} />
                      <stop offset="95%" stopColor={BRAND} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#9ca3af" }} tickLine={false} axisLine={false} />
                  <YAxis tickFormatter={(v) => v + "%"} tick={{ fontSize: 11, fill: "#9ca3af" }} tickLine={false} axisLine={false} />
                  <Tooltip formatter={(v) => v + "%"} content={({ active, payload, label }) => {
                    if (!active || !payload?.length) return null;
                    return (
                      <div style={{ background: "#fff", border: "0.5px solid #4E727E33", borderRadius: 10, padding: "10px 14px", fontSize: 12 }}>
                        <div style={{ fontWeight: 600, color: BRAND_DARK, marginBottom: 4 }}>{label}</div>
                        <div style={{ color: BRAND }}>Savings rate: <strong>{payload[0].value}%</strong></div>
                      </div>
                    );
                  }} />
                  <Area dataKey="rate" stroke={BRAND} strokeWidth={2} fill="url(#savGrad)" dot={{ r: 3, fill: BRAND, strokeWidth: 0 }} />
                </AreaChart>
              </ResponsiveContainer>
            </Card>

            {/* Stacked spend trend */}
            <Card>
              <SectionHeader>Spending by category (last 6 months)</SectionHeader>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px", marginBottom: 12 }}>
                {headCats.map((c, i) => (
                  <div key={c} style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "#6b7280" }}>
                    <div style={{ width: 9, height: 9, borderRadius: 2, background: catColor(c, i) }} />
                    {c}
                  </div>
                ))}
              </div>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={headCatTrend} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#9ca3af" }} tickLine={false} axisLine={false} />
                  <YAxis tickFormatter={fmtK} tick={{ fontSize: 11, fill: "#9ca3af" }} tickLine={false} axisLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  {headCats.map((c, i) => (
                    <Bar key={c} dataKey={c} stackId="a" fill={catColor(c, i)} radius={i === headCats.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]} maxBarSize={48} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </Card>

            {/* Net balance trend */}
            <Card>
              <SectionHeader>Net balance trend (last 12 months)</SectionHeader>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={last12Monthly} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" vertical={false} />
                  <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#9ca3af" }} tickLine={false} axisLine={false} />
                  <YAxis tickFormatter={fmtK} tick={{ fontSize: 11, fill: "#9ca3af" }} tickLine={false} axisLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="Net" radius={[4, 4, 0, 0]} maxBarSize={36}>
                    {last12Monthly.map((entry, i) => (
                      <Cell key={i} fill={entry.Net >= 0 ? "#1D9E7599" : "#D85A3099"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── App Root ─────────────────────────────────────────────────────────────────
export default function App() {
  const [txns, setTxns] = useState(null);

  if (!txns) return <UploadScreen onData={setTxns} />;
  return <Dashboard txns={txns} onClear={() => setTxns(null)} />;
}
