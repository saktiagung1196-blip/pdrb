/**
 * Generator Bahan Tayang BRS (.pptx) — Mode Placeholder Injection v6 (JSZip)
 * Bekerja dengan template: docs/template/brs_template.pptx
 */
(function () {
  "use strict";

  const TEMPLATE_PATH = "./template/brs_template.pptx";

  const qlabelShort = (q) =>
    ({
      "Triwulan I": "TW I",
      "Triwulan II": "TW II",
      "Triwulan III": "TW III",
      "Triwulan IV": "TW IV",
    }[q] || q);

  const qToNum = (q) =>
    ({
      "Triwulan I": 1,
      "Triwulan II": 2,
      "Triwulan III": 3,
      "Triwulan IV": 4,
    }[q] || 1);

  const numToRoman = (n) => ({ 1: "I", 2: "II", 3: "III", 4: "IV" }[n] || "I");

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

  function replaceAllInXml(xml, replacements) {
    let out = xml;
    const sorted = [...replacements].sort((a, b) => b[0].length - a[0].length);
    for (const [find, replaceWith] of sorted) {
      if (!find || replaceWith == null) continue;
      const escapedFind = find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out = out.replace(new RegExp(escapedFind, "g"), escapeXml(replaceWith));
    }
    return out;
  }

  // Potong titik grafik garis Slide 8 (hapus periode setelah tahun/triwulan terpilih)
// Potong titik grafik garis tren Slide 8, 10, 13 (mendukung multi-level axis Q1-Q4 & Tahun)
  function trimTimeSeriesChart(xml, targetYear, targetQNum) {
    // 1. Cek multi-level category (<c:multiLvlStrCache>) — seperti di Slide 8
    const lvlMatches = [...xml.matchAll(/<c:lvl>([\s\S]*?)<\/c:lvl>/g)];
    if (lvlMatches.length >= 2) {
      // lvl[0] = Q1, Q2, Q3, Q4 ; lvl[1] = 2022, 2023, ..., 2026
      const qPts = [
        ...lvlMatches[0][1].matchAll(
          /<c:pt idx="(\d+)">[\s\S]*?<c:v>([^<]+)<\/c:v>[\s\S]*?<\/c:pt>/g
        ),
      ].map((m) => ({ idx: Number(m[1]), val: m[2].trim() }));

      const yPts = [
        ...lvlMatches[1][1].matchAll(
          /<c:pt idx="(\d+)">[\s\S]*?<c:v>([^<]+)<\/c:v>[\s\S]*?<\/c:pt>/g
        ),
      ].map((m) => ({ idx: Number(m[1]), val: m[2].trim() }));

      if (qPts.length >= 4 && yPts.length >= 1) {
        let keepCount = qPts.length;
        let currentYear = null;
        for (let i = 0; i < qPts.length; i++) {
          const yFound = yPts.find((p) => p.idx === qPts[i].idx);
          if (yFound && /20\d{2}/.test(yFound.val)) {
            currentYear = Number(yFound.val.match(/20\d{2}/)[0]);
          }
          const qm = qPts[i].val.match(/Q([1-4])/i);
          if (currentYear && qm) {
            const qn = Number(qm[1]);
            if (
              currentYear > targetYear ||
              (currentYear === targetYear && qn > targetQNum)
            ) {
              keepCount = i;
              break;
            }
          }
        }

        if (keepCount < qPts.length && keepCount >= 1) {
          const filterPts = (block) => {
            let out = block.replace(
              /<c:ptCount val="\d+"\s*\/>/g,
              `<c:ptCount val="${keepCount}"/>`
            );
            out = out.replace(
              /<c:pt idx="(\d+)">[\s\S]*?<\/c:pt>/g,
              (full, idx) => (Number(idx) < keepCount ? full : "")
            );
            return out;
          };

          let updated = xml.replace(/<c:multiLvlStrCache>[\s\S]*?<\/c:multiLvlStrCache>/g, (b) => {
            let out = b.replace(
              /<c:ptCount val="\d+"\s*\/>/g,
              `<c:ptCount val="${keepCount}"/>`
            );
            out = out.replace(/<c:lvl>[\s\S]*?<\/c:lvl>/g, (lvl) =>
              lvl.replace(/<c:pt idx="(\d+)">[\s\S]*?<\/c:pt>/g, (full, idx) =>
                Number(idx) < keepCount ? full : ""
              )
            );
            return out;
          });
// Pastikan SEMUA blok <c:val> dan <c:numCache> ikut terpotong ke keepCount
          const filterValBlock = (block) => {
            let out = block.replace(
              /<c:ptCount\s+val="\d+"\s*\/?>/g,
              `<c:ptCount val="${keepCount}"/>`
            );
            out = out.replace(
              /<c:pt\s+idx="(\d+)"[^>]*>[\s\S]*?<\/c:pt>/g,
              (full, idx) => (Number(idx) < keepCount ? full : "")
            );
            return out;
          };

          updated = updated.replace(/<c:val>[\s\S]*?<\/c:val>/g, filterValBlock);
          updated = updated.replace(/<c:numCache>[\s\S]*?<\/c:numCache>/g, filterValBlock);
          return updated;
        }
      }
    }

    // 2. Fallback untuk grafik kategori 1 level biasa
    const catMatch = xml.match(/<c:cat>[\s\S]*?<\/c:cat>/);
    if (!catMatch) return xml;
    const pts = [
      ...catMatch[0].matchAll(
        /<c:pt idx="(\d+)">[\s\S]*?<c:v>([^<]+)<\/c:v>[\s\S]*?<\/c:pt>/g
      ),
    ];
    if (pts.length < 4) return xml;
    const hasQ = pts.some((m) => /Q[1-4]/i.test(m[2]));
    const hasYear = pts.some((m) => /20\d{2}/.test(m[2]));
    if (!hasQ || !hasYear) return xml;

    let keepCount = pts.length;
    let currentYear = null;
    for (let i = 0; i < pts.length; i++) {
      const text = pts[i][2].trim();
      const ym = text.match(/(20\d{2})/);
      if (ym) currentYear = Number(ym[1]);
      const qm = text.match(/Q([1-4])/i);
      if (currentYear && qm) {
        const qn = Number(qm[1]);
        if (
          currentYear > targetYear ||
          (currentYear === targetYear && qn > targetQNum)
        ) {
          keepCount = i;
          break;
        }
      }
    }

    if (keepCount >= pts.length || keepCount < 1) return xml;

    const filterCache = (block) => {
      let out = block.replace(
        /<c:ptCount val="\d+"\s*\/>/g,
        `<c:ptCount val="${keepCount}"/>`
      );
      out = out.replace(/<c:pt idx="(\d+)">[\s\S]*?<\/c:pt>/g, (full, idx) =>
        Number(idx) < keepCount ? full : ""
      );
      return out;
    };

    let updated = xml.replace(/<c:cat>[\s\S]*?<\/c:cat>/g, (b) =>
      filterCache(b)
    );
    updated = updated.replace(/<c:val>[\s\S]*?<\/c:val>/g, (b) =>
      filterCache(b)
    );
    return updated;
  }

  // Perbarui semua grafik (Slide 8, 9, 11, 12, 14)
  async function updateChartsInZip(
    zip,
    d,
    dQoq,
    dYoy,
    targetYear,
    targetQNum,
    quarter,
    qPrevName,
    yPrevQ
  ) {
    const setPt = (serBlock, idx, val) =>
      serBlock.replace(
        new RegExp(
          `(<c:val>[\\s\\S]*?<c:pt idx="${idx}">[\\s\\S]*?<c:v>)[^<]+(<\\/c:v>)`
        ),
        `$1${val}$2`
      );

    const update3Labels = (xml, lbl0, lbl1, lbl2) =>
      xml
        .replace(
          /(<c:cat>[\s\S]*?<c:pt idx="0">[\s\S]*?<c:v>)[^<]+(<\/c:v>)/g,
          `$1${lbl0}$2`
        )
        .replace(
          /(<c:cat>[\s\S]*?<c:pt idx="1">[\s\S]*?<c:v>)[^<]+(<\/c:v>)/g,
          `$1${lbl1}$2`
        )
        .replace(
          /(<c:cat>[\s\S]*?<c:pt idx="2">[\s\S]*?<c:v>)[^<]+(<\/c:v>)/g,
          `$1${lbl2}$2`
        );

    const buildSogLuMap = (dataObj) => {
      const arr = Array.isArray(dataObj?.sog?.["Y-on-Y"])
        ? dataObj.sog["Y-on-Y"]
        : [];
      if (!arr.length) return null;
      const m = {};
      let lainnya = 0;
      for (const item of arr) {
        const nm = String(item.lapangan_usaha || "").toLowerCase();
        const val = Number(item.source_growth || 0);
        if (nm.includes("pertanian")) m["pertanian"] = val;
        else if (nm.includes("pertambangan")) m["pertambangan"] = val;
        else if (nm.includes("industri pengolahan"))
          m["industri pengolahan"] = val;
        else if (nm.includes("konstruksi")) m["konstruksi"] = val;
        else if (nm.includes("perdagangan")) m["perdagangan"] = val;
        else lainnya += val;
      }
      m["lainnya"] = lainnya;
      return m;
    };

    const buildSogPengMap = (dataObj) => {
      const arr = Array.isArray(dataObj?.pengeluaran?.sog?.["Y-on-Y"])
        ? dataObj.pengeluaran.sog["Y-on-Y"]
        : [];
      if (!arr.length) return null;
      const m = {};
      let lainnya = 0;
      for (const item of arr) {
        const nm = String(item.lapangan_usaha || "").toLowerCase();
        const val = Number(item.source_growth || 0);
        if (nm.includes("rumah tangga")) m["rumahtangga"] = val;
        else if (nm.includes("pemerintah")) m["pemerintah"] = val;
        else if (
          nm.includes("pembentukan modal tetap bruto") ||
          nm.includes("pmtb")
        )
          m["pmtb"] = val;
        else if (nm.includes("ekspor luar negeri")) m["ekspor"] = val;
        else lainnya += val;
      }
      m["lainnya"] = lainnya;
      return m;
    };

    const lblYoy = `${quarter} ${targetYear - 1}`;
    const lblQoq = `${qPrevName} ${yPrevQ}`;
    const lblNow = `${quarter} ${targetYear}`;

    const chartFiles = Object.keys(zip.files).filter((p) =>
      /^ppt\/charts\/chart\d+\.xml$/.test(p)
    );

    const sectorMap = Array.isArray(d.sectors)
      ? d.sectors.map((s) => ({
          name: s.lapangan_usaha.toLowerCase(),
          dist: s.distribusi != null ? Number(s.distribusi.toFixed(2)) : 0,
          yoy: s.yoy != null ? Number(s.yoy.toFixed(2)) : 0,
        }))
      : [];

    const pengSectors = Array.isArray(d.pengeluaran?.sectors)
      ? d.pengeluaran.sectors.map((p) => ({
          name: String(p.lapangan_usaha || "")
            .replace(/^\d+\.\s*/, "")
            .replace(/\s*\(-\)\s*$/, "")
            .replace(/^Pengeluaran\s+/i, "")
            .trim()
            .toLowerCase(),
          dist:
            p.distribusi != null
              ? Number(Math.abs(p.distribusi).toFixed(2))
              : 0,
          yoy: p.yoy != null ? Number(p.yoy.toFixed(2)) : 0,
        }))
      : [];

    for (const path of chartFiles) {
      let xml = await zip.file(path).async("string");

      // 1. Potong titik grafik garis tren (Slide 8)
      xml = trimTimeSeriesChart(xml, targetYear, targetQNum);

      // 2. Perbarui grafik batang 17 Lapangan Usaha (Slide 9)
      if (
        sectorMap.length > 0 &&
        xml.includes("Industri Pengolahan") &&
        xml.includes("Pertanian")
      ) {
        const lower = xml.toLowerCase();
        const isDist = lower.includes("distribusi");
        const isGrowth =
          lower.includes("pertumbuhan") || lower.includes("y-on-y");
        if (isDist || isGrowth) {
          const valBlockMatch = xml.match(/<c:val>[\s\S]*?<\/c:val>/);
          const catBlockMatch = xml.match(/<c:cat>[\s\S]*?<\/c:cat>/);
          if (valBlockMatch && catBlockMatch) {
            const cats = [
              ...catBlockMatch[0].matchAll(/<c:v>([^<]+)<\/c:v>/g),
            ].map((m) => m[1].trim().toLowerCase());
            let idx = 0;
            const newValBlock = valBlockMatch[0].replace(
              /<c:v>[^<]+<\/c:v>/g,
              (original) => {
                const catName = cats[idx++] || "";
                const found = sectorMap.find(
                  (s) =>
                    s.name.includes(catName) ||
                    catName.includes(s.name.split(",")[0])
                );
                if (!found) return original;
                return `<c:v>${isDist ? found.dist : found.yoy}</c:v>`;
              }
            );
            xml = xml.replace(valBlockMatch[0], newValBlock);
          }
        }
      }

      // 3. Perbarui grafik batang Pengeluaran (Slide 12)
      if (
        pengSectors.length > 0 &&
        xml.includes("Ekspor Luar Negeri") &&
        (xml.includes("Konsumsi Rumah Tangga") || xml.includes("PMTB"))
      ) {
        const lower = xml.toLowerCase();
        const isDist = lower.includes("distribusi");
        const isGrowth =
          lower.includes("pertumbuhan") || lower.includes("y-on-y");
        if (isDist || isGrowth) {
          const valBlockMatch = xml.match(/<c:val>[\s\S]*?<\/c:val>/);
          const catBlockMatch = xml.match(/<c:cat>[\s\S]*?<\/c:cat>/);
          if (valBlockMatch && catBlockMatch) {
            const cats = [
              ...catBlockMatch[0].matchAll(/<c:v>([^<]+)<\/c:v>/g),
            ].map((m) => m[1].trim().toLowerCase());
            let idx = 0;
            const newValBlock = valBlockMatch[0].replace(
              /<c:v>[^<]+<\/c:v>/g,
              (original) => {
                const catName = cats[idx++] || "";
                const found = pengSectors.find((p) => {
                  if (catName === "pmtb")
                    return p.name.includes("pembentukan modal tetap bruto");
                  return p.name.includes(catName) || catName.includes(p.name);
                });
                if (!found) return original;
                return `<c:v>${isDist ? found.dist : found.yoy}</c:v>`;
              }
            );
            xml = xml.replace(valBlockMatch[0], newValBlock);
          }
        }
      }

      // 4. Perbarui grafik batang Sumber Pertumbuhan (SoG) Lapangan Usaha (Slide 11) — 3 batang
      if (
        xml.includes("Industri Pengolahan") &&
        xml.includes("Konstruksi") &&
        xml.includes("Lainnya") &&
        Array.isArray(d.sog?.["Y-on-Y"])
      ) {
        const maps = [
          buildSogLuMap(dYoy),
          buildSogLuMap(dQoq),
          buildSogLuMap(d),
        ];
        xml = update3Labels(xml, lblYoy, lblQoq, lblNow);
        xml = xml.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, (serBlock) => {
          const txMatch = serBlock.match(
            /<c:tx>[\s\S]*?<c:v>([^<]+)<\/c:v>[\s\S]*?<\/c:tx>/
          );
          if (!txMatch) return serBlock;
          const label = txMatch[1].trim().toLowerCase();
          let updated = serBlock;
          maps.forEach((mp, i) => {
            if (!mp) return;
            const key = Object.keys(mp).find((k) => label.includes(k));
            if (key) updated = setPt(updated, i, mp[key].toFixed(2));
          });
          return updated;
        });
      }

      // 5. Perbarui grafik batang Sumber Pertumbuhan (SoG) Pengeluaran (Slide 14) — 3 batang
      if (
        (xml.includes("Ekspor ke LN") || xml.includes("Ekspor Luar Negeri")) &&
        xml.includes("PMTB") &&
        xml.includes("Lainnya") &&
        Array.isArray(d.pengeluaran?.sog?.["Y-on-Y"])
      ) {
        const maps = [
          buildSogPengMap(dYoy),
          buildSogPengMap(dQoq),
          buildSogPengMap(d),
        ];
        xml = update3Labels(xml, lblYoy, lblQoq, lblNow);
        xml = xml.replace(/<c:ser>[\s\S]*?<\/c:ser>/g, (serBlock) => {
          const txMatch = serBlock.match(
            /<c:tx>[\s\S]*?<c:v>([^<]+)<\/c:v>[\s\S]*?<\/c:tx>/
          );
          if (!txMatch) return serBlock;
          const label = txMatch[1].trim().toLowerCase();
          let matchedKey = null;
          if (label.includes("rumah tangga") || label.includes("rumahtangga"))
            matchedKey = "rumahtangga";
          else if (label.includes("pemerintah")) matchedKey = "pemerintah";
          else if (label.includes("pmtb")) matchedKey = "pmtb";
          else if (label.includes("ekspor")) matchedKey = "ekspor";
          else if (label.includes("lainnya")) matchedKey = "lainnya";
          if (!matchedKey) return serBlock;
          let updated = serBlock;
          maps.forEach((mp, i) => {
            if (mp && mp[matchedKey] != null) {
              updated = setPt(updated, i, mp[matchedKey].toFixed(2));
            }
          });
          return updated;
        });
      }

// 6. Perbarui 3 label sumbu X grafik batang Slide 6 & Slide 7 (Dengan/Tanpa Migas)
// 6. Perbarui 3 label sumbu X grafik batang Slide 6 & Slide 7 (Dengan/Tanpa Migas)
// 6. Perbarui 3 label sumbu X grafik batang Slide 6 & Slide 7 (Dengan/Tanpa Migas)
      if (
        /Triwulan\s+III[\s\S]{0,20}2025/i.test(xml) &&
        /Triwulan\s+III[\s\S]{0,20}2026/i.test(xml)
      ) {
        xml = xml.replace(
          /Triwulan\s+(III|II)[\s\S]{0,15}(2025|2026)/gi,
          (match, q, y) => {
            if (q.toUpperCase() === "III" && y === "2025") return lblYoy;
            if (q.toUpperCase() === "II" && y === "2026") return lblQoq;
            if (q.toUpperCase() === "III" && y === "2026") return lblNow;
            return match;
          }
        );
      }

      zip.file(path, xml);
    }
  }

  async function initPptGenerator() {
    const yearSel = document.getElementById("ppt-year-select");
    const quarterSel = document.getElementById("ppt-quarter-select");
    if (!yearSel || !quarterSel) return;

    try {
      const meta = await fetch("./data/meta.json").then((r) => r.json());
      const years = [...new Set(meta.periods.map((p) => p.year))].sort(
        (a, b) => b - a
      );
      yearSel.innerHTML = years
        .map((y) => `<option value="${y}">${y}</option>`)
        .join("");
      yearSel.value = meta.latest.year;

      const updateQuarters = () => {
        const qs = meta.periods.filter((p) => p.year === +yearSel.value);
        quarterSel.innerHTML = qs
          .map(
            (p) =>
              `<option value="${p.quarter}">${qlabelShort(p.quarter)}</option>`
          )
          .join("");
        quarterSel.value = qs.at(-1)?.quarter || "Triwulan I";
      };

      yearSel.addEventListener("change", updateQuarters);
      updateQuarters();
    } catch (e) {
      const statusEl = document.getElementById("ppt-status");
      if (statusEl)
        statusEl.textContent = "❌ Gagal memuat daftar periode: " + e.message;
    }

    const genBtn = document.getElementById("ppt-generate-btn");
    if (genBtn) genBtn.addEventListener("click", generateFromTemplate);
  }

  async function fetchPeriodData(year, quarter) {
    const key = `${year}_${quarter.replaceAll(" ", "_")}`;
    const res = await fetch(`./data/provinsi_${key}.json`);
    return res.ok ? await res.json() : null;
  }

  async function generateFromTemplate() {
    const statusEl = document.getElementById("ppt-status");
    const btn = document.getElementById("ppt-generate-btn");

    if (typeof JSZip === "undefined") {
      if (statusEl) statusEl.textContent = "❌ Pustaka JSZip belum termuat.";
      return;
    }

    const year = Number(document.getElementById("ppt-year-select")?.value);
    const quarter = document.getElementById("ppt-quarter-select")?.value;
    const releaseNo =
      document.getElementById("ppt-release-no")?.value?.trim() || "";
    const presenter =
      document.getElementById("ppt-presenter")?.value?.trim() || "";

    try {
      if (btn) btn.disabled = true;
      if (statusEl)
        statusEl.textContent = "⏳ Memuat data PDRB & template BRS...";

      const qNum = qToNum(quarter);
      const qRom = numToRoman(qNum);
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

      const nmNow = nmRes[`${year}Q${qNum}`] || {};
      const nmQoq = nmRes[`${yPrevQ}Q${qPrevNum}`] || {};
      const nmYoy = nmRes[`${year - 1}Q${qNum}`] || {};

      if (!dNow)
        throw new Error(
          `Data periode ${qlabelShort(quarter)} ${year} tidak ditemukan.`
        );
      if (!tplRes.ok)
        throw new Error(`Template tidak ditemukan di ${TEMPLATE_PATH}.`);

      const k = dNow.kpi || {};
      const kQoq = dQoq?.kpi || {};
      const kYoy = dYoy?.kpi || {};

      const qUpper = `${quarter.toUpperCase()}-${year}`;
      const tglRilis = releaseNo || `${qlabelShort(quarter)} ${year}`;

      const replacements = [
        // Periode & Identitas
        ["{{PERIODE_UPPER}}", qUpper],
        ["{{PERIODE_FULL}}", `${quarter}-${year}`],
        ["{{Q_ROM}}", qRom],
        ["{{TAHUN}}", String(year)],
        ["{{THN_YOY}}", String(year - 1)],
        ["{{TGL_RILIS}}", tglRilis],
        ["{{LABEL_NOW}}", `${quarter} ${year}`],
        ["{{LABEL_QOQ}}", `${qPrevName} ${yPrevQ}`],
        ["{{LABEL_YOY}}", `${quarter} ${year - 1}`],
        ["TRIWULAN III - 2026", `${quarter.toUpperCase()} - ${year}`],

        // Slide 6 (Dengan Migas)
        ["{{YOY}}", fmtID(k.yoy, 2)],
        ["{{QOQ}}", fmtID(k.qoq, 2)],
        ["{{CTC}}", fmtID(k.ctc, 2)],
        ["{{ADHK_NOW}}", toTriliun(k.adhk)],
        ["{{ADHB_NOW}}", toTriliun(k.adhb)],
        ["{{ADHK_QOQ}}", toTriliun(kQoq.adhk)],
        ["{{ADHB_QOQ}}", toTriliun(kQoq.adhb)],
        ["{{ADHK_YOY}}", toTriliun(kYoy.adhk)],
        ["{{ADHB_YOY}}", toTriliun(kYoy.adhb)],

        // Slide 7 (Tanpa Migas — dari docs/data/nonmigas.json)
        [
          "{{YOY_NM}}",
          nmNow.yoy_nonmigas != null ? fmtID(nmNow.yoy_nonmigas, 2) : "-",
        ],
        [
          "{{QOQ_NM}}",
          nmNow.qoq_nonmigas != null ? fmtID(nmNow.qoq_nonmigas, 2) : "-",
        ],
        [
          "{{ADHK_NM_NOW}}",
          nmNow.adhk_nonmigas != null ? toTriliun(nmNow.adhk_nonmigas) : "-",
        ],
        [
          "{{ADHB_NM_NOW}}",
          nmNow.adhb_nonmigas != null ? toTriliun(nmNow.adhb_nonmigas) : "-",
        ],
        [
          "{{ADHK_NM_QOQ}}",
          nmQoq.adhk_nonmigas != null ? toTriliun(nmQoq.adhk_nonmigas) : "-",
        ],
        [
          "{{ADHB_NM_QOQ}}",
          nmQoq.adhb_nonmigas != null ? toTriliun(nmQoq.adhb_nonmigas) : "-",
        ],
        [
          "{{ADHK_NM_YOY}}",
          nmYoy.adhk_nonmigas != null ? toTriliun(nmYoy.adhk_nonmigas) : "-",
        ],
        [
          "{{ADHB_NM_YOY}}",
          nmYoy.adhb_nonmigas != null ? toTriliun(nmYoy.adhb_nonmigas) : "-",
        ],
      ];

      // Slide 9: Top 3 Lapangan Usaha
      if (Array.isArray(dNow.sectors) && dNow.sectors.length >= 3) {
        const topDist = [...dNow.sectors].sort(
          (a, b) => (b.distribusi || 0) - (a.distribusi || 0)
        );
        const topYoy = [...dNow.sectors].sort(
          (a, b) => (b.yoy || -999) - (a.yoy || -999)
        );
        for (let i = 0; i < 3; i++) {
          replacements.push([
            `{{TOP_DIST_${i + 1}_NAMA}}`,
            topDist[i].lapangan_usaha,
          ]);
          replacements.push([
            `{{TOP_DIST_${i + 1}_VAL}}`,
            fmtID(topDist[i].distribusi, 2),
          ]);
          replacements.push([
            `{{TOP_YOY_${i + 1}_NAMA}}`,
            topYoy[i].lapangan_usaha,
          ]);
          replacements.push([
            `{{TOP_YOY_${i + 1}_VAL}}`,
            fmtID(topYoy[i].yoy, 2),
          ]);
        }
      }

      // Slide 12: Top 3 Pengeluaran
      const peng = Array.isArray(dNow.pengeluaran?.sectors)
        ? dNow.pengeluaran.sectors
        : [];
      if (peng.length >= 3) {
        const cleanPengName = (raw) =>
          String(raw || "-")
            .replace(/^\d+\.\s*/, "")
            .replace(/\s*\(-\)\s*$/, "")
            .replace(/^Pengeluaran\s+/i, "")
            .trim();

        const topPDist = [...peng].sort(
          (a, b) => (b.distribusi ?? -999) - (a.distribusi ?? -999)
        );
        const topPYoy = [...peng].sort(
          (a, b) => (b.yoy ?? -999) - (a.yoy ?? -999)
        );

        for (let i = 0; i < 3; i++) {
          replacements.push([
            `{{TOP_PENG_DIST_${i + 1}_NAMA}}`,
            cleanPengName(topPDist[i].lapangan_usaha),
          ]);
          replacements.push([
            `{{TOP_PENG_DIST_${i + 1}_VAL}}`,
            fmtID(topPDist[i].distribusi, 2),
          ]);
          replacements.push([
            `{{TOP_PENG_YOY_${i + 1}_NAMA}}`,
            cleanPengName(topPYoy[i].lapangan_usaha),
          ]);
          replacements.push([
            `{{TOP_PENG_YOY_${i + 1}_VAL}}`,
            fmtID(topPYoy[i].yoy, 2),
          ]);
        }
      }

      // Slide 11: Sumber Pertumbuhan (SoG) Tertinggi Menurut Lapangan Usaha (y-on-y)
      const sogYoy = Array.isArray(dNow.sog?.["Y-on-Y"])
        ? dNow.sog["Y-on-Y"]
        : [];
      if (sogYoy.length > 0) {
        const topSog = [...sogYoy].sort(
          (a, b) => (b.source_growth ?? -999) - (a.source_growth ?? -999)
        )[0];
        const cleanSogName = String(topSog.lapangan_usaha || "-")
          .replace(/^[A-Z,\s]+\.\s*/, "")
          .trim();
        replacements.push(["{{SOG_TOP_NAMA}}", cleanSogName]);
        replacements.push(["{{SOG_TOP_VAL}}", fmtID(topSog.source_growth, 2)]);
        replacements.push(["1,82", fmtID(topSog.source_growth, 2)]);
      }

      // Slide 14: Sumber Pertumbuhan (SoG) Tertinggi Menurut Pengeluaran (y-on-y)
      const sogPengYoy = Array.isArray(dNow.pengeluaran?.sog?.["Y-on-Y"])
        ? dNow.pengeluaran.sog["Y-on-Y"]
        : [];
      if (sogPengYoy.length > 0) {
        const topSogPeng = [...sogPengYoy].sort(
          (a, b) => (b.source_growth ?? -999) - (a.source_growth ?? -999)
        )[0];
        const cleanSogPengName = String(topSogPeng.lapangan_usaha || "-")
          .replace(/^\d+\.\s*/, "")
          .replace(/\s*\(-\)\s*$/, "")
          .replace(/^Pengeluaran\s+/i, "")
          .trim();
        replacements.push(["{{SOG_PENG_TOP_NAMA}}", cleanSogPengName]);
        replacements.push([
          "{{SOG_PENG_TOP_VAL}}",
          fmtID(topSogPeng.source_growth, 2),
        ]);
        replacements.push(["3,22", fmtID(topSogPeng.source_growth, 2)]);
      }

      if (presenter) {
        replacements.push(["Dr. Asep Riyadi, S.Si, M.M.", presenter]);
      }

      if (statusEl)
        statusEl.textContent = "⏳ Menyuntikkan data ke slide & grafik...";
      const zip = await JSZip.loadAsync(await tplRes.arrayBuffer());

      const slideFiles = Object.keys(zip.files).filter((p) =>
        /^ppt\/slides\/slide\d+\.xml$/.test(p)
      );
      for (const path of slideFiles) {
        const xml = await zip.file(path).async("string");
        zip.file(path, replaceAllInXml(xml, replacements));
      }

      await updateChartsInZip(
        zip,
        dNow,
        dQoq,
        dYoy,
        year,
        qNum,
        quarter,
        qPrevName,
        yPrevQ
      );

      const chartFiles = Object.keys(zip.files).filter((p) =>
        /^ppt\/charts\/chart\d+\.xml$/.test(p)
      );
      for (const path of chartFiles) {
        const xml = await zip.file(path).async("string");
        zip.file(path, replaceAllInXml(xml, replacements));
      }

      const blob = await zip.generateAsync({
        type: "blob",
        mimeType:
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      });

      const outName = `Bahan_Tayang_PDRB_Riau_${year}_${qlabelShort(
        quarter
      ).replaceAll(" ", "_")}.pptx`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = outName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      if (statusEl)
        statusEl.textContent = `✅ Berhasil mengunduh ${outName}!`;
    } catch (err) {
      if (statusEl) statusEl.textContent = `❌ Gagal: ${err.message}`;
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initPptGenerator);
  } else {
    initPptGenerator();
  }
})();
