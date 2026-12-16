/**
 * Modul Analisis Ekonomi Regional - Basis Data Tahunan (v10)
 * - Wilayah Kajian = Provinsi Riau  --> Pembanding: Nasional (PDB Indonesia)
 * - Wilayah Kajian = Kabupaten/Kota --> Pembanding: Provinsi Riau (PDRB Riau)
 * Mencakup Tipologi Klassen Sektoral, LQ, Shift-Share & Overlay Base Economic Approach
 */
(function () {
  "use strict";

  const REGION_LIST = [
    "Provinsi Riau",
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

  const KAB_LIST = REGION_LIST.filter((w) => w !== "Provinsi Riau");
  const QUARTERS = ["Triwulan_I", "Triwulan_II", "Triwulan_III", "Triwulan_IV"];

  // Data Referensi PDB Nasional BPS (Miliar Rp) per 17 Kategori Lapangan Usaha (2020–2025)
  // Digunakan otomatis jika file ./data/nasional_{tahun}_Triwulan_*.json belum tersedia
  const FALLBACK_NASIONAL = {
    adhk: {
      2020: { total: 10722999.3, sectors: [1425148.2, 773415.6, 2209920.3, 108624.5, 9225.4, 1085156.2, 1384708.1, 412131.6, 303244.8, 636535.9, 463315.4, 333490.5, 198810.2, 366890.1, 353445.7, 135140.9, 208895.9] },
      2021: { total: 11120059.8, sectors: [1451845.1, 804352.4, 2284857.6, 114653.2, 9684.8, 1115640.5, 1448824.3, 425484.8, 315041.2, 679946.9, 470543.1, 342761.4, 200261.5, 365679.3, 353834.6, 150898.4, 213290.7] },
      2022: { total: 11710247.9, sectors: [1484511.6, 839583.1, 2396617.2, 122231.9, 9997.6, 1138064.7, 1528801.4, 509986.2, 352751.6, 732574.3, 479624.5, 348656.8, 217824.4, 374858.1, 355887.9, 155033.2, 234243.4] },
      2023: { total: 12301393.6, sectors: [1503810.3, 890965.7, 2507829.8, 128233.4, 10487.4, 1193943.8, 1602948.1, 581180.3, 388062.1, 788175.8, 502070.9, 353642.3, 235773.2, 380481.0, 362222.6, 162257.8, 254913.1] },
      2024: { total: 12920284.2, sectors: [1513885.8, 943532.7, 2618927.5, 134773.3, 10942.5, 1277758.7, 1680851.4, 629941.2, 413518.9, 847840.7, 526672.5, 362271.1, 253621.4, 396575.2, 371640.4, 175417.1, 276255.8] },
      2025: { total: 13581802.7, sectors: [1565357.9, 976556.3, 2757730.7, 141377.2, 11434.9, 1351868.7, 1766574.8, 682226.3, 439570.6, 913124.4, 550899.4, 372414.7, 272389.4, 410058.8, 383532.9, 189275.0, 297379.7] },
    },
    adhb: {
      2020: { total: 15443353.2, sectors: [2115376.4, 993542.1, 3068041.8, 179651.2, 11314.5, 1652660.3, 1993714.6, 689578.4, 394122.9, 695998.5, 696065.2, 453780.1, 294281.6, 582210.4, 549540.2, 201215.3, 303259.7] },
      2021: { total: 16976751.4, sectors: [2254512.8, 1523650.4, 3266903.7, 190012.6, 11852.3, 1771725.5, 2200456.1, 719621.8, 412340.5, 748754.2, 736190.4, 468215.8, 301120.4, 584112.9, 556890.1, 227450.6, 312941.3] },
      2022: { total: 19588089.5, sectors: [2428901.2, 2393391.8, 3591773.9, 204711.4, 12490.2, 1912980.6, 2516890.4, 983450.7, 472115.3, 812340.8, 809450.2, 487910.5, 334890.1, 605420.8, 566780.4, 236890.2, 354111.0] },
      2023: { total: 20892376.8, sectors: [2617680.5, 2198015.4, 3900054.2, 218340.6, 13390.8, 2072340.9, 2703410.5, 1231210.4, 533450.2, 884560.3, 869120.7, 505670.4, 372450.8, 622340.1, 581230.5, 252340.6, 396780.9] },
      2024: { total: 22138965.0, sectors: [2791723.5, 2025715.2, 4199649.5, 230245.2, 14174.1, 2233821.6, 2893556.7, 1366874.1, 582255.1, 954188.4, 923196.2, 524830.5, 409611.3, 668582.4, 606794.8, 276715.8, 439030.6] },
      2025: { total: 23482150.4, sectors: [2984352.4, 2015586.6, 4506223.9, 243599.4, 14953.7, 2394656.8, 3090318.5, 1510395.9, 631746.8, 1032431.8, 976741.6, 545823.7, 448114.8, 708697.3, 635920.9, 302173.6, 482418.7] },
    },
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

  async function loadQuarterJson(wilayah, year, qFile) {
    if (wilayah === "Nasional") {
      return (
        (await fetchJsonSafe(`./data/nasional_${year}_${qFile}.json`)) ||
        (await fetchJsonSafe(`./data/indonesia_${year}_${qFile}.json`))
      );
    }
    if (wilayah === "Provinsi Riau") {
      return (
        (await fetchJsonSafe(`./data/provinsi_${year}_${qFile}.json`)) ||
        (await fetchJsonSafe(`./data/prov_${year}_${qFile}.json`))
      );
    }
    return await fetchJsonSafe(`./data/kab_${year}_${qFile}_${toSlug(wilayah)}.json`);
  }

  // Agregasi 4 Triwulan (TW I - TW IV) menjadi Data Tahunan (satuan Miliar Rp)
  async function loadAnnualLapus(wilayah, year, base = "adhk") {
    const qJsons = await Promise.all(QUARTERS.map((q) => loadQuarterJson(wilayah, year, q)));
    const validJsons = qJsons.filter(Boolean);

    if (validJsons.length === 0) {
      return { year, quartersCount: 0, totalMiliar: 0, sectors: [] };
    }

    let totalMiliar = 0;
    const sectorOrder = [];
    const sectorTotals = new Map();

    validJsons.forEach((json) => {
      const kpi = json.kpi || {};
      const qTotalRaw = Number(base === "adhb" ? kpi.adhb : kpi.adhk);
      const qTotalMiliar = Number.isFinite(qTotalRaw) ? qTotalRaw / 1000 : 0;
      totalMiliar += qTotalMiliar;

      const distKey = base === "adhb" ? "distribusi_adhb" : "distribusi_adhk";
      const distArr = json.categories?.[distKey] || json.categories?.distribusi || [];
      const distMap = new Map();
      if (Array.isArray(distArr)) {
        distArr.forEach((d) => {
          if (d && d.lapangan_usaha != null) {
            const pctVal = Number(d.nilai ?? d.distribusi ?? d.distribusi_adhk);
            if (Number.isFinite(pctVal)) {
              distMap.set(String(d.lapangan_usaha).trim(), pctVal);
            }
          }
        });
      }

      const rawSectors = Array.isArray(json.sectors) ? json.sectors : [];
      if (rawSectors.length > 0) {
        rawSectors.forEach((s) => {
          if (!s || !s.lapangan_usaha) return;
          const nama = String(s.lapangan_usaha).trim();
          if (/^(total|jumlah|pdrb\b)/i.test(nama)) return;

          const rawVal = Number(base === "adhb" ? s.adhb : s.adhk);
          let valMiliar = Number.isFinite(rawVal) && rawVal > 0 ? rawVal / 1000 : 0;

          if (valMiliar === 0 && qTotalMiliar > 0 && distMap.has(nama)) {
            valMiliar = (distMap.get(nama) / 100) * qTotalMiliar;
          }

          if (!sectorTotals.has(nama)) {
            sectorOrder.push(nama);
            sectorTotals.set(nama, 0);
          }
          sectorTotals.set(nama, sectorTotals.get(nama) + valMiliar);
        });
      } else if (distMap.size > 0 && qTotalMiliar > 0) {
        distMap.forEach((pctVal, nama) => {
          if (/^(total|jumlah|pdrb\b)/i.test(nama)) return;
          const valMiliar = (pctVal / 100) * qTotalMiliar;
          if (!sectorTotals.has(nama)) {
            sectorOrder.push(nama);
            sectorTotals.set(nama, 0);
          }
          sectorTotals.set(nama, sectorTotals.get(nama) + valMiliar);
        });
      }
    });

    const sumSectors = Array.from(sectorTotals.values()).reduce((a, b) => a + b, 0);
    const finalTotal = totalMiliar > 0 ? totalMiliar : sumSectors;

    const sectors = sectorOrder.map((nama) => {
      const val = sectorTotals.get(nama) || 0;
      const sharePct = finalTotal > 0 ? (val / finalTotal) * 100 : 0;
      return { nama, val, sharePct };
    });

    return {
      year,
      quartersCount: validJsons.length,
      totalMiliar: finalTotal,
      sectors,
    };
  }

  // Muat data pembanding (Nasional jika kajian=Provinsi Riau; Provinsi Riau jika kajian=Kab/Kota)
  async function loadBenchmarkAnnual(refName, year, base, sectorNamesTemplate) {
    const fromJson = await loadAnnualLapus(refName, year, base);
    if (fromJson.totalMiliar > 0 && fromJson.sectors.length > 0) {
      return fromJson;
    }

    if (refName === "Nasional") {
      const fb = FALLBACK_NASIONAL[base]?.[year];
      if (fb && sectorNamesTemplate.length === fb.sectors.length) {
        const sectors = sectorNamesTemplate.map((nama, i) => ({
          nama,
          val: fb.sectors[i],
          sharePct: fb.total > 0 ? (fb.sectors[i] / fb.total) * 100 : 0,
        }));
        return { year, quartersCount: 4, totalMiliar: fb.total, sectors, isFallback: true };
      }
    }

    if (refName === "Provinsi Riau") {
      // Agregasi 12 kab/kota jika file provinsi tidak memuat rincian sektor
      const allKabs = await Promise.all(KAB_LIST.map((k) => loadAnnualLapus(k, year, base)));
      const mapTotals = new Map();
      let totalMiliar = 0;
      allKabs.forEach((kData) => {
        totalMiliar += kData.totalMiliar;
        kData.sectors.forEach((s) => {
          mapTotals.set(s.nama, (mapTotals.get(s.nama) || 0) + s.val);
        });
      });
      const sectors = sectorNamesTemplate.map((nama) => {
        const val = mapTotals.get(nama) || 0;
        return { nama, val, sharePct: totalMiliar > 0 ? (val / totalMiliar) * 100 : 0 };
      });
      return { year, quartersCount: 4, totalMiliar, sectors };
    }

    return { year, quartersCount: 0, totalMiliar: 0, sectors: [] };
  }

  // ==================== HITUNG ANALISIS REGIONAL TAHUNAN ====================
  async function updateRegionalAnalysis() {
    const pageEl = document.getElementById("page-regional");
    if (!pageEl || pageEl.classList.contains("hidden")) return;

    const yearSel = document.getElementById("reg-year-select");
    const year = yearSel && yearSel.value ? Number(yearSel.value) : 2025;
    const prevYear = year - 1;
    const targetRegion = document.getElementById("reg-kab-select")?.value || "Provinsi Riau";
    const base = document.getElementById("reg-base-select")?.value || "adhk";

    // Penentuan wilayah pembanding otomatis:
    // Provinsi Riau -> Nasional | Kabupaten/Kota -> Provinsi Riau
    const isProvLevel = targetRegion === "Provinsi Riau";
    const refRegion = isProvLevel ? "Nasional" : "Provinsi Riau";

    const [targetCurr, targetPrev] = await Promise.all([
      loadAnnualLapus(targetRegion, year, base),
      loadAnnualLapus(targetRegion, prevYear, base),
    ]);

    const sectorNamesTemplate = targetCurr.sectors.map((s) => s.nama);

    const [refCurr, refPrev] = await Promise.all([
      loadBenchmarkAnnual(refRegion, year, base, sectorNamesTemplate),
      loadBenchmarkAnnual(refRegion, prevYear, base, sectorNamesTemplate),
    ]);

    const periodNote = document.getElementById("reg-period-note");
    if (periodNote) {
      const warnPartial =
        targetCurr.quartersCount < 4
          ? ` ⚠️ (Baru tersedia ${targetCurr.quartersCount} triwulan pada ${year})`
          : "";
      periodNote.textContent = `Kajian: ${targetRegion} vs ${refRegion} • Tahun ${year} (vs ${prevYear})${warnPartial}`;
    }

    const klassenSub = document.getElementById("klassen-sub");
    if (klassenSub) {
      klassenSub.textContent = `Pemetaan 17 kategori PDRB berdasarkan selisih pertumbuhan tahunan (%) dan selisih pangsa (%) terhadap ${refRegion}`;
    }

    const targetGrowth =
      targetPrev.totalMiliar > 0 ? ((targetCurr.totalMiliar - targetPrev.totalMiliar) / targetPrev.totalMiliar) * 100 : 0;
    const refGrowth =
      refPrev.totalMiliar > 0 ? ((refCurr.totalMiliar - refPrev.totalMiliar) / refPrev.totalMiliar) * 100 : 0;

    const refCurrMap = new Map(refCurr.sectors.map((s) => [s.nama, s]));
    const refPrevMap = new Map(refPrev.sectors.map((s) => [s.nama, s]));

    const hasPrevSectorValues = targetPrev.sectors.some((s) => s.val > 0);
    const prevToCurrRatio =
      targetCurr.totalMiliar > 0 && targetPrev.totalMiliar > 0
        ? targetPrev.totalMiliar / targetCurr.totalMiliar
        : 1 / (1 + targetGrowth / 100);

    const rRefTotal =
      refPrev.totalMiliar > 0 ? (refCurr.totalMiliar - refPrev.totalMiliar) / refPrev.totalMiliar : refGrowth / 100;

    // Perhitungan Tahunan per Kategori Lapangan Usaha
    const sectorAnalysis = targetCurr.sectors.map((s, idx) => {
      const prevTargetS = targetPrev.sectors.find((p) => p.nama === s.nama);
      const refS = refCurrMap.get(s.nama) || { val: 0, sharePct: 0 };
      const prevRefS = refPrevMap.get(s.nama) || { val: 0, sharePct: 0 };

      const e_ij_t = s.val;
      const rawPrevVal = prevTargetS ? prevTargetS.val : 0;
      const e_ij_0 = hasPrevSectorValues && rawPrevVal > 0 ? rawPrevVal : e_ij_t * prevToCurrRatio;

      const shareTargetPct = targetCurr.totalMiliar > 0 ? (e_ij_t / targetCurr.totalMiliar) * 100 : s.sharePct;
      const shareRefPct = refCurr.totalMiliar > 0 ? (refS.val / refCurr.totalMiliar) * 100 : refS.sharePct;

      const growthTargetPct = e_ij_0 > 0 ? ((e_ij_t - e_ij_0) / e_ij_0) * 100 : targetGrowth;
      const growthRefPct = prevRefS.val > 0 ? ((refS.val - prevRefS.val) / prevRefS.val) * 100 : refGrowth;

      const diffGrowthPct = growthTargetPct - growthRefPct;
      const diffSharePct = shareTargetPct - shareRefPct;

      // Location Quotient (LQ) Tahunan
      const lq = shareRefPct > 0 ? shareTargetPct / shareRefPct : 0;
      const isBasis = lq >= 1;

      // Shift-Share Tahunan (Miliar Rp) & Klasifikasi Tipe 1-4
      const r_i = growthRefPct / 100;
      const r_ij = growthTargetPct / 100;
      const regShare = e_ij_0 * rRefTotal;
      const propShift = e_ij_0 * (r_i - rRefTotal);
      const diffShift = e_ij_0 * (r_ij - r_i);
      const totalShift = regShare + propShift + diffShift;

      let ssType = 4;
      if (propShift >= 0 && diffShift >= 0) ssType = 1;
      else if (propShift >= 0 && diffShift < 0) ssType = 2;
      else if (propShift < 0 && diffShift >= 0) ssType = 3;

      // Tipologi Klassen Sektoral Tahunan (Kuadran 1..4)
      let klassenNum = 4;
      let kuadranLabel = "Kuadran IV (Relatif Tertinggal)";
      let klassenColor = "#ef4444";

      if (growthTargetPct >= growthRefPct && shareTargetPct >= shareRefPct) {
        klassenNum = 1;
        kuadranLabel = "Kuadran I (Maju & Tumbuh Cepat)";
        klassenColor = "#16a34a";
      } else if (growthTargetPct < growthRefPct && shareTargetPct >= shareRefPct) {
        klassenNum = 2;
        kuadranLabel = "Kuadran II (Maju tapi Tertekan)";
        klassenColor = "#2563eb";
      } else if (growthTargetPct >= growthRefPct && shareTargetPct < shareRefPct) {
        klassenNum = 3;
        kuadranLabel = "Kuadran III (Berkembang Cepat)";
        klassenColor = "#eab308";
      }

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
        shareTargetPct,
        shareRefPct,
        diffSharePct,
        growthTargetPct,
        growthRefPct,
        diffGrowthPct,
        klassenNum,
        kuadranLabel,
        klassenColor,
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

    renderRegionalKpis(sectorAnalysis, targetCurr.totalMiliar, targetGrowth, refGrowth, refRegion, year);
    renderKlassenSectorChart(sectorAnalysis, targetRegion, refRegion, year);
    renderLqChart(sectorAnalysis, targetRegion, refRegion, year);
    renderShiftShareChart(sectorAnalysis, targetRegion, refRegion, year);
    renderRegionalTable(sectorAnalysis, targetRegion, refRegion, year);
    renderRegionalNarrative(sectorAnalysis, targetRegion, refRegion, targetGrowth, refGrowth, year, prevYear);
  }

  // ==================== RENDER KARTU KPI REGIONAL ====================
  function renderRegionalKpis(sectorAnalysis, totalMiliar, targetGrowth, refGrowth, refRegion, year) {
    const el = document.getElementById("regional-kpis");
    if (!el) return;

    const unggulanCount = sectorAnalysis.filter((s) => s.overlayStatus === "Unggulan").length;
    const potensialCount = sectorAnalysis.filter((s) => s.overlayStatus === "Potensial").length;
    const basisCount = sectorAnalysis.filter((s) => s.isBasis).length;
    const topLq = [...sectorAnalysis].sort((a, b) => b.lq - a.lq)[0];
    const totalDiffShift = sectorAnalysis.reduce((a, b) => a + b.diffShift, 0);

    el.innerHTML = `
      <div class="kpi">
        <div class="kpi-label">PDRB Tahunan (${year})</div>
        <div class="kpi-value" style="font-size:18px">Rp ${formatIndo(totalMiliar, 2)} M</div>
        <div class="kpi-sub">Tumbuh <strong>${formatIndo(targetGrowth, 2)}%</strong> (${refRegion}: ${formatIndo(refGrowth, 2)}%)</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Sektor Unggulan &amp; Potensial</div>
        <div class="kpi-value" style="color:#991b1b">${unggulanCount} Unggulan <span style="font-size:14px;font-weight:600;color:#1e40af">/ ${potensialCount} Potensial</span></div>
        <div class="kpi-sub">${basisCount} sektor basis (LQ &ge; 1) vs ${refRegion}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">LQ Tertinggi (Sektor Utama)</div>
        <div class="kpi-value">${topLq ? formatIndo(topLq.lq, 2) : "-"}</div>
        <div class="kpi-sub" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${topLq ? topLq.nama : "-"}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Differential Shift Tahunan</div>
        <div class="kpi-value" style="color:${totalDiffShift >= 0 ? "#16a34a" : "#dc2626"}">${totalDiffShift >= 0 ? "+" : ""}${formatIndo(totalDiffShift, 2)} M</div>
        <div class="kpi-sub">Daya saing relatif terhadap ${refRegion}</div>
      </div>
    `;
  }

  // ==================== RENDER SCATTER PLOT TIPOLOGI KLASSEN (17 KATEGORI PDRB) ====================
  function renderKlassenSectorChart(sectorAnalysis, targetRegion, refRegion, year) {
    const canvas = document.getElementById("regional-klassen-chart");
    const titleEl = document.getElementById("klassen-title");
    if (titleEl) {
      titleEl.textContent = `Tipologi Klassen Kategori Lapangan Usaha — ${targetRegion} vs ${refRegion} (Tahun ${year})`;
    }
    if (!canvas || typeof Chart === "undefined") return;
    if (klassenChart) klassenChart.destroy();

    const points = sectorAnalysis.map((s) => ({
      shortCode: s.shortCode,
      nama: s.nama,
      x: Number(s.diffGrowthPct.toFixed(2)),
      y: Number(s.diffSharePct.toFixed(2)),
      growthTargetPct: s.growthTargetPct,
      growthRefPct: s.growthRefPct,
      shareTargetPct: s.shareTargetPct,
      shareRefPct: s.shareRefPct,
      kuadran: s.kuadranLabel,
      color: s.klassenColor,
      overlayStatus: s.overlayStatus,
    }));

    const plugins = [];
    if (typeof ChartDataLabels !== "undefined") plugins.push(ChartDataLabels);

    plugins.push({
      id: "klassenSectorCrosshairAndLabels",
      afterDatasetsDraw(chart) {
        const { ctx, chartArea, scales } = chart;
        if (!chartArea || !scales.x || !scales.y) return;

        const xZero = scales.x.getPixelForValue(0);
        const yZero = scales.y.getPixelForValue(0);

        ctx.save();
        ctx.strokeStyle = "#64748b";
        ctx.lineWidth = 1.3;
        ctx.setLineDash([5, 5]);

        if (xZero >= chartArea.left && xZero <= chartArea.right) {
          ctx.beginPath();
          ctx.moveTo(xZero, chartArea.top);
          ctx.lineTo(xZero, chartArea.bottom);
          ctx.stroke();
        }
        if (yZero >= chartArea.top && yZero <= chartArea.bottom) {
          ctx.beginPath();
          ctx.moveTo(chartArea.left, yZero);
          ctx.lineTo(chartArea.right, yZero);
          ctx.stroke();
        }
        ctx.restore();

        const meta = chart.getDatasetMeta(0);
        ctx.save();
        ctx.font = "700 11px Inter, sans-serif";
        ctx.textAlign = "center";
        meta.data.forEach((el, i) => {
          const p = points[i];
          if (!p) return;
          ctx.fillStyle = "#1e293b";
          ctx.fillText(p.shortCode, el.x, el.y - 11);
        });
        ctx.restore();
      },
    });

    klassenChart = new Chart(canvas, {
      type: "scatter",
      data: {
        datasets: [
          {
            label: "Kategori Lapangan Usaha",
            data: points,
            backgroundColor: points.map((p) => p.color),
            borderColor: "#ffffff",
            borderWidth: 1.5,
            pointRadius: 7.5,
            pointHoverRadius: 10,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        layout: { padding: { top: 22, right: 24 } },
        plugins: {
          legend: { display: false },
          datalabels: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const p = ctx.raw;
                return [
                  `${p.nama} [${p.kuadran} • ${p.overlayStatus}]`,
                  `Pertumbuhan Tahunan: ${formatIndo(p.growthTargetPct, 2)}% vs ${refRegion} ${formatIndo(p.growthRefPct, 2)}% (Selisih ${p.x >= 0 ? "+" : ""}${formatIndo(p.x, 2)}%)`,
                  `Kontribusi Tahunan: ${formatIndo(p.shareTargetPct, 2)}% vs ${refRegion} ${formatIndo(p.shareRefPct, 2)}% (Selisih ${p.y >= 0 ? "+" : ""}${formatIndo(p.y, 2)}%)`,
                ];
              },
            },
          },
        },
        scales: {
          x: {
            title: {
              display: true,
              text: `Selisih Pertumbuhan Tahunan Sektor terhadap ${refRegion} (r_ij - r_i) (%)`,
            },
            grid: { color: "#f1f5f9" },
          },
          y: {
            title: {
              display: true,
              text: `Selisih Kontribusi/Pangsa Tahunan Sektor terhadap ${refRegion} (s_ij - s_i) (%)`,
            },
            grid: { color: "#f1f5f9" },
          },
        },
      },
      plugins,
    });
  }

  // ==================== RENDER GRAFIK LOCATION QUOTIENT (LQ) ====================
  function renderLqChart(sectorAnalysis, targetRegion, refRegion, year) {
    const canvas = document.getElementById("regional-lq-chart");
    const titleEl = document.getElementById("lq-title");
    if (titleEl) titleEl.textContent = `Location Quotient (LQ) — ${targetRegion} vs ${refRegion} (${year})`;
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
          x: { beginAtZero: true, title: { display: true, text: `Nilai LQ vs ${refRegion} (>= 1 = Basis)` } },
          y: { ticks: { font: { size: 11 } } },
        },
      },
    });
  }

  // ==================== RENDER GRAFIK SHIFT-SHARE ====================
  function renderShiftShareChart(sectorAnalysis, targetRegion, refRegion, year) {
    const canvas = document.getElementById("regional-ss-chart");
    const titleEl = document.getElementById("ss-title");
    if (titleEl) titleEl.textContent = `Komponen Shift-Share (Miliar Rp) — ${targetRegion} vs ${refRegion} (${year})`;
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
            label: `${refRegion} Share (N)`,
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
          x: { stacked: true, title: { display: true, text: "Perubahan Nilai Tambah Tahunan (Miliar Rp)" } },
          y: { stacked: true, ticks: { font: { size: 11 } } },
        },
      },
    });
  }

  // ==================== RENDER TABEL OVERLAY BASE ECONOMIC APPROACH ====================
  function renderRegionalTable(sectorAnalysis, targetRegion, refRegion, year) {
    const tbody = document.querySelector("#regional-table tbody");
    const titleEl = document.getElementById("reg-table-title");
    if (titleEl) {
      titleEl.textContent = `Tabel Analisis Overlay Base Economic Approach — ${targetRegion} vs ${refRegion} (Tahun ${year})`;
    }
    if (!tbody) return;

    if (sectorAnalysis.length === 0) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#64748b;padding:16px">Rincian kategori lapangan usaha belum tersedia untuk Tahun ${year}.</td></tr>`;
      return;
    }

    tbody.innerHTML = sectorAnalysis
      .map(
        (s) => `
      <tr style="background:${s.rowHighlight}">
        <td><strong>${s.shortCode}</strong></td>
        <td>
          <strong>${s.cleanName}</strong><br/>
          <small style="color:#64748b">Kontribusi: ${formatIndo(s.shareTargetPct, 2)}% (${refRegion} ${formatIndo(s.shareRefPct, 2)}%) &bull; Tumbuh: ${formatIndo(s.growthTargetPct, 2)}%</small>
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
  function renderRegionalNarrative(sectorAnalysis, targetRegion, refRegion, targetGrowth, refGrowth, year, prevYear) {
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
      Berdasarkan data <strong>PDRB Tahunan ${year}</strong> (dibandingkan Tahun ${prevYear}), perekonomian <strong>${targetRegion}</strong> tumbuh sebesar <strong>${formatIndo(targetGrowth, 2)}%</strong> dibandingkan wilayah pembanding <strong>${refRegion}</strong> sebesar <strong>${formatIndo(refGrowth, 2)}%</strong>. Hasil <strong>Analisis <em>Overlay Base Economic Approach</em></strong> (menggabungkan LQ, Shift-Share, dan Tipologi Klassen Sektoral) dari ${sectorAnalysis.length} kategori lapangan usaha menunjukkan:<br/><br/>
      1. <strong>Kategori Unggulan (${unggulan.length} sektor):</strong> Merupakan sektor basis (LQ &ge; 1) sekaligus berada di Kuadran I Klassen terhadap ${refRegion}${
        unggulanList ? `, meliputi ${unggulanList}` : " (tidak ada pada tahun ini)"
      }.<br/>
      2. <strong>Kategori Potensial (${potensial.length} sektor):</strong> Memiliki keunggulan komparatif (basis) atau laju pertumbuhan tahunan di atas sektor sejenis di ${refRegion}${
        potensialList ? `, di antaranya ${potensialList}` : ""
      }.<br/>
      3. <strong>Kategori Non-Unggulan (${nonUnggulan.length} sektor):</strong> Sektor non-basis dengan laju pertumbuhan tahunan di bawah sektor sejenis di ${refRegion}.
    `;
  }

  // ==================== INISIALISASI DROPDOWN & EVENT ====================
  async function initRegionalModule() {
    const kabSel = document.getElementById("reg-kab-select");
    if (kabSel) {
      kabSel.innerHTML = "";
      REGION_LIST.forEach((wil) => {
        const opt = document.createElement("option");
        opt.value = wil;
        opt.textContent = wil === "Provinsi Riau" ? "Provinsi Riau (vs Nasional)" : `${wil} (vs Riau)`;
        if (wil === "Provinsi Riau") opt.selected = true;
        kabSel.appendChild(opt);
      });
    }

    const yearSel = document.getElementById("reg-year-select");
    if (yearSel && yearSel.options.length === 0) {
      const meta = await fetchJsonSafe("./data/meta.json");
      let years = [2025, 2024, 2023, 2022, 2021];
      let defaultYear = 2025;

      if (meta && Array.isArray(meta.periods)) {
        const yearCounts = new Map();
        meta.periods.forEach((p) => {
          const y = Number(p.year);
          yearCounts.set(y, (yearCounts.get(y) || 0) + 1);
        });
        const availableYears = [...yearCounts.keys()].filter((y) => y > 2010).sort((a, b) => b - a);
        if (availableYears.length > 0) years = availableYears;
        const fullYear = availableYears.find((y) => yearCounts.get(y) === 4);
        defaultYear = fullYear || availableYears[0];
      }

      years.forEach((y) => {
        const opt = document.createElement("option");
        opt.value = String(y);
        opt.textContent = `Tahun ${y}`;
        if (y === defaultYear) opt.selected = true;
        yearSel.appendChild(opt);
      });
    }

    document.querySelectorAll(".nav[data-page]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.dataset.page === "regional") {
          setTimeout(updateRegionalAnalysis, 30);
        }
      });
    });

    ["reg-year-select", "reg-kab-select", "reg-base-select"].forEach((id) => {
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
