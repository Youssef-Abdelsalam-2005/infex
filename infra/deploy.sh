#!/usr/bin/env bash
set -euo pipefail

# Infex deployment script
# Usage: ./infra/deploy.sh [demo|production]

ENVIRONMENT="${1:-demo}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(dirname "$SCRIPT_DIR")"
TF_DIR="$SCRIPT_DIR/terraform/aws"
HELM_DIR="$SCRIPT_DIR/helm/infex"

echo "=== Infex Deployment ($ENVIRONMENT) ==="

# --- Step 1: Terraform ---
echo ""
echo "--- Step 1: Terraform (AWS Infrastructure) ---"

TFVARS_FILE="terraform.tfvars"
if [ "$ENVIRONMENT" = "production" ]; then
  TFVARS_FILE="terraform-prod.tfvars"
fi

cd "$TF_DIR"
terraform init
terraform plan -var-file="$TFVARS_FILE" -out=tfplan
echo ""
read -p "Apply Terraform changes? (y/n) " -n 1 -r
echo ""
if [[ $REPLY =~ ^[Yy]$ ]]; then
  terraform apply tfplan
else
  echo "Terraform apply skipped. Attempting to read existing outputs..."
  if ! terraform output -raw cluster_name > /dev/null 2>&1; then
    echo "No existing Terraform state found. Run the script again and apply to proceed."
    exit 0
  fi
fi

# Get outputs
CLUSTER_NAME=$(terraform output -raw cluster_name)
REGION=$(terraform output -raw region)
ECR_API=$(terraform output -raw ecr_api_url)
ECR_APP=$(terraform output -raw ecr_app_url)

# --- Step 2: Configure kubectl ---
echo ""
echo "--- Step 2: Configure kubectl ---"
aws eks update-kubeconfig --name "$CLUSTER_NAME" --region "$REGION"

# --- Step 3: Install prerequisites ---
echo ""
echo "--- Step 3: Install NGINX Ingress Controller + cert-manager ---"

# NGINX Ingress
if ! helm list -n ingress-nginx | grep -q ingress-nginx; then
  helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx 2>/dev/null || true
  helm repo update
  helm install ingress-nginx ingress-nginx/ingress-nginx \
    -n ingress-nginx --create-namespace \
    --set controller.service.type=LoadBalancer
  echo "Waiting for ingress controller to be ready..."
  kubectl wait --namespace ingress-nginx \
    --for=condition=ready pod \
    --selector=app.kubernetes.io/component=controller \
    --timeout=120s
else
  echo "NGINX Ingress already installed, skipping."
fi

# cert-manager
if ! helm list -n cert-manager | grep -q cert-manager; then
  helm repo add jetstack https://charts.jetstack.io 2>/dev/null || true
  helm repo update
  helm install cert-manager jetstack/cert-manager \
    -n cert-manager --create-namespace \
    --set crds.enabled=true
  echo "Waiting for cert-manager to be ready..."
  kubectl wait --namespace cert-manager \
    --for=condition=ready pod \
    --selector=app.kubernetes.io/instance=cert-manager \
    --timeout=120s
else
  echo "cert-manager already installed, skipping."
fi

# ClusterIssuer for Let's Encrypt
kubectl apply -f - <<'EOF'
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-prod
spec:
  acme:
    server: https://acme-v02.api.letsencrypt.org/directory
    email: admin@chorus-ai.co
    privateKeySecretRef:
      name: letsencrypt-prod
    solvers:
      - http01:
          ingress:
            class: nginx
EOF

# --- Step 4: Build and push images ---
echo ""
echo "--- Step 4: Build and push Docker images ---"
ECR_REGISTRY="${ECR_API%%/*}"
aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "$ECR_REGISTRY"

echo "Building API image..."
docker build -t "$ECR_API:latest" "$REPO_ROOT/api"
docker push "$ECR_API:latest"

echo "Building App image..."
docker build -t "$ECR_APP:latest" "$REPO_ROOT/app"
docker push "$ECR_APP:latest"

# --- Step 5: Deploy with Helm ---
echo ""
echo "--- Step 5: Deploy Infex with Helm ---"

VALUES_FILE="values-demo.yaml"
if [ "$ENVIRONMENT" = "production" ]; then
  VALUES_FILE="values-production.yaml"
fi

# Check for required secrets
if [ -z "${BETTER_AUTH_SECRET:-}" ] || [ -z "${OPENROUTER_API_KEY:-}" ] || [ -z "${POSTGRES_PASSWORD:-}" ]; then
  echo ""
  echo "Required environment variables:"
  echo "  BETTER_AUTH_SECRET  - Auth encryption key (generate with: openssl rand -base64 32)"
  echo "  OPENROUTER_API_KEY  - OpenRouter API key"
  echo "  POSTGRES_PASSWORD   - PostgreSQL password"
  echo ""
  echo "Set them and re-run, or export them now."
  exit 1
fi

cd "$HELM_DIR"
helm upgrade --install infex . \
  -n infex --create-namespace \
  -f "$VALUES_FILE" \
  --set global.imageRegistry="$ECR_REGISTRY" \
  --set api.image.repository="${ECR_API##*/}" \
  --set app.image.repository="${ECR_APP##*/}" \
  --set secrets.betterAuthSecret="$BETTER_AUTH_SECRET" \
  --set secrets.openrouterApiKey="$OPENROUTER_API_KEY" \
  --set secrets.postgresPassword="$POSTGRES_PASSWORD"

# --- Step 6: Show status ---
echo ""
echo "--- Step 6: Deployment Status ---"
echo ""
kubectl get pods -n infex
echo ""

# Get load balancer hostname
LB_HOSTNAME=$(kubectl get svc -n ingress-nginx ingress-nginx-controller \
  -o jsonpath='{.status.loadBalancer.ingress[0].hostname}' 2>/dev/null || echo "pending")

echo "=== Deployment Complete ==="
echo ""
echo "Load Balancer: $LB_HOSTNAME"
echo ""
echo "Point these Cloudflare DNS records (CNAME) to the load balancer:"
echo "  infex.chorus-ai.co     -> $LB_HOSTNAME"
echo "  api-infex.chorus-ai.co -> $LB_HOSTNAME"
echo ""
echo "Monitor pods: kubectl get pods -n infex -w"
echo "View logs:    kubectl logs -n infex -l app=infex-api -f"
