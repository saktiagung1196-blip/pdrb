const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);

const state = {
  meta: null,
  year: null,
  quarter: null,
  approach: 'lapangan_usaha',
  page: 'provinsi',
  charts: {},
  map: null,
  geo: null,
  kab: null,
  prov: null,
  provCache: {}
};

// Urutan resmi kode BPS Kabupaten/Kota di Provinsi Riau (2 digit tanpa kode provinsi 14)
const BPS_KAB_ORDER = [
  { code: '01', key: 'kuantan singingi', defaultName: 'Kuantan Singingi' },
  { code: '02', key: 'indragiri hulu', defaultName: 'Indragiri Hulu' },
  { code: '03', key: 'indragiri hilir', defaultName: 'Indragiri Hilir' },
  { code: '04', key: 'pelalawan', defaultName: 'Pelalawan' },
  { code: '05', key: 'siak', defaultName: 'Siak' },
  { code: '06', key: 'kampar', defaultName: 'Kampar' },
  { code: '07', key: 'rokan hulu', defaultName: 'Rokan Hulu' },
  { code: '08', key: 'bengkalis', defaultName: 'Bengkalis' },
  { code: '09', key: 'rokan hilir', defaultName: 'Rokan Hilir' },
  { code: '10', key: 'kepulauan meranti', defaultName: 'Kepulauan Meranti' },
  { code: '71', key: 'pekanbaru', defaultName: 'Kota Pekanbaru' },
  { code: '72', key: 'dumai', defaultName: 'Kota Dumai' }
];

function getBpsInfo(rawName) {
  const norm = String(rawName || '').toLowerCase().trim();
  const idx = BPS_KAB_ORDER.findIndex(item => norm.includes(item.key));
  if (idx !== -1) {
    const item = BPS_KAB_ORDER[idx];
    // Pastikan Pekanbaru/Dumai tampil rapi sebagai "Kota Pekanbaru" / "Kota Dumai" jika rawName tidak diawali "Kota"
    const cleanLabel =
      (item.code === '71' || item.code === '72') && !/^kota\b/i.test(rawName.trim())
        ? item.defaultName
        : rawName.trim();
    return { order: idx, code: item.code, label: `${item.code} ${cleanLabel}` };
  }
  return { order: 99, code: '99', label: rawName };
}

function sortKabListBps(list) {
  return [...(list || [])].sort((a, b) => getBpsInfo(a).order - getBpsInfo(b).order);
}

const COLORS = ['#2563eb', '#0d9488', '#7c3aed', '#ea580c', '#0891b2', '#db2777', '#65a30d', '#d97706', '#4f46e5', '#0f766e', '#9333ea', '#c2410c', '#0284c7', '#be123c', '#4d7c0f', '#a16207', '#475569'];
const fmt = (v, d = 2) => v == null || !Number.isFinite(+v) ? '—' : (+v).toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
const money = v => v == null ? '—' : 'Rp ' + fmt(v / 1000, 2) + ' Miliar';
const pct = v => v == null ? '—' : fmt(v, 2) + '%';
const qlabel = q => ({ 'Triwulan I': 'TW I', 'Triwulan II': 'TW II', 'Triwulan III': 'TW III', 'Triwulan IV': 'TW IV' }[q] || q);

async function api(url) {
  if (url === '/api/meta') return fetch('./data/meta.json').then(r => r.json());
  if (url === '/api/logs') return [];
  const u = new URL(url, location.href);
  const year = u.searchParams.get('year') || state.year;
  const quarter = u.searchParams.get('quarter') || state.quarter;
  const key = `${year}_${quarter.replaceAll(' ', '_')}`;
  let f = '';
  if (u.pathname === '/api/provinsi') {
    if (state.provCache[key]) return state.provCache[key];
    f = `./data/provinsi_${key}.json`;
  } else if (u.pathname === '/api/map') {
    f = `./data/map_${key}.json`;
  } else if (u.pathname === '/api/kabupaten-kota') {
    const sortedKabs = sortKabListBps(state.meta.kabupaten_kota);
    const w = u.searchParams.get('wilayah') || sortedKabs[0];
    f = `./data/kab_${key}_${w.replace(/[^A-Za-z0-9_-]+/g, '_')}.json`;
  } else {
    throw new Error('Endpoint tidak tersedia pada GitHub Pages');
  }
  const r = await fetch(f);
  if (!r.ok) throw new Error('Data periode tidak tersedia');
  const d = await r.json();
  if (d.error) throw new Error(d.error);
  if (u.pathname === '/api/provinsi') state.provCache[key] = d;
  return d;
}

