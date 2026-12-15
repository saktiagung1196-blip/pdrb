/**
 * Modul Analisis Ekonomi Regional Lanjutan (v2)
 * Tipologi Klassen (4 Kuadran), Location Quotient (LQ), & Shift-Share Analysis
 * Dashboard PDRB Provinsi Riau & 12 Kabupaten/Kota
 */
(function () {
  "use strict";

  const KAB_LIST = [
    "Kuantan Singingi",
    "Indragiri Hulu",
    "Indragiri Hilir",
    "Pelalawan",
    "Siak",
    "Kampar",
    "Rokan Hulu",
    "Bengkalis",
    "Rokan Hilir",
    "Kepulauan Meranti",
    "Pekanbaru",
    "Dumai",
  ];

  const QUARTER_ROMAN_TO_TEXT = {
    "TW I": "Triwulan_I",
    "TW II": "Triwulan_II",
    "TW III": "Triwulan_III",
    "TW IV": "Triwulan_IV",
    I: "Triwulan_I",
    II: "Triwulan_II",
    III: "Triwulan_III",
    IV: "Triwulan_IV",
  };

  let klassenChart = null;
  let lqChart = null;
  let ssChart = null;
  const jsonCache = new Map();

  function formatIndo(num, dec = 2) {
    if (num === null || num === undefined || !Number.isFinite(num)) return "-";
    return num.toLocaleString("id-ID", {
      minimumFractionDigits: dec,
      maximumFractionDigits: dec,
    });
  }

  function toSlug(name) {
    return name.trim().replace(/\s+/g, "_");
  }

  async function fetchJsonSafe(url) {
    if (jsonCache.has(url)) return jsonCache.get(url);
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = await res.json();
      jsonCache.set(url, data);
      return data;
    } catch {
      return null;
    }
  }

  function getActivePeriod() {
    const yearEl = document.getElementById("year");
    const quarterEl = document.getElementById("quarter");
    const year = yearEl ? yearEl.value : "2026";
    const quarterRaw = quarterEl
      ? (quarterEl.options[quarterEl.selectedIndex]?.text || quarterEl.value).trim()
      : "TW III";
    const quarterFile = QUARTER_ROMAN_TO_TEXT[quarterRaw] || quarterRaw.replace(/\s+/g, "_");
    return { year, quarterRaw, quarterFile, prevYear: String(Number(year) - 1) };
  }

  // Ekstraktor cerdas untuk semua variasi struktur JSON di docs/data/
  function extractLapus(json, base = "adhk") {
    if (!json) return { total: 0, yoy: 0, sectors: [] };

    const lu = json.lapangan_usaha || json.data?.lapangan_usaha || json;
    const sectors = [];
    let total = 0;

    // 1. Cari array rincian kategori di level mana pun
    let rawArray = null;
    if (Array.isArray(lu)) {
      rawArray = lu;
    } else if (typeof lu === "object") {
      for (const k of ["items", "kategori", "rows", "data", "sectors", "rincian", "series", "detail"]) {
        if (Array.isArray(lu[k]) && lu[k].length > 0) {
          rawArray = lu[k];
          break;
        }
      }
      // Cari array pertama di dalam object lu yang berisi objek kategori
      if (!rawArray) {
        for (const val of Object.values(lu)) {
          if (Array.isArray(val) && val.length >= 5 && typeof val[0] === "object") {
            rawArray = val;
            break;
          }
        }
      }
    }

    if (rawArray) {
      rawArray.forEach((item) => {
        if (!item || typeof item !== "object") return;
        const name =
          item.nama ||
          item.kategori ||
          item.uraian ||
          item.name ||
          item.label ||
          item.sektor ||
          item.lapangan_usaha ||
          "";
        if (!name || /^(total|jumlah|pdrb\b)/i.test(String(name).trim())) return;

        const val = Number(
          base === "adhb"
            ? item.adhb ?? item.nilai_adhb ?? item.value_adhb ?? item.val_adhb ?? item.adhk ?? 0
            : item.adhk ?? item.nilai_adhk ?? item.value_adhk ?? item.val_adhk ?? item.adhb ?? 0
        );

        if (Number.isFinite(val)) {
          sectors.push({
            nama: String(name).trim(),
            val,
            yoy: Number(item.yoy ?? item.pertumbuhan_yoy ?? NaN),
          });
          total += val;
        }
      });
    } else if (typeof lu === "object") {
      // 2. Fallback jika rincian disimpan sebagai dictionary { "A. Pertanian...": { adhk: ..., adhb: ... } }
      Object.entries(lu).forEach(([key, obj]) => {
        if (!obj || typeof obj !== "object" || Array.isArray(obj)) return;
        if (/^(summary|kpi|total|jumlah|meta|periode|wilayah)$/i.test(key.trim())) return;
        const val = Number(base === "adhb" ? obj.adhb ?? obj.nilai_adhb : obj.adhk ?? obj.nilai_adhk);
        if (Number.isFinite(val) && val > 0) {
          sectors.push({
            nama: key.trim(),
            val,
            yoy: Number(obj.yoy ?? NaN),
          });
          total += val;
        }
      });
    }

    const summary = lu.summary || lu.kpi || json.summary || json.kpi || {};
    const explicitTotal = Number(
      base === "adhb"
        ? summary.adhb ?? lu.total_adhb ?? json.adhb
        : summary.adhk ?? lu.total_adhk ?? json.adhk
    );
    if (Number.isFinite(explicitTotal) && explicitTotal > 0) total = explicitTotal;

    const yoy = Number(summary.yoy ?? summary.pertumbuhan_yoy ?? lu.yoy ?? json.yoy ?? NaN);
    return { total, yoy, sectors };
  }

  async function loadWilayahJson(wilayah, year, quarterFile) {
    const slug = toSlug(wilayah);
    const candidates =
      wilayah === "Provinsi Riau"
        ? [
            `./data/prov_${year}_${quarterFile}.json`,
            `./data/provinsi_${year}_${quarterFile}.json`,
            `./data/riau_${year}_${quarterFile}.json`,
          ]
        : [`./data/kab_${year}_${quarterFile}_${slug}.json`];

    for (const url of candidates) {
      const d = await fetchJsonSafe(url);
      if (d) return d;
    }
    return null;
  }

  // ==================== HITUNG TIPOLOGI KLASSEN, LQ & SHIFT-SHARE ====================
  async function updateRegionalAnalysis() {
    const pageEl = document.getElementById("page-regional");
    if (!pageEl || pageEl.classList.contains("hidden")) return;

    const { year, quarterRaw, quarterFile, prevYear } = getActivePeriod();
    const selectedKab = document.getElementById("reg-kab-select")?.value || "Pekanbaru";
    const base = document.getElementById("reg-base-select")?.value || "adhk";

    const periodNote = document.getElementById("reg-period-note");
    if (periodNote) {
      periodNote.textContent = `Periode Analisis: ${quarterRaw} ${year} (Pembanding YoY: ${quarterRaw} ${prevYear})`;
    }

    const [provCurrRaw, provPrevRaw, ...kabCurrRaws] = await Promise.all([
      loadWilayahJson("Provinsi Riau", year, quarterFile),
      loadWilayahJson("Provinsi Riau", prevYear, quarterFile),
      ...KAB_LIST.map((k) => loadWilayahJson(k, year, quarterFile)),
    ]);

    const kabPrevRaws = await Promise.all(KAB_LIST.map((k) => loadWilayahJson(k, prevYear, quarterFile)));

    const provCurr = extractLapus(provCurrRaw, base);
    const provPrev = extractLapus(provPrevRaw, base);

    let sumKabTotal = 0;
    const kabParsedList = KAB_LIST.map((nama, idx) => {
      const curr = extractLapus(kabCurrRaws[idx], base);
      const prev = extractLapus(kabPrevRaws[idx], base);
      sumKabTotal += curr.total;
      const growth =
        Number.isFinite(curr.yoy) && curr.yoy !== 0
          ? curr.yoy
          : prev.total > 0
          ? ((curr.total / prev.total) - 1) * 100
          : 0;
      return { nama, curr, prev, growth };
    });

    const refTotal = provCurr.total > 0 ? provCurr.total : sumKabTotal;
    const provGrowth =
      Number.isFinite(provCurr.yoy) && provCurr.yoy !== 0
        ? provCurr.yoy
        : provPrev.total > 0
        ? ((provCurr.total / provPrev.total) - 1) * 100
        : kabParsedList.reduce((acc, k) => acc + k.growth, 0) / KAB_LIST.length;

    const avgShare = 100 / KAB_LIST.length;
    const klassenPoints = kabParsedList.map((item) => {
      const share = refTotal > 0 ? (item.curr.total / refTotal) * 100 : 0;
      let kuadran = "Kuadran IV (Relatif Tertinggal)";
      let color = "#ef4444";
      if (item.growth >= provGrowth && share >= avgShare) {
        kuadran = "Kuadran I (Maju & Tumbuh Cepat)";
        color = "#16a34a";
      } else if (item.growth < provGrowth && share >= avgShare) {
        kuadran = "Kuadran II (Maju tapi Tertekan)";
        color = "#2563eb";
      } else if (item.growth >= provGrowth && share < avgShare) {
        kuadran = "Kuadran III (Berkembang Cepat)";
        color = "#eab308";
      }
      return {
        nama: item.nama,
        x: Number(item.growth.toFixed(2)),
        y: Number(share.toFixed(2)),
        kuadran,
        color,
      };
    });

    const targetIdx = Math.max(0, KAB_LIST.indexOf(selectedKab));
    const targetKab = kabParsedList[targetIdx];
    const targetKlassen = klassenPoints[targetIdx];

    // Susun peta referensi sektor Provinsi Riau (dari file provinsi atau agregasi 12 kab/kota)
    const provSectorsMap = new Map();
    if (provCurr.sectors.length > 0) {
      provCurr.sectors.forEach((s) => {
        const prevS = provPrev.sectors.find((p) => p.nama === s.nama);
        provSectorsMap.set(s.nama, { curr: s.val, prev: prevS ? prevS.val : 0 });
      });
    } else {
      kabParsedList.forEach((k) => {
        k.curr.sectors.forEach((s) => {
          const prevS = k.prev.sectors.find((p) => p.nama === s.nama);
          const existing = provSectorsMap.get(s.nama) || { curr: 0, prev: 0 };
          existing.curr += s.val;
          existing.prev += prevS ? prevS.val : 0;
          provSectorsMap.set(s.nama, existing);
        });
      });
    }

    const totalProvCurr = Array.from(provSectorsMap.values()).reduce((a, b) => a + b.curr, 0) || refTotal;
    const totalProvPrev = Array.from(provSectorsMap.values()).reduce((a, b) => a + b.prev, 0) || provPrev.total;
    const rProvTotal = totalProvPrev > 0 ? (totalProvCurr - totalProvPrev) / totalProvPrev : provGrowth / 100;

    const sectorAnalysis = targetKab.curr.sectors.map((s) => {
      const prevS = targetKab.prev.sectors.find((p) => p.nama === s.nama);
      const e_ij_t = s.val;
      const e_ij_0 = prevS ? prevS.val : 0;

      const provS = provSectorsMap.get(s.nama) || { curr: e_ij_t, prev: e_ij_0 };
      const shareWilayah = targetKab.curr.total > 0 ? e_ij_t / targetKab.curr.total : 0;
      const shareProv = totalProvCurr > 0 ? provS.curr / totalProvCurr : 0;
      const lq = shareProv > 0 ? shareWilayah / shareProv : 0;

      const r_i = provS.prev > 0 ? (provS.curr - provS.prev) / provS.prev : rProvTotal;
      const r_ij = e_ij_0 > 0 ? (e_ij_t - e_ij_0) / e_ij_0 : 0;

      const regShare = e_ij_0 * rProvTotal;
      const propShift = e_ij_0 * (r_i - rProvTotal);
      const diffShift = e_ij_0 * (r_ij - r_i);
      const totalShift = regShare + propShift + diffShift;

      return {
        nama: s.nama,
        val: e_ij_t,
        lq,
        isBasis: lq > 1,
        regShare,
        propShift,
        diffShift,
        totalShift,
      };
    });

    renderRegionalKpis(targetKab, targetKlassen, sectorAnalysis);
    renderKlassenChart(klassenPoints, provGrowth, avgShare, selectedKab);
    renderLqChart(sectorAnalysis, selectedKab);
    renderShiftShareChart(sectorAnalysis, selectedKab);
    renderRegionalTable(sectorAnalysis, selectedKab, quarterRaw, year);
    renderRegionalNarrative(targetKab, targetKlassen, sectorAnalysis, provGrowth, quarterRaw, year);
  }

  // ==================== RENDER KARTU KPI REGIONAL ====================
  function renderRegionalKpis(targetKab, targetKlassen, sectorAnalysis) {
    const el = document.getElementById("regional-kpis");
    if (!el) return;

    const basisCount = sectorAnalysis.filter((s) => s.isBasis).length;
    const topLq = [...sectorAnalysis].sort((a, b) => b.lq - a.lq)[0];
    const totalDiffShift = sectorAnalysis.reduce((a, b) => a + b.diffShift, 0);

    el.innerHTML = `
      <div class="kpi">
        <div class="kpi-label">Posisi Tipologi Klassen</div>
        <div class="kpi-value" style="font-size:16px;line-height:1.3;color:${targetKlassen.color}">${targetKlassen.kuadran}</div>
        <div class="kpi-sub">Pangsa ${formatIndo(targetKlassen.y, 2)}% &bull; YoY ${formatIndo(targetKlassen.x, 2)}%</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Jumlah Sektor Basis (LQ &gt; 1)</div>
        <div class="kpi-value">${basisCount} <span style="font-size:15px;font-weight:600;color:#64748b">/ ${sectorAnalysis.length} Kategori</span></div>
        <div class="kpi-sub">Unggulan spesialisasi daerah</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">LQ Tertinggi (Sektor Utama)</div>
        <div class="kpi-value">${topLq ? formatIndo(topLq.lq, 2) : "-"}</div>
        <div class="kpi-sub" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${topLq ? topLq.nama : "-"}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Differential Shift (Daya Saing)</div>
        <div class="kpi-value" style="color:${totalDiffShift >= 0 ? "#16a34a" : "#dc2626"}">${totalDiffShift >= 0 ? "+" : ""}${formatIndo(totalDiffShift, 2)} M</div>
        <div class="kpi-sub">Keunggulan kompetitif lokal (YoY)</div>
      </div>
    `;
  }

  // ==================== RENDER SCATTER PLOT TIPOLOGI KLASSEN ====================
  function renderKlassenChart(points, provGrowth, avgShare, selectedKab) {
    const canvas = document.getElementById("regional-klassen-chart");
    if (!canvas || typeof Chart === "undefined") return;
    if (klassenChart) klassenChart.destroy();

    const plugins = [];
    if (typeof ChartDataLabels !== "undefined") plugins.push(ChartDataLabels);

    plugins.push({
      id: "quadrantLinesAndLabels",
      afterDatasetsDraw(chart) {
        const { ctx, chartArea, scales } = chart;
        if (!chartArea || !scales.x || !scales.y) return;
        const xMid = scales.x.getPixelForValue(provGrowth);
        const yMid = scales.y.getPixelForValue(avgShare);

        ctx.save();
        ctx.strokeStyle = "#94a3b8";
        ctx.lineWidth = 1.2;
        ctx.setLineDash([5, 5]);

        if (xMid >= chartArea.left && xMid <= chartArea.right) {
          ctx.beginPath();
          ctx.moveTo(xMid, chartArea.top);
          ctx.lineTo(xMid, chartArea.bottom);
          ctx.stroke();
        }
        if (yMid >= chartArea.top && yMid <= chartArea.bottom) {
          ctx.beginPath();
          ctx.moveTo(chartArea.left, yMid);
          ctx.lineTo(chartArea.right, yMid);
          ctx.stroke();
        }
        ctx.restore();

        // Gambar label nama wilayah di atas setiap titik (anti-gagal tanpa tergantung plugin)
        const meta = chart.getDatasetMeta(0);
        ctx.save();
        ctx.font = "600 11px Inter, sans-serif";
        ctx.textAlign = "center";
        meta.data.forEach((el, i) => {
          const p = points[i];
          if (!p) return;
          ctx.fillStyle = p.nama === selectedKab ? "#0f172a" : "#334155";
          ctx.fillText(p.nama, el.x, el.y - 12);
        });
        ctx.restore();
      },
    });

    klassenChart = new Chart(canvas, {
      type: "scatter",
      data: {
        datasets: [
          {
            label: "Kabupaten/Kota",
            data: points,
            backgroundColor: points.map((p) => p.color),
            borderColor: points.map((p) => (p.nama === selectedKab ? "#0f172a" : "#ffffff")),
            borderWidth: points.map((p) => (p.nama === selectedKab ? 3 : 1.5)),
            pointRadius: points.map((p) => (p.nama === selectedKab ? 10 : 7)),
            pointHoverRadius: 11,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 20, right: 24 } },
        plugins: {
          legend: { display: false },
          datalabels: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const p = ctx.raw;
                return `${p.nama}: YoY ${formatIndo(p.x, 2)}% | Pangsa ${formatIndo(p.y, 2)}% (${p.kuadran})`;
              },
            },
          },
        },
        scales: {
          x: {
            title: { display: true, text: `Pertumbuhan Ekonomi YoY (%) — Garis Putus: Riau (${formatIndo(provGrowth, 2)}%)` },
            grid: { color: "#f1f5f9" },
          },
          y: {
            title: { display: true, text: `Pangsa PDRB terhadap Provinsi Riau (%) — Rata-rata (${formatIndo(avgShare, 2)}%)` },
            beginAtZero: true,
            grid: { color: "#f1f5f9" },
          },
        },
      },
      plugins,
    });
  }

  // ==================== RENDER GRAFIK LOCATION QUOTIENT (LQ) ====================
  function renderLqChart(sectorAnalysis, selectedKab) {
    const canvas = document.getElementById("regional-lq-chart");
    const titleEl = document.getElementById("lq-title");
    if (titleEl) titleEl.textContent = `Location Quotient (LQ) — ${selectedKab}`;
    if (!canvas || typeof Chart === "undefined") return;
    if (lqChart) lqChart.destroy();

    const sorted = [...sectorAnalysis].sort((a, b) => b.lq - a.lq);

    lqChart = new Chart(canvas, {
      type: "bar",
      data: {
        labels: sorted.map((s) => (s.nama.length > 28 ? s.nama.slice(0, 26) + "…" : s.nama)),
        datasets: [
          {
            label: "Indeks LQ",
            data: sorted.map((s) => Number(s.lq.toFixed(2))),
            backgroundColor: sorted.map((s) => (s.lq > 1 ? "#2563eb" : "#cbd5e1")),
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
                const s = sorted[ctx.dataIndex];
                return `${s.nama}: LQ = ${formatIndo(s.lq, 2)} (${s.isBasis ? "Sektor Basis" : "Non-Basis"})`;
              },
            },
          },
        },
        scales: {
          x: { beginAtZero: true, title: { display: true, text: "Nilai LQ (> 1 = Sektor Basis)" } },
          y: { ticks: { font: { size: 11 } } },
        },
      },
    });
  }

  // ==================== RENDER GRAFIK SHIFT-SHARE ====================
  function renderShiftShareChart(sectorAnalysis, selectedKab) {
    const canvas = document.getElementById("regional-ss-chart");
    const titleEl = document.getElementById("ss-title");
    if (titleEl) titleEl.textContent = `Komponen Shift-Share (Miliar Rp) — ${selectedKab}`;
    if (!canvas || typeof Chart === "undefined") return;
    if (ssChart) ssChart.destroy();

    const topSectors = [...sectorAnalysis]
      .sort((a, b) => Math.abs(b.totalShift) - Math.abs(a.totalShift))
      .slice(0, 10);

    ssChart = new Chart(canvas, {
      type: "bar",
      data: {
        labels: topSectors.map((s) => (s.nama.length > 24 ? s.nama.slice(0, 22) + "…" : s.nama)),
        datasets: [
          {
            label: "Regional Share (N)",
            data: topSectors.map((s) => Number(s.regShare.toFixed(2))),
            backgroundColor: "#94a3b8",
          },
          {
            label: "Proportional Shift (M)",
            data: topSectors.map((s) => Number(s.propShift.toFixed(2))),
            backgroundColor: "#0ea5e9",
          },
          {
            label: "Differential Shift (C)",
            data: topSectors.map((s) => Number(s.diffShift.toFixed(2))),
            backgroundColor: "#10b981",
          },
        ],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          datalabels: { display: false },
          legend: { position: "bottom", labels: { boxWidth: 12, font: { size: 11 } } },
        },
        scales: {
          x: { stacked: true, title: { display: true, text: "Perubahan Nilai Tambah YoY (Miliar Rp)" } },
          y: { stacked: true, ticks: { font: { size: 11 } } },
        },
      },
    });
  }

  // ==================== RENDER TABEL & NARASI OTOMATIS ====================
  function renderRegionalTable(sectorAnalysis, selectedKab, quarterRaw, year) {
    const tbody = document.querySelector("#regional-table tbody");
    const titleEl = document.getElementById("reg-table-title");
    if (titleEl) titleEl.textContent = `Tabel Detail LQ & Shift-Share — ${selectedKab} (${quarterRaw} ${year})`;
    if (!tbody) return;

    if (sectorAnalysis.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#64748b;padding:16px">Rincian per kategori lapangan usaha belum tersedia untuk periode ${quarterRaw} ${year}.</td></tr>`;
      return;
    }

    tbody.innerHTML = sectorAnalysis
      .map(
        (s) => `
      <tr>
        <td>${s.nama}</td>
        <td>${formatIndo(s.val, 2)}</td>
        <td><strong>${formatIndo(s.lq, 2)}</strong></td>
        <td><span style="padding:3px 8px;border-radius:999px;font-size:11px;font-weight:600;background:${
          s.isBasis ? "#dbeafe;color:#1e40af" : "#f1f5f9;color:#475569"
        }">${s.isBasis ? "Basis (LQ > 1)" : "Non-Basis"}</span></td>
        <td>${formatIndo(s.regShare, 2)}</td>
        <td>${formatIndo(s.propShift, 2)}</td>
        <td style="color:${s.diffShift >= 0 ? "#16a34a" : "#dc2626"};font-weight:600">${formatIndo(s.diffShift, 2)}</td>
        <td><strong>${formatIndo(s.totalShift, 2)}</strong></td>
      </tr>
    `
      )
      .join("");
  }

  function renderRegionalNarrative(targetKab, targetKlassen, sectorAnalysis, provGrowth, quarterRaw, year) {
    const el = document.getElementById("regional-narrative");
    if (!el) return;

    const basisSectors = [...sectorAnalysis].filter((s) => s.isBasis).sort((a, b) => b.lq - a.lq);
    const topBasisNames = basisSectors
      .slice(0, 3)
      .map((s) => `<strong>${s.nama}</strong> (LQ ${formatIndo(s.lq, 2)})`)
      .join(", ");

    const topComp = [...sectorAnalysis].sort((a, b) => b.diffShift - a.diffShift)[0];

    el.innerHTML = `
      Pada periode <strong>${quarterRaw} ${year}</strong>, perekonomian <strong>${targetKab.nama}</strong> tumbuh sebesar <strong>${formatIndo(
      targetKab.growth,
      2
    )}% (YoY)</strong> dengan pangsa <strong>${formatIndo(
      targetKlassen.y,
      2
    )}%</strong> terhadap total PDRB Provinsi Riau (rata-rata pertumbuhan provinsi: <strong>${formatIndo(
      provGrowth,
      2
    )}%</strong>). Dalam pemetaan <strong>Tipologi Klassen</strong>, ${targetKab.nama} berada pada kategori <strong>${
      targetKlassen.kuadran
    }</strong>.<br/><br/>
      Berdasarkan perhitungan <strong>Location Quotient (LQ)</strong>, terdapat <strong>${
        basisSectors.length
      } kategori sektor basis (LQ &gt; 1)</strong> yang menjadi spesialisasi unggulan ${targetKab.nama}${
      topBasisNames ? `, dipimpin oleh ${topBasisNames}` : ""
    }. Sementara dari analisis <strong>Shift-Share</strong>, keunggulan daya saing lokal (<em>Differential Shift</em>) terbesar tercatat pada kategori <strong>${
      topComp ? topComp.nama : "-"
    }</strong> (${topComp && topComp.diffShift >= 0 ? "+" : ""}${topComp ? formatIndo(topComp.diffShift, 2) : "0"} Miliar Rp).
    `;
  }

  // ==================== INISIALISASI DROPDOWN & NAVIGASI ====================
  function initRegionalModule() {
    const kabSel = document.getElementById("reg-kab-select");
    if (kabSel && kabSel.options.length === 0) {
      KAB_LIST.forEach((kab) => {
        const opt = document.createElement("option");
        opt.value = kab;
        opt.textContent = kab;
        if (kab === "Pekanbaru") opt.selected = true;
        kabSel.appendChild(opt);
      });
    }

    document.querySelectorAll(".nav[data-page]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetPage = btn.dataset.page;
        document.querySelectorAll(".nav").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");

        document.querySelectorAll(".page").forEach((sec) => {
          sec.classList.toggle("hidden", sec.id !== `page-${targetPage}`);
        });

        if (targetPage === "regional") {
          updateRegionalAnalysis();
        }
      });
    });

    ["year", "quarter", "reg-kab-select", "reg-base-select"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("change", updateRegionalAnalysis);
    });

    const copyBtn = document.getElementById("copy-reg-narrative");
    if (copyBtn) {
      copyBtn.addEventListener("click", () => {
        const txt = document.getElementById("regional-narrative")?.innerText || "";
        if (txt) {
          navigator.clipboard?.writeText(txt);
          const orig = copyBtn.textContent;
          copyBtn.textContent = "✅ Tersalin!";
          setTimeout(() => (copyBtn.textContent = orig), 1800);
        }
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initRegionalModule);
  } else {
    initRegionalModule();
  }
})();
