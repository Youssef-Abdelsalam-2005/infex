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

nat_gateway_count = 3

enable_managed_postgres = false
enable_managed_redis    = false

tags = {
  Team = "infex"
}
