#!/usr/bin/env python3
"""
Benchmark result analysis and comparison utilities
"""

import json
import sys
import argparse
from pathlib import Path
from typing import Dict, List
from datetime import datetime


def load_benchmark(path: str) -> Dict:
    """Load benchmark JSON file"""
    with open(path) as f:
        return json.load(f)


def print_summary(data: Dict, title: str = None):
    """Print benchmark summary"""
    if title:
        print(f"\n{'='*60}")
        print(f"📊 {title}")
        print(f"{'='*60}")
    
    metrics = data['summary']['metrics']
    
    print(f"\n📈 Core Metrics:")
    print(f"  Recall@5:        {metrics['recall_at_5']:.1%}")
    print(f"  Precision@5:     {metrics['precision_at_5']:.1%}")
    print(f"  MRR:             {metrics['mrr']:.3f}")
    print(f"  NDCG@5:          {metrics['ndcg_at_5']:.3f}")
    print(f"  MAP:             {metrics.get('map', 0):.3f}")
    
    print(f"\n⏱️  Performance:")
    print(f"  Avg Latency:     {metrics['avg_latency_ms']:.1f}ms")
    print(f"  P95 Latency:     {metrics.get('p95_latency_ms', 'N/A')}")
    
    print(f"\n🎯 Quality:")
    print(f"  Domain Accuracy: {metrics['domain_accuracy']:.1%}")
    print(f"  False Positive:  {metrics['false_positive_rate']:.1%}")
    
    # Category breakdown
    if 'queries_by_category' in data:
        print(f"\n📂 By Category:")
        categories = data['queries_by_category']
        for cat, queries in sorted(categories.items()):
            found = sum(1 for q in queries if q.get('found_relevant'))
            total = len(queries)
            pct = (found / total * 100) if total > 0 else 0
            print(f"  {cat:30s}: {found:2d}/{total:2d} ({pct:5.1f}%)")
    
    # Failures
    failures = data.get('failure_analysis', {})
    if failures.get('total_failures', 0) > 0:
        print(f"\n❌ Failures: {failures['total_failures']} ({failures['failure_rate']:.1%})")
        for ftype, count in failures.get('failure_types', {}).items():
            print(f"  - {ftype}: {count}")
        
        if failures.get('sample_failures'):
            print(f"\n  Sample failures:")
            for q in failures['sample_failures'][:3]:
                print(f"    - {q[:60]}...")
    else:
        print(f"\n✅ No failures!")


def compare_benchmarks(paths: List[str]):
    """Compare multiple benchmark runs"""
    benchmarks = {}
    for path in paths:
        name = Path(path).stem
        benchmarks[name] = load_benchmark(path)
    
    print(f"\n{'='*80}")
    print(f"📊 Comparing {len(benchmarks)} Benchmark Runs")
    print(f"{'='*80}")
    
    # Get common metrics
    metric_names = [
        'recall_at_5', 'precision_at_5', 'mrr', 'ndcg_at_5', 
        'avg_latency_ms', 'domain_accuracy', 'false_positive_rate'
    ]
    
    print(f"\n{'':<40}", end='')
    for name in benchmarks.keys():
        print(f" | {name[:15]:>15s}", end='')
    print()
    
    print(f"{'-'*40}", end='')
    for _ in benchmarks:
        print(f"+{'-'*17}", end='')
    print()
    
    # Print each metric
    for metric in metric_names:
        print(f"{metric:<40}", end='')
        
        values = []
        for name, bench in benchmarks.items():
            m = bench['summary']['metrics'].get(metric, 0)
            values.append(m)
            
            # Format based on metric type
            if 'latency' in metric:
                fmt = f"{m:.0f}ms"
            elif metric in ['recall_at_5', 'precision_at_5', 'domain_accuracy', 'false_positive_rate']:
                fmt = f"{m:.1%}"
            else:
                fmt = f"{m:.3f}"
            
            print(f" | {fmt:>15s}", end='')
        
        print()
        
        # Show best value
        print(f"{'':40}", end='')
        for i, val in enumerate(values):
            if 'latency' in metric:
                is_best = val == min(values)
            elif 'false_positive' in metric:
                is_best = val == min(values)
            else:
                is_best = val == max(values)
            
            marker = "✓" if is_best else " "
            print(f" | {marker:>15s}", end='')
        print()


