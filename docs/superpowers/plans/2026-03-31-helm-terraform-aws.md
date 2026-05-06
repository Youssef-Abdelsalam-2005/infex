# Infex Helm + Terraform AWS Infrastructure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deploy the Infex RAG platform to AWS EKS using Terraform for infrastructure and a Helm chart for all application components.

**Architecture:** Terraform provisions VPC, EKS, ECR, and IAM on AWS. A single cloud-agnostic Helm chart deploys all services (app, api, workers, postgres, redis, qdrant, ollama) with environment-specific values files. Managed service toggles allow future migration to RDS/ElastiCache.

**Tech Stack:** Terraform ~> 1.5, Helm 3, AWS EKS 1.31, NGINX Ingress Controller, cert-manager, Docker/ECR

**Spec:** `docs/superpowers/specs/2026-03-31-helm-terraform-aws-design.md`

---

## File Structure

```
infra/
  terraform/
    aws/
      main.tf              # Root module, provider config, data sources
      variables.tf         # All input variables with defaults
      outputs.tf           # Cluster endpoint, ECR URLs, kubeconfig helper
      versions.tf          # Terraform and provider version constraints
      vpc.tf               # VPC, subnets, NAT, IGW, route tables
      eks.tf               # EKS cluster, node groups, add-ons
      ecr.tf               # ECR repositories + lifecycle policies
      iam.tf               # IAM roles for EKS, nodes, IRSA
      terraform.tfvars     # Demo defaults
      terraform-prod.tfvars # Production overrides
    gcp/                   # Placeholder README
    azure/                 # Placeholder README
    oci/                   # Placeholder README
  helm/
    infex/
      Chart.yaml
      values.yaml           # Base values (all config, sane defaults)
      values-demo.yaml      # Demo: small instances, single replicas
      values-production.yaml # Prod: HA, larger resources
      templates/
        _helpers.tpl
        namespace.yaml
        configmap.yaml
        secrets.yaml
        postgres/
          statefulset.yaml
          service.yaml
        redis/
          statefulset.yaml
          service.yaml
        qdrant/
          statefulset.yaml
          service.yaml
        ollama/
          deployment.yaml
          service.yaml
          model-pull-job.yaml
        api/
          deployment.yaml
          service.yaml
          hpa.yaml
        workers/
          deployment.yaml
        app/
          deployment.yaml
          service.yaml
        ingress.yaml
        networkpolicy.yaml
```

---

### Task 1: Terraform — versions.tf and variables.tf

**Files:**
- Create: `infra/terraform/aws/versions.tf`
- Create: `infra/terraform/aws/variables.tf`

- [ ] **Step 1: Create directory structure**

```bash
mkdir -p infra/terraform/aws
mkdir -p infra/terraform/gcp infra/terraform/azure infra/terraform/oci
```

- [ ] **Step 2: Create versions.tf**

```hcl
# infra/terraform/aws/versions.tf
terraform {
  required_version = ">= 1.5.0"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
}
```

- [ ] **Step 3: Create variables.tf**

```hcl
# infra/terraform/aws/variables.tf

variable "project_name" {
  description = "Project name used for resource naming"
  type        = string
  default     = "infex"
}

variable "environment" {
  description = "Environment name (demo, production)"
  type        = string
  default     = "demo"
}

variable "region" {
  description = "AWS region"
  type        = string
  default     = "eu-north-1"
}

variable "vpc_cidr" {
  description = "VPC CIDR block"
  type        = string
  default     = "10.0.0.0/16"
}

variable "kubernetes_version" {
  description = "EKS Kubernetes version"
  type        = string
  default     = "1.31"
}

# --- Node Groups ---

variable "general_instance_type" {
  description = "Instance type for general workload nodes"
  type        = string
  default     = "t3.large"
}

variable "general_min_size" {
  description = "Minimum nodes in general node group"
  type        = number
  default     = 1
}

variable "general_max_size" {
  description = "Maximum nodes in general node group"
  type        = number
  default     = 2
}

variable "general_desired_size" {
  description = "Desired nodes in general node group"
  type        = number
  default     = 1
}

variable "ollama_instance_type" {
  description = "Instance type for Ollama CPU node"
  type        = string
  default     = "m5.large"
}

variable "enable_ollama_node_group" {
  description = "Enable dedicated Ollama CPU node group"
  type        = bool
  default     = true
}

variable "enable_gpu_node_group" {
  description = "Enable GPU node group for Ollama"
  type        = bool
  default     = false
}

variable "gpu_instance_type" {
  description = "Instance type for GPU nodes"
  type        = string
  default     = "g5.xlarge"
}

# --- Managed Services Toggles (future) ---

variable "enable_managed_postgres" {
  description = "Use RDS instead of in-cluster Postgres"
  type        = bool
  default     = false
}

variable "enable_managed_redis" {
  description = "Use ElastiCache instead of in-cluster Redis"
  type        = bool
  default     = false
}

# --- Networking ---

variable "nat_gateway_count" {
  description = "Number of NAT gateways (1 for demo, 3 for production HA)"
  type        = number
  default     = 1
}

# --- Tags ---

variable "tags" {
  description = "Common tags for all resources"
  type        = map(string)
  default     = {}
}
```

- [ ] **Step 4: Create placeholder READMEs for other providers**

```bash
# infra/terraform/gcp/README.md
echo "# GCP Terraform (Future)\n\nGKE, VPC, Artifact Registry. Same Helm chart." > infra/terraform/gcp/README.md
echo "# Azure Terraform (Future)\n\nAKS, VNET, ACR. Same Helm chart." > infra/terraform/azure/README.md
echo "# OCI Terraform (Future)\n\nOKE, VCN, OCIR. Same Helm chart." > infra/terraform/oci/README.md
```

- [ ] **Step 5: Validate syntax**

```bash
cd infra/terraform/aws && terraform fmt -check && terraform validate
```

