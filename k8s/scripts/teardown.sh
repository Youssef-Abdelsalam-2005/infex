#!/bin/bash
set -e

NAMESPACE="infex"
K8S_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

echo "🗑️  Infex Kubernetes Teardown Script"
echo "====================================="

read -p "⚠️  This will delete ALL Infex resources. Are you sure? (y/N) " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    echo "Aborted."
    exit 0
fi

echo "Deleting all resources..."

kubectl delete -f "$K8S_DIR/base/" --ignore-not-found=true
kubectl delete -f "$K8S_DIR/monitoring/" --ignore-not-found=true
kubectl delete namespace $NAMESPACE --ignore-not-found=true

echo "✅ Teardown complete!"
