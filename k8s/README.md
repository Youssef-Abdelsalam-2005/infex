# Infex Kubernetes Deployment

Production-ready Kubernetes manifests for deploying Infex at scale with self-hosted infrastructure (no external services required).

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         Kubernetes Cluster                       │
│                                                                  │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────────┐  │
│  │   Ingress   │  │   Ingress   │  │   Ingress (Grafana)     │  │
│  │  infex.local│  │api.infex.loc│  │  grafana.infex.local    │  │
│  └──────┬──────┘  └──────┬──────┘  └───────────┬─────────────┘  │
│         │                │                      │                │
│  ┌──────▼──────┐  ┌──────▼──────┐              │                │
│  │  Frontend   │  │   API       │              │                │
│  │  (3+ pods)  │  │  (3+ pods)  │              │                │
│  │     HPA     │  │     HPA     │              │                │
│  └─────────────┘  └──────┬──────┘              │                │
│                          │                      │                │
│  ┌───────────────────────┼──────────────────────┤                │
│  │                       │                      │                │
│  ▼                       ▼                      ▼                │
│  ┌──────────┐  ┌──────────┐  ┌────────┐  ┌────────┐  ┌────────┐ │
│  │ Postgres │  │  Redis   │  │ Qdrant │  │ MinIO  │  │ Ollama │ │
│  │ Primary  │  │ Cluster  │  │ Cluster│  │  (S3)  │  │(Embedd)│ │
│  │+ Replica │  │  (3 pods)│  │(3 pods)│  │        │  │        │ │
│  └──────────┘  └──────────┘  └────────┘  └────────┘  └────────┘ │
│                                                                  │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐   │
│  │Parser Worker │  │Preprocessor  │  │   Chunker Worker     │   │
│  │   (2+ pods)  │  │Worker (2+)   │  │     (3+ pods)        │   │
│  │     HPA      │  │    HPA       │  │        HPA           │   │
│  └──────────────┘  └──────────────┘  └──────────────────────┘   │
│                                                                  │
│  ┌──────────────────────┐  ┌────────────────────────────────┐   │
│  │Context-Enricher      │  │     Embedder Worker            │   │
│  │   Worker (2+ pods)   │  │       (5+ pods)                │   │
│  │       HPA            │  │         HPA                    │   │
│  └──────────────────────┘  └────────────────────────────────┘   │
│                                                                  │
│  ┌──────────────┐  ┌──────────────┐                              │
│  │ Prometheus   │  │   Grafana    │                              │
│  │ (Metrics)    │  │ (Dashboards) │                              │
│  └──────────────┘  └──────────────┘                              │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

## Key Features

### Sharding & Distribution

1. **Qdrant Cluster (Vector DB)**
   - 3-node cluster with automatic sharding
   - Shards distributed across nodes for parallel search
   - Replication factor: 2 (each shard has a copy)
   - P2P consensus for cluster coordination

2. **PostgreSQL Read Replicas**
   - Primary for writes
   - Replica for read-heavy queries
   - Automatic failover support

3. **Redis Cluster**
   - 3-node cluster for queue distribution
   - Automatic partitioning of queue data

### Horizontal Pod Autoscaling (HPA)

Each component scales independently based on load:

| Component | Min | Max | Triggers |
|-----------|-----|-----|----------|
| API | 3 | 20 | CPU 70%, Memory 80% |
| Frontend | 3 | 15 | CPU 70%, Memory 80% |
| Parser Worker | 2 | 10 | Queue depth 10+, CPU 70% |
| Preprocessor | 2 | 10 | Queue depth 10+, CPU 70% |
| Chunker | 3 | 15 | Queue depth 10+, CPU 70% |
| Context Enricher | 2 | 10 | Queue depth 10+, CPU 70% |
| Embedder | 5 | 30 | Queue depth 10+, CPU 70% |

### Worker Isolation

Workers run as **separate deployments**, allowing:
- Independent scaling based on queue depth
- Resource allocation per worker type
- Individual rolling updates
- Targeted resource limits

