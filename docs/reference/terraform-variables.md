<!-- GENERATED FILE: do not edit. Source: terraform/variables.tf. Regenerate with `npm run docs:reference`. -->

# Terraform variables

!!! note "Generated page"
    This page is generated from `terraform/variables.tf`. Do not edit it by hand: change the variable in Terraform and run `npm run docs:reference`.

These are the 63 input variables of the root Terraform module. Set them in a `.tfvars` file or with `-var`. A variable with a default is optional. The default of a sensitive variable is never shown.

## Variables

| Variable | Type | Default | Description |
| --- | --- | --- | --- |
| `aws_region` | `string` | `"us-east-1"` | AWS region |
| `project_name` | `string` | `"collaborative-ai-dlc"` | Project name |
| `environment` | `string` | `"dev"` | Environment (dev/prod) |
| `powertools_log_level` | `string` | `"INFO"` | Log level for Powertools structured logging |
| `powertools_log_event` | `bool` | `false` | When true, Powertools logs sanitized incoming API events |
| `api_access_log_identity` | `bool` | `null` | Record the caller's Cognito subject (sub, a pseudonymous personal identifier) and the access-token client_id in the REST API access log. Defaults to true when environment is "prod" and false otherwise. |
| `kms_key_arn` | `string` | `""` | Optional existing customer-managed KMS key ARN. Leave empty to use service-owned encryption. |
| `deletion_protection` | `bool` | `true` | Protect durable DynamoDB tables and the Neptune cluster from deletion |
| `backup_retention_period` | `number` | `7` | Number of days to retain automated Neptune backups |
| `neptune_instance_class` | `string` | `"db.t3.medium"` | Neptune instance class. A change modifies the only instance in place and restarts it. |
| `neptune_apply_immediately` | `bool` | `false` | Apply a Neptune instance class change during the apply instead of the next maintenance window. Until the window, every plan shows the pending change again. |
| `skip_final_snapshot` | `bool` | `false` | Skip the final Neptune snapshot during deletion. Keep false for recoverable teardown. |
| `gitlab_instance_secrets` | `map(string)` | `{}` | Self-managed GitLab HTTPS hostnames mapped to existing Secrets Manager OAuth application secret ARNs (client_id and client_secret). |
| `lambda_vpc_scope` | `string` | `"required"` | Lambda VPC placement scope: required keeps only private-resource Lambdas in the VPC; public-egress adds selected public-service Lambdas; all places every Lambda in the VPC |
| `vpc_block_public_access_exclusion` | `bool` | `false` | Exclude the private subnets (bidirectional) and the NAT gateway subnets (egress-only) from account-level VPC Block Public Access. Required when the account enables Block Public Access in either mode: CloudFront VPC origins cannot reach the internal Yjs ALB otherwise, and in bidirectional mode the NAT gateways lose internet egress. |
| `enable_vpc_flow_logs` | `bool` | `false` | Publish flow logs for all VPC traffic to a CloudWatch Logs group (7-day retention, 30 in prod). Off by default: log ingestion adds cost proportional to the traffic, and some accounts already collect flow logs centrally. |
| `bedrock_model` | `string` | `"us.anthropic.claude-sonnet-4-6"` | Bedrock inference profile ID for the primary model. E.g. us.anthropic.claude-sonnet-4-6 |
| `bedrock_region` | `string` | `""` | AWS region for Bedrock inference and model discovery. Empty uses aws_region. Bedrock API keys are regional, so set this when the key or model access lives outside the deployment region; bedrock_model and model selections must then use this region's geo prefix (us./eu./apac.) or global. |
| `bedrock_gateway_url` | `string` | `""` | HTTPS URL of a Bedrock gateway: a gateway that accepts Bedrock InvokeModel requests and authenticates them with a Bearer key in place of AWS credentials. Empty sends inference to Amazon Bedrock. When set, every Bedrock key saved in Keys mode (platform, space or personal) is a gateway key: Claude Code sends inference to this URL with the key as Authorization: Bearer, and OpenCode and Codex are unavailable with a key because they can only call AWS endpoints. bedrock_region, bedrock_model and model selections must name what the gateway serves. IAM mode is not affected. |
| `bedrock_gateway_disable_content_type_guard` | `bool` | `false` | Set true only when the Bedrock gateway changes the Content-Type of streamed responses. Claude Code then skips its check that a stream is application/vnd.amazon.eventstream (CLAUDE_CODE_DISABLE_BEDROCK_CONTENT_TYPE_GUARD). Prefer a gateway that forwards the header unchanged. Ignored without bedrock_gateway_url. |
| `bedrock_model_aliases` | `map(string)` | `{}` | Bedrock model IDs for the aliases opus, sonnet and haiku, for example { haiku = "eu.anthropic.claude-haiku-5-5" }. Overrides the built-in targets that workflow blocks naming an alias resolve to, and pins the same aliases in Claude Code for its subagents and background calls. Set every alias your account or gateway does not serve with its default target. An ID that starts with anthropic. gets the geo prefix of the inference region; any other ID, such as one with a global. prefix, is used as written. |
| `codex_model` | `string` | `"openai.gpt-5.5"` | Default Codex-on-Bedrock model id (exact openai.\* id, e.g. openai.gpt-5.5) seeded into the cli-models SSM parameter (empty = no pinned default). This only pins a model; it does not enable or select the Codex CLI — use disabled_clis or Admin → Agents to control which CLIs are selectable. |
| `disabled_clis` | `list(string)` | `[]` | Agent CLIs (kiro, claude, opencode, codex) that cannot be selected for new intents. Seeds the disabled-clis SSM parameter on first apply only; afterwards platform admins manage it in Admin → Agents. Empty = every CLI enabled. |
| `aidlc_repo_ref` | `string` | `"83ed7a812c4024904f2c5e4d744e28077e0a5acd"` | Pinned ref (commit SHA/tag/branch) of awslabs/aidlc-workflows the seed + AgentCore runtime use. Keep in sync with the seed-blocks lambda. |
| `aidlc_custom_source_gitlab_url` | `string` | `"https://gitlab.com"` | GitLab instance a custom AI-DLC fork release named "gitlab:&lt;namespace&gt;/&lt;project&gt;" is imported from (seed-blocks importRelease). An https origin. |
| `aidlc_custom_source_gitlab_token_secret_arn` | `string` | `""` | Optional Secrets Manager secret ARN whose value is a GitLab token with read_api, used to import a custom AI-DLC fork release from a private GitLab project. Empty: only public GitLab projects can be imported. |
| `aidlc_release_pinning` | `string` | `"on"` | Enable AI-DLC version selection for new intents. Standard deployment prepares the supported catalogs; an explicit "off" opts out. Until Stable is selected, the configured baseline remains in use. Existing intents are unaffected. |
| `lane_sync_policy` | `string` | `"none"` | Initial platform default for when the engine brings the intent branch's latest head into a unit lane: "none" (only at merge-back or reconciliation) or "before-stage" (merged into the unit branch before each fresh stage of the lane; a conflict leaves the lane as it was). Applied when the setting is first created; afterwards it is managed in Admin settings, and each space may override it. |
| `pr_title_tracker_key` | `bool` | `false` | Prefix the title of each intent's pull request with the Jira issue key of the tracker issue the intent was started from, for example "\[ABC-12\] Fix invoice rounding". Intents started without a Jira issue keep their title. |
| `docker_build_args` | `map(string)` | Not shown (sensitive) | Optional arguments for local Docker image builds, such as HTTP_PROXY, HTTPS_PROXY, and NO_PROXY. Sensitive values are hidden in CLI output but remain stored in Terraform state. |
| `os_packages_epoch` | `string` | `""` | Set to a new value to rebuild the AgentCore and Yjs images built during apply with the distribution's current OS packages, which a local build cache would otherwise keep from the first build. Empty (the default) rebuilds them only when their sources change. The installer's update --refresh-os-packages writes the current UTC ISO week, for example 2026-W48. |
| `agentcore_image_tag` | `string` | `null` | Tag of a pre-built AgentCore image in its ECR repository (plus &lt;tag&gt;-amd64 when enable_instances_compute is true), built outside OpenTofu. Null builds it during apply. |
| `yjs_image_tag` | `string` | `null` | Tag of a pre-built yjs-server image in its ECR repository, built outside OpenTofu. Null builds it during apply. |
| `enable_waf` | `bool` | `false` | Create AWS WAF web ACLs for CloudFront, API Gateway, and Cognito; require the CloudFront origin secret on REST API requests |
| `auth_mode` | `string` | `"local"` | Login methods exposed by the deployment: local Cognito credentials, local plus enterprise SSO, or SSO only. |
| `sso_providers` | `map(object({…}))`<br>[shape](#sso_providers) | Not shown (sensitive) | Named OIDC or SAML identity providers federated through the Cognito User Pool. |
| `auth_access_token_validity_minutes` | `number` | `60` | Lifetime of Cognito access tokens, in whole minutes from 5 to 1440. |
| `auth_id_token_validity_minutes` | `number` | `60` | Lifetime of the Cognito ID tokens the web app sends to the REST API and realtime servers, in whole minutes from 5 to 1440. |
| `auth_refresh_token_validity_hours` | `number` | `null` | Lifetime of Cognito refresh tokens, in whole hours from 1 to 87600: how long after a sign-in Cognito permits refreshes. It is not a hard session cap: the last ID token stays valid until it expires, so a session, including one of a user removed at the identity provider, can last up to this value plus auth_id_token_validity_minutes (see docs/getting-started/enterprise-sso.md). Null keeps 24 hours when enterprise SSO is enabled and 168 hours (7 days) in local mode. |
| `app_domain` | `string` | `""` | Canonical custom hostname for the application (e.g. aidlc.example.com). Empty serves on the CloudFront \*.cloudfront.net domain. Drives the OAuth redirect URIs and the frontend build, so it must be a single value. |
| `app_domain_aliases` | `list(string)` | `[]` | Additional hostnames served by the same distribution (e.g. www.aidlc.example.com). Added to the CloudFront aliases and the CORS allowlist, but never used for OAuth redirect URIs — providers match redirect_uri exactly, so only app_domain can be canonical. |
| `acm_certificate_arn` | `string` | `""` | ARN of an existing ACM certificate in us-east-1 covering app_domain and app_domain_aliases. Use this when certificates are managed centrally, imported, or issued from a private CA. Leave empty to have Terraform request and DNS-validate one, which requires route53_zone_id. |
| `route53_zone_id` | `string` | `""` | Route53 hosted zone ID, in this account or, with dns_role_arn, another one. When set, Terraform creates the A/AAAA alias records for app_domain plus app_domain_aliases and, if acm_certificate_arn is empty, the certificate validation records. Leave empty to manage DNS externally and use the dns_target output. |
| `dns_role_arn` | `string` | `""` | IAM role to assume for the Route53 records when route53_zone_id or auth_route53_zone_id is in another account. Empty uses the deployment account's credentials. |
| `auth_domain` | `string` | `""` | Custom hostname to provision for Cognito managed login (e.g. auth.aidlc.example.com). The generated domain remains active until auth_domain_active is true. |
| `auth_domain_active` | `bool` | `false` | Use the provisioned custom domain for login and federation outputs. Set true only after its DNS resolves and the custom OIDC/SAML callback URLs are registered with the IdP. False keeps the generated domain active. |
| `auth_route53_zone_id` | `string` | `""` | Public Route53 hosted zone containing auth_domain. Creates its A/AAAA alias records when both values are set. Independent of the application's route53_zone_id; empty leaves auth DNS externally managed. |
| `auth_certificate_arn` | `string` | `""` | ARN of an issued us-east-1 ACM certificate covering auth_domain. Empty reuses acm_certificate_arn, which must then cover auth_domain as well. |
| `enable_instances_compute` | `bool` | `false` | Enable the AgentCore Instances compute type for managed environments (x86_64 support, EC2 managed instances in this account via capacity providers) |
| `instances_allowed_instance_types` | `list(string)` | `["m6i.large"]` | x86_64 EC2 instance types allowed on the platform-managed capacity providers (burstable t-family is not supported) |
| `instances_allowed_instance_types_arm64` | `list(string)` | `["m7g.large"]` | arm64 (Graviton) EC2 instance types allowed on the platform-managed capacity providers. An instance family is built for one architecture only, so arm64 Instances environments need their own list. |
| `instances_workspace_gib` | `number` | `50` | Size in GiB of the persistent EBS workspace volume attached to every AgentCore Instances session (replaces the fixed 1 GiB session storage of microVMs). Changing it produces a new capacity provider; existing runtimes keep theirs. |
| `extra_tags` | `map(string)` | `{}` | Additional tags applied to every resource through the providers' default_tags (e.g. organisation-mandated cost allocation, backup or compliance tags). Environment and Project always win. |
| `iam_role_path` | `string` | `"/"` | Path for every IAM role this deployment creates (e.g. /org/product/), for accounts that require one. |
| `iam_permissions_boundary_arn` | `string` | `""` | Permissions boundary for every IAM role this deployment creates, for accounts that require one. Empty sets none. |
| `enable_mcp_gateway` | `bool` | `false` | Serve the built-in aidlc MCP tools through AgentCore Gateway (grant-verified per call) instead of the in-runtime MCP server. Requires network_mode = VPC. |
| `notification_events_enabled` | `bool` | `false` | Create an EventBridge bus and publish best-effort notification events to it (discussion.message, discussion.resolved, gate.pending, space.created) for integrations such as chat notifications. See docs/using-the-platform/notification-events.md. |
| `notification_event_bus_name` | `string` | `""` | With notification_events_enabled: the event bus name. Empty uses &lt;project_name&gt;-&lt;environment&gt;-events. |
| `notification_event_source` | `string` | `"collaborative-ai-dlc"` | With notification_events_enabled: the EventBridge source the events carry, for rule patterns. |
| `enable_engine_data` | `bool` | `false` | Route the AgentCore engine's data access through grant-verifying services: process state, knowledge graph, methodology catalog, custom-rule and attachment blobs, and intent broadcasts through the engine-data Lambda; Git credentials and custom MCP secrets through the credential broker; provider review operations through the source-control runtime alias. The intents Lambda also signs execution grants. Requires enable_mcp_gateway. |
| `enforce_runtime_grants` | `bool` | `false` | Retire the pre-engine-data runtime request shapes at the credential broker: Git credential and agent credential requests then always require the Gateway grant (and invocation accounting). While false, requests that carry the new authority fields are still fully verified, and legacy-shape requests from runtimes started before enable_engine_data are served the legacy way and logged as LEGACY_RUNTIME_REQUEST. Also removes the AgentCore runtime role's direct Neptune, DynamoDB, S3, SSM, websocket and DynamoDB KMS access, its direct-client environment and its grant on the unqualified source-control function (managed environments share the role); turning it off restores them. Turn on only after that count has drained to zero and every core and managed runtime image carries the engine-data client. Requires enable_engine_data. |
| `runtime_mcp_credentials` | `string` | `"allow"` | Custom MCP credential profile. "allow" (default) keeps today's behaviour: space and platform custom MCP servers run from the agent runtime with their secrets resolved into it. "gateway_only" keeps every custom MCP credential and every direct custom MCP connection out of the runtime microVM: direct servers and their secrets are refused when saved, at launch, at dispatch, by the credential broker and by the runtime, and customer MCP servers are served only as mcp_gateway_custom_targets. Requires enable_mcp_gateway, enable_engine_data and enforce_runtime_grants. Git tokens and model credentials still reach the runtime. |
| `mcp_gateway_custom_targets` | `map(object({…}))`<br>[shape](#mcp_gateway_custom_targets) | `{}` | Customer MCP servers (for example Confluence) served behind the AgentCore Gateway as remote MCP targets, keyed by an immutable target name. The Gateway injects each target's credential from an AgentCore Identity credential provider created out of band; the interceptor allows a call only from a stage session whose signed grant matches the target's allow rule (spaces, optional stages, optional tools). Requires enable_mcp_gateway. Field reference and validation: modules/compute/agentcore/variables.tf; how-to: docs/using-the-platform/customer-mcp-servers.md. |

## Structured types

### sso_providers

```hcl
map(object({
  display_name          = string
  type                  = string
  issuer_url            = optional(string)
  client_id             = optional(string)
  client_secret_arn     = optional(string)
  scopes                = optional(list(string))
  metadata_url          = optional(string)
  metadata_xml          = optional(string)
  email_claim           = string
  name_claim            = optional(string)
  role_claim            = optional(string)
  role_mappings         = optional(map(list(string)))
  required_claim_values = optional(list(string))
}))
```

### mcp_gateway_custom_targets

```hcl
map(object({
  endpoint    = string
  description = optional(string)
  auth = object({
    type                    = string
    credential_provider_arn = string
    secret_arn              = string
    scopes                  = optional(list(string), [])
    custom_parameters       = optional(map(string))
    credential_location     = optional(string)
    parameter_name          = optional(string)
    prefix                  = optional(string)
  })
  private_endpoint = optional(object({
    managed_vpc_resource = optional(object({
      vpc_identifier           = string
      subnet_ids               = list(string)
      endpoint_ip_address_type = string
      security_group_ids       = optional(list(string))
      routing_domain           = optional(string)
    }))
    self_managed_lattice_resource = optional(object({
      resource_configuration_identifier = string
    }))
  }))
  allow = object({
    project_ids = list(string)
    stage_ids   = optional(list(string))
    tools       = optional(list(string))
  })
}))
```
