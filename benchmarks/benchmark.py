#!/usr/bin/env python3
"""
RAG Benchmarking Pipeline for Voice Agent System
Tests retrieval quality, ranking accuracy, and domain-specific performance
"""

import json
import os
import sys
from pathlib import Path
from typing import Optional
import subprocess
import time
from datetime import datetime

# Add src to path
sys.path.insert(0, str(Path(__file__).parent / "src"))

from rag_benchmark.benchmark import RAGBenchmark
from rag_benchmark.generator import QueryGenerator
from rag_benchmark.metrics import MetricsCalculator
from rag_benchmark.visualize import BenchmarkVisualizer


def setup_environment():
    """Configure benchmark environment and validate API connection"""
    print("🔧 Setting up benchmark environment...")
    
    # Check API is running
    try:
        import requests
        response = requests.get("http://localhost:4000/api/v1/health", timeout=5)
        if response.status_code != 200:
            print("⚠️  API health check returned non-200 status")
            print("Make sure 'docker compose up' is running")
            return False
    except Exception as e:
        print(f"❌ API connection failed: {e}")
        print("Start the API with: docker compose up --build")
        return False
    
    print("✅ API is running and healthy")
    return True


def load_benchmark_documents():
    """Load all voice agent benchmark documents from the documents directory"""
    print("\n📚 Loading benchmark documents...")
    
    docs_dir = Path(__file__).parent / "data" / "documents"
    if not docs_dir.exists():
        print(f"❌ Documents directory not found: {docs_dir}")
        return {}
    
    documents = {}
    for doc_file in sorted(docs_dir.glob("*.txt")):
        try:
            with open(doc_file, "r") as f:
                content = f.read()
                documents[doc_file.stem] = {
                    "path": str(doc_file),
                    "content": content,
                    "size_lines": len(content.split("\n")),
                }
                print(f"  ✓ {doc_file.stem} ({documents[doc_file.stem]['size_lines']} lines)")
        except Exception as e:
            print(f"  ✗ Failed to load {doc_file.stem}: {e}")
    
    if not documents:
        print("❌ No documents loaded")
        return {}
    
    print(f"✅ Loaded {len(documents)} documents")
    return documents


def ingest_documents_to_system(documents: dict) -> bool:
    """Upload documents to RAG system via API"""
    print("\n📤 Ingesting documents to RAG system...")
    
    try:
        import requests
        
        for doc_name, doc_data in documents.items():
            print(f"  Uploading {doc_name}...", end=" ", flush=True)
            
            # Create a temporary file to upload
            temp_file = f"/tmp/{doc_name}.txt"
            with open(temp_file, "w") as f:
                f.write(doc_data["content"])
            
            with open(temp_file, "rb") as f:
                files = {"file": (f"{doc_name}.txt", f, "text/plain")}
                response = requests.post(
                    "http://localhost:4000/api/v1/ingest",
                    files=files,
                    json={"collection_id": "voice-agent-benchmarks"},
                )
            
            if response.status_code == 200:
                print("✓")
                time.sleep(0.5)  # Rate limit
            else:
                print(f"✗ Status {response.status_code}")
                print(f"    Response: {response.text}")
    
    except Exception as e:
        print(f"❌ Ingestion failed: {e}")
        return False
    
    print("✅ Documents ingested successfully")
    return True


def generate_test_queries(documents: dict, num_queries: int = 50) -> list:
    """Generate diverse test queries from benchmark documents"""
    print(f"\n🤖 Generating {num_queries} test queries...")
    
    generator = QueryGenerator(documents)
    queries = generator.generate_queries(num_queries=num_queries)
    
    print(f"✅ Generated {len(queries)} queries")
    print("\n📋 Sample queries:")
    for i, q in enumerate(queries[:5], 1):
        print(f"  {i}. {q['query'][:70]}... (category: {q['category']})")
    
    return queries


def run_benchmark(documents: dict, queries: list, top_k: int = 5) -> dict:
    """Execute benchmark: retrieve results and calculate metrics"""
    print(f"\n🧪 Running retrieval benchmark (top_{top_k})...")
    
    benchmark = RAGBenchmark(
        api_url="http://localhost:4000",
        collection_id="voice-agent-benchmarks",
    )
    
    results = benchmark.run(queries=queries, top_k=top_k)
    
    print(f"✅ Completed {len(results)} queries")
    return results


