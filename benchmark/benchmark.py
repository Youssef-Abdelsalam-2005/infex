#!/usr/bin/env python3
"""
Entry point: run benchmark for providers that accept raw file uploads.

Usage:
  python benchmark.py file1.pdf file2.pdf
"""
import os
import sys
import csv
import asyncio
import time
from pathlib import Path
from dotenv import load_dotenv
import aiohttp

load_dotenv()

# Providers (local imports)
from providers import morphik, openai, ragie, vectara

PROVIDERS = [
    ("morphik", morphik),
    #("openai", openai),
    ("ragie", ragie),
    #("vectara", vectara),
]

CSV_OUT = "results.csv"

async def run_one_provider(session, provider_module, filepath):
    # Each provider exposes upload_and_wait(session, filepath) -> dict
    fn = getattr(provider_module, "upload_and_wait", None)
    if not fn:
        return {"provider": provider_module.__name__, "filename": filepath.name, "notes": "no upload function"}
    return await fn(session, filepath)

async def benchmark(files):
    results = []
    async with aiohttp.ClientSession() as session:
        for f in files:
            p = Path(f)
            if not p.exists():
                print(f"file not found: {p}")
                continue
            print(f"\n--- benchmarking file: {p.name} ({p.stat().st_size} bytes) ---")
            for name, mod in PROVIDERS:
                print(f"[{name}] uploading...", end="", flush=True)
                try:
                    r = await run_one_provider(session, mod, p)
                except Exception as e:
                    r = {"provider": name, "filename": p.name, "notes": f"exception: {e}"}
                # print summary for this provider
                upload_ms = None
                ingest_ms = None
                if r.get("upload_start") and r.get("upload_end"):
                    upload_ms = (r["upload_end"] - r["upload_start"]) * 1000.0
                if r.get("ingest_start") and r.get("ingest_end"):
                    ingest_ms = (r["ingest_end"] - r["ingest_start"]) * 1000.0
                print(" done.")
                print(f"    upload_ms: {upload_ms:.0f}" if upload_ms else "    upload_ms: -")
                print(f"    ingest_ms: {ingest_ms:.0f}" if ingest_ms else "    ingest_ms: -")
                if r.get("notes"):
                    print(f"    notes: {r['notes']}")
                results.append(r)
    return results

def save_csv(results, path=CSV_OUT):
    # gather fieldnames
    keys = set()
    for r in results:
        keys.update(r.keys())
    keys = sorted(list(keys))
    with open(path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=keys)
        writer.writeheader()
        for r in results:
            writer.writerow(r)
    print(f"\nSaved results to {path}")

def print_summary(results):
    by_provider = {}
    for r in results:
        by_provider.setdefault(r.get("provider","unknown"), []).append(r)
    print("\n--- Summary ---")
    for prov, items in by_provider.items():
        n = len(items)
        avg_upload = []
        avg_ingest = []
        for it in items:
            if it.get("upload_start") and it.get("upload_end"):
                avg_upload.append((it["upload_end"] - it["upload_start"]) * 1000.0)
            if it.get("ingest_start") and it.get("ingest_end"):
                avg_ingest.append((it["ingest_end"] - it["ingest_start"]) * 1000.0)
        def avg(l): return (sum(l)/len(l)) if l else None
        print(f"{prov}: files={n}, avg_upload_ms={avg(avg_upload):.0f}" if avg(avg_upload) else f"{prov}: files={n}, avg_upload_ms=-", end="")
        print(f", avg_ingest_ms={avg(avg_ingest):.0f}" if avg(avg_ingest) else ", avg_ingest_ms=-")

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python benchmark.py <file1> <file2> ...")
        sys.exit(1)
    files = sys.argv[1:]
    res = asyncio.run(benchmark(files))
    if res:
        save_csv(res)
        print_summary(res)