function destroy(id) {
  if (state.charts[id]) {
    state.charts[id].destroy();
    delete state.charts[id];
  }
}

function chart(id, labels, values, label, unit, color = '#2563eb', horizontal = false) {
  destroy(id);
  const ctx = document.getElementById(id);
  if (!ctx) return;
  const colors = Array.isArray(color) ? color : labels.map(() => color);
  state.charts[id] = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{ label, data: values, backgroundColor: colors, borderColor: colors, borderWidth: 1, borderRadius: 6, maxBarThickness: horizontal ? 18 : 32 }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      indexAxis: horizontal ? 'y' : 'x',
      plugins: {
        legend: { display: false },
        tooltip: { backgroundColor: '#102f50', padding: 11, callbacks: { label: c => `${label}: ${fmt(c.raw, 2)} ${unit}` } }
      },
      scales: {
        x: { grid: { color: '#edf1f6' }, ticks: { font: { size: 10 }, color: '#75889c' }, title: { display: !!unit, text: horizontal ? unit : '' } },
        y: { grid: { display: !horizontal }, ticks: { font: { size: 10 }, color: '#5e7185', autoSkip: false }, title: { display: !!unit && !horizontal, text: unit } }
      }
    }
  });
}

function lineChart(id, labels, series) {
  destroy(id);
  const ctx = document.getElementById(id);
  if (!ctx) return;
  state.charts[id] = new Chart(ctx, {
    type: 'line',
    data: {
      labels,
      datasets: series.map((s, i) => ({
        label: s.label,
        data: s.data,
        borderColor: s.color || COLORS[i],
        backgroundColor: (s.color || COLORS[i]) + '22',
        fill: false,
        tension: 0.28,
        pointRadius: 3,
        pointHoverRadius: 6,
        borderWidth: 2.5,
        spanGaps: true
      }))
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: { legend: { display: series.length > 1, position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } },
      scales: {
        x: { grid: { display: false }, ticks: { font: { size: 9 }, maxRotation: 45, minRotation: 35 } },
        y: { grid: { color: '#edf1f6' }, ticks: { font: { size: 10 } } }
      }
    }
  });
}

function panel(title, subtitle, tabs, id) {
  return `<article class="panel"><div class="panel-head"><div><h2>${title}</h2><p>${subtitle}</p></div></div><div class="panel-tabs">${tabs.map((t, i) => `<button class="tab ${i === 0 ? 'active' : ''}" data-target="${id}" data-value="${t.value}">${t.label}</button>`).join('')}</div><div class="panel-chart"><canvas id="${id}"></canvas></div></article>`;
}

function kpi(label, value, sub, color) {
  return `<div class="kpi" style="--accent:${color}"><div class="kpi-label">${label}</div><div class="kpi-value">${value ?? '—'}</div><div class="kpi-sub">${sub}</div></div>`;
}

function setPage(page) {
  state.page = page;
  $$('.page').forEach(x => x.classList.add('hidden'));
  const targetPage = $('#page-' + page);
  if (targetPage) targetPage.classList.remove('hidden');
  $$('.nav').forEach(x => x.classList.toggle('active', x.dataset.page === page));

  const titleEl = $('#page-title');
  if (titleEl) {
    titleEl.textContent =
      {
        provinsi: 'Dashboard PDRB Provinsi Riau',
        kabupaten: 'Dashboard PDRB Kabupaten/Kota',
        regional: 'Analisis Ekonomi Regional',
        'io-simulator': 'Simulator Input-Output (I-O)',
        upload: 'Pembaruan Data PDRB',
        tentang: 'Tentang Riau Economic Analytics'
      }[page] || 'Riau Economic Analytics';
  }

  if (page === 'provinsi' && state.map) setTimeout(() => state.map.invalidateSize(), 80);
  if (page === 'kabupaten') loadKab();
  if (page === 'upload') loadLogs();
}

function syncPeriodPills() {
  const pillText = `${qlabel(state.quarter)} ${state.year}`;
  if ($('#period-pill')) $('#period-pill').textContent = pillText;
  if ($('#kab-period-pill')) $('#kab-period-pill').textContent = pillText;
}

