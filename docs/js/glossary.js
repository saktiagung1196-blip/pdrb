/**
 * Interactive Glossary & Dynamic Trend Analysis Module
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

  // ==================== HELPER: AMBIL KONTEKS & ANGKA AKTIF ====================
  function parseIndoNumber(str) {
    if (!str) return null;
    const cleaned = String(str)
      .replace(/Rp|Miliar|Juta|%|pp|\s+/gi, "")
      .replace(/\./g, "")
      .replace(",", ".");
    const num = parseFloat(cleaned);
    return Number.isFinite(num) ? num : null;
  }

  function formatIndo(num, decimals = 2) {
    if (num === null || num === undefined || !Number.isFinite(num)) return "-";
    return num.toLocaleString("id-ID", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }

  function getDashboardContext() {
    const yearEl = document.querySelector("#yearSelect, #filter-tahun, select[id*='year'], select[id*='tahun']");
    const quarterEl = document.querySelector("#quarterSelect, #filter-triwulan, select[id*='quarter'], select[id*='triwulan']");
    const regionEl = document.querySelector("#regionSelect, #filter-wilayah, select[id*='region'], select[id*='wilayah']");
    const approachEl = document.querySelector("#approachSelect, #filter-pendekatan, select[id*='approach'], select[id*='pendekatan']");

    const tahun = yearEl ? yearEl.options[yearEl.selectedIndex]?.text || yearEl.value : "Berjalan";
    const triwulan = quarterEl ? quarterEl.options[quarterEl.selectedIndex]?.text || quarterEl.value : "Terpilih";
    const wilayah = regionEl ? regionEl.options[regionEl.selectedIndex]?.text || "Provinsi Riau" : "Provinsi Riau";
    const pendekatan = approachEl ? approachEl.options[approachEl.selectedIndex]?.text || "Lapangan Usaha" : "Lapangan Usaha";

    // Cari nilai KPI dari DOM kartu
    const kpiValues = {};
    document.querySelectorAll(".kpi-card, .card, [class*='kpi']").forEach((card) => {
      const text = card.innerText || "";
      const lines = text.split("\n").map((s) => s.trim()).filter(Boolean);
      const valLine = lines.find((l) => /^Rp\s*[\d.,]+|^[+-]?\d+[.,]\d+\s*%/.test(l));
      if (!valLine) return;

      if (/ADHB/i.test(text) && !kpiValues.adhb) kpiValues.adhb = valLine;
      else if (/ADHK/i.test(text) && !kpiValues.adhk) kpiValues.adhk = valLine;
      else if (/Y-?on-?Y|YoY/i.test(text) && !kpiValues.yoy) kpiValues.yoy = valLine;
      else if (/Q-?to-?Q|QoQ/i.test(text) && !kpiValues.qoq) kpiValues.qoq = valLine;
      else if (/C-?to-?C/i.test(text) && !kpiValues.ctoc) kpiValues.ctoc = valLine;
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

  // ==================== HELPER: BACA DATA GRAFIK CHART.JS AKTIF ====================
  function extractChartSeries(canvasIdHint) {
    if (typeof Chart === "undefined") return null;
    const canvases = Array.from(document.querySelectorAll("canvas"));
    for (const canvas of canvases) {
      const id = (canvas.id || "").toLowerCase();
      if (canvasIdHint && !id.includes(canvasIdHint)) continue;
      const chart = Chart.getChart(canvas);
      if (chart && chart.data && Array.isArray(chart.data.labels) && chart.data.datasets?.length) {
        const ds = chart.data.datasets[0];
        const labels = chart.data.labels;
        const values = ds.data.map((v) => (typeof v === "object" && v !== null ? v.y : Number(v)));
        if (values.length >= 2) {
          return { labels, values, datasetLabel: ds.label || "" };
        }
      }
    }
    return null;
  }

  function buildDynamicTrendNarrative(ctx, canvasHint, subjectLabel) {
    const series = extractChartSeries(canvasHint);
    if (!series) {
      return `
        <p>Grafik garis ini menampilkan lintasan perkembangan <strong>${subjectLabel}</strong> dari triwulan ke triwulan sejak tahun 2020 hingga periode aktif (<strong>${ctx.periode}</strong>).</p>
        <div class="glossary-highlight-box">
          <strong>💡 Cara Membaca Tren:</strong><br/>
          • <strong>Garis Menanjak:</strong> Menunjukkan percepatan pertumbuhan (akselerasi) dibanding periode sebelumnya.<br/>
          • <strong>Garis Menurun di atas 0%:</strong> Menunjukkan perlambatan laju tumbuh (deselerasi), namun nilai tambah riil masih tetap bertambah.<br/>
          • <strong>Titik di Bawah 0%:</strong> Menunjukkan kontraksi ekonomi dibanding periode pembanding.
        </div>
      `;
    }

    const { labels, values } = series;
    // Cari indeks periode aktif atau gunakan titik terakhir
    let idx = labels.findIndex((lbl) => String(lbl).includes(ctx.tahun) && String(lbl).includes(ctx.triwulan));
    if (idx < 0) idx = values.length - 1;

    const currVal = values[idx];
    const currLbl = labels[idx];
    const prevQVal = idx >= 1 ? values[idx - 1] : null;
    const prevQLbl = idx >= 1 ? labels[idx - 1] : null;
    const prevYVal = idx >= 4 ? values[idx - 4] : null;
    const prevYLbl = idx >= 4 ? labels[idx - 4] : null;

    // Titik ekstrem sepanjang series
    let minVal = Infinity, minLbl = "";
    let maxVal = -Infinity, maxLbl = "";
    values.forEach((v, i) => {
      if (Number.isFinite(v)) {
        if (v < minVal) { minVal = v; minLbl = labels[i]; }
        if (v > maxVal) { maxVal = v; maxLbl = labels[i]; }
      }
    });

    const isMonetary = Math.abs(currVal) > 500;
    const unit = isMonetary ? " Miliar" : "%";
    const fmt = (v) => (isMonetary ? `Rp ${formatIndo(v, 2)} Miliar` : `${formatIndo(v, 2)}%`);

    let statusHeadline = "Stabil";
    let trendClass = "";
    let summarySentence = `Pada <strong>${currLbl}</strong>, capaian ${subjectLabel} tercatat sebesar <strong>${fmt(currVal)}</strong>.`;

    if (prevQVal !== null && prevYVal !== null) {
      const upFromPrevQ = currVal > prevQVal;
      const upFromPrevY = currVal > prevYVal;
      if (upFromPrevQ && upFromPrevY) {
        statusHeadline = "Tren Naik & Membaik";
        trendClass = "trend-up";
        summarySentence = `Secara keseluruhan, grafik menunjukkan <strong>tren yang terus menanjak dan membaik</strong> dibandingkan triwulan sebelumnya maupun periode yang sama tahun lalu.`;
      } else if (upFromPrevQ && !upFromPrevY) {
        statusHeadline = "Pulih Jangka Pendek";
        trendClass = "trend-up";
        summarySentence = `Grafik menunjukkan <strong>perbaikan momentum jangka pendek</strong> dibandingkan triwulan sebelumnya, meskipun masih berada di bawah capaian periode yang sama tahun lalu.`;
      } else if (!upFromPrevQ && upFromPrevY) {
        statusHeadline = "Melambat Secara Triwulanan, Lebih Baik Tahunan";
        summarySentence = `Grafik mengalami penyesuaian turun dibandingkan triwulan sebelumnya, namun secara tahunan posisinya <strong>masih lebih baik</strong> dibanding tahun lalu.`;
      } else {
        statusHeadline = "Tren Melandai / Terkoreksi";
        trendClass = "trend-down";
        summarySentence = `Grafik menunjukkan <strong>pergerakan melandai</strong> dibandingkan capaian triwulan sebelumnya maupun periode yang sama tahun lalu.`;
      }
    }

    const qoqDetail =
      prevQVal !== null
        ? `<li><strong>Dibanding Triwulan Sebelumnya (${prevQLbl}):</strong> Tercatat <strong>${fmt(currVal)}</strong>, ${
            currVal >= prevQVal ? "meningkat" : "menurun"
          } dari capaian ${prevQLbl} sebesar <strong>${fmt(prevQVal)}</strong> (selisih ${currVal >= prevQVal ? "+" : ""}${formatIndo(
            currVal - prevQVal,
            2
          )}${isMonetary ? " Miliar" : " poin"}).</li>`
        : "";

    const yoyDetail =
      prevYVal !== null
        ? `<li><strong>Dibanding Tahun Lalu (${prevYLbl}):</strong> Posisi ${currLbl} (${fmt(currVal)}) ${
            currVal >= prevYVal ? "lebih tinggi" : "lebih rendah"
          } dibandingkan ${prevYLbl} yang tercatat sebesar <strong>${fmt(prevYVal)}</strong>.</li>`
        : "";

    return `
      <div class="glossary-highlight-box ${trendClass}">
        <strong>📈 Status Tren (${currLbl}): ${statusHeadline}</strong><br/>
        ${summarySentence}
      </div>
      <ul class="glossary-list">
        ${qoqDetail}
        ${yoyDetail}
        <li><strong>Titik Ekstrem Lintasan Grafik:</strong> Titik terendah tercatat pada <strong>${minLbl} (${fmt(minVal)})</strong> dan titik tertinggi pada <strong>${maxLbl} (${fmt(maxVal)})</strong>.</li>
      </ul>
    `;
  }

  // ==================== KONTEN POPOVER PER INDIKATOR / GRAFIK ====================
  const GLOSSARY_DEFINITIONS = {
    adhb: {
      badge: "INDIKATOR NOMINAL",
      title: "PDRB ADHB (Atas Dasar Harga Berlaku)",
      render: (ctx) => {
        const adhbText = ctx.kpi.adhb || "nilai tahun berjalan";
        const adhkText = ctx.kpi.adhk || "nilai harga konstan 2010";
        return `
          <p><strong>Jumlah nilai tambah bruto (<em>value added</em>)</strong> yang dihasilkan oleh seluruh unit usaha atau nilai akhir barang dan jasa berdasarkan harga pasar yang berlaku pada tahun berjalan.</p>
          <ul class="glossary-list">
            <li>Mencerminkan efek perubahan <strong>volume produksi sekaligus kenaikan harga (inflasi)</strong>.</li>
            <li>Digunakan untuk melihat <strong>struktur perekonomian</strong>, pangsa pasar antarsektor, serta pergeseran peran ekonomi.</li>
          </ul>
          <div class="glossary-highlight-box">
            <strong>📌 Konteks ${ctx.wilayah} (${ctx.periode}):</strong><br/>
            Nilai ADHB tercatat sebesar <strong>${adhbText}</strong> (dibanding ADHK <strong>${adhkText}</strong>). Selisih keduanya mencerminkan akumulasi perubahan tingkat harga sejak tahun dasar 2010.
          </div>
          <div class="glossary-formula">Rumus: &Sigma; (Volume Produksi<sub>t</sub> &times; Harga Berlaku<sub>t</sub>)</div>
        `;
      },
    },

    adhk: {
      badge: "INDIKATOR RIIL",
      title: "PDRB ADHK (Atas Dasar Harga Konstan 2010)",
      render: (ctx) => {
        const adhkText = ctx.kpi.adhk || "nilai riil periode aktif";
        const adhbText = ctx.kpi.adhb || "nilai nominal periode aktif";
        return `
          <p><strong>Jumlah nilai tambah bruto (<em>value added</em>)</strong> barang dan jasa yang dihitung menggunakan <strong>harga pada satu tahun tertentu sebagai tahun dasar (2010)</strong>.</p>
          <ul class="glossary-list">
            <li><strong>Menghilangkan pengaruh inflasi</strong> / fluktuasi harga pasar.</li>
            <li>Menjadi dasar utama penghitungan <strong>laju pertumbuhan ekonomi riil</strong> (YoY, QoQ, maupun C-to-C).</li>
          </ul>
          <div class="glossary-highlight-box">
            <strong>📌 Konteks ${ctx.wilayah} (${ctx.periode}):</strong><br/>
            Nilai PDRB ADHK sebesar <strong>${adhkText}</strong> menunjukkan nilai output ekonomi riil jika dinilai dengan tingkat harga tahun 2010 (lebih kecil dari ADHB ${adhbText} karena faktor inflasi 2010–${ctx.tahun}).
          </div>
          <div class="glossary-formula">Rumus: &Sigma; (Volume Produksi<sub>t</sub> &times; Harga Konstan<sub>2010</sub>)</div>
        `;
      },
    },

    yoy: {
      badge: "PERTUMBUHAN TAHUNAN",
      title: "Pertumbuhan Year-on-Year (YoY)",
      render: (ctx) => {
        const yoyText = ctx.kpi.yoy || "pertumbuhan tahunan";
        return `
          <p>Mengukur persentase perubahan nilai tambah riil (<strong>PDRB ADHK 2010</strong>) pada suatu triwulan dibandingkan dengan <strong>triwulan yang sama pada tahun sebelumnya</strong>.</p>
          <ul class="glossary-list">
            <li><strong>Bebas bias musiman:</strong> Membandingkan musim yang sama (misal masa panen atau hari raya) sehingga paling umum dipakai sebagai indikator utama kinerja ekonomi.</li>
            <li>Angka positif (+) berarti ekonomi ekspansi; angka negatif (-) berarti kontraksi.</li>
          </ul>
          <div class="glossary-highlight-box">
            <strong>📌 Contoh Bacaan (${ctx.periode}):</strong><br/>
            Pertumbuhan YoY <strong>${ctx.wilayah}</strong> tercatat sebesar <strong>${yoyText}</strong>, artinya volume nilai tambah ekonomi pada ${ctx.periode} berubah sebesar ${yoyText} dibandingkan ${ctx.triwulan} tahun sebelumnya.
          </div>
          <div class="glossary-formula">Rumus: ((ADHK<sub>t</sub> / ADHK<sub>t-4</sub>) &minus; 1) &times; 100%</div>
        `;
      },
    },

    qoq: {
      badge: "PERTUMBUHAN TRIWULANAN",
      title: "Pertumbuhan Quarter-to-Quarter (QoQ)",
      render: (ctx) => {
        const qoqText = ctx.kpi.qoq || "pertumbuhan triwulanan";
        return `
          <p>Mengukur persentase perubahan nilai tambah riil (<strong>PDRB ADHK 2010</strong>) pada triwulan berjalan dibandingkan dengan <strong>triwulan tepat sebelumnya</strong>.</p>
          <ul class="glossary-list">
            <li>Menggambarkan <strong>momentum ekonomi jangka pendek</strong> antartriwulan.</li>
            <li>Sangat dipengaruhi faktor musiman seperti siklus panen raya kelapa sawit/padi, hari besar keagamaan, dan jadwal realisasi belanja pemerintah.</li>
          </ul>
          <div class="glossary-highlight-box">
            <strong>📌 Contoh Bacaan (${ctx.periode}):</strong><br/>
            Pertumbuhan QoQ <strong>${ctx.wilayah}</strong> sebesar <strong>${qoqText}</strong> menunjukkan perubahan aktivitas ekonomi ${ctx.periode} dibandingkan satu triwulan tepat sebelumnya.
          </div>
          <div class="glossary-formula">Rumus: ((ADHK<sub>t</sub> / ADHK<sub>t-1</sub>) &minus; 1) &times; 100%</div>
        `;
      },
    },

    ctoc: {
      badge: "PERTUMBUHAN KUMULATIF",
      title: "Pertumbuhan Cumulative-to-Cumulative (C-to-C)",
      render: (ctx) => {
        const ctocText = ctx.kpi.ctoc || "pertumbuhan kumulatif";
        return `
          <p>Mengukur persentase perubahan <strong>akumulasi PDRB ADHK dari Triwulan I hingga triwulan berjalan</strong> dibandingkan dengan akumulasi periode yang sama pada tahun sebelumnya.</p>
          <ul class="glossary-list">
            <li>Pada <strong>TW I</strong>, nilai C-to-C sama dengan YoY.</li>
            <li>Pada <strong>TW IV</strong>, nilai C-to-C mencerminkan angka <strong>pertumbuhan ekonomi tahunan penuh (full-year)</strong>.</li>
          </ul>
          <div class="glossary-highlight-box">
            <strong>📌 Contoh Bacaan (${ctx.periode}):</strong><br/>
            Pertumbuhan C-to-C <strong>${ctx.wilayah}</strong> sebesar <strong>${ctocText}</strong> mengukur kinerja kumulatif sejak awal tahun ${ctx.tahun} hingga ${ctx.triwulan} dibanding periode kumulatif yang sama tahun lalu.
          </div>
          <div class="glossary-formula">Rumus: ((&Sigma;ADHK<sub>TW I..t, tahun ini</sub> / &Sigma;ADHK<sub>TW I..t, tahun lalu</sub>) &minus; 1) &times; 100%</div>
        `;
      },
    },

    "trend-main": {
      badge: "ANALISIS TREN GRAFIK",
      title: "Bacaan Grafik Perkembangan PDRB",
      render: (ctx) => buildDynamicTrendNarrative(ctx, "trend", `PDRB ${ctx.wilayah}`),
    },

    "series-sektor": {
      badge: "ANALISIS TREN SEKTORAL",
      title: "Bacaan Grafik Series Kategori / Komponen",
      render: (ctx) => {
        const catSelect = document.querySelector("#sectorSelect, #categorySelect, select[id*='sector'], select[id*='kategori']");
        const catName = catSelect ? catSelect.options[catSelect.selectedIndex]?.text || "Kategori Terpilih" : "Kategori Terpilih";
        return buildDynamicTrendNarrative(ctx, "sector", `${catName} (${ctx.wilayah})`);
      },
    },

    distribusi: {
      badge: "STRUKTUR EKONOMI",
      title: "Grafik Distribusi PDRB (%)",
      render: (ctx) => `
        <p>Diagram batang horizontal ini memetakan <strong>komposisi atau pangsa (%)</strong> setiap kategori lapangan usaha / komponen pengeluaran terhadap total PDRB <strong>${ctx.wilayah}</strong> pada <strong>${ctx.periode}</strong>.</p>
        <ul class="glossary-list">
          <li>Total seluruh batang berjumlah tepat <strong>100%</strong>.</li>
          <li><strong>Tab ADHB:</strong> Menggambarkan struktur nominal berdasarkan harga pasar saat ini.</li>
          <li><strong>Tab ADHK:</strong> Menggambarkan struktur volume riil berdasarkan harga tahun dasar 2010.</li>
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
          <li><strong>Batang Hijau (&gt; 0%):</strong> Terjadi <em>ekspansi</em>—nilai tambah kategori meningkat dibanding periode pembanding.</li>
          <li><strong>Batang Merah (&lt; 0%):</strong> Terjadi <em>kontraksi</em>—nilai tambah menyusut dibanding periode pembanding.</li>
        </ul>
        <div class="glossary-highlight-box">
          <strong>💡 Tips Analisis:</strong> Sektor dengan batang hijau terpanjang belum tentu menjadi motor utama ekonomi jika pangsa distribusinya kecil. Periksa panel <strong>Source of Growth (pp)</strong> untuk melihat andil nyatanya.
        </div>
      `,
    },

    sog: {
      badge: "ANDIL PERTUMBUHAN",
      title: "Source of Growth (Sumber Pertumbuhan / pp)",
      render: (ctx) => {
        const yoyText = ctx.kpi.yoy || "total pertumbuhan PDRB";
        return `
          <p>Mengukur seberapa besar <strong>andil atau sumbangan</strong> setiap kategori terhadap total laju pertumbuhan ekonomi <strong>${ctx.wilayah}</strong> dalam satuan <strong>persen poin (pp)</strong>.</p>
          <ul class="glossary-list">
            <li>Merupakan kombinasi antara <strong>ukuran distribusi sektor</strong> dan <strong>laju pertumbuhannya</strong>.</li>
            <li><strong>Penjumlahan seluruh batang SoG</strong> sama persis dengan angka pertumbuhan total PDRB (${yoyText}).</li>
            <li><strong>Batang Hijau Toska:</strong> Mendorong pertumbuhan total; <strong>Batang Oranye:</strong> Menahan/mengurangi pertumbuhan total.</li>
          </ul>
          <div class="glossary-formula">Rumus: ((ADHK Sektor<sub>t</sub> &minus; ADHK Sektor<sub>t-pembanding</sub>) / Total ADHK<sub>t-pembanding</sub>) &times; 100%</div>
        `;
      },
    },

    peta: {
      badge: "SEBARAN SPASIAL",
      title: "Peta PDRB 12 Kabupaten/Kota di Riau",
      render: (ctx) => `
        <p>Peta tematik (<em>choropleth map</em>) ini memvisualisasikan perbandingan kinerja ekonomi antar <strong>12 kabupaten/kota di Provinsi Riau</strong> pada <strong>${ctx.periode}</strong>.</p>
        <ul class="glossary-list">
          <li><strong>Gradasi Warna:</strong> Semakin pekat warna suatu wilayah, semakin tinggi nilai indikator yang sedang dipilih (<code>ADHB</code>, <code>ADHK</code>, <code>YoY</code>, atau <code>Kontribusi</code>).</li>
          <li>Arahkan kursor atau ketuk wilayah kabupaten/kota pada peta untuk melihat ringkasan lengkap indikatornya.</li>
        </ul>
      `,
    },
  };

  // ==================== MODAL GLOSARIUM LENGKAP ====================
  const FULL_GLOSSARY_TABS = {
    konsep: [
      {
        title: "1. Produk Domestik Regional Bruto (PDRB)",
        body: "Jumlah nilai tambah bruto (gross value added) yang dihasilkan oleh seluruh unit usaha di suatu wilayah dalam periode tertentu, atau jumlah nilai barang dan jasa akhir yang dihasilkan oleh seluruh unit ekonomi.",
      },
      {
        title: "2. Atas Dasar Harga Berlaku (ADHB) vs Harga Konstan (ADHK)",
        body: "ADHB menghitung nilai tambah menggunakan harga pada tahun berjalan (mencakup perubahan volume & inflasi) untuk melihat struktur ekonomi. ADHK menghitung nilai tambah menggunakan harga tahun dasar 2010 (bebas inflasi) untuk mengukur pertumbuhan ekonomi riil.",
      },
      {
        title: "3. Pertumbuhan YoY, QoQ, dan C-to-C",
        body: "YoY (Year-on-Year) membandingkan triwulan berjalan dengan triwulan yang sama tahun lalu. QoQ (Quarter-to-Quarter) membandingkan dengan triwulan tepat sebelumnya. C-to-C (Cumulative-to-Cumulative) membandingkan akumulasi sejak TW I hingga triwulan berjalan dengan periode kumulatif yang sama tahun lalu.",
      },
      {
        title: "4. Source of Growth (Sumber Pertumbuhan / pp)",
        body: "Mengukur andil tiap sektor/komponen terhadap total laju pertumbuhan ekonomi dalam satuan persen poin (pp). Sektor berpangsa besar dengan pertumbuhan sedang dapat menyumbang SoG lebih tinggi dibanding sektor kecil yang tumbuh sangat tinggi.",
      },
      {
        title: "5. Pendekatan Lapangan Usaha vs Pengeluaran",
        body: "Lapangan Usaha membedah PDRB dari sisi produksi (17 kategori sektor ekonomi seperti Pertanian, Pertambangan, Industri Pengolahan). Pengeluaran membedah PDRB dari sisi penggunaan akhir (Konsumsi Rumah Tangga, Pemerintah, PMTB/Investasi, Ekspor, dikurangi Impor).",
      },
    ],
    grafik: [
      {
        title: "1. Grafik Perkembangan PDRB & Series Kategori (Line Chart)",
        body: "Menampilkan lintasan historis triwulanan. Saat indikator pertumbuhan (YoY/QoQ/C-to-C) dipilih, garis yang menanjak menandakan akselerasi pertumbuhan, garis menurun di atas 0% menandakan perlambatan (masih tumbuh positif), dan titik di bawah 0% menandakan kontraksi.",
      },
      {
        title: "2. Grafik Distribusi PDRB (Horizontal Bar)",
        body: "Menunjukkan pangsa relatif (%) setiap kategori/komponen terhadap total ekonomi pada periode aktif dengan total keseluruhan sebesar 100%.",
      },
      {
        title: "3. Grafik Pertumbuhan & Source of Growth",
        body: "Grafik Pertumbuhan (%) menampilkan kecepatan masing-masing sektor (hijau = ekspansi, merah = kontraksi), sedangkan Source of Growth (pp) menunjukkan kontribusi nyata tiap sektor yang jika dijumlahkan sama dengan total pertumbuhan PDRB.",
      },
      {
        title: "4. Peta Tematik 12 Kabupaten/Kota",
        body: "Memudahkan identifikasi pusat pertumbuhan dan konsentrasi nilai tambah wilayah di Provinsi Riau melalui gradasi warna dan tooltip interaktif per kabupaten/kota.",
      },
    ],
  };

  function renderModalTab(tabKey) {
    if (!modalContent) return;
    const items = FULL_GLOSSARY_TABS[tabKey] || FULL_GLOSSARY_TABS.konsep;
    modalContent.innerHTML = items
      .map(
        (item) => `
        <div class="glossary-card-item">
          <h4>${item.title}</h4>
          <p>${item.body}</p>
        </div>
      `
      )
      .join("");
  }

  // ==================== POSISI & KONTROL POPOVER ====================
  function positionPopover(triggerEl) {
    if (!popover || !triggerEl) return;
    const rect = triggerEl.getBoundingClientRect();
    const popRect = popover.getBoundingClientRect();
    const margin = 12;

    let top = rect.bottom + 8;
    let left = rect.left - popRect.width / 2 + rect.width / 2;

    // Jaga agar tidak keluar layar kanan/kiri
    if (left < margin) left = margin;
    if (left + popRect.width > window.innerWidth - margin) {
      left = window.innerWidth - popRect.width - margin;
    }

    // Jika ruang bawah sempit, tampilkan di atas tombol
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
    popoverBody.innerHTML = def.render(ctx);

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

  // ==================== AUTO-INJECT TOMBOL '?' KE KARTU & PANEL ====================
  function createTriggerButton(key) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "glossary-trigger";
    btn.dataset.glossary = key;
    btn.title = "Klik untuk penjelasan & bacaan indikator";
    btn.setAttribute("aria-label", "Penjelasan indikator");
    btn.textContent = "?";
    return btn;
  }

  function autoAttachTriggers() {
    // 1. Kartu KPI
    document.querySelectorAll(".kpi-card, .card, [class*='kpi']").forEach((card) => {
      if (card.querySelector(".glossary-trigger")) return;
      const labelEl = card.querySelector(".kpi-title, .kpi-label, h3, h4, .title, span, div");
      if (!labelEl) return;
      const txt = (labelEl.textContent || "").trim();
      let key = null;
      if (/PDRB\s*ADHB/i.test(txt)) key = "adhb";
      else if (/PDRB\s*ADHK/i.test(txt)) key = "adhk";
      else if (/Y-?on-?Y|YoY/i.test(txt)) key = "yoy";
      else if (/Q-?to-?Q|QoQ/i.test(txt)) key = "qoq";
      else if (/C-?to-?C/i.test(txt)) key = "ctoc";

      if (key) {
        labelEl.appendChild(createTriggerButton(key));
      }
    });

    // 2. Judul Panel Grafik & Peta
    document.querySelectorAll("h2, h3, h4, .chart-title, .panel-title, .card-title").forEach((heading) => {
      if (heading.querySelector(".glossary-trigger")) return;
      const txt = (heading.textContent || "").trim();
      let key = null;
      if (/Perkembangan\s+PDRB/i.test(txt)) key = "trend-main";
      else if (/Distribusi/i.test(txt)) key = "distribusi";
      else if (/Source\s+of\s+Growth/i.test(txt)) key = "sog";
      else if (/Series\s+(Pertumbuhan|Kategori|Komponen|Sektor)/i.test(txt)) key = "series-sektor";
      else if (/Pertumbuhan\s+(Lapangan|Komponen|Sektor)/i.test(txt)) key = "pertumbuhan";
      else if (/Peta\s+PDRB/i.test(txt)) key = "peta";

      if (key) {
        heading.appendChild(createTriggerButton(key));
      }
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
