"""
Ablation study benchmark for Infex.

Tests the impact of individual optimizations by toggling them on/off:
  1. Caching: on vs off
  2. Chunking strategy: fixed vs recursive vs semantic
  3. Top-K values: 1, 3, 5, 10, 20
  4. Hybrid search keyword boosting: (measured via different query types)
  5. Collection filtering vs global search

Each test runs against the same ground-truth queries and measures both
accuracy (precision, recall, F1) and latency.
"""
import json
import time
import os
from pathlib import Path
from rich.console import Console
from rich.table import Table
from rich.progress import track
import httpx

from rag_benchmark.metrics import calculate_metrics

console = Console()

INFEX_URL = os.getenv("INFEX_API_URL", "http://localhost:4000")


def clear_redis_cache():
    """Attempt to flush the Redis cache DB (DB 1) via redis-cli."""
    import subprocess
    redis_host = os.getenv("REDIS_HOST", "localhost")
    try:
        subprocess.run(
            ["redis-cli", "-h", redis_host, "-n", "1", "FLUSHDB"],
            capture_output=True, timeout=5
        )
    except Exception:
        console.print("[yellow]Could not flush Redis cache (redis-cli not available). Results may include cached data.[/yellow]")


def ingest_with_strategy(client: httpx.Client, doc_dir: Path, strategy: str, collection_name: str) -> str | None:
    """Ingest all documents with a given chunking strategy into a named collection. Returns collection ID."""
    # Create collection
    resp = client.post(
        f"{INFEX_URL}/api/v1/collections",
        json={"name": collection_name, "description": f"Ablation test — {strategy} chunking"},
        timeout=30.0,
    )
    if resp.status_code not in (200, 201):
        # Collection might already exist
        resp2 = client.get(f"{INFEX_URL}/api/v1/collections", timeout=10.0)
        if resp2.status_code == 200:
            for c in resp2.json().get("collections", []):
                if c["name"] == collection_name:
                    return c["id"]
        console.print(f"[red]Failed to create collection {collection_name}: {resp.text}[/red]")
        return None

    collection_id = resp.json()["id"]

    doc_files = sorted(doc_dir.glob("*.txt"))
    job_ids = []

    for doc_file in track(doc_files, description=f"Ingesting ({strategy})..."):
        with open(doc_file, "rb") as f:
            files = {"files": (doc_file.name, f, "text/plain")}
            data = {"collection": collection_name, "chunking_strategy": strategy}
            resp = client.post(
                f"{INFEX_URL}/api/v1/ingest",
                files=files,
                data=data,
                timeout=60.0,
            )
        if resp.status_code == 200:
            job_ids.extend(resp.json().get("job_ids", []))

    # Wait for all jobs to complete
    console.print(f"  Waiting for {len(job_ids)} documents to process...")
    for job_id in job_ids:
        timeout = 300
        start = time.time()
        while time.time() - start < timeout:
            status_resp = client.get(f"{INFEX_URL}/api/v1/jobs/{job_id}", timeout=10.0)
            if status_resp.status_code == 200:
                status = status_resp.json().get("status", "unknown")
                if status in ("completed", "failed"):
                    break
            time.sleep(2)

    return collection_id


def run_queries(client: httpx.Client, queries: list[dict], collection: str | None = None, top_k: int = 10) -> list[dict]:
    """Run queries and return results with metrics."""
    ks = [1, 3, 5, 10]
    results = []

    for q_item in queries:
        query_text = q_item["query"]
        relevant_docs = q_item["relevant_docs"]

        payload: dict = {"query": query_text, "top_k": max(ks)}
        if collection:
            payload["collection"] = collection

        start = time.perf_counter()
        resp = client.post(f"{INFEX_URL}/api/v1/query", json=payload, timeout=30.0)
        latency = (time.perf_counter() - start) * 1000

        retrieved_names = []
        if resp.status_code == 200:
            for result in resp.json().get("results", []):
                doc = result.get("document")
                if doc:
                    stem = Path(doc.get("filename", "")).stem
                    if stem and stem not in retrieved_names:
                        retrieved_names.append(stem)

        for k in ks:
            metrics = calculate_metrics(retrieved_names, relevant_docs, k)
            results.append({
                "query": query_text,
                "k": k,
                "latency_ms": latency,
                "retrieved": retrieved_names[:k],
                "relevant": relevant_docs,
                **metrics,
            })

    return results


