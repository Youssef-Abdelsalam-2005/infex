import os
from pathlib import Path
from morphik import Morphik

class MorphikClient:
    def __init__(self):
        uri = os.getenv("MORPHIK_URI") or os.getenv("MORPHIK_API_KEY")
        if not uri:
            raise ValueError("MORPHIK_URI or MORPHIK_API_KEY environment variable not set")
        
        self.client = Morphik(uri=uri)

    def ingest(self, file_path: str) -> str:
        """Ingest a file and return the document ID."""
        path = Path(file_path)
        response = self.client.ingest_file(file=path)
        # Document model has external_id, not id
        return response.external_id

    def wait_for_ready(self, doc_id: str, timeout: int = 300):
        """Wait for document to be processed."""
        self.client.wait_for_document_completion(document_id=doc_id, timeout_seconds=timeout)

    def retrieve(self, query: str, top_k: int = 10) -> list[str]:
        """Retrieve documents and return list of document IDs."""
        results = self.client.retrieve_chunks(query=query, k=top_k)
        
        seen = set()
        doc_ids = []
        for chunk in results:
            # Try to get document_id from the chunk
            did = getattr(chunk, "document_id", None) or getattr(chunk, "external_id", None)
            if did and did not in seen:
                doc_ids.append(did)
                seen.add(did)
        return doc_ids
