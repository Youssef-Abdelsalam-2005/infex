import os
import time
from pathlib import Path
import httpx

class InfexClient:
    """Client for the Infex RAG system."""
    
    def __init__(self):
        base_url = os.getenv("INFEX_API_URL", "http://localhost:4000/api/v1")
        self.base_url = base_url.rstrip("/")
        
        # Support authentication via API key
        self.api_key = os.getenv("INFEX_API_KEY")
        
        headers = {}
        
        if self.api_key:
            headers["Authorization"] = f"Bearer {self.api_key}"
        
        self.client = httpx.Client(timeout=120.0, headers=headers)
        self.collection_id = None
        
        # Create or get the benchmark collection
        self._setup_collection()
    
    def _setup_collection(self):
        """Create or get the benchmark collection."""
        collection_name = "benchmark"
        
        # Try to find existing collection
        response = self.client.get(f"{self.base_url}/collections")
        response.raise_for_status()
        data = response.json()
        
        # Handle both {"collections": [...]} and direct list
        collections = data.get("collections", data) if isinstance(data, dict) else data
        
        for collection in collections:
            if collection["name"] == collection_name:
                self.collection_id = collection["id"]
                return
        
        # Create new collection
        response = self.client.post(
            f"{self.base_url}/collections",
            json={
                "name": collection_name,
                "description": "Benchmark test collection"
            }
        )
        response.raise_for_status()
        self.collection_id = response.json()["id"]

    def ingest(self, file_path: str, metadata: dict | None = None) -> str:
        """Ingest a file and return the document ID."""
        path = Path(file_path)
        
        with open(path, "rb") as f:
            files = {"files": (path.name, f, "text/plain")}
            data = {
                "collection_id": self.collection_id,
                "chunking_strategy": "recursive",  # Use recursive for better chunking
            }
            if metadata:
                data["metadata"] = str(metadata)
            
            response = self.client.post(
                f"{self.base_url}/ingest",
                files=files,
                data=data
            )
        
        response.raise_for_status()
        result = response.json()
        # Returns {"job_ids": [...], ...}
        # For single file, take the first job_id which is the document ID
        return result["job_ids"][0]

    def get_status(self, doc_id: str) -> str:
        """Get the status of a document by checking the job."""
        response = self.client.get(f"{self.base_url}/jobs/{doc_id}")
        
        if response.status_code == 404:
            return "unknown"
        
        response.raise_for_status()
        job_data = response.json()
        
        # The API returns 'status', not 'state'
        status = job_data.get("status", "unknown")
        if status == "completed":
            return "completed"
        elif status == "failed":
            return "failed"
        else:
            return "processing"

    def wait_for_ready(self, doc_id: str, timeout: int = 300):
        """Wait for document to be ready."""
        start = time.time()
        while time.time() - start < timeout:
            status = self.get_status(doc_id)
            
            if status == "completed":
                # Give it a bit more time to ensure embeddings are done
                time.sleep(2)
                return
            if status == "failed":
                raise ValueError(f"Document {doc_id} failed processing")
            
            time.sleep(2)
        
        raise TimeoutError(f"Document {doc_id} not ready after {timeout}s")

    def retrieve(self, query: str, top_k: int = 10) -> list[str]:
        """Retrieve documents and return list of document IDs (filenames without extension)."""
        response = self.client.post(
            f"{self.base_url}/query",
            json={
                "query": query,
                "collection": self.collection_id,
                "top_k": top_k
            }
        )
        response.raise_for_status()
        data = response.json()
        
        # Extract unique document filenames
        seen = set()
        doc_ids = []
        
        for result in data.get("results", []):
            doc = result.get("document")
            if doc:
                filename = doc.get("filename", "")
                # Keep full filename to match ground truth format (e.g., "technical_support_guide.txt")
                if filename and filename not in seen:
                    doc_ids.append(filename)
                    seen.add(filename)
        
        return doc_ids
    
    def cleanup(self):
        """Clean up the benchmark collection and all its documents."""
        if self.collection_id:
            try:
                response = self.client.delete(f"{self.base_url}/collections/{self.collection_id}")
                response.raise_for_status()
            except Exception as e:
                print(f"Failed to cleanup collection: {e}")

