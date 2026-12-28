/**
 * Generator Berita Resmi Statistik (.docx) — Mode Placeholder + Chart XML v2 (JSZip)
 * Bekerja dengan template: docs/template/template_brs_riau.docx
 */
(function () {
  "use strict";

  const TEMPLATE_PATH = "./template/template_brs_riau.docx";

  const qlabelShort = (q) =>
    ({
      "Triwulan I": "TW I",
      "Triwulan II": "TW II",
      "Triwulan III": "TW III",
      "Triwulan IV": "TW IV",
    }[q] || q);

  const qlabelChart = (q) =>
    ({
      "Triwulan I": "Triw I",
      "Triwulan II": "Triw II",
      "Triwulan III": "Triw III",
      "Triwulan IV": "Triw IV",
    }[q] || q);

  const qToNum = (q) =>
    ({
      "Triwulan I": 1,
      "Triwulan II": 2,
      "Triwulan III": 3,
      "Triwulan IV": 4,
    }[q] || 1);

  const fmtID = (v, d = 2) =>
    v == null || !Number.isFinite(+v)
      ? "-"
      : (+v).toLocaleString("id-ID", {
          minimumFractionDigits: d,
          maximumFractionDigits: d,
        });

  const toTriliun = (v) =>
    v == null || !Number.isFinite(+v) ? "-" : fmtID(v / 1000000, 2);

  const escapeXml = (str) =>
    String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");

  // Gabungkan tag {{...}} yang terpecah oleh Word menjadi beberapa <w:r><w:t>
  function normalizeWordPlaceholders(xml) {
    return xml.replace(/\{\{[\s\S]*?\}\}/g, (match) => {
      const cleaned = match.replace(/<[^>]+>/g, "");
      if (cleaned.length < 100 && /^[A-Z0-9_{}]+$/.test(cleaned)) {
        return cleaned;
      }
      return match;
    });
  }

  function replaceAllInXml(xml, replacements) {
    let out = normalizeWordPlaceholders(xml);
    const sorted = [...replacements].sort((a, b) => b[0].length - a[0].length);
    for (const [find, replaceWith] of sorted) {
      if (!find || replaceWith == null) continue;
      const escapedFind = find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out = out.replace(new RegExp(escapedFind, "g"), escapeXml(replaceWith));
    }
    return out;
  }

  const LU_CODES = [
    ["A", (s) => /^A\./.test(s) || s.toLowerCase().includes("pertanian")],
    ["B", (s) => /^B\./.test(s) || s.toLowerCase().includes("pertambangan")],
    ["C", (s) => /^C\./.test(s) || s.toLowerCase().includes("industri pengolahan")],
    ["D", (s) => /^D\./.test(s) || s.toLowerCase().includes("listrik")],
    ["E", (s) => /^E\./.test(s) || s.toLowerCase().includes("pengadaan air")],
    ["F", (s) => /^F\./.test(s) || s.toLowerCase().includes("konstruksi")],
    ["G", (s) => /^G\./.test(s) || s.toLowerCase().includes("perdagangan")],
    ["H", (s) => /^H\./.test(s) || s.toLowerCase().includes("transportasi")],
    ["I", (s) => /^I\./.test(s) || s.toLowerCase().includes("akomodasi")],
    ["J", (s) => /^J\./.test(s) || s.toLowerCase().includes("informasi")],
    ["K", (s) => /^K\./.test(s) || s.toLowerCase().includes("keuangan")],
    ["L", (s) => /^L\./.test(s) || s.toLowerCase().includes("real estat")],
    ["MN", (s) => /^M,?\s*N\./.test(s) || s.toLowerCase().includes("jasa perusahaan")],
    ["O", (s) => /^O\./.test(s) || s.toLowerCase().includes("administrasi")],
    ["P", (s) => /^P\./.test(s) || s.toLowerCase().includes("pendidikan")],
    ["Q", (s) => /^Q\./.test(s) || s.toLowerCase().includes("kesehatan")],
    ["RSTU", (s) => /^R,?\s*S/.test(s) || s.toLowerCase().includes("jasa lainnya")],
  ];

  const PG_CODES = [
    ["1", (s) => s.toLowerCase().includes("rumah tangga")],
    ["2", (s) => s.toLowerCase().includes("lnprt")],
    ["3", (s) => s.toLowerCase().includes("pemerintah")],
    ["4", (s) => s.toLowerCase().includes("pembentukan modal") || s.toLowerCase().includes("pmtb")],
    ["5", (s) => s.toLowerCase().includes("inventori")],
    ["6", (s) => s.toLowerCase().includes("ekspor luar negeri") || s.toLowerCase().includes("ekspor barang")],
    ["7", (s) => s.toLowerCase().includes("impor luar negeri") || s.toLowerCase().includes("impor barang")],
    ["8", (s) => s.toLowerCase().includes("antardaerah") || s.toLowerCase().includes("antar daerah")],
  ];

  const findByCode = (list, matcher) =>
    Array.isArray(list) ? list.find((item) => matcher(String(item.lapangan_usaha || ""))) : null;

  const cleanLuName = (raw) => String(raw || "-").replace(/^[A-Z,\s]+\.\s*/, "").trim();
  const cleanPgName = (raw) =>
    String(raw || "-").replace(/^\d+\.\s*/, "").replace(/\s*\(-\)\s*$/, "").trim();

  // Perbarui Chart XML (Gambar 1–6) di dalam word/charts/chart*.xml
  async function updateBrsChartsInZip(zip, dYoy, dQoq, dNow, quarter, qPrevName, year, yPrevQ) {
    const lblYoy = `${qlabelChart(quarter)}-${year - 1}`;
    const lblQoq = `${qlabelChart(qPrevName)}-${yPrevQ}`;
    const lblNow = `${qlabelChart(quarter)}-${year}`;

    const chartFiles = Object.keys(zip.files).filter((p) =>
      /^word\/charts\/chart\d+\.xml$/.test(p)
    );

    const periodList = [dYoy, dQoq, dNow];

    const getValByCat = (dataObj, catLabel, metric, isPeng) => {
      const arr = isPeng ? dataObj?.pengeluaran?.sectors : dataObj?.sectors;
      if (!Array.isArray(arr)) return null;
      const cl = catLabel.toLowerCase();
      let found = null;
      if (isPeng) {
        if (cl.includes("rumah tangga")) found = findByCode(arr, PG_CODES[0][1]);
        else if (cl.includes("lnprt")) found = findByCode(arr, PG_CODES[1][1]);
        else if (cl.includes("pemerintah")) found = findByCode(arr, PG_CODES[2][1]);
        else if (cl.includes("pmtb") || cl.includes("modal tetap")) found = findByCode(arr, PG_CODES[3][1]);
        else if (cl.includes("ekspor")) found = findByCode(arr, PG_CODES[5][1]);
        else if (cl.includes("impor")) found = findByCode(arr, PG_CODES[6][1]);
      } else {
        if (cl.includes("pertanian")) found = findByCode(arr, LU_CODES[0][1]);
        else if (cl.includes("pertambangan")) found = findByCode(arr, LU_CODES[1][1]);
        else if (cl.includes("industri")) found = findByCode(arr, LU_CODES[2][1]);
        else if (cl.includes("konstruksi")) found = findByCode(arr, LU_CODES[5][1]);
        else if (cl.includes("perdagangan")) found = findByCode(arr, LU_CODES[6][1]);
        else if (cl.includes("transportasi")) found = findByCode(arr, LU_CODES[7][1]);
        else if (cl.includes("akomodasi")) found = findByCode(arr, LU_CODES[8][1]);
        else if (cl.includes("jasa perusahaan")) found = findByCode(arr, LU_CODES[12][1]);
        else if (cl.includes("jasa lainnya")) found = findByCode(arr, LU_CODES[16][1]);
      }
      return found && found[metric] != null ? Number(found[metric]).toFixed(2) : null;
    };

    for (const path of chartFiles) {
      let xml = await zip.file(path).async("string");
      const lower = xml.toLowerCase();

      // 1. Ganti label legenda 3 periode secara single-pass (anti saling timpa)
      xml = xml.replace(
        /Triw(?:ulan)?\s+(III|II|I|IV)\s*-\s*(20\d{2})/gi,
        (match, q, y) => {
          if (q.toUpperCase() === "II" && y === "2025") return lblYoy;
          if (q.toUpperCase() === "I" && y === "2026") return lblQoq;
          if (q.toUpperCase() === "II" && y === "2026") return lblNow;
          return match;
        }
      );

      // 2. Deteksi jenis grafik (LU vs Pengeluaran) & metrik (qoq/yoy/ctc)
      const isLuChart = lower.includes("pertanian") && lower.includes("industri pengolahan");
      const isPgChart = lower.includes("rumah tangga") && lower.includes("impor luar negeri");
      if (!isLuChart && !isPgChart) {
        zip.file(path, xml);
        continue;
      }

      // Gunakan petunjuk dari nama file / isi judul atau deteksi seri
      let metric = "yoy";
      if (lower.includes("q-to-q") || lower.includes("qtoq")) metric = "qoq";
      else if (lower.includes("c-to-c") || lower.includes("ctoc")) metric = "ctc";
      else if (lower.includes("y-on-y") || lower.includes("yony")) metric = "yoy";
      else {
        // Fallback berdasarkan urutan chart di BRS standar: chart1/4=qoq, chart2/5=yoy, chart3/6=ctc
        const numMatch = path.match(/chart(\d+)\.xml$/);
        const cNum = numMatch ? Number(numMatch[1]) : 0;
        if (cNum === 1 || cNum === 4) metric = "qoq";
        else if (cNum === 2 || cNum === 5) metric = "yoy";
        else if (cNum === 3 || cNum === 6) metric = "ctc";
      }

      let serIdx = 0;
      xml = xml.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, (serBlock) => {
        const dataObj = periodList[serIdx] || null;
        serIdx++;
        if (!dataObj) return serBlock;

        const catBlock = serBlock.match(/<c:cat>[\s\S]*?<\/c:cat>/);
        const valBlock = serBlock.match(/<c:val>[\s\S]*?<\/c:val>/);
        if (!catBlock || !valBlock) return serBlock;

        const cats = [...catBlock[0].matchAll(/<c:v>([^<]+)<\/c:v>/g)].map((m) =>
          m[1].trim()
        );
        let idx = 0;
        const newValBlock = valBlock[0].replace(/<c:v>[^<]+<\/c:v>/g, (orig) => {
          const catName = cats[idx++] || "";
          const newVal = getValByCat(dataObj, catName, metric, isPgChart);
          return newVal != null ? `<c:v>${newVal}</c:v>` : orig;
        });
        return serBlock.replace(valBlock[0], newValBlock);
      });

      zip.file(path, xml);
    }
  }

  async function fetchPeriodData(year, quarter) {
    const key = `${year}_${quarter.replaceAll(" ", "_")}`;
    const res = await fetch(`./data/provinsi_${key}.json`);
    return res.ok ? await res.json() : null;
  }

  async function generateBrsDocx() {
    const statusEl = document.getElementById("brs-status") || document.getElementById("ppt-status");
    const btn = document.getElementById("brs-generate-btn");

    if (typeof JSZip === "undefined") {
      if (statusEl) statusEl.textContent = "❌ Pustaka JSZip belum termuat.";
      return;
    }

    const year = Number(
      document.getElementById("brs-year-select")?.value ||
        document.getElementById("ppt-year-select")?.value
    );
    const quarter =
      document.getElementById("brs-quarter-select")?.value ||
      document.getElementById("ppt-quarter-select")?.value;
    const noBrs = document.getElementById("brs-no-input")?.value?.trim() || "No. --/--/14/Th. XXVII";
    const tglRilis =
      document.getElementById("brs-date-input")?.value?.trim() ||
      document.getElementById("ppt-release-no")?.value?.trim() ||
      `${qlabelShort(quarter)} ${year}`;

    try {
      if (btn) btn.disabled = true;
      if (statusEl) statusEl.textContent = "⏳ Memuat data PDRB & template BRS (.docx)...";

      const qNum = qToNum(quarter);
      const qPrevNum = qNum === 1 ? 4 : qNum - 1;
      const yPrevQ = qNum === 1 ? year - 1 : year;
      const qPrevName = {
        1: "Triwulan I",
        2: "Triwulan II",
        3: "Triwulan III",
        4: "Triwulan IV",
      }[qPrevNum];

      const [dNow, dQoq, dYoy, tplRes, nmRes] = await Promise.all([
        fetchPeriodData(year, quarter),
        fetchPeriodData(yPrevQ, qPrevName),
        fetchPeriodData(year - 1, quarter),
        fetch(TEMPLATE_PATH),
        fetch("./data/nonmigas.json")
          .then((r) => (r.ok ? r.json() : {}))
          .catch(() => ({})),
      ]);

      if (!dNow) throw new Error(`Data periode ${qlabelShort(quarter)} ${year} tidak ditemukan.`);
      if (!tplRes.ok) throw new Error(`Template tidak ditemukan di ${TEMPLATE_PATH}.`);

      const nmNow = nmRes[`${year}Q${qNum}`] || {};
      const nmQoq = nmRes[`${yPrevQ}Q${qPrevNum}`] || {};
      const nmYoy = nmRes[`${year - 1}Q${qNum}`] || {};

      const k = dNow.kpi || {};
      const kQoq = dQoq?.kpi || {};
      const kYoy = dYoy?.kpi || {};

      const periodeKum =
        qNum === 1
          ? `Triwulan I-${year}`
          : qNum === 2
          ? `Semester I-${year}`
          : qNum === 3
          ? `Kumulatif s.d. Triwulan III-${year}`
          : `Tahun ${year}`;
      const thnLaluKum =
        qNum === 1
          ? `Triwulan I-${year - 1}`
          : qNum === 2
          ? `Semester I-${year - 1}`
          : qNum === 3
          ? `Kumulatif s.d. Triwulan III-${year - 1}`
          : `Tahun ${year - 1}`;

      const replacements = [
        ["{{NO_BRS}}", noBrs],
        ["{{TGL_RILIS}}", tglRilis],
        ["{{JUDUL_PERIODE}}", `${quarter}-${year}`],
        ["{{PERIODE_KUMULATIF}}", periodeKum],
        ["{{PERIODE_LALU}}", `${qPrevName}-${yPrevQ}`],
        ["{{PERIODE_THN_LALU}}", `${quarter}-${year - 1}`],
        ["{{THN_LALU_KUMULATIF}}", thnLaluKum],
        ["{{PDRB_QOQ}}", fmtID(k.qoq, 2)],
        ["{{PDRB_YOY}}", fmtID(k.yoy, 2)],
        ["{{PDRB_CTC}}", fmtID(k.ctc, 2)],
        ["{{PDRB_ADHB}}", toTriliun(k.adhb)],
        ["{{PDRB_ADHK}}", toTriliun(k.adhk)],
        ["{{NONMIGAS_YOY}}", nmNow.yoy_nonmigas != null ? fmtID(nmNow.yoy_nonmigas, 2) : "-"],
        ["{{NONMIGAS_YOY_LALU}}", nmYoy.yoy_nonmigas != null ? fmtID(nmYoy.yoy_nonmigas, 2) : "-"],

        // Total & Nonmigas
        ["{{LU_ADHB_T1_TOTAL}}", toTriliun(kYoy.adhb)],
        ["{{LU_ADHB_T2_TOTAL}}", toTriliun(kQoq.adhb)],
        ["{{LU_ADHB_T3_TOTAL}}", toTriliun(k.adhb)],
        ["{{LU_ADHK_T1_TOTAL}}", toTriliun(kYoy.adhk)],
        ["{{LU_ADHK_T2_TOTAL}}", toTriliun(kQoq.adhk)],
        ["{{LU_ADHK_T3_TOTAL}}", toTriliun(k.adhk)],
        ["{{LU_QOQ_TOTAL}}", fmtID(k.qoq, 2)],
        ["{{LU_YOY_TOTAL}}", fmtID(k.yoy, 2)],
        ["{{LU_CTC_TOTAL}}", fmtID(k.ctc, 2)],
        ["{{LU_SOG_TOTAL}}", fmtID(k.yoy, 2)],
        ["{{LU_DIST_T1_TOTAL}}", "100,00"],
        ["{{LU_DIST_T2_TOTAL}}", "100,00"],
        ["{{LU_DIST_T3_TOTAL}}", "100,00"],

        ["{{LU_ADHB_T1_NONMIGAS}}", nmYoy.adhb_nonmigas != null ? toTriliun(nmYoy.adhb_nonmigas) : "-"],
        ["{{LU_ADHB_T2_NONMIGAS}}", nmQoq.adhb_nonmigas != null ? toTriliun(nmQoq.adhb_nonmigas) : "-"],
        ["{{LU_ADHB_T3_NONMIGAS}}", nmNow.adhb_nonmigas != null ? toTriliun(nmNow.adhb_nonmigas) : "-"],
        ["{{LU_ADHK_T1_NONMIGAS}}", nmYoy.adhk_nonmigas != null ? toTriliun(nmYoy.adhk_nonmigas) : "-"],
        ["{{LU_ADHK_T2_NONMIGAS}}", nmQoq.adhk_nonmigas != null ? toTriliun(nmQoq.adhk_nonmigas) : "-"],
        ["{{LU_ADHK_T3_NONMIGAS}}", nmNow.adhk_nonmigas != null ? toTriliun(nmNow.adhk_nonmigas) : "-"],
        ["{{LU_QOQ_NONMIGAS}}", nmNow.qoq_nonmigas != null ? fmtID(nmNow.qoq_nonmigas, 2) : "-"],
        ["{{LU_YOY_NONMIGAS}}", nmNow.yoy_nonmigas != null ? fmtID(nmNow.yoy_nonmigas, 2) : "-"],
        ["{{LU_CTC_NONMIGAS}}", nmNow.ctc_nonmigas != null ? fmtID(nmNow.ctc_nonmigas, 2) : "-"],

        ["{{PG_ADHB_T1_TOTAL}}", toTriliun(kYoy.adhb)],
        ["{{PG_ADHB_T2_TOTAL}}", toTriliun(kQoq.adhb)],
        ["{{PG_ADHB_T3_TOTAL}}", toTriliun(k.adhb)],
        ["{{PG_ADHK_T1_TOTAL}}", toTriliun(kYoy.adhk)],
        ["{{PG_ADHK_T2_TOTAL}}", toTriliun(kQoq.adhk)],
        ["{{PG_ADHK_T3_TOTAL}}", toTriliun(k.adhk)],
        ["{{PG_QOQ_TOTAL}}", fmtID(k.qoq, 2)],
        ["{{PG_YOY_TOTAL}}", fmtID(k.yoy, 2)],
        ["{{PG_CTC_TOTAL}}", fmtID(k.ctc, 2)],
        ["{{PG_SOG_TOTAL}}", fmtID(k.yoy, 2)],
        ["{{PG_DIST_T1_TOTAL}}", "100,00"],
        ["{{PG_DIST_T2_TOTAL}}", "100,00"],
        ["{{PG_DIST_T3_TOTAL}}", "100,00"],
      ];

      // Top 1 & Top 1-3 Lapangan Usaha (qoq, yoy, ctc) + Top 5 Distribusi
      const luNow = Array.isArray(dNow.sectors) ? dNow.sectors : [];
      if (luNow.length >= 3) {
        const sQ = [...luNow].sort((a, b) => (b.qoq ?? -999) - (a.qoq ?? -999));
        const sY = [...luNow].sort((a, b) => (b.yoy ?? -999) - (a.yoy ?? -999));
        const sC = [...luNow].sort((a, b) => (b.ctc ?? -999) - (a.ctc ?? -999));

        replacements.push(["{{LU_TOP_QOQ_NAMA}}", cleanLuName(sQ[0].lapangan_usaha)]);
        replacements.push(["{{LU_TOP_QOQ_VAL}}", fmtID(sQ[0].qoq, 2)]);
        replacements.push(["{{LU_TOP_YOY_NAMA}}", cleanLuName(sY[0].lapangan_usaha)]);
        replacements.push(["{{LU_TOP_YOY_VAL}}", fmtID(sY[0].yoy, 2)]);
        replacements.push(["{{LU_TOP_CTC_NAMA}}", cleanLuName(sC[0].lapangan_usaha)]);
        replacements.push(["{{LU_TOP_CTC_VAL}}", fmtID(sC[0].ctc, 2)]);

        for (let i = 0; i < 3; i++) {
          replacements.push([`{{LU_TOP${i + 1}_QOQ_NAMA}}`, cleanLuName(sQ[i].lapangan_usaha)]);
          replacements.push([`{{LU_TOP${i + 1}_QOQ_VAL}}`, fmtID(sQ[i].qoq, 2)]);
          replacements.push([`{{LU_TOP${i + 1}_YOY_NAMA}}`, cleanLuName(sY[i].lapangan_usaha)]);
          replacements.push([`{{LU_TOP${i + 1}_YOY_VAL}}`, fmtID(sY[i].yoy, 2)]);
          replacements.push([`{{LU_TOP${i + 1}_CTC_NAMA}}`, cleanLuName(sC[i].lapangan_usaha)]);
          replacements.push([`{{LU_TOP${i + 1}_CTC_VAL}}`, fmtID(sC[i].ctc, 2)]);
        }

        // Jumlah distribusi 5 lapangan usaha dominan (A, B, C, F, G)
        const top5Sum = ["A", "B", "C", "F", "G"].reduce((acc, code) => {
          const matcher = LU_CODES.find((x) => x[0] === code)[1];
          const found = findByCode(luNow, matcher);
          return acc + (Number(found?.distribusi) || 0);
        }, 0);
        replacements.push(["{{LU_TOP5_DIST_SUM}}", fmtID(top5Sum, 2)]);
      }

      // Top Komponen Pengeluaran
      const pgNow = Array.isArray(dNow.pengeluaran?.sectors) ? dNow.pengeluaran.sectors : [];
      if (pgNow.length >= 3) {
        const sQ = [...pgNow].sort((a, b) => (b.qoq ?? -999) - (a.qoq ?? -999));
        const sY = [...pgNow].sort((a, b) => (b.yoy ?? -999) - (a.yoy ?? -999));
        const sC = [...pgNow].sort((a, b) => (b.ctc ?? -999) - (a.ctc ?? -999));
        replacements.push(["{{PG_TOP_QOQ_NAMA}}", cleanPgName(sQ[0].lapangan_usaha)]);
        replacements.push(["{{PG_TOP_QOQ_VAL}}", fmtID(sQ[0].qoq, 2)]);
        replacements.push(["{{PG_TOP_YOY_NAMA}}", cleanPgName(sY[0].lapangan_usaha)]);
        replacements.push(["{{PG_TOP_YOY_VAL}}", fmtID(sY[0].yoy, 2)]);
        replacements.push(["{{PG_TOP_CTC_NAMA}}", cleanPgName(sC[0].lapangan_usaha)]);
        replacements.push(["{{PG_TOP_CTC_VAL}}", fmtID(sC[0].ctc, 2)]);
      }

      // Tabel 1, 2, 3 (17 Lapangan Usaha)
      const sogLu = Array.isArray(dNow.sog?.["Y-on-Y"]) ? dNow.sog["Y-on-Y"] : [];
      for (const [code, match] of LU_CODES) {
        const rYoy = findByCode(dYoy?.sectors, match) || {};
        const rQoq = findByCode(dQoq?.sectors, match) || {};
        const rNow = findByCode(luNow, match) || {};
        const rSog = findByCode(sogLu, match) || {};

        replacements.push([`{{LU_ADHB_T1_${code}}}`, toTriliun(rYoy.adhb)]);
        replacements.push([`{{LU_ADHB_T2_${code}}}`, toTriliun(rQoq.adhb)]);
        replacements.push([`{{LU_ADHB_T3_${code}}}`, toTriliun(rNow.adhb)]);
        replacements.push([`{{LU_ADHK_T1_${code}}}`, toTriliun(rYoy.adhk)]);
        replacements.push([`{{LU_ADHK_T2_${code}}}`, toTriliun(rQoq.adhk)]);
        replacements.push([`{{LU_ADHK_T3_${code}}}`, toTriliun(rNow.adhk)]);
        replacements.push([`{{LU_QOQ_${code}}}`, fmtID(rNow.qoq, 2)]);
        replacements.push([`{{LU_YOY_${code}}}`, fmtID(rNow.yoy, 2)]);
        replacements.push([`{{LU_CTC_${code}}}`, fmtID(rNow.ctc, 2)]);
        replacements.push([`{{LU_SOG_${code}}}`, fmtID(rSog.source_growth, 2)]);
        replacements.push([`{{LU_DIST_T1_${code}}}`, fmtID(rYoy.distribusi, 2)]);
        replacements.push([`{{LU_DIST_T2_${code}}}`, fmtID(rQoq.distribusi, 2)]);
        replacements.push([`{{LU_DIST_T3_${code}}}`, fmtID(rNow.distribusi, 2)]);
      }

      // Tabel 4, 5, 6 (8 Komponen Pengeluaran)
      const sogPg = Array.isArray(dNow.pengeluaran?.sog?.["Y-on-Y"])
        ? dNow.pengeluaran.sog["Y-on-Y"]
        : [];
      for (const [code, match] of PG_CODES) {
        const rYoy = findByCode(dYoy?.pengeluaran?.sectors, match) || {};
        const rQoq = findByCode(dQoq?.pengeluaran?.sectors, match) || {};
        const rNow = findByCode(pgNow, match) || {};
        const rSog = findByCode(sogPg, match) || {};

        replacements.push([`{{PG_ADHB_T1_${code}}}`, toTriliun(rYoy.adhb)]);
        replacements.push([`{{PG_ADHB_T2_${code}}}`, toTriliun(rQoq.adhb)]);
        replacements.push([`{{PG_ADHB_T3_${code}}}`, toTriliun(rNow.adhb)]);
        replacements.push([`{{PG_ADHK_T1_${code}}}`, toTriliun(rYoy.adhk)]);
        replacements.push([`{{PG_ADHK_T2_${code}}}`, toTriliun(rQoq.adhk)]);
        replacements.push([`{{PG_ADHK_T3_${code}}}`, toTriliun(rNow.adhk)]);
        replacements.push([`{{PG_QOQ_${code}}}`, rNow.qoq != null ? fmtID(rNow.qoq, 2) : "–"]);
        replacements.push([`{{PG_YOY_${code}}}`, rNow.yoy != null ? fmtID(rNow.yoy, 2) : "–"]);
        replacements.push([`{{PG_CTC_${code}}}`, rNow.ctc != null ? fmtID(rNow.ctc, 2) : "–"]);
        replacements.push([`{{PG_SOG_${code}}}`, rSog.source_growth != null ? fmtID(rSog.source_growth, 2) : "–"]);
        replacements.push([`{{PG_DIST_T1_${code}}}`, fmtID(rYoy.distribusi, 2)]);
        replacements.push([`{{PG_DIST_T2_${code}}}`, fmtID(rQoq.distribusi, 2)]);
        replacements.push([`{{PG_DIST_T3_${code}}}`, fmtID(rNow.distribusi, 2)]);
      }

      if (statusEl) statusEl.textContent = "⏳ Menyuntikkan data ke dokumen & grafik BRS...";
      const zip = await JSZip.loadAsync(await tplRes.arrayBuffer());

      // 1. Ganti placeholder di document.xml, header, dan footer
      const targetFiles = Object.keys(zip.files).filter((p) =>
        /^word\/(document|header\d+|footer\d+)\.xml$/.test(p)
      );
      for (const path of targetFiles) {
        const xml = await zip.file(path).async("string");
        zip.file(path, replaceAllInXml(xml, replacements));
      }

      // 2. Perbarui grafik batang Gambar 1–6 (word/charts/chart*.xml)
      await updateBrsChartsInZip(zip, dYoy, dQoq, dNow, quarter, qPrevName, year, yPrevQ);

      const blob = await zip.generateAsync({
        type: "blob",
        mimeType:
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      });

      const outName = `BRS_PDRB_Riau_${year}_${qlabelShort(quarter).replaceAll(" ", "_")}.docx`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = outName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      if (statusEl) statusEl.textContent = `✅ Berhasil mengunduh ${outName}!`;
    } catch (err) {
      if (statusEl) statusEl.textContent = `❌ Gagal: ${err.message}`;
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function initBrsGenerator() {
    const btn = document.getElementById("brs-generate-btn");
    if (btn) btn.addEventListener("click", generateBrsDocx);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initBrsGenerator);
  } else {
    initBrsGenerator();
  }
})();