Example: Embedder workers need more resources and scale to 30 pods, while Parser workers only scale to 10.

## Quick Start

### Prerequisites

- Kubernetes cluster (1.24+)
- kubectl configured
- Docker
- Ingress controller (nginx recommended)
- cert-manager (for TLS)
- Storage class `fast-ssd` (or modify manifests)

### 1. Prepare Secrets

Edit `base/02-secrets.yaml`:

```bash
# Generate auth secret
openssl rand -base64 32

# Edit the file
vim k8s/base/02-secrets.yaml
```

### 2. Deploy

```bash
cd k8s
./scripts/deploy.sh
```

### 3. Configure DNS

Add to `/etc/hosts` (or configure DNS):

```
<CLUSTER_IP> infex.local api.infex.local grafana.infex.local
```

### 4. Access

- **Frontend**: https://infex.local
- **API**: https://api.infex.local
- **Grafana**: https://grafana.infex.local (admin/admin)

## Scaling Guide

### Manual Scaling

```bash
# Scale API
kubectl scale deployment infex-api --replicas=10 -n infex

# Scale embedder workers (heavy processing)
kubectl scale deployment infex-worker-embedder --replicas=20 -n infex

# Scale all workers
kubectl scale deployment -l app=infex-worker --replicas=5 -n infex
```

### Adjusting HPA Limits

```bash
# Edit HPA for embedder workers
kubectl edit hpa infex-worker-embedder-hpa -n infex
```

### Vertical Scaling

Edit deployment resources:

```bash
kubectl edit deployment infex-worker-embedder -n infex
```

Change:
```yaml
resources:
  requests:
    memory: "1Gi"    # Increase from 512Mi
    cpu: "1000m"     # Increase from 500m
  limits:
    memory: "2Gi"    # Increase from 1Gi
    cpu: "2000m"     # Increase from 1000m
```

## Performance Tuning

### Qdrant Sharding Strategy

The vector database uses consistent hashing for sharding:

```yaml
# Default configuration in 12-qdrant.yaml
shard_number: 4          # Number of shards
replication_factor: 2    # Copies per shard
write_consistency_factor: 1
```

**When to increase shards:**
- >1M vectors: Increase to 8 shards
- >10M vectors: Increase to 16 shards + consider Qdrant Cloud

**Memory calculation:**
```
Memory per shard = vectors_per_shard × 768 dims × 4 bytes × replication_factor

Example: 1M vectors, 4 shards, replication=2
= 250K × 768 × 4 × 2 = ~1.5GB per node
```

### PostgreSQL Optimization

The primary node is tuned for production:

```
max_connections = 200
shared_buffers = 256MB
effective_cache_size = 768MB
wal_level = replica
max_wal_senders = 10
```

**Read replica** handles:
- List queries
- Search metadata
- Analytics

**Primary** handles:
- Writes
- Auth
- Job state updates

### Queue Optimization

Each worker type has different throughput characteristics:

| Worker | Avg Time | Bottleneck |
|--------|----------|------------|
| Parser | ~2s | CPU (PDF parsing) |
| Preprocessor | ~1s | CPU (text cleaning) |
| Chunker | ~0.5s | Memory (chunk size) |
| Context Enricher | ~5s | Ollama API latency |
| Embedder | ~3s | Ollama embedding latency |

**Embedder scaling is critical** - it's the slowest step and becomes the bottleneck during bulk ingestion.

## Monitoring

### Key Metrics

Access Prometheus at `http://prometheus:9090` (port-forward):

```bash
kubectl port-forward svc/prometheus 9090:9090 -n infex
```

**Critical queries:**

```promql
# API error rate
rate(http_requests_total{status=~"5.."}[5m])

# Queue depth by type
queue_depth

# Search latency P95
histogram_quantile(0.95, rate(search_latency_seconds_bucket[5m]))

# Embedding rate
rate(queue_jobs_total{queue="embedder"}[5m])

# Qdrant cluster health
qdrant_cluster_peers_count
```

