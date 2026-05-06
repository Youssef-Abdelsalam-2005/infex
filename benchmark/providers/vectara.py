import os
import time
import aiohttp
from pathlib import Path
import asyncio

VECTARA_API_KEY = os.getenv("VECTARA_API_KEY")
VECTARA_CUSTOMER_ID = os.getenv("VECTARA_CUSTOMER_ID")
VECTARA_CORPUS_ID = os.getenv("VECTARA_CORPUS_ID")
VECTARA_UPLOAD_URL = os.getenv("VECTARA_UPLOAD_URL")  # if your account provides a specific ingest endpoint

HEADERS = {"Authorization": f"Bearer {VECTARA_API_KEY}"} if VECTARA_API_KEY else {}

async def upload_and_wait(session: aiohttp.ClientSession, filepath: Path, poll_interval: float = 1.0, timeout: int = 300):
    """
    Upload file to Vectara ingestion endpoint. If VECTARA_UPLOAD_URL is not provided, this function
    tries a generic path and will rely on you to set VECTARA_UPLOAD_URL to match your account.
    """
    result = {
        "provider": "vectara",
        "filename": filepath.name,
        "file_size": filepath.stat().st_size,
        "upload_start": None,
        "upload_end": None,
        "ingest_start": None,
        "ingest_end": None,
        "notes": "",
    }

    if not VECTARA_UPLOAD_URL:
        result["notes"] = "VECTARA_UPLOAD_URL not set"
        return result

    # Build form -- many Vectara ingestion APIs expect customer_id & corpus_id
    result["upload_start"] = time.time()
    try:
        with open(filepath, "rb") as f:
            data = aiohttp.FormData()
            data.add_field("file", f, filename=filepath.name)
            if VECTARA_CUSTOMER_ID:
                data.add_field("customer_id", VECTARA_CUSTOMER_ID)
            if VECTARA_CORPUS_ID:
                data.add_field("corpus_id", VECTARA_CORPUS_ID)
            async with session.post(VECTARA_UPLOAD_URL, data=data, headers=HEADERS, timeout=120) as resp:
                respj = await resp.json()
    except Exception as e:
        result["upload_end"] = time.time()
        result["notes"] = f"upload error: {e}"
        return result
    result["upload_end"] = time.time()

    job_id = respj.get("job_id") or respj.get("id") or respj.get("document_id")
    if not job_id:
        result["notes"] = f"no job id in upload response: keys={list(respj.keys())}"
        return result

    # Poll for status - this guessed path may need to be changed to what Vectara returns for your account.
    status_url = f"{VECTARA_UPLOAD_URL.rstrip('/')}/status/{job_id}"
    start = time.time()
    result["ingest_start"] = start
    while time.time() - start < timeout:
        try:
            async with session.get(status_url, headers=HEADERS) as r:
                sj = await r.json()
        except Exception as e:
            result["notes"] += f" status poll error: {e}"
            await asyncio.sleep(poll_interval)
            continue
        status = sj.get("status") or sj.get("state")
        if status and str(status).lower() in ("completed", "ready", "processed", "succeeded", "available"):
            result["ingest_end"] = time.time()
            return result
        await asyncio.sleep(poll_interval)
    result["ingest_end"] = time.time()
    result["notes"] += " timeout waiting for ingest"
    return result
