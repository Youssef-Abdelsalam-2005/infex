project_name    = "infex"
environment     = "demo"
region          = "eu-central-1"

general_instance_type = "t3.xlarge"
general_min_size      = 2
general_max_size      = 3
general_desired_size  = 2

enable_ollama_node_group = true
ollama_instance_type     = "m5.large"
enable_gpu_node_group    = false

nat_gateway_count = 1

enable_managed_postgres = false
enable_managed_redis    = false

tags = {
  Team = "infex"
}
