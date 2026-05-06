import os
import time
from pathlib import Path
import httpx

class RagieClient:
    BASE_URL = "https://api.ragie.ai"
    
    def __init__(self):
        api_key = os.getenv("RAGIE_API_KEY")
        if not api_key:
            raise ValueError("RAGIE_API_KEY environment variable not set")
        self.headers = {
            "Authorization": f"Bearer {api_key}"
        }
        self.client = httpx.Client(timeout=120.0)

    def ingest(self, file_path: str) -> str:
        """Ingest a file and return the document ID."""
        path = Path(file_path)
        with open(path, "rb") as f:
            files = {"file": (path.name, f, "text/plain")}
            data = {"mode": "fast"}
            response = self.client.post(
                f"{self.BASE_URL}/documents",
                headers=self.headers,
                files=files,
                data=data
            )
        response.raise_for_status()
        return response.json()["id"]

    def get_status(self, doc_id: str) -> str:
        """Get the status of a document."""
        response = self.client.get(
            f"{self.BASE_URL}/documents/{doc_id}",
            headers=self.headers
        )
        response.raise_for_status()
        return response.json()["status"]

    def wait_for_ready(self, doc_id: str, timeout: int = 300):
        """Wait for document to be ready."""
        start = time.time()
        while time.time() - start < timeout:
            status = self.get_status(doc_id)
            # Ready states: indexed, summary_indexed, keyword_indexed, ready
            if status in ("ready", "indexed", "summary_indexed", "keyword_indexed"):
                return
            if status == "failed":
                raise ValueError(f"Document {doc_id} failed processing")
            time.sleep(2)
        raise TimeoutError(f"Document {doc_id} not ready after {timeout}s (last status: {status})")

    def retrieve(self, query: str, top_k: int = 10, max_retries: int = 3) -> list[str]:
        """Retrieve documents and return list of document IDs."""
        for attempt in range(max_retries):
            response = self.client.post(
                f"{self.BASE_URL}/retrievals",
                headers={**self.headers, "Content-Type": "application/json"},
                json={"query": query, "top_k": top_k}
            )
            if response.status_code == 429:
                # Rate limited - wait and retry
                wait_time = 2 ** attempt  # Exponential backoff: 1s, 2s, 4s
                time.sleep(wait_time)
                continue
            response.raise_for_status()
            break
        else:
            response.raise_for_status()  # Raise the last error
            
        data = response.json()
        
        seen = set()
        doc_ids = []
        for chunk in data.get("scored_chunks", []):
            did = chunk.get("document_id")
            if did and did not in seen:
                doc_ids.append(did)
                seen.add(did)
        return doc_ids