function updateQuarterOptions() {
  const periods = state.meta.periods.filter(x => x.year === +state.year);
  const optionsHtml = periods.map(x => `<option value="${x.quarter}">${qlabel(x.quarter)}</option>`).join('');
  if (!periods.some(x => x.quarter === state.quarter)) state.quarter = periods.at(-1).quarter;

  $$('.sync-quarter').forEach(sel => {
    sel.innerHTML = optionsHtml;
    sel.value = state.quarter;
  });
  syncPeriodPills();
}

async function loadMeta() {
  state.meta = await api('/api/meta');
  const years = [...new Set(state.meta.periods.map(x => x.year))].sort((a, b) => b - a);
  state.year = state.meta.latest.year;
  state.quarter = state.meta.latest.quarter;

  const yearHtml = years.map(y => `<option value="${y}">${y}</option>`).join('');
  $$('.sync-year').forEach(sel => {
    sel.innerHTML = yearHtml;
    sel.value = state.year;
  });

  updateQuarterOptions();

  // Urutkan dropdown Kabupaten/Kota sesuai kode BPS 01..72
  const sortedKabs = sortKabListBps(state.meta.kabupaten_kota);
  $('#kab-select').innerHTML = sortedKabs
    .map(raw => `<option value="${raw}">${getBpsInfo(raw).label}</option>`)
    .join('');

  await loadProvince();
}

function getProvActiveData() {
  if (state.approach === 'pengeluaran') {
    const p = state.prov.pengeluaran;
    return p ? { sectors: p.sectors || [], sog: p.sog || {}, hasData: true } : { sectors: [], sog: {}, hasData: false };
  }
  return { sectors: state.prov.sectors || [], sog: state.prov.sog || {}, hasData: true };
}

async function loadProvince() {
  const d = await api(`/api/provinsi?year=${state.year}&quarter=${encodeURIComponent(state.quarter)}`);
  state.prov = d;
  const k = d.kpi;
  $('#province-kpis').innerHTML = [
    kpi('PDRB ADHB', money(k.adhb), 'Harga berlaku', '#2563eb'),
    kpi('PDRB ADHK', money(k.adhk), 'Harga konstan 2010', '#7c3aed'),
    kpi('PERTUMBUHAN YOY', pct(k.yoy), 'Dibanding triwulan sama tahun lalu', '#16a36a'),
    kpi('PERTUMBUHAN QOQ', pct(k.qoq), 'Dibanding triwulan sebelumnya', '#ed8b28'),
    kpi('PERTUMBUHAN C-TO-C', pct(k.ctc), 'Kumulatif dibanding tahun lalu', '#0d9488')
  ].join('');
  renderProvinceHistory();
  renderProvincePanels();
  renderMap();
  renderSectorSeries();
  renderInsights();
}

function renderProvinceHistory() {
  const m = $('#province-history-metric').value;
  const h = state.prov.history;
  lineChart('province-history', h.map(x => x.period), [{ label: m.toUpperCase(), data: h.map(x => x[m]) }]);
}

function renderProvincePanels() {
  const isExp = state.approach === 'pengeluaran';
  const active = getProvActiveData();
  const host = $('#province-panels');
  if (!active.hasData) {
    ['p-dist', 'p-growth', 'p-sog'].forEach(destroy);
    host.innerHTML = `<article class="panel" style="grid-column:1/-1;text-align:center;padding:28px"><h2>Data PDRB Pengeluaran Belum Tersedia untuk ${qlabel(state.quarter)} ${state.year}</h2><p>Silakan pilih periode lain (misalnya TW II 2026) atau unggah pembaruan data PDRB Pengeluaran.</p></article>`;
    return;
  }
  host.innerHTML =
    panel(isExp ? 'Distribusi Menurut Pengeluaran' : 'Distribusi Menurut Lapangan Usaha', isExp ? 'Kontribusi komponen pengeluaran terhadap PDRB' : 'Kontribusi kategori terhadap PDRB', [{ label: 'ADHB', value: 'distribusi' }, { label: 'ADHK', value: 'distribusi_adhk' }], 'p-dist') +
    panel(isExp ? 'Pertumbuhan Komponen Pengeluaran' : 'Pertumbuhan Lapangan Usaha', isExp ? 'Pertumbuhan komponen pengeluaran' : 'Pertumbuhan kategori', [{ label: 'YoY', value: 'yoy' }, { label: 'QoQ', value: 'qoq' }, { label: 'C-to-C', value: 'ctc' }], 'p-growth') +
    panel('Source of Growth', 'Kontribusi terhadap pertumbuhan', [{ label: 'Y-on-Y', value: 'Y-on-Y' }, { label: 'Q-to-Q', value: 'Q-to-Q' }, { label: 'C-to-C', value: 'C-to-C' }], 'p-sog');

  host.querySelectorAll('.tab').forEach(b => (b.onclick = () => {
    b.parentElement.querySelectorAll('.tab').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    drawProvPanel(b.dataset.target, b.dataset.value);
  }));
  drawProvPanel('p-dist', 'distribusi');
  drawProvPanel('p-growth', 'yoy');
  drawProvPanel('p-sog', 'Y-on-Y');
}

