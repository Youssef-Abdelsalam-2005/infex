import os
import time
import aiohttp
from pathlib import Path
import asyncio

RAGIE_API_KEY = os.getenv("RAGIE_API_KEY")
RAGIE_BASE_URL = "https://api.ragie.ai"
RAGIE_UPLOAD_URL = f"{RAGIE_BASE_URL}/documents"

HEADERS = {"Authorization": f"Bearer {RAGIE_API_KEY}"} if RAGIE_API_KEY else {}

async def upload_and_wait(session: aiohttp.ClientSession, filepath: Path, poll_interval: float = 1.0, timeout: int = 300):
    """
    Upload file to Ragie and poll for ingestion.
    """
    result = {
        "provider": "ragie",
        "filename": filepath.name,
        "file_size": filepath.stat().st_size,
        "upload_start": None,
        "upload_end": None,
        "ingest_start": None,
        "ingest_end": None,
        "notes": "",
    }

    result["upload_start"] = time.time()
    try:
        with open(filepath, "rb") as f:
            data = aiohttp.FormData()
            data.add_field("file", f, filename=filepath.name)
            data.add_field("mode", "fast")
            # Optional: Add metadata if needed for filtering
            # data.add_field("metadata", '{"scope": "tutorial"}')
            
            async with session.post(RAGIE_UPLOAD_URL, data=data, headers=HEADERS, timeout=120) as resp:
                respj = await resp.json()
    except Exception as e:
        result["upload_end"] = time.time()
        result["notes"] = f"upload error: {e}"
        return result
    result["upload_end"] = time.time()

    # Expect id in response
    job_id = respj.get("id")
    if not job_id:
        result["notes"] = f"no job id in upload response: keys={list(respj.keys())}"
        return result

    # Poll endpoint: GET /documents/{id}
    status_url = f"{RAGIE_UPLOAD_URL}/{job_id}"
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
            
        status = sj.get("status")
        # 'ready' indicates the document is processed and available for retrieval
        if status and str(status).lower() == "ready":
            result["ingest_end"] = time.time()
            return result
            
        await asyncio.sleep(poll_interval)
    result["ingest_end"] = time.time()
    result["notes"] += " timeout waiting for ingest"
    return result

async def retrieve(session: aiohttp.ClientSession, query: str, top_k: int = 5):
    """
    Retrieve documents from Ragie.
    """
    url = f"{RAGIE_BASE_URL}/retrievals"
    payload = {"query": query, "top_k": top_k}
    async with session.post(url, json=payload, headers=HEADERS) as resp:
        if resp.status != 200:
            text = await resp.text()
            raise Exception(f"Ragie retrieval failed: {resp.status} {text}")
        return await resp.json()
