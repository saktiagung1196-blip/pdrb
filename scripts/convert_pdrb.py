import json
import glob
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

def read_xlsx_safe(filepath: str):
    """Membaca sheet pertama dari file .xlsx secara aman tanpa terpengaruh error styles.xml."""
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

def main():
    excel_files = sorted(glob.glob("excel/*.xlsx"))
    if not excel_files:
        print("Tidak ada file .xlsx di folder excel/.")
        return

    out_dirs = [Path("docs/data"), Path("data")]
    for d in out_dirs:
        d.mkdir(parents=True, exist_ok=True)

    combined_output = {}

    for fp in excel_files:
        raw_rows = read_xlsx_safe(fp)
        if len(raw_rows) < 2:
            continue

        # Baris 0 = Judul tabel, Baris 1 = Header kolom (Kategori, 2026Q1, ...)
        table_title = str(raw_rows[0][0])
        headers = [str(h) if h is not None else f"col_{i}" for i, h in enumerate(raw_rows[1])]
        data_rows = raw_rows[2:]

        records = []
        for r in data_rows:
            # Samakan panjang baris dengan panjang header
            padded = r + [None] * (len(headers) - len(r))
            rec = {headers[i]: padded[i] for i in range(len(headers))}
            records.append(rec)

        key_name = Path(fp).stem
        combined_output[key_name] = {
            "judul": table_title,
            "cols": headers,
            "rows": [r + [None] * (len(headers) - len(r)) for r in data_rows],
            "records": records
        }

    for d in out_dirs:
        with open(d / "pdrb_data.json", "w", encoding="utf-8") as f:
            json.dump(combined_output, f, ensure_ascii=False, separators=(",", ":"))

    print(f"Berhasil mengonversi {len(combined_output)} file Excel ke pdrb_data.json.")

if __name__ == "__main__":
    main()