function drawProvPanel(id, metric) {
  const active = getProvActiveData();
  if (id === 'p-dist') {
    const a = active.sectors;
    chart(id, a.map(x => x.lapangan_usaha), a.map(x => (metric === 'distribusi' ? x.distribusi : x.distribusi_adhk)), metric, '%', COLORS, true);
  } else if (id === 'p-growth') {
    const a = active.sectors;
    chart(id, a.map(x => x.lapangan_usaha), a.map(x => x[metric]), metric, '%', a.map(x => ((x[metric] || 0) >= 0 ? '#16a36a' : '#e05252')), true);
  } else {
    const a = active.sog[metric] || [];
    chart(id, a.map(x => x.lapangan_usaha), a.map(x => x.source_growth ?? x.nilai), metric, 'pp', a.map(x => ((x.source_growth ?? x.nilai) >= 0 ? '#0d9488' : '#ed8b28')), true);
  }
}

async function renderSectorSeries() {
  const isExp = state.approach === 'pengeluaran';
  $('#sector-series-title').textContent = isExp ? 'Series Pertumbuhan Komponen Pengeluaran' : 'Series Pertumbuhan Kategori Lapangan Usaha';
  $('#sector-series-sub').textContent = isExp ? 'Perkembangan antarperiode per komponen pengeluaran (2020–sekarang)' : 'Perkembangan antarperiode per kategori lapangan usaha (2020–sekarang)';
  const sel = $('#sector-series-item');
  const prevVal = sel.value;
  let items = (isExp ? state.prov.pengeluaran?.sectors : state.prov.sectors) || [];
  if (!items.length && isExp) {
    const fallback = Object.values(state.provCache).find(x => x?.pengeluaran?.sectors?.length);
    if (fallback) items = fallback.pengeluaran.sectors;
  }
  if (!items.length) {
    sel.innerHTML = '<option value="">Data belum tersedia</option>';
    destroy('province-sector-series');
    return;
  }
  sel.innerHTML = items.map(x => `<option value="${x.lapangan_usaha}">${x.lapangan_usaha}</option>`).join('');
  if (items.some(x => x.lapangan_usaha === prevVal)) sel.value = prevVal;
  const chosen = sel.value;
  const metric = $('#sector-series-metric').value;
  const periods = (state.prov.history || []).filter(h => +h.tahun >= 2020).map(h => ({ year: +h.tahun, quarter: h.triwulan, label: h.period }));
  const allData = await Promise.all(periods.map(p => api(`/api/provinsi?year=${p.year}&quarter=${encodeURIComponent(p.quarter)}`).catch(() => null)));
  const labels = periods.map(p => p.label || `${qlabel(p.quarter)} ${p.year}`);
  const values = allData.map(d => {
    if (!d) return null;
    const list = isExp ? (d.pengeluaran?.sectors || []) : (d.sectors || []);
    const found = list.find(x => x.lapangan_usaha === chosen);
    if (!found || found[metric] == null) return null;
    return ['adhb', 'adhk'].includes(metric) ? found[metric] / 1000 : found[metric];
  });
  lineChart('province-sector-series', labels, [{ label: chosen, data: values, color: isExp ? '#0d9488' : '#2563eb' }]);
}

