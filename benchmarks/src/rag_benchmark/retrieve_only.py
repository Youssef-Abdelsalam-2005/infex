"""
Retrieval-only benchmark - skips ingestion, uses previously uploaded documents.
Requires a mappings.json file from a previous run.
"""
import json
import time
import argparse
from pathlib import Path
from rich.console import Console
from rich.table import Table
from rich.progress import track

from rag_benchmark.clients.morphik import MorphikClient
from rag_benchmark.clients.ragie import RagieClient
from rag_benchmark.clients.infex import InfexClient
from rag_benchmark.metrics import calculate_metrics

console = Console()

def main():
    # Parse command line arguments
    parser = argparse.ArgumentParser(description='Run retrieval-only benchmark (no document ingestion)')
    parser.add_argument(
        '--providers',
        nargs='+',
        choices=['infex', 'morphik', 'ragie'],
        default=['infex', 'morphik', 'ragie'],
        help='Providers to test (default: all)'
    )
    args = parser.parse_args()
    
    # Normalize provider names to title case for consistency
    selected_providers = [p.title() for p in args.providers]
    console.print(f"[bold]Selected providers:[/bold] {', '.join(selected_providers)}")
    
    gt_path = Path("data/ground_truth.json")
    mappings_path = Path("data/mappings.json")
    
    if not gt_path.exists():
        console.print("[red]Ground truth not found. Run 'uv run python -m rag_benchmark.generator' first.[/red]")
        return
        
    if not mappings_path.exists():
        console.print("[red]Mappings not found. Run full benchmark first to upload documents.[/red]")
        return

    with open(gt_path) as f:
        gt_data = json.load(f)
    queries = gt_data["queries"]
    
    with open(mappings_path) as f:
        mappings = json.load(f)
    
    # Initialize available clients
    clients_to_test = []
    
    # Try Infex
    if "Infex" in selected_providers:
        infex_map = mappings.get("Infex", {})
        if infex_map:
            try:
                infex = InfexClient()
                clients_to_test.append(("Infex", infex, infex_map))
                console.print(f"[green]✓ Infex: {len(infex_map)} docs[/green]")
            except Exception as e:
                console.print(f"[yellow]⚠ Infex not available: {e}[/yellow]")
        else:
            console.print("[yellow]⚠ Infex: No mappings found (run full benchmark first)[/yellow]")
    
    # Try Morphik
    if "Morphik" in selected_providers:
        morphik_map = mappings.get("Morphik", {}) or mappings.get("morphik", {})
        if morphik_map:
            try:
                morphik = MorphikClient()
                clients_to_test.append(("Morphik", morphik, morphik_map))
                console.print(f"[green]✓ Morphik: {len(morphik_map)} docs[/green]")
            except Exception as e:
                console.print(f"[yellow]⚠ Morphik not available: {e}[/yellow]")
        else:
            console.print("[yellow]⚠ Morphik: No mappings found (run full benchmark first)[/yellow]")
    
    # Try Ragie
    if "Ragie" in selected_providers:
        ragie_map = mappings.get("Ragie", {}) or mappings.get("ragie", {})
        if ragie_map:
            try:
                ragie = RagieClient()
                clients_to_test.append(("Ragie", ragie, ragie_map))
                console.print(f"[green]✓ Ragie: {len(ragie_map)} docs[/green]")
            except Exception as e:
                console.print(f"[yellow]⚠ Ragie not available: {e}[/yellow]")
        else:
            console.print("[yellow]⚠ Ragie: No mappings found (run full benchmark first)[/yellow]")
    
    if not clients_to_test:
        console.print("[red]No clients available to test![/red]")
        return

    console.print("[bold]Running queries...[/bold]")
    
    results = []
    ks = [1, 3, 5, 10]
    max_k = max(ks)
    
    for q_item in track(queries, description="Querying..."):
        query_text = q_item["query"]
        relevant_docs = q_item["relevant_docs"]
        
        # Query each available client
        for client_name, client, doc_map in clients_to_test:
            start = time.perf_counter()
            retrieved_names = []
            
            try:
                retrieved_ids = client.retrieve(query_text, top_k=max_k)
                
                # For Infex, retrieved_ids are already filenames (stems)
                # For others, map back to filenames
                if client_name == "Infex":
                    retrieved_names = retrieved_ids
                else:
                    inv_map = {v: k for k, v in doc_map.items()}
                    for rid in retrieved_ids:
                        if rid in inv_map:
                            retrieved_names.append(inv_map[rid])
            except Exception as e:
                console.print(f"[red]{client_name} query error: {e}[/red]")
            
            latency = (time.perf_counter() - start) * 1000
            
            # Calculate metrics for each K
            for k in ks:
                metrics = calculate_metrics(retrieved_names, relevant_docs, k)
                results.append({
                    "query": query_text,
                    "k": k,
                    "system": client_name,
                    "latency_ms": latency,
                    **metrics
                })
        
        # Small delay to avoid rate limits
        time.sleep(0.5)
            
    # Save results
    results_dir = Path("results")
    results_dir.mkdir(exist_ok=True)
    with open(results_dir / "results.json", "w") as f:
        json.dump(results, f, indent=2)
        
    # Print Summary
    summary_table = Table(title="Benchmark Summary (Retrieval Only)")
    summary_table.add_column("System")
    summary_table.add_column("K")
    summary_table.add_column("Avg Latency (ms)")
    summary_table.add_column("Avg P@K")
    summary_table.add_column("Avg R@K")
    summary_table.add_column("Avg F1")
    
    tested_systems = [name for name, _, _ in clients_to_test]
    for system in tested_systems:
        for k in ks:
            sys_res = [r for r in results if r["system"] == system and r["k"] == k]
            if not sys_res:
                continue
            avg_lat = sum(r["latency_ms"] for r in sys_res) / len(sys_res)
            avg_p = sum(r["precision"] for r in sys_res) / len(sys_res)
            avg_r = sum(r["recall"] for r in sys_res) / len(sys_res)
            avg_f1 = sum(r["f1"] for r in sys_res) / len(sys_res)
            
            summary_table.add_row(
                system, str(k), f"{avg_lat:.2f}", f"{avg_p:.3f}", f"{avg_r:.3f}", f"{avg_f1:.3f}"
            )
            
    console.print(summary_table)

if __name__ == "__main__":
    main()

