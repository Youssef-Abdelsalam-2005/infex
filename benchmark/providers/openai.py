import os
import time
import aiohttp
from pathlib import Path

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")

OPENAI_FILES_URL = "https://api.openai.com/v1/files"
HEADERS = {"Authorization": f"Bearer {OPENAI_API_KEY}"} if OPENAI_API_KEY else {}

async def upload_and_wait(session: aiohttp.ClientSession, filepath: Path, poll_interval: float = 1.0, timeout: int = 300):
    """
    Upload file to OpenAI Files API and poll GET /v1/files/{id}.
    """
    result = {
        "provider": "openai",
        "filename": filepath.name,
        "file_size": filepath.stat().st_size,
        "upload_start": None,
        "upload_end": None,
        "ingest_start": None,
        "ingest_end": None,
        "notes": "",
    }

    if not OPENAI_API_KEY:
        result["notes"] = "OPENAI_API_KEY not set"
        return result

    result["upload_start"] = time.time()
    try:
        with open(filepath, "rb") as f:
            data = aiohttp.FormData()
            data.add_field("file", f, filename=filepath.name)
            async with session.post(OPENAI_FILES_URL, headers=HEADERS, data=data, timeout=120) as resp:
                respj = await resp.json()
    except Exception as e:
        result["upload_end"] = time.time()
        result["notes"] = f"upload error: {e}"
        return result
    result["upload_end"] = time.time()

    file_id = respj.get("id")
    if not file_id:
        result["notes"] = f"no file id in upload response: keys={list(respj.keys())}"
        return result

    # Poll for availability (OpenAI files often are immediately available; this polls GET /v1/files/{id})
    get_url = f"{OPENAI_FILES_URL}/{file_id}"
    start = time.time()
    result["ingest_start"] = start
    while time.time() - start < timeout:
        try:
            async with session.get(get_url, headers=HEADERS) as r:
                sj = await r.json()
        except Exception as e:
            result["notes"] += f" status poll error: {e}"
            await asyncio.sleep(poll_interval)
            continue
        # OpenAI file metadata doesn't always have "status", treat presence as done
        if "id" in sj:
            result["ingest_end"] = time.time()
            return result
        await asyncio.sleep(poll_interval)
    result["ingest_end"] = time.time()
    result["notes"] += " timeout waiting for file availability"
    return result