async function renderMap() {
  const rows = await api(`/api/map?year=${state.year}&quarter=${encodeURIComponent(state.quarter)}`);
  if (!state.map) {
    state.map = L.map('map', { scrollWheelZoom: false, zoomControl: true }).setView([0.5, 101.5], 7);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap' }).addTo(state.map);
    const geo = await fetch('./assets/riau_kabkot.geojson').then(r => r.json());
    state.geo = L.geoJSON(geo, {
      style: () => ({ color: '#fff', weight: 1, fillColor: '#2563eb', fillOpacity: 0.7 }),
      onEachFeature: (f, l) => l.bindTooltip(f.properties.wilayah || f.properties.WADMKK || 'Wilayah')
    }).addTo(state.map);
    state.map.fitBounds(state.geo.getBounds());
  }
  const metric = $('#map-metric').value;
  const vals = Object.fromEntries(rows.map(x => [x.wilayah, x]));
  const numbers = rows.map(x => +x[metric]).filter(Number.isFinite);
  const min = Math.min(...numbers);
  const max = Math.max(...numbers);
  state.geo.eachLayer(l => {
    const n = l.feature.properties.wilayah || l.feature.properties.WADMKK;
    const v = vals[n];
    if (!v) return;
    const bpsLabel = getBpsInfo(n).label;
    l.setStyle({ fillColor: heat(+v[metric], min, max) });
    l.setTooltipContent(`<b>${bpsLabel}</b><br>ADHB: ${money(v.adhb)}<br>ADHK: ${money(v.adhk)}<br>YoY: ${pct(v.yoy)}<br>Kontribusi: ${pct(v.kontribusi)}`);
  });
  setTimeout(() => state.map.invalidateSize(), 100);
}

function heat(v, min, max) {
  const colors = ['#dbeafe', '#93c5fd', '#3b82f6', '#1d4ed8', '#172554'];
  const t = (v - min) / (max - min || 1);
  return colors[Math.min(4, Math.floor(t * 5))];
}

function renderInsights() {
  const isExp = state.approach === 'pengeluaran';
  const active = getProvActiveData();
  $('#province-insights-sub').textContent = isExp ? 'Komponen pengeluaran unggulan dan pendorong pertumbuhan' : 'Lapangan usaha unggulan dan pendorong pertumbuhan';
  if (!active.hasData || !active.sectors.length) {
    $('#province-insights').innerHTML = `<div class="insight" style="grid-column:1/-1"><h3>ℹ️ Informasi Data</h3><p>Data PDRB Pengeluaran belum tersedia untuk periode ${qlabel(state.quarter)} ${state.year}.</p></div>`;
    return;
  }
  const a = [...active.sectors].sort((x, y) => (y.yoy || -999) - (x.yoy || -999));
  const dist = [...active.sectors].sort((x, y) => (y.distribusi || 0) - (x.distribusi || 0));
  const sog = [...(active.sog?.['Y-on-Y'] || [])].sort((x, y) => ((y.source_growth ?? y.nilai) ?? -999) - ((x.source_growth ?? x.nilai) ?? -999));
  $('#province-insights').innerHTML =
    `<div class="insight"><h3>🚀 Pertumbuhan Tertinggi</h3><p>${a.slice(0, 3).map(x => `${x.lapangan_usaha}: <b>${pct(x.yoy)}</b>`).join('<br>')}</p></div>` +
    `<div class="insight"><h3>📊 Kontribusi Terbesar</h3><p>${dist.slice(0, 3).map(x => `${x.lapangan_usaha}: <b>${pct(x.distribusi)}</b>`).join('<br>')}</p></div>` +
    `<div class="insight"><h3>📈 Source of Growth Terbesar</h3><p>${sog.length ? sog.slice(0, 3).map(x => `${x.lapangan_usaha}: <b>${fmt(x.source_growth ?? x.nilai, 2)} pp</b>`).join('<br>') : '—'}</p></div>`;
}

function getKabActiveData() {
  if (state.approach === 'pengeluaran') {
    const p = state.kab.pengeluaran;
    return p ? { categories: p.categories || {}, sog: p.sog || {}, hasData: true } : { categories: {}, sog: {}, hasData: false };
  }
  return { categories: state.kab.categories || {}, sog: state.kab.sog || {}, hasData: true };
}