def analyze_failures(path: str):
    """Detailed analysis of failed queries"""
    data = load_benchmark(path)
    
    failures = [q for q in data['per_query_results'] if not q.get('found_relevant')]
    
    if not failures:
        print("✅ No failures!")
        return
    
    print(f"\n❌ Failure Analysis ({len(failures)} failures)")
    print(f"{'='*80}")
    
    # By category
    print(f"\nFailures by category:")
    by_cat = {}
    for f in failures:
        cat = f.get('category', 'unknown')
        by_cat[cat] = by_cat.get(cat, 0) + 1
    
    for cat, count in sorted(by_cat.items(), key=lambda x: -x[1]):
        print(f"  {cat:30s}: {count}")
    
    # By intent
    print(f"\nFailures by intent:")
    by_intent = {}
    for f in failures:
        intent = f.get('intent', 'unknown')
        by_intent[intent] = by_intent.get(intent, 0) + 1
    
    for intent, count in sorted(by_intent.items(), key=lambda x: -x[1]):
        print(f"  {intent:30s}: {count}")
    
    # Detailed failures
    print(f"\nDetailed failures:")
    for i, f in enumerate(failures[:10], 1):
        print(f"\n{i}. Query: {f['query']}")
        print(f"   Category: {f['category']}")
        print(f"   Ground Truth: {f['ground_truth_docs']}")
        print(f"   Top Result: {f['top_results'][0]['doc_name']} (score: {f['top_results'][0]['score']:.3f})")
        print(f"   Reason: {f.get('failure_reason', 'Unknown')}")


def export_csv(path: str, output: str = None):
    """Export benchmark results as CSV"""
    import csv
    
    data = load_benchmark(path)
    
    if output is None:
        output = Path(path).stem + ".csv"
    
    with open(output, 'w', newline='') as f:
        writer = csv.DictWriter(f, fieldnames=[
            'query', 'category', 'intent', 'found_relevant', 
            'rank', 'precision@5', 'latency_ms', 'top_doc', 'top_score'
        ])
        writer.writeheader()
        
        for r in data['per_query_results']:
            writer.writerow({
                'query': r['query'],
                'category': r['category'],
                'intent': r['intent'],
                'found_relevant': r['found_relevant'],
                'rank': r.get('rank_of_first_relevant', -1),
                'precision@5': r.get('precision_at_5', 0),
                'latency_ms': r.get('latency_ms', 0),
                'top_doc': r['top_results'][0]['doc_name'] if r.get('top_results') else '',
                'top_score': r['top_results'][0]['score'] if r.get('top_results') else 0,
            })
    
    print(f"✅ Exported to {output}")


def main():
    parser = argparse.ArgumentParser(description='Benchmark analysis tools')
    subparsers = parser.add_subparsers(dest='command')
    
    # Summary command
    summary_parser = subparsers.add_parser('summary', help='Print benchmark summary')
    summary_parser.add_argument('file', help='Benchmark JSON file')
    
    # Compare command
    compare_parser = subparsers.add_parser('compare', help='Compare multiple benchmarks')
    compare_parser.add_argument('files', nargs='+', help='Benchmark JSON files')
    
    # Failures command
    failures_parser = subparsers.add_parser('failures', help='Analyze failures')
    failures_parser.add_argument('file', help='Benchmark JSON file')
    
    # CSV export command
    csv_parser = subparsers.add_parser('csv', help='Export to CSV')
    csv_parser.add_argument('file', help='Benchmark JSON file')
    csv_parser.add_argument('-o', '--output', help='Output CSV file')
    
    args = parser.parse_args()
    
    if args.command == 'summary':
        data = load_benchmark(args.file)
        print_summary(data, f"Benchmark: {Path(args.file).stem}")
    
    elif args.command == 'compare':
        compare_benchmarks(args.files)
    
    elif args.command == 'failures':
        data = load_benchmark(args.file)
        analyze_failures(args.file)
    
    elif args.command == 'csv':
        export_csv(args.file, args.output)
    
    else:
        parser.print_help()


if __name__ == '__main__':
    main()
