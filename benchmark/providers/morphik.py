import os
import time
import asyncio
import aiohttp
from pathlib import Path

MORPHIK_API_KEY = os.getenv("MORPHIK_API_KEY")
MORPHIK_BASE_URL = "https://api.morphik.ai"

HEADERS = {"Authorization": f"Bearer {MORPHIK_API_KEY}"} if MORPHIK_API_KEY else {}

async def upload_and_wait(session: aiohttp.ClientSession, filepath: Path, poll_interval: float = 1.0, timeout: int = 300):
    """
    Upload file to Morphik and poll status.
    """
    result = {
        "provider": "morphik",
        "filename": filepath.name,
        "file_size": filepath.stat().st_size,
        "upload_start": None,
        "upload_end": None,
        "ingest_start": None,
        "ingest_end": None,
        "notes": "",
    }

    upload_url = f"{MORPHIK_BASE_URL}/ingest/file"
    
    result["upload_start"] = time.time()
    try:
        with open(filepath, "rb") as f:
            data = aiohttp.FormData()
            data.add_field("file", f, filename=filepath.name)
            # Optional: Add metadata if needed
            # data.add_field("metadata", '{"scope": "tutorial"}')
            
            async with session.post(upload_url, data=data, headers=HEADERS, timeout=120) as resp:
                respj = await resp.json()
    except Exception as e:
        result["upload_end"] = time.time()
        result["notes"] = f"upload error: {e}"
        return result
    result["upload_end"] = time.time()

    # Expecting an id field in response
    # Based on docs, it might be 'id' or 'external_id' depending on usage, checking 'id' first.
    file_id = respj.get("id") or respj.get("external_id")
    if not file_id:
        result["notes"] = f"no file id in upload response: keys={list(respj.keys())}"
        return result

    # Poll status endpoint
    # GET /documents/{id}/status
    status_url = f"{MORPHIK_BASE_URL}/documents/{file_id}/status"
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
        # 'completed' (or 'ready') indicates success
        if status and str(status).lower() in ("completed", "ready"):
            result["ingest_end"] = time.time()
            return result
            
        await asyncio.sleep(poll_interval)
    result["ingest_end"] = time.time()
    result["notes"] += " timeout waiting for ingest"
    return result

async def retrieve(session: aiohttp.ClientSession, query: str, top_k: int = 5):
    """
    Retrieve documents from Morphik.
    """
    url = f"{MORPHIK_BASE_URL}/query"
    payload = {"query": query, "k": top_k}
    async with session.post(url, json=payload, headers=HEADERS) as resp:
        if resp.status != 200:
            text = await resp.text()
            raise Exception(f"Morphik retrieval failed: {resp.status} {text}")
        return await resp.json()
