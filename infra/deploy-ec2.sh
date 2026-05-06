#!/usr/bin/env bash
set -euo pipefail

# Infex EC2 Demo Deployment
# Usage: ./infra/deploy-ec2.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(dirname "$SCRIPT_DIR")"
TF_DIR="$SCRIPT_DIR/terraform/aws-ec2"

echo "=== Infex EC2 Demo Deployment ==="

# --- Check prerequisites ---
for cmd in terraform aws ssh; do
  if ! command -v "$cmd" &>/dev/null; then
    echo "ERROR: $cmd is required but not installed."
    exit 1
  fi
done

# --- Check for SSH key ---
if [ -z "${SSH_KEY_NAME:-}" ]; then
  echo ""
  echo "Available AWS key pairs in eu-central-1:"
  aws ec2 describe-key-pairs --region eu-central-1 --query 'KeyPairs[].KeyName' --output text 2>/dev/null || echo "(none found)"
  echo ""
  echo "Set SSH_KEY_NAME to your key pair name:"
  echo "  export SSH_KEY_NAME=my-key"
  echo ""
  echo "To create a new key pair:"
  echo "  aws ec2 create-key-pair --key-name infex-demo --region eu-central-1 --query 'KeyMaterial' --output text > ~/.ssh/infex-demo.pem"
  echo "  chmod 600 ~/.ssh/infex-demo.pem"
  echo "  export SSH_KEY_NAME=infex-demo"
  exit 1
fi

# --- Check for secrets ---
if [ -z "${OPENROUTER_API_KEY:-}" ]; then
  echo "ERROR: OPENROUTER_API_KEY is required."
  echo "  export OPENROUTER_API_KEY=sk-or-..."
  exit 1
fi

BETTER_AUTH_SECRET="${BETTER_AUTH_SECRET:-$(openssl rand -base64 32)}"
POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-$(openssl rand -base64 16 | tr -dc 'a-zA-Z0-9' | head -c 20)}"

echo "Generated BETTER_AUTH_SECRET and POSTGRES_PASSWORD (if not set)"

# --- Step 1: Terraform ---
echo ""
echo "--- Step 1: Provision EC2 instance ---"
cd "$TF_DIR"
terraform init -input=false
terraform plan -var="key_name=$SSH_KEY_NAME" -out=tfplan
echo ""
read -p "Apply Terraform? (y/n) " -n 1 -r
echo ""
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
  echo "Aborted."
  exit 0
fi
terraform apply tfplan

PUBLIC_IP=$(terraform output -raw public_ip)
SSH_CMD="ssh -i ~/.ssh/${SSH_KEY_NAME}.pem -o StrictHostKeyChecking=no ec2-user@${PUBLIC_IP}"

echo ""
echo "Instance IP: $PUBLIC_IP"
echo "Waiting for instance to be ready..."
sleep 30

# Wait for SSH
for i in {1..20}; do
  if $SSH_CMD "echo ready" 2>/dev/null; then
    break
  fi
  echo "  Waiting for SSH... (attempt $i/20)"
  sleep 10
done

# Wait for user-data to finish (docker install)
echo "Waiting for Docker installation to complete..."
for i in {1..30}; do
  if $SSH_CMD "docker --version" 2>/dev/null; then
    break
  fi
  echo "  Waiting for Docker... (attempt $i/30)"
  sleep 10
done

# --- Step 2: Copy project files ---
echo ""
echo "--- Step 2: Copy project to instance ---"
cd "$REPO_ROOT"

# Create a tarball excluding unnecessary files
tar czf /tmp/infex-deploy.tar.gz \
  --exclude='.git' \
  --exclude='node_modules' \
  --exclude='.next' \
  --exclude='infra' \
  --exclude='.superpowers' \
  --exclude='docs' \
  --exclude='benchmarks' \
  --exclude='benchmark' \
  --exclude='k8s' \
  -C "$REPO_ROOT" .

scp -i ~/.ssh/${SSH_KEY_NAME}.pem -o StrictHostKeyChecking=no \
  /tmp/infex-deploy.tar.gz ec2-user@${PUBLIC_IP}:/tmp/

$SSH_CMD "mkdir -p ~/infex && tar xzf /tmp/infex-deploy.tar.gz -C ~/infex"

# Copy production compose + Caddyfile
scp -i ~/.ssh/${SSH_KEY_NAME}.pem -o StrictHostKeyChecking=no \
  "$REPO_ROOT/docker-compose.prod.yml" ec2-user@${PUBLIC_IP}:~/infex/docker-compose.prod.yml
scp -i ~/.ssh/${SSH_KEY_NAME}.pem -o StrictHostKeyChecking=no \
  "$REPO_ROOT/Caddyfile" ec2-user@${PUBLIC_IP}:~/infex/Caddyfile

rm -f /tmp/infex-deploy.tar.gz

# --- Step 3: Create .env and start services ---
echo ""
echo "--- Step 3: Start services ---"
$SSH_CMD "cat > ~/infex/.env << 'ENVEOF'
OPENROUTER_API_KEY=${OPENROUTER_API_KEY}
OPENROUTER_MODEL=${OPENROUTER_MODEL:-qwen/qwen3-235b-a22b-2507}
VLM_ENABLED=${VLM_ENABLED:-true}
VLM_MODEL=${VLM_MODEL:-qwen/qwen3.5-flash-02-23}
ENABLE_RERANKING=${ENABLE_RERANKING:-false}
BETTER_AUTH_SECRET=${BETTER_AUTH_SECRET}
POSTGRES_PASSWORD=${POSTGRES_PASSWORD}
APP_DOMAIN=infex.chorus-ai.co
API_DOMAIN=api-infex.chorus-ai.co
ENVEOF"

$SSH_CMD "cd ~/infex && docker compose -f docker-compose.prod.yml up -d --build"

# --- Step 4: Show status ---
echo ""
echo "=== Deployment Complete ==="
echo ""
echo "Public IP: $PUBLIC_IP"
echo "SSH:       $SSH_CMD"
echo ""
echo "Point these Cloudflare DNS records (A record) to: $PUBLIC_IP"
echo "  infex.chorus-ai.co     -> $PUBLIC_IP"
echo "  api-infex.chorus-ai.co -> $PUBLIC_IP"
echo ""
echo "Once DNS propagates, Caddy will auto-provision TLS certificates."
echo ""
echo "Monitor: $SSH_CMD \"cd ~/infex && docker compose -f docker-compose.prod.yml logs -f\""
echo "Status:  $SSH_CMD \"cd ~/infex && docker compose -f docker-compose.prod.yml ps\""
echo ""
echo "Estimated cost: ~\$1.50-2.00/day (t3.large + 50GB gp3 + elastic IP)"
