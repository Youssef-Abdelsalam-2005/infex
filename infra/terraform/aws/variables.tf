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

variable "nat_gateway_count" {
  description = "Number of NAT gateways (1 for demo, 3 for production HA)"
  type        = number
  default     = 1
}

variable "tags" {
  description = "Common tags for all resources"
  type        = map(string)
  default     = {}
}
