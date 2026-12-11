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

EXP_MAP = {
    1: "1. Pengeluaran Konsumsi Rumah Tangga",
    2: "2. Pengeluaran Konsumsi LNPRT",
    3: "3. Pengeluaran Konsumsi Pemerintah",
    4: "4. Pembentukan Modal Tetap Bruto",
    5: "5. Perubahan Inventori",
    6: "6. Ekspor Luar Negeri",
    7: "7. Impor Luar Negeri (-)",
    8: "8. Net Ekspor Antar Daerah",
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

def col_to_idx(ref: str) -> int:
    letters = "".join(ch for ch in ref if ch.isalpha())
    n = 0
    for ch in letters:
        n = n * 26 + (ord(ch.upper()) - ord("A") + 1)
    return max(0, n - 1)

def read_xlsx_all_sheets(filepath: str):
    sheets_out = []
    with zipfile.ZipFile(filepath, "r") as z:
        strings = []
        if "xl/sharedStrings.xml" in z.namelist():
            root = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in root:
                texts = [t.text or "" for t in si.iter() if t.tag.endswith("}t")]
                strings.append("".join(texts))
        sheet_files = sorted([n for n in z.namelist() if n.startswith("xl/worksheets/sheet")])
        for sf in sheet_files:
            sroot = ET.fromstring(z.read(sf))
            rows = []
            for row in sroot.iter():
                if row.tag.endswith("}row"):
                    row_dict = {}
                    max_c = 0
                    for c in row:
                        ref = c.attrib.get("r", "")
                        ci = col_to_idx(ref) if ref else len(row_dict)
                        max_c = max(max_c, ci)
                        t = c.attrib.get("t")
                        v_el = next((ch for ch in c if ch.tag.endswith("}v")), None)
                        val = v_el.text if v_el is not None else None
                        if t == "s" and val is not None:
                            val = strings[int(val)].strip()
                        elif t == "inlineStr":
                            texts = [tx.text or "" for tx in c.iter() if tx.tag.endswith("}t")]
                            val = "".join(texts).strip()
                        elif val is not None:
                            try:
                                val = float(val)
                            except ValueError:
                                val = val.strip()
                        row_dict[ci] = val
                    vals = [row_dict.get(i) for i in range(max_c + 1)]
                    if any(v is not None and v != "" for v in vals):
                        rows.append(vals)
            if rows:
                sheets_out.append((sf, rows))
    return sheets_out

def detect_sheet_meta(raw_rows, filepath: str):
    r0_text = " ".join(str(x) for x in raw_rows[0] if x is not None) if raw_rows else ""
    combined = f"{r0_text} {Path(filepath).name}".upper()
    unit_mult = 1000.0 if ("MILYAR" in combined or "MILIAR" in combined) else 1.0
    approach = "PENGELUARAN" if "PENGELUARAN" in combined else "LAPANGAN_USAHA"
    price_type = None
    if "ADHB" in combined or "3.1" in combined or "BERLAKU" in combined:
        price_type = "adhb"
    elif "ADHK" in combined or "3.2" in combined or "KONSTAN" in combined:
        price_type = "adhk"

    compact = re.sub(r"\s+", "", combined)
    for key, info in REGION_ALIASES.items():
        if key.replace(" ", "") in compact:
            return info[0], info[1], info[2], unit_mult, approach, price_type
    if "PROVINSI" in combined:
        return "PROV", "Provinsi Riau", "1400", unit_mult, approach, price_type
    return None, None, None, unit_mult, approach, price_type

def parse_table(raw_rows, unit_mult: float, approach: str):
    hdr_idx = 1
    for i in range(min(5, len(raw_rows))):
        if any(isinstance(c, str) and re.match(r"^\d{4}Q[1-4]$", c.strip()) for c in raw_rows[i]):
            hdr_idx = i
            break
    hdr = raw_rows[hdr_idx]
    out = {}
    valid_map = EXP_MAP if approach == "PENGELUARAN" else SECTOR_MAP

    for r in raw_rows[hdr_idx + 1:]:
        padded = r + [None] * (len(hdr) - len(r))
        cat = str(padded[0] or "").strip()
        if not cat or cat.lower().startswith("catatan"):
            continue
        vals = {}
        for i in range(1, len(hdr)):
            col_name = str(hdr[i] or "").strip()
            if not col_name:
                continue
            cell = padded[i]
            if isinstance(cell, (int, float)):
                vals[col_name] = float(cell) * unit_mult
            else:
                vals[col_name] = None

        up_cat = cat.upper()
        if "P D R B" in up_cat or up_cat == "PDRB":
            out["TOTAL"] = vals
            continue

        parts = [p.strip() for p in cat.split(".")]
        first_tok = parts[0]
        if first_tok.isdigit() and int(first_tok) in valid_map:
            out[int(first_tok)] = vals
        elif approach == "LAPANGAN_USAHA" and first_tok.upper() in ROMAN_OR_LETTER_TO_IDX and (len(parts) < 2 or not parts[1].isdigit()):
            out[ROMAN_OR_LETTER_TO_IDX[first_tok.upper()]] = vals

    return out, [str(h).strip() for h in hdr[1:] if h is not None]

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
    for jf in sorted(data_dir.glob("kab_*.json")):
        try:
            c = json.loads(jf.read_text(encoding="utf-8"))
            yr = int(c.get("period", {}).get("year", 9999))
            kpi = c.get("kpi", {})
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

def process_pengeluaran(rtype: str, base_wil: str, wilayah: str, kode_wil: str, adhb_tbl, adhk_tbl, cols, data_dir: Path):
    valid_qcols = sorted([
        c for c in cols
        if len(c) == 6 and c[4] == "Q"
        and adhb_tbl.get("TOTAL", {}).get(c) is not None
        and adhk_tbl.get("TOTAL", {}).get(c) is not None
    ])
    if not valid_qcols:
        return

    w_clean = clean_region_filename(wilayah)
    tot_adhk_map = {}
    comp_adhk_map = {}

    for qcol in valid_qcols:
        yr = int(qcol[:4])
        _, qname, _ = Q_INFO[qcol[4:]]
        tot_adhk_map[(yr, qname)] = float(adhk_tbl["TOTAL"][qcol])
        for idx in range(1, 9):
            if idx in adhk_tbl and adhk_tbl[idx].get(qcol) is not None:
                comp_adhk_map[(yr, qname, idx)] = float(adhk_tbl[idx][qcol])

    for qcol in valid_qcols:
        yr = int(qcol[:4])
        qnum, qname, qshort = Q_INFO[qcol[4:]]
        key_str = f"{yr}_{qname.replace(' ', '_')}"
        target_json = (data_dir / f"provinsi_{key_str}.json") if rtype == "PROV" else (data_dir / f"kab_{key_str}_{w_clean}.json")
        if not target_json.exists():
            continue

        payload = json.loads(target_json.read_text(encoding="utf-8"))
        tot_adhb = float(adhb_tbl["TOTAL"][qcol])
        tot_adhk = float(adhk_tbl["TOTAL"][qcol])

        tot_prev_yoy = tot_adhk_map.get((yr - 1, qname))
        prev_q_key = (yr - 1, "Triwulan IV") if qnum == 1 else (yr, Q_NAMES[qnum - 2])
        tot_prev_qoq = tot_adhk_map.get(prev_q_key)
        tot_prev_ctc_list = [tot_adhk_map.get((yr - 1, Q_NAMES[i - 1])) for i in range(1, qnum + 1)]
        tot_prev_ctc = sum(tot_prev_ctc_list) if all(v is not None for v in tot_prev_ctc_list) else None

        items = []
        sog_yoy, sog_qoq, sog_ctc = [], [], []
        dist_adhb, dist_adhk, cat_yoy, cat_qoq, cat_ctc = [], [], [], [], []

        for idx in range(1, 9):
            if idx not in adhb_tbl or idx not in adhk_tbl:
                continue
            cname = EXP_MAP[idx]
            s_adhb = adhb_tbl[idx].get(qcol)
            s_adhk = adhk_tbl[idx].get(qcol)
            if s_adhb is None or s_adhk is None:
                continue

            sign = -1.0 if idx == 7 else 1.0

            prev_s_yoy = comp_adhk_map.get((yr - 1, qname, idx))
            s_yoy = ((s_adhk / prev_s_yoy) - 1.0) * 100.0 if prev_s_yoy else None
            sg_yoy = (sign * (s_adhk - prev_s_yoy) / tot_prev_yoy) * 100.0 if (prev_s_yoy is not None and tot_prev_yoy) else None

            prev_s_qoq = comp_adhk_map.get((prev_q_key[0], prev_q_key[1], idx))
            s_qoq = ((s_adhk / prev_s_qoq) - 1.0) * 100.0 if prev_s_qoq else None
            sg_qoq = (sign * (s_adhk - prev_s_qoq) / tot_prev_qoq) * 100.0 if (prev_s_qoq is not None and tot_prev_qoq) else None

            s_curr_list = [comp_adhk_map.get((yr, Q_NAMES[i - 1], idx)) for i in range(1, qnum + 1)]
            s_prev_list = [comp_adhk_map.get((yr - 1, Q_NAMES[i - 1], idx)) for i in range(1, qnum + 1)]
            if all(v is not None for v in s_curr_list) and all(v is not None for v in s_prev_list):
                sum_curr, sum_prev = sum(s_curr_list), sum(s_prev_list)
                s_ctc = ((sum_curr / sum_prev) - 1.0) * 100.0 if sum_prev else None
                sg_ctc = (sign * (sum_curr - sum_prev) / tot_prev_ctc) * 100.0 if tot_prev_ctc else None
            else:
                s_ctc, sg_ctc = None, None

            d_adhb = (sign * s_adhb / tot_adhb) * 100.0
            d_adhk = (sign * s_adhk / tot_adhk) * 100.0

            items.append({
                "lapangan_usaha": cname,
                "adhb": s_adhb,
                "adhk": s_adhk,
                "yoy": s_yoy,
                "qoq": s_qoq,
                "ctc": s_ctc,
                "distribusi": d_adhb,
                "distribusi_adhk": d_adhk,
            })
            dist_adhb.append({"lapangan_usaha": cname, "nilai": d_adhb})
            dist_adhk.append({"lapangan_usaha": cname, "nilai": d_adhk})
            if s_yoy is not None:
                cat_yoy.append({"lapangan_usaha": cname, "nilai": s_yoy})
            if s_qoq is not None:
                cat_qoq.append({"lapangan_usaha": cname, "nilai": s_qoq})
            if s_ctc is not None:
                cat_ctc.append({"lapangan_usaha": cname, "nilai": s_ctc})
            if sg_yoy is not None:
                sog_yoy.append({"lapangan_usaha": cname, "source_growth": sg_yoy})
            if sg_qoq is not None:
                sog_qoq.append({"lapangan_usaha": cname, "source_growth": sg_qoq})
            if sg_ctc is not None:
                sog_ctc.append({"lapangan_usaha": cname, "source_growth": sg_ctc})

        payload["pengeluaran"] = {
            "sectors": items,
            "categories": {
                "distribusi_adhb": dist_adhb,
                "distribusi_adhk": dist_adhk,
                "yoy": cat_yoy,
                "qoq": cat_qoq,
                "ctc": cat_ctc,
            },
            "sog": {
                "Y-on-Y": sog_yoy,
                "Q-to-Q": sog_qoq,
                "C-to-C": sog_ctc,
            },
        }
        target_json.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"[PENGELUARAN - {wilayah}] Berhasil menyisipkan data pengeluaran untuk {len(valid_qcols)} triwulan.")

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
        content["history"] = updated_history
        jf.write_text(json.dumps(content, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    for qcol in valid_qcols:
        yr = int(qcol[:4])
        qnum, qname, qshort = Q_INFO[qcol[4:]]
        tot_adhb = adhb_tbl["TOTAL"][qcol]
        tot_adhk = adhk_tbl["TOTAL"][qcol]
        h_entry = hist_map[(yr, qname)]

        tot_prev_yoy = hist_map.get((yr - 1, qname), {}).get("adhk")
        prev_q_key = (yr - 1, "Triwulan IV") if qnum == 1 else (yr, Q_NAMES[qnum - 2])
        tot_prev_qoq = hist_map.get(prev_q_key, {}).get("adhk")
        tot_prev_ctc_list = [hist_map.get((yr - 1, Q_NAMES[i - 1]), {}).get("adhk") for i in range(1, qnum + 1)]
        tot_prev_ctc = sum(tot_prev_ctc_list) if all(tot_prev_ctc_list) else None

        sectors = []
        sog_yoy, sog_qoq, sog_ctc = [], [], []

        for idx in range(1, 18):
            sec_name = SECTOR_MAP[idx]
            s_adhb = adhb_tbl[idx][qcol]
            s_adhk = adhk_tbl[idx][qcol]

            prev_s_yoy = sec_adhk_map.get((yr - 1, qname, idx))
            s_yoy = ((s_adhk / prev_s_yoy) - 1.0) * 100.0 if prev_s_yoy else None
            sg_yoy = ((s_adhk - prev_s_yoy) / tot_prev_yoy) * 100.0 if (prev_s_yoy is not None and tot_prev_yoy) else None

            prev_s_qoq = sec_adhk_map.get((prev_q_key[0], prev_q_key[1], idx))
            s_qoq = ((s_adhk / prev_s_qoq) - 1.0) * 100.0 if prev_s_qoq else None
            sg_qoq = ((s_adhk - prev_s_qoq) / tot_prev_qoq) * 100.0 if (prev_s_qoq is not None and tot_prev_qoq) else None

            s_curr_list = [sec_adhk_map.get((yr, Q_NAMES[i - 1], idx)) for i in range(1, qnum + 1)]
            s_prev_list = [sec_adhk_map.get((yr - 1, Q_NAMES[i - 1], idx)) for i in range(1, qnum + 1)]
            if all(v is not None for v in s_curr_list) and all(v is not None for v in s_prev_list):
                sum_curr, sum_prev = sum(s_curr_list), sum(s_prev_list)
                s_ctc = ((sum_curr / sum_prev) - 1.0) * 100.0 if sum_prev else None
                sg_ctc = ((sum_curr - sum_prev) / tot_prev_ctc) * 100.0 if tot_prev_ctc else None
            else:
                s_ctc, sg_ctc = None, None

            sectors.append({
                "id": 1500 + (qnum * 20) + idx,
                "kode_wilayah": "1400",
                "wilayah": "Provinsi Riau",
                "tahun": yr,
                "triwulan": qname,
                "lapangan_usaha": sec_name,
                "adhb": s_adhb,
                "adhk": s_adhk,
                "qnum": qnum,
                "yoy": s_yoy,
                "qoq": s_qoq,
                "ctc": s_ctc,
                "distribusi": (s_adhb / tot_adhb) * 100.0,
                "distribusi_adhk": (s_adhk / tot_adhk) * 100.0
            })
            if sg_yoy is not None:
                sog_yoy.append({"lapangan_usaha": sec_name, "source_growth": sg_yoy})
            if sg_qoq is not None:
                sog_qoq.append({"lapangan_usaha": sec_name, "source_growth": sg_qoq})
            if sg_ctc is not None:
                sog_ctc.append({"lapangan_usaha": sec_name, "source_growth": sg_ctc})

        out_file = data_dir / f"provinsi_{yr}_{qname.replace(' ', '_')}.json"
        existing_payload = json.loads(out_file.read_text(encoding="utf-8")) if out_file.exists() else {}
        payload = {
            "period": {"year": yr, "quarter": qname, "label": f"{qshort} {yr}"},
            "kpi": {
                "adhb": tot_adhb,
                "adhk": tot_adhk,
                "yoy": h_entry.get("yoy"),
                "qoq": h_entry.get("qoq"),
                "ctc": h_entry.get("ctc")
            },
            "sectors": sectors,
            "history": updated_history,
            "sog": {"Y-on-Y": sog_yoy, "Q-to-Q": sog_qoq, "C-to-C": sog_ctc},
            "metric": "adhk"
        }
        if "pengeluaran" in existing_payload:
            payload["pengeluaran"] = existing_payload["pengeluaran"]
        out_file.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"[PROVINSI] Tersimpan: {out_file}")

def process_kabkota(base_wil: str, wilayah: str, kode_wil: str, adhb_tbl, adhk_tbl, cols, data_dir: Path, all_periods_found: set):
    w_clean = clean_region_filename(wilayah)
    base_clean = clean_region_filename(base_wil)
    hist_map = {}
    sec_adhk_map = {}

    existing_kab_jsons = sorted(set(
        list(data_dir.glob(f"kab_*_{w_clean}.json")) +
        list(data_dir.glob(f"kab_*_{base_clean}.json"))
    ))

    for jf in existing_kab_jsons:
        try:
            content = json.loads(jf.read_text(encoding="utf-8"))
            p_info = content.get("period", {})
            yr_f = int(p_info.get("year", 0))
            q_f = p_info.get("quarter", "")
            tot_adhk_f = content.get("kpi", {}).get("adhk")
            if tot_adhk_f is not None:
                hist_map[(yr_f, q_f)] = {
                    "tahun": yr_f,
                    "triwulan": q_f,
                    "adhk": float(tot_adhk_f),
                    "adhb": content.get("kpi", {}).get("adhb")
                }

            cats = content.get("categories", {})
            for i_fb, s in enumerate(content.get("sectors", []), start=1):
                s_idx = match_sector_idx(str(s.get("lapangan_usaha", ""))) or i_fb
                if s.get("adhk") is not None:
                    sec_adhk_map[(yr_f, q_f, s_idx)] = float(s["adhk"])
            for i_fb, s in enumerate(cats.get("adhk", []), start=1):
                s_idx = match_sector_idx(str(s.get("lapangan_usaha", ""))) or i_fb
                if s.get("nilai") is not None:
                    sec_adhk_map[(yr_f, q_f, s_idx)] = float(s["nilai"])
            if tot_adhk_f is not None:
                for i_fb, s in enumerate(cats.get("distribusi_adhk", []), start=1):
                    s_idx = match_sector_idx(str(s.get("lapangan_usaha", ""))) or i_fb
                    if (yr_f, q_f, s_idx) not in sec_adhk_map and s.get("nilai") is not None:
                        sec_adhk_map[(yr_f, q_f, s_idx)] = (float(s["nilai"]) / 100.0) * float(tot_adhk_f)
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

    for jf in existing_kab_jsons:
        content = json.loads(jf.read_text(encoding="utf-8"))
        content["history"] = updated_history
        jf.write_text(json.dumps(content, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    for qcol in valid_qcols:
        yr = int(qcol[:4])
        qnum, qname, qshort = Q_INFO[qcol[4:]]
        key_str = f"{yr}_{qname.replace(' ', '_')}"
        tot_adhb = adhb_tbl["TOTAL"][qcol]
        tot_adhk = adhk_tbl["TOTAL"][qcol]
        h_entry = hist_map[(yr, qname)]

        tot_prev_yoy = hist_map.get((yr - 1, qname), {}).get("adhk")
        prev_q_key = (yr - 1, "Triwulan IV") if qnum == 1 else (yr, Q_NAMES[qnum - 2])
        tot_prev_qoq = hist_map.get(prev_q_key, {}).get("adhk")
        tot_prev_ctc_list = [hist_map.get((yr - 1, Q_NAMES[i - 1]), {}).get("adhk") for i in range(1, qnum + 1)]
        tot_prev_ctc = sum(tot_prev_ctc_list) if all(tot_prev_ctc_list) else None

        dist_adhb, dist_adhk = [], []
        cat_yoy, cat_qoq, cat_ctc = [], [], []
        sog_yoy, sog_qoq, sog_ctc = [], [], []
        sectors_raw = []

        for idx in range(1, 18):
            sec_name = SECTOR_MAP[idx]
            s_adhb = adhb_tbl[idx][qcol]
            s_adhk = adhk_tbl[idx][qcol]

            prev_s_yoy = sec_adhk_map.get((yr - 1, qname, idx))
            s_yoy = ((s_adhk / prev_s_yoy) - 1.0) * 100.0 if prev_s_yoy else None
            sg_yoy = ((s_adhk - prev_s_yoy) / tot_prev_yoy) * 100.0 if (prev_s_yoy is not None and tot_prev_yoy) else None

            prev_s_qoq = sec_adhk_map.get((prev_q_key[0], prev_q_key[1], idx))
            s_qoq = ((s_adhk / prev_s_qoq) - 1.0) * 100.0 if prev_s_qoq else None
            sg_qoq = ((s_adhk - prev_s_qoq) / tot_prev_qoq) * 100.0 if (prev_s_qoq is not None and tot_prev_qoq) else None

            s_curr_list = [sec_adhk_map.get((yr, Q_NAMES[i - 1], idx)) for i in range(1, qnum + 1)]
            s_prev_list = [sec_adhk_map.get((yr - 1, Q_NAMES[i - 1], idx)) for i in range(1, qnum + 1)]
            if all(v is not None for v in s_curr_list) and all(v is not None for v in s_prev_list):
                sum_curr, sum_prev = sum(s_curr_list), sum(s_prev_list)
                s_ctc = ((sum_curr / sum_prev) - 1.0) * 100.0 if sum_prev else None
                sg_ctc = ((sum_curr - sum_prev) / tot_prev_ctc) * 100.0 if tot_prev_ctc else None
            else:
                s_ctc, sg_ctc = None, None

            dist_adhb.append({"lapangan_usaha": sec_name, "nilai": (s_adhb / tot_adhb) * 100.0})
            dist_adhk.append({"lapangan_usaha": sec_name, "nilai": (s_adhk / tot_adhk) * 100.0})
            if s_yoy is not None:
                cat_yoy.append({"lapangan_usaha": sec_name, "nilai": s_yoy})
            if s_qoq is not None:
                cat_qoq.append({"lapangan_usaha": sec_name, "nilai": s_qoq})
            if s_ctc is not None:
                cat_ctc.append({"lapangan_usaha": sec_name, "nilai": s_ctc})

            if sg_yoy is not None:
                sog_yoy.append({"lapangan_usaha": sec_name, "source_growth": sg_yoy})
            if sg_qoq is not None:
                sog_qoq.append({"lapangan_usaha": sec_name, "source_growth": sg_qoq})
            if sg_ctc is not None:
                sog_ctc.append({"lapangan_usaha": sec_name, "source_growth": sg_ctc})

            sectors_raw.append({
                "lapangan_usaha": sec_name,
                "adhb": s_adhb,
                "adhk": s_adhk,
                "yoy": s_yoy,
                "qoq": s_qoq,
                "ctc": s_ctc
            })

        map_file = data_dir / f"map_{key_str}.json"
        map_rows = json.loads(map_file.read_text(encoding="utf-8")) if map_file.exists() else []
        map_by_w = {r["wilayah"]: r for r in map_rows}
        map_by_w[wilayah] = {
            "kode_wilayah": kode_wil,
            "wilayah": wilayah,
            "adhb": tot_adhb,
            "adhk": tot_adhk,
            "yoy": h_entry.get("yoy"),
            "qoq": h_entry.get("qoq"),
            "ctc": h_entry.get("ctc"),
            "kontribusi": 0.0
        }
        tot_12_adhb = sum(r.get("adhb", 0) or 0 for r in map_by_w.values())
        for r in map_by_w.values():
            r["kontribusi"] = ((r.get("adhb", 0) or 0) / tot_12_adhb) * 100.0 if tot_12_adhb else 0.0

        updated_map_rows = list(map_by_w.values())
        map_file.write_text(json.dumps(updated_map_rows, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

        comparison = [
            {
                "wilayah": r["wilayah"],
                "adhb": (r.get("adhb") or 0) / 1000.0,
                "adhk": (r.get("adhk") or 0) / 1000.0,
                "yoy": r.get("yoy"),
                "qoq": r.get("qoq"),
                "ctc": r.get("ctc")
            }
            for r in updated_map_rows
        ]

        out_kab = data_dir / f"kab_{key_str}_{w_clean}.json"
        existing_kab = json.loads(out_kab.read_text(encoding="utf-8")) if out_kab.exists() else {}
        contrib = map_by_w[wilayah]["kontribusi"]
        kab_payload = {
            "period": {"year": yr, "quarter": qname, "label": f"{qshort} {yr}"},
            "wilayah": wilayah,
            "kode_wilayah": kode_wil,
            "kpi": {
                "adhb": tot_adhb,
                "adhk": tot_adhk,
                "yoy": h_entry.get("yoy"),
                "qoq": h_entry.get("qoq"),
                "ctc": h_entry.get("ctc"),
                "contrib": contrib
            },
            "history": updated_history,
            "categories": {
                "distribusi_adhb": dist_adhb,
                "distribusi_adhk": dist_adhk,
                "yoy": cat_yoy,
                "qoq": cat_qoq,
                "ctc": cat_ctc
            },
            "sog": {
                "Y-on-Y": sog_yoy,
                "Q-to-Q": sog_qoq,
                "C-to-C": sog_ctc
            },
            "sectors": sectors_raw,
            "comparison": comparison
        }
        if "pengeluaran" in existing_kab:
            kab_payload["pengeluaran"] = existing_kab["pengeluaran"]

        out_kab.write_text(json.dumps(kab_payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"[{wilayah}] Tersimpan: {out_kab}")

def reconcile_all_existing_jsons(data_dir: Path, meta_kabs: list):
    for base_key, (_, base_wil, kode_wil) in REGION_ALIASES.items():
        if base_key == "RIAU":
            continue
        wilayah = resolve_meta_kab_name(base_wil, meta_kabs)
        w_clean = clean_region_filename(wilayah)
        base_clean = clean_region_filename(base_wil)

        files_by_period = {}
        for jf in sorted(set(list(data_dir.glob(f"kab_*_{w_clean}.json")) + list(data_dir.glob(f"kab_*_{base_clean}.json")))):
            try:
                c = json.loads(jf.read_text(encoding="utf-8"))
                yr = int(c["period"]["year"])
                qn = c["period"]["quarter"]
                files_by_period[(yr, qn)] = (jf, c)
            except Exception:
                pass

        if not files_by_period:
            continue

        hist_map = {}
        sec_adhk_map = {}
        for (yr, qn), (_, c) in files_by_period.items():
            kpi = c.get("kpi", {})
            tot_adhk_f = kpi.get("adhk")
            if tot_adhk_f is not None:
                hist_map[(yr, qn)] = {
                    "tahun": yr,
                    "triwulan": qn,
                    "adhb": kpi.get("adhb"),
                    "adhk": float(tot_adhk_f),
                }
            cats = c.get("categories", {})
            for i_fb, s in enumerate(c.get("sectors", []), start=1):
                s_idx = match_sector_idx(str(s.get("lapangan_usaha", ""))) or i_fb
                if s.get("adhk") is not None:
                    sec_adhk_map[(yr, qn, s_idx)] = float(s["adhk"])
            for i_fb, s in enumerate(cats.get("adhk", []), start=1):
                s_idx = match_sector_idx(str(s.get("lapangan_usaha", ""))) or i_fb
                if s.get("nilai") is not None:
                    sec_adhk_map[(yr, qn, s_idx)] = float(s["nilai"])
            if tot_adhk_f is not None:
                for i_fb, s in enumerate(cats.get("distribusi_adhk", []), start=1):
                    s_idx = match_sector_idx(str(s.get("lapangan_usaha", ""))) or i_fb
                    if (yr, qn, s_idx) not in sec_adhk_map and s.get("nilai") is not None:
                        sec_adhk_map[(yr, qn, s_idx)] = (float(s["nilai"]) / 100.0) * float(tot_adhk_f)

        updated_history = rebuild_history_rates(hist_map)

        for (yr, qn), (jf, c) in files_by_period.items():
            qnum = Q_ORDER[qn]
            h_entry = hist_map.get((yr, qn), {})
            c["wilayah"] = wilayah
            c["history"] = updated_history
            c["kpi"]["yoy"] = h_entry.get("yoy")
            c["kpi"]["qoq"] = h_entry.get("qoq")
            c["kpi"]["ctc"] = h_entry.get("ctc")

            tot_prev_yoy = hist_map.get((yr - 1, qn), {}).get("adhk")
            prev_q_key = (yr - 1, "Triwulan IV") if qnum == 1 else (yr, Q_NAMES[qnum - 2])
            tot_prev_qoq = hist_map.get(prev_q_key, {}).get("adhk")
            tot_prev_ctc_list = [hist_map.get((yr - 1, Q_NAMES[i - 1]), {}).get("adhk") for i in range(1, qnum + 1)]
            tot_prev_ctc = sum(tot_prev_ctc_list) if all(tot_prev_ctc_list) else None

            cat_yoy, cat_qoq, cat_ctc = [], [], []
            sog_yoy, sog_qoq, sog_ctc = [], [], []
            for s in c.get("sectors", []):
                sec_name = s["lapangan_usaha"]
                s_idx = match_sector_idx(sec_name)
                s_adhk = s.get("adhk")
                if not s_idx or s_adhk is None:
                    continue

                prev_s_yoy = sec_adhk_map.get((yr - 1, qn, s_idx))
                s_yoy = ((s_adhk / prev_s_yoy) - 1.0) * 100.0 if prev_s_yoy else None
                sg_yoy = ((s_adhk - prev_s_yoy) / tot_prev_yoy) * 100.0 if (prev_s_yoy is not None and tot_prev_yoy) else None

                prev_s_qoq = sec_adhk_map.get((prev_q_key[0], prev_q_key[1], s_idx))
                s_qoq = ((s_adhk / prev_s_qoq) - 1.0) * 100.0 if prev_s_qoq else None
                sg_qoq = ((s_adhk - prev_s_qoq) / tot_prev_qoq) * 100.0 if (prev_s_qoq is not None and tot_prev_qoq) else None

                s_curr_list = [sec_adhk_map.get((yr, Q_NAMES[i - 1], s_idx)) for i in range(1, qnum + 1)]
                s_prev_list = [sec_adhk_map.get((yr - 1, Q_NAMES[i - 1], s_idx)) for i in range(1, qnum + 1)]
                if all(v is not None for v in s_curr_list) and all(v is not None for v in s_prev_list):
                    sum_curr, sum_prev = sum(s_curr_list), sum(s_prev_list)
                    s_ctc = ((sum_curr / sum_prev) - 1.0) * 100.0 if sum_prev else None
                    sg_ctc = ((sum_curr - sum_prev) / tot_prev_ctc) * 100.0 if tot_prev_ctc else None
                else:
                    s_ctc, sg_ctc = None, None

                s["yoy"], s["qoq"], s["ctc"] = s_yoy, s_qoq, s_ctc
                if s_yoy is not None:
                    cat_yoy.append({"lapangan_usaha": sec_name, "nilai": s_yoy})
                if s_qoq is not None:
                    cat_qoq.append({"lapangan_usaha": sec_name, "nilai": s_qoq})
                if s_ctc is not None:
                    cat_ctc.append({"lapangan_usaha": sec_name, "nilai": s_ctc})
                if sg_yoy is not None:
                    sog_yoy.append({"lapangan_usaha": sec_name, "source_growth": sg_yoy})
                if sg_qoq is not None:
                    sog_qoq.append({"lapangan_usaha": sec_name, "source_growth": sg_qoq})
                if sg_ctc is not None:
                    sog_ctc.append({"lapangan_usaha": sec_name, "source_growth": sg_ctc})

            c.setdefault("categories", {})["yoy"] = cat_yoy
            c["categories"]["qoq"] = cat_qoq
            c["categories"]["ctc"] = cat_ctc
            c["sog"] = {"Y-on-Y": sog_yoy, "Q-to-Q": sog_qoq, "C-to-C": sog_ctc}

            target_path = data_dir / f"kab_{yr}_{qn.replace(' ', '_')}_{w_clean}.json"
            target_path.write_text(json.dumps(c, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

            key_str = f"{yr}_{qn.replace(' ', '_')}"
            map_file = data_dir / f"map_{key_str}.json"
            if map_file.exists():
                mrows = json.loads(map_file.read_text(encoding="utf-8"))
                for mr in mrows:
                    if base_wil.lower() in mr.get("wilayah", "").lower():
                        mr["wilayah"] = wilayah
                        mr["yoy"] = h_entry.get("yoy")
                        mr["qoq"] = h_entry.get("qoq")
                        mr["ctc"] = h_entry.get("ctc")
                map_file.write_text(json.dumps(mrows, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    for map_file in sorted(data_dir.glob("map_*.json")):
        key_str = map_file.stem.replace("map_", "")
        mrows = json.loads(map_file.read_text(encoding="utf-8"))
        comp = [
            {
                "wilayah": r["wilayah"],
                "adhb": (r.get("adhb") or 0) / 1000.0,
                "adhk": (r.get("adhk") or 0) / 1000.0,
                "yoy": r.get("yoy"),
                "qoq": r.get("qoq"),
                "ctc": r.get("ctc")
            }
            for r in mrows
        ]
        for kf in data_dir.glob(f"kab_{key_str}_*.json"):
            kc = json.loads(kf.read_text(encoding="utf-8"))
            kc["comparison"] = comp
            kf.write_text(json.dumps(kc, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

def main():
    data_dir = Path("docs/data")
    data_dir.mkdir(parents=True, exist_ok=True)
    meta_path = data_dir / "meta.json"
    meta = json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.exists() else {}
    meta_kabs = meta.get("kabupaten_kota", [])

    normalize_pre2025_kab_units(data_dir)

    grouped = {}
    for fp in sorted(glob.glob("excel/*.xlsx")):
        try:
            for sf, raw in read_xlsx_all_sheets(fp):
                rtype, base_wil, kode_wil, unit_mult, approach, price_type = detect_sheet_meta(raw, fp)
                if not rtype or not price_type:
                    continue
                wilayah = base_wil if rtype == "PROV" else resolve_meta_kab_name(base_wil, meta_kabs)
                tbl, cols = parse_table(raw, unit_mult, approach)
                grouped.setdefault((approach, rtype, base_wil, wilayah, kode_wil), {})[price_type] = (tbl, cols)
        except Exception as e:
            print(f"Lewati {fp}: {e}")

    all_periods_found = set()
    for (approach, rtype, base_wil, wilayah, kode_wil), pair in grouped.items():
        if "adhb" not in pair or "adhk" not in pair:
            print(f"Pasangan ADHB/ADHK belum lengkap untuk {wilayah} ({approach}), dilewati.")
            continue
        adhb_tbl, cols = pair["adhb"]
        adhk_tbl, _ = pair["adhk"]
        if approach == "LAPANGAN_USAHA":
            if rtype == "PROV":
                process_province(adhb_tbl, adhk_tbl, cols, data_dir, all_periods_found)
            else:
                process_kabkota(base_wil, wilayah, kode_wil, adhb_tbl, adhk_tbl, cols, data_dir, all_periods_found)

    reconcile_all_existing_jsons(data_dir, meta_kabs)

    for (approach, rtype, base_wil, wilayah, kode_wil), pair in grouped.items():
        if approach == "PENGELUARAN" and "adhb" in pair and "adhk" in pair:
            adhb_tbl, cols = pair["adhb"]
            adhk_tbl, _ = pair["adhk"]
            process_pengeluaran(rtype, base_wil, wilayah, kode_wil, adhb_tbl, adhk_tbl, cols, data_dir)

    if meta_path.exists() and all_periods_found:
        periods = meta.get("periods", [])
        existing_pairs = {(int(p["year"]), p["quarter"]) for p in periods}
        for yr, qname in sorted(all_periods_found, key=lambda x: (x[0], Q_ORDER[x[1]])):
            if (yr, qname) not in existing_pairs:
                qshort = {"Triwulan I": "TW I", "Triwulan II": "TW II", "Triwulan III": "TW III", "Triwulan IV": "TW IV"}[qname]
                periods.append({"year": yr, "quarter": qname, "label": f"{qshort} {yr}"})
                existing_pairs.add((yr, qname))
        periods.sort(key=lambda p: (int(p["year"]), Q_ORDER.get(p["quarter"], 9)))
        meta["periods"] = periods
        if periods:
            meta["latest"] = {"year": periods[-1]["year"], "quarter": periods[-1]["quarter"]}
        meta_path.write_text(json.dumps(meta, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"Updated meta.json -> latest: {meta['latest']}")

if __name__ == "__main__":
    main()
