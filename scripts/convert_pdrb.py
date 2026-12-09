import json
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

Q_INFO = {
    "Q1": (1, "Triwulan I", "TW I"),
    "Q2": (2, "Triwulan II", "TW II"),
    "Q3": (3, "Triwulan III", "TW III"),
    "Q4": (4, "Triwulan IV", "TW IV"),
}
Q_NAMES = ["Triwulan I", "Triwulan II", "Triwulan III", "Triwulan IV"]
Q_ORDER = {"Triwulan I": 1, "Triwulan II": 2, "Triwulan III": 3, "Triwulan IV": 4}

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

def parse_table(raw_rows):
    hdr = raw_rows[1]
    out = {}
    for r in raw_rows[2:]:
        padded = r + [None] * (len(hdr) - len(r))
        cat = str(padded[0]).strip()
        vals = {str(hdr[i]).strip(): padded[i] for i in range(1, len(hdr))}
        if "P D R B" in cat.upper() or cat.upper() == "PDRB":
            out["TOTAL"] = vals
        else:
            num = int(cat.split(".")[0])
            out[num] = vals
    return out, [str(h).strip() for h in hdr[1:]]

def main():
    adhb_files = sorted(glob.glob("excel/*ADHB*.xlsx") + glob.glob("excel/*3.1*.xlsx"))
    adhk_files = sorted(glob.glob("excel/*ADHK*.xlsx") + glob.glob("excel/*3.2*.xlsx"))

    if not adhb_files or not adhk_files:
        print("Pastikan file Excel Tabel 3.1 (ADHB) dan Tabel 3.2 (ADHK) berada di folder excel/.")
        return

    adhb_tbl, cols = parse_table(read_xlsx_safe(adhb_files[-1]))
    adhk_tbl, _ = parse_table(read_xlsx_safe(adhk_files[-1]))

    data_dir = Path("docs/data")
    data_dir.mkdir(parents=True, exist_ok=True)

    hist_map = {}
    existing_jsons = sorted(data_dir.glob("provinsi_*.json"))
    for jf in existing_jsons:
        try:
            content = json.loads(jf.read_text(encoding="utf-8"))
            for h in content.get("history", []):
                hist_map[(int(h["tahun"]), h["triwulan"])] = dict(h)
        except Exception:
            pass

    valid_qcols = [c for c in cols if len(c) == 6 and c[4] == "Q" and adhb_tbl["TOTAL"].get(c) is not None and adhk_tbl["TOTAL"].get(c) is not None]
    valid_qcols.sort()

    for qcol in valid_qcols:
        yr = int(qcol[:4])
        qcode = qcol[4:]
        qnum, qname, qshort = Q_INFO[qcode]
        tot_adhb = adhb_tbl["TOTAL"][qcol]
        tot_adhk = adhk_tbl["TOTAL"][qcol]

        prev_yoy = hist_map.get((yr - 1, qname), {}).get("adhk")
        yoy = ((tot_adhk / prev_yoy) - 1.0) * 100.0 if prev_yoy else None

        prev_q_key = (yr - 1, "Triwulan IV") if qnum == 1 else (yr, Q_NAMES[qnum - 2])
        prev_qoq = hist_map.get(prev_q_key, {}).get("adhk")
        qoq = ((tot_adhk / prev_qoq) - 1.0) * 100.0 if prev_qoq else None

        curr_list = [adhk_tbl["TOTAL"].get(f"{yr}Q{i}") for i in range(1, qnum + 1)]
        prev_list = [hist_map.get((yr - 1, Q_NAMES[i - 1]), {}).get("adhk") for i in range(1, qnum + 1)]
        ctc = ((sum(curr_list) / sum(prev_list)) - 1.0) * 100.0 if all(curr_list) and all(prev_list) else None

        hist_map[(yr, qname)] = {
            "period": f"{qshort} {yr}",
            "tahun": yr,
            "triwulan": qname,
            "adhb": tot_adhb,
            "adhk": tot_adhk,
            "yoy": yoy,
            "qoq": qoq,
            "ctc": ctc
        }

    updated_history = [hist_map[k] for k in sorted(hist_map.keys(), key=lambda x: (x[0], Q_ORDER[x[1]]))]

    for jf in existing_jsons:
        content = json.loads(jf.read_text(encoding="utf-8"))
        content["history"] = updated_history
        jf.write_text(json.dumps(content, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    for qcol in valid_qcols:
        yr = int(qcol[:4])
        qcode = qcol[4:]
        qnum, qname, qshort = Q_INFO[qcode]
        prev_qcol = f"{yr}Q{qnum-1}" if qnum > 1 else None
        tot_adhb = adhb_tbl["TOTAL"][qcol]
        tot_adhk = adhk_tbl["TOTAL"][qcol]
        h_entry = hist_map[(yr, qname)]

        sectors = []
        for idx in range(1, 18):
            s_adhb = adhb_tbl[idx][qcol]
            s_adhk = adhk_tbl[idx][qcol]
            s_qoq = ((s_adhk / adhk_tbl[idx][prev_qcol]) - 1.0) * 100.0 if prev_qcol and adhk_tbl[idx].get(prev_qcol) else None
            sectors.append({
                "id": 1500 + (qnum * 20) + idx,
                "kode_wilayah": "1400",
                "wilayah": "Provinsi Riau",
                "tahun": yr,
                "triwulan": qname,
                "lapangan_usaha": SECTOR_MAP[idx],
                "adhb": s_adhb,
                "adhk": s_adhk,
                "qnum": qnum,
                "yoy": None,
                "qoq": s_qoq,
                "ctc": None,
                "distribusi": (s_adhb / tot_adhb) * 100.0,
                "distribusi_adhk": (s_adhk / tot_adhk) * 100.0
            })

        payload = {
            "period": {"year": yr, "quarter": qname, "label": f"{qshort} {yr}"},
            "kpi": {
                "adhb": tot_adhb,
                "adhk": tot_adhk,
                "yoy": h_entry["yoy"],
                "qoq": h_entry["qoq"],
                "ctc": h_entry["ctc"]
            },
            "sectors": sectors,
            "history": updated_history,
            "sog": {"Y-on-Y": [], "Q-to-Q": [], "C-to-C": []},
            "metric": "adhk"
        }

        out_file = data_dir / f"provinsi_{yr}_{qname.replace(' ', '_')}.json"
        out_file.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        print(f"Tersimpan: {out_file}")

if __name__ == "__main__":
    main()
