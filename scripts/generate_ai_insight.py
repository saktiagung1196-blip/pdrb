import glob
import json
import os
import time
from pathlib import Path
from google import genai

DATA_DIR = Path("docs/data")
OUT_FILE = DATA_DIR / "ai_insight.json"

def load_existing():
    if OUT_FILE.exists():
        return json.loads(OUT_FILE.read_text(encoding="utf-8"))
    return {}

def build_prompt(period_key, data_json):
    sample = json.dumps(data_json, ensure_ascii=False)[:14000]
    return f"""
Anda adalah analis ekonomi makro BPS Provinsi Riau.
Berdasarkan data PDRB Provinsi Riau periode {period_key} berikut, buat analisis tajam, ringkas, dan berbasis angka dalam Bahasa Indonesia.

Kembalikan HANYA format JSON valid (tanpa markdown ```json) dengan struktur:
{{
  "headline": "1 kalimat ringkasan kondisi utama ekonomi Riau",
  "tren_grafik": "1-2 kalimat analisis pola tren grafik historis (puncak, terendah, arah terakhir)",
  "penggerak_utama": "1-2 kalimat hubungan sektor pertumbuhan tertinggi, kontribusi terbesar, dan source of growth terbesar",
  "catatan_risiko": "1-2 kalimat sektor yang melambat/terkontraksi dan perlu dicermati",
  "implikasi": "1-2 kalimat catatan/implikasi singkat bagi perekonomian Riau"
}}

Data JSON:
{sample}
""".strip()

def generate_with_retry(client, prompt, retries=3, delay=15):
    for attempt in range(retries):
        try:
            return client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=prompt,
            )
        except Exception as e:
            msg = str(e)
            if ("503" in msg or "UNAVAILABLE" in msg) and attempt < retries - 1:
                print(f"Server sibuk (503), percobaan {attempt + 1}/{retries} gagal. Coba ulang dalam {delay} detik...")
                time.sleep(delay)
                continue
            raise

def main():
    api_key = os.environ["GEMINI_API_KEY"]
    client = genai.Client(api_key=api_key)

    insights = load_existing()
    json_files = sorted(glob.glob(str(DATA_DIR / "provinsi_*.json")))

    for fp in json_files:
        period_key = Path(fp).stem
        if period_key in insights:
            continue

        data_json = json.loads(Path(fp).read_text(encoding="utf-8"))
        prompt = build_prompt(period_key, data_json)

        resp = generate_with_retry(client, prompt)
        raw = resp.text.strip().removeprefix("```json").removesuffix("```").strip()
        insights[period_key] = json.loads(raw)
        print(f"Generated insight for {period_key}")

    OUT_FILE.write_text(json.dumps(insights, ensure_ascii=False, indent=2), encoding="utf-8")

if __name__ == "__main__":
    main()
