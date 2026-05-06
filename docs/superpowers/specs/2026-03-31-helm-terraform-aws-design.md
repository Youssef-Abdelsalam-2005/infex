# Infex Infrastructure Design: Helm + Terraform for AWS (Multi-Cloud Ready)

**Date:** 2026-03-31
**Status:** Draft
**Domain:** infex.chorus-ai.co (Cloudflare DNS)

## Overview

Deploy the Infex RAG platform to AWS EKS using Terraform for cloud infrastructure and a single Helm chart for all application components. The architecture is designed for a demo environment first, with production configs as a values-file swap, and multi-cloud support via per-provider Terraform modules sharing the same Helm chart.

## Goals

1. Deploy all Infex services (app, api, postgres, redis, qdrant, ollama) to AWS EKS
2. Single Helm chart works on any Kubernetes cluster regardless of cloud provider
3. Terraform modules are per-provider (AWS first, GCP/Azure/OCI later)
4. Demo environment is cheap (small instances, single replicas) with production scaling via values
5. Managed services (RDS, ElastiCache) are an opt-in toggle for future use
6. Ollama runs CPU-only by default, GPU node group is opt-in

## Directory Structure

```
infra/
  terraform/
    aws/
      main.tf                # Root module
      variables.tf           # Input variables
      outputs.tf             # Cluster endpoint, registry URL, etc.
      versions.tf            # Provider version constraints
      vpc.tf                 # VPC, subnets, NAT gateway
      eks.tf                 # EKS cluster, node groups
      ecr.tf                 # Container registries for api + app
      iam.tf                 # IAM roles, policies, IRSA
      security-groups.tf     # Additional SG rules
      terraform.tfvars       # Default variable values (demo)
      terraform-prod.tfvars  # Production overrides
    gcp/                     # Future: GKE, VPC, GCR/AR
    azure/                   # Future: AKS, VNET, ACR
    oci/                     # Future: OKE, VCN, OCIR
    modules/                 # Future: shared abstractions
  helm/
    infex/
      Chart.yaml
      values.yaml            # Base/default values
      values-demo.yaml       # Demo overrides (small, single-replica)
      values-production.yaml # Production overrides (HA, larger resources)
      templates/
        _helpers.tpl
        namespace.yaml
        configmap.yaml
        secrets.yaml
        postgres/
          statefulset.yaml
          service.yaml
          pvc.yaml
        redis/
          statefulset.yaml
          service.yaml
          pvc.yaml
        qdrant/
          statefulset.yaml
          service.yaml
          pvc.yaml
        ollama/
          statefulset.yaml
          service.yaml
          pvc.yaml
          model-pull-job.yaml
        api/
          deployment.yaml
          service.yaml
          hpa.yaml
        app/
          deployment.yaml
          service.yaml
        ingress.yaml
        networkpolicy.yaml
```

## Terraform Design (AWS)

### VPC

- 1 VPC with CIDR `10.0.0.0/16`
- 3 public subnets (one per AZ) for load balancers
- 3 private subnets (one per AZ) for EKS nodes
- NAT gateway (single for demo, one-per-AZ for production)
- Tags for EKS subnet auto-discovery (`kubernetes.io/cluster/<name>`, `kubernetes.io/role/elb`)

### EKS Cluster

- Kubernetes version: 1.31
- Managed node groups:
  - **general**: `t3.large` (2 vCPU, 8GB), 1-2 nodes (demo), 2-4 nodes (prod). Runs app, api, postgres, redis, qdrant.
  - **ollama-cpu**: `m5.large` (2 vCPU, 8GB), 0-1 nodes (demo). Tainted `workload=ollama:NoSchedule` so only Ollama pods land here.
  - **ollama-gpu** (opt-in, disabled by default): `g5.xlarge`, 0-1 nodes. Same taint. Enabled via `enable_gpu_node_group = true`.
- OIDC provider for IRSA (IAM Roles for Service Accounts)
- EKS managed add-ons: vpc-cni, coredns, kube-proxy, ebs-csi-driver

### ECR

- Two repositories: `infex-api`, `infex-app`
- Lifecycle policy: keep last 10 images, expire untagged after 7 days

### IAM

- EKS cluster role + node group role with standard managed policies
- IRSA role for ebs-csi-driver (required for PVC provisioning)
- Optional: IRSA roles for future external-dns, cert-manager if needed

### Security Groups

- EKS cluster SG (managed by EKS)
- Node SG allowing inter-node traffic on all ports (for pod-to-pod)
- ALB SG allowing 80/443 inbound from `0.0.0.0/0`

### Variables

Key Terraform variables with demo defaults:

