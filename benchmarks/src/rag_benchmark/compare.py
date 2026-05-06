"""
Before/After comparison benchmark for RAG improvements.

Usage:
  # 1. First time: ingest benchmark documents + run baseline
  uv run python -m rag_benchmark.compare --run --ingest --label baseline --api-key infex_xxx

  # 2. Make changes to the system, then run again (no --ingest needed, docs already there)
  uv run python -m rag_benchmark.compare --run --label hybrid-search --api-key infex_xxx

  # 3. Generate comparison graphs
  uv run python -m rag_benchmark.compare --plot

  # Or compare specific snapshots:
  uv run python -m rag_benchmark.compare --plot --labels baseline hybrid-search
"""
import json
import time
import argparse
import os
from pathlib import Path
from datetime import datetime
from rich.console import Console
from rich.table import Table
from rich.progress import track
import httpx

from rag_benchmark.metrics import calculate_metrics

console = Console()

INFEX_URL = os.getenv("INFEX_API_URL", "http://localhost:4000")
SNAPSHOTS_DIR = Path("results/snapshots")
PLOTS_DIR = Path("results/plots")


def clear_redis_cache():
    """Flush Redis cache to ensure cold-start measurements."""
    import subprocess
    redis_host = os.getenv("REDIS_HOST", "localhost")
    try:
        subprocess.run(
            ["redis-cli", "-h", redis_host, "-n", "1", "FLUSHDB"],
            capture_output=True, timeout=5
        )
        console.print("[dim]Redis cache cleared[/dim]")
    except Exception:
        console.print("[yellow]Could not flush Redis cache[/yellow]")


BENCHMARK_COLLECTION = "benchmark"


def ingest_documents(client: httpx.Client, collection_name: str = BENCHMARK_COLLECTION) -> bool:
    """Upload benchmark documents to Infex and wait for processing to complete."""
    docs_dir = Path("data/documents")
    if not docs_dir.exists():
        console.print(f"[red]Documents directory not found: {docs_dir}[/red]")
        return False

    doc_files = sorted(docs_dir.glob("*.txt"))
    if not doc_files:
        console.print("[red]No .txt documents found in data/documents/[/red]")
        return False

    console.print(f"\n[bold]📤 Ingesting {len(doc_files)} documents into collection '{collection_name}'...[/bold]")

    # Create collection if it doesn't exist
    resp = client.get(f"{INFEX_URL}/api/v1/collections")
    if resp.status_code == 200:
        data = resp.json()
        collections = data.get("collections", data) if isinstance(data, dict) else data
        existing = [c for c in collections if c["name"] == collection_name]
        if existing:
            console.print(f"  Collection '{collection_name}' already exists — will add documents to it")
        else:
            resp = client.post(
                f"{INFEX_URL}/api/v1/collections",
                json={"name": collection_name, "description": "Benchmark test collection"}
            )
            if resp.status_code not in (200, 201):
                console.print(f"[red]Failed to create collection: {resp.text}[/red]")
                return False
            console.print(f"  Created collection '{collection_name}'")

    job_ids = []
    for doc_file in track(doc_files, description="Uploading..."):
        with open(doc_file, "rb") as f:
            files = {"files": (doc_file.name, f, "text/plain")}
            form_data = {
                "collection": collection_name,
                "chunking_strategy": "recursive",
            }
            resp = client.post(
                f"{INFEX_URL}/api/v1/ingest",
                files=files,
                data=form_data,
                timeout=60.0,
            )

        if resp.status_code == 200:
            ids = resp.json().get("job_ids", [])
            job_ids.extend(ids)
        else:
            console.print(f"[yellow]  Failed to upload {doc_file.name}: {resp.status_code} {resp.text}[/yellow]")

    if not job_ids:
        console.print("[red]No documents were uploaded successfully[/red]")
        return False

    # Wait for all documents to finish processing
    console.print(f"\n⏳ Waiting for {len(job_ids)} documents to process...")
    timeout = 600  # 10 minutes max
    start = time.time()
    pending = set(job_ids)

    while pending and (time.time() - start) < timeout:
        still_pending = set()
        for job_id in pending:
            try:
                resp = client.get(f"{INFEX_URL}/api/v1/jobs/{job_id}", timeout=10.0)
                if resp.status_code == 200:
                    status = resp.json().get("status", "unknown")
                    if status == "completed":
                        continue  # Done
                    elif status == "failed":
                        console.print(f"[red]  Document {job_id} failed processing[/red]")
                        continue  # Don't wait for failed ones
                    else:
                        still_pending.add(job_id)
                else:
                    still_pending.add(job_id)
            except Exception:
                still_pending.add(job_id)

        pending = still_pending
        if pending:
            elapsed = int(time.time() - start)
            console.print(f"  {len(pending)} documents still processing... ({elapsed}s elapsed)", end="\r")
            time.sleep(3)

    if pending:
        console.print(f"\n[yellow]⚠ {len(pending)} documents did not complete within timeout[/yellow]")
    else:
        console.print(f"\n[green]✅ All {len(job_ids)} documents processed successfully[/green]")

    # Give a moment for embeddings to be fully indexed
    time.sleep(2)
    return True


