#!/bin/bash
set -e

NAMESPACE="infex"
K8S_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "🚀 Infex Kubernetes Deployment Script"
echo "======================================"

# Check prerequisites
echo "📋 Checking prerequisites..."
command -v kubectl >/dev/null 2>&1 || { echo "kubectl is required but not installed. Aborting." >&2; exit 1; }
command -v docker >/dev/null 2>&1 || { echo "docker is required but not installed. Aborting." >&2; exit 1; }

# Check cluster connection
echo "🔌 Checking cluster connection..."
kubectl cluster-info >/dev/null 2>&1 || { echo "Cannot connect to Kubernetes cluster. Aborting." >&2; exit 1; }

# Build images
echo "🔨 Building Docker images..."
cd "$K8S_DIR/.."

echo "  Building API image..."
docker build -t infex/api:latest ./api

echo "  Building App image..."
docker build -t infex/app:latest ./app

# For local clusters (kind, minikube, k3d), load images
echo "📦 Loading images into cluster (if needed)..."
if kubectl get nodes -o jsonpath='{.items[0].metadata.name}' | grep -qE '(kind|minikube|k3d)'; then
    echo "  Detected local cluster, loading images..."
    if command -v kind >/dev/null 2>&1; then
        kind load docker-image infex/api:latest
        kind load docker-image infex/app:latest
    fi
fi

# Create namespace
echo "📁 Creating namespace..."
kubectl apply -f "$K8S_DIR/base/00-namespace.yaml"

# Apply secrets and config
echo "🔐 Applying secrets and configuration..."
kubectl apply -f "$K8S_DIR/base/02-secrets.yaml"
kubectl apply -f "$K8S_DIR/base/01-configmap.yaml"

# Apply storage prerequisites
echo "💾 Setting up storage..."
kubectl apply -f "$K8S_DIR/base/10-postgres.yaml"
kubectl apply -f "$K8S_DIR/base/11-redis.yaml"
kubectl apply -f "$K8S_DIR/base/12-qdrant.yaml"
kubectl apply -f "$K8S_DIR/base/13-minio.yaml"
kubectl apply -f "$K8S_DIR/base/14-ollama.yaml"

# Wait for databases to be ready
echo "⏳ Waiting for databases to be ready..."
kubectl wait --for=condition=ready pod -l app=postgres,role=primary -n $NAMESPACE --timeout=300s || true
kubectl wait --for=condition=ready pod -l app=redis -n $NAMESPACE --timeout=300s || true
kubectl wait --for=condition=ready pod -l app=qdrant -n $NAMESPACE --timeout=300s || true
kubectl wait --for=condition=ready pod -l app=minio -n $NAMESPACE --timeout=300s || true
kubectl wait --for=condition=ready pod -l app=ollama -n $NAMESPACE --timeout=300s || true

# Apply API and workers
echo "🎯 Deploying API and workers..."
kubectl apply -f "$K8S_DIR/base/20-api.yaml"
kubectl apply -f "$K8S_DIR/base/21-workers.yaml"

# Apply frontend
echo "🎨 Deploying frontend..."
kubectl apply -f "$K8S_DIR/base/22-frontend.yaml"

# Apply network policies
echo "🔒 Applying network policies..."
kubectl apply -f "$K8S_DIR/base/30-ingress-networkpolicy.yaml"

# Apply monitoring
echo "📊 Deploying monitoring stack..."
kubectl apply -f "$K8S_DIR/monitoring/prometheus-grafana.yaml"

# Wait for deployments
echo "⏳ Waiting for deployments to be ready..."
kubectl wait --for=condition=available deployment/infex-api -n $NAMESPACE --timeout=300s || true
kubectl wait --for=condition=available deployment/infex-app -n $NAMESPACE --timeout=300s || true

echo ""
echo "✅ Deployment complete!"
echo ""
echo "📊 Check status with:"
echo "  kubectl get pods -n $NAMESPACE"
echo ""
echo "🔗 Access the application:"
echo "  Add to /etc/hosts: $(kubectl get nodes -o jsonpath='{.items[0].status.addresses[0].address}') infex.local api.infex.local grafana.infex.local"
echo "  Frontend: https://infex.local"
echo "  API: https://api.infex.local"
echo "  Grafana: https://grafana.infex.local (admin/admin)"
echo ""
echo "📈 To scale workers:"
echo "  kubectl scale deployment infex-worker-embedder --replicas=10 -n $NAMESPACE"
echo ""
