// =====================================================================
// Supplier Risk Score - runs fully in the browser (no server needed).
// Same procedure as the original Python model. The settings below were
// fitted once on the whole data set (model_params.json of the old version).
// =====================================================================
const PARAMS = {
  k: 500,
  severity_floor: 0.1,
  p0: 0.0026542840696623235,
  caps: { ppm_adj: 26347.12481917964, failure_rate: 53.67647058823529, valuation: 80.0, rework: 532.5, notifications: 3.5 },
  mcda_weights: { valuation: 0.26974969768613083, ppm_adj: 0.2482217908920378, rework: 0.30073028117580203, notifications: 0.18129823024602934 },
  band_high: 60.20160241447645,   // score >= this -> High
  band_medium: 0.0                // score > 0 and >= this -> Medium, else Low
};

// ---------- the model ----------
function scoreYear(v) {
  const failureRate = v.deliveries > 0 ? (v.notifications * 100) / v.deliveries : 0;
  const ppmAdj = v.claimed > 0
    ? ((v.claimed + PARAMS.k * PARAMS.p0) / (v.delivered + PARAMS.k)) * 1e6
    : 0;
  const raw = { ppm_adj: ppmAdj, failure_rate: failureRate, valuation: v.valuation, rework: v.rework, notifications: v.notifications };

  // normalize 0-1: log(1 + min(x, cap)) / log(1 + cap)
  const s = {};
  for (const c in raw) s[c] = Math.log1p(Math.min(raw[c], PARAMS.caps[c])) / Math.log1p(PARAMS.caps[c]);

  // RPN
  const f = PARAMS.severity_floor;
  const P = (s.ppm_adj + s.failure_rate) / 2;
  const S = (s.valuation + s.rework) / 2;
  const rpnRaw = Math.sqrt((f + (1 - f) * P) * (f + (1 - f) * S));
  const rpn = (rpnRaw - f) / (1 - f);

  // MCDA (CRITIC weights)
  const W = PARAMS.mcda_weights;
  const mcda = s.valuation * W.valuation + s.ppm_adj * W.ppm_adj + s.rework * W.rework + s.notifications * W.notifications;

  // Euclidean
  const euc = Math.sqrt(s.valuation ** 2 + s.ppm_adj ** 2 + s.rework ** 2 + s.notifications ** 2) / Math.sqrt(4);

  const score = ((rpn + mcda + euc) / 3) * 100;
  let band = "Low";
  if (score >= PARAMS.band_high) band = "High";
  else if (score >= PARAMS.band_medium && score > 0) band = "Medium";

  return { score, band, failure_rate: failureRate, ppm_adj: ppmAdj };
}

// risk category from the bands of all years
function classify(bands) {
  const n = bands.length;
  const nHigh = bands.filter((b) => b === "High").length;
  const nMedPlus = bands.filter((b) => b === "High" || b === "Medium").length;
  if (nHigh === n) return "Persistent_High";
  if (nHigh >= 2) return "High_2_years";
  if (nHigh === 1) return "High_1_year";
  if (nMedPlus === n) return "Persistent_Medium";
  if (nMedPlus >= 1) return "Occasional_Medium";
  return "Low";
}

// what to show for the category
//  all years High   -> Batch check
//  2+ years High    -> Sample check
//  anything else    -> just the category name
function decision(category) {
  if (category === "Persistent_High") return "Batch check";
  if (category === "High_2_years") return "Sample check";
  return category.replace(/_/g, " ");
}

// ---------- helpers ----------
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n, d = 2) => Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const FIELDS = ["notifications", "deliveries", "claimed", "delivered", "valuation", "rework"];
const LABELS = {
  notifications: "Number of quality notifications", deliveries: "Number of deliveries", claimed: "Claimed quantity",
  delivered: "Delivered quantity", valuation: "Defect valuation", rework: "Rework time"
};

// read + check the 6 inputs, returns numbers or throws Error
function readInputs(get, prefix = "") {
  const v = {};
  for (const f of FIELDS) {
    const raw = String(get(f) ?? "").replace(/,/g, "").trim();
    if (raw === "") throw new Error(`${prefix}${LABELS[f]} is missing.`);
    const n = Number(raw);
    if (!Number.isFinite(n)) throw new Error(`${prefix}${LABELS[f]} must be a number.`);
    if (n < 0) throw new Error(`${prefix}${LABELS[f]} must be 0 or more.`);
    v[f] = n;
  }
  return v;
}