| Variable | Demo Default | Production |
|---|---|---|
| `cluster_name` | `infex-demo` | `infex-prod` |
| `region` | `eu-north-1` | configurable |
| `general_instance_type` | `t3.large` | `t3.xlarge` |
| `general_min_size` | `1` | `2` |
| `general_max_size` | `2` | `4` |
| `ollama_instance_type` | `m5.large` | `m5.xlarge` |
| `enable_gpu_node_group` | `false` | `false` |
| `gpu_instance_type` | `g5.xlarge` | `g5.xlarge` |
| `nat_gateway_count` | `1` | `3` |
| `enable_managed_postgres` | `false` | `true` (future) |
| `enable_managed_redis` | `false` | `true` (future) |

### Outputs

Terraform outputs consumed by Helm deployment:

- `cluster_endpoint` — EKS API endpoint
- `cluster_ca_certificate` — For kubeconfig
- `ecr_api_url` — ECR repo URL for API image
- `ecr_app_url` — ECR repo URL for App image
- `cluster_name` — For `aws eks update-kubeconfig`

## Helm Chart Design

### Chart.yaml

- `name: infex`
- `version: 0.1.0`
- `appVersion: 1.0.0`
- No subchart dependencies — all templates are in-chart for simplicity

### Values Hierarchy

`values.yaml` (base) is merged with environment-specific overrides:

```bash
# Demo
helm install infex ./infra/helm/infex -f infra/helm/infex/values-demo.yaml

# Production
helm install infex ./infra/helm/infex -f infra/helm/infex/values-production.yaml
```

### Core Values Structure

```yaml
global:
  namespace: infex
  domain: infex.chorus-ai.co
  apiDomain: api-infex.chorus-ai.co
  storageClass: gp2          # Override per cloud (e.g., standard for GCP)
  imageRegistry: ""           # Set to ECR URL via --set

# Per-component configuration
app:
  image:
    repository: infex-app
    tag: latest
  replicas: 1
  resources:
    requests: { cpu: 64m, memory: 128Mi }
    limits: { cpu: 200m, memory: 256Mi }
  port: 3000

api:
  image:
    repository: infex-api
    tag: latest
  replicas: 1
  resources:
    requests: { cpu: 200m, memory: 256Mi }
    limits: { cpu: 500m, memory: 512Mi }
  port: 4000
  env:
    queueConcurrency: "10"
    queueRateLimitMax: "100"
    queueRateLimitDuration: "60000"

postgres:
  enabled: true               # Set false when using managed RDS
  image: postgres:15-alpine
  replicas: 1                  # 1 for demo, 2 for production (primary + replica)
  storage: 20Gi               # 20Gi demo, 100Gi production
  resources:
    requests: { cpu: 250m, memory: 512Mi }
    limits: { cpu: 1000m, memory: 2Gi }

redis:
  enabled: true               # Set false when using managed ElastiCache
  image: redis:alpine
  replicas: 1
  storage: 5Gi
  resources:
    requests: { cpu: 50m, memory: 128Mi }
    limits: { cpu: 200m, memory: 512Mi }

qdrant:
  enabled: true
  image: qdrant/qdrant:latest
  replicas: 1
  storage: 20Gi
  resources:
    requests: { cpu: 200m, memory: 512Mi }
    limits: { cpu: 500m, memory: 1Gi }

ollama:
  enabled: true
  image: ollama/ollama:latest
  model: nomic-embed-text-v2-moe
  storage: 20Gi
  resources:
    requests: { cpu: 500m, memory: 1Gi }
    limits: { cpu: 1500m, memory: 2Gi }
  nodeSelector: {}             # Set to ollama node group label
  tolerations: []              # Set for ollama taint
  gpu:
    enabled: false
    resources:
      limits:
        nvidia.com/gpu: 1

ingress:
  enabled: true
  className: nginx
  annotations:
    nginx.ingress.kubernetes.io/proxy-body-size: "100m"
    nginx.ingress.kubernetes.io/proxy-read-timeout: "600"
    nginx.ingress.kubernetes.io/proxy-send-timeout: "600"
  tls:
    enabled: true
    clusterIssuer: letsencrypt-prod

secrets:
  betterAuthSecret: ""         # Set via --set or external secret
  openrouterApiKey: ""
  postgresPassword: ""
  s3AccessKey: ""
  s3SecretKey: ""

# External service URLs (used when in-cluster services are disabled)
external:
  postgresUrl: ""              # Set when postgres.enabled=false (RDS endpoint)
  redisUrl: ""                 # Set when redis.enabled=false (ElastiCache endpoint)
```

### Managed Services Toggle

When `postgres.enabled=false`:
- Postgres StatefulSet/Service/PVC templates are skipped
- `external.postgresUrl` is injected into the API configmap as `DATABASE_URL`
- Same pattern for Redis