def run_benchmark(label: str, collection: str | None = None, api_key: str | None = None, ingest: bool = False):
    """Run the benchmark against Infex and save a snapshot."""
    gt_path = Path("data/ground_truth.json")
    if not gt_path.exists():
        console.print("[red]Ground truth not found at data/ground_truth.json[/red]")
        return

    with open(gt_path) as f:
        gt_data = json.load(f)
    queries = gt_data["queries"]

    # Resolve API key: CLI arg > env var
    resolved_key = api_key or os.getenv("INFEX_API_KEY")
    if not resolved_key:
        console.print("[red]API key required. Pass --api-key <key> or set INFEX_API_KEY env var[/red]")
        return

    # Check API health
    client = httpx.Client(timeout=120.0)
    client.headers["Authorization"] = f"Bearer {resolved_key}"

    try:
        resp = client.get(f"{INFEX_URL.replace('/api/v1', '')}/health", timeout=5)
        if resp.status_code != 200:
            resp = client.get(f"http://localhost:4000/health", timeout=5)
    except Exception as e:
        console.print(f"[red]API not reachable: {e}[/red]")
        console.print("Start the system with: docker compose up")
        return

    # Use provided collection or default benchmark collection
    bench_collection = collection or BENCHMARK_COLLECTION

    # Ingest documents if requested
    if ingest:
        if not ingest_documents(client, bench_collection):
            console.print("[red]Ingestion failed, aborting benchmark[/red]")
            return

    console.print(f"[bold]Running benchmark: '{label}'[/bold]")
    console.print(f"  Queries: {len(queries)}")
    console.print(f"  Collection: {bench_collection}")

    # Clear cache for fair comparison
    clear_redis_cache()
    time.sleep(1)

    ks = [1, 3, 5, 10]
    max_k = max(ks)
    results = []
    query_results = []  # Per-query detailed results

    for q_item in track(queries, description="Querying..."):
        query_text = q_item["query"]
        relevant_docs = q_item["relevant_docs"]

        payload: dict = {"query": query_text, "top_k": max_k, "collection": bench_collection}

        start = time.perf_counter()
        try:
            resp = client.post(f"{INFEX_URL}/api/v1/query", json=payload, timeout=30.0)
            latency = (time.perf_counter() - start) * 1000

            retrieved_names = []
            if resp.status_code == 200:
                for result in resp.json().get("results", []):
                    doc = result.get("document")
                    if doc:
                        filename = doc.get("filename", "")
                        if filename and filename not in retrieved_names:
                            retrieved_names.append(filename)
            else:
                latency = (time.perf_counter() - start) * 1000
                console.print(f"[yellow]Query failed ({resp.status_code}): {query_text[:50]}...[/yellow]")
        except Exception as e:
            latency = (time.perf_counter() - start) * 1000
            retrieved_names = []
            console.print(f"[red]Query error: {e}[/red]")

        # Per-query detail
        query_detail = {
            "id": q_item.get("id", ""),
            "query": query_text,
            "intent": q_item.get("intent", ""),
            "category": q_item.get("category", ""),
            "relevant_docs": relevant_docs,
            "retrieved_docs": retrieved_names,
            "latency_ms": latency,
        }
        query_results.append(query_detail)

        # Calculate metrics for each K
        for k in ks:
            metrics = calculate_metrics(retrieved_names, relevant_docs, k)
            results.append({
                "query": query_text,
                "k": k,
                "system": "Infex",
                "latency_ms": latency,
                **metrics
            })

        # Small delay between queries
        time.sleep(0.1)

    # Calculate summary metrics
    summary = {}
    for k in ks:
        k_results = [r for r in results if r["k"] == k]
        n = len(k_results)
        if n == 0:
            continue
        summary[f"k{k}"] = {
            "precision": sum(r["precision"] for r in k_results) / n,
            "recall": sum(r["recall"] for r in k_results) / n,
            "f1": sum(r["f1"] for r in k_results) / n,
        }

    # Latency stats (deduplicated per query)
    latencies = [qr["latency_ms"] for qr in query_results]
    latencies_sorted = sorted(latencies)
    n_lat = len(latencies_sorted)
    summary["latency"] = {
        "mean_ms": sum(latencies) / n_lat if n_lat else 0,
        "median_ms": latencies_sorted[n_lat // 2] if n_lat else 0,
        "p95_ms": latencies_sorted[int(n_lat * 0.95)] if n_lat else 0,
        "min_ms": min(latencies) if latencies else 0,
        "max_ms": max(latencies) if latencies else 0,
    }

    # Print results
    table = Table(title=f"Benchmark Results: {label}")
    table.add_column("K", justify="center")
    table.add_column("Precision@K", justify="right")
    table.add_column("Recall@K", justify="right")
    table.add_column("F1@K", justify="right")

    for k in ks:
        if f"k{k}" in summary:
            s = summary[f"k{k}"]
            table.add_row(
                str(k),
                f"{s['precision']:.3f}",
                f"{s['recall']:.3f}",
                f"{s['f1']:.3f}",
            )
    console.print(table)
    console.print(f"  Avg Latency: {summary['latency']['mean_ms']:.1f}ms | "
                  f"Median: {summary['latency']['median_ms']:.1f}ms | "
                  f"P95: {summary['latency']['p95_ms']:.1f}ms")

    # Save snapshot
    SNAPSHOTS_DIR.mkdir(parents=True, exist_ok=True)
    snapshot = {
        "label": label,
        "timestamp": datetime.now().isoformat(),
        "total_queries": len(queries),
        "summary": summary,
        "results": results,
        "query_details": query_results,
    }

    snapshot_file = SNAPSHOTS_DIR / f"{label}.json"
    with open(snapshot_file, "w") as f:
        json.dump(snapshot, f, indent=2)

    console.print(f"\n[green]Snapshot saved to {snapshot_file}[/green]")
    return snapshot


def plot_comparisons(labels: list[str] | None = None):
    """Generate comparison plots from saved snapshots."""
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    import matplotlib.ticker as mticker
    import numpy as np

    # Use a clean style
    plt.rcParams.update({
        "figure.dpi": 150,
        "savefig.dpi": 300,
        "savefig.bbox": "tight",
        "font.family": "sans-serif",
        "axes.grid": True,
        "grid.alpha": 0.3,
    })

    SNAPSHOTS_DIR.mkdir(parents=True, exist_ok=True)
    PLOTS_DIR.mkdir(parents=True, exist_ok=True)

    # Load all snapshots or just specified labels
    snapshots = []
    if labels:
        for label in labels:
            path = SNAPSHOTS_DIR / f"{label}.json"
            if path.exists():
                with open(path) as f:
                    snapshots.append(json.load(f))
            else:
                console.print(f"[yellow]Snapshot '{label}' not found at {path}[/yellow]")
    else:
        # Load all snapshots, sorted by timestamp
        for path in sorted(SNAPSHOTS_DIR.glob("*.json")):
            with open(path) as f:
                snapshots.append(json.load(f))

    if len(snapshots) < 1:
        console.print("[red]No snapshots found to compare.[/red]")
        console.print("Run a benchmark first: uv run python -m rag_benchmark.compare --run --label baseline")
        return

    console.print(f"[bold]Comparing {len(snapshots)} snapshots:[/bold]")
    for s in snapshots:
        console.print(f"  • {s['label']} ({s['timestamp'][:19]})")

    # Color palette
    colors = ["#3b82f6", "#ef4444", "#22c55e", "#f59e0b", "#8b5cf6", "#ec4899", "#14b8a6"]

    ks = [1, 3, 5, 10]

    # ─── Plot 1: Precision, Recall, F1 at K (side by side subplots) ───
    fig, axes = plt.subplots(1, 3, figsize=(18, 6))
    metrics = ["precision", "recall", "f1"]
    metric_labels = ["Precision", "Recall", "F1"]

    for idx, (metric, metric_label) in enumerate(zip(metrics, metric_labels)):
        ax = axes[idx]
        for i, snap in enumerate(snapshots):
            values = []
            for k in ks:
                key = f"k{k}"
                if key in snap["summary"]:
                    values.append(snap["summary"][key][metric])
                else:
                    values.append(0)
            ax.plot(ks, values, "o-", linewidth=2.5, markersize=8,
                    label=snap["label"], color=colors[i % len(colors)])

        ax.set_title(f"{metric_label} @ K", fontsize=14, fontweight="bold")
        ax.set_xlabel("K", fontsize=12)
        ax.set_ylabel(metric_label, fontsize=12)
        ax.set_xticks(ks)
        ax.set_ylim(0, 1.05)
        ax.legend(fontsize=10)

    fig.suptitle("RAG Improvement Comparison — Accuracy Metrics", fontsize=16, fontweight="bold", y=1.02)
    fig.tight_layout()
    fig.savefig(PLOTS_DIR / "comparison_accuracy.png")
    plt.close()
    console.print("  ✓ comparison_accuracy.png")

    # ─── Plot 2: Bar chart of F1@5 comparison ───
    fig, ax = plt.subplots(figsize=(10, 6))
    labels_list = [s["label"] for s in snapshots]
    f1_at_5 = [s["summary"].get("k5", {}).get("f1", 0) for s in snapshots]

    bars = ax.bar(labels_list, f1_at_5, color=colors[:len(snapshots)], width=0.5, edgecolor="white", linewidth=1.5)
    for bar, val in zip(bars, f1_at_5):
        ax.text(bar.get_x() + bar.get_width() / 2, val + 0.01,
                f"{val:.3f}", ha="center", fontsize=12, fontweight="bold")

    ax.set_ylabel("F1 @ K=5", fontsize=13)
    ax.set_title("F1@5 Comparison Across Improvements", fontsize=15, fontweight="bold")
    ax.set_ylim(0, max(f1_at_5) * 1.3 if f1_at_5 and max(f1_at_5) > 0 else 1.0)
    fig.tight_layout()
    fig.savefig(PLOTS_DIR / "comparison_f1_at_5.png")
    plt.close()
    console.print("  ✓ comparison_f1_at_5.png")

    # ─── Plot 3: Latency comparison ───
    fig, axes = plt.subplots(1, 2, figsize=(14, 6))

    # Bar chart of mean latency
    mean_latencies = [s["summary"].get("latency", {}).get("mean_ms", 0) for s in snapshots]
    bars = axes[0].bar(labels_list, mean_latencies, color=colors[:len(snapshots)], width=0.5)
    for bar, val in zip(bars, mean_latencies):
        axes[0].text(bar.get_x() + bar.get_width() / 2, val + max(mean_latencies) * 0.02,
                     f"{val:.0f}ms", ha="center", fontsize=11, fontweight="bold")
    axes[0].set_ylabel("Latency (ms)", fontsize=12)
    axes[0].set_title("Average Query Latency", fontsize=14, fontweight="bold")

    # P95 latency
    p95_latencies = [s["summary"].get("latency", {}).get("p95_ms", 0) for s in snapshots]
    bars = axes[1].bar(labels_list, p95_latencies, color=colors[:len(snapshots)], width=0.5)
    for bar, val in zip(bars, p95_latencies):
        axes[1].text(bar.get_x() + bar.get_width() / 2, val + max(p95_latencies) * 0.02,
                     f"{val:.0f}ms", ha="center", fontsize=11, fontweight="bold")
    axes[1].set_ylabel("Latency (ms)", fontsize=12)
    axes[1].set_title("P95 Query Latency", fontsize=14, fontweight="bold")

    fig.suptitle("Latency Comparison Across Improvements", fontsize=15, fontweight="bold", y=1.02)
    fig.tight_layout()
    fig.savefig(PLOTS_DIR / "comparison_latency.png")
    plt.close()
    console.print("  ✓ comparison_latency.png")

    # ─── Plot 4: Delta chart (improvement over baseline) ───
    if len(snapshots) >= 2:
        baseline = snapshots[0]
        fig, ax = plt.subplots(figsize=(12, 6))

        metric_names = []
        for k in ks:
            for m in ["precision", "recall", "f1"]:
                metric_names.append(f"{m.capitalize()}@{k}")

        x = np.arange(len(metric_names))
        width = 0.8 / (len(snapshots) - 1)

        for i, snap in enumerate(snapshots[1:], 1):
            deltas = []
            for k in ks:
                bk = baseline["summary"].get(f"k{k}", {})
                sk = snap["summary"].get(f"k{k}", {})
                for m in ["precision", "recall", "f1"]:
                    baseline_val = bk.get(m, 0)
                    current_val = sk.get(m, 0)
                    delta = current_val - baseline_val
                    deltas.append(delta)

            offset = (i - 1 - (len(snapshots) - 2) / 2) * width
            bars = ax.bar(x + offset, deltas, width, label=snap["label"],
                         color=colors[i % len(colors)], edgecolor="white")

        ax.axhline(y=0, color="black", linewidth=0.8)
        ax.set_xticks(x)
        ax.set_xticklabels(metric_names, rotation=45, ha="right", fontsize=9)
        ax.set_ylabel("Δ vs Baseline", fontsize=12)
        ax.set_title(f"Improvement Over Baseline ({baseline['label']})", fontsize=14, fontweight="bold")
        ax.legend()
        fig.tight_layout()
        fig.savefig(PLOTS_DIR / "comparison_delta.png")
        plt.close()
        console.print("  ✓ comparison_delta.png")

    # ─── Plot 5: Combined summary table as image ───
    if len(snapshots) >= 2:
        fig, ax = plt.subplots(figsize=(14, 2 + len(snapshots) * 0.6))
        ax.axis("off")

        col_labels = ["Config", "P@1", "P@5", "R@1", "R@5", "F1@1", "F1@5", "Avg Latency", "Δ F1@5"]
        baseline_f1_5 = snapshots[0]["summary"].get("k5", {}).get("f1", 0)

        table_data = []
        cell_colors = []
        for snap in snapshots:
            s = snap["summary"]
            f1_5 = s.get("k5", {}).get("f1", 0)
            delta = f1_5 - baseline_f1_5
            delta_str = f"{delta:+.3f}" if snap != snapshots[0] else "—"

            row = [
                snap["label"],
                f"{s.get('k1', {}).get('precision', 0):.3f}",
                f"{s.get('k5', {}).get('precision', 0):.3f}",
                f"{s.get('k1', {}).get('recall', 0):.3f}",
                f"{s.get('k5', {}).get('recall', 0):.3f}",
                f"{s.get('k1', {}).get('f1', 0):.3f}",
                f"{s.get('k5', {}).get('f1', 0):.3f}",
                f"{s.get('latency', {}).get('mean_ms', 0):.0f}ms",
                delta_str,
            ]
            table_data.append(row)

            # Color the delta column
            row_colors = ["white"] * len(col_labels)
            if delta > 0:
                row_colors[-1] = "#dcfce7"  # green
            elif delta < 0:
                row_colors[-1] = "#fee2e2"  # red
            cell_colors.append(row_colors)

        table = ax.table(cellText=table_data, colLabels=col_labels,
                        cellColours=cell_colors,
                        loc="center", cellLoc="center")
        table.auto_set_font_size(False)
        table.set_fontsize(10)
        table.scale(1, 1.5)

        # Style header
        for j in range(len(col_labels)):
            table[0, j].set_facecolor("#1e3a5f")
            table[0, j].set_text_props(color="white", fontweight="bold")

        ax.set_title("RAG Improvements — Summary Comparison", fontsize=14, fontweight="bold", pad=20)
        fig.tight_layout()
        fig.savefig(PLOTS_DIR / "comparison_summary_table.png")
        plt.close()
        console.print("  ✓ comparison_summary_table.png")

    console.print(f"\n[green]All plots saved to {PLOTS_DIR}/[/green]")


def print_comparison_table(labels: list[str] | None = None):
    """Print a side-by-side comparison table."""
    SNAPSHOTS_DIR.mkdir(parents=True, exist_ok=True)

    snapshots = []
    if labels:
        for label in labels:
            path = SNAPSHOTS_DIR / f"{label}.json"
            if path.exists():
                with open(path) as f:
                    snapshots.append(json.load(f))
    else:
        for path in sorted(SNAPSHOTS_DIR.glob("*.json")):
            with open(path) as f:
                snapshots.append(json.load(f))

    if not snapshots:
        console.print("[red]No snapshots found.[/red]")
        return

    table = Table(title="RAG Improvement Comparison")
    table.add_column("Metric", style="bold")
    for s in snapshots:
        table.add_column(s["label"], justify="right")

    ks = [1, 3, 5, 10]
    for k in ks:
        for metric in ["precision", "recall", "f1"]:
            row = [f"{metric.capitalize()}@{k}"]
            for s in snapshots:
                val = s["summary"].get(f"k{k}", {}).get(metric, 0)
                row.append(f"{val:.3f}")
            table.add_row(*row)
        table.add_section()

    # Latency
    row_mean = ["Avg Latency (ms)"]
    row_p95 = ["P95 Latency (ms)"]
    for s in snapshots:
        lat = s["summary"].get("latency", {})
        row_mean.append(f"{lat.get('mean_ms', 0):.1f}")
        row_p95.append(f"{lat.get('p95_ms', 0):.1f}")
    table.add_row(*row_mean)
    table.add_row(*row_p95)

    console.print(table)


def main():
    parser = argparse.ArgumentParser(description="Before/after benchmark comparison")
    parser.add_argument("--run", action="store_true", help="Run a benchmark")
    parser.add_argument("--ingest", action="store_true", help="Upload benchmark documents before running queries")
    parser.add_argument("--label", type=str, help="Label for this benchmark run")
    parser.add_argument("--collection", type=str, help="Collection name to use (default: 'benchmark')")
    parser.add_argument("--api-key", type=str, help="Infex API key (or set INFEX_API_KEY env var)")
    parser.add_argument("--plot", action="store_true", help="Generate comparison plots")
    parser.add_argument("--table", action="store_true", help="Print comparison table")
    parser.add_argument("--labels", nargs="+", help="Specific snapshot labels to compare")

    args = parser.parse_args()

    if args.run:
        if not args.label:
            console.print("[red]--label is required when running a benchmark[/red]")
            console.print("Example: --run --label baseline --api-key infex_xxx --ingest")
            return
        run_benchmark(args.label, collection=args.collection, api_key=args.api_key, ingest=args.ingest)

    if args.plot:
        plot_comparisons(args.labels)

    if args.table:
        print_comparison_table(args.labels)

    if not args.run and not args.plot and not args.table:
        console.print("[yellow]No action specified. Use --run, --plot, or --table[/yellow]")
        console.print("\nUsage examples:")
        console.print("  # First time: ingest documents + run benchmark")
        console.print("  uv run python -m rag_benchmark.compare --run --ingest --label baseline --api-key infex_xxx")
        console.print("")
        console.print("  # Later runs (documents already uploaded): query only")
        console.print("  uv run python -m rag_benchmark.compare --run --label after-hybrid-search --api-key infex_xxx")
        console.print("")
        console.print("  # Generate comparison graphs")
        console.print("  uv run python -m rag_benchmark.compare --plot")
        console.print("  uv run python -m rag_benchmark.compare --table")


if __name__ == "__main__":
    main()
