"""
Rebuild mappings.json from already-uploaded documents.
Queries both services to list documents and matches them by filename.
"""
import json
from pathlib import Path
from rich.console import Console

from rag_benchmark.clients.morphik import MorphikClient
from rag_benchmark.clients.ragie import RagieClient

console = Console()

def main():
    docs_dir = Path("data/documents")
    doc_names = [f.stem for f in sorted(docs_dir.glob("*.txt"))]
    
    console.print(f"[bold]Looking for {len(doc_names)} documents...[/bold]")
    
    morphik_map = {}
    ragie_map = {}
    
    # Morphik - use list_documents
    try:
        morphik = MorphikClient()
        response = morphik.client.list_documents(limit=100)
        for doc in response.documents:
            # Match by filename stem
            fname = getattr(doc, "filename", None) or ""
            stem = Path(fname).stem if fname else ""
            if stem in doc_names:
                morphik_map[stem] = doc.external_id
        console.print(f"[green]Found {len(morphik_map)} Morphik documents[/green]")
    except Exception as e:
        console.print(f"[red]Morphik error: {e}[/red]")
    
    # Ragie - use HTTP API to list documents
    try:
        ragie = RagieClient()
        response = ragie.client.get(
            f"{ragie.BASE_URL}/documents",
            headers=ragie.headers,
            params={"page_size": 100}
        )
        response.raise_for_status()
        data = response.json()
        docs = data.get("documents", data) if isinstance(data, dict) else data
        for doc in docs:
            name = doc.get("name", "")
            stem = Path(name).stem if name else ""
            if stem in doc_names:
                ragie_map[stem] = doc["id"]
        console.print(f"[green]Found {len(ragie_map)} Ragie documents[/green]")
    except Exception as e:
        console.print(f"[red]Ragie error: {e}[/red]")
    
    # Save mappings
    mappings_path = Path("data/mappings.json")
    with open(mappings_path, "w") as f:
        json.dump({"morphik": morphik_map, "ragie": ragie_map}, f, indent=2)
    
    console.print(f"[bold green]Saved mappings to {mappings_path}[/bold green]")
    console.print(f"Morphik: {list(morphik_map.keys())}")
    console.print(f"Ragie: {list(ragie_map.keys())}")

if __name__ == "__main__":
    main()


