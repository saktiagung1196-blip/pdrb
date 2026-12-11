/**
 * Interactive Glossary & Dynamic Trend Analysis Module (v2 - Context-Aware)
 * Dashboard PDRB Provinsi Riau & 12 Kabupaten/Kota
 */
(function () {
  "use strict";

  const popover = document.getElementById("glossary-popover");
  const popoverBadge = document.getElementById("glossary-popover-badge");
  const popoverTitle = document.getElementById("glossary-popover-title");
  const popoverBody = document.getElementById("glossary-popover-body");
  const popoverClose = document.getElementById("glossary-popover-close");

  const modal = document.getElementById("glossary-modal");
  const modalBackdrop = document.getElementById("glossary-modal-backdrop");
  const modalClose = document.getElementById("glossary-modal-close");
  const modalContent = document.getElementById("glossary-modal-content");
  const openFullBtn = document.getElementById("open-full-glossary-btn");

  let activeTrigger = null;

  // ==================== HELPER FORMAT & KONTEKS ====================
  function formatIndo(num, decimals = 2) {
    if (num === null || num === undefined || !Number.isFinite(num)) return "-";
    return num.toLocaleString("id-ID", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }

  function getDashboardContext() {
    const selects = Array.from(document.querySelectorAll("select"));
    let tahun = "2026";
    let triwulan = "TW II";
    let wilayah = "Provinsi Riau";
    let pendekatan = "Lapangan Usaha";

    selects.forEach((sel) => {
      const txt = (sel.options[sel.selectedIndex]?.text || sel.value || "").trim();
      if (/^20\d{2}$/.test(txt)) tahun = txt;
      else if (/^TW\s*(I|II|III|IV)$/i.test(txt)) triwulan = txt;
      else if (/Lapangan Usaha|Pengeluaran/i.test(txt)) pendekatan = txt;
      else if (/Riau|Pekanbaru|Dumai|Kampar|Siak|Bengkalis|Rokan|Indragiri|Pelalawan|Kuantan|Meranti/i.test(txt)) {
        wilayah = txt;
      }
    });

    // Ambil nilai 5 kartu KPI dari DOM
    const kpiValues = {};
    const allElements = Array.from(document.querySelectorAll("*"));
    const labelMap = [
      { key: "adhb", regex: /^PDRB\s*ADHB$/i },
      { key: "adhk", regex: /^PDRB\s*ADHK$/i },
      { key: "yoy", regex: /^PERTUMBUHAN\s*YOY$/i },
      { key: "qoq", regex: /^PERTUMBUHAN\s*QOQ$/i },
      { key: "ctoc", regex: /^PERTUMBUHAN\s*C-TO-C$/i },
    ];

    labelMap.forEach(({ key, regex }) => {
      const labelEl = allElements.find(
        (el) => el.children.length === 0 && regex.test((el.textContent || "").trim())
      );
      if (labelEl && labelEl.parentElement) {
        const cardText = labelEl.parentElement.innerText || "";
        const match = cardText.match(/(Rp\s*[\d.,]+\s*Miliar|[+-]?\d+[.,]\d+\s*%)/i);
        if (match) kpiValues[key] = match[1].trim();
      }
    });

    return {
      tahun,
      triwulan,
      periode: `${triwulan} ${tahun}`.trim(),
      wilayah,
      pendekatan,
      kpi: kpiValues,
    };
  }

  // ==================== BACA DROPDOWN & DATA GRAFIK ====================
  function getPanelMetric(panelEl) {
    if (!panelEl) return "ADHB";
    const sel = panelEl.querySelector("select");
    if (sel) {
      return (sel.options[sel.selectedIndex]?.text || sel.value || "ADHB").trim();
    }
    const activeTab = panelEl.querySelector(".active, [aria-selected='true']");
    if (activeTab) return (activeTab.textContent || "").trim();
    return "ADHB";
  }

  function extractSeriesFromPanel(panelEl) {
    if (!panelEl || typeof Chart === "undefined") return null;
    const canvas = panelEl.querySelector("canvas");
    if (!canvas) return null;

    // Coba Chart.getChart langsung, atau cari di Chart.instances
    let chart = Chart.getChart(canvas);
    if (!chart && Chart.instances) {
      chart = Object.values(Chart.instances).find((c) => c.canvas === canvas);
    }
    if (!chart || !chart.data || !Array.isArray(chart.data.labels) || !chart.data.datasets?.length) {
      return null;
    }

    const ds = chart.data.datasets[0];
    const labels = chart.data.labels.map((l) => String(l).trim());
    const values = ds.data.map((v) => (typeof v === "object" && v !== null ? Number(v.y) : Number(v)));

    return values.length >= 2 ? { labels, values } : null;
  }

  function buildDynamicTrendNarrative(ctx, triggerEl, subjectLabel) {
    const panelEl = triggerEl ? triggerEl.closest(".card, .panel, section, div[class*='card'], div[class*='panel']") || triggerEl.parentElement?.parentElement : null;
    const metric = getPanelMetric(panelEl);
    const isNominal = /ADHB|ADHK/i.test(metric);
    const metricFullName =
      /ADHB/i.test(metric)
        ? "PDRB Atas Dasar Harga Berlaku (ADHB)"
        : /ADHK/i.test(metric)
        ? "PDRB Atas Dasar Harga Konstan 2010 (ADHK)"
        : /YOY|Y-ON-Y/i.test(metric)
        ? "Pertumbuhan Year-on-Year (YoY)"
        : /QOQ|Q-TO-Q/i.test(metric)
        ? "Pertumbuhan Quarter-to-Quarter (QoQ)"
        : "Pertumbuhan Cumulative-to-Cumulative (C-to-C)";

    const series = extractSeriesFromPanel(panelEl);

    // Jika instance Chart.js tidak terekspos secara global, berikan deskripsi yang tepat sesuai metrik terpilih
    if (!series) {
      if (isNominal) {
        return `
          <div class="glossary-highlight-box">
            <strong>📊 Indikator Aktif: ${metricFullName}</strong><br/>
            Grafik garis ini menampilkan perkembangan <strong>nilai nominal nilai tambah ekonomi (Miliar Rupiah)</strong> ${subjectLabel} dari triwulan ke triwulan hingga periode <strong>${ctx.periode}</strong>.
          </div>
          <ul class="glossary-list">
            <li><strong>Garis Menanjak:</strong> Menunjukkan peningkatan besaran nilai tambah ekonomi (Miliar Rupiah) dari satu triwulan ke triwulan berikutnya.</li>
            <li><strong>Pola Gelombang Tahunan:</strong> Fluktuasi naik-turun antar-triwulan mencerminkan siklus musiman produksi dan aktivitas ekonomi daerah.</li>
            <li><strong>Interaksi:</strong> Arahkan kursor pada titik di sepanjang garis untuk melihat angka pasti (Miliar Rupiah) pada setiap triwulan, atau ganti pilihan <code>${metric}</code> di pojok kanan panel ke <code>YoY</code>/<code>QoQ</code> untuk melihat grafik laju pertumbuhannya (%).</li>
          </ul>
        `;
      }

      return `
        <div class="glossary-highlight-box">
          <strong>📈 Indikator Aktif: ${metricFullName} (%)</strong><br/>
          Grafik garis ini menampilkan lintasan <strong>laju pertumbuhan ekonomi (%)</strong> ${subjectLabel} dari triwulan ke triwulan hingga periode <strong>${ctx.periode}</strong>.
        </div>
        <ul class="glossary-list">
          <li><strong>Garis Menanjak:</strong> Menunjukkan akselerasi (laju pertumbuhan lebih cepat dibanding periode sebelumnya).</li>
          <li><strong>Garis Menurun di atas 0%:</strong> Menunjukkan perlambatan laju tumbuh, namun ekonomi tetap berekspansi positif.</li>
          <li><strong>Titik di Bawah 0%:</strong> Menunjukkan kontraksi ekonomi dibanding periode pembanding.</li>
        </ul>
      `;
    }

    // Jika data series Chart.js berhasil dibaca -> buat narasi otomatis berbasis angka riil!
    const { labels, values } = series;
    let idx = labels.findIndex((lbl) => lbl.includes(ctx.tahun) && lbl.includes(ctx.triwulan));
    if (idx < 0) idx = values.length - 1;

    const currVal = values[idx];
    const currLbl = labels[idx];
    const prevQVal = idx >= 1 ? values[idx - 1] : null;
    const prevQLbl = idx >= 1 ? labels[idx - 1] : null;
    const prevYVal = idx >= 4 ? values[idx - 4] : null;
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
    const noun = isNominal ? `nilai ${metric}` : `laju pertumbuhan ${metric}`;

    let statusHeadline = "Stabil";
    let trendClass = "";
    let summarySentence = `Pada <strong>${currLbl}</strong>, ${noun} ${subjectLabel} tercatat sebesar <strong>${fmt(currVal)}</strong>.`;

    if (prevQVal !== null && prevYVal !== null) {
      const upFromPrevQ = currVal > prevQVal;
      const upFromPrevY = currVal > prevYVal;
      if (upFromPrevQ && upFromPrevY) {
        statusHeadline = "Tren Naik & Terus Membaik";
        trendClass = "trend-up";
        summarySentence = `Secara keseluruhan, grafik menunjukkan <strong>tren yang terus menanjak dan membaik</strong> dibandingkan triwulan sebelumnya maupun periode yang sama tahun lalu.`;
      } else if (upFromPrevQ && !upFromPrevY) {
        statusHeadline = "Menguat Dibanding Triwulan Lalu";
        trendClass = "trend-up";
        summarySentence = `Grafik menunjukkan <strong>peningkatan dibandingkan triwulan sebelumnya</strong>, meskipun posisinya masih berada di bawah capaian periode yang sama tahun lalu.`;
      } else if (!upFromPrevQ && upFromPrevY) {
        statusHeadline = "Lebih Baik Dibanding Tahun Lalu";
        summarySentence = `Grafik mengalami penyesuaian turun dibandingkan triwulan sebelumnya, namun secara tahunan posisinya <strong>tetap lebih tinggi</strong> dibanding periode yang sama tahun lalu.`;
      } else {
        statusHeadline = "Tren Melandai / Menurun";
        trendClass = "trend-down";
        summarySentence = `Grafik menunjukkan <strong>pergerakan menurun</strong> dibandingkan capaian triwulan sebelumnya maupun periode yang sama tahun lalu.`;
      }
    }

    const qoqDetail =
      prevQVal !== null
        ? `<li><strong>Dibanding Triwulan Sebelumnya (${prevQLbl}):</strong> ${noun.charAt(0).toUpperCase() + noun.slice(1)} mencapai <strong>${fmt(currVal)}</strong>, ${
            currVal >= prevQVal ? "meningkat" : "menurun"
          } dari capaian ${prevQLbl} sebesar <strong>${fmt(prevQVal)}</strong>.</li>`
        : "";

    const yoyDetail =
      prevYVal !== null
        ? `<li><strong>Dibanding Tahun Lalu (${prevYLbl}):</strong> Capaian ${currLbl} (<strong>${fmt(currVal)}</strong>) ${
            currVal >= prevYVal ? "lebih tinggi" : "lebih rendah"
          } dibandingkan ${prevYLbl} sebesar <strong>${fmt(prevYVal)}</strong>.</li>`
        : "";

    return `
      <div class="glossary-highlight-box ${trendClass}">
        <strong>${isNominal ? "📊" : "📈"} ${metricFullName} — ${statusHeadline}</strong><br/>
        ${summarySentence}
      </div>
      <ul class="glossary-list">
        ${qoqDetail}
        ${yoyDetail}
        <li><strong>Titik Ekstrem Grafik:</strong> Nilai terendah sepanjang rentang grafik tercatat pada <strong>${minLbl} (${fmt(minVal)})</strong> dan tertinggi pada <strong>${maxLbl} (${fmt(maxVal)})</strong>.</li>
      </ul>
    `;
  }

  // ==================== DEFINISI POPOVER PER KARTU & PANEL ====================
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
          Tercatat sebesar <strong>${ctx.kpi.adhb || "-"}</strong> (dibanding ADHK <strong>${ctx.kpi.adhk || "-"}</strong>). Selisih keduanya mencerminkan akumulasi kenaikan harga sejak tahun dasar 2010.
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
          Sebesar <strong>${ctx.kpi.adhk || "-"}</strong>, yaitu nilai tambah ekonomi ${ctx.periode} jika dinilai menggunakan tingkat harga tahun 2010.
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
          Pertumbuhan YoY tercatat sebesar <strong>${ctx.kpi.yoy || "-"}</strong> dibandingkan ${ctx.triwulan} tahun lalu.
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
          <li>Menggambarkan <strong>momentum ekonomi jangka pendek</strong> antartriwulan dan dipengaruhi faktor musiman (panen, hari raya, belanja anggaran).</li>
        </ul>
        <div class="glossary-highlight-box">
          <strong>📌 Capaian ${ctx.wilayah} (${ctx.periode}):</strong><br/>
          Pertumbuhan QoQ tercatat sebesar <strong>${ctx.kpi.qoq || "-"}</strong> dibandingkan satu triwulan tepat sebelumnya.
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
          Pertumbuhan C-to-C tercatat sebesar <strong>${ctx.kpi.ctoc || "-"}</strong> sejak awal tahun ${ctx.tahun} hingga ${ctx.triwulan}.
        </div>
        <div class="glossary-formula">Rumus: ((&Sigma;ADHK<sub>TW I..t, tahun ini</sub> / &Sigma;ADHK<sub>TW I..t, tahun lalu</sub>) &minus; 1) &times; 100%</div>
      `,
    },

    "trend-main": {
      badge: "ANALISIS TREN GRAFIK",
      title: "Bacaan Grafik Perkembangan PDRB",
      render: (ctx, triggerEl) => buildDynamicTrendNarrative(ctx, triggerEl, ctx.wilayah),
    },

    "series-sektor": {
      badge: "ANALISIS TREN SEKTORAL",
      title: "Bacaan Grafik Series Kategori / Komponen",
      render: (ctx, triggerEl) => {
        const panelEl = triggerEl?.closest(".card, .panel, section") || document;
        const catSelect = panelEl.querySelector("select");
        const catName = catSelect ? catSelect.options[catSelect.selectedIndex]?.text || "Kategori Terpilih" : "Kategori Terpilih";
        return buildDynamicTrendNarrative(ctx, triggerEl, `${catName} (${ctx.wilayah})`);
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
          <li>Penjumlahan seluruh batang SoG sama persis dengan angka pertumbuhan total PDRB (<strong>${ctx.kpi.yoy || "-"}</strong> untuk YoY).</li>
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
  };

  // ==================== MODAL GLOSARIUM LENGKAP ====================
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
    if (!modalContent) return;
    const items = FULL_GLOSSARY_TABS[tabKey] || FULL_GLOSSARY_TABS.konsep;
    modalContent.innerHTML = items
      .map((item) => `<div class="glossary-card-item"><h4>${item.title}</h4><p>${item.body}</p></div>`)
      .join("");
  }

  // ==================== KONTROL POPOVER & MODAL ====================
  function positionPopover(triggerEl) {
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
    popoverBody.innerHTML = def.render(ctx, triggerEl);

    popover.classList.add("visible");
    popover.setAttribute("aria-hidden", "false");
    positionPopover(triggerEl);
  }

  function closePopover() {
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
    if (!modal) return;
    document.querySelectorAll(".glossary-tab-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.gtab === defaultTab);
    });
    renderModalTab(defaultTab);
    modal.classList.add("visible");
    modal.setAttribute("aria-hidden", "false");
  }

  function closeModal() {
    if (!modal) return;
    modal.classList.remove("visible");
    modal.setAttribute("aria-hidden", "true");
  }

  // ==================== AUTO-INJECT TOMBOL '?' (KPI + GRAFIK + PETA) ====================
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
    const leafNodes = Array.from(document.querySelectorAll("div, span, p, h1, h2, h3, h4, label")).filter(
      (el) => el.children.length === 0 && !el.closest(".glossary-popover, .glossary-modal")
    );

    const rules = [
      { key: "adhb", regex: /^PDRB\s*ADHB$/i },
      { key: "adhk", regex: /^PDRB\s*ADHK$/i },
      { key: "yoy", regex: /^PERTUMBUHAN\s*YOY$/i },
      { key: "qoq", regex: /^PERTUMBUHAN\s*QOQ$/i },
      { key: "ctoc", regex: /^PERTUMBUHAN\s*C-TO-C$/i },
      { key: "trend-main", regex: /^Perkembangan\s+PDRB/i },
      { key: "peta", regex: /^Peta\s+PDRB/i },
      { key: "distribusi", regex: /^Distribusi\s+Menurut/i },
      { key: "sog", regex: /^Source\s+of\s+Growth/i },
      { key: "series-sektor", regex: /^Series\s+(Pertumbuhan|Kategori|Komponen|Sektor)/i },
      { key: "pertumbuhan", regex: /^Pertumbuhan\s+(Lapangan|Komponen|Sektor)/i },
    ];

    leafNodes.forEach((node) => {
      const txt = (node.textContent || "").trim();
      const matched = rules.find((r) => r.regex.test(txt));
      if (!matched) return;

      // Hindari duplikasi jika sudah ada tombol '?' di elemen ini atau induknya
      if (node.querySelector(".glossary-trigger") || node.parentElement?.querySelector(":scope > .glossary-trigger")) {
        return;
      }

      // Untuk kartu KPI (teks uppercase pendek), taruh sejajar di sebelah kanan judul kartu
      if (/^(adhb|adhk|yoy|qoq|ctoc)$/.test(matched.key)) {
        node.style.display = "inline-flex";
        node.style.alignItems = "center";
        node.style.justifyContent = "space-between";
        node.style.width = "100%";
      }

      node.appendChild(createTriggerButton(matched.key));
    });
  }

  // ==================== EVENT LISTENERS ====================
  document.addEventListener("click", (e) => {
    const trigger = e.target.closest(".glossary-trigger");
    if (trigger) {
      e.stopPropagation();
      openPopover(trigger.dataset.glossary, trigger);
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

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", autoAttachTriggers);
  } else {
    autoAttachTriggers();
  }
})();
