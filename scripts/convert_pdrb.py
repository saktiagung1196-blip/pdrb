import json
import re
import glob
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

SECTOR_MAP = {
    1: "A. Pertanian, Kehutanan, dan Perikanan",
    2: "B. Pertambangan dan Penggalian",
    3: "C. Industri Pengolahan",
    4: "D. Pengadaan Listrik dan Gas",
    5: "E. Pengadaan Air, Pengelolaan Sampah, Limbah dan Daur Ulang",
    6: "F. Konstruksi",
    7: "G. Perdagangan Besar dan Eceran; Reparasi Mobil dan Sepeda Motor",
    8: "H. Transportasi dan Pergudangan",
    9: "I. Penyediaan Akomodasi dan Makan Minum",
    10: "J. Informasi dan Komunikasi",
    11: "K. Jasa Keuangan dan Asuransi",
    12: "L. Real Estate",
    13: "M, N. Jasa Perusahaan",
    14: "O. Administrasi Pemerintahan, Pertahanan dan Jaminan Sosial Wajib",
    15: "P. Jasa Pendidikan",
    16: "Q. Jasa Kesehatan dan Kegiatan Sosial",
    17: "R, S, T, U. Jasa lainnya",
}

ROMAN_OR_LETTER_TO_IDX = {
    "A": 1, "B": 2, "C": 3, "D": 4, "E": 5, "F": 6, "G": 7, "H": 8, "I": 9,
    "J": 10, "K": 11, "L": 12, "M, N": 13, "M,N": 13, "O": 14, "P": 15,
    "Q": 16, "R, S, T, U": 17, "R,S,T,U": 17,
}

REGION_ALIASES = {
    "RIAU": ("PROV", "Provinsi Riau", "1400"),
    "KUANTAN SINGINGI": ("KAB", "Kuantan Singingi", "1401"),
    "INDRAGIRI HULU": ("KAB", "Indragiri Hulu", "1402"),
    "INDRAGIRI HILIR": ("KAB", "Indragiri Hilir", "1403"),
    "PELALAWAN": ("KAB", "Pelalawan", "1404"),
    "SIAK": ("KAB", "Siak", "1405"),
    "KAMPAR": ("KAB", "Kampar", "1406"),
    "ROKAN HULU": ("KAB", "Rokan Hulu", "1407"),
    "BENGKALIS": ("KAB", "Bengkalis", "1408"),
    "ROKAN HILIR": ("KAB", "Rokan Hilir", "1409"),
    "KEPULAUAN MERANTI": ("KAB", "Kepulauan Meranti", "1410"),
    "PEKANBARU": ("KAB", "Pekanbaru", "1471"),
    "DUMAI": ("KAB", "Dumai", "1473"),
}

Q_INFO = {
    "Q1": (1, "Triwulan I", "TW I"),
    "Q2": (2, "Triwulan II", "TW II"),
    "Q3": (3, "Triwulan III", "TW III"),
    "Q4": (4, "Triwulan IV", "TW IV"),
}
Q_NAMES = ["Triwulan I", "Triwulan II", "Triwulan III", "Triwulan IV"]
Q_ORDER = {"Triwulan I": 1, "Triwulan II": 2, "Triwulan III": 3, "Triwulan IV": 4}

def clean_region_filename(wilayah: str) -> str:
    return re.sub(r"[^A-Za-z0-9_-]+", "_", wilayah)

def read_xlsx_safe(filepath: str):
    with zipfile.ZipFile(filepath, "r") as z:
        strings = []
        if "xl/sharedStrings.xml" in z.namelist():
            root = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in root:
                texts = [t.text or "" for t in si.iter() if t.tag.endswith("}t")]
                strings.append("".join(texts))
        sheet_files = sorted([n for n in z.namelist() if n.startswith("xl/worksheets/sheet")])
        sroot = ET.fromstring(z.read(sheet_files[0]))
        rows = []
        for row in sroot.iter():
            if row.tag.endswith("}row"):
                vals = []
                for c in row:
                    t = c.attrib.get("t")
                    v_el = next((ch for ch in c if ch.tag.endswith("}v")), None)
                    val = v_el.text if v_el is not None else None
                    if t == "s" and val is not None:
                        val = strings[int(val)].strip()
                    elif val is not None:
                        try:
                            val = float(val)
                        except ValueError:
                            val = val.strip()
                    vals.append(val)
                if any(v is not None and v != "" for v in vals):
                    rows.append(vals)
    return rows