async function loadKab() {
  const sortedKabs = sortKabListBps(state.meta.kabupaten_kota);
  const w = $('#kab-select').value || sortedKabs[0];
  const bpsLabel = getBpsInfo(w).label;
  const d = await api(`/api/kabupaten-kota?wilayah=${encodeURIComponent(w)}&year=${state.year}&quarter=${encodeURIComponent(state.quarter)}`);
  state.kab = d;
  $('#kab-period').textContent = `Wilayah aktif: ${bpsLabel} • Periode: ${qlabel(state.quarter)} ${state.year}`;
  $('#kab-history-title').textContent = `Perkembangan PDRB ${bpsLabel}`;
  $('#kab-kpis').innerHTML = [
    kpi('PDRB ADHB', money(d.kpi.adhb), 'Harga berlaku', '#2563eb'),
    kpi('PDRB ADHK', money(d.kpi.adhk), 'Harga konstan 2010', '#7c3aed'),
    kpi('PERTUMBUHAN YOY', pct(d.kpi.yoy), 'Dibanding triwulan sama tahun lalu', '#16a36a'),
    kpi('PERTUMBUHAN QOQ', pct(d.kpi.qoq), 'Dibanding triwulan sebelumnya', '#0891b2'),
    kpi('PERTUMBUHAN C-TO-C', pct(d.kpi.ctc), 'Kumulatif dibanding tahun lalu', '#0d9488'),
    kpi('KONTRIBUSI', pct(d.kpi.contrib), 'Terhadap total 12 kabupaten/kota', '#ed8b28')
  ].join('');
  renderKabHistory();
  renderKabCompare();
  renderKabPanels();
  renderComparison();
}

function renderKabHistory() {
  const m = $('#kab-history-metric').value;
  lineChart('kab-history', state.kab.history.map(x => x.period), [{ label: m.toUpperCase(), data: state.kab.history.map(x => (['adhb', 'adhk'].includes(m) ? x[m] / 1000 : x[m])) }]);
}

function renderKabCompare() {
  const h = state.kab.history;
  const p = state.prov.history;
  const vals = h.map(x => x.yoy);
  const bpsLabel = getBpsInfo(state.kab.wilayah).label;
  lineChart('kab-compare', h.map(x => x.period), [
    { label: bpsLabel, data: vals, color: '#2563eb' },
    { label: 'Provinsi Riau', data: p.map(x => x.yoy), color: '#f59e0b' }
  ]);
}

function renderKabPanels() {
  const isExp = state.approach === 'pengeluaran';
  const active = getKabActiveData();
  const host = $('#kab-panels');
  if (!active.hasData) {
    ['k-dist', 'k-growth', 'k-sog'].forEach(destroy);
    host.innerHTML = `<article class="panel" style="grid-column:1/-1;text-align:center;padding:28px"><h2>Data PDRB Pengeluaran Kabupaten/Kota Belum Tersedia</h2><p>Saat ini data PDRB Pengeluaran tersedia pada tampilan Provinsi, atau silakan unggah data pengeluaran kabupaten/kota.</p></article>`;
    return;
  }
  host.innerHTML =
    panel(isExp ? 'Distribusi Menurut Pengeluaran' : 'Distribusi Menurut Lapangan Usaha', isExp ? 'Kontribusi komponen pengeluaran terhadap PDRB' : 'Kontribusi kategori terhadap PDRB', [{ label: 'ADHB', value: 'distribusi_adhb' }, { label: 'ADHK', value: 'distribusi_adhk' }], 'k-dist') +
    panel(isExp ? 'Pertumbuhan Komponen Pengeluaran' : 'Pertumbuhan Lapangan Usaha', isExp ? 'Pertumbuhan komponen pengeluaran' : 'Pertumbuhan kategori', [{ label: 'YoY', value: 'yoy' }, { label: 'QoQ', value: 'qoq' }, { label: 'C-to-C', value: 'ctc' }], 'k-growth') +
    panel('Source of Growth', 'Kontribusi terhadap pertumbuhan', [{ label: 'Y-on-Y', value: 'Y-on-Y' }, { label: 'Q-to-Q', value: 'Q-to-Q' }, { label: 'C-to-C', value: 'C-to-C' }], 'k-sog');

  host.querySelectorAll('.tab').forEach(b => (b.onclick = () => {
    b.parentElement.querySelectorAll('.tab').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    drawKabPanel(b.dataset.target, b.dataset.value);
  }));
  drawKabPanel('k-dist', 'distribusi_adhb');
  drawKabPanel('k-growth', 'yoy');
  drawKabPanel('k-sog', 'Y-on-Y');
}