This means switching to RDS is:
1. `terraform apply` with `enable_managed_postgres = true` (creates RDS instance, outputs endpoint)
2. `helm upgrade` with `--set postgres.enabled=false --set external.postgresUrl=<rds-endpoint>`

### Ingress

- NGINX Ingress Controller (deployed via Helm as a prerequisite)
- Two hosts:
  - `infex.chorus-ai.co` → app service port 3000
  - `api-infex.chorus-ai.co` → api service port 4000
- TLS via cert-manager + Let's Encrypt
- After deploy: point Cloudflare DNS A/CNAME records to the AWS ALB created by the ingress controller

### Network Policies

Translated from existing k8s manifests:
- App: ingress from ingress controller only
- API: ingress from ingress controller + app
- Postgres: ingress from API only
- Redis: ingress from API only
- Qdrant: ingress from API only
- Ollama: ingress from API only

### Init Containers

Preserved from existing manifests:
- API deployment has init containers that wait for postgres, redis, and qdrant readiness (busybox + netcat)
- Ollama has a model-pull Job that runs `ollama pull <model>` after the server starts

### Health Checks

All services get liveness and readiness probes:
- App: HTTP GET `/` on port 3000
- API: HTTP GET `/health` on port 4000
- Postgres: `pg_isready`
- Redis: `redis-cli ping`
- Qdrant: HTTP GET on port 6333
- Ollama: HTTP GET on port 11434

## Deployment Workflow

### Prerequisites

1. AWS CLI configured (`aws configure`)
2. Terraform >= 1.5
3. Helm >= 3.12
4. kubectl
5. Docker (for building/pushing images)

### Step-by-Step

```bash
# 1. Provision AWS infrastructure
cd infra/terraform/aws
terraform init
terraform plan -var-file=terraform.tfvars
terraform apply -var-file=terraform.tfvars

# 2. Configure kubectl
aws eks update-kubeconfig --name infex-demo --region eu-north-1

# 3. Install prerequisites (nginx-ingress, cert-manager)
helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx
helm install ingress-nginx ingress-nginx/ingress-nginx -n ingress-nginx --create-namespace

helm repo add jetstack https://charts.jetstack.io
helm install cert-manager jetstack/cert-manager -n cert-manager --create-namespace --set crds.enabled=true

# 4. Build and push images
ECR_API=$(terraform output -raw ecr_api_url)
ECR_APP=$(terraform output -raw ecr_app_url)
aws ecr get-login-password --region eu-north-1 | docker login --username AWS --password-stdin $ECR_API

docker build -t $ECR_API:latest ./api
docker push $ECR_API:latest
docker build -t $ECR_APP:latest ./app
docker push $ECR_APP:latest

# 5. Deploy with Helm
helm install infex ./infra/helm/infex \
  -f infra/helm/infex/values-demo.yaml \
  --set global.imageRegistry=$ECR_API \
  --set secrets.betterAuthSecret=<secret> \
  --set secrets.openrouterApiKey=<key> \
  --set secrets.postgresPassword=<password>

# 6. Point Cloudflare DNS
# Get the ALB address:
kubectl get svc -n ingress-nginx ingress-nginx-controller -o jsonpath='{.status.loadBalancer.ingress[0].hostname}'
# Create CNAME records in Cloudflare:
#   infex.chorus-ai.co → <ALB hostname>
#   api-infex.chorus-ai.co → <ALB hostname>
```

### Production Deployment

Same flow but with production overrides:

```bash
terraform apply -var-file=terraform-prod.tfvars
helm install infex ./infra/helm/infex -f infra/helm/infex/values-production.yaml --set ...
```

## CI/CD (Future)

GitHub Actions workflow outline (not implemented now, but the structure supports it):

1. On push to `main`: build images, push to ECR, `helm upgrade`
2. On PR: build images, deploy to a preview namespace
3. Terraform changes gated behind manual approval

## Cost Estimate (Demo)

| Resource | Instance/Size | ~Monthly Cost |
|---|---|---|
| EKS Control Plane | - | $73 |
| General Node Group | 1x t3.large | ~$60 |
| Ollama Node | 1x m5.large (spot possible) | ~$55 ($20 spot) |
| NAT Gateway | 1x | ~$32 |
| EBS Storage | ~65Gi gp2 | ~$7 |
| ECR | <1GB | ~$0.10 |
| **Total** | | **~$227/mo** (~$185 with spot) |

## Non-Goals (Explicitly Out of Scope)

- Multi-region deployment
- Automated Cloudflare DNS management (manual for now)
- CI/CD pipeline implementation (structure supports it, not built)
- Monitoring/alerting setup (existing prometheus-grafana manifest can be added later)
- Backup automation for stateful services
- GCP/Azure/OCI Terraform modules (directory structure ready, not implemented)
