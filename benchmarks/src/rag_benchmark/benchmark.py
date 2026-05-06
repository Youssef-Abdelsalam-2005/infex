import json
import time
import os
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
    parser = argparse.ArgumentParser(description='Run RAG benchmark with document ingestion')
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
    
    # Load data
    docs_dir = Path("data/documents")
    gt_path = Path("data/ground_truth.json")
    
    if not docs_dir.exists() or not gt_path.exists():
        console.print("[red]Data not found. Run 'uv run python -m rag_benchmark.generator' first.[/red]")
        return

    with open(gt_path) as f:
        gt_data = json.load(f)
    queries = gt_data["queries"]
    
    # Initialize clients
    clients_to_test = []
    infex = None
    morphik = None
    ragie = None
    
    # Try Infex (local)
    if "Infex" in selected_providers:
        try:
            infex = InfexClient()
            clients_to_test.append(("Infex", infex))
            console.print("[green]✓ Infex client initialized[/green]")
        except Exception as e:
            console.print(f"[yellow]⚠ Infex not available: {e}[/yellow]")
    
    # Try Morphik
    if "Morphik" in selected_providers:
        try:
            morphik = MorphikClient()
            clients_to_test.append(("Morphik", morphik))
            console.print("[green]✓ Morphik client initialized[/green]")
        except Exception as e:
            console.print(f"[yellow]⚠ Morphik not available: {e}[/yellow]")
    
    # Try Ragie
    if "Ragie" in selected_providers:
        try:
            ragie = RagieClient()
            clients_to_test.append(("Ragie", ragie))
            console.print("[green]✓ Ragie client initialized[/green]")
        except Exception as e:
            console.print(f"[yellow]⚠ Ragie not available: {e}[/yellow]")
    
    if not clients_to_test:
        console.print("[red]No clients available to test![/red]")
        return

    # Ingestion
    console.print("[bold]Ingesting documents...[/bold]")
    doc_files = sorted(list(docs_dir.glob("*.txt")))
    
    # Maps for each client: filename -> id
    client_maps = {name: {} for name, _ in clients_to_test}
    
    for doc_file in track(doc_files, description="Ingesting..."):
        doc_name = doc_file.stem
        
        # Ingest to each available client
        for client_name, client in clients_to_test:
            try:
                doc_id = client.ingest(str(doc_file))
                client_maps[client_name][doc_name] = doc_id
                client.wait_for_ready(doc_id)
            except Exception as e:
                console.print(f"[red]{client_name} ingest error {doc_file.name}: {e}[/red]")

    # Save mappings for later retrieval-only runs
    mappings_path = Path("data/mappings.json")
    with open(mappings_path, "w") as f:
        json.dump(client_maps, f, indent=2)
    console.print(f"[green]Saved mappings to {mappings_path}[/green]")

    # Benchmarking
    console.print("[bold]Running queries...[/bold]")
    
    results = []
    
    # We test K=1, 3, 5, 10
    ks = [1, 3, 5, 10]
    max_k = max(ks)
    
    for q_idx, q_item in enumerate(track(queries, description="Querying...")):
        query_text = q_item["query"]
        relevant_docs = q_item["relevant_docs"]
        
        # Query each client
        for client_name, client in clients_to_test:
            start = time.perf_counter()
            retrieved_names = []
            
            try:
                retrieved_ids = client.retrieve(query_text, top_k=max_k)
                
                # For Infex, retrieved_ids are already filenames (stems)
                # For others, map back to filenames
                if client_name == "Infex":
                    retrieved_names = retrieved_ids
                else:
                    inv_map = {v: k for k, v in client_maps[client_name].items()}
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
            
    # Save results
    results_dir = Path("results")
    if not results_dir.exists():
        results_dir.mkdir()
        
    with open(results_dir / "results.json", "w") as f:
        json.dump(results, f, indent=2)
        
    # Print Summary
    summary_table = Table(title="Benchmark Summary")
    summary_table.add_column("System")
    summary_table.add_column("K")
    summary_table.add_column("Avg Latency (ms)")
    summary_table.add_column("Avg P@K")
    summary_table.add_column("Avg R@K")
    summary_table.add_column("Avg F1")
    
    tested_systems = [name for name, _ in clients_to_test]
    for system in tested_systems:
        for k in [1, 3, 5, 10]:
            sys_res = [r for r in results if r["system"] == system and r["k"] == k]
            if not sys_res:
                continue
                
            avg_lat = sum(r["latency_ms"] for r in sys_res) / len(sys_res)
            avg_p = sum(r["precision"] for r in sys_res) / len(sys_res)
            avg_r = sum(r["recall"] for r in sys_res) / len(sys_res)
            avg_f1 = sum(r["f1"] for r in sys_res) / len(sys_res)
            
            summary_table.add_row(
                system, 
                str(k), 
                f"{avg_lat:.2f}", 
                f"{avg_p:.3f}", 
                f"{avg_r:.3f}", 
                f"{avg_f1:.3f}"
            )
            
    console.print(summary_table)
    
    # Cleanup Infex collection if used
    if infex:
        console.print("[dim]Cleaning up Infex benchmark collection...[/dim]")
        try:
            infex.cleanup()
        except Exception as e:
            console.print(f"[yellow]Cleanup warning: {e}[/yellow]")

if __name__ == "__main__":
    main()