def summarize_results(results: list[dict], label: str) -> dict:
    """Summarize a set of results into averages by K."""
    summary = {"label": label, "by_k": {}}
    ks = sorted(set(r["k"] for r in results))
    for k in ks:
        k_results = [r for r in results if r["k"] == k]
        n = len(k_results)
        summary["by_k"][k] = {
            "avg_precision": sum(r["precision"] for r in k_results) / n if n else 0,
            "avg_recall": sum(r["recall"] for r in k_results) / n if n else 0,
            "avg_f1": sum(r["f1"] for r in k_results) / n if n else 0,
            "avg_latency_ms": sum(r["latency_ms"] for r in k_results) / n if n else 0,
            "count": n,
        }
    # Overall latency (deduplicated — one per query)
    unique_latencies = {}
    for r in results:
        if r["query"] not in unique_latencies:
            unique_latencies[r["query"]] = r["latency_ms"]
    lats = list(unique_latencies.values())
    summary["overall_latency"] = {
        "mean_ms": sum(lats) / len(lats) if lats else 0,
        "min_ms": min(lats) if lats else 0,
        "max_ms": max(lats) if lats else 0,
    }
    return summary


def print_comparison(summaries: list[dict]):
    """Print a comparison table of all ablation runs."""
    table = Table(title="Ablation Study Results")
    table.add_column("Configuration", style="bold")
    table.add_column("K")
    table.add_column("Avg P@K", justify="right")
    table.add_column("Avg R@K", justify="right")
    table.add_column("Avg F1@K", justify="right")
    table.add_column("Avg Latency (ms)", justify="right")

    for s in summaries:
        for k in sorted(s["by_k"].keys()):
            data = s["by_k"][k]
            table.add_row(
                s["label"],
                str(k),
                f"{data['avg_precision']:.3f}",
                f"{data['avg_recall']:.3f}",
                f"{data['avg_f1']:.3f}",
                f"{data['avg_latency_ms']:.1f}",
            )
        table.add_section()

    console.print(table)


