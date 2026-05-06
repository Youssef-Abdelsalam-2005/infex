"""
Latency breakdown benchmark for Infex.

Measures time spent in each stage of the query pipeline:
  1. Embedding the query
  2. Vector search in Qdrant
  3. Database lookups (chunks, documents)
  4. Reranking (if enabled)
  5. Total end-to-end

Also measures ingestion throughput per stage.
"""
import json
import time
import os
from pathlib import Path
from rich.console import Console
from rich.table import Table
from rich.progress import track
import httpx

console = Console()

INFEX_URL = os.getenv("INFEX_API_URL", "http://localhost:4000")
OLLAMA_URL = os.getenv("OLLAMA_URL", "http://localhost:11434")
QDRANT_URL = os.getenv("QDRANT_URL", "http://localhost:6333")


def measure_embedding_latency(client: httpx.Client, texts: list[str], runs: int = 5) -> dict:
    """Measure embedding latency by calling Ollama directly."""
    latencies = []
    for text in texts[:runs]:
        start = time.perf_counter()
        resp = client.post(
            f"{OLLAMA_URL}/api/embeddings",
            json={"model": "nomic-embed-text", "prompt": text},
            timeout=30.0,
        )
        elapsed = (time.perf_counter() - start) * 1000
        if resp.status_code == 200:
            latencies.append(elapsed)
    return {
        "mean_ms": sum(latencies) / len(latencies) if latencies else 0,
        "min_ms": min(latencies) if latencies else 0,
        "max_ms": max(latencies) if latencies else 0,
        "samples": len(latencies),
    }


def measure_vector_search_latency(client: httpx.Client, vectors: list[list[float]], runs: int = 5) -> dict:
    """Measure Qdrant search latency directly."""
    latencies = []
    for vector in vectors[:runs]:
        start = time.perf_counter()
        resp = client.post(
            f"{QDRANT_URL}/collections/questions/points/search",
            json={"vector": vector, "limit": 10, "with_payload": True},
            timeout=30.0,
        )
        elapsed = (time.perf_counter() - start) * 1000
        if resp.status_code == 200:
            latencies.append(elapsed)
    return {
        "mean_ms": sum(latencies) / len(latencies) if latencies else 0,
        "min_ms": min(latencies) if latencies else 0,
        "max_ms": max(latencies) if latencies else 0,
        "samples": len(latencies),
    }


