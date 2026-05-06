#!/bin/bash

NAMESPACE="infex"

echo "📊 Infex Cluster Status"
echo "======================="
echo ""

echo "🎯 Pods:"
kubectl get pods -n $NAMESPACE -o wide

echo ""
echo "💾 Persistent Volumes:"
kubectl get pvc -n $NAMESPACE

echo ""
echo "⚡ Horizontal Pod Autoscalers:"
kubectl get hpa -n $NAMESPACE

echo ""
echo "🔧 Services:"
kubectl get svc -n $NAMESPACE

echo ""
echo "📈 Top Resource Usage:"
kubectl top pods -n $NAMESPACE 2>/dev/null || echo "  (metrics-server not installed)"

echo ""
echo "🌐 Ingress:"
kubectl get ingress -n $NAMESPACE
