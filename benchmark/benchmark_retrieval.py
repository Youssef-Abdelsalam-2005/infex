#!/usr/bin/env python3
"""
Benchmark retrieval performance: Latency, Precision@K, Recall@K, F1.

Usage:
  python benchmark_retrieval.py [questions_file]
"""
import asyncio
import json
import time
import csv
import sys
from pathlib import Path
import aiohttp
from dotenv import load_dotenv

load_dotenv()

# Import providers
from providers import morphik, ragie

PROVIDERS = [
    ("morphik", morphik),
    ("ragie", ragie),
]

DEFAULT_QUESTIONS = "questions.json"
CSV_OUT = "retrieval_results.csv"

def calculate_metrics(retrieved_files, relevant_files, k):
    """
    Calculate Precision@K, Recall@K, F1@K.
    retrieved_files: list of filenames from retrieval
    relevant_files: list of expected relevant filenames
    """
    # Truncate to k
    retrieved_k = retrieved_files[:k]
    
    retrieved_set = set(retrieved_k)
    relevant_set = set(relevant_files)
    
    intersection = retrieved_set.intersection(relevant_set)
    matches = len(intersection)
    
    # Precision@K: Fraction of retrieved docs (up to K) that are relevant
    
    if not retrieved_set:
        precision = 0.0
    else:
        precision = matches / len(retrieved_set)
        
    if not relevant_set:
        recall = 0.0
    else:
        recall = matches / len(relevant_set)
        
    if precision + recall == 0:
        f1 = 0.0
    else:
        f1 = 2 * (precision * recall) / (precision + recall)
        
    return precision, recall, f1

async def run_query(session, provider_name, provider_mod, query_data, k=5):
    query = query_data["query"]
    relevant = query_data["relevant_files"]
    
    result = {
        "provider": provider_name,
        "query": query,
        "k": k,
        "latency_ms": 0,
        "precision": 0.0,
        "recall": 0.0,
        "f1": 0.0,
        "retrieved_files": [],
        "notes": ""
    }
    
    if not hasattr(provider_mod, "retrieve"):
        result["notes"] = "retrieve function not implemented"
        return result

    start = time.time()
    try:
        response = await provider_mod.retrieve(session, query, top_k=k)
    except Exception as e:
        result["latency_ms"] = (time.time() - start) * 1000
        result["notes"] = f"error: {e}"
        return result
    
    duration = time.time() - start
    result["latency_ms"] = duration * 1000
    
    # Parse response to get filenames
    # This is tricky as each provider has different response format.
    # We try to guess or find "filename" or "document_name" in the list.
    filenames = []
    
    # Ragie structure: usually {"scored_chunks": [{"document_name": "..."}]}
    # Morphik structure: usually similar or {"results": [{"metadata": {"filename": "..."}}]}
    
    # We will try to inspect the response structure generically
    items = []
    if isinstance(response, list):
        items = response
    elif isinstance(response, dict):
        # Look for list fields
        for key in ["results", "scored_chunks", "chunks", "items", "data"]:
            if key in response and isinstance(response[key], list):
                items = response[key]
                break
    
    for item in items:
        # Try to find filename
        fname = None
        if isinstance(item, dict):
             # Direct fields
             for key in ["filename", "document_name", "file_name", "doc_name", "name"]:
                 if key in item:
                     fname = item[key]
                     break
             
             # Metadata
             if not fname and "metadata" in item and isinstance(item["metadata"], dict):
                 for key in ["filename", "document_name", "file_name", "name"]:
                     if key in item["metadata"]:
                         fname = item["metadata"][key]
                         break
                         
             # Document object
             if not fname and "document" in item and isinstance(item["document"], dict):
                  for key in ["name", "filename"]:
                      if key in item["document"]:
                          fname = item["document"][key]
                          break
        
        if fname:
            filenames.append(fname)
        else:
            # Fallback: capture that we couldn't find filename
            pass

    result["retrieved_files"] = list(set(filenames)) # dedup for display
    
    # Calculate metrics
    p, r, f1 = calculate_metrics(filenames, relevant, k)
    result["precision"] = p
    result["recall"] = r
    result["f1"] = f1
    
    if not filenames and not result["notes"]:
        result["notes"] = f"No filenames found in response. Response keys: {list(response.keys()) if isinstance(response, dict) else 'list'}"
        print(f"    DEBUG: Response keys: {list(response.keys()) if isinstance(response, dict) else 'list'}")
        if isinstance(response, dict):
            # Print first item keys if list exists
            for k in response:
                if isinstance(response[k], list) and response[k]:
                    print(f"    DEBUG: First item keys in '{k}': {list(response[k][0].keys()) if isinstance(response[k][0], dict) else response[k][0]}")

    return result

async def main():
    qfile = DEFAULT_QUESTIONS
    if len(sys.argv) > 1:
        qfile = sys.argv[1]
        
    if not Path(qfile).exists():
        print(f"Questions file not found: {qfile}")
        sys.exit(1)
        
    with open(qfile, "r") as f:
        questions = json.load(f)
        
    print(f"Loaded {len(questions)} questions from {qfile}")
    
    results = []
    async with aiohttp.ClientSession() as session:
        for q in questions:
            print(f"\nQuery: {q['query']}")
            for name, mod in PROVIDERS:
                print(f"  Running {name}...", end="", flush=True)
                res = await run_query(session, name, mod, q)
                results.append(res)
                print(f" Done. Latency: {res['latency_ms']:.0f}ms, F1: {res['f1']:.2f}")
                print(f"    Retrieved: {res['retrieved_files']}")
                if res["notes"]:
                    print(f"    Note: {res['notes']}")

    # Save CSV
    if results:
        keys = ["provider", "query", "k", "latency_ms", "precision", "recall", "f1", "retrieved_files", "notes"]
        with open(CSV_OUT, "w", newline="", encoding="utf-8") as f:
            writer = csv.DictWriter(f, fieldnames=keys)
            writer.writeheader()
            for r in results:
                # Format list as string for CSV
                r_copy = r.copy()
                r_copy["retrieved_files"] = ";".join(r["retrieved_files"])
                writer.writerow(r_copy)
        print(f"\nSaved results to {CSV_OUT}")

if __name__ == "__main__":
    asyncio.run(main())
