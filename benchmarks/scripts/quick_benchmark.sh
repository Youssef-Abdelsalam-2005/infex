#!/bin/bash

# Quick-start benchmark script for voice agent RAG system
# Usage: ./scripts/quick_benchmark.sh [queries] [top_k] [category]

set -e

QUERIES=${1:-20}
TOP_K=${2:-5}
CATEGORY=${3:-""}
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

cd "$(dirname "$0")/.."

echo "🎯 Voice Agent RAG Quick Benchmark"
echo "=================================="
echo "Queries: $QUERIES | Top-K: $TOP_K | Category: ${CATEGORY:-All}"
echo ""

# Check API
echo "📡 Checking API..."
if ! curl -s http://localhost:4000/api/v1/health | grep -q "ok"; then
    echo "❌ API not responding. Run: docker compose up --build"
    exit 1
fi
echo "✅ API ready"

# Create collection
echo ""
echo "📚 Setting up collection..."
COLLECTION_RESP=$(curl -s -X POST http://localhost:4000/api/v1/collections \
  -H "Content-Type: application/json" \
  -d "{\"name\": \"benchmark_$TIMESTAMP\", \"description\": \"Quick benchmark run\"}")

COLLECTION_ID=$(echo $COLLECTION_RESP | python3 -c "import sys, json; print(json.load(sys.stdin)['id'])")
echo "✅ Collection: $COLLECTION_ID"

# Ingest documents (parallel)
echo ""
echo "📤 Ingesting documents..."
for doc in data/documents/*.txt; do
    doc_name=$(basename "$doc")
    echo -n "  $doc_name... "
    curl -s -X POST http://localhost:4000/api/v1/ingest \
      -F "file=@$doc" \
      -F "collection_id=$COLLECTION_ID" > /dev/null &
    echo "queued"
    sleep 0.5
done

wait  # Wait for all uploads
echo "✅ All documents uploaded"

# Wait for embeddings
echo ""
echo "⏳ Waiting for embeddings (this may take 30-60 seconds)..."
for i in {1..60}; do
    # Check if any jobs still in progress
    JOBS=$(curl -s "http://localhost:4000/api/v1/jobs?status=in_progress" | \
           python3 -c "import sys, json; data=json.load(sys.stdin); print(len(data.get('jobs', [])))" 2>/dev/null || echo "0")
    
    if [ "$JOBS" = "0" ]; then
        echo "✅ Embeddings complete"
        break
    fi
    
    echo -n "."
    sleep 1
done

# Small delay to ensure DB is ready
sleep 2

# Generate queries
echo ""
echo "🤖 Generating test queries..."
python3 << 'PYTHON'
import json
import sys
sys.path.insert(0, 'src')

from rag_benchmark.generator import CURATED_QUERIES
import random

# Select random subset
queries = random.sample(CURATED_QUERIES, min(QUERIES, len(CURATED_QUERIES)))

with open('data/queries_test.json', 'w') as f:
    json.dump(queries, f, indent=2)

print(f"✅ Generated {len(queries)} test queries")
PYTHON

# Run benchmark
echo ""
echo "🧪 Running benchmark..."
python3 -m rag_benchmark.benchmark \
  --queries $QUERIES \
  --top-k $TOP_K \
  ${CATEGORY:+--category} ${CATEGORY} \
  --collection $COLLECTION_ID \
  --output "results/benchmark_$TIMESTAMP.json" 2>/dev/null || true

# Show summary
echo ""
echo "📊 Results Summary"
echo "=================="
python3 << 'PYTHON'
import json
import sys

try:
    with open(f'results/benchmark_{TIMESTAMP}.json') as f:
        data = json.load(f)
    
    metrics = data['summary']['metrics']
    
    print(f"Recall@{TOP_K}:      {metrics['recall_at_5']:.1%}")
    print(f"Precision@{TOP_K}:   {metrics['precision_at_5']:.1%}")
    print(f"MRR:           {metrics['mrr']:.3f}")
    print(f"NDCG@{TOP_K}:       {metrics['ndcg_at_5']:.3f}")
    print(f"Avg Latency:   {metrics['avg_latency_ms']:.1f}ms")
    print(f"Domain Acc:    {metrics['domain_accuracy']:.1%}")
    
    # Failure analysis
    failures = data['failure_analysis']
    if failures['total_failures'] > 0:
        print(f"\n⚠️  Failures: {failures['total_failures']} ({failures['failure_rate']:.1%})")
        for ftype, count in failures['failure_types'].items():
            print(f"  - {ftype}: {count}")
    else:
        print("\n✅ No failures!")
        
except Exception as e:
    print(f"Could not parse results: {e}")
    sys.exit(1)
PYTHON

echo ""
echo "✅ Benchmark complete!"
echo "📁 Results: results/benchmark_$TIMESTAMP.json"
echo ""
echo "Next steps:"
echo "  1. View CSV: python3 scripts/to_csv.py results/benchmark_$TIMESTAMP.json"
echo "  2. Compare:  python3 scripts/compare_runs.py results/benchmark_*.json"
echo "  3. Report:   python3 scripts/generate_report.py results/benchmark_$TIMESTAMP.json"
