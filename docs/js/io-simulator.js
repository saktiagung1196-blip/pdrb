/**
 * Simulator Dampak Ekonomi Input-Output (I-O) Provinsi Riau (52 Industri)
 * Mendukung skenario ekspansi (+), kontraksi (-), dan multi-sektor secara simultan.
 */
(function () {
  "use strict";

  let ioData = null;
  let spilloverChart = null;
  let lastSimulationRows = [];

  // Skenario aktif (dalam satuan Miliar Rupiah)
  let activeShocks = [
    { idx: 12, amountMiliar: 1000 }, // I-13 Industri Makanan dan Minuman
    { idx: 30, amountMiliar: 500 },  // I-31 Konstruksi
    { idx: 7, amountMiliar: -750 },  // I-08 Pertambangan Minyak, Gas dan Panas Bumi
  ];

  const PRESETS = {
    cpo: [{ idx: 12, amountMiliar: 1000 }],
    infra: [{ idx: 30, amountMiliar: 1200 }],
    migas_drop: [{ idx: 7, amountMiliar: -750 }],
    realokasi: [
      { idx: 12, amountMiliar: 1000 },
      { idx: 30, amountMiliar: 500 },
      { idx: 7, amountMiliar: -750 },
    ],
  };

  function fmt(num, dec = 2) {
    if (num === null || num === undefined || !Number.isFinite(num)) return "-";
    return num.toLocaleString("id-ID", {
      minimumFractionDigits: dec,
      maximumFractionDigits: dec,
    });
  }

  function fmtSignedRp(valMiliar, unit = "miliar", dec = 2) {
    const scale = unit === "juta" ? 1000 : 1;
    const suffix = unit === "juta" ? "Jt" : "M";
    const scaled = valMiliar * scale;
    const sign = scaled > 0.0001 ? "+" : scaled < -0.0001 ? "-" : "";
    return `${sign}Rp ${fmt(Math.abs(scaled), dec)} ${suffix}`;
  }

  async function ensureIoData() {
    if (ioData) return ioData;
    try {
      const res = await fetch("./data/io_riau_52.json");
      if (!res.ok) return null;
      ioData = await res.json();
      populateDatalist();
      return ioData;
    } catch (e) {
      console.error("Gagal memuat io_riau_52.json:", e);
      return null;
    }
  }

  function populateDatalist() {
    const dl = document.getElementById("io-industries-datalist");
    if (!dl || !ioData) return;
    dl.innerHTML = ioData.industries
      .filter((ind) => ind.output_miliar > 0)
      .map((ind) => `<option value="${ind.code} - ${ind.name}"></option>`)
      .join("");
  }

  function getUnit() {
    return document.getElementById("io-unit-select")?.value || "miliar";
  }

  function updateSummaryTotals() {
    const unit = getUnit();
    const unitLabel = unit === "juta" ? "Juta Rupiah" : "Miliar Rupiah";
    document.querySelectorAll(".io-unit-label").forEach((el) => (el.textContent = unitLabel));

    let pos = 0;
    let neg = 0;
    activeShocks.forEach((s) => {
      const v = Number(s.amountMiliar) || 0;
      if (v > 0) pos += v;
      if (v < 0) neg += v;
    });
    const net = pos + neg;

    const posEl = document.getElementById("io-sum-pos");
    const negEl = document.getElementById("io-sum-neg");
    const netEl = document.getElementById("io-sum-net");

    if (posEl) posEl.textContent = fmtSignedRp(pos, unit);
    if (negEl) negEl.textContent = fmtSignedRp(neg, unit);
    if (netEl) {
      netEl.textContent = fmtSignedRp(net, unit);
      netEl.style.color = net > 0 ? "#16a34a" : net < 0 ? "#dc2626" : "#2563eb";
    }
  }

  function renderShockTable() {
    const tbody = document.getElementById("io-shock-tbody");
    if (!tbody || !ioData) return;

    const unit = getUnit();
    const scale = unit === "juta" ? 1000 : 1;

    if (activeShocks.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:#64748b;padding:14px">Belum ada industri dipilih. Gunakan pencarian di atas atau klik Quick Presets.</td></tr>`;
      updateSummaryTotals();
      return;
    }

    tbody.innerHTML = activeShocks
      .map((item, rowIdx) => {
        const ind = ioData.industries[item.idx];
        const val = Number(item.amountMiliar) || 0;
        const isNeg = val < 0;
        const displayVal = Number((val * scale).toFixed(2));
        return `
          <tr>
            <td>
              <strong style="color:#0f172a">${ind.code}. ${ind.name}</strong>
              <div style="font-size:10.5px;color:#64748b">Multiplier: ${fmt(ind.output_multiplier, 2)}x</div>
            </td>
            <td style="text-align:center">
              <span class="${isNeg ? "io-badge-con" : "io-badge-exp"}">
                ${isNeg ? "[-] Kontraksi" : "[+] Ekspansi"}
              </span>
            </td>
            <td style="text-align:right">
              <input type="number" step="any" class="io-shock-val-input" data-row="${rowIdx}" value="${displayVal}"
                style="width:110px;padding:5px 7px;border:1px solid ${isNeg ? "#fca5a5" : "#cbd5e1"};border-radius:6px;text-align:right;font-weight:700;color:${isNeg ? "#b91c1c" : "#0f172a"}" />
            </td>
            <td style="text-align:center">
              <button type="button" class="io-del-row" data-row="${rowIdx}" title="Hapus baris" style="border:none;background:none;color:#94a3b8;cursor:pointer;font-size:14px">✕</button>
            </td>
          </tr>
        `;
      })
      .join("");

    tbody.querySelectorAll(".io-shock-val-input").forEach((inp) => {
      inp.addEventListener("input", (e) => {
        const r = Number(e.target.dataset.row);
        const raw = parseFloat(e.target.value);
        const sc = getUnit() === "juta" ? 1000 : 1;
        activeShocks[r].amountMiliar = Number.isFinite(raw) ? raw / sc : 0;

        const badge = e.target.closest("tr")?.querySelector("td:nth-child(2) span");
        if (badge) {
          const isNeg = activeShocks[r].amountMiliar < 0;
          badge.className = isNeg ? "io-badge-con" : "io-badge-exp";
          badge.textContent = isNeg ? "[-] Kontraksi" : "[+] Ekspansi";
          e.target.style.color = isNeg ? "#b91c1c" : "#0f172a";
          e.target.style.borderColor = isNeg ? "#fca5a5" : "#cbd5e1";
        }
        updateSummaryTotals();
      });
    });

    tbody.querySelectorAll(".io-del-row").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const r = Number(e.target.dataset.row);
        activeShocks.splice(r, 1);
        renderShockTable();
        runSimulation();
      });
    });

    updateSummaryTotals();
  }

  async function runSimulation() {
    const data = await ensureIoData();
    if (!data) return;

    const unit = getUnit();
    const L = data.leontief_inverse;
    const dF = new Array(52).fill(0);

    activeShocks.forEach((s) => {
      if (s.idx >= 0 && s.idx < 52) {
        dF[s.idx] += Number(s.amountMiliar) || 0;
      }
    });

    // Hitung dX = L * dF (Miliar Rp)
    const dX = new Array(52).fill(0);
    for (let i = 0; i < 52; i++) {
      let sum = 0;
      for (let j = 0; j < 52; j++) {
        if (dF[j] !== 0) sum += L[i][j] * dF[j];
      }
      dX[i] = sum;
    }

    let totalDirect = 0;
    let totalOutput = 0;
    let totalPdrb = 0;
    let totalWage = 0;

    lastSimulationRows = data.industries.map((ind, i) => {
      const df_i = dF[i];
      const dx_i = dX[i];
      const dpdrb_i = dx_i * ind.coef_ntb;
      const dwage_i = dx_i * ind.coef_wage;

      totalDirect += df_i;
      totalOutput += dx_i;
      totalPdrb += dpdrb_i;
      totalWage += dwage_i;

      return {
        idx: i,
        code: ind.code,
        name: ind.name,
        dF: df_i,
        dX: dx_i,
        dPdrb: dpdrb_i,
        dWage: dwage_i,
        top_upstream: ind.top_upstream || [],
      };
    });

    const totalIndirect = totalOutput - totalDirect;
    const netMultiplier = Math.abs(totalDirect) > 0.0001 ? totalOutput / totalDirect : 0;

    renderKpiCards(totalOutput, totalDirect, totalIndirect, totalPdrb, totalWage, netMultiplier, unit);
    renderSpilloverChart(lastSimulationRows, unit);
    renderLinkageBadges();
    renderNarrative(totalOutput, totalDirect, totalIndirect, totalPdrb, totalWage, netMultiplier, unit);
    renderDetailTable(lastSimulationRows, unit);
  }

  function renderKpiCards(totalOutput, totalDirect, totalIndirect, totalPdrb, totalWage, mult, unit) {
    const el = document.getElementById("io-kpi-grid");
    if (!el) return;

    const cls = (v) => (v > 0.001 ? "pos" : v < -0.001 ? "neg" : "");
    const col = (v) => (v > 0.001 ? "#15803d" : v < -0.001 ? "#b91c1c" : "#0f172a");

    el.innerHTML = `
      <div class="io-kpi-box ${cls(totalOutput)}">
        <div style="font-size:11px;color:#475569;font-weight:600">Total Dampak Output</div>
        <div style="font-size:16px;font-weight:800;color:${col(totalOutput)};margin:4px 0">${fmtSignedRp(totalOutput, unit)}</div>
        <div style="font-size:11px;color:#64748b">Multiplier Bersih: <strong>${fmt(mult, 2)}x</strong></div>
      </div>
      <div class="io-kpi-box">
        <div style="font-size:11px;color:#475569;font-weight:600">Dampak Langsung (&Delta;F)</div>
        <div style="font-size:16px;font-weight:800;color:${col(totalDirect)};margin:4px 0">${fmtSignedRp(totalDirect, unit)}</div>
        <div style="font-size:11px;color:#64748b">Stimulus Bersih Awal</div>
      </div>
      <div class="io-kpi-box">
        <div style="font-size:11px;color:#475569;font-weight:600">Dampak Tidak Langsung</div>
        <div style="font-size:16px;font-weight:800;color:${col(totalIndirect)};margin:4px 0">${fmtSignedRp(totalIndirect, unit)}</div>
        <div style="font-size:11px;color:#64748b">Efek Antarsektor Domestik</div>
      </div>
      <div class="io-kpi-box">
        <div style="font-size:11px;color:#475569;font-weight:600">Tambahan PDRB (NTB)</div>
        <div style="font-size:16px;font-weight:800;color:${col(totalPdrb)};margin:4px 0">${fmtSignedRp(totalPdrb, unit)}</div>
        <div style="font-size:11px;color:#64748b">Nilai Tambah Bruto (2090)</div>
      </div>
      <div class="io-kpi-box">
        <div style="font-size:11px;color:#475569;font-weight:600">Kompensasi Upah / Gaji</div>
        <div style="font-size:16px;font-weight:800;color:${col(totalWage)};margin:4px 0">${fmtSignedRp(totalWage, unit)}</div>
        <div style="font-size:11px;color:#64748b">Pendapatan Tenaga Kerja (2010)</div>
      </div>
    `;
  }

  function renderSpilloverChart(rows, unit) {
    const canvas = document.getElementById("io-spillover-chart");
    if (!canvas || typeof Chart === "undefined") return;
    if (spilloverChart) spilloverChart.destroy();

    const scale = unit === "juta" ? 1000 : 1;
    const suffix = unit === "juta" ? "Jt" : "M";

    const top10 = [...rows]
      .filter((r) => Math.abs(r.dX) > 0.001)
      .sort((a, b) => Math.abs(b.dX) - Math.abs(a.dX))
      .slice(0, 10);

    spilloverChart = new Chart(canvas, {
      type: "bar",
      data: {
        labels: top10.map((r) => {
          const lbl = `${r.code}. ${r.name}`;
          return lbl.length > 32 ? lbl.slice(0, 30) + "…" : lbl;
        }),
        datasets: [
          {
            label: `Perubahan Output (${suffix} Rp)`,
            data: top10.map((r) => Number((r.dX * scale).toFixed(2))),
            backgroundColor: top10.map((r) => (r.dX >= 0 ? "#10b981" : "#ef4444")),
            borderRadius: 5,
          },
        ],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          datalabels: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const r = top10[ctx.dataIndex];
                return `${r.code}. ${r.name}: ${fmtSignedRp(r.dX, unit)} (PDRB: ${fmtSignedRp(r.dPdrb, unit)})`;
              },
            },
          },
        },
        scales: {
          x: {
            grid: { color: "#f1f5f9" },
            title: { display: true, text: `Perubahan Output (${unit === "juta" ? "Juta Rp" : "Miliar Rp"})` },
          },
          y: { ticks: { font: { size: 11 } } },
        },
      },
    });
  }

  function renderLinkageBadges() {
    const el = document.getElementById("io-linkage-badges");
    if (!el || !ioData) return;

    const items = activeShocks
      .filter((s) => Math.abs(s.amountMiliar) > 0)
      .slice(0, 4)
      .map((s) => {
        const ind = ioData.industries[s.idx];
        const links = (ind.top_upstream || [])
          .map((lk) => `<span style="background:#eff6ff;color:#1d4ed8;padding:2px 6px;border-radius:6px;font-weight:600">${lk.to_code}</span> (${fmt(lk.coef * 100, 1)}%)`)
          .join(", ");
        return `
          <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:8px;font-size:11.5px">
            <div style="font-weight:700;color:#0f172a">${ind.code}. ${ind.name}</div>
            <div style="color:#475569;margin-top:3px">Pemasok hulu utama: ${links || "Dominan input primer"}</div>
          </div>
        `;
      });

    el.innerHTML = items.length > 0 ? items.join("") : `<div style="font-size:12px;color:#64748b">Pilih industri untuk melihat rantai pasok hulu.</div>`;
  }

  function renderNarrative(totalOutput, totalDirect, totalIndirect, totalPdrb, totalWage, mult, unit) {
    const el = document.getElementById("io-narrative-box");
    if (!el) return;

    const unitText = unit === "juta" ? "Juta Rupiah" : "Miliar Rupiah";
    const scale = unit === "juta" ? 1000 : 1;

    const activeDesc = activeShocks
      .filter((s) => Math.abs(s.amountMiliar) > 0)
      .map((s) => {
        const ind = ioData.industries[s.idx];
        const sign = s.amountMiliar > 0 ? "+" : "-";
        return `<strong>${ind.code} ${ind.name}</strong> (${sign}Rp ${fmt(Math.abs(s.amountMiliar * scale), 2)} ${unit === "juta" ? "Jt" : "M"})`;
      })
      .join(", ");

    const nonStimulated = lastSimulationRows
      .filter((r) => Math.abs(r.dF) < 0.0001 && Math.abs(r.dX) > 0.01)
      .sort((a, b) => Math.abs(b.dX) - Math.abs(a.dX))
      .slice(0, 3)
      .map((r) => `<strong>${r.name}</strong> (${fmtSignedRp(r.dX, unit)})`)
      .join(", ");

    const direction = totalOutput >= 0 ? "ekspansi" : "kontraksi";

    el.innerHTML = `
      Simulasi skenario permintaan akhir pada ${activeDesc || "sektor terpilih"} dengan stimulus bersih sebesar <strong>${fmtSignedRp(totalDirect, unit)}</strong> (${unitText}) menghasilkan <strong>${direction} Total Output ekonomi sebesar ${fmtSignedRp(totalOutput, unit)}</strong> di Provinsi Riau (Efek Pengganda Bersih: <strong>${fmt(mult, 2)}x</strong>), yang terdiri atas dampak langsung ${fmtSignedRp(totalDirect, unit)} dan efek berantai tidak langsung antarsektor sebesar <strong>${fmtSignedRp(totalIndirect, unit)}</strong>.<br/><br/>
      Dari sisi penciptaan nilai tambah domestik, skenario ini berdampak pada <strong>Tambahan PDRB (Nilai Tambah Bruto) sebesar ${fmtSignedRp(totalPdrb, unit)}</strong>, termasuk perubahan <strong>Kompensasi Upah/Gaji Tenaga Kerja sebesar ${fmtSignedRp(totalWage, unit)}</strong>.${
        nonStimulated ? ` Sektor pemasok tidak langsung yang paling merasakan efek imbas adalah ${nonStimulated}.` : ""
      }
    `;
  }

  function renderDetailTable(rows, unit) {
    const tbody = document.querySelector("#io-detail-table tbody");
    if (!tbody) return;

    const filterText = (document.getElementById("io-table-filter")?.value || "").toLowerCase().trim();
    const filtered = rows.filter(
      (r) => !filterText || r.code.toLowerCase().includes(filterText) || r.name.toLowerCase().includes(filterText)
    );

    tbody.innerHTML = filtered
      .map((r) => {
        const bg =
          r.dX > 0.01 ? "rgba(220, 252, 231, 0.35)" : r.dX < -0.01 ? "rgba(254, 226, 226, 0.35)" : "transparent";
        return `
          <tr style="background:${bg}">
            <td><strong>${r.code}</strong></td>
            <td>${r.name}</td>
            <td class="num">${Math.abs(r.dF) > 0.0001 ? fmtSignedRp(r.dF, unit) : "-"}</td>
            <td class="num" style="font-weight:700;color:${r.dX > 0.001 ? "#15803d" : r.dX < -0.001 ? "#b91c1c" : "#64748b"}">${fmtSignedRp(r.dX, unit)}</td>
            <td class="num">${fmtSignedRp(r.dPdrb, unit)}</td>
            <td class="num">${fmtSignedRp(r.dWage, unit)}</td>
          </tr>
        `;
      })
      .join("");
  }

  function exportSimulationCsv() {
    if (!lastSimulationRows || lastSimulationRows.length === 0) return;
    const header = ["Kode", "Industri", "Stimulus_Miliar_Rp", "Dampak_Output_Miliar_Rp", "Tambahan_PDRB_Miliar_Rp", "Kompensasi_Upah_Miliar_Rp"];
    const lines = [header.join(",")];
    lastSimulationRows.forEach((r) => {
      lines.push(
        [
          r.code,
          `"${r.name.replace(/"/g, '""')}"`,
          r.dF.toFixed(4),
          r.dX.toFixed(4),
          r.dPdrb.toFixed(4),
          r.dWage.toFixed(4),
        ].join(",")
      );
    });
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "simulasi_io_riau_52_industri.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function bootSimulatorView() {
    const data = await ensureIoData();
    if (!data) {
      const tbody = document.getElementById("io-shock-tbody");
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="4" style="color:#dc2626;padding:12px;font-size:12px">
          ⚠️ File <code>docs/data/io_riau_52.json</code> belum ditemukan. Pastikan file JSON sudah diunggah ke folder <code>docs/data/</code>.
        </td></tr>`;
      }
      return;
    }
    renderShockTable();
    await runSimulation();
  }

  async function initIoSimulator() {
    // 1. Langsung muat data & hitung simulasi default saat halaman pertama kali dibuka
    await bootSimulatorView();

    // 2. Tangkap klik menu apa pun yang mengarah ke page "io-simulator"
    document.querySelectorAll('[data-page="io-simulator"]').forEach((btn) => {
      btn.addEventListener("click", () => {
        setTimeout(bootSimulatorView, 50);
      });
    });

    // 3. Pantau saat section #page-io-simulator ditampilkan agar Chart.js tergambar sempurna
    const sectionEl = document.getElementById("page-io-simulator");
    if (sectionEl && typeof MutationObserver !== "undefined") {
      const obs = new MutationObserver(() => {
        if (!sectionEl.classList.contains("hidden") && sectionEl.offsetParent !== null) {
          bootSimulatorView();
        }
      });
      obs.observe(sectionEl, { attributes: true, attributeFilter: ["class", "style"] });
    }

    document.querySelectorAll(".io-preset-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await ensureIoData();
        const key = btn.dataset.preset;
        if (PRESETS[key]) {
          activeShocks = PRESETS[key].map((x) => ({ ...x }));
          renderShockTable();
          runSimulation();
        }
      });
    });

    // Dukung tambah industri baik lewat tombol "+ Tambah" maupun saat memilih dari dropdown / menekan Enter
    const handleAddIndustry = async () => {
      const data = await ensureIoData();
      if (!data) return;
      const inp = document.getElementById("io-search-input");
      const q = (inp?.value || "").trim().toLowerCase();
      if (!q) return;

      const found = data.industries.find(
        (ind) =>
          `${ind.code} - ${ind.name}`.toLowerCase() === q ||
          ind.code.toLowerCase() === q ||
          ind.name.toLowerCase().includes(q)
      );
      if (found) {
        if (!activeShocks.some((s) => s.idx === found.idx)) {
          activeShocks.push({ idx: found.idx, amountMiliar: 100 });
          renderShockTable();
          runSimulation();
        }
        if (inp) inp.value = "";
      }
    };

    document.getElementById("io-add-row-btn")?.addEventListener("click", handleAddIndustry);
    document.getElementById("io-search-input")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleAddIndustry();
      }
    });

    document.getElementById("io-unit-select")?.addEventListener("change", () => {
      renderShockTable();
      runSimulation();
    });

    document.getElementById("io-run-btn")?.addEventListener("click", runSimulation);

    document.getElementById("io-reset-btn")?.addEventListener("click", () => {
      activeShocks = [];
      renderShockTable();
      runSimulation();
    });

    document.getElementById("io-table-filter")?.addEventListener("input", () => {
      renderDetailTable(lastSimulationRows, getUnit());
    });

    document.getElementById("io-copy-narrative")?.addEventListener("click", () => {
      const txt = document.getElementById("io-narrative-box")?.innerText || "";
      if (txt) {
        navigator.clipboard?.writeText(txt);
        const btn = document.getElementById("io-copy-narrative");
        const orig = btn.textContent;
        btn.textContent = "✅ Tersalin!";
        setTimeout(() => (btn.textContent = orig), 1800);
      }
    });

    document.getElementById("io-export-csv")?.addEventListener("click", exportSimulationCsv);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initIoSimulator);
  } else {
    initIoSimulator();
  }
})();