function drawKabPanel(id, m) {
  const c = getKabActiveData().categories;
  if (id === 'k-dist' || id === 'k-growth') {
    const a = c[m] || [];
    chart(id, a.map(x => x.lapangan_usaha), a.map(x => x.nilai), m, '%', m.startsWith('distribusi') ? COLORS : a.map(x => (x.nilai >= 0 ? '#16a36a' : '#e05252')), true);
  } else {
    const a = getKabActiveData().sog[m] || [];
    chart(id, a.map(x => x.lapangan_usaha), a.map(x => x.source_growth), m, 'pp', a.map(x => (x.source_growth >= 0 ? '#0d9488' : '#ed8b28')), true);
  }
}

function renderComparison() {
  const metric = $('#comparison-metric').value;
  // Grafik perbandingan diurutkan berdasarkan nilai tertinggi, label tetap memakai kode BPS
  const aChart = [...state.kab.comparison].filter(x => x[metric] != null).sort((x, y) => y[metric] - x[metric]);
  chart(
    'kab-comparison',
    aChart.map(x => getBpsInfo(x.wilayah).label),
    aChart.map(x => x[metric]),
    metric,
    ['adhb', 'adhk'].includes(metric) ? 'Miliar Rupiah' : '%',
    aChart.map((_, i) => COLORS[i % COLORS.length]),
    true
  );

  // Tabel perbandingan diurutkan resmi sesuai kode wilayah BPS (01..72)
  const aTable = [...state.kab.comparison]
    .filter(x => x[metric] != null)
    .sort((x, y) => getBpsInfo(x.wilayah).order - getBpsInfo(y.wilayah).order);

  const body = $('#comparison-table tbody');
  body.innerHTML = aTable
    .map(x => {
      const info = getBpsInfo(x.wilayah);
      const cleanName = info.label.replace(/^\d{2}\s+/, '');
      return `<tr><td><strong>${info.code}</strong></td><td>${cleanName}</td><td class="num">${fmt(x.adhb)}</td><td class="num">${fmt(x.adhk)}</td><td class="num">${pct(x.yoy)}</td><td class="num">${pct(x.qoq)}</td><td class="num">${pct(x.ctc)}</td></tr>`;
    })
    .join('');
}

async function loadLogs() {
  const d = await api('/api/logs');
  $('#logs').innerHTML = `<div class="table-scroll"><table><thead><tr><th>Waktu</th><th>Jenis Data</th><th>File</th><th>Jumlah Baris</th></tr></thead><tbody>${d.map(x => `<tr><td>${x.waktu}</td><td>${x.jenis_data}</td><td>${x.file_name}</td><td>${x.jumlah_baris}</td></tr>`).join('')}</tbody></table></div>`;
}

// Event Listener Sinkron untuk Dropdown Pendekatan, Tahun, dan Triwulan
$$('.sync-approach').forEach(sel => {
  sel.onchange = () => {
    state.approach = sel.value;
    $$('.sync-approach').forEach(other => (other.value = state.approach));
    renderProvincePanels();
    renderSectorSeries();
    renderInsights();
    if (state.page === 'kabupaten' && state.kab) renderKabPanels();
  };
});

$$('.sync-year').forEach(sel => {
  sel.onchange = async () => {
    state.year = +sel.value;
    $$('.sync-year').forEach(other => (other.value = state.year));
    updateQuarterOptions();
    await loadProvince();
    if (state.page === 'kabupaten') await loadKab();
  };
});

$$('.sync-quarter').forEach(sel => {
  sel.onchange = async () => {
    state.quarter = sel.value;
    $$('.sync-quarter').forEach(other => (other.value = state.quarter));
    syncPeriodPills();
    await loadProvince();
    if (state.page === 'kabupaten') await loadKab();
  };
});

$('#sector-series-item').onchange = renderSectorSeries;
$('#sector-series-metric').onchange = renderSectorSeries;
$$('.nav').forEach(b => (b.onclick = () => setPage(b.dataset.page)));
$('#province-history-metric').onchange = renderProvinceHistory;
$('#map-metric').onchange = renderMap;
$('#kab-select').onchange = loadKab;
$('#kab-history-metric').onchange = renderKabHistory;
$('#comparison-metric').onchange = renderComparison;
$('#table-search').oninput = () => {
  const q = $('#table-search').value.toLowerCase();
  $('#comparison-table tbody')
    .querySelectorAll('tr')
    .forEach(r => (r.style.display = r.innerText.toLowerCase().includes(q) ? '' : 'none'));
};

loadMeta().catch(e => {
  document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;inset:20px;background:white;padding:30px;z-index:99;color:#b91c1c">Gagal memuat aplikasi: ${e.message}</div>`);
});
