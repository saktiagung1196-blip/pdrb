import json
import glob
import pandas as pd
from pathlib import Path

def clean_df(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df.columns = [str(c).strip() for c in df.columns]
    for col in df.select_dtypes(include=["object"]).columns:
        df[col] = df[col].apply(lambda x: x.strip() if isinstance(x, str) else x)
    return df.where(pd.notnull(df), None)

def main():
    excel_files = sorted(glob.glob("excel/*.xlsx"))
    if not excel_files:
        print("Tidak ada file .xlsx di folder excel/. Proses dilewati.")
        return

    out_dirs = [Path("docs/data"), Path("data")]
    for d in out_dirs:
        d.mkdir(parents=True, exist_ok=True)

    latest_excel = excel_files[-1]
    print(f"Memproses file Excel: {latest_excel}")

    xls = pd.ExcelFile(latest_excel)
    all_sheets_payload = {}

    for sheet_name in xls.sheet_names:
        df = pd.read_excel(xls, sheet_name=sheet_name)
        df_clean = clean_df(df)
        sheet_payload = {
            "cols": list(df_clean.columns),
            "rows": df_clean.values.tolist()
        }
        all_sheets_payload[sheet_name] = sheet_payload

        safe_name = sheet_name.lower().replace(" ", "_").replace("/", "_")
        for d in out_dirs:
            with open(d / f"{safe_name}.json", "w", encoding="utf-8") as f:
                json.dump(sheet_payload, f, ensure_ascii=False, separators=(",", ":"))

    for d in out_dirs:
        with open(d / "pdrb_data.json", "w", encoding="utf-8") as f:
            json.dump(all_sheets_payload, f, ensure_ascii=False, separators=(",", ":"))

    print(f"Selesai mengonversi {len(xls.sheet_names)} sheet ke JSON.")

if __name__ == "__main__":
    main()