def detect_region_and_unit(raw_rows, filepath: str):
    title = str(raw_rows[0][0]) if raw_rows and raw_rows[0] else ""
    combined = f"{title} {Path(filepath).name}".upper()
    unit_mult = 1000.0 if ("MILYAR" in combined or "MILIAR" in combined) else 1.0
    compact = re.sub(r"\s+", "", combined)
    for key, info in REGION_ALIASES.items():
        if key.replace(" ", "") in compact:
            return info[0], info[1], info[2], unit_mult
    return None, None, None, unit_mult

def parse_table(raw_rows, unit_mult: float):
    hdr = raw_rows[1]
    out = {}
    for r in raw_rows[2:]:
        padded = r + [None] * (len(hdr) - len(r))
        cat = str(padded[0]).strip()
        vals = {
            str(hdr[i]).strip(): (float(padded[i]) * unit_mult) if isinstance(padded[i], (int, float)) else None
            for i in range(1, len(hdr))
        }
        up_cat = cat.upper()
        if "P D R B" in up_cat or up_cat == "PDRB":
            out["TOTAL"] = vals
            continue

        parts = [p.strip() for p in cat.split(".")]
        first_tok = parts[0]
        if first_tok.isdigit() and int(first_tok) in SECTOR_MAP:
            out[int(first_tok)] = vals
        elif first_tok.upper() in ROMAN_OR_LETTER_TO_IDX and (len(parts) < 2 or not parts[1].isdigit()):
            out[ROMAN_OR_LETTER_TO_IDX[first_tok.upper()]] = vals
    return out, [str(h).strip() for h in hdr[1:]]

def match_sector_idx(name: str):
    prefix = name.split(".")[0].strip()
    for idx, full_name in SECTOR_MAP.items():
        if full_name.split(".")[0].strip() == prefix:
            return idx
    return None

def resolve_meta_kab_name(base_name: str, meta_kabs: list) -> str:
    for mk in meta_kabs:
        if base_name.lower() in mk.lower():
            return mk
    return base_name

def rebuild_history_rates(hist_map: dict):
    sorted_keys = sorted(hist_map.keys(), key=lambda x: (x[0], Q_ORDER[x[1]]))
    out = []
    for yr, qname in sorted_keys:
        qnum = Q_ORDER[qname]
        qshort = ["TW I", "TW II", "TW III", "TW IV"][qnum - 1]
        entry = dict(hist_map[(yr, qname)])
        tot_adhk = entry.get("adhk")
        if tot_adhk is not None:
            prev_yoy = hist_map.get((yr - 1, qname), {}).get("adhk")
            if prev_yoy:
                entry["yoy"] = ((tot_adhk / prev_yoy) - 1.0) * 100.0
            prev_q_key = (yr - 1, "Triwulan IV") if qnum == 1 else (yr, Q_NAMES[qnum - 2])
            prev_qoq = hist_map.get(prev_q_key, {}).get("adhk")
            if prev_qoq:
                entry["qoq"] = ((tot_adhk / prev_qoq) - 1.0) * 100.0
            curr_list = [hist_map.get((yr, Q_NAMES[i - 1]), {}).get("adhk") for i in range(1, qnum + 1)]
            prev_list = [hist_map.get((yr - 1, Q_NAMES[i - 1]), {}).get("adhk") for i in range(1, qnum + 1)]
            if all(v is not None for v in curr_list) and all(v is not None for v in prev_list):
                entry["ctc"] = ((sum(curr_list) / sum(prev_list)) - 1.0) * 100.0
        entry["period"] = f"{qshort} {yr}"
        entry["tahun"] = yr
        entry["triwulan"] = qname
        hist_map[(yr, qname)] = entry
        out.append(entry)
    return out

