Abstract
Retrieval-Augmented Generation (RAG) strengthens Large Language Models (LLMs) by grounding their outputs in external knowledge, but it also introduces significant latency—often adding seconds of overhead through retrieval, reranking, context construction, and generation. Recent academic work and industry systems such as Morphik and Ragie.ai have produced a rich set of techniques demonstrating up to 93× faster performance while maintaining strong answer quality.
This literature review unifies insights from research papers and real production platforms to explain how modern RAG systems achieve low latency across four dimensions: (1) retrieval optimization, (2) context compression and filtering, (3) generation improvements, and (4) system-level engineering.

1. Introduction
RAG has become the backbone of AI systems that need factual grounding, long-context reasoning, or domain-specific knowledge. But with this power comes a clear downside: latency. A typical RAG pipeline includes embedding, vector search, reranking, building the prompt, and generating the answer. Each step adds delay, and at scale even small inefficiencies matter.
Both academic research and production platforms (Morphik, Ragie.ai) agree that reducing latency requires optimization across the entire pipeline, not just one part. While LLM generation is often the largest contributor to total latency, retrieval, compression, and system architecture strongly influence end-to-end speed.
This review combines academic findings with real-world engineering from Morphik and Ragie to give a complete picture of how sub-second RAG is actually achieved.

2. Where Latency Comes From
Research consistently breaks RAG latency into four categories:
Retrieval latency
Vector search over millions of embeddings


ANN index traversal


Reranking with cross-encoders


Context construction
Chunk selection


Compression and filtering


Multi-query decomposition


Building the final prompt


Generation latency
LLM forward pass


Token-by-token decoding


Larger models = slower TTFT and throughput


System-level latency
Network hops


Cold starts


Disk access and storage throughput


Poor parallelization strategies


Both Ragie and Morphik confirm this breakdown—much of their performance comes from aggressive caching, efficient ANN search, smaller contexts, and optimized generation paths.

3. Retrieval-Level Optimizations
3.1 Approximate Nearest Neighbor (ANN) Indexes
Nearly all research papers highlight ANN methods such as HNSW, IVF-PQ, FAISS GPU indexes, and ScaNN. Typical improvements:
10–100× faster retrieval


<3% recall loss


Very low memory overhead


Ragie.ai heavily uses HNSW and IVFPQ, aligning perfectly with academic recommendations.
 Morphik uses ANN as well but reduces vector count by operating at the multimodal page-level, not per chunk.

3.2 Multi-Stage Retrieval (BM25 + Dense)
Hybrid retrieval (BM25 + vectors) offers:
Higher recall on rare keywords


Faster first-stage filtering


Lower latency for structured text


Ragie uses BM25 + dense search + optional reranking.
 Morphik emphasizes multimodal routing more than BM25, because their embeddings capture visual + textual structure at the page level.

3.3 Retriever-Level Caching
Caching is one of the most effective latency reducers in all of RAG.
What caching eliminates:
Re-embedding


Re-querying


Re-ranking


Entire retrieval steps


Morphik is extremely aggressive here, caching:
Embeddings


Layout information


LLM KV-states for documents


Their p95 latency reportedly drops from ~2.1s → ~0.45s due to caching alone.
Ragie.ai also includes:
Retriever-level result caching


Prompt hashing (identical queries become instant replies)



4. Context Construction Optimizations
4.1 Chunking Strategies
Key academic findings:
Small chunks → fast retrieval


Large chunks → better accuracy but more cost


Overlap improves reasoning but inflates token count


Adaptive chunking consistently outperforms fixed size


Ragie improves chunking based on document type (e.g., tables).
 Morphik avoids traditional chunking entirely by embedding entire pages.

4.2 Query Decomposition
Many research papers show that breaking a complex question into sub-queries:
Improves retrieval precision


Reduces unnecessary context


Speeds up generation


Morphik integrates this through their Research Agent, which auto-plans sub-queries.

4.3 Context Compression & Filtering
Academic compression techniques include:
Extractive summaries


Graph-based selection


Learned embedding compression


Reasoning-based filtering


Both Morphik and Ragie compress context:
Ragie via reranking & hit filtering


Morphik via region-level extraction from page embeddings



5. Generation-Level Optimizations
5.1 Smaller Models & Quantization
Studies show that:
4-bit / 8-bit quantization


Distillation


Using 7B–13B models


dramatically reduces TTFT and throughput latency with minimal loss.
Both Ragie and Morphik recommend smaller LLMs for interactive workloads and larger models only for batch tasks.

5.2 KV-Caching
KV-caching reuses the transformer’s internal states to avoid recomputing the prefix.
Academic results show:
3–10× generation speedup with KV reuse


Morphik extends this to persistent document KV caches, where future queries referencing the same document are nearly free.

5.3 Batching and Parallelization
Research shows batching (8–32 queries) improves GPU efficiency by 1.5–4×.
 Ragie exposes deliberate batching capabilities in its production inference layer.

6. System-Level Optimizations
6.1 Distributed Architecture
Research emphasizes:
Sharded vector indexes


Microservice reranking


Load-balanced LLM servers


Async retrieval pipelines


Ragie uses a fully distributed RAG pipeline with sharding and queue-based orchestration.
 Morphik recommends GPU clusters, Ray Serve, and multi-node index builds.