function showError(box, msg) { box.textContent = msg; box.hidden = false; }

// ---------- tabs ----------
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
    tab.classList.add("active");
    $(tab.dataset.target).classList.add("active");
  });
});

// ================= Option 1: one year =================
$("s_go").addEventListener("click", () => {
  const err = $("s_error"), out = $("s_result");
  err.hidden = true; out.hidden = true;
  try {
    const v = readInputs((f) => $("s_" + f).value);
    const r = scoreYear(v);
    out.innerHTML = `<div class="result"><div class="big">
      <div class="score">${fmt(r.score, 1)}<small> / 100</small></div>
      <span class="badge ${r.band}">${r.band} risk</span></div></div>`;
    out.hidden = false;
  } catch (e) { showError(err, e.message); }
});
$("s_example").addEventListener("click", () => {
  const ex = { notifications: 3, deliveries: 12, claimed: 40, delivered: 1500, valuation: 120, rework: 300 };
  FIELDS.forEach((f) => ($("s_" + f).value = ex[f]));
});

// ================= Option 2: multiple years =================
const tbody = document.querySelector("#m_table tbody");
function addRow(values = {}) {
  const tr = document.createElement("tr");
  tr.innerHTML = `<td class="year"><input type="number" step="1" min="1900" max="2100" data-f="year"></td>` +
    FIELDS.map((f) => `<td><input type="number" min="0" step="any" data-f="${f}"></td>`).join("") +
    `<td><button class="remove" title="Remove this year">&times;</button></td>`;
  tr.querySelector(".remove").addEventListener("click", () => { if (tbody.rows.length > 2) tr.remove(); });
  Object.entries(values).forEach(([k, v]) => (tr.querySelector(`[data-f="${k}"]`).value = v));
  tbody.appendChild(tr);
}
addRow(); addRow();
$("m_add").addEventListener("click", () => { if (tbody.rows.length < 10) addRow(); });

$("m_example").addEventListener("click", () => {
  tbody.innerHTML = "";
  addRow({ year: 2023, notifications: 4, deliveries: 10, claimed: 60, delivered: 900, valuation: 150, rework: 400 });
  addRow({ year: 2024, notifications: 5, deliveries: 12, claimed: 80, delivered: 1100, valuation: 200, rework: 600 });
  addRow({ year: 2025, notifications: 0, deliveries: 15, claimed: 0, delivered: 2000, valuation: 0, rework: 0 });
});

$("m_go").addEventListener("click", () => {
  const err = $("m_error"), out = $("m_result");
  err.hidden = true; out.hidden = true;
  try {
    const rows = [...tbody.rows];
    if (rows.length < 2) throw new Error("Please enter at least 2 years.");
    const seen = [], results = [];
    rows.forEach((tr, i) => {
      const get = (f) => tr.querySelector(`[data-f="${f}"]`).value;
      const yr = String(get("year")).trim();
      if (!/^\d+$/.test(yr)) throw new Error(`Row ${i + 1}: the year must be a whole number.`);
      if (seen.includes(yr)) throw new Error(`The year ${yr} is entered twice.`);
      seen.push(yr);
      const r = scoreYear(readInputs(get, `Year ${yr}: `));
      r.year = Number(yr);
      results.push(r);
    });
    results.sort((a, b) => a.year - b.year);

    const category = classify(results.map((r) => r.band));
    const nHigh = results.filter((r) => r.band === "High").length;
    const lines = results.map((y) => `<tr>
        <td><b>${y.year}</b></td><td>${fmt(y.score, 1)}</td>
        <td><span class="badge ${y.band}">${y.band}</span></td>
        <td><div class="bar"><div class="${y.band}" style="width:${Math.min(100, y.score)}%"></div></div></td></tr>`).join("");

    out.innerHTML = `<div class="result">
      <div class="action-box">
        <div class="action-title">${esc(decision(category))}</div>
        <p class="cat-name">${nHigh} of ${results.length} years High</p>
      </div>
      <div class="table-wrap"><table class="years">
        <thead><tr><th>Year</th><th>Score</th><th>Band</th><th>Score bar (0-100)</th></tr></thead>
        <tbody>${lines}</tbody></table></div></div>`;
    out.hidden = false;
  } catch (e) { showError(err, e.message); }
});