def normalize_pre2025_kab_units(data_dir: Path):
    """Konversi satuan Miliar Rp ke Juta Rp (x1000) untuk seluruh data kab/kota tahun < 2025 (aman jika dijalankan berkali-kali)."""
    for jf in sorted(data_dir.glob("kab_*.json")):
        try:
            c = json.loads(jf.read_text(encoding="utf-8"))
            yr = int(c.get("period", {}).get("year", 9999))
            kpi = c.get("kpi", {})
            # Jika tahun < 2025 dan nilai ADHB masih dalam skala Miliar (< 200.000), kalikan 1000 agar menjadi Juta Rp
            if yr < 2025 and (kpi.get("adhb") or 0) < 200000:
                if kpi.get("adhb") is not None:
                    kpi["adhb"] = float(kpi["adhb"]) * 1000.0
                if kpi.get("adhk") is not None:
                    kpi["adhk"] = float(kpi["adhk"]) * 1000.0
                for s in c.get("sectors", []):
                    if s.get("adhb") is not None:
                        s["adhb"] = float(s["adhb"]) * 1000.0
                    if s.get("adhk") is not None:
                        s["adhk"] = float(s["adhk"]) * 1000.0
                for s in c.get("categories", {}).get("adhb", []):
                    if s.get("nilai") is not None:
                        s["nilai"] = float(s["nilai"]) * 1000.0
                for s in c.get("categories", {}).get("adhk", []):
                    if s.get("nilai") is not None:
                        s["nilai"] = float(s["nilai"]) * 1000.0
                jf.write_text(json.dumps(c, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        except Exception:
            pass

    for mf in sorted(data_dir.glob("map_*.json")):
        try:
            parts = mf.stem.split("_")
            yr = int(parts[1])
            if yr < 2025:
                rows = json.loads(mf.read_text(encoding="utf-8"))
                changed = False
                for r in rows:
                    if (r.get("adhb") or 0) < 200000:
                        if r.get("adhb") is not None:
                            r["adhb"] = float(r["adhb"]) * 1000.0
                        if r.get("adhk") is not None:
                            r["adhk"] = float(r["adhk"]) * 1000.0
                        changed = True
                if changed:
                    mf.write_text(json.dumps(rows, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        except Exception:
            pass

def process_province(adhb_tbl, adhk_tbl, cols, data_dir: Path, all_periods_found: set):
    hist_map = {}
    sec_adhk_map = {}
    existing_jsons = sorted(data_dir.glob("provinsi_*.json"))
    for jf in existing_jsons:
        try:
            content = json.loads(jf.read_text(encoding="utf-8"))
            for h in content.get("history", []):
                hist_map[(int(h["tahun"]), h["triwulan"])] = dict(h)
            p_info = content.get("period", {})
            yr_f = int(p_info.get("year", 0))
            q_f = p_info.get("quarter", "")
            for i_fb, s in enumerate(content.get("sectors", []), start=1):
                s_idx = match_sector_idx(str(s.get("lapangan_usaha", ""))) or i_fb
                if s.get("adhk") is not None:
                    sec_adhk_map[(yr_f, q_f, s_idx)] = float(s["adhk"])
        except Exception:
            pass

    valid_qcols = sorted([
        c for c in cols
        if len(c) == 6 and c[4] == "Q"
        and adhb_tbl["TOTAL"].get(c) is not None
        and adhk_tbl["TOTAL"].get(c) is not None
    ])

    for qcol in valid_qcols:
        yr = int(qcol[:4])
        qnum, qname, qshort = Q_INFO[qcol[4:]]
        all_periods_found.add((yr, qname))
        for idx in range(1, 18):
            if adhk_tbl[idx].get(qcol) is not None:
                sec_adhk_map[(yr, qname, idx)] = float(adhk_tbl[idx][qcol])
        hist_map[(yr, qname)] = {
            "period": f"{qshort} {yr}",
            "tahun": yr,
            "triwulan": qname,
            "adhb": adhb_tbl["TOTAL"][qcol],
            "adhk": adhk_tbl["TOTAL"][qcol],
        }

    updated_history = rebuild_history_rates(hist_map)

    for jf in existing_jsons:
        content = json.loads(jf.read_text(encoding="utf-8"))
        content["history"] =