def calculate_metrics(results: list) -> dict:
    """Calculate all retrieval and ranking metrics"""
    print("\n📊 Calculating metrics...")
    
    calculator = MetricsCalculator()
    metrics = calculator.calculate_all(results)
    
    # Print summary
    print("\n📈 Benchmark Results:")
    print(f"  Recall@5:     {metrics['recall_at_5']:.1%}")
    print(f"  Precision@5:  {metrics['precision_at_5']:.1%}")
    print(f"  MRR:          {metrics['mrr']:.3f}")
    print(f"  NDCG@5:       {metrics['ndcg_at_5']:.3f}")
    print(f"  Avg Latency:  {metrics['avg_latency_ms']:.1f}ms")
    print(f"  Domain Acc:   {metrics['domain_accuracy']:.1%}")
    print(f"  False Pos:    {metrics['false_positive_rate']:.1%}")
    
    return metrics


def generate_report(results: list, metrics: dict, documents: dict) -> dict:
    """Generate detailed benchmark report"""
    print("\n📝 Generating report...")
    
    visualizer = BenchmarkVisualizer()
    
    # Create results directory
    results_dir = Path(__file__).parent / "results"
    results_dir.mkdir(exist_ok=True)
    
    # Generate plots
    visualizer.plot_metric_comparison(metrics, results_dir / "metrics.png")
    visualizer.plot_category_performance(results, results_dir / "categories.png")
    visualizer.plot_latency_distribution(results, results_dir / "latency.png")
    
    # Save detailed JSON report
    report = {
        "timestamp": datetime.now().isoformat(),
        "summary": {
            "total_queries": len(results),
            "documents_tested": len(documents),
            "metrics": metrics,
        },
        "per_query_results": results,
        "queries_by_category": _group_by_category(results),
        "failure_analysis": _analyze_failures(results),
    }
    
    report_file = results_dir / f"benchmark_{datetime.now().strftime('%Y%m%d_%H%M%S')}.json"
    with open(report_file, "w") as f:
        json.dump(report, f, indent=2)
    
    print(f"✅ Report saved to {report_file}")
    return report


def _group_by_category(results: list) -> dict:
    """Group results by query category"""
    grouped = {}
    for result in results:
        category = result.get("category", "unknown")
        if category not in grouped:
            grouped[category] = []
        grouped[category].append(result)
    return grouped


def _analyze_failures(results: list) -> dict:
    """Analyze queries where retrieval failed"""
    failures = [r for r in results if not r.get("found_relevant")]
    
    if not failures:
        return {"total_failures": 0, "failure_rate": 0.0}
    
    # Categorize failures
    failure_types = {}
    for f in failures:
        ftype = f.get("failure_reason", "unknown")
        if ftype not in failure_types:
            failure_types[ftype] = 0
        failure_types[ftype] += 1
    
    return {
        "total_failures": len(failures),
        "failure_rate": len(failures) / len(results),
        "failure_types": failure_types,
        "sample_failures": [f["query"] for f in failures[:5]],
    }


def save_results_csv(results: list, metrics: dict):
    """Save results as CSV for analysis in spreadsheets"""
    print("\n💾 Saving CSV results...")
    
    import csv
    
    results_dir = Path(__file__).parent / "results"
    results_dir.mkdir(exist_ok=True)
    
    csv_file = results_dir / f"benchmark_{datetime.now().strftime('%Y%m%d_%H%M%S')}.csv"
    
    with open(csv_file, "w", newline="") as f:
        writer = csv.DictWriter(
            f,
            fieldnames=[
                "query",
                "category",
                "intent",
                "found_relevant",
                "rank_of_first_relevant",
                "precision_at_5",
                "latency_ms",
                "top_result_doc",
                "top_result_score",
            ],
        )
        writer.writeheader()
        
        for result in results:
            writer.writerow({
                "query": result.get("query", ""),
                "category": result.get("category", ""),
                "intent": result.get("intent", ""),
                "found_relevant": result.get("found_relevant", False),
                "rank_of_first_relevant": result.get("rank_of_first_relevant", -1),
                "precision_at_5": result.get("precision_at_5", 0),
                "latency_ms": result.get("latency_ms", 0),
                "top_result_doc": result.get("top_results", [{}])[0].get("doc_name", ""),
                "top_result_score": result.get("top_results", [{}])[0].get("score", 0),
            })
    
    print(f"✅ CSV saved to {csv_file}")