6.2 Hardware
Academic benchmarks consistently highlight:
NVME SSDs for fast index loading


A100/4090 GPUs for embedding + generation


High-bandwidth RAM for CPU-based ANN


Both Morphik and Ragie stress:
GPU-first architectures


NVME retrieval servers


10Gb+ networking



7. Industry Systems as Case Studies
7.1 Morphik
Morphik focuses on multimodal, page-level RAG.
 Key strengths:
Page-level multimodal embeddings


Embedding + KV caching


Sub-second latency (target ~400ms)


Excellent on PDFs, tables, images, charts


Strong multi-step retrieval planning


Their multimodal embedding approach drastically reduces the number of vectors needed.

7.2 Ragie.ai
Ragie is a fast, clean, highly engineered text-first RAG platform.
Key strengths:
HNSW/IVFPQ


BM25 + dense hybrid


Query batching


Prompt hashing


Fast vs. high-resolution modes


Distributed architecture


It aligns extremely well with the academic literature on low-latency RAG.

8. What Actually Works (Synthesis)
Across papers and platforms, the strongest optimizations are:
Optimization
Typical Speedup
ANN (HNSW, IVFPQ)
10–100×
Embedding caching
2–5×
KV-caching
3–10×
Prompt caching
Instant
Smaller/quantized LLMs
2–8×
Batching
1.5–4×
Context filtering
20–70% fewer tokens

Sub-second RAG is achieved by combining these layers, not by any single technique.

9. Advanced Compression & Acceleration Techniques (From Academic Papers)
9.1 Embedding-Level Compression
COCOM
Up to 128× context reduction


5.69× faster decoding


22× fewer FLOPs


Works well with multi-document compression


COCOM-light reduces training time drastically


PISCO
16× compression


5× faster generation


Competitive accuracy with ~0–3% loss



9.2 Structured Compression
RECOMP
Summarizes retrieved text


Reduces context to ~6% of original


Easy drop-in method for existing pipelines



9.3 Graph-Based Retrieval
LightRAG
Replaces chunk retrieval with entity graphs


55–85% win rates over GraphRAG


Uses <100 tokens for retrieval


One API call instead of hundreds


Incremental updates (no full rebuilds)



9.4 Hardware Acceleration
CXL in-storage accelerators → 4.3× throughput


IKS index → 13–27× faster retrieval, 26× faster E2E latency



9.5 Generation Improvements
Speculative RAG
51% latency reduction


~13% accuracy improvement


Superposition Prompting
Up to 93× faster


43% more accurate


Processes multiple documents in parallel


Model Compression
LLM Compressor: prune + quantize → 4× smaller models with minimal quality loss



10. Retrieval Quality vs Latency
An important insight from multiple papers:
Better retrieval often reduces total latency, because the model needs fewer tokens to produce the correct answer.
Poor recall leads to:
more retrieved chunks


larger prompts


slower generation



11. Chunking Strategy Insights
Optimal chunk size depends on the task:
64–128 tokens → short-answer QA


512–1024 tokens → long-form technical reasoning


Retrieval model type also affects optimal sizing


Smaller chunks = faster retrieval; larger chunks = richer context.

12. Token Efficiency & Adaptive Retrieval
Methods like TeaRAG:
Reduce output tokens by 61%


Improve accuracy


Use adaptive retrieval only when needed


KV caching can also be compressed based on token importance.

13. Scheduling, Caching & System Design
Key systems:
RAGCache
Overlaps retrieval and generation


Lowers end-to-end latency


Cache-Craft
Caches chunk-level KV states


Cuts recomputation by 75%


~2× speedup


PipeRAG
2.6× speedup with adaptive retrieval frequency, parallelism, and scheduling


RAGO
55% reduction in time-to-first-token via batching and RAG-specific scheduling


EdgeRAG / AdaRAG
For low-power environments


1.8–3.8× speedup through lightweight retrievers



14. Overall Patterns and Insights
Layered optimization is mandatory
 No single optimization is enough; combining them produces compounding gains.


Latency–accuracy trade-offs aren’t linear
 Better retrieval often speeds things up.


Deployment context matters
 Chatbots, edge devices, batch jobs all require different strategies.


Decoder tuning matters
 Methods that freeze the decoder (old ICAE/xRAG approaches) perform worse.



15. Future Research Opportunities
Token-level streaming and incremental retrieval


Multimodal low-latency RAG (images, tables, PDFs)


Tail-latency (P95/P99) optimization


Retrieval + reranking co-design


Handling highly dynamic knowledge bases


Cross-node federation for enterprise retrieval



16. Conclusion
Reducing latency in RAG requires a full-stack approach. Research provides the theoretical tools—ANN indexing, compression, batching, speculative decoding, graph retrieval, and hardware acceleration. Industry systems like Morphik and Ragie.ai demonstrate how to operationalize these methods at scale.
Morphik excels with multimodal page-level embeddings, embedding + KV caching, and aggressive latency engineering.


Ragie.ai excels with hybrid search, ANN indexing, distributed architecture, and prompt-level caching.


Together, they validate the broader academic consensus:
Fast RAG is a multi-layer optimization problem. The biggest speedups come from combining retrieval improvements, compression, caching, and smart system design.
This unified literature review reflects the current state of the art and provides a practical roadmap for building low-latency RAG systems today.
