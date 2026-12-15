/**
 * Modul Analisis Ekonomi Regional Lengkap (v6)
 * Tipologi Klassen (4 Kuadran), Location Quotient (LQ), Shift-Share,
 * dan Tabel Analisis Overlay Base Economic Approach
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

  const Q_SHORT = {
    "Triwulan I": "TW I",
    "Triwulan II": "TW II",
    "Triwulan III": "TW III",
    "Triwulan IV": "TW IV",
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
    return name.trim().replace(/[^A-Za-z0-9_-]+/g, "_");
  }

  async function fetchJsonSafe(url) {
    if (jsonCache.has(url)) return jsonCache.get(url);
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = await res.json();
      if (data && data.error) return null;
      jsonCache.set(url, data);
      return data;
    } catch {
      return null;
    }
  }

  function getActivePeriod() {
    const yearEl = document.getElementById("year");
    const quarterEl = document.getElementById("quarter");
    const year = yearEl && yearEl.value ? String(yearEl.value) : "2026";
    // app.js mengisi <option value="Triwulan I">TW I</option>
    const quarterName = quarterEl && quarterEl.value ? quarterEl.value.trim() : "Triwulan III";
    const quarterLabel = Q_SHORT[quarterName] || quarterName;
    const quarterKey = `${year}_${quarterName.replace(/\s+/g, "_")}`;
    const prevYear = String(Number(year) - 1);
    const prevQuarterKey = `${prevYear}_${quarterName.replace(/\s+/g, "_")}`;
    return { year, prevYear, quarterName, quarterLabel, quarterKey, prevQuarterKey };
  }

  // Ekstraktor sesuai struktur JSON asli (satuan dikonversi dari Juta ke Miliar Rp)
  function extractLapus(json, base = "adhk") {
    if (!json) return { totalMiliar: 0, yoy: NaN, sectors: [] };

    const kpi = json.kpi || {};
    const totalRaw = Number(base === "adhb" ? kpi.adhb : kpi.adhk);
    const totalMiliar = Number.isFinite(totalRaw) ? totalRaw / 1000 : 0;
    const yoy = Number(kpi.yoy);

    const distKey = base === "adhb" ? "distribusi_adhb" : "distribusi_adhk";
    const distMap = new Map();
    const distArr = json.categories?.[distKey] || [];
    if (Array.isArray(distArr)) {
      distArr.forEach((d) => {
        if (d && d.lapangan_usaha != null) {
          distMap.set(String(d.lapangan_usaha).trim(), Number(d.nilai));
        }
      });
    }

    const rawSectors = Array.isArray(json.sectors) ? json.sectors : [];
    const sectors = rawSectors
      .filter((s) => s && s.lapangan_usaha && !/^(total|jumlah|pdrb\b)/i.test(String(s.lapangan_usaha).trim()))
      .map((s) => {
        const nama = String(s.lapangan_usaha).trim();
        const rawVal = Number(base === "adhb" ? s.adhb : s.adhk);
        const valMiliar = Number.isFinite(rawVal) ? rawVal / 1000 : 0;
        const sharePct = distMap.has(nama)
          ? distMap.get(nama)
          : totalMiliar > 0
          ? (valMiliar / totalMiliar) * 100
          : 0;
        return {
          nama,
          val: valMiliar,
          sharePct: Number.isFinite(sharePct) ? sharePct : 0,
          yoy: Number(s.yoy),
        };
      });

    const sumSectors = sectors.reduce((acc, s) => acc + s.val, 0);
    return {
      totalMiliar: totalMiliar > 0 ? totalMiliar : sumSectors,
      yoy,
      sectors,
    };
  }

  async function loadWilayahJson(wilayah, quarterKey) {
    if (wilayah === "Provinsi Riau") {
      return (
        (await fetchJsonSafe(`./data/provinsi_${quarterKey}.json`)) ||
        (await fetchJsonSafe(`./data/prov_${quarterKey}.json`))
      );
    }
    return await fetchJsonSafe(`./data/kab_${quarterKey}_${toSlug(wilayah)}.json`);
  }

  // ==================== HITUNG KLASSEN, LQ, SHIFT-SHARE & OVERLAY ====================
  async function updateRegionalAnalysis() {
    const pageEl = document.getElementById("page-regional");
    if (!pageEl || pageEl.classList.contains("hidden")) return;

    const { year, prevYear, quarterLabel, quarterKey, prevQuarterKey } = getActivePeriod();
    const selectedKab = document.getElementById("reg-kab-select")?.value || "Pekanbaru";
    const base = document.getElementById("reg-base-select")?.value || "adhk";

    const periodNote = document.getElementById("reg-period-note");
    if (periodNote) {
      periodNote.textContent = `Periode Analisis: ${quarterLabel} ${year} (Pembanding YoY: ${quarterLabel} ${prevYear})`;
    }

    const [provCurrRaw, provPrevRaw, ...kabCurrRaws] = await Promise.all([
      loadWilayahJson("Provinsi Riau", quarterKey),
      loadWilayahJson("Provinsi Riau", prevQuarterKey),
      ...KAB_LIST.map((k) => loadWilayahJson(k, quarterKey)),
    ]);

    const kabPrevRaws = await Promise.all(KAB_LIST.map((k) => loadWilayahJson(k, prevQuarterKey)));

    const provCurr = extractLapus(provCurrRaw, base);
    const provPrev = extractLapus(provPrevRaw, base);

    let sumKabTotal = 0;
    const kabParsedList = KAB_LIST.map((nama, idx) => {
      const curr = extractLapus(kabCurrRaws[idx], base);
      const prev = extractLapus(kabPrevRaws[idx], base);
      sumKabTotal += curr.totalMiliar;
      const growth = Number.isFinite(curr.yoy)
        ? curr.yoy
        : prev.totalMiliar > 0
        ? ((curr.totalMiliar / prev.totalMiliar) - 1) * 100
        : 0;
      return { nama, curr, prev, growth };
    });

    const refTotal = provCurr.totalMiliar > 0 ? provCurr.totalMiliar : sumKabTotal;
    const provGrowth = Number.isFinite(provCurr.yoy)
      ? provCurr.yoy
      : provPrev.totalMiliar > 0
      ? ((provCurr.totalMiliar / provPrev.totalMiliar) - 1) * 100
      : kabParsedList.reduce((acc, k) => acc + k.growth, 0) / KAB_LIST.length;

    // 1. Tipologi Klassen 12 Kabupaten/Kota
    const avgShare = 100 / KAB_LIST.length;
    const klassenPoints = kabParsedList.map((item) => {
      const share = refTotal > 0 ? (item.curr.totalMiliar / refTotal) * 100 : 0;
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

    // 2. Peta Referensi Sektor Provinsi Riau
    const provSectorsMap = new Map();
    if (provCurr.sectors.length > 0) {
      provCurr.sectors.forEach((s) => {
        const prevS = provPrev.sectors.find((p) => p.nama === s.nama);
        provSectorsMap.set(s.nama, {
          curr: s.val,
          prev: prevS ? prevS.val : 0,
          sharePct: s.sharePct,
          yoy: s.yoy,
        });
      });
    } else {
      kabParsedList.forEach((k) => {
        k.curr.sectors.forEach((s) => {
          const prevS = k.prev.sectors.find((p) => p.nama === s.nama);
          const existing = provSectorsMap.get(s.nama) || { curr: 0, prev: 0, sharePct: 0, yoy: NaN };
          existing.curr += s.val;
          existing.prev += prevS ? prevS.val : 0;
          provSectorsMap.set(s.nama, existing);
        });
      });
    }

    const totalProvCurr = Array.from(provSectorsMap.values()).reduce((a, b) => a + b.curr, 0) || refTotal;
    const totalProvPrev = Array.from(provSectorsMap.values()).reduce((a, b) => a + b.prev, 0) || provPrev.totalMiliar;
    const rProvTotal = totalProvPrev > 0 ? (totalProvCurr - totalProvPrev) / totalProvPrev : provGrowth / 100;

    // 3. Perhitungan LQ, Shift-Share, Klassen Sektoral & Overlay per Kategori
    const sectorAnalysis = targetKab.curr.sectors.map((s, idx) => {
      const prevKabS = targetKab.prev.sectors.find((p) => p.nama === s.nama);
      const provS = provSectorsMap.get(s.nama) || { curr: 0, prev: 0, sharePct: 0, yoy: NaN };

      const e_ij_t = s.val;
      const e_ij_0 = prevKabS ? prevKabS.val : 0;
      const shareKabPct = s.sharePct > 0 ? s.sharePct : targetKab.curr.totalMiliar > 0 ? (e_ij_t / targetKab.curr.totalMiliar) * 100 : 0;
      const shareProvPct = provS.sharePct > 0 ? provS.sharePct : totalProvCurr > 0 ? (provS.curr / totalProvCurr) * 100 : 0;

      const growthKabPct = Number.isFinite(s.yoy)
        ? s.yoy
        : e_ij_0 > 0
        ? ((e_ij_t - e_ij_0) / e_ij_0) * 100
        : targetKab.growth;

      const growthProvPct = Number.isFinite(provS.yoy)
        ? provS.yoy
        : provS.prev > 0
        ? ((provS.curr - provS.prev) / provS.prev) * 100
        : provGrowth;

      // Location Quotient (LQ)
      const lq = shareProvPct > 0 ? shareKabPct / shareProvPct : 0;
      const isBasis = lq >= 1;

      // Shift-Share (dalam Miliar Rp) & Klasifikasi Tipe 1-4
      const r_i = growthProvPct / 100;
      const r_ij = growthKabPct / 100;
      const regShare = e_ij_0 * rProvTotal;
      const propShift = e_ij_0 * (r_i - rProvTotal);
      const diffShift = e_ij_0 * (r_ij - r_i);
      const totalShift = regShare + propShift + diffShift;

      let ssType = 4;
      if (propShift >= 0 && diffShift >= 0) ssType = 1;
      else if (propShift >= 0 && diffShift < 0) ssType = 2;
      else if (propShift < 0 && diffShift >= 0) ssType = 3;

      // Tipologi Klassen Sektoral (Kuadran 1..4)
      let klassenNum = 4;
      if (growthKabPct >= growthProvPct && shareKabPct >= shareProvPct) klassenNum = 1;
      else if (growthKabPct >= growthProvPct && shareKabPct < shareProvPct) klassenNum = 2;
      else if (growthKabPct < growthProvPct && shareKabPct >= shareProvPct) klassenNum = 3;

      // Overlay Base Economic Approach (Unggulan / Potensial / Non-Unggulan)
      let overlayStatus = "Non-Unggulan";
      let overlayBg = "#f1f5f9";
      let overlayColor = "#475569";
      let rowHighlight = "transparent";

      if (isBasis && klassenNum === 1) {
        overlayStatus = "Unggulan";
        overlayBg = "#fee2e2";
        overlayColor = "#991b1b";
        rowHighlight = "rgba(254, 226, 226, 0.45)";
      } else if (isBasis || klassenNum === 1 || klassenNum === 2) {
        overlayStatus = "Potensial";
        overlayBg = "#dbeafe";
        overlayColor = "#1e40af";
        rowHighlight = "rgba(219, 234, 254, 0.45)";
      }

      const codeMatch = s.nama.match(/^([A-Z](?:,\s*[A-Z])*)\./);
      const shortCode = codeMatch ? codeMatch[1] : `K${idx + 1}`;
      const cleanName = s.nama.replace(/^[A-Z](?:,\s*[A-Z])*\.\s*/, "");

      return {
        shortCode,
        nama: s.nama,
        cleanName,
        val: e_ij_t,
        shareKabPct,
        shareProvPct,
        growthKabPct,
        growthProvPct,
        klassenNum,
        lq,
        isBasis,
        ssType,
        regShare,
        propShift,
        diffShift,
        totalShift,
        overlayStatus,
        overlayBg,
        overlayColor,
        rowHighlight,
      };
    });

    renderRegionalKpis(targetKlassen, sectorAnalysis);
    renderKlassenChart(klassenPoints, provGrowth, avgShare, selectedKab);
    renderLqChart(sectorAnalysis, selectedKab);
    renderShiftShareChart(sectorAnalysis, selectedKab);
    renderRegionalTable(sectorAnalysis, selectedKab, quarterLabel, year);
    renderRegionalNarrative(targetKlassen, sectorAnalysis, selectedKab, quarterLabel, year);
  }

  // ==================== RENDER KARTU KPI REGIONAL ====================
  function renderRegionalKpis(targetKlassen, sectorAnalysis) {
    const el = document.getElementById("regional-kpis");
    if (!el) return;

    const unggulanCount = sectorAnalysis.filter((s) => s.overlayStatus === "Unggulan").length;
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
        <div class="kpi-label">Sektor Unggulan / Basis</div>
        <div class="kpi-value">${unggulanCount} Unggulan <span style="font-size:14px;font-weight:600;color:#64748b">(${basisCount} Basis)</span></div>
        <div class="kpi-sub">Hasil Overlay Base Economic Approach</div>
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
            backgroundColor: sorted.map((s) => (s.lq >= 1 ? "#2563eb" : "#cbd5e1")),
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
                return `${s.nama}: LQ = ${formatIndo(s.lq, 2)} (${s.isBasis ? "Basis" : "Non-Basis"})`;
              },
            },
          },
        },
        scales: {
          x: { beginAtZero: true, title: { display: true, text: "Nilai LQ (>= 1 = Sektor Basis)" } },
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

  // ==================== RENDER TABEL OVERLAY BASE ECONOMIC APPROACH ====================
  function renderRegionalTable(sectorAnalysis, selectedKab, quarterLabel, year) {
    const tbody = document.querySelector("#regional-table tbody");
    const titleEl = document.getElementById("reg-table-title");
    if (titleEl) {
      titleEl.textContent = `Tabel Analisis Overlay Base Economic Approach — ${selectedKab} (${quarterLabel} ${year})`;
    }
    if (!tbody) return;

    if (sectorAnalysis.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#64748b;padding:16px">Rincian kategori lapangan usaha belum tersedia untuk periode ${quarterLabel} ${year}.</td></tr>`;
      return;
    }

    tbody.innerHTML = sectorAnalysis
      .map(
        (s) => `
      <tr style="background:${s.rowHighlight}">
        <td><strong>${s.shortCode}</strong></td>
        <td>
          <strong>${s.cleanName}</strong><br/>
          <small style="color:#64748b">Kontribusi: ${formatIndo(s.shareKabPct, 2)}% (Riau ${formatIndo(s.shareProvPct, 2)}%) &bull; YoY: ${formatIndo(s.growthKabPct, 2)}%</small>
        </td>
        <td>
          <strong>${s.isBasis ? "Basis" : "Non-Basis"}</strong><br/>
          <small style="color:#64748b">(${formatIndo(s.lq, 2)})</small>
        </td>
        <td style="text-align:center"><strong>${s.ssType}</strong></td>
        <td style="text-align:center"><strong>${s.klassenNum}</strong></td>
        <td>
          <span style="padding:4px 10px;border-radius:999px;font-size:11.5px;font-weight:700;background:${s.overlayBg};color:${s.overlayColor}">
            ${s.overlayStatus}
          </span>
        </td>
        <td class="num">${formatIndo(s.val, 2)}</td>
        <td class="num" style="color:${s.diffShift >= 0 ? "#16a34a" : "#dc2626"};font-weight:600">${s.diffShift >= 0 ? "+" : ""}${formatIndo(s.diffShift, 2)}</td>
      </tr>
    `
      )
      .join("");
  }

  // ==================== RENDER NARASI OTOMATIS ====================
  function renderRegionalNarrative(targetKlassen, sectorAnalysis, selectedKab, quarterLabel, year) {
    const el = document.getElementById("regional-narrative");
    if (!el) return;

    const unggulan = sectorAnalysis.filter((s) => s.overlayStatus === "Unggulan").sort((a, b) => b.lq - a.lq);
    const potensial = sectorAnalysis.filter((s) => s.overlayStatus === "Potensial").sort((a, b) => b.lq - a.lq);
    const nonUnggulan = sectorAnalysis.filter((s) => s.overlayStatus === "Non-Unggulan");

    const unggulanList = unggulan
      .map((s) => `<strong>${s.nama}</strong> (LQ ${formatIndo(s.lq, 2)}, SS Tipe ${s.ssType}, Klassen ${s.klassenNum})`)
      .join(", ");
    const potensialList = potensial
      .slice(0, 4)
      .map((s) => `<strong>${s.nama}</strong> (LQ ${formatIndo(s.lq, 2)}, Klassen ${s.klassenNum})`)
      .join(", ");

    el.innerHTML = `
      Berdasarkan pemetaan <strong>Tipologi Klassen</strong> pada periode <strong>${quarterLabel} ${year}</strong>, perekonomian <strong>${selectedKab}</strong> berada pada <strong>${targetKlassen.kuadran}</strong> dengan pangsa <strong>${formatIndo(targetKlassen.y, 2)}%</strong> terhadap Provinsi Riau dan pertumbuhan <strong>${formatIndo(targetKlassen.x, 2)}% (YoY)</strong>.<br/><br/>
      Selanjutnya, berdasarkan hasil <strong>Analisis <em>Overlay Base Economic Approach</em></strong> (menggabungkan LQ, Shift-Share, dan Tipologi Klassen) dari ${sectorAnalysis.length} kategori lapangan usaha teridentifikasi:<br/>
      1. <strong>Kategori Unggulan (${unggulan.length} sektor):</strong> Merupakan sektor basis (LQ &ge; 1) sekaligus berada di Kuadran I Klassen${
        unggulanList ? `, meliputi ${unggulanList}` : " (tidak ada pada periode ini)"
      }.<br/>
      2. <strong>Kategori Potensial (${potensial.length} sektor):</strong> Memiliki keunggulan komparatif (basis) atau pertumbuhan di atas rata-rata Provinsi Riau${
        potensialList ? `, di antaranya ${potensialList}` : ""
      }.<br/>
      3. <strong>Kategori Non-Unggulan (${nonUnggulan.length} sektor):</strong> Sektor non-basis dengan laju pertumbuhan di bawah rata-rata Provinsi Riau.
    `;
  }

  // ==================== INISIALISASI DROPDOWN & EVENT ====================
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
        if (btn.dataset.page === "regional") {
          setTimeout(updateRegionalAnalysis, 30);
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