def compare_with_baseline(metrics: dict, baseline_file: Optional[str] = None):
    """Compare current results with previous baseline"""
    print("\n📊 Comparing with baseline...")
    
    if not baseline_file:
        print("ℹ️  No baseline provided. Skipping comparison.")
        print("   To set baseline: python benchmark.py --set-baseline")
        return
    
    try:
        with open(baseline_file, "r") as f:
            baseline = json.load(f)
        
        print("\n📈 Performance vs Baseline:")
        for metric in ["recall_at_5", "precision_at_5", "mrr", "ndcg_at_5"]:
            current = metrics.get(metric, 0)
            previous = baseline.get("summary", {}).get("metrics", {}).get(metric, 0)
            delta = current - previous
            delta_pct = (delta / previous * 100) if previous > 0 else 0
            
            symbol = "📈" if delta > 0 else "📉" if delta < 0 else "➡️"
            print(f"  {symbol} {metric:15s}: {previous:.3f} → {current:.3f} ({delta:+.1%})")
    
    except Exception as e:
        print(f"❌ Baseline comparison failed: {e}")


def main():
    """Main benchmark orchestration"""
    import argparse
    
    parser = argparse.ArgumentParser(description="RAG Voice Agent Benchmarking")
    parser.add_argument("--queries", type=int, default=50, help="Number of test queries to generate")
    parser.add_argument("--top-k", type=int, default=5, help="Top K results to retrieve")
    parser.add_argument("--skip-ingest", action="store_true", help="Skip document ingestion")
    parser.add_argument("--baseline", type=str, help="Baseline results JSON to compare against")
    parser.add_argument("--set-baseline", action="store_true", help="Set current results as new baseline")
    
    args = parser.parse_args()
    
    print("=" * 60)
    print("🎯 RAG Voice Agent Benchmark Pipeline")
    print("=" * 60)
    
    # Step 1: Setup
    if not setup_environment():
        return 1
    
    # Step 2: Load documents
    documents = load_benchmark_documents()
    if not documents:
        return 1
    
    # Step 3: Ingest (optional)
    if not args.skip_ingest:
        if not ingest_documents_to_system(documents):
            print("⚠️  Document ingestion failed. Continuing with benchmark anyway...")
    
    # Wait for ingestion to complete
    print("⏳ Waiting for document processing...", end=" ", flush=True)
    time.sleep(5)
    print("done")
    
    # Step 4: Generate queries
    queries = generate_test_queries(documents, num_queries=args.queries)
    
    # Step 5: Run benchmark
    results = run_benchmark(documents, queries, top_k=args.top_k)
    
    # Step 6: Calculate metrics
    metrics = calculate_metrics(results)
    
    # Step 7: Generate reports
    report = generate_report(results, metrics, documents)
    save_results_csv(results, metrics)
    
    # Step 8: Compare with baseline
    if args.baseline:
        compare_with_baseline(metrics, args.baseline)
    elif args.set_baseline:
        baseline_file = Path(__file__).parent / "results" / "baseline.json"
        with open(baseline_file, "w") as f:
            json.dump(report, f, indent=2)
        print(f"✅ Baseline saved to {baseline_file}")
    
    print("\n" + "=" * 60)
    print("✅ Benchmark complete!")
    print("=" * 60)
    print(f"\nResults saved to: {Path(__file__).parent / 'results'}")
    print("  - benchmark_*.json  : Detailed results")
    print("  - benchmark_*.csv   : Results in CSV format")
    print("  - metrics.png       : Metric comparison charts")
    print("  - categories.png    : Performance by category")
    print("  - latency.png       : Latency distribution")
    
    return 0


if __name__ == "__main__":
    sys.exit(main())
