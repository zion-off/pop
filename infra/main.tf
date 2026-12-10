# The pop Worker, its D1 database, static assets, rate limits and the hourly
# retention purge. Deployed by .github/workflows/deploy.yml on every push to
# main. wrangler.jsonc only configures local dev and the build; this file is what
# runs in production.

terraform {
  required_version = ">= 1.10"

  # The deploy workflow passes bucket, key and region during terraform init.
  backend "s3" {}

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.29"
    }
  }
}

# The deploy workflow sets CLOUDFLARE_API_TOKEN and TF_VAR_cloudflare_account_id.
provider "cloudflare" {}

variable "cloudflare_account_id" {
  type = string
}

# Web Push (VAPID) key pair. Replacing it invalidates every push subscription,
# so devices would have to turn notifications off and on again.
variable "vapid_public_key" {
  type = string
}

variable "vapid_private_key" {
  type      = string
  sensitive = true
}

# Lets the first passkey be registered. Registration closes once a passkey exists.
variable "setup_token" {
  type      = string
  sensitive = true
}

locals {
  worker   = "${path.module}/../dist/pop/index.js"
  hostname = "pop.zzzzion.com"
}

resource "cloudflare_d1_database" "pop" {
  account_id = var.cloudflare_account_id
  name       = "pop"
}

resource "cloudflare_workers_script" "pop" {
  account_id         = var.cloudflare_account_id
  script_name        = "pop"
  main_module        = "index.js"
  content_file       = local.worker
  content_sha256     = filesha256(local.worker)
  compatibility_date = "2025-09-01"

  assets = {
    directory = "${path.module}/../dist/client"
    config = {
      not_found_handling = "single-page-application"
      run_worker_first   = ["/api/*"]
    }
  }

  bindings = [
    { name = "DB", type = "d1", id = cloudflare_d1_database.pop.id },
    # Namespace IDs are chosen by us and only need to be unique in the account.
    { name = "RL_SEND", type = "ratelimit", namespace_id = "6701", simple = { limit = 30, period = 60 } },
    { name = "RL_AUTH", type = "ratelimit", namespace_id = "6702", simple = { limit = 10, period = 60 } },
    { name = "RL_READ", type = "ratelimit", namespace_id = "6703", simple = { limit = 120, period = 60 } },
    { name = "HUB", type = "durable_object_namespace", class_name = "ChannelHub" },
    { name = "RP_ID", type = "plain_text", text = local.hostname },
    { name = "RP_NAME", type = "plain_text", text = "pop" },
    { name = "ORIGIN", type = "plain_text", text = "https://${local.hostname}" },
    { name = "VAPID_SUBJECT", type = "plain_text", text = "https://${local.hostname}" },
    { name = "VAPID_PUBLIC_KEY", type = "plain_text", text = var.vapid_public_key },
    { name = "VAPID_PRIVATE_KEY", type = "secret_text", text = var.vapid_private_key },
    { name = "SETUP_TOKEN", type = "secret_text", text = var.setup_token },
  ]

  migrations = {
    new_tag            = "v1"
    new_sqlite_classes = ["ChannelHub"]
  }

  # Cloudflare's defaults, spelled out so plans stay empty.
  observability = {
    enabled            = true
    head_sampling_rate = 1
    logs = {
      enabled            = true
      head_sampling_rate = 1
      invocation_logs    = true
      persist            = true
    }
    traces = {
      enabled            = false
      head_sampling_rate = 1
      persist            = true
    }
  }
}

# Deletes notifications past their retention, and expired sessions and challenges.
resource "cloudflare_workers_cron_trigger" "pop" {
  account_id  = var.cloudflare_account_id
  script_name = cloudflare_workers_script.pop.script_name
  schedules   = [{ cron = "0 * * * *" }]
}