def measure_e2e_query_latency(client: httpx.Client, queries: list[str], collection: str | None = None, top_k: int = 5) -> dict:
    """Measure end-to-end query latency through the API."""
    latencies = []
    for query in queries:
        payload: dict = {"query": query, "top_k": top_k}
        if collection:
            payload["collection"] = collection

        start = time.perf_counter()
        resp = client.post(
            f"{INFEX_URL}/api/v1/query",
            json=payload,
            timeout=30.0,
        )
        elapsed = (time.perf_counter() - start) * 1000
        if resp.status_code == 200:
            latencies.append(elapsed)
    return {
        "mean_ms": sum(latencies) / len(latencies) if latencies else 0,
        "min_ms": min(latencies) if latencies else 0,
        "max_ms": max(latencies) if latencies else 0,
        "p50_ms": sorted(latencies)[len(latencies) // 2] if latencies else 0,
        "p95_ms": sorted(latencies)[int(len(latencies) * 0.95)] if latencies else 0,
        "p99_ms": sorted(latencies)[int(len(latencies) * 0.99)] if latencies else 0,
        "samples": len(latencies),
    }


def measure_cached_query_latency(client: httpx.Client, queries: list[str], collection: str | None = None) -> dict:
    """Measure latency for cached queries (run each query twice, measure second)."""
    latencies = []
    for query in queries:
        payload: dict = {"query": query, "top_k": 5}
        if collection:
            payload["collection"] = collection

        # First call — populates cache
        client.post(f"{INFEX_URL}/api/v1/query", json=payload, timeout=30.0)
        time.sleep(0.1)

        # Second call — should hit cache
        start = time.perf_counter()
        resp = client.post(f"{INFEX_URL}/api/v1/query", json=payload, timeout=30.0)
        elapsed = (time.perf_counter() - start) * 1000
        if resp.status_code == 200:
            latencies.append(elapsed)
    return {
        "mean_ms": sum(latencies) / len(latencies) if latencies else 0,
        "min_ms": min(latencies) if latencies else 0,
        "max_ms": max(latencies) if latencies else 0,
        "samples": len(latencies),
    }


def measure_ingestion_throughput(client: httpx.Client, doc_dir: Path) -> dict:
    """Measure ingestion throughput — time to ingest and fully process documents."""
    doc_files = sorted(doc_dir.glob("*.txt"))
    if not doc_files:
        return {"error": "No documents found"}

    # Create a temporary collection
    collection_name = f"latency_bench_{int(time.time())}"
    resp = client.post(
        f"{INFEX_URL}/api/v1/collections",
        json={"name": collection_name, "description": "Latency benchmark temp collection"},
        timeout=30.0,
    )
    if resp.status_code not in (200, 201):
        return {"error": f"Failed to create collection: {resp.text}"}
    collection_id = resp.json()["id"]

    results = []
    total_bytes = 0

    for doc_file in track(doc_files, description="Ingesting for latency benchmark..."):
        file_size = doc_file.stat().st_size
        total_bytes += file_size

        start = time.perf_counter()
        with open(doc_file, "rb") as f:
            files = {"files": (doc_file.name, f, "text/plain")}
            data = {"collection": collection_name}
            resp = client.post(
                f"{INFEX_URL}/api/v1/ingest",
                files=files,
                data=data,
                timeout=60.0,
            )
        upload_time = (time.perf_counter() - start) * 1000

        if resp.status_code != 200:
            results.append({"file": doc_file.name, "error": resp.text})
            continue

        job_id = resp.json()["job_ids"][0]

        # Wait for processing to complete
        process_start = time.perf_counter()
        timeout = 300
        while time.perf_counter() - process_start < timeout:
            status_resp = client.get(f"{INFEX_URL}/api/v1/jobs/{job_id}", timeout=10.0)
            if status_resp.status_code == 200:
                status = status_resp.json().get("status", "unknown")
                if status == "completed":
                    break
                if status == "failed":
                    break
            time.sleep(1)
        process_time = (time.perf_counter() - process_start) * 1000
        total_time = upload_time + process_time

        results.append({
            "file": doc_file.name,
            "size_bytes": file_size,
            "upload_ms": round(upload_time, 2),
            "processing_ms": round(process_time, 2),
            "total_ms": round(total_time, 2),
            "status": status if status_resp.status_code == 200 else "unknown",
        })

    # Cleanup
    try:
        client.delete(f"{INFEX_URL}/api/v1/collections/{collection_id}", timeout=30.0)
    except Exception:
        pass

    completed = [r for r in results if r.get("status") == "completed"]
    return {
        "documents": results,
        "total_docs": len(doc_files),
        "completed": len(completed),
        "total_bytes": total_bytes,
        "avg_upload_ms": sum(r["upload_ms"] for r in completed) / len(completed) if completed else 0,
        "avg_processing_ms": sum(r["processing_ms"] for r in completed) / len(completed) if completed else 0,
        "avg_total_ms": sum(r["total_ms"] for r in completed) / len(completed) if completed else 0,
        "throughput_docs_per_min": (len(completed) / (sum(r["total_ms"] for r in completed) / 60000)) if completed else 0,
    }


def main():
    client = httpx.Client(timeout=60.0)

    # Load queries
    gt_path = Path("data/ground_truth.json")
    if not gt_path.exists():
        console.print("[red]Ground truth not found. Run generator first.[/red]")
        return

    with open(gt_path) as f:
        gt_data = json.load(f)
    query_texts = [q["query"] for q in gt_data["queries"]]

    console.print("[bold]═══ Infex Latency Breakdown Benchmark ═══[/bold]\n")

    # 1. Embedding latency
    console.print("[bold]1. Embedding Latency (Ollama nomic-embed-text)[/bold]")
    embed_results = measure_embedding_latency(client, query_texts, runs=len(query_texts))
    console.print(f"   Mean: {embed_results['mean_ms']:.2f}ms | Min: {embed_results['min_ms']:.2f}ms | Max: {embed_results['max_ms']:.2f}ms\n")

    # 2. Get some vectors for search testing
    console.print("[bold]2. Vector Search Latency (Qdrant HNSW)[/bold]")
    vectors = []
    for text in query_texts[:10]:
        resp = client.post(
            f"{OLLAMA_URL}/api/embeddings",
            json={"model": "nomic-embed-text", "prompt": text},
            timeout=30.0,
        )
        if resp.status_code == 200:
            vectors.append(resp.json()["embedding"])
    search_results = measure_vector_search_latency(client, vectors, runs=len(vectors))
    console.print(f"   Mean: {search_results['mean_ms']:.2f}ms | Min: {search_results['min_ms']:.2f}ms | Max: {search_results['max_ms']:.2f}ms\n")

    # 3. End-to-end query latency (cold — no cache)
    console.print("[bold]3. End-to-End Query Latency (Cold — No Cache)[/bold]")
    # Clear caches by using unique queries won't help; just measure
    e2e_results = measure_e2e_query_latency(client, query_texts)
    console.print(f"   Mean: {e2e_results['mean_ms']:.2f}ms | P50: {e2e_results['p50_ms']:.2f}ms | P95: {e2e_results['p95_ms']:.2f}ms | P99: {e2e_results['p99_ms']:.2f}ms\n")

    # 4. Cached query latency
    console.print("[bold]4. Cached Query Latency[/bold]")
    cached_results = measure_cached_query_latency(client, query_texts[:10])
    console.print(f"   Mean: {cached_results['mean_ms']:.2f}ms | Min: {cached_results['min_ms']:.2f}ms | Max: {cached_results['max_ms']:.2f}ms\n")

    # 5. Ingestion throughput
    docs_dir = Path("data/documents")
    if docs_dir.exists():
        console.print("[bold]5. Ingestion Throughput[/bold]")
        ingest_results = measure_ingestion_throughput(client, docs_dir)
        console.print(f"   Avg upload: {ingest_results['avg_upload_ms']:.0f}ms | Avg processing: {ingest_results['avg_processing_ms']:.0f}ms")
        console.print(f"   Throughput: {ingest_results['throughput_docs_per_min']:.1f} docs/min\n")
    else:
        ingest_results = {}

    # Summary table
    summary = Table(title="Latency Breakdown Summary")
    summary.add_column("Stage", style="bold")
    summary.add_column("Mean (ms)", justify="right")
    summary.add_column("Min (ms)", justify="right")
    summary.add_column("Max (ms)", justify="right")

    summary.add_row("Query Embedding", f"{embed_results['mean_ms']:.1f}", f"{embed_results['min_ms']:.1f}", f"{embed_results['max_ms']:.1f}")
    summary.add_row("Vector Search", f"{search_results['mean_ms']:.1f}", f"{search_results['min_ms']:.1f}", f"{search_results['max_ms']:.1f}")
    summary.add_row("E2E Query (cold)", f"{e2e_results['mean_ms']:.1f}", f"{e2e_results['min_ms']:.1f}", f"{e2e_results['max_ms']:.1f}")
    summary.add_row("E2E Query (cached)", f"{cached_results['mean_ms']:.1f}", f"{cached_results['min_ms']:.1f}", f"{cached_results['max_ms']:.1f}")

    # Inferred DB + assembly time
    db_overhead = max(0, e2e_results["mean_ms"] - embed_results["mean_ms"] - search_results["mean_ms"])
    summary.add_row("DB + Assembly (inferred)", f"{db_overhead:.1f}", "—", "—")

    console.print(summary)

    # Save results
    results_dir = Path("results")
    results_dir.mkdir(exist_ok=True)

    output = {
        "embedding": embed_results,
        "vector_search": search_results,
        "e2e_cold": e2e_results,
        "e2e_cached": cached_results,
        "db_overhead_inferred_ms": round(db_overhead, 2),
        "ingestion": ingest_results,
    }

    with open(results_dir / "latency_breakdown.json", "w") as f:
        json.dump(output, f, indent=2)

    console.print(f"\n[green]Results saved to results/latency_breakdown.json[/green]")


if __name__ == "__main__":
    main()