def main():
    gt_path = Path("data/ground_truth.json")
    docs_dir = Path("data/documents")

    if not gt_path.exists() or not docs_dir.exists():
        console.print("[red]Data not found. Run 'uv run python -m rag_benchmark.generator' first.[/red]")
        return

    with open(gt_path) as f:
        gt_data = json.load(f)
    queries = gt_data["queries"]

    client = httpx.Client(timeout=120.0)
    all_summaries = []
    all_raw_results = {}

    console.print("[bold]═══ Infex Ablation Study ═══[/bold]\n")

    # ─── Test 1: Chunking Strategy Comparison ───
    console.print("[bold cyan]Test 1: Chunking Strategies[/bold cyan]")
    strategies = ["fixed", "recursive", "semantic"]

    for strategy in strategies:
        collection_name = f"ablation_{strategy}_{int(time.time())}"
        console.print(f"\n[bold]Strategy: {strategy}[/bold]")

        collection_id = ingest_with_strategy(client, docs_dir, strategy, collection_name)
        if not collection_id:
            console.print(f"[red]Skipping {strategy} — ingestion failed[/red]")
            continue

        # Clear cache before testing
        clear_redis_cache()
        time.sleep(1)

        results = run_queries(client, queries, collection=collection_name)
        summary = summarize_results(results, f"Chunking: {strategy}")
        all_summaries.append(summary)
        all_raw_results[f"chunking_{strategy}"] = results

        # Cleanup
        try:
            client.delete(f"{INFEX_URL}/api/v1/collections/{collection_id}", timeout=30.0)
        except Exception:
            pass

    # ─── Test 2: Caching Impact ───
    console.print("\n[bold cyan]Test 2: Cache Impact[/bold cyan]")

    # Cold (clear cache first)
    clear_redis_cache()
    time.sleep(1)
    console.print("  Running cold queries...")
    cold_results = run_queries(client, queries)
    cold_summary = summarize_results(cold_results, "Cache: OFF (cold)")
    all_summaries.append(cold_summary)
    all_raw_results["cache_cold"] = cold_results

    # Warm (queries should now be cached)
    console.print("  Running warm queries (cached)...")
    warm_results = run_queries(client, queries)
    warm_summary = summarize_results(warm_results, "Cache: ON (warm)")
    all_summaries.append(warm_summary)
    all_raw_results["cache_warm"] = warm_results

    # ─── Test 3: Top-K Sensitivity ───
    console.print("\n[bold cyan]Test 3: Top-K Sensitivity[/bold cyan]")
    clear_redis_cache()
    time.sleep(1)

    for top_k in [1, 3, 5, 10, 20]:
        console.print(f"  Testing top_k={top_k}...")
        results = []
        for q_item in queries:
            payload = {"query": q_item["query"], "top_k": top_k}
            start = time.perf_counter()
            resp = client.post(f"{INFEX_URL}/api/v1/query", json=payload, timeout=30.0)
            latency = (time.perf_counter() - start) * 1000

            retrieved_names = []
            if resp.status_code == 200:
                for result in resp.json().get("results", []):
                    doc = result.get("document")
                    if doc:
                        stem = Path(doc.get("filename", "")).stem
                        if stem and stem not in retrieved_names:
                            retrieved_names.append(stem)

            metrics = calculate_metrics(retrieved_names, q_item["relevant_docs"], top_k)
            results.append({
                "query": q_item["query"],
                "k": top_k,
                "latency_ms": latency,
                **metrics,
            })

        n = len(results)
        avg_p = sum(r["precision"] for r in results) / n
        avg_r = sum(r["recall"] for r in results) / n
        avg_f1 = sum(r["f1"] for r in results) / n
        avg_lat = sum(r["latency_ms"] for r in results) / n
        console.print(f"    P@{top_k}={avg_p:.3f}  R@{top_k}={avg_r:.3f}  F1={avg_f1:.3f}  Latency={avg_lat:.1f}ms")
        all_raw_results[f"topk_{top_k}"] = results

    # ─── Test 4: Query Types Analysis ───
    console.print("\n[bold cyan]Test 4: Query Type Analysis[/bold cyan]")
    clear_redis_cache()
    time.sleep(1)

    # Categorize queries by domain
    domain_keywords = {
        "policy": ["policy", "remote", "working hours"],
        "product": ["model", "reset", "range", "battery", "SmartHome"],
        "financial": ["revenue", "growth", "Q1", "Q2", "strategic"],
        "medical": ["drug", "dosage", "side effect", "taken"],
    }

    for domain, keywords in domain_keywords.items():
        domain_queries = [q for q in queries if any(kw.lower() in q["query"].lower() for kw in keywords)]
        if not domain_queries:
            continue

        results = run_queries(client, domain_queries)
        summary = summarize_results(results, f"Domain: {domain}")
        all_summaries.append(summary)
        all_raw_results[f"domain_{domain}"] = results

    # ─── Print Results ───
    print_comparison(all_summaries)

    # ─── Save ───
    results_dir = Path("results")
    results_dir.mkdir(exist_ok=True)

    with open(results_dir / "ablation_results.json", "w") as f:
        json.dump({
            "summaries": all_summaries,
            "raw": {k: v for k, v in all_raw_results.items()},
        }, f, indent=2, default=str)

    console.print(f"\n[green]Results saved to results/ablation_results.json[/green]")


if __name__ == "__main__":
    main()
