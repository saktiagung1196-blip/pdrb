/**
 * Interactive Glossary & Dynamic Trend Analysis Module (v5 - Exact IDs for index.html)
 * Dashboard PDRB Provinsi Riau & 12 Kabupaten/Kota
 */
(function () {
  "use strict";

  // ==================== 1. HOOK CHART.JS UNTUK TANGKAP DATA GRAFIK ====================
  const capturedCharts = new Map();

  function captureChartInstance(chart) {
    if (!chart || !chart.canvas) return;
    const labels = (chart.data?.labels || []).map((l) => String(l).trim());
    const ds = chart.data?.datasets?.[0];
    if (!ds || !Array.isArray(ds.data) || labels.length < 2) return;

    const values = ds.data.map((v) => {
      if (v === null || v === undefined) return NaN;
      return typeof v === "object" ? Number(v.y) : Number(v);
    });

    capturedCharts.set(chart.canvas.id, {
      labels,
      values,
      datasetLabel: ds.label || "",
    });
  }

  function installChartHook() {
    if (typeof Chart === "undefined") return;
    if (Chart.prototype && !Chart.prototype.__glossaryHooked) {
      const origUpdate = Chart.prototype.update;
      Chart.prototype.update = function (...args) {
        const res = origUpdate.apply(this, args);
        captureChartInstance(this);
        return res;
      };
      Chart.prototype.__glossaryHooked = true;
    }
    if (Chart.instances) {
      Object.values(Chart.instances).forEach(captureChartInstance);
    }
  }
  installChartHook();

  // ==================== 2. ELEMEN POPOVER & MODAL ====================
  function getEls() {
    return {
      popover: document.getElementById("glossary-popover"),
      popoverBadge: document.getElementById("glossary-popover-badge"),
      popoverTitle: document.getElementById("glossary-popover-title"),
      popoverBody: document.getElementById("glossary-popover-body"),
      popoverClose: document.getElementById("glossary-popover-close"),
      modal: document.getElementById("glossary-modal"),
      modalBackdrop: document.getElementById("glossary-modal-backdrop"),
      modalClose: document.getElementById("glossary-modal-close"),
      modalContent: document.getElementById("glossary-modal-content"),
      openFullBtn: document.getElementById("open-full-glossary-btn"),
    };
  }

  let activeTrigger = null;

  function formatIndo(num, decimals = 2) {
    if (num === null || num === undefined || !Number.isFinite(num)) return "-";
    return num.toLocaleString("id-ID", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }

  // ==================== 3. BACA KONTEKS WILAYAH, PERIODE & KPI AKTIF ====================
  function getDashboardContext() {
    const isKabPage = !document.getElementById("page-kabupaten")?.classList.contains("hidden");
    const kabSel = document.getElementById("kab-select");
    const wilayah = isKabPage && kabSel
      ? (kabSel.options[kabSel.selectedIndex]?.text || kabSel.value || "Kabupaten/Kota").trim()
      : "Provinsi Riau";

    const yearSel = document.getElementById("year");
    const quarterSel = document.getElementById("quarter");
    const tahun = yearSel ? (yearSel.options[yearSel.selectedIndex]?.text || yearSel.value) : "2026";
    const triwulan = quarterSel ? (quarterSel.options[quarterSel.selectedIndex]?.text || quarterSel.value) : "TW III";

    const kpiContainer = document.getElementById(isKabPage ? "kab-kpis" : "province-kpis");
    const kpi = { adhb: "-", adhk: "-", yoy: "-", qoq: "-", ctoc: "-" };

    if (kpiContainer) {
      Array.from(kpiContainer.children).forEach((card) => {
        const txt = card.innerText || "";
        const valMatch = txt.match(/(Rp\s*[\d.,]+\s*Miliar|[+-]?\d+[.,]\d+\s*%)/i);
        const val = valMatch ? valMatch[1].trim() : "-";
        if (/ADHB/i.test(txt)) kpi.adhb = val;
        else if (/ADHK/i.test(txt)) kpi.adhk = val;
        else if (/Y-?ON-?Y|YOY/i.test(txt)) kpi.yoy = val;
        else if (/Q-?TO-?Q|QOQ/i.test(txt)) kpi.qoq = val;
        else if (/C-?TO-?C/i.test(txt)) kpi.ctoc = val;
      });
    }

    return {
      isKabPage,
      tahun,
      triwulan,
      periode: `${triwulan} ${tahun}`.trim(),
      wilayah,
      kpi,
    };
  }

  // ==================== 4. NARASI TREN DINAMIS GRAFIK DERET WAKTU ====================
  function buildDynamicTrendNarrative(ctx, canvasId, metricSelectId, subjectLabel) {
    const metricSel = document.getElementById(metricSelectId);
    const metricVal = metricSel ? metricSel.value : "adhk";
    const isNominal = /^(adhb|adhk)$/i.test(metricVal);

    const metricLabel = /^adhb$/i.test(metricVal)
      ? "PDRB ADHB (Harga Berlaku)"
      : /^adhk$/i.test(metricVal)
      ? "PDRB ADHK (Harga Konstan 2010)"
      : /^yoy$/i.test(metricVal)
      ? "Pertumbuhan Year-on-Year (YoY)"
      : /^qoq$/i.test(metricVal)
      ? "Pertumbuhan Quarter-to-Quarter (QoQ)"
      : /^distribusi$/i.test(metricVal)
      ? "Distribusi ADHB (%)"
      : "Pertumbuhan Cumulative-to-Cumulative (C-to-C)";

    installChartHook();
    const canvas = document.getElementById(canvasId);
    let series = capturedCharts.get(canvasId) || null;
    if (!series && canvas && typeof Chart !== "undefined") {
      const inst = Chart.getChart(canvas);
      if (inst) {
        captureChartInstance(inst);
        series = capturedCharts.get(canvasId) || null;
      }
    }

    if (!series || !series.values.length) {
      return `
        <div class="glossary-highlight-box">
          <strong>📊 ${metricLabel} — ${subjectLabel} (${ctx.periode})</strong><br/>
          Sedang menyinkronkan titik data grafik untuk periode <strong>${ctx.periode}</strong>.
        </div>
      `;
    }

    const { labels, values } = series;
    let idx = labels.findIndex((lbl) => lbl.toUpperCase() === ctx.periode.toUpperCase());
    if (idx < 0) {
      idx = labels.findIndex(
        (lbl) => lbl.toUpperCase().includes(ctx.tahun.toUpperCase()) && lbl.toUpperCase().includes(ctx.triwulan.toUpperCase())
      );
    }
    if (idx < 0) idx = values.length - 1;

    const currVal = values[idx];
    const currLbl = labels[idx];
    const prevQVal = idx >= 1 && Number.isFinite(values[idx - 1]) ? values[idx - 1] : null;
    const prevQLbl = idx >= 1 ? labels[idx - 1] : null;
    const prevYVal = idx >= 4 && Number.isFinite(values[idx - 4]) ? values[idx - 4] : null;
    const prevYLbl = idx >= 4 ? labels[idx - 4] : null;

    let minVal = Infinity, minLbl = "";
    let maxVal = -Infinity, maxLbl = "";
    values.forEach((v, i) => {
      if (Number.isFinite(v)) {
        if (v < minVal) { minVal = v; minLbl = labels[i]; }
        if (v > maxVal) { maxVal = v; maxLbl = labels[i]; }
      }
    });

    const fmt = (v) => (isNominal ? `Rp ${formatIndo(v, 2)} Miliar` : `${formatIndo(v, 2)}%`);
    const noun = isNominal ? `nilai ${metricVal.toUpperCase()}` : `capaian ${metricLabel}`;

    let statusHeadline = "Stabil";
    let trendClass = "";
    let summarySentence = `Pada <strong>${currLbl}</strong>, ${noun} ${subjectLabel} tercatat sebesar <strong>${fmt(currVal)}</strong>.`;

    if (prevQVal !== null && prevYVal !== null) {
      const upFromPrevQ = currVal > prevQVal;
      const upFromPrevY = currVal > prevYVal;

      if (upFromPrevQ && upFromPrevY) {
        statusHeadline = "Tren Naik & Terus Membaik";
        trendClass = "trend-up";
        summarySentence = `Secara keseluruhan, grafik ${subjectLabel} menunjukkan <strong>tren yang terus menanjak dan membaik</strong> dibandingkan triwulan sebelumnya maupun periode yang sama tahun lalu.`;
      } else if (upFromPrevQ && !upFromPrevY) {
        statusHeadline = "Menguat Dibanding Triwulan Sebelumnya";
        trendClass = "trend-up";
        summarySentence = `Grafik ${subjectLabel} menunjukkan <strong>peningkatan dibandingkan triwulan sebelumnya</strong>, meskipun posisinya masih berada di bawah capaian periode yang sama tahun lalu.`;
      } else if (!upFromPrevQ && upFromPrevY) {
        statusHeadline = "Lebih Baik Dibanding Tahun Lalu";
        summarySentence = `Grafik ${subjectLabel} mengalami penyesuaian turun dibandingkan triwulan sebelumnya, namun secara tahunan posisinya <strong>tetap lebih tinggi</strong> dibanding periode yang sama tahun lalu.`;
      } else {
        statusHeadline = "Tren Melandai / Menurun";
        trendClass = "trend-down";
        summarySentence = `Grafik ${subjectLabel} menunjukkan <strong>pergerakan menurun</strong> dibandingkan capaian triwulan sebelumnya maupun periode yang sama tahun lalu.`;
      }
    }

    const qoqLine =
      prevQVal !== null
        ? `<li><strong>Dibanding Triwulan Sebelumnya (${prevQLbl}):</strong> ${noun.charAt(0).toUpperCase() + noun.slice(1)} mencapai <strong>${fmt(currVal)}</strong>, ${
            currVal >= prevQVal ? "meningkat" : "menurun"
          } dari capaian ${prevQLbl} sebesar <strong>${fmt(prevQVal)}</strong>.</li>`
        : "";

    const yoyLine =
      prevYVal !== null
        ? `<li><strong>Dibanding Tahun Lalu (${prevYLbl}):</strong> Capaian ${currLbl} (<strong>${fmt(currVal)}</strong>) ${
            currVal >= prevYVal ? "lebih tinggi" : "lebih rendah"
          } dibandingkan ${prevYLbl} sebesar <strong>${fmt(prevYVal)}</strong>.</li>`
        : "";

    return `
      <div class="glossary-highlight-box ${trendClass}">
        <strong>${isNominal ? "📊" : "📈"} ${metricLabel} — ${statusHeadline}</strong><br/>
        ${summarySentence}
      </div>
      <ul class="glossary-list">
        ${qoqLine}
        ${yoyLine}
        <li><strong>Titik Ekstrem Grafik:</strong> Nilai terendah tercatat pada <strong>${minLbl} (${fmt(minVal)})</strong> dan nilai tertinggi pada <strong>${maxLbl} (${fmt(maxVal)})</strong>.</li>
      </ul>
    `;
  }

  // ==================== 5. DEFINISI POPOVER PER KARTU & PANEL ====================
  const GLOSSARY_DEFINITIONS = {
    adhb: {
      badge: "INDIKATOR NOMINAL",
      title: "PDRB ADHB (Atas Dasar Harga Berlaku)",
      render: (ctx) => `
        <p><strong>Jumlah nilai tambah bruto (<em>value added</em>)</strong> yang dihasilkan oleh seluruh unit usaha atau nilai akhir barang dan jasa berdasarkan harga pasar yang berlaku pada tahun berjalan.</p>
        <ul class="glossary-list">
          <li>Mencerminkan efek perubahan <strong>volume produksi sekaligus kenaikan harga (inflasi)</strong>.</li>
          <li>Digunakan untuk melihat <strong>struktur perekonomian</strong> dan pergeseran pangsa antarsektor.</li>
        </ul>
        <div class="glossary-highlight-box">
          <strong>📌 Nilai Aktif ${ctx.wilayah} (${ctx.periode}):</strong><br/>
          Tercatat sebesar <strong>${ctx.kpi.adhb}</strong> (dibanding ADHK <strong>${ctx.kpi.adhk}</strong>). Selisih keduanya mencerminkan akumulasi kenaikan harga sejak tahun dasar 2010.
        </div>
        <div class="glossary-formula">Rumus: &Sigma; (Volume Produksi<sub>t</sub> &times; Harga Berlaku<sub>t</sub>)</div>
      `,
    },

    adhk: {
      badge: "INDIKATOR RIIL",
      title: "PDRB ADHK (Atas Dasar Harga Konstan 2010)",
      render: (ctx) => `
        <p><strong>Jumlah nilai tambah bruto (<em>value added</em>)</strong> barang dan jasa yang dihitung menggunakan <strong>harga tahun dasar 2010</strong>.</p>
        <ul class="glossary-list">
          <li><strong>Menghilangkan pengaruh inflasi</strong> / perubahan harga pasar.</li>
          <li>Menjadi dasar penghitungan <strong>laju pertumbuhan ekonomi riil</strong> (YoY, QoQ, maupun C-to-C).</li>
        </ul>
        <div class="glossary-highlight-box">
          <strong>📌 Nilai Aktif ${ctx.wilayah} (${ctx.periode}):</strong><br/>
          Sebesar <strong>${ctx.kpi.adhk}</strong>, yaitu nilai tambah ekonomi ${ctx.periode} jika dinilai menggunakan tingkat harga tahun 2010.
        </div>
        <div class="glossary-formula">Rumus: &Sigma; (Volume Produksi<sub>t</sub> &times; Harga Konstan<sub>2010</sub>)</div>
      `,
    },

    yoy: {
      badge: "PERTUMBUHAN TAHUNAN",
      title: "Pertumbuhan Year-on-Year (YoY)",
      render: (ctx) => `
        <p>Mengukur persentase perubahan nilai tambah riil (<strong>PDRB ADHK 2010</strong>) pada suatu triwulan dibandingkan dengan <strong>triwulan yang sama pada tahun sebelumnya</strong>.</p>
        <ul class="glossary-list">
          <li><strong>Bebas bias musiman:</strong> Membandingkan periode musim yang sama sehingga paling sering dijadikan ukuran utama pertumbuhan ekonomi.</li>
        </ul>
        <div class="glossary-highlight-box">
          <strong>📌 Capaian ${ctx.wilayah} (${ctx.periode}):</strong><br/>
          Pertumbuhan YoY tercatat sebesar <strong>${ctx.kpi.yoy}</strong> dibandingkan ${ctx.triwulan} tahun lalu.
        </div>
        <div class="glossary-formula">Rumus: ((ADHK<sub>t</sub> / ADHK<sub>t-4</sub>) &minus; 1) &times; 100%</div>
      `,
    },

    qoq: {
      badge: "PERTUMBUHAN TRIWULANAN",
      title: "Pertumbuhan Quarter-to-Quarter (QoQ)",
      render: (ctx) => `
        <p>Mengukur persentase perubahan nilai tambah riil (<strong>PDRB ADHK 2010</strong>) pada triwulan berjalan dibandingkan dengan <strong>triwulan tepat sebelumnya</strong>.</p>
        <ul class="glossary-list">
          <li>Menggambarkan <strong>momentum ekonomi jangka pendek</strong> antartriwulan dan dipengaruhi faktor musiman.</li>
        </ul>
        <div class="glossary-highlight-box">
          <strong>📌 Capaian ${ctx.wilayah} (${ctx.periode}):</strong><br/>
          Pertumbuhan QoQ tercatat sebesar <strong>${ctx.kpi.qoq}</strong> dibandingkan satu triwulan tepat sebelumnya.
        </div>
        <div class="glossary-formula">Rumus: ((ADHK<sub>t</sub> / ADHK<sub>t-1</sub>) &minus; 1) &times; 100%</div>
      `,
    },

    ctoc: {
      badge: "PERTUMBUHAN KUMULATIF",
      title: "Pertumbuhan Cumulative-to-Cumulative (C-to-C)",
      render: (ctx) => `
        <p>Mengukur persentase perubahan <strong>akumulasi PDRB ADHK dari Triwulan I hingga triwulan berjalan</strong> dibandingkan dengan akumulasi periode yang sama tahun lalu.</p>
        <ul class="glossary-list">
          <li>Pada <strong>TW IV</strong>, nilai C-to-C merupakan angka <strong>pertumbuhan ekonomi tahunan penuh (full-year)</strong>.</li>
        </ul>
        <div class="glossary-highlight-box">
          <strong>📌 Capaian ${ctx.wilayah} (${ctx.periode}):</strong><br/>
          Pertumbuhan C-to-C tercatat sebesar <strong>${ctx.kpi.ctoc}</strong> sejak awal tahun ${ctx.tahun} hingga ${ctx.triwulan}.
        </div>
        <div class="glossary-formula">Rumus: ((&Sigma;ADHK<sub>TW I..t, tahun ini</sub> / &Sigma;ADHK<sub>TW I..t, tahun lalu</sub>) &minus; 1) &times; 100%</div>
      `,
    },

    "trend-main": {
      badge: "ANALISIS TREN GRAFIK",
      title: "Bacaan Grafik Perkembangan PDRB",
      render: (ctx) =>
        ctx.isKabPage
          ? buildDynamicTrendNarrative(ctx, "kab-history", "kab-history-metric", ctx.wilayah)
          : buildDynamicTrendNarrative(ctx, "province-history", "province-history-metric", ctx.wilayah),
    },

    "series-sektor": {
      badge: "ANALISIS TREN SEKTORAL",
      title: "Bacaan Grafik Series Kategori / Komponen",
      render: (ctx) => {
        const catSel = document.getElementById("sector-series-item");
        const catName = catSel ? catSel.options[catSel.selectedIndex]?.text || "Kategori Terpilih" : "Kategori Terpilih";
        return buildDynamicTrendNarrative(ctx, "province-sector-series", "sector-series-metric", `${catName} (${ctx.wilayah})`);
      },
    },

    distribusi: {
      badge: "STRUKTUR EKONOMI",
      title: "Grafik Distribusi PDRB (%)",
      render: (ctx) => `
        <p>Menampilkan komposisi atau pangsa (%) setiap kategori lapangan usaha / komponen pengeluaran terhadap total PDRB <strong>${ctx.wilayah}</strong> pada <strong>${ctx.periode}</strong> (total = <strong>100%</strong>).</p>
        <ul class="glossary-list">
          <li><strong>Tab ADHB:</strong> Struktur nominal berdasarkan harga pasar tahun berjalan.</li>
          <li><strong>Tab ADHK:</strong> Struktur riil berdasarkan harga tahun dasar 2010.</li>
        </ul>
        <div class="glossary-formula">Rumus: (Nilai Kategori<sub>i</sub> / Total PDRB) &times; 100%</div>
      `,
    },

    pertumbuhan: {
      badge: "LAJU PERTUMBUHAN SEKTORAL",
      title: "Grafik Pertumbuhan per Kategori / Komponen (%)",
      render: (ctx) => `
        <p>Membandingkan kecepatan pertumbuhan nilai tambah riil (<strong>ADHK 2010</strong>) seluruh kategori secara berdampingan pada <strong>${ctx.periode}</strong>.</p>
        <ul class="glossary-list">
          <li><strong>Batang Hijau (&gt; 0%):</strong> Terjadi ekspansi (nilai tambah meningkat).</li>
          <li><strong>Batang Merah (&lt; 0%):</strong> Terjadi kontraksi (nilai tambah menyusut).</li>
        </ul>
      `,
    },

    sog: {
      badge: "ANDIL PERTUMBUHAN",
      title: "Source of Growth (Sumber Pertumbuhan / pp)",
      render: (ctx) => `
        <p>Mengukur besar <strong>andil atau sumbangan</strong> tiap kategori terhadap total laju pertumbuhan ekonomi <strong>${ctx.wilayah}</strong> dalam satuan <strong>persen poin (pp)</strong>.</p>
        <ul class="glossary-list">
          <li>Penjumlahan seluruh batang SoG sama persis dengan angka pertumbuhan total PDRB (<strong>${ctx.kpi.yoy}</strong> untuk YoY).</li>
          <li><strong>Batang Hijau Toska:</strong> Mendorong pertumbuhan total; <strong>Batang Oranye:</strong> Menahan pertumbuhan total.</li>
        </ul>
        <div class="glossary-formula">Rumus: ((ADHK Sektor<sub>t</sub> &minus; ADHK Sektor<sub>t-pembanding</sub>) / Total ADHK<sub>t-pembanding</sub>) &times; 100%</div>
      `,
    },

    peta: {
      badge: "SEBARAN SPASIAL",
      title: "Peta PDRB 12 Kabupaten/Kota di Riau",
      render: (ctx) => `
        <p>Peta tematik ini memvisualisasikan sebaran indikator ekonomi di seluruh <strong>12 kabupaten/kota di Provinsi Riau</strong> pada <strong>${ctx.periode}</strong>.</p>
        <ul class="glossary-list">
          <li>Semakin gelap gradasi warna biru suatu wilayah, semakin tinggi nilai indikator yang sedang dipilih (<code>ADHB</code>, <code>ADHK</code>, <code>YoY</code>, atau <code>Kontribusi</code>).</li>
          <li>Arahkan kursor atau ketuk wilayah kabupaten/kota untuk melihat ringkasan lengkap indikatornya.</li>
        </ul>
      `,
    },

    "kab-compare": {
      badge: "PERBANDINGAN WILAYAH",
      title: "Perbandingan Kabupaten/Kota vs Provinsi Riau",
      render: (ctx) => `
        <p>Membandingkan kinerja ekonomi <strong>${ctx.wilayah}</strong> dengan rata-rata total <strong>Provinsi Riau</strong> serta antar-12 kabupaten/kota pada periode <strong>${ctx.periode}</strong>.</p>
      `,
    },
  };

  // ==================== 6. MODAL GLOSARIUM LENGKAP ====================
  const FULL_GLOSSARY_TABS = {
    konsep: [
      {
        title: "1. Produk Domestik Regional Bruto (PDRB)",
        body: "Jumlah nilai tambah bruto (gross value added) yang dihasilkan oleh seluruh unit usaha di suatu wilayah dalam periode tertentu.",
      },
      {
        title: "2. Atas Dasar Harga Berlaku (ADHB) vs Harga Konstan (ADHK)",
        body: "ADHB menghitung nilai tambah menggunakan harga pada tahun berjalan (mencakup volume & inflasi) untuk melihat struktur ekonomi. ADHK menghitung nilai tambah menggunakan harga tahun dasar 2010 (bebas inflasi) untuk mengukur pertumbuhan ekonomi riil.",
      },
      {
        title: "3. Pertumbuhan YoY, QoQ, dan C-to-C",
        body: "YoY membandingkan triwulan berjalan dengan triwulan yang sama tahun lalu. QoQ membandingkan dengan triwulan tepat sebelumnya. C-to-C membandingkan akumulasi sejak TW I hingga triwulan berjalan dengan periode kumulatif yang sama tahun lalu.",
      },
      {
        title: "4. Source of Growth (Sumber Pertumbuhan / pp)",
        body: "Mengukur andil tiap sektor/komponen terhadap total laju pertumbuhan ekonomi dalam satuan persen poin (pp). Jumlah seluruh SoG sama dengan total pertumbuhan PDRB.",
      },
    ],
    grafik: [
      {
        title: "1. Grafik Perkembangan PDRB & Series Kategori",
        body: "Menampilkan lintasan historis triwulanan. Jika memilih ADHB/ADHK, grafik menunjukkan perkembangan nilai (Miliar Rupiah). Jika memilih YoY/QoQ/C-to-C, grafik menunjukkan laju pertumbuhan (%).",
      },
      {
        title: "2. Grafik Distribusi, Pertumbuhan & Source of Growth",
        body: "Distribusi menunjukkan pangsa (%) total 100%, Pertumbuhan menunjukkan laju tumbuh riil (%) tiap kategori, dan Source of Growth menunjukkan andil riil (pp) terhadap total ekonomi.",
      },
    ],
  };

  function renderModalTab(tabKey) {
    const { modalContent } = getEls();
    if (!modalContent) return;
    const items = FULL_GLOSSARY_TABS[tabKey] || FULL_GLOSSARY_TABS.konsep;
    modalContent.innerHTML = items
      .map((item) => `<div class="glossary-card-item"><h4>${item.title}</h4><p>${item.body}</p></div>`)
      .join("");
  }

  // ==================== 7. POSISI POPOVER & MODAL ====================
  function positionPopover(triggerEl) {
    const { popover } = getEls();
    if (!popover || !triggerEl) return;
    const rect = triggerEl.getBoundingClientRect();
    const popRect = popover.getBoundingClientRect();
    const margin = 12;

    let top = rect.bottom + 8;
    let left = rect.left - popRect.width / 2 + rect.width / 2;

    if (left < margin) left = margin;
    if (left + popRect.width > window.innerWidth - margin) {
      left = window.innerWidth - popRect.width - margin;
    }
    if (top + popRect.height > window.innerHeight - margin && rect.top - popRect.height - 8 > margin) {
      top = rect.top - popRect.height - 8;
    }

    popover.style.top = `${Math.max(margin, top)}px`;
    popover.style.left = `${Math.max(margin, left)}px`;
  }

  function openPopover(key, triggerEl) {
    const { popover, popoverBadge, popoverTitle, popoverBody } = getEls();
    const def = GLOSSARY_DEFINITIONS[key];
    if (!def || !popover) return;

    if (activeTrigger === triggerEl && popover.classList.contains("visible")) {
      closePopover();
      return;
    }

    if (activeTrigger) activeTrigger.classList.remove("active");
    activeTrigger = triggerEl;
    activeTrigger.classList.add("active");

    const ctx = getDashboardContext();
    popoverBadge.textContent = def.badge;
    popoverTitle.textContent = def.title;
    popoverBody.innerHTML = def.render(ctx);

    popover.classList.add("visible");
    popover.setAttribute("aria-hidden", "false");
    positionPopover(triggerEl);
  }

  function closePopover() {
    const { popover } = getEls();
    if (!popover) return;
    popover.classList.remove("visible");
    popover.setAttribute("aria-hidden", "true");
    if (activeTrigger) {
      activeTrigger.classList.remove("active");
      activeTrigger = null;
    }
  }

  function openModal(defaultTab = "konsep") {
    closePopover();
    const { modal } = getEls();
    if (!modal) return;
    document.querySelectorAll(".glossary-tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.gtab === defaultTab);
    });
    renderModalTab(defaultTab);
    modal.classList.add("visible");
    modal.setAttribute("aria-hidden", "false");
  }

  function closeModal() {
    const { modal } = getEls();
    if (!modal) return;
    modal.classList.remove("visible");
    modal.setAttribute("aria-hidden", "true");
  }

  // ==================== 8. PASANG TOMBOL '?' KE KARTU KPI & PANEL GRAFIK ====================
  function createTriggerButton(key) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "glossary-trigger";
    btn.dataset.glossary = key;
    btn.title = "Klik untuk penjelasan & analisis";
    btn.setAttribute("aria-label", "Penjelasan indikator");
    btn.textContent = "?";
    return btn;
  }

  function autoAttachTriggers() {
    // 1. Kartu KPI di #province-kpis dan #kab-kpis (di-render dinamis oleh app.js)
    ["province-kpis", "kab-kpis"].forEach((containerId) => {
      const container = document.getElementById(containerId);
      if (!container) return;

      Array.from(container.children).forEach((card) => {
        if (card.querySelector(".glossary-trigger")) return;
        const txt = card.innerText || "";
        let key = null;
        if (/ADHB/i.test(txt)) key = "adhb";
        else if (/ADHK/i.test(txt)) key = "adhk";
        else if (/Y-?ON-?Y|YOY/i.test(txt)) key = "yoy";
        else if (/Q-?TO-?Q|QOQ/i.test(txt)) key = "qoq";
        else if (/C-?TO-?C/i.test(txt)) key = "ctoc";
        if (!key) return;

        // Ambil elemen anak pertama (baris label atas di kartu KPI)
        const labelEl = card.firstElementChild || card;
        labelEl.style.display = "flex";
        labelEl.style.alignItems = "center";
        labelEl.style.justifyContent = "space-between";
        labelEl.style.width = "100%";
        labelEl.appendChild(createTriggerButton(key));
      });
    });

    // 2. Judul Panel Grafik & Peta (.panel-head h2 di index.html)
    document.querySelectorAll(".panel-head h2").forEach((h2) => {
      if (h2.querySelector(".glossary-trigger")) return;
      const id = h2.id || "";
      const txt = (h2.textContent || "").trim();
      let key = null;

      if (id === "kab-history-title" || /Perkembangan\s+PDRB/i.test(txt)) key = "trend-main";
      else if (/Peta\s+PDRB/i.test(txt)) key = "peta";
      else if (/Distribusi/i.test(txt)) key = "distribusi";
      else if (/Source\s+of\s+Growth/i.test(txt)) key = "sog";
      else if (id === "sector-series-title" || /Series\s+Pertumbuhan/i.test(txt)) key = "series-sektor";
      else if (/Pertumbuhan\s+Ekonomi|Perbandingan\s+Kabupaten/i.test(txt)) key = "kab-compare";
      else if (/Pertumbuhan/i.test(txt)) key = "pertumbuhan";

      if (key) {
        h2.appendChild(createTriggerButton(key));
      }
    });
  }

  // ==================== 9. EVENT LISTENERS & OBSERVER ====================
  function bindEvents() {
    const { popoverClose, openFullBtn, modalClose, modalBackdrop } = getEls();

    document.addEventListener("click", (e) => {
      const trigger = e.target.closest(".glossary-trigger");
      if (trigger) {
        e.stopPropagation();
        openPopover(trigger.dataset.glossary, trigger);
        return;
      }
      const { popover } = getEls();
      if (popover && popover.classList.contains("visible") && !popover.contains(e.target)) {
        closePopover();
      }
    });

    if (popoverClose) popoverClose.addEventListener("click", closePopover);
    if (openFullBtn) openFullBtn.addEventListener("click", () => openModal("konsep"));
    if (modalClose) modalClose.addEventListener("click", closeModal);
    if (modalBackdrop) modalBackdrop.addEventListener("click", closeModal);

    document.querySelectorAll(".glossary-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".glossary-tab-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        renderModalTab(btn.dataset.gtab);
      });
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closePopover();
        closeModal();
      }
    });

    window.addEventListener("resize", () => {
      const { popover } = getEls();
      if (activeTrigger && popover && popover.classList.contains("visible")) {
        positionPopover(activeTrigger);
      }
    });
  }

  function init() {
    installChartHook();
    autoAttachTriggers();
    bindEvents();

    // Pantau kontainer dinamis saat app.js selesai merender kartu KPI & panel
    ["province-kpis", "kab-kpis", "province-panels", "kab-panels"].forEach((id) => {
      const target = document.getElementById(id);
      if (target) {
        const obs = new MutationObserver(() => {
          installChartHook();
          autoAttachTriggers();
        });
        obs.observe(target, { childList: true, subtree: true });
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
// ==================== 8. PASANG TRIGGER HOVER KE KPI, GRAFIK & PETA ====================
  function autoAttachTriggers() {
    // 1. Kartu KPI di #province-kpis dan #kab-kpis (tanpa ikon '?', cukup hover di label)
    ["province-kpis", "kab-kpis"].forEach((containerId) => {
      const container = document.getElementById(containerId);
      if (!container) return;

      Array.from(container.children).forEach((card) => {
        if (card.querySelector("[data-glossary]")) return;
        const txt = card.innerText || "";
        let key = null;
        if (/ADHB/i.test(txt)) key = "adhb";
        else if (/ADHK/i.test(txt)) key = "adhk";
        else if (/Y-?ON-?Y|YOY/i.test(txt)) key = "yoy";
        else if (/Q-?TO-?Q|QOQ/i.test(txt)) key = "qoq";
        else if (/C-?TO-?C/i.test(txt)) key = "ctoc";
        if (!key) return;

        const labelEl = card.firstElementChild || card;
        labelEl.classList.add("glossary-hover-target");
        labelEl.dataset.glossary = key;
      });
    });

    // 2. Judul Panel Grafik & Peta (.panel-head h2)
    document.querySelectorAll(".panel-head h2").forEach((h2) => {
      if (h2.dataset.glossary) return;
      const id = h2.id || "";
      const txt = (h2.textContent || "").trim();
      let key = null;

      if (id === "kab-history-title" || /Perkembangan\s+PDRB/i.test(txt)) key = "trend-main";
      else if (/Peta\s+PDRB/i.test(txt)) key = "peta";
      else if (/Distribusi/i.test(txt)) key = "distribusi";
      else if (/Source\s+of\s+Growth/i.test(txt)) key = "sog";
      else if (id === "sector-series-title" || /Series\s+Pertumbuhan/i.test(txt)) key = "series-sektor";
      else if (/Pertumbuhan\s+Ekonomi|Perbandingan\s+Kabupaten/i.test(txt)) key = "kab-compare";
      else if (/Pertumbuhan/i.test(txt)) key = "pertumbuhan";

      if (key) {
        h2.classList.add("glossary-hover-target");
        h2.dataset.glossary = key;
      }
    });
  }

  // ==================== 9. EVENT LISTENERS (HOVER + TOUCH FRIENDLY) ====================
  function bindEvents() {
    const { popover, popoverClose, openFullBtn, modalClose, modalBackdrop } = getEls();
    let hoverOpenTimer = null;
    let hoverCloseTimer = null;

    function scheduleClose() {
      clearTimeout(hoverOpenTimer);
      clearTimeout(hoverCloseTimer);
      hoverCloseTimer = setTimeout(() => {
        closePopover();
      }, 220);
    }

    // Hover masuk ke label KPI atau judul grafik/peta
    document.addEventListener("mouseover", (e) => {
      const target = e.target.closest("[data-glossary]");
      if (target) {
        clearTimeout(hoverCloseTimer);
        if (activeTrigger === target && popover?.classList.contains("visible")) return;

        clearTimeout(hoverOpenTimer);
        hoverOpenTimer = setTimeout(() => {
          openPopover(target.dataset.glossary, target);
        }, 160);
        return;
      }

      // Jaga popover tetap terbuka saat kursor pindah masuk ke dalam kotak popover
      if (popover && popover.contains(e.target)) {
        clearTimeout(hoverCloseTimer);
      }
    });

    // Hover keluar dari target atau dari kotak popover
    document.addEventListener("mouseout", (e) => {
      const leavingTarget = e.target.closest("[data-glossary]");
      const leavingPopover = popover && popover.contains(e.target);

      if (leavingTarget || leavingPopover) {
        const nextEl = e.relatedTarget;
        if (nextEl && (nextEl.closest?.("[data-glossary]") || popover?.contains(nextEl))) {
          return;
        }
        scheduleClose();
      }
    });

    // Dukungan klik/tap untuk perangkat layar sentuh (HP/Tablet)
    document.addEventListener("click", (e) => {
      const target = e.target.closest("[data-glossary]");
      if (target) {
        e.stopPropagation();
        clearTimeout(hoverOpenTimer);
        clearTimeout(hoverCloseTimer);
        openPopover(target.dataset.glossary, target);
        return;
      }
      if (popover && popover.classList.contains("visible") && !popover.contains(e.target)) {
        closePopover();
      }
    });

    if (popoverClose) popoverClose.addEventListener("click", closePopover);
    if (openFullBtn) openFullBtn.addEventListener("click", () => openModal("konsep"));
    if (modalClose) modalClose.addEventListener("click", closeModal);
    if (modalBackdrop) modalBackdrop.addEventListener("click", closeModal);

    document.querySelectorAll(".glossary-tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".glossary-tab-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        renderModalTab(btn.dataset.gtab);
      });
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closePopover();
        closeModal();
      }
    });

    window.addEventListener("resize", () => {
      if (activeTrigger && popover && popover.classList.contains("visible")) {
        positionPopover(activeTrigger);
      }
    });
  }

  function init() {
    installChartHook();
    autoAttachTriggers();
    bindEvents();

    ["province-kpis", "kab-kpis", "province-panels", "kab-panels"].forEach((id) => {
      const target = document.getElementById(id);
      if (target) {
        const obs = new MutationObserver(() => {
          installChartHook();
          autoAttachTriggers();
        });
        obs.observe(target, { childList: true, subtree: true });
      }
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