Expected: No errors (validate will warn about missing main.tf, that's fine)

- [ ] **Step 6: Commit**

```bash
git add infra/terraform/
git commit -m "infra: add terraform scaffolding with variables and version constraints"
```

---

### Task 2: Terraform — VPC (vpc.tf)

**Files:**
- Create: `infra/terraform/aws/vpc.tf`

- [ ] **Step 1: Create vpc.tf**

```hcl
# infra/terraform/aws/vpc.tf

locals {
  azs = slice(data.aws_availability_zones.available.names, 0, 3)

  private_subnets = [for i, az in local.azs : cidrsubnet(var.vpc_cidr, 4, i)]
  public_subnets  = [for i, az in local.azs : cidrsubnet(var.vpc_cidr, 4, i + 4)]

  cluster_name = "${var.project_name}-${var.environment}"
}

data "aws_availability_zones" "available" {
  state = "available"
}

resource "aws_vpc" "main" {
  cidr_block           = var.vpc_cidr
  enable_dns_hostnames = true
  enable_dns_support   = true

  tags = merge(var.tags, {
    Name = "${local.cluster_name}-vpc"
  })
}

# --- Internet Gateway ---

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id

  tags = merge(var.tags, {
    Name = "${local.cluster_name}-igw"
  })
}

# --- Public Subnets ---

resource "aws_subnet" "public" {
  count = 3

  vpc_id                  = aws_vpc.main.id
  cidr_block              = local.public_subnets[count.index]
  availability_zone       = local.azs[count.index]
  map_public_ip_on_launch = true

  tags = merge(var.tags, {
    Name                                          = "${local.cluster_name}-public-${local.azs[count.index]}"
    "kubernetes.io/role/elb"                       = "1"
    "kubernetes.io/cluster/${local.cluster_name}"  = "shared"
  })
}

# --- Private Subnets ---

resource "aws_subnet" "private" {
  count = 3

  vpc_id            = aws_vpc.main.id
  cidr_block        = local.private_subnets[count.index]
  availability_zone = local.azs[count.index]

  tags = merge(var.tags, {
    Name                                              = "${local.cluster_name}-private-${local.azs[count.index]}"
    "kubernetes.io/role/internal-elb"                  = "1"
    "kubernetes.io/cluster/${local.cluster_name}"      = "shared"
  })
}

# --- NAT Gateway ---

resource "aws_eip" "nat" {
  count  = var.nat_gateway_count
  domain = "vpc"

  tags = merge(var.tags, {
    Name = "${local.cluster_name}-nat-${count.index}"
  })
}

resource "aws_nat_gateway" "main" {
  count = var.nat_gateway_count

  allocation_id = aws_eip.nat[count.index].id
  subnet_id     = aws_subnet.public[count.index].id

  tags = merge(var.tags, {
    Name = "${local.cluster_name}-nat-${count.index}"
  })

  depends_on = [aws_internet_gateway.main]
}

# --- Route Tables ---

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }

  tags = merge(var.tags, {
    Name = "${local.cluster_name}-public-rt"
  })
}

resource "aws_route_table_association" "public" {
  count = 3

  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}

resource "aws_route_table" "private" {
  count = 3

  vpc_id = aws_vpc.main.id

  route {
    cidr_block     = "0.0.0.0/0"
    nat_gateway_id = aws_nat_gateway.main[count.index % var.nat_gateway_count].id
  }

  tags = merge(var.tags, {
    Name = "${local.cluster_name}-private-rt-${count.index}"
  })
}

resource "aws_route_table_association" "private" {
  count = 3

  subnet_id      = aws_subnet.private[count.index].id
  route_table_id = aws_route_table.private[count.index].id
}
```

- [ ] **Step 2: Commit**

```bash
git add infra/terraform/aws/vpc.tf
git commit -m "infra: add VPC with public/private subnets and NAT gateway"
```

---

### Task 3: Terraform — EKS Cluster and Node Groups (eks.tf)

**Files:**
- Create: `infra/terraform/aws/eks.tf`

- [ ] **Step 1: Create eks.tf**

```hcl
# infra/terraform/aws/eks.tf

resource "aws_eks_cluster" "main" {
  name     = local.cluster_name
  version  = var.kubernetes_version
  role_arn = aws_iam_role.eks_cluster.arn

  vpc_config {
    subnet_ids              = concat(aws_subnet.private[*].id, aws_subnet.public[*].id)
    endpoint_private_access = true
    endpoint_public_access  = true
  }

  access_config {
    authentication_mode = "API_AND_CONFIG_MAP"
  }

  depends_on = [
    aws_iam_role_policy_attachment.eks_cluster_policy,
    aws_iam_role_policy_attachment.eks_vpc_resource_controller,
  ]

  tags = var.tags
}

# --- EKS Add-ons ---

resource "aws_eks_addon" "vpc_cni" {
  cluster_name = aws_eks_cluster.main.name
  addon_name   = "vpc-cni"
  tags         = var.tags
}

resource "aws_eks_addon" "coredns" {
  cluster_name = aws_eks_cluster.main.name
  addon_name   = "coredns"
  tags         = var.tags

  depends_on = [aws_eks_node_group.general]
}

resource "aws_eks_addon" "kube_proxy" {
  cluster_name = aws_eks_cluster.main.name
  addon_name   = "kube-proxy"
  tags         = var.tags
}

resource "aws_eks_addon" "ebs_csi" {
  cluster_name             = aws_eks_cluster.main.name
  addon_name               = "aws-ebs-csi-driver"
  service_account_role_arn = aws_iam_role.ebs_csi.arn
  tags                     = var.tags

  depends_on = [aws_eks_node_group.general]
}

# --- General Node Group ---

resource "aws_eks_node_group" "general" {
  cluster_name    = aws_eks_cluster.main.name
  node_group_name = "${local.cluster_name}-general"
  node_role_arn   = aws_iam_role.eks_node.arn
  subnet_ids      = aws_subnet.private[*].id
  instance_types  = [var.general_instance_type]

  scaling_config {
    min_size     = var.general_min_size
    max_size     = var.general_max_size
    desired_size = var.general_desired_size
  }

  update_config {
    max_unavailable = 1
  }

  labels = {
    role = "general"
  }

  depends_on = [
    aws_iam_role_policy_attachment.eks_node_policy,
    aws_iam_role_policy_attachment.eks_cni_policy,
    aws_iam_role_policy_attachment.eks_ecr_policy,
  ]

  tags = var.tags
}

# --- Ollama CPU Node Group ---

resource "aws_eks_node_group" "ollama_cpu" {
  count = var.enable_ollama_node_group ? 1 : 0

  cluster_name    = aws_eks_cluster.main.name
  node_group_name = "${local.cluster_name}-ollama-cpu"
  node_role_arn   = aws_iam_role.eks_node.arn
  subnet_ids      = aws_subnet.private[*].id
  instance_types  = [var.ollama_instance_type]

  scaling_config {
    min_size     = 0
    max_size     = 1
    desired_size = 1
  }

  labels = {
    role     = "ollama"
    workload = "ollama"
  }

  taint {
    key    = "workload"
    value  = "ollama"
    effect = "NO_SCHEDULE"
  }

  depends_on = [
    aws_iam_role_policy_attachment.eks_node_policy,
    aws_iam_role_policy_attachment.eks_cni_policy,
    aws_iam_role_policy_attachment.eks_ecr_policy,
  ]

  tags = var.tags
}

# --- GPU Node Group (opt-in) ---

resource "aws_eks_node_group" "ollama_gpu" {
  count = var.enable_gpu_node_group ? 1 : 0

  cluster_name    = aws_eks_cluster.main.name
  node_group_name = "${local.cluster_name}-ollama-gpu"
  node_role_arn   = aws_iam_role.eks_node.arn
  subnet_ids      = aws_subnet.private[*].id
  instance_types  = [var.gpu_instance_type]
  ami_type        = "AL2_x86_64_GPU"

  scaling_config {
    min_size     = 0
    max_size     = 1
    desired_size = 1
  }

  labels = {
    role     = "ollama"
    workload = "ollama-gpu"
  }

  taint {
    key    = "workload"
    value  = "ollama"
    effect = "NO_SCHEDULE"
  }

  depends_on = [
    aws_iam_role_policy_attachment.eks_node_policy,
    aws_iam_role_policy_attachment.eks_cni_policy,
    aws_iam_role_policy_attachment.eks_ecr_policy,
  ]

  tags = var.tags
}

# --- OIDC Provider for IRSA ---

data "tls_certificate" "eks" {
  url = aws_eks_cluster.main.identity[0].oidc[0].issuer
}

resource "aws_iam_openid_connect_provider" "eks" {
  client_id_list  = ["sts.amazonaws.com"]
  thumbprint_list = [data.tls_certificate.eks.certificates[0].sha1_fingerprint]
  url             = aws_eks_cluster.main.identity[0].oidc[0].issuer

  tags = var.tags
}
```

- [ ] **Step 2: Commit**

```bash
git add infra/terraform/aws/eks.tf
git commit -m "infra: add EKS cluster with general, ollama-cpu, and optional GPU node groups"
```

---

### Task 4: Terraform — IAM Roles (iam.tf)

**Files:**
- Create: `infra/terraform/aws/iam.tf`

- [ ] **Step 1: Create iam.tf**

```hcl
# infra/terraform/aws/iam.tf

# --- EKS Cluster Role ---

resource "aws_iam_role" "eks_cluster" {
  name = "${local.cluster_name}-eks-cluster"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action = "sts:AssumeRole"
      Effect = "Allow"
      Principal = {
        Service = "eks.amazonaws.com"
      }
    }]
  })

  tags = var.tags
}

resource "aws_iam_role_policy_attachment" "eks_cluster_policy" {
  policy_arn = "arn:aws:iam::aws:policy/AmazonEKSClusterPolicy"
  role       = aws_iam_role.eks_cluster.name
}

resource "aws_iam_role_policy_attachment" "eks_vpc_resource_controller" {
  policy_arn = "arn:aws:iam::aws:policy/AmazonEKSVPCResourceController"
  role       = aws_iam_role.eks_cluster.name
}

# --- EKS Node Role ---

resource "aws_iam_role" "eks_node" {
  name = "${local.cluster_name}-eks-node"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action = "sts:AssumeRole"
      Effect = "Allow"
      Principal = {
        Service = "ec2.amazonaws.com"
      }
    }]
  })

  tags = var.tags
}

resource "aws_iam_role_policy_attachment" "eks_node_policy" {
  policy_arn = "arn:aws:iam::aws:policy/AmazonEKSWorkerNodePolicy"
  role       = aws_iam_role.eks_node.name
}

resource "aws_iam_role_policy_attachment" "eks_cni_policy" {
  policy_arn = "arn:aws:iam::aws:policy/AmazonEKS_CNI_Policy"
  role       = aws_iam_role.eks_node.name
}

resource "aws_iam_role_policy_attachment" "eks_ecr_policy" {
  policy_arn = "arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryReadOnly"
  role       = aws_iam_role.eks_node.name
}

# --- EBS CSI Driver IRSA Role ---

resource "aws_iam_role" "ebs_csi" {
  name = "${local.cluster_name}-ebs-csi"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action = "sts:AssumeRoleWithWebIdentity"
      Effect = "Allow"
      Principal = {
        Federated = aws_iam_openid_connect_provider.eks.arn
      }
      Condition = {
        StringEquals = {
          "${replace(aws_eks_cluster.main.identity[0].oidc[0].issuer, "https://", "")}:sub" = "system:serviceaccount:kube-system:ebs-csi-controller-sa"
          "${replace(aws_eks_cluster.main.identity[0].oidc[0].issuer, "https://", "")}:aud" = "sts.amazonaws.com"
        }
      }
    }]
  })

  tags = var.tags
}

resource "aws_iam_role_policy_attachment" "ebs_csi" {
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonEBSCSIDriverPolicy"
  role       = aws_iam_role.ebs_csi.name
}
```

- [ ] **Step 2: Commit**

```bash
git add infra/terraform/aws/iam.tf
git commit -m "infra: add IAM roles for EKS cluster, nodes, and EBS CSI driver"
```

---

### Task 5: Terraform — ECR, main.tf, outputs.tf, tfvars

**Files:**
- Create: `infra/terraform/aws/ecr.tf`
- Create: `infra/terraform/aws/main.tf`
- Create: `infra/terraform/aws/outputs.tf`
- Create: `infra/terraform/aws/terraform.tfvars`
- Create: `infra/terraform/aws/terraform-prod.tfvars`

- [ ] **Step 1: Create ecr.tf**

```hcl
# infra/terraform/aws/ecr.tf

resource "aws_ecr_repository" "api" {
  name                 = "${var.project_name}-api"
  image_tag_mutability = "MUTABLE"
  force_delete         = true

  image_scanning_configuration {
    scan_on_push = true
  }

  tags = var.tags
}

resource "aws_ecr_repository" "app" {
  name                 = "${var.project_name}-app"
  image_tag_mutability = "MUTABLE"
  force_delete         = true

  image_scanning_configuration {
    scan_on_push = true
  }

  tags = var.tags
}

resource "aws_ecr_lifecycle_policy" "api" {
  repository = aws_ecr_repository.api.name

  policy = jsonencode({
    rules = [
      {
        rulePriority = 1
        description  = "Expire untagged images after 7 days"
        selection = {
          tagStatus   = "untagged"
          countType   = "sinceImagePushed"
          countUnit   = "days"
          countNumber = 7
        }
        action = {
          type = "expire"
        }
      },
      {
        rulePriority = 2
        description  = "Keep last 10 tagged images"
        selection = {
          tagStatus   = "tagged"
          tagPrefixList = ["v"]
          countType   = "imageCountMoreThan"
          countNumber = 10
        }
        action = {
          type = "expire"
        }
      }
    ]
  })
}

resource "aws_ecr_lifecycle_policy" "app" {
  repository = aws_ecr_repository.app.name
  policy     = aws_ecr_lifecycle_policy.api.policy
}
```

- [ ] **Step 2: Create main.tf**

```hcl
# infra/terraform/aws/main.tf

provider "aws" {
  region = var.region

  default_tags {
    tags = merge(var.tags, {
      Project     = var.project_name
      Environment = var.environment
      ManagedBy   = "terraform"
    })
  }
}
```

- [ ] **Step 3: Create outputs.tf**

```hcl
# infra/terraform/aws/outputs.tf

output "cluster_name" {
  description = "EKS cluster name"
  value       = aws_eks_cluster.main.name
}

output "cluster_endpoint" {
  description = "EKS cluster API endpoint"
  value       = aws_eks_cluster.main.endpoint
}

output "cluster_ca_certificate" {
  description = "EKS cluster CA certificate (base64)"
  value       = aws_eks_cluster.main.certificate_authority[0].data
  sensitive   = true
}

output "ecr_api_url" {
  description = "ECR repository URL for API image"
  value       = aws_ecr_repository.api.repository_url
}

output "ecr_app_url" {
  description = "ECR repository URL for App image"
  value       = aws_ecr_repository.app.repository_url
}

output "region" {
  description = "AWS region"
  value       = var.region
}

output "kubeconfig_command" {
  description = "Command to configure kubectl"
  value       = "aws eks update-kubeconfig --name ${aws_eks_cluster.main.name} --region ${var.region}"
}
```

- [ ] **Step 4: Create terraform.tfvars (demo)**

```hcl
# infra/terraform/aws/terraform.tfvars
# Demo environment defaults

project_name    = "infex"
environment     = "demo"
region          = "eu-north-1"

# Small nodes for demo
general_instance_type = "t3.large"
general_min_size      = 1
general_max_size      = 2
general_desired_size  = 1

# Ollama on CPU
enable_ollama_node_group = true
ollama_instance_type     = "m5.large"
enable_gpu_node_group    = false

# Single NAT for cost savings
nat_gateway_count = 1

# No managed services for demo
enable_managed_postgres = false
enable_managed_redis    = false

tags = {
  Team = "infex"
}
```

- [ ] **Step 5: Create terraform-prod.tfvars**

```hcl
# infra/terraform/aws/terraform-prod.tfvars
# Production environment overrides

project_name    = "infex"
environment     = "production"
region          = "eu-north-1"

general_instance_type = "t3.xlarge"
general_min_size      = 2
general_max_size      = 4
general_desired_size  = 2

enable_ollama_node_group = true
ollama_instance_type     = "m5.xlarge"
enable_gpu_node_group    = false

# HA NAT gateways
nat_gateway_count = 3

# Managed services for production
enable_managed_postgres = false  # Set true when ready
enable_managed_redis    = false  # Set true when ready

tags = {
  Team = "infex"
}
```

- [ ] **Step 6: Validate Terraform**

```bash
cd infra/terraform/aws && terraform init && terraform validate && terraform fmt -check
```

Expected: Successful init and validation.

- [ ] **Step 7: Commit**

```bash
git add infra/terraform/aws/
git commit -m "infra: add ECR repos, main provider config, outputs, and tfvars for demo/prod"
```

---

### Task 6: Helm — Chart.yaml, _helpers.tpl, namespace.yaml

**Files:**
- Create: `infra/helm/infex/Chart.yaml`
- Create: `infra/helm/infex/templates/_helpers.tpl`
- Create: `infra/helm/infex/templates/namespace.yaml`

- [ ] **Step 1: Create directory structure**

```bash
mkdir -p infra/helm/infex/templates/{postgres,redis,qdrant,ollama,api,workers,app}
```

- [ ] **Step 2: Create Chart.yaml**

```yaml
# infra/helm/infex/Chart.yaml
apiVersion: v2
name: infex
description: Infex RAG platform for voice AI agents
type: application
version: 0.1.0
appVersion: "1.0.0"
```

- [ ] **Step 3: Create _helpers.tpl**

```yaml
{{/* infra/helm/infex/templates/_helpers.tpl */}}

{{- define "infex.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{- define "infex.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}

{{- define "infex.namespace" -}}
{{- default .Release.Namespace .Values.global.namespace }}
{{- end }}

{{- define "infex.labels" -}}
app.kubernetes.io/managed-by: {{ .Release.Service }}
app.kubernetes.io/part-of: infex
helm.sh/chart: {{ .Chart.Name }}-{{ .Chart.Version }}
{{- end }}

{{- define "infex.selectorLabels" -}}
app.kubernetes.io/instance: {{ .Release.Name }}
{{- end }}

{{/*
Service hostnames — used in configmap to build URLs.
When a service is disabled (managed service), the external URL is used instead.
*/}}
{{- define "infex.postgresHost" -}}
{{- if .Values.postgres.enabled -}}
postgres
{{- else -}}
{{ .Values.external.postgresHost }}
{{- end -}}
{{- end }}

{{- define "infex.redisHost" -}}
{{- if .Values.redis.enabled -}}
redis
{{- else -}}
{{ .Values.external.redisHost }}
{{- end -}}
{{- end }}

{{- define "infex.qdrantHost" -}}
{{- if .Values.qdrant.enabled -}}
qdrant
{{- else -}}
{{ .Values.external.qdrantHost }}
{{- end -}}
{{- end }}

{{- define "infex.imageRegistry" -}}
{{- if .Values.global.imageRegistry -}}
{{ .Values.global.imageRegistry }}/
{{- end -}}
{{- end }}
```

- [ ] **Step 4: Create namespace.yaml**

```yaml
# infra/helm/infex/templates/namespace.yaml
apiVersion: v1
kind: Namespace
metadata:
  name: {{ include "infex.namespace" . }}
  labels:
    {{- include "infex.labels" . | nindent 4 }}
```

- [ ] **Step 5: Commit**

```bash
git add infra/helm/
git commit -m "infra: add Helm chart scaffolding with helpers and namespace"
```

---

### Task 7: Helm — values.yaml, values-demo.yaml, values-production.yaml

**Files:**
- Create: `infra/helm/infex/values.yaml`
- Create: `infra/helm/infex/values-demo.yaml`
- Create: `infra/helm/infex/values-production.yaml`

- [ ] **Step 1: Create values.yaml (base)**

```yaml
# infra/helm/infex/values.yaml
# Base values — override per environment with values-demo.yaml or values-production.yaml

global:
  namespace: infex
  domain: infex.chorus-ai.co
  apiDomain: api-infex.chorus-ai.co
  storageClass: gp2
  imageRegistry: ""  # Set to ECR base URL via --set

nameOverride: ""
fullnameOverride: ""

# --- Frontend ---
app:
  image:
    repository: infex-app
    tag: latest
    pullPolicy: IfNotPresent
  replicas: 1
  port: 3000
  resources:
    requests:
      cpu: 64m
      memory: 128Mi
    limits:
      cpu: 200m
      memory: 256Mi
  livenessProbe:
    path: /api/health
    initialDelaySeconds: 30
    periodSeconds: 20
  readinessProbe:
    path: /api/health
    initialDelaySeconds: 10
    periodSeconds: 10
  env:
    NEXT_PUBLIC_API_URL: ""  # Set in configmap based on apiDomain

# --- API ---
api:
  image:
    repository: infex-api
    tag: latest
    pullPolicy: IfNotPresent
  replicas: 1
  port: 4000
  resources:
    requests:
      cpu: 200m
      memory: 256Mi
    limits:
      cpu: 500m
      memory: 512Mi
  livenessProbe:
    path: /health
    initialDelaySeconds: 30
    periodSeconds: 20
  readinessProbe:
    path: /health
    initialDelaySeconds: 10
    periodSeconds: 10
  hpa:
    enabled: false
    minReplicas: 1
    maxReplicas: 10
    cpuUtilization: 70
  env:
    API_PORT: "4000"
    NODE_ENV: production
    LOG_LEVEL: info
    EMBEDDING_PROVIDER: ollama
    OLLAMA_MODEL: nomic-embed-text-v2-moe
    OPENROUTER_MODEL: "openai/gpt-oss-120b:free"
    UPLOADS_DIR: /app/uploads
    QUEUE_CONCURRENCY: "10"
    QUEUE_RATE_LIMIT_MAX: "100"
    QUEUE_RATE_LIMIT_DURATION: "60000"
    VLM_ENABLED: "true"
    VLM_MODEL: "google/gemini-2.0-flash-001"

# --- Workers ---
workers:
  image:
    repository: infex-api
    tag: latest
    pullPolicy: IfNotPresent
  types:
    parser:
      replicas: 1
      resources:
        requests: { cpu: 100m, memory: 128Mi }
        limits: { cpu: 500m, memory: 512Mi }
    preprocessor:
      replicas: 1
      resources:
        requests: { cpu: 100m, memory: 128Mi }
        limits: { cpu: 500m, memory: 512Mi }
    chunker:
      replicas: 1
      resources:
        requests: { cpu: 100m, memory: 128Mi }
        limits: { cpu: 500m, memory: 512Mi }
    context-enricher:
      replicas: 1
      resources:
        requests: { cpu: 250m, memory: 256Mi }
        limits: { cpu: 1000m, memory: 1Gi }
    embedder:
      replicas: 1
      resources:
        requests: { cpu: 500m, memory: 512Mi }
        limits: { cpu: 1000m, memory: 1Gi }

# --- PostgreSQL ---
postgres:
  enabled: true
  image: postgres:15-alpine
  replicas: 1  # 1 = primary only, 2 = primary + replica
  port: 5432
  storage: 20Gi
  resources:
    requests:
      cpu: 250m
      memory: 512Mi
    limits:
      cpu: 1000m
      memory: 2Gi
  config:
    POSTGRES_USER: postgres
    POSTGRES_DB: infex

# --- Redis ---
redis:
  enabled: true
  image: redis:alpine
  replicas: 1
  port: 6379
  storage: 5Gi
  resources:
    requests:
      cpu: 50m
      memory: 128Mi
    limits:
      cpu: 200m
      memory: 512Mi
  config:
    maxmemory: 256mb
    maxmemoryPolicy: allkeys-lru

# --- Qdrant ---
qdrant:
  enabled: true
  image: qdrant/qdrant:latest
  replicas: 1
  port: 6333
  grpcPort: 6334
  storage: 20Gi
  resources:
    requests:
      cpu: 200m
      memory: 512Mi
    limits:
      cpu: 500m
      memory: 1Gi

# --- Ollama ---
ollama:
  enabled: true
  image: ollama/ollama:latest
  model: nomic-embed-text-v2-moe
  port: 11434
  storage: 20Gi
  resources:
    requests:
      cpu: 500m
      memory: 1Gi
    limits:
      cpu: 1500m
      memory: 2Gi
  nodeSelector: {}
  tolerations: []
  gpu:
    enabled: false
    resources:
      limits:
        nvidia.com/gpu: 1

# --- Ingress ---
ingress:
  enabled: true
  className: nginx
  annotations:
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
    nginx.ingress.kubernetes.io/proxy-body-size: "100m"
    nginx.ingress.kubernetes.io/proxy-read-timeout: "600"
    nginx.ingress.kubernetes.io/proxy-send-timeout: "600"
  tls:
    enabled: true
    clusterIssuer: letsencrypt-prod

# --- Network Policies ---
networkPolicies:
  enabled: true

# --- Secrets (set via --set or external secrets operator) ---
secrets:
  betterAuthSecret: ""
  openrouterApiKey: ""
  postgresPassword: ""

# --- External Services (when in-cluster is disabled) ---
external:
  postgresHost: ""
  postgresPort: "5432"
  postgresUser: ""
  postgresPassword: ""
  postgresDb: "infex"
  postgresUrl: ""       # Full URL override
  redisHost: ""
  redisPort: "6379"
  redisUrl: ""          # Full URL override
  qdrantHost: ""
  qdrantUrl: ""         # Full URL override
```

- [ ] **Step 2: Create values-demo.yaml**

```yaml
# infra/helm/infex/values-demo.yaml
# Demo environment — minimal resources, single replicas

app:
  replicas: 1
  resources:
    requests: { cpu: 64m, memory: 128Mi }
    limits: { cpu: 200m, memory: 256Mi }

api:
  replicas: 1
  hpa:
    enabled: false
  resources:
    requests: { cpu: 200m, memory: 256Mi }
    limits: { cpu: 500m, memory: 512Mi }

workers:
  types:
    parser:
      replicas: 1
    preprocessor:
      replicas: 1
    chunker:
      replicas: 1
    context-enricher:
      replicas: 1
    embedder:
      replicas: 1

postgres:
  replicas: 1
  storage: 20Gi
  resources:
    requests: { cpu: 250m, memory: 512Mi }
    limits: { cpu: 1000m, memory: 2Gi }

redis:
  replicas: 1
  storage: 5Gi
  resources:
    requests: { cpu: 50m, memory: 128Mi }
    limits: { cpu: 200m, memory: 512Mi }

qdrant:
  replicas: 1
  storage: 20Gi
  resources:
    requests: { cpu: 200m, memory: 512Mi }
    limits: { cpu: 500m, memory: 1Gi }

ollama:
  storage: 20Gi
  resources:
    requests: { cpu: 500m, memory: 1Gi }
    limits: { cpu: 1500m, memory: 2Gi }
  nodeSelector:
    role: ollama
  tolerations:
    - key: workload
      value: ollama
      effect: NoSchedule
```

- [ ] **Step 3: Create values-production.yaml**

```yaml
# infra/helm/infex/values-production.yaml
# Production — HA, larger resources, autoscaling

app:
  replicas: 2
  resources:
    requests: { cpu: 100m, memory: 256Mi }
    limits: { cpu: 500m, memory: 512Mi }

api:
  replicas: 3
  hpa:
    enabled: true
    minReplicas: 3
    maxReplicas: 20
    cpuUtilization: 70
  resources:
    requests: { cpu: 250m, memory: 512Mi }
    limits: { cpu: 1000m, memory: 2Gi }

workers:
  types:
    parser:
      replicas: 2
      resources:
        requests: { cpu: 100m, memory: 128Mi }
        limits: { cpu: 500m, memory: 512Mi }
    preprocessor:
      replicas: 2
      resources:
        requests: { cpu: 100m, memory: 128Mi }
        limits: { cpu: 500m, memory: 512Mi }
    chunker:
      replicas: 3
      resources:
        requests: { cpu: 100m, memory: 128Mi }
        limits: { cpu: 500m, memory: 512Mi }
    context-enricher:
      replicas: 2
      resources:
        requests: { cpu: 250m, memory: 256Mi }
        limits: { cpu: 1000m, memory: 1Gi }
    embedder:
      replicas: 5
      resources:
        requests: { cpu: 500m, memory: 512Mi }
        limits: { cpu: 1000m, memory: 1Gi }

postgres:
  replicas: 2  # primary + replica
  storage: 100Gi
  resources:
    requests: { cpu: 500m, memory: 1Gi }
    limits: { cpu: 2000m, memory: 4Gi }

redis:
  replicas: 3
  storage: 20Gi
  resources:
    requests: { cpu: 250m, memory: 512Mi }
    limits: { cpu: 1000m, memory: 2Gi }

qdrant:
  replicas: 3
  storage: 100Gi
  resources:
    requests: { cpu: 500m, memory: 1Gi }
    limits: { cpu: 2000m, memory: 4Gi }

ollama:
  storage: 100Gi
  resources:
    requests: { cpu: 1000m, memory: 2Gi }
    limits: { cpu: 4000m, memory: 8Gi }
  nodeSelector:
    role: ollama
  tolerations:
    - key: workload
      value: ollama
      effect: NoSchedule

ingress:
  annotations:
    nginx.ingress.kubernetes.io/ssl-redirect: "true"
    nginx.ingress.kubernetes.io/proxy-body-size: "100m"
    nginx.ingress.kubernetes.io/proxy-read-timeout: "600"
    nginx.ingress.kubernetes.io/proxy-send-timeout: "600"
    nginx.ingress.kubernetes.io/limit-rps: "100"

networkPolicies:
  enabled: true
```

- [ ] **Step 4: Commit**

```bash
git add infra/helm/infex/values*.yaml
git commit -m "infra: add Helm values files for base, demo, and production environments"
```

---

### Task 8: Helm — ConfigMap and Secrets Templates

**Files:**
- Create: `infra/helm/infex/templates/configmap.yaml`
- Create: `infra/helm/infex/templates/secrets.yaml`

- [ ] **Step 1: Create configmap.yaml**

```yaml
# infra/helm/infex/templates/configmap.yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: infex-config
  namespace: {{ include "infex.namespace" . }}
  labels:
    {{- include "infex.labels" . | nindent 4 }}
data:
  API_PORT: {{ .Values.api.port | quote }}
  APP_URL: "https://{{ .Values.global.domain }}"
  BETTER_AUTH_URL: "https://{{ .Values.global.apiDomain }}"
  NEXT_PUBLIC_API_URL: "https://{{ .Values.global.apiDomain }}"

  # Database
  {{- if .Values.postgres.enabled }}
  DATABASE_URL: "postgresql://{{ .Values.postgres.config.POSTGRES_USER }}:$(POSTGRES_PASSWORD)@postgres:{{ .Values.postgres.port }}/{{ .Values.postgres.config.POSTGRES_DB }}?sslmode=disable"
  {{- else }}
  DATABASE_URL: {{ .Values.external.postgresUrl | quote }}
  {{- end }}

  # Redis
  {{- if .Values.redis.enabled }}
  REDIS_URL: "redis://redis:{{ .Values.redis.port }}"
  {{- else }}
  REDIS_URL: {{ .Values.external.redisUrl | quote }}
  {{- end }}

  # Qdrant
  {{- if .Values.qdrant.enabled }}
  QDRANT_URL: "http://qdrant:{{ .Values.qdrant.port }}"
  {{- else }}
  QDRANT_URL: {{ .Values.external.qdrantUrl | quote }}
  {{- end }}

  # Ollama
  {{- if .Values.ollama.enabled }}
  OLLAMA_URL: "http://ollama:{{ .Values.ollama.port }}"
  {{- end }}

  # API env vars
  {{- range $key, $value := .Values.api.env }}
  {{ $key }}: {{ $value | quote }}
  {{- end }}
```

- [ ] **Step 2: Create secrets.yaml**

```yaml
# infra/helm/infex/templates/secrets.yaml
apiVersion: v1
kind: Secret
metadata:
  name: infex-secrets
  namespace: {{ include "infex.namespace" . }}
  labels:
    {{- include "infex.labels" . | nindent 4 }}
type: Opaque
stringData:
  BETTER_AUTH_SECRET: {{ .Values.secrets.betterAuthSecret | quote }}
  OPENROUTER_API_KEY: {{ .Values.secrets.openrouterApiKey | quote }}
  POSTGRES_PASSWORD: {{ .Values.secrets.postgresPassword | quote }}
```

- [ ] **Step 3: Commit**

```bash
git add infra/helm/infex/templates/configmap.yaml infra/helm/infex/templates/secrets.yaml
git commit -m "infra: add Helm configmap and secrets templates"
```

---

### Task 9: Helm — PostgreSQL Templates

**Files:**
- Create: `infra/helm/infex/templates/postgres/statefulset.yaml`
- Create: `infra/helm/infex/templates/postgres/service.yaml`

- [ ] **Step 1: Create statefulset.yaml**

```yaml
# infra/helm/infex/templates/postgres/statefulset.yaml
{{- if .Values.postgres.enabled }}
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: postgres
  namespace: {{ include "infex.namespace" . }}
  labels:
    app: postgres
    {{- include "infex.labels" . | nindent 4 }}
spec:
  serviceName: postgres
  replicas: 1
  selector:
    matchLabels:
      app: postgres
  template:
    metadata:
      labels:
        app: postgres
    spec:
      containers:
        - name: postgres
          image: {{ .Values.postgres.image }}
          ports:
            - containerPort: {{ .Values.postgres.port }}
              name: postgres
          env:
            - name: POSTGRES_USER
              value: {{ .Values.postgres.config.POSTGRES_USER | quote }}
            - name: POSTGRES_DB
              value: {{ .Values.postgres.config.POSTGRES_DB | quote }}
            - name: POSTGRES_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: infex-secrets
                  key: POSTGRES_PASSWORD
            - name: PGDATA
              value: /var/lib/postgresql/data/pgdata
          volumeMounts:
            - name: postgres-data
              mountPath: /var/lib/postgresql/data
          resources:
            requests:
              cpu: {{ .Values.postgres.resources.requests.cpu }}
              memory: {{ .Values.postgres.resources.requests.memory }}
            limits:
              cpu: {{ .Values.postgres.resources.limits.cpu }}
              memory: {{ .Values.postgres.resources.limits.memory }}
          livenessProbe:
            exec:
              command: ["pg_isready", "-U", {{ .Values.postgres.config.POSTGRES_USER | quote }}]
            initialDelaySeconds: 30
            periodSeconds: 10
          readinessProbe:
            exec:
              command: ["pg_isready", "-U", {{ .Values.postgres.config.POSTGRES_USER | quote }}]
            initialDelaySeconds: 5
            periodSeconds: 5
  volumeClaimTemplates:
    - metadata:
        name: postgres-data
      spec:
        accessModes: ["ReadWriteOnce"]
        storageClassName: {{ .Values.global.storageClass }}
        resources:
          requests:
            storage: {{ .Values.postgres.storage }}
{{- end }}
```

- [ ] **Step 2: Create service.yaml**

```yaml
# infra/helm/infex/templates/postgres/service.yaml
{{- if .Values.postgres.enabled }}
apiVersion: v1
kind: Service
metadata:
  name: postgres
  namespace: {{ include "infex.namespace" . }}
  labels:
    app: postgres
    {{- include "infex.labels" . | nindent 4 }}
spec:
  type: ClusterIP
  ports:
    - port: {{ .Values.postgres.port }}
      targetPort: {{ .Values.postgres.port }}
      name: postgres
  selector:
    app: postgres
{{- end }}
```

- [ ] **Step 3: Commit**

```bash
git add infra/helm/infex/templates/postgres/
git commit -m "infra: add Helm postgres statefulset and service templates"
```

---

### Task 10: Helm — Redis Templates

**Files:**
- Create: `infra/helm/infex/templates/redis/statefulset.yaml`
- Create: `infra/helm/infex/templates/redis/service.yaml`

- [ ] **Step 1: Create statefulset.yaml**

```yaml
# infra/helm/infex/templates/redis/statefulset.yaml
{{- if .Values.redis.enabled }}
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: redis
  namespace: {{ include "infex.namespace" . }}
  labels:
    app: redis
    {{- include "infex.labels" . | nindent 4 }}
spec:
  serviceName: redis
  replicas: {{ .Values.redis.replicas }}
  selector:
    matchLabels:
      app: redis
  template:
    metadata:
      labels:
        app: redis
    spec:
      containers:
        - name: redis
          image: {{ .Values.redis.image }}
          ports:
            - containerPort: {{ .Values.redis.port }}
              name: redis
          command:
            - redis-server
            - --appendonly
            - "yes"
            - --maxmemory
            - {{ .Values.redis.config.maxmemory | quote }}
            - --maxmemory-policy
            - {{ .Values.redis.config.maxmemoryPolicy | quote }}
          volumeMounts:
            - name: redis-data
              mountPath: /data
          resources:
            requests:
              cpu: {{ .Values.redis.resources.requests.cpu }}
              memory: {{ .Values.redis.resources.requests.memory }}
            limits:
              cpu: {{ .Values.redis.resources.limits.cpu }}
              memory: {{ .Values.redis.resources.limits.memory }}
          livenessProbe:
            exec:
              command: ["redis-cli", "ping"]
            initialDelaySeconds: 15
            periodSeconds: 10
          readinessProbe:
            exec:
              command: ["redis-cli", "ping"]
            initialDelaySeconds: 5
            periodSeconds: 5
  volumeClaimTemplates:
    - metadata:
        name: redis-data
      spec:
        accessModes: ["ReadWriteOnce"]
        storageClassName: {{ .Values.global.storageClass }}
        resources:
          requests:
            storage: {{ .Values.redis.storage }}
{{- end }}
```

- [ ] **Step 2: Create service.yaml**

```yaml
# infra/helm/infex/templates/redis/service.yaml
{{- if .Values.redis.enabled }}
apiVersion: v1
kind: Service
metadata:
  name: redis
  namespace: {{ include "infex.namespace" . }}
  labels:
    app: redis
    {{- include "infex.labels" . | nindent 4 }}
spec:
  type: ClusterIP
  ports:
    - port: {{ .Values.redis.port }}
      targetPort: {{ .Values.redis.port }}
      name: redis
  selector:
    app: redis
{{- end }}
```

- [ ] **Step 3: Commit**

```bash
git add infra/helm/infex/templates/redis/
git commit -m "infra: add Helm redis statefulset and service templates"
```

---

### Task 11: Helm — Qdrant Templates

**Files:**
- Create: `infra/helm/infex/templates/qdrant/statefulset.yaml`
- Create: `infra/helm/infex/templates/qdrant/service.yaml`

- [ ] **Step 1: Create statefulset.yaml**

```yaml
# infra/helm/infex/templates/qdrant/statefulset.yaml
{{- if .Values.qdrant.enabled }}
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: qdrant
  namespace: {{ include "infex.namespace" . }}
  labels:
    app: qdrant
    {{- include "infex.labels" . | nindent 4 }}
spec:
  serviceName: qdrant
  replicas: {{ .Values.qdrant.replicas }}
  selector:
    matchLabels:
      app: qdrant
  template:
    metadata:
      labels:
        app: qdrant
    spec:
      containers:
        - name: qdrant
          image: {{ .Values.qdrant.image }}
          ports:
            - containerPort: {{ .Values.qdrant.port }}
              name: http
            - containerPort: {{ .Values.qdrant.grpcPort }}
              name: grpc
          volumeMounts:
            - name: qdrant-data
              mountPath: /qdrant/storage
          resources:
            requests:
              cpu: {{ .Values.qdrant.resources.requests.cpu }}
              memory: {{ .Values.qdrant.resources.requests.memory }}
            limits:
              cpu: {{ .Values.qdrant.resources.limits.cpu }}
              memory: {{ .Values.qdrant.resources.limits.memory }}
          livenessProbe:
            httpGet:
              path: /healthz
              port: {{ .Values.qdrant.port }}
            initialDelaySeconds: 15
            periodSeconds: 10
          readinessProbe:
            httpGet:
              path: /healthz
              port: {{ .Values.qdrant.port }}
            initialDelaySeconds: 5
            periodSeconds: 5
  volumeClaimTemplates:
    - metadata:
        name: qdrant-data
      spec:
        accessModes: ["ReadWriteOnce"]
        storageClassName: {{ .Values.global.storageClass }}
        resources:
          requests:
            storage: {{ .Values.qdrant.storage }}
{{- end }}
```

- [ ] **Step 2: Create service.yaml**

```yaml
# infra/helm/infex/templates/qdrant/service.yaml
{{- if .Values.qdrant.enabled }}
apiVersion: v1
kind: Service
metadata:
  name: qdrant
  namespace: {{ include "infex.namespace" . }}
  labels:
    app: qdrant
    {{- include "infex.labels" . | nindent 4 }}
spec:
  type: ClusterIP
  ports:
    - port: {{ .Values.qdrant.port }}
      targetPort: {{ .Values.qdrant.port }}
      name: http
    - port: {{ .Values.qdrant.grpcPort }}
      targetPort: {{ .Values.qdrant.grpcPort }}
      name: grpc
  selector:
    app: qdrant
{{- end }}
```

- [ ] **Step 3: Commit**

```bash
git add infra/helm/infex/templates/qdrant/
git commit -m "infra: add Helm qdrant statefulset and service templates"
```

---

### Task 12: Helm — Ollama Templates

**Files:**
- Create: `infra/helm/infex/templates/ollama/deployment.yaml`
- Create: `infra/helm/infex/templates/ollama/service.yaml`
- Create: `infra/helm/infex/templates/ollama/model-pull-job.yaml`

- [ ] **Step 1: Create deployment.yaml**

```yaml
# infra/helm/infex/templates/ollama/deployment.yaml
{{- if .Values.ollama.enabled }}
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ollama
  namespace: {{ include "infex.namespace" . }}
  labels:
    app: ollama
    {{- include "infex.labels" . | nindent 4 }}
spec:
  replicas: 1
  strategy:
    type: Recreate
  selector:
    matchLabels:
      app: ollama
  template:
    metadata:
      labels:
        app: ollama
    spec:
      {{- with .Values.ollama.nodeSelector }}
      nodeSelector:
        {{- toYaml . | nindent 8 }}
      {{- end }}
      {{- with .Values.ollama.tolerations }}
      tolerations:
        {{- toYaml . | nindent 8 }}
      {{- end }}
      containers:
        - name: ollama
          image: {{ .Values.ollama.image }}
          ports:
            - containerPort: {{ .Values.ollama.port }}
              name: http
          volumeMounts:
            - name: ollama-data
              mountPath: /root/.ollama
          resources:
            requests:
              cpu: {{ .Values.ollama.resources.requests.cpu }}
              memory: {{ .Values.ollama.resources.requests.memory }}
            limits:
              cpu: {{ .Values.ollama.resources.limits.cpu }}
              memory: {{ .Values.ollama.resources.limits.memory }}
              {{- if .Values.ollama.gpu.enabled }}
              nvidia.com/gpu: {{ .Values.ollama.gpu.resources.limits | dig "nvidia.com/gpu" 1 }}
              {{- end }}
          livenessProbe:
            httpGet:
              path: /
              port: {{ .Values.ollama.port }}
            initialDelaySeconds: 30
            periodSeconds: 15
          readinessProbe:
            httpGet:
              path: /
              port: {{ .Values.ollama.port }}
            initialDelaySeconds: 10
            periodSeconds: 10
      volumes:
        - name: ollama-data
          persistentVolumeClaim:
            claimName: ollama-data
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: ollama-data
  namespace: {{ include "infex.namespace" . }}
  labels:
    app: ollama
    {{- include "infex.labels" . | nindent 4 }}
spec:
  accessModes: ["ReadWriteOnce"]
  storageClassName: {{ .Values.global.storageClass }}
  resources:
    requests:
      storage: {{ .Values.ollama.storage }}
{{- end }}
```

- [ ] **Step 2: Create service.yaml**

```yaml
# infra/helm/infex/templates/ollama/service.yaml
{{- if .Values.ollama.enabled }}
apiVersion: v1
kind: Service
metadata:
  name: ollama
  namespace: {{ include "infex.namespace" . }}
  labels:
    app: ollama
    {{- include "infex.labels" . | nindent 4 }}
spec:
  type: ClusterIP
  ports:
    - port: {{ .Values.ollama.port }}
      targetPort: {{ .Values.ollama.port }}
      name: http
  selector:
    app: ollama
{{- end }}
```

- [ ] **Step 3: Create model-pull-job.yaml**

```yaml
# infra/helm/infex/templates/ollama/model-pull-job.yaml
{{- if .Values.ollama.enabled }}
apiVersion: batch/v1
kind: Job
metadata:
  name: ollama-pull-model
  namespace: {{ include "infex.namespace" . }}
  labels:
    app: ollama-pull
    {{- include "infex.labels" . | nindent 4 }}
  annotations:
    "helm.sh/hook": post-install,post-upgrade
    "helm.sh/hook-weight": "5"
    "helm.sh/hook-delete-policy": before-hook-creation
spec:
  backoffLimit: 5
  template:
    metadata:
      labels:
        app: ollama-pull
    spec:
      {{- with .Values.ollama.nodeSelector }}
      nodeSelector:
        {{- toYaml . | nindent 8 }}
      {{- end }}
      {{- with .Values.ollama.tolerations }}
      tolerations:
        {{- toYaml . | nindent 8 }}
      {{- end }}
      restartPolicy: OnFailure
      containers:
        - name: pull-model
          image: {{ .Values.ollama.image }}
          command:
            - sh
            - -c
            - |
              echo "Waiting for Ollama to start..."
              until wget -qO- http://ollama:{{ .Values.ollama.port }}/ > /dev/null 2>&1; do
                sleep 5
              done
              echo "Pulling model {{ .Values.ollama.model }}..."
              OLLAMA_HOST=http://ollama:{{ .Values.ollama.port }} ollama pull {{ .Values.ollama.model }}
              echo "Model pulled successfully"
          resources:
            requests:
              cpu: 100m
              memory: 128Mi
            limits:
              cpu: 500m
              memory: 256Mi
{{- end }}
```

- [ ] **Step 4: Commit**

```bash
git add infra/helm/infex/templates/ollama/
git commit -m "infra: add Helm ollama deployment, service, and model-pull job"
```

---

### Task 13: Helm — API Templates

**Files:**
- Create: `infra/helm/infex/templates/api/deployment.yaml`
- Create: `infra/helm/infex/templates/api/service.yaml`
- Create: `infra/helm/infex/templates/api/hpa.yaml`

- [ ] **Step 1: Create deployment.yaml**

```yaml
# infra/helm/infex/templates/api/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: infex-api
  namespace: {{ include "infex.namespace" . }}
  labels:
    app: infex-api
    {{- include "infex.labels" . | nindent 4 }}
spec:
  replicas: {{ .Values.api.replicas }}
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  selector:
    matchLabels:
      app: infex-api
  template:
    metadata:
      labels:
        app: infex-api
    spec:
      initContainers:
        {{- if .Values.postgres.enabled }}
        - name: wait-for-db
          image: busybox:1.36
          command:
            - sh
            - -c
            - |
              until nc -z postgres {{ .Values.postgres.port }}; do
                echo "Waiting for postgres..."
                sleep 2
              done
        {{- end }}
        {{- if .Values.redis.enabled }}
        - name: wait-for-redis
          image: busybox:1.36
          command:
            - sh
            - -c
            - |
              until nc -z redis {{ .Values.redis.port }}; do
                echo "Waiting for redis..."
                sleep 2
              done
        {{- end }}
        {{- if .Values.qdrant.enabled }}
        - name: wait-for-qdrant
          image: busybox:1.36
          command:
            - sh
            - -c
            - |
              until wget -qO- http://qdrant:{{ .Values.qdrant.port }}/healthz; do
                echo "Waiting for qdrant..."
                sleep 2
              done
        {{- end }}
      containers:
        - name: api
          image: {{ include "infex.imageRegistry" . }}{{ .Values.api.image.repository }}:{{ .Values.api.image.tag }}
          imagePullPolicy: {{ .Values.api.image.pullPolicy }}
          ports:
            - containerPort: {{ .Values.api.port }}
              name: http
          envFrom:
            - configMapRef:
                name: infex-config
          env:
            - name: POSTGRES_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: infex-secrets
                  key: POSTGRES_PASSWORD
            - name: BETTER_AUTH_SECRET
              valueFrom:
                secretKeyRef:
                  name: infex-secrets
                  key: BETTER_AUTH_SECRET
            - name: OPENROUTER_API_KEY
              valueFrom:
                secretKeyRef:
                  name: infex-secrets
                  key: OPENROUTER_API_KEY
          resources:
            requests:
              cpu: {{ .Values.api.resources.requests.cpu }}
              memory: {{ .Values.api.resources.requests.memory }}
            limits:
              cpu: {{ .Values.api.resources.limits.cpu }}
              memory: {{ .Values.api.resources.limits.memory }}
          livenessProbe:
            httpGet:
              path: {{ .Values.api.livenessProbe.path }}
              port: {{ .Values.api.port }}
            initialDelaySeconds: {{ .Values.api.livenessProbe.initialDelaySeconds }}
            periodSeconds: {{ .Values.api.livenessProbe.periodSeconds }}
            timeoutSeconds: 5
            failureThreshold: 3
          readinessProbe:
            httpGet:
              path: {{ .Values.api.readinessProbe.path }}
              port: {{ .Values.api.port }}
            initialDelaySeconds: {{ .Values.api.readinessProbe.initialDelaySeconds }}
            periodSeconds: {{ .Values.api.readinessProbe.periodSeconds }}
            timeoutSeconds: 3
            failureThreshold: 3
          lifecycle:
            preStop:
              exec:
                command: ["/bin/sh", "-c", "sleep 10"]
```

- [ ] **Step 2: Create service.yaml**

```yaml
# infra/helm/infex/templates/api/service.yaml
apiVersion: v1
kind: Service
metadata:
  name: infex-api
  namespace: {{ include "infex.namespace" . }}
  labels:
    app: infex-api
    {{- include "infex.labels" . | nindent 4 }}
spec:
  type: ClusterIP
  ports:
    - port: {{ .Values.api.port }}
      targetPort: {{ .Values.api.port }}
      name: http
  selector:
    app: infex-api
```

- [ ] **Step 3: Create hpa.yaml**

```yaml
# infra/helm/infex/templates/api/hpa.yaml
{{- if .Values.api.hpa.enabled }}
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: infex-api-hpa
  namespace: {{ include "infex.namespace" . }}
  labels:
    app: infex-api
    {{- include "infex.labels" . | nindent 4 }}
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: infex-api
  minReplicas: {{ .Values.api.hpa.minReplicas }}
  maxReplicas: {{ .Values.api.hpa.maxReplicas }}
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: {{ .Values.api.hpa.cpuUtilization }}
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 300
      policies:
        - type: Percent
          value: 10
          periodSeconds: 60
    scaleUp:
      stabilizationWindowSeconds: 0
      policies:
        - type: Percent
          value: 100
          periodSeconds: 15
        - type: Pods
          value: 4
          periodSeconds: 15
      selectPolicy: Max
{{- end }}
```

- [ ] **Step 4: Commit**

```bash
git add infra/helm/infex/templates/api/
git commit -m "infra: add Helm API deployment, service, and HPA templates"
```

---

### Task 14: Helm — Workers Template

**Files:**
- Create: `infra/helm/infex/templates/workers/deployment.yaml`

- [ ] **Step 1: Create deployment.yaml**

Workers reuse the API image with a different command. Each worker type gets its own Deployment, generated from the `workers.types` map.

```yaml
# infra/helm/infex/templates/workers/deployment.yaml
{{- range $name, $config := .Values.workers.types }}
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: infex-worker-{{ $name }}
  namespace: {{ include "infex.namespace" $ }}
  labels:
    app: infex-worker-{{ $name }}
    component: worker
    {{- include "infex.labels" $ | nindent 4 }}
spec:
  replicas: {{ $config.replicas }}
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  selector:
    matchLabels:
      app: infex-worker-{{ $name }}
  template:
    metadata:
      labels:
        app: infex-worker-{{ $name }}
        component: worker
    spec:
      initContainers:
        {{- if $.Values.postgres.enabled }}
        - name: wait-for-db
          image: busybox:1.36
          command:
            - sh
            - -c
            - |
              until nc -z postgres {{ $.Values.postgres.port }}; do
                echo "Waiting for postgres..."
                sleep 2
              done
        {{- end }}
        {{- if $.Values.redis.enabled }}
        - name: wait-for-redis
          image: busybox:1.36
          command:
            - sh
            - -c
            - |
              until nc -z redis {{ $.Values.redis.port }}; do
                echo "Waiting for redis..."
                sleep 2
              done
        {{- end }}
      containers:
        - name: worker
          image: {{ include "infex.imageRegistry" $ }}{{ $.Values.workers.image.repository }}:{{ $.Values.workers.image.tag }}
          imagePullPolicy: {{ $.Values.workers.image.pullPolicy }}
          command: ["bun", "run", "src/workers/{{ $name }}.worker.ts"]
          envFrom:
            - configMapRef:
                name: infex-config
          env:
            - name: POSTGRES_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: infex-secrets
                  key: POSTGRES_PASSWORD
            - name: BETTER_AUTH_SECRET
              valueFrom:
                secretKeyRef:
                  name: infex-secrets
                  key: BETTER_AUTH_SECRET
            - name: OPENROUTER_API_KEY
              valueFrom:
                secretKeyRef:
                  name: infex-secrets
                  key: OPENROUTER_API_KEY
            - name: WORKER_TYPE
              value: {{ $name | quote }}
          resources:
            requests:
              cpu: {{ $config.resources.requests.cpu }}
              memory: {{ $config.resources.requests.memory }}
            limits:
              cpu: {{ $config.resources.limits.cpu }}
              memory: {{ $config.resources.limits.memory }}
{{- end }}
```

- [ ] **Step 2: Commit**

```bash
git add infra/helm/infex/templates/workers/
git commit -m "infra: add Helm workers deployment template with per-type config"
```

---

### Task 15: Helm — App (Frontend) Templates

**Files:**
- Create: `infra/helm/infex/templates/app/deployment.yaml`
- Create: `infra/helm/infex/templates/app/service.yaml`

- [ ] **Step 1: Create deployment.yaml**

```yaml
# infra/helm/infex/templates/app/deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: infex-app
  namespace: {{ include "infex.namespace" . }}
  labels:
    app: infex-app
    {{- include "infex.labels" . | nindent 4 }}
spec:
  replicas: {{ .Values.app.replicas }}
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  selector:
    matchLabels:
      app: infex-app
  template:
    metadata:
      labels:
        app: infex-app
    spec:
      containers:
        - name: app
          image: {{ include "infex.imageRegistry" . }}{{ .Values.app.image.repository }}:{{ .Values.app.image.tag }}
          imagePullPolicy: {{ .Values.app.image.pullPolicy }}
          ports:
            - containerPort: {{ .Values.app.port }}
              name: http
          env:
            - name: NEXT_PUBLIC_API_URL
              value: "https://{{ .Values.global.apiDomain }}"
          resources:
            requests:
              cpu: {{ .Values.app.resources.requests.cpu }}
              memory: {{ .Values.app.resources.requests.memory }}
            limits:
              cpu: {{ .Values.app.resources.limits.cpu }}
              memory: {{ .Values.app.resources.limits.memory }}
          livenessProbe:
            httpGet:
              path: {{ .Values.app.livenessProbe.path }}
              port: {{ .Values.app.port }}
            initialDelaySeconds: {{ .Values.app.livenessProbe.initialDelaySeconds }}
            periodSeconds: {{ .Values.app.livenessProbe.periodSeconds }}
            timeoutSeconds: 5
            failureThreshold: 3
          readinessProbe:
            httpGet:
              path: {{ .Values.app.readinessProbe.path }}
              port: {{ .Values.app.port }}
            initialDelaySeconds: {{ .Values.app.readinessProbe.initialDelaySeconds }}
            periodSeconds: {{ .Values.app.readinessProbe.periodSeconds }}
            timeoutSeconds: 3
            failureThreshold: 3
```

- [ ] **Step 2: Create service.yaml**

```yaml
# infra/helm/infex/templates/app/service.yaml
apiVersion: v1
kind: Service
metadata:
  name: infex-app
  namespace: {{ include "infex.namespace" . }}
  labels:
    app: infex-app
    {{- include "infex.labels" . | nindent 4 }}
spec:
  type: ClusterIP
  ports:
    - port: {{ .Values.app.port }}
      targetPort: {{ .Values.app.port }}
      name: http
  selector:
    app: infex-app
```

- [ ] **Step 3: Commit**

```bash
git add infra/helm/infex/templates/app/
git commit -m "infra: add Helm frontend app deployment and service templates"
```

---

### Task 16: Helm — Ingress and Network Policies

**Files:**
- Create: `infra/helm/infex/templates/ingress.yaml`
- Create: `infra/helm/infex/templates/networkpolicy.yaml`

- [ ] **Step 1: Create ingress.yaml**

```yaml
# infra/helm/infex/templates/ingress.yaml
{{- if .Values.ingress.enabled }}
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: infex-ingress
  namespace: {{ include "infex.namespace" . }}
  labels:
    {{- include "infex.labels" . | nindent 4 }}
  annotations:
    {{- range $key, $value := .Values.ingress.annotations }}
    {{ $key }}: {{ $value | quote }}
    {{- end }}
    {{- if .Values.ingress.tls.enabled }}
    cert-manager.io/cluster-issuer: {{ .Values.ingress.tls.clusterIssuer | quote }}
    {{- end }}
spec:
  ingressClassName: {{ .Values.ingress.className }}
  {{- if .Values.ingress.tls.enabled }}
  tls:
    - hosts:
        - {{ .Values.global.domain }}
        - {{ .Values.global.apiDomain }}
      secretName: infex-tls
  {{- end }}
  rules:
    - host: {{ .Values.global.domain }}
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: infex-app
                port:
                  number: {{ .Values.app.port }}
    - host: {{ .Values.global.apiDomain }}
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: infex-api
                port:
                  number: {{ .Values.api.port }}
{{- end }}
```

- [ ] **Step 2: Create networkpolicy.yaml**

```yaml
# infra/helm/infex/templates/networkpolicy.yaml
{{- if .Values.networkPolicies.enabled }}
# API: allow from ingress controller and app
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: infex-api-policy
  namespace: {{ include "infex.namespace" . }}
spec:
  podSelector:
    matchLabels:
      app: infex-api
  policyTypes:
    - Ingress
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              app.kubernetes.io/name: ingress-nginx
        - podSelector:
            matchLabels:
              app: infex-app
        - podSelector:
            matchLabels:
              component: worker
      ports:
        - port: {{ .Values.api.port }}
# App: allow from ingress controller only
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: infex-app-policy
  namespace: {{ include "infex.namespace" . }}
spec:
  podSelector:
    matchLabels:
      app: infex-app
  policyTypes:
    - Ingress
  ingress:
    - from:
        - namespaceSelector:
            matchLabels:
              app.kubernetes.io/name: ingress-nginx
      ports:
        - port: {{ .Values.app.port }}
{{- if .Values.postgres.enabled }}
# Postgres: allow from API and workers
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: postgres-policy
  namespace: {{ include "infex.namespace" . }}
spec:
  podSelector:
    matchLabels:
      app: postgres
  policyTypes:
    - Ingress
  ingress:
    - from:
        - podSelector:
            matchLabels:
              app: infex-api
        - podSelector:
            matchLabels:
              component: worker
      ports:
        - port: {{ .Values.postgres.port }}
{{- end }}
{{- if .Values.redis.enabled }}
# Redis: allow from API and workers
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: redis-policy
  namespace: {{ include "infex.namespace" . }}
spec:
  podSelector:
    matchLabels:
      app: redis
  policyTypes:
    - Ingress
  ingress:
    - from:
        - podSelector:
            matchLabels:
              app: infex-api
        - podSelector:
            matchLabels:
              component: worker
      ports:
        - port: {{ .Values.redis.port }}
{{- end }}
{{- if .Values.qdrant.enabled }}
# Qdrant: allow from API and workers
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: qdrant-policy
  namespace: {{ include "infex.namespace" . }}
spec:
  podSelector:
    matchLabels:
      app: qdrant
  policyTypes:
    - Ingress
  ingress:
    - from:
        - podSelector:
            matchLabels:
              app: infex-api
        - podSelector:
            matchLabels:
              component: worker
      ports:
        - port: {{ .Values.qdrant.port }}
{{- end }}
{{- if .Values.ollama.enabled }}
# Ollama: allow from API and workers
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: ollama-policy
  namespace: {{ include "infex.namespace" . }}
spec:
  podSelector:
    matchLabels:
      app: ollama
  policyTypes:
    - Ingress
  ingress:
    - from:
        - podSelector:
            matchLabels:
              app: infex-api
        - podSelector:
            matchLabels:
              component: worker
      ports:
        - port: {{ .Values.ollama.port }}
{{- end }}
{{- end }}
```

- [ ] **Step 3: Commit**

```bash
git add infra/helm/infex/templates/ingress.yaml infra/helm/infex/templates/networkpolicy.yaml
git commit -m "infra: add Helm ingress and network policy templates"
```

---

### Task 17: Helm — Validate Chart

**Files:**
- No new files

- [ ] **Step 1: Lint the Helm chart**

```bash
cd infra/helm/infex && helm lint .
```

Expected: `1 chart(s) linted, 0 chart(s) failed`

- [ ] **Step 2: Template render test with demo values**

```bash
helm template infex . -f values-demo.yaml \
  --set secrets.betterAuthSecret=test \
  --set secrets.openrouterApiKey=test \
  --set secrets.postgresPassword=test \
  > /dev/null && echo "Template render: OK"
```

Expected: `Template render: OK`

- [ ] **Step 3: Fix any issues found in lint/template**

If errors are found, fix them in the relevant template files and re-run.

- [ ] **Step 4: Commit any fixes**

```bash
git add infra/helm/
git commit -m "infra: fix helm chart lint issues"
```

---

### Task 18: Deploy Script

**Files:**
- Create: `infra/deploy.sh`

- [ ] **Step 1: Create deploy.sh**

```bash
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
```

- [ ] **Step 2: Make executable**

```bash
chmod +x infra/deploy.sh
```

- [ ] **Step 3: Commit**

```bash
git add infra/deploy.sh
git commit -m "infra: add deployment script for terraform + helm + docker build pipeline"
```

---

### Task 19: Final Validation and Cleanup

**Files:**
- No new files

- [ ] **Step 1: Verify full directory structure**

```bash
find infra/ -type f | sort
```

Expected output should match the file structure defined at the top of this plan.

- [ ] **Step 2: Run terraform validate**

```bash
cd infra/terraform/aws && terraform init && terraform validate
```

Expected: `Success! The configuration is valid.`

- [ ] **Step 3: Run helm lint with both value files**

```bash
cd infra/helm/infex
helm lint . -f values-demo.yaml --set secrets.betterAuthSecret=t,secrets.openrouterApiKey=t,secrets.postgresPassword=t
helm lint . -f values-production.yaml --set secrets.betterAuthSecret=t,secrets.openrouterApiKey=t,secrets.postgresPassword=t
```

Expected: Both pass with 0 failures.

- [ ] **Step 4: Template dry-run**

```bash
helm template infex . -f values-demo.yaml \
  --set secrets.betterAuthSecret=test \
  --set secrets.openrouterApiKey=test \
  --set secrets.postgresPassword=test | kubectl apply --dry-run=client -f -
```

Expected: All resources validated.

- [ ] **Step 5: Final commit**

```bash
git add -A infra/
git commit -m "infra: complete Helm + Terraform infrastructure for AWS EKS deployment"
```
