/**
 * Modul Generator Bahan Tayang BRS PDRB (.pptx)
 * Tema Visual: Oranye Terakota (#C85A17) & Emas (#F39C12) - BPS Provinsi Riau
 * Berjalan 100% di sisi browser menggunakan PptxGenJS
 */
(function () {
  "use strict";

  const THEME = {
    primary: "C85A17",     // Oranye terakota khas BRS Riau
    primaryDark: "9A3F0B",
    accent: "F39C12",      // Kuning emas
    bpsBlue: "003366",     // Biru tua BPS
    textDark: "1E293B",
    textMuted: "64748B",
    bgLight: "FFF8F3",     // Krem lembut
    border: "E2E8F0",
    white: "FFFFFF",
    green: "16A34A",
    red: "DC2626",
  };

  const qlabel = (q) =>
    ({
      "Triwulan I": "TW I",
      "Triwulan II": "TW II",
      "Triwulan III": "TW III",
      "Triwulan IV": "TW IV",
    }[q] || q);

  const fmt = (v, d = 2) =>
    v == null || !Number.isFinite(+v)
      ? "-"
      : (+v).toLocaleString("id-ID", {
          minimumFractionDigits: d,
          maximumFractionDigits: d,
        });

  const moneyTriliun = (v) =>
    v == null || !Number.isFinite(+v) ? "-" : `Rp ${fmt(v / 1000000, 2)} Triliun`;

  function addSlideHeader(slide, title, subtitle, pageNum) {
    // Garis aksen atas
    slide.addShape("rect", {
      x: 0,
      y: 0,
      w: 13.33,
      h: 0.14,
      fill: { color: THEME.primary },
    });
    slide.addText(title.toUpperCase(), {
      x: 0.55,
      y: 0.3,
      w: 11.4,
      h: 0.45,
      fontSize: 20,
      bold: true,
      color: THEME.primary,
      fontFace: "Calibri",
    });
    if (subtitle) {
      slide.addText(subtitle, {
        x: 0.55,
        y: 0.72,
        w: 11.4,
        h: 0.3,
        fontSize: 12,
        color: THEME.textMuted,
        fontFace: "Calibri",
      });
    }
    // Badge nomor halaman
    if (pageNum) {
      slide.addShape("roundRect", {
        x: 12.25,
        y: 0.32,
        w: 0.55,
        h: 0.36,
        fill: { color: THEME.accent },
        rectRadius: 0.08,
      });
      slide.addText(String(pageNum), {
        x: 12.25,
        y: 0.32,
        w: 0.55,
        h: 0.36,
        fontSize: 11,
        bold: true,
        color: THEME.white,
        align: "center",
        valign: "middle",
        fontFace: "Calibri",
      });
    }
  }

  function addSlideFooter(slide, releaseInfo) {
    slide.addShape("line", {
      x: 0.55,
      y: 7.05,
      w: 12.23,
      h: 0,
      line: { color: THEME.border, width: 0.75 },
    });
    slide.addText(
      `Sumber: Rilis Berita Resmi Statistik BPS Provinsi Riau (${releaseInfo})`,
      {
        x: 0.55,
        y: 7.1,
        w: 9.5,
        h: 0.28,
        fontSize: 9.5,
        italic: true,
        color: THEME.textMuted,
        fontFace: "Calibri",
      }
    );
    slide.addText("SENSUS EKONOMI 2026  •  RIAU HEBAT", {
      x: 9.8,
      y: 7.1,
      w: 2.98,
      h: 0.28,
      fontSize: 9,
      bold: true,
      color: THEME.primary,
      align: "right",
      fontFace: "Calibri",
    });
  }

  async function initPptGenerator() {
    const yearSel = document.getElementById("ppt-year-select");
    const quarterSel = document.getElementById("ppt-quarter-select");
    if (!yearSel || !quarterSel) return;

    try {
      const meta = await fetch("./data/meta.json").then((r) => r.json());
      const years = [...new Set(meta.periods.map((p) => p.year))].sort((a, b) => b - a);
      yearSel.innerHTML = years.map((y) => `<option value="${y}">${y}</option>`).join("");
      yearSel.value = meta.latest.year;

      const updateQuarters = () => {
        const qs = meta.periods.filter((p) => p.year === +yearSel.value);
        quarterSel.innerHTML = qs
          .map((p) => `<option value="${p.quarter}">${qlabel(p.quarter)}</option>`)
          .join("");
        quarterSel.value = qs.at(-1)?.quarter || "Triwulan I";
      };

      yearSel.addEventListener("change", updateQuarters);
      updateQuarters();
    } catch (e) {
      console.warn("Gagal memuat meta.json untuk Generator PPT:", e);
    }

    const genBtn = document.getElementById("ppt-generate-btn");
    if (genBtn) {
      genBtn.addEventListener("click", generatePresentation);
    }
  }

  async function generatePresentation() {
    const statusEl = document.getElementById("ppt-status");
    const btn = document.getElementById("ppt-generate-btn");
    if (typeof PptxGenJS === "undefined") {
      if (statusEl) statusEl.textContent = "❌ Pustaka PptxGenJS belum termuat. Periksa koneksi internet Anda.";
      return;
    }

    const year = document.getElementById("ppt-year-select")?.value;
    const quarter = document.getElementById("ppt-quarter-select")?.value;
    const releaseNo =
      document.getElementById("ppt-release-no")?.value?.trim() ||
      `Rilis Resmi ${qlabel(quarter)} ${year}`;
    const presenter =
      document.getElementById("ppt-presenter")?.value?.trim() ||
      "Dr. Asep Riyadi, S.Si, M.M. — Kepala BPS Provinsi Riau";
    const notesRaw = document.getElementById("ppt-events-notes")?.value?.trim() || "";

    const incHighlight = document.getElementById("ppt-chk-highlight")?.checked ?? true;
    const incLapus = document.getElementById("ppt-chk-lapus")?.checked ?? true;
    const incExp = document.getElementById("ppt-chk-exp")?.checked ?? true;
    const incSummary = document.getElementById("ppt-chk-summary")?.checked ?? true;

    try {
      if (btn) btn.disabled = true;
      if (statusEl) statusEl.textContent = "⏳ Mengambil data PDRB & menyusun slide PowerPoint...";

      const key = `${year}_${quarter.replaceAll(" ", "_")}`;
      const res = await fetch(`./data/provinsi_${key}.json`);
      if (!res.ok) throw new Error(`Data periode ${qlabel(quarter)} ${year} tidak ditemukan.`);
      const d = await res.json();

      const pptx = new PptxGenJS();
      pptx.layout = "LAYOUT_WIDE"; // 16:9 (13.33 x 7.5 inci)
      pptx.author = "BPS Provinsi Riau";
      pptx.title = `Pertumbuhan Ekonomi Riau ${qlabel(quarter)} ${year}`;

      let pageNo = 1;

      // ==================== SLIDE 1: SAMPUL ====================
      const s1 = pptx.addSlide();
      s1.background = { color: THEME.primary };
      s1.addShape("rect", { x: 0, y: 5.75, w: 13.33, h: 1.75, fill: { color: THEME.primaryDark } });
      s1.addShape("rect", { x: 0.7, y: 1.55, w: 1.4, h: 0.1, fill: { color: THEME.accent } });
      s1.addText("BADAN PUSAT STATISTIK PROVINSI RIAU", {
        x: 0.7,
        y: 1.8,
        w: 11,
        h: 0.45,
        fontSize: 15,
        bold: true,
        color: "FFE8D6",
        fontFace: "Calibri",
      });
      s1.addText(`PERTUMBUHAN EKONOMI\nPROVINSI RIAU — ${qlabel(quarter).toUpperCase()} ${year}`, {
        x: 0.7,
        y: 2.35,
        w: 11.5,
        h: 1.9,
        fontSize: 38,
        bold: true,
        color: THEME.white,
        fontFace: "Calibri",
      });
      s1.addText(releaseNo, {
        x: 0.7,
        y: 4.5,
        w: 10,
        h: 0.45,
        fontSize: 16,
        color: THEME.accent,
        bold: true,
        fontFace: "Calibri",
      });
      s1.addText(presenter, {
        x: 0.7,
        y: 6.1,
        w: 9.5,
        h: 0.4,
        fontSize: 14,
        color: THEME.white,
        fontFace: "Calibri",
      });
      s1.addText("BERITA RESMI STATISTIK  •  SENSUS EKONOMI 2026", {
        x: 0.7,
        y: 6.52,
        w: 9.5,
        h: 0.35,
        fontSize: 11,
        color: "FFD6B3",
        fontFace: "Calibri",
      });
      pageNo++;

      // ==================== SLIDE 2: CATATAN PERISTIWA ====================
      if (notesRaw.length > 0) {
        const sNotes = pptx.addSlide();
        sNotes.background = { color: THEME.white };
        addSlideHeader(
          sNotes,
          `Catatan Peristiwa ${qlabel(quarter)} ${year}`,
          "Fenomena ekonomi dan dinamika pendukung pada periode berjalan",
          pageNo++
        );
        const lines = notesRaw
          .split(/\n+/)
          .map((l) => l.replace(/^[-•*]\s*/, "").trim())
          .filter(Boolean);
        sNotes.addShape("roundRect", {
          x: 0.6,
          y: 1.25,
          w: 12.13,
          h: 5.45,
          fill: { color: THEME.bgLight },
          line: { color: THEME.accent, width: 1.2 },
          rectRadius: 0.12,
        });
        sNotes.addText(
          lines.map((txt) => ({
            text: txt,
            options: { bullet: { code: "25CF" }, breakLine: true, paraSpaceAfter: 10 },
          })),
          {
            x: 0.95,
            y: 1.6,
            w: 11.4,
            h: 4.8,
            fontSize: 15,
            color: THEME.textDark,
            fontFace: "Calibri",
            valign: "top",
          }
        );
        addSlideFooter(sNotes, releaseNo);
      }

      // ==================== SLIDE 3: HIGHLIGHT KPI & TREN ====================
      if (incHighlight) {
        const k = d.kpi || {};
        const s3 = pptx.addSlide();
        s3.background = { color: THEME.white };
        addSlideHeader(
          s3,
          `Ekonomi Riau ${qlabel(quarter)} ${year} Tumbuh ${fmt(k.yoy, 2)}% (y-on-y)`,
          "Ringkasan nilai PDRB ADHB, ADHK, dan laju pertumbuhan ekonomi",
          pageNo++
        );

        const cards = [
          { label: "Pertumbuhan YoY", val: `${fmt(k.yoy, 2)}%`, sub: "vs Triwulan sama tahun lalu", color: THEME.primary },
          { label: "Pertumbuhan QoQ", val: `${fmt(k.qoq, 2)}%`, sub: "vs Triwulan sebelumnya", color: THEME.accent },
          { label: "Pertumbuhan C-to-C", val: `${fmt(k.ctc, 2)}%`, sub: "Kumulatif dibanding tahun lalu", color: THEME.bpsBlue },
        ];
        cards.forEach((c, idx) => {
          const x = 0.6 + idx * 4.12;
          s3.addShape("roundRect", {
            x,
            y: 1.35,
            w: 3.9,
            h: 1.75,
            fill: { color: THEME.bgLight },
            line: { color: c.color, width: 1.5 },
            rectRadius: 0.12,
          });
          s3.addText(c.label.toUpperCase(), { x: x + 0.25, y: 1.58, w: 3.4, h: 0.3, fontSize: 11, bold: true, color: THEME.textMuted });
          s3.addText(c.val, { x: x + 0.25, y: 1.92, w: 3.4, h: 0.68, fontSize: 34, bold: true, color: c.color });
          s3.addText(c.sub, { x: x + 0.25, y: 2.65, w: 3.4, h: 0.3, fontSize: 10.5, color: THEME.textMuted });
        });

        // Nilai ADHB & ADHK
        s3.addShape("roundRect", { x: 0.6, y: 3.45, w: 5.95, h: 1.3, fill: { color: THEME.bpsBlue }, rectRadius: 0.1 });
        s3.addText("PDRB ADHB (Harga Berlaku)", { x: 0.9, y: 3.65, w: 5.3, h: 0.3, fontSize: 12, color: "CBD5E1" });
        s3.addText(moneyTriliun(k.adhb), { x: 0.9, y: 4.0, w: 5.3, h: 0.55, fontSize: 24, bold: true, color: THEME.white });

        s3.addShape("roundRect", { x: 6.78, y: 3.45, w: 5.95, h: 1.3, fill: { color: THEME.primary }, rectRadius: 0.1 });
        s3.addText("PDRB ADHK 2010 (Harga Konstan)", { x: 7.08, y: 3.65, w: 5.3, h: 0.3, fontSize: 12, color: "FFE8D6" });
        s3.addText(moneyTriliun(k.adhk), { x: 7.08, y: 4.0, w: 5.3, h: 0.55, fontSize: 24, bold: true, color: THEME.white });

        // Grafik garis tren YoY mini di bawah
        const hist = (d.history || []).slice(-12);
        if (hist.length > 0) {
          s3.addChart(
            pptx.ChartType.line,
            [
              {
                name: "Pertumbuhan YoY (%)",
                labels: hist.map((h) => h.period),
                values: hist.map((h) => (h.yoy != null ? Number(Number(h.yoy).toFixed(2)) : 0)),
              },
            ],
            {
              x: 0.6,
              y: 4.95,
              w: 12.13,
              h: 1.95,
              showLegend: false,
              showTitle: true,
              title: "Tren Pertumbuhan Ekonomi Provinsi Riau (%, y-on-y)",
              titleFontSize: 11,
              titleColor: THEME.textDark,
              chartColors: [THEME.primary],
              dataLabelPosition: "t",
              showValue: true,
              dataLabelFontSize: 8.5,
              valGridLine: { color: "E2E8F0", size: 0.5 },
            }
          );
        }
        addSlideFooter(s3, releaseNo);
      }

      // ==================== SLIDE 4: LAPANGAN USAHA ====================
      if (incLapus && Array.isArray(d.sectors) && d.sectors.length > 0) {
        const sLap = pptx.addSlide();
        sLap.background = { color: THEME.white };
        addSlideHeader(
          sLap,
          "Distribusi & Pertumbuhan PDRB Menurut Lapangan Usaha",
          `Struktur ekonomi dan laju pertumbuhan (%, y-on-y) — ${qlabel(quarter)} ${year}`,
          pageNo++
        );

        const sortedDist = [...d.sectors].sort((a, b) => (b.distribusi || 0) - (a.distribusi || 0));
        const topDist = sortedDist.slice(0, 3);
        const topGrowth = [...d.sectors].sort((a, b) => (b.yoy || -999) - (a.yoy || -999)).slice(0, 3);

        // Grafik batang horizontal Top 10 Distribusi
        const chartList = sortedDist.slice(0, 10).reverse();
        sLap.addChart(
          pptx.ChartType.bar,
          [
            {
              name: "Distribusi ADHB (%)",
              labels: chartList.map((x) =>
                x.lapangan_usaha.length > 26 ? x.lapangan_usaha.slice(0, 24) + "…" : x.lapangan_usaha
              ),
              values: chartList.map((x) => Number((x.distribusi || 0).toFixed(2))),
            },
          ],
          {
            x: 0.55,
            y: 1.2,
            w: 7.55,
            h: 5.55,
            barDir: "bar",
            showLegend: false,
            showValue: true,
            dataLabelFontSize: 9,
            chartColors: [THEME.primary],
            showTitle: true,
            title: "10 Kategori dengan Kontribusi Terbesar (%)",
            titleFontSize: 12,
            catAxisLabelFontSize: 9.5,
          }
        );

        // Panel highlight kanan
        sLap.addShape("roundRect", {
          x: 8.35,
          y: 1.3,
          w: 4.4,
          h: 2.5,
          fill: { color: THEME.bgLight },
          line: { color: THEME.primary, width: 1 },
          rectRadius: 0.1,
        });
        sLap.addText("3 Kontributor Terbesar", { x: 8.6, y: 1.5, w: 3.9, h: 0.35, fontSize: 13, bold: true, color: THEME.primary });
        sLap.addText(
          topDist.map((x) => ({
            text: `${x.lapangan_usaha}: ${fmt(x.distribusi, 2)}%`,
            options: { bullet: true, breakLine: true, paraSpaceAfter: 8 },
          })),
          { x: 8.6, y: 1.95, w: 3.9, h: 1.7, fontSize: 11.5, color: THEME.textDark }
        );

        sLap.addShape("roundRect", {
          x: 8.35,
          y: 4.05,
          w: 4.4,
          h: 2.5,
          fill: { color: "F0FDF4" },
          line: { color: THEME.green, width: 1 },
          rectRadius: 0.1,
        });
        sLap.addText("3 Pertumbuhan Tertinggi (YoY)", { x: 8.6, y: 4.25, w: 3.9, h: 0.35, fontSize: 13, bold: true, color: THEME.green });
        sLap.addText(
          topGrowth.map((x) => ({
            text: `${x.lapangan_usaha}: ${fmt(x.yoy, 2)}%`,
            options: { bullet: true, breakLine: true, paraSpaceAfter: 8 },
          })),
          { x: 8.6, y: 4.7, w: 3.9, h: 1.7, fontSize: 11.5, color: THEME.textDark }
        );

        addSlideFooter(sLap, releaseNo);

        // Slide Source of Growth Lapangan Usaha
        const sogArr = (d.sog?.["Y-on-Y"] || [])
          .filter((x) => x.source_growth != null || x.nilai != null)
          .sort((a, b) => (b.source_growth ?? b.nilai) - (a.source_growth ?? a.nilai))
          .slice(0, 8)
          .reverse();

        if (sogArr.length > 0) {
          const sSog = pptx.addSlide();
          sSog.background = { color: THEME.white };
          addSlideHeader(
            sSog,
            "Sumber Pertumbuhan Ekonomi (Source of Growth)",
            `Menurut Lapangan Usaha (y-on-y, persen poin) — ${qlabel(quarter)} ${year}`,
            pageNo++
          );
          sSog.addChart(
            pptx.ChartType.bar,
            [
              {
                name: "Source of Growth (pp)",
                labels: sogArr.map((x) =>
                  x.lapangan_usaha.length > 30 ? x.lapangan_usaha.slice(0, 28) + "…" : x.lapangan_usaha
                ),
                values: sogArr.map((x) => Number((x.source_growth ?? x.nilai).toFixed(2))),
              },
            ],
            {
              x: 0.65,
              y: 1.35,
              w: 12.0,
              h: 5.2,
              barDir: "bar",
              showLegend: false,
              showValue: true,
              dataLabelFontSize: 10,
              chartColors: [THEME.accent],
            }
          );
          addSlideFooter(sSog, releaseNo);
        }
      }

      // ==================== SLIDE 5: PENGELUARAN ====================
      if (incExp && Array.isArray(d.pengeluaran?.sectors) && d.pengeluaran.sectors.length > 0) {
        const sExp = pptx.addSlide();
        sExp.background = { color: THEME.white };
        addSlideHeader(
          sExp,
          "Distribusi & Pertumbuhan PDRB Menurut Pengeluaran",
          `Komponen permintaan akhir — ${qlabel(quarter)} ${year}`,
          pageNo++
        );
        const expList = [...d.pengeluaran.sectors].sort((a, b) => (b.distribusi || 0) - (a.distribusi || 0));
        sExp.addChart(
          pptx.ChartType.bar,
          [
            {
              name: "Distribusi (%)",
              labels: expList.map((x) => x.lapangan_usaha),
              values: expList.map((x) => Number((x.distribusi || 0).toFixed(2))),
            },
            {
              name: "Pertumbuhan YoY (%)",
              labels: expList.map((x) => x.lapangan_usaha),
              values: expList.map((x) => Number((x.yoy || 0).toFixed(2))),
            },
          ],
          {
            x: 0.65,
            y: 1.3,
            w: 12.0,
            h: 5.3,
            barDir: "col",
            showLegend: true,
            legendPos: "b",
            showValue: true,
            dataLabelFontSize: 9.5,
            chartColors: [THEME.primary, THEME.bpsBlue],
          }
        );
        addSlideFooter(sExp, releaseNo);
      }

      // ==================== SLIDE 6: RINGKASAN EKSEKUTIF ====================
      if (incSummary) {
        const k = d.kpi || {};
        const top3Prod = [...(d.sectors || [])]
          .sort((a, b) => (b.yoy || -999) - (a.yoy || -999))
          .slice(0, 3)
          .map((x) => x.lapangan_usaha)
          .join(", ");
        const sSum = pptx.addSlide();
        sSum.background = { color: THEME.white };
        addSlideHeader(
          sSum,
          `Ringkasan Pertumbuhan Ekonomi Riau ${qlabel(quarter)} ${year}`,
          "Poin-poin utama untuk bahan paparan pimpinan & diseminasi",
          pageNo++
        );

        const bullets = [
          `Ekonomi Provinsi Riau pada ${qlabel(quarter)} ${year} tumbuh sebesar ${fmt(k.yoy, 2)}% (y-on-y), ${fmt(k.qoq, 2)}% (q-to-q), dan ${fmt(k.ctc, 2)}% (c-to-c).`,
          `Nilai PDRB ADHB mencapai ${moneyTriliun(k.adhb)}, sedangkan PDRB ADHK 2010 mencapai ${moneyTriliun(k.adhk)}.`,
          top3Prod
            ? `Dari sisi produksi, tiga kategori dengan pertumbuhan tertinggi adalah: ${top3Prod}.`
            : "Rincian sektoral tersedia pada lembar bahan tayang terkait.",
        ];
        sSum.addShape("roundRect", {
          x: 0.7,
          y: 1.45,
          w: 11.93,
          h: 4.8,
          fill: { color: THEME.bgLight },
          line: { color: THEME.primary, width: 1.2 },
          rectRadius: 0.14,
        });
        sSum.addText(
          bullets.map((t) => ({
            text: t,
            options: { bullet: { code: "25A0" }, breakLine: true, paraSpaceAfter: 18 },
          })),
          {
            x: 1.1,
            y: 1.9,
            w: 11.1,
            h: 3.9,
            fontSize: 18,
            color: THEME.textDark,
            fontFace: "Calibri",
          }
        );
        addSlideFooter(sSum, releaseNo);
      }

      // ==================== SLIDE PENUTUP ====================
      const sEnd = pptx.addSlide();
      sEnd.background = { color: THEME.primary };
      sEnd.addText("TERIMA KASIH", {
        x: 0.8,
        y: 2.35,
        w: 11.73,
        h: 0.9,
        fontSize: 44,
        bold: true,
        color: THEME.white,
        align: "center",
        fontFace: "Calibri",
      });
      sEnd.addText("SENSUS EKONOMI 2026 MILIK INDONESIA!", {
        x: 0.8,
        y: 3.3,
        w: 11.73,
        h: 0.5,
        fontSize: 20,
        bold: true,
        color: THEME.accent,
        align: "center",
        fontFace: "Calibri",
      });
      sEnd.addText("Bahan tayang dan naskah BRS dapat diunduh melalui:\nriau.bps.go.id/pressrelease.html", {
        x: 0.8,
        y: 4.35,
        w: 11.73,
        h: 0.9,
        fontSize: 15,
        color: "FFE8D6",
        align: "center",
        fontFace: "Calibri",
      });

      const fileName = `Bahan_Tayang_PDRB_Riau_${year}_${qlabel(quarter).replaceAll(" ", "_")}.pptx`;
      await pptx.writeFile({ fileName });
      if (statusEl) statusEl.textContent = `✅ Berhasil mengunduh ${fileName}!`;
    } catch (err) {
      if (statusEl) statusEl.textContent = `❌ Gagal membuat PPT: ${err.message}`;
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
