/**
 * Generator Bahan Tayang BRS (.pptx) — Mode Direct Replace (JSZip) v3
 * Mempertahankan 100% desain, logo, layout, font, dan warna dari template asli:
 * docs/template/brs_template.pptx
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

  const qlabelFull = (q) => q || "Triwulan III";

  const fmtID = (v, d = 2) =>
    v == null || !Number.isFinite(+v)
      ? "-"
      : (+v).toLocaleString("id-ID", {
          minimumFractionDigits: d,
          maximumFractionDigits: d,
        });

  const toTriliun = (v) =>
    v == null || !Number.isFinite(+v) ? null : fmtID(v / 1000000, 2);

  const escapeXml = (str) =>
    String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");

  // Ganti teks langsung di dalam XML (urut dari terpanjang agar tidak bentrok)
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

  // Perbarui angka grafik batang Distribusi (%) & Pertumbuhan (%) Lapangan Usaha di ppt/charts/chart*.xml
  async function updateChartsInZip(zip, d) {
    if (!Array.isArray(d.sectors) || d.sectors.length === 0) return;

    const sectorMap = d.sectors.map((s) => ({
      name: s.lapangan_usaha.toLowerCase(),
      dist: s.distribusi != null ? Number(s.distribusi.toFixed(2)) : 0,
      yoy: s.yoy != null ? Number(s.yoy.toFixed(2)) : 0,
    }));

    const chartFiles = Object.keys(zip.files).filter((p) =>
      /^ppt\/charts\/chart\d+\.xml$/.test(p)
    );

    for (const path of chartFiles) {
      let xml = await zip.file(path).async("string");

      if (!xml.includes("Industri Pengolahan") || !xml.includes("Pertanian")) {
        continue;
      }

      const lower = xml.toLowerCase();
      const isDist = lower.includes("distribusi");
      const isGrowth = lower.includes("pertumbuhan") || lower.includes("y-on-y");
      if (!isDist && !isGrowth) continue;

      const valBlockMatch = xml.match(/<c:val>[\s\S]*?<\/c:val>/);
      const catBlockMatch = xml.match(/<c:cat>[\s\S]*?<\/c:cat>/);
      if (!valBlockMatch || !catBlockMatch) continue;

      const cats = [...catBlockMatch[0].matchAll(/<c:v>([^<]+)<\/c:v>/g)].map(
        (m) => m[1].trim().toLowerCase()
      );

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
          const newVal = isDist ? found.dist : found.yoy;
          return `<c:v>${newVal}</c:v>`;
        }
      );

      xml = xml.replace(valBlockMatch[0], newValBlock);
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
      if (statusEl) {
        statusEl.textContent = "❌ Gagal memuat daftar periode: " + e.message;
      }
      console.warn("Gagal memuat meta.json untuk Generator PPT:", e);
    }

    const genBtn = document.getElementById("ppt-generate-btn");
    if (genBtn) {
      genBtn.addEventListener("click", generateFromTemplate);
    }
  }

  async function generateFromTemplate() {
    const statusEl = document.getElementById("ppt-status");
    const btn = document.getElementById("ppt-generate-btn");

    if (typeof JSZip === "undefined") {
      if (statusEl) {
        statusEl.textContent =
          "❌ Pustaka JSZip belum termuat. Pastikan CDN JSZip ada di index.html.";
      }
      return;
    }

    const year = document.getElementById("ppt-year-select")?.value;
    const quarter = document.getElementById("ppt-quarter-select")?.value;
    const releaseNo =
      document.getElementById("ppt-release-no")?.value?.trim() || "";
    const presenter =
      document.getElementById("ppt-presenter")?.value?.trim() || "";

    try {
      if (btn) btn.disabled = true;
      if (statusEl) {
        statusEl.textContent = "⏳ Memuat data PDRB & template asli BRS...";
      }

      const key = `${year}_${quarter.replaceAll(" ", "_")}`;
      const [dataRes, tplRes] = await Promise.all([
        fetch(`./data/provinsi_${key}.json`),
        fetch(TEMPLATE_PATH),
      ]);

      if (!dataRes.ok) {
        throw new Error(
          `Data periode ${qlabelShort(quarter)} ${year} tidak ditemukan.`
        );
      }
      if (!tplRes.ok) {
        throw new Error(`Template tidak ditemukan di ${TEMPLATE_PATH}.`);
      }

      const d = await dataRes.json();
      const k = d.kpi || {};
      const tplBuffer = await tplRes.arrayBuffer();
      const zip = await JSZip.loadAsync(tplBuffer);

      const qFull = qlabelFull(quarter);
      const qUpper = qFull.toUpperCase();
      const yoyStr = fmtID(k.yoy, 2);
      const qoqStr = fmtID(k.qoq, 2);
      const ctcStr = fmtID(k.ctc, 2);
      const adhbT = toTriliun(k.adhb);
      const adhkT = toTriliun(k.adhk);

      const replacements = [
        ["TRIWULAN III - 2026", `${qUpper} - ${year}`],
        ["TRIWULAN III-2026", `${qUpper}-${year}`],
        ["Triwulan III-2026", `${qFull}-${year}`],
        ["Triwulan III - 2026", `${qFull} - ${year}`],
        ["Triwulan III 2026", `${qFull} ${year}`],
        ["Triwulan III Tahun 2026", `${qFull} Tahun ${year}`],
        ["III-2026", `${qFull.replace("Triwulan ", "")}-${year}`],
        ["III 2026", `${qFull.replace("Triwulan ", "")} ${year}`],
        ["4,65%", `${yoyStr}%`],
        ["4,65", yoyStr],
        ["3,45%", `${qoqStr}%`],
        ["3,45", qoqStr],
        ["4,76%", `${ctcStr}%`],
        ["4,76", ctcStr],
      ];

      if (adhbT) {
        replacements.push(["Rp351,08", `Rp${adhbT}`]);
        replacements.push(["351,08", adhbT]);
      }
      if (adhkT) {
        replacements.push(["Rp159,88", `Rp${adhkT}`]);
        replacements.push(["159,88", adhkT]);
      }

      if (Array.isArray(d.sectors) && d.sectors.length > 0) {
        const topDist = [...d.sectors]
          .sort((a, b) => (b.distribusi || 0) - (a.distribusi || 0))
          .slice(0, 3);
        const topGrowth = [...d.sectors]
          .sort((a, b) => (b.yoy || -999) - (a.yoy || -999))
          .slice(0, 3);

        if (topDist.length === 3) {
          replacements.push(["28,96", fmtID(topDist[0].distribusi, 2)]);
          replacements.push(["27,74", fmtID(topDist[1].distribusi, 2)]);
          replacements.push(["19,00", fmtID(topDist[2].distribusi, 2)]);
        }
        if (topGrowth.length === 3) {
          replacements.push(["14,60", fmtID(topGrowth[0].yoy, 2)]);
          replacements.push(["13,46", fmtID(topGrowth[1].yoy, 2)]);
          replacements.push(["10,47", fmtID(topGrowth[2].yoy, 2)]);
          replacements.push([
            "Penyediaan Akomodasi dan Makan Minum",
            topGrowth[2].lapangan_usaha,
          ]);
        }
      }

      if (releaseNo) {
        replacements.push([
          "No. 59/11/14/Th. XXVII, 5 November 2026",
          releaseNo,
        ]);
        replacements.push(["5 November 2026", releaseNo]);
      }
      if (presenter) {
        replacements.push(["Dr. Asep Riyadi, S.Si, M.M.", presenter]);
      }

      if (statusEl) {
        statusEl.textContent = "⏳ Menyuntikkan angka ke slide & grafik...";
      }

      const slideFiles = Object.keys(zip.files).filter((path) =>
        /^ppt\/slides\/slide\d+\.xml$/.test(path)
      );
      for (const path of slideFiles) {
        const xmlContent = await zip.file(path).async("string");
        const updatedXml = replaceAllInXml(xmlContent, replacements);
        zip.file(path, updatedXml);
      }

      await updateChartsInZip(zip, d);

      const blob = await zip.generateAsync({
        type: "blob",
        mimeType:
          "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      });

      const outName = `Bahan_Tayang_PDRB_Riau_${year}_${qlabelShort(quarter).replaceAll(" ", "_")}.pptx`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = outName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      if (statusEl) {
        statusEl.textContent = `✅ Berhasil mengunduh ${outName}!`;
      }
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