### Grafana Dashboards

Pre-configured dashboards:
- Infex Overview (API, queues, search)
- PostgreSQL metrics (if exporter added)
- Redis metrics (if exporter added)

Add to `monitoring/prometheus-grafana.yaml` to extend.

## Troubleshooting

### Pods stuck in Pending

```bash
# Check resource constraints
kubectl describe pod <pod-name> -n infex

# Check storage class
kubectl get storageclass

# Check PV availability
kubectl get pv
```

### Workers not processing

```bash
# Check Redis connectivity
kubectl exec -it <api-pod> -n infex -- redis-cli -h redis-cluster ping

# Check queue depths
kubectl exec -it <api-pod> -n infex -- redis-cli --cluster call redis-cluster:6379 llen bull:embedder:wait

# Check worker logs
kubectl logs -l app=infex-worker,worker-type=embedder -n infex --tail=100
```

### Qdrant cluster issues

```bash
# Check cluster health
kubectl exec -it qdrant-cluster-0 -n infex -- curl localhost:6333/cluster

# Check shard distribution
kubectl exec -it qdrant-cluster-0 -n infex -- curl localhost:6333/collections/questions/cluster
```

### Database connection issues

```bash
# Check connection pool exhaustion
kubectl logs -l app=infex-api -n infex --tail=50 | grep -i "connection"

# Check postgres logs
kubectl logs postgres-primary-0 -n infex --tail=100
```

## Production Checklist

Before going live:

- [ ] Change all secrets in `02-secrets.yaml`
- [ ] Configure TLS certificates (cert-manager)
- [ ] Set up external DNS
- [ ] Configure backup jobs for PostgreSQL and Qdrant
- [ ] Set up log aggregation (EFK/Loki)
- [ ] Configure alerting rules in Prometheus
- [ ] Test failover scenarios
- [ ] Load test with realistic traffic
- [ ] Document runbooks

## File Structure

```
k8s/
├── base/
│   ├── 00-namespace.yaml          # Namespace definition
│   ├── 01-configmap.yaml          # Application config
│   ├── 02-secrets.yaml            # Secrets (CHANGE THESE)
│   ├── 10-postgres.yaml           # PostgreSQL + replica
│   ├── 11-redis.yaml              # Redis cluster
│   ├── 12-qdrant.yaml             # Qdrant cluster (sharded)
│   ├── 13-minio.yaml              # S3-compatible storage
│   ├── 14-ollama.yaml             # Embedding service
│   ├── 20-api.yaml                # API deployment + HPA
│   ├── 21-workers.yaml            # All worker deployments + HPAs
│   ├── 22-frontend.yaml           # Frontend deployment + HPA
│   └── 30-ingress-networkpolicy.yaml  # Ingress + security
├── monitoring/
│   └── prometheus-grafana.yaml    # Observability stack
└── scripts/
    ├── deploy.sh                  # Deploy everything
    ├── teardown.sh                # Remove everything
    └── status.sh                  # Check cluster status
```

## Cost Estimate (Self-Hosted K8s)

| Component | Nodes | Specs | Monthly |
|-----------|-------|-------|---------|
| Control plane | 1 | 2 vCPU, 4GB | $20 |
| Workers | 3 | 4 vCPU, 16GB | $180 |
| Storage | 1TB | SSD | $50 |
| **Total** | | | **~$250/mo** |

Compare to managed services:
- AWS EKS + RDS + ElastiCache + OpenSearch: ~$800/mo
- GCP GKE + Cloud SQL + Memorystore: ~$700/mo
- Fly.io (serverless): ~$100-200/mo (but external dependencies)

## Support

- Check `../documents/deployment_scaling_strategy.md` for detailed architecture decisions
- Review application logs: `kubectl logs -f deployment/infex-api -n infex`
- Check events: `kubectl get events -n infex --sort-by='.lastTimestamp'`
