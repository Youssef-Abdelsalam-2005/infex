#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PRODUCTION_DIR="${SCRIPT_DIR}/../production"

echo "🚀 Infex Production Deployment"
echo "==============================="
echo ""

# Check if kubectl is configured for eu-central-1
CURRENT_CONTEXT=$(kubectl config current-context 2>/dev/null || echo "none")
echo "📍 Current context: ${CURRENT_CONTEXT}"

if [[ ! "$CURRENT_CONTEXT" =~ "eu-central-1" ]]; then
    echo "⚠️  Warning: Current context is not in eu-central-1"
    echo "Available contexts in eu-central-1:"
    kubectl config get-contexts | grep eu-central-1 || echo "None found"
    echo ""
    read -p "Do you want to continue anyway? (y/N) " -n 1 -r
    echo
    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo "Aborted."
        exit 1
    fi
fi

# Check storage class
echo ""
echo "💾 Checking storage class..."
if ! kubectl get storageclass gp3 &>/dev/null; then
    echo "⚠️  Warning: gp3 storage class not found"
    echo "Available storage classes:"
    kubectl get storageclass
    echo ""
    if kubectl get storageclass gp2 &>/dev/null; then
        echo "Auto-switching to gp2 storage class..."
        sed -i 's/storageClassName: gp3/storageClassName: gp2/g' "${PRODUCTION_DIR}"/*.yaml
        echo "✅ Updated manifests to use gp2"
    else
        echo "You may need to update the manifests manually to use an available storage class"
        read -p "Continue anyway? (y/N) " -n 1 -r
        echo
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            exit 1
        fi
    fi
fi

# Check for cert-manager
echo ""
echo "🔒 Checking cert-manager..."
if ! kubectl get pods -n cert-manager &>/dev/null; then
    echo "⚠️  Warning: cert-manager not found. TLS certificates won't be issued."
    echo "Install with: kubectl apply -f https://github.com/cert-manager/cert-manager/releases/download/v1.13.0/cert-manager.yaml"
fi

# Check for nginx ingress
echo ""
echo "🌐 Checking nginx ingress controller..."
if ! kubectl get pods -n ingress-nginx &>/dev/null; then
    echo "⚠️  Warning: nginx ingress controller not found"
    echo "Install with: kubectl apply -f https://raw.githubusercontent.com/kubernetes/ingress-nginx/main/deploy/static/provider/aws/deploy.yaml"
fi

echo ""
echo "📋 Edit secrets before deploying? (recommended)"
read -p "Edit 00-namespace.yaml to set secrets? (y/N) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    ${EDITOR:-nano} "${PRODUCTION_DIR}/00-namespace.yaml"
fi

echo ""
echo "🚀 Deploying to Kubernetes..."
kubectl apply -k "${PRODUCTION_DIR}"

echo ""
echo "⏳ Waiting for deployments to be ready..."
echo "This may take a few minutes..."

# Wait for databases first
echo "  Waiting for PostgreSQL..."
kubectl wait --for=condition=ready pod -l app=postgres -n infex --timeout=300s || true

echo "  Waiting for Redis..."
kubectl wait --for=condition=ready pod -l app=redis -n infex --timeout=300s || true

echo "  Waiting for Qdrant..."
kubectl wait --for=condition=ready pod -l app=qdrant -n infex --timeout=300s || true

echo "  Waiting for MinIO..."
kubectl wait --for=condition=ready pod -l app=minio -n infex --timeout=300s || true

echo "  Waiting for Ollama..."
kubectl wait --for=condition=ready pod -l app=ollama -n infex --timeout=300s || true

echo "  Waiting for API..."
kubectl wait --for=condition=available deployment/infex-api -n infex --timeout=300s || true

echo "  Waiting for Frontend..."
kubectl wait --for=condition=available deployment/infex-app -n infex --timeout=300s || true

echo ""
echo "✅ Deployment complete!"
echo ""
echo "📊 Status:"
kubectl get pods -n infex

echo ""
echo "🔗 Next steps:"
echo ""
echo "1. Get the ingress IP/hostname:"
echo "   kubectl get ingress -n infex"
echo ""
echo "2. Add DNS records in Cloudflare for chorus-ai.co:"
echo "   Type: A"
echo "   Name: rag → <INGRESS_IP>"
echo "   Name: api-rag → <INGRESS_IP>"
echo ""
echo "3. Pull the embedding model:"
echo "   kubectl exec -it deployment/ollama -n infex -- ollama pull nomic-embed-text-v2-moe"
echo ""
echo "4. Access your application:"
echo "   Frontend: https://rag.chorus-ai.co"
echo "   API: https://api-rag.chorus-ai.co"
echo ""
echo "📈 To scale the application:"
echo "   kubectl scale deployment infex-api --replicas=5 -n infex"
echo "   kubectl scale deployment infex-app --replicas=5 -n infex"
echo ""
