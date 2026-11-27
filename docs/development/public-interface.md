# Public interface and compatibility

This page is an index of the surfaces that operators, integrators and agent authors can depend on, with the stability each one has today and where it is defined. It does not define new contracts. Where the repository or the docs do not state a stability rule, the page says **not documented** instead of assuming one. Before an update, read the [Upgrading](../getting-started/upgrading.md) page and the changelog of every version in between.

## Surfaces

| Surface                                                                                     | Where it is defined                                                                                                                                                                                                                          | Stability today                                                                                   |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| [Terraform variables and outputs](#terraform-variables-and-outputs)                         | [`terraform/variables.tf`](https://github.com/aws-samples/sample-collaborative-ai-dlc/blob/main/terraform/variables.tf), [`terraform/outputs.tf`](https://github.com/aws-samples/sample-collaborative-ai-dlc/blob/main/terraform/outputs.tf) | No stability rule documented. Changes are listed in the changelog.                                |
| [`install.sh` command line](#installsh-command-line)                                        | [`scripts/install.sh`](https://github.com/aws-samples/sample-collaborative-ai-dlc/blob/main/scripts/install.sh) (`--help`), [Setup](../getting-started/setup.md#managed-installation)                                                        | No stability rule documented.                                                                     |
| [Notification events](#notification-events)                                                 | [Notification events](../using-the-platform/notification-events.md)                                                                                                                                                                          | Versioned: `schemaVersion` changes only for a breaking change; new fields can appear at any time. |
| [MCP tools](#mcp-tools)                                                                     | [`lambda/mcp-tools/gateway-tools.json`](https://github.com/aws-samples/sample-collaborative-ai-dlc/blob/main/lambda/mcp-tools/gateway-tools.json), [Customer MCP servers](../using-the-platform/customer-mcp-servers.md)                     | Server and tool names kept in 2.3.0. No stability rule documented for tool arguments.             |
| [Workspace export format](#workspace-export-format)                                         | [Exporting workspaces](../using-the-platform/exporting-workspaces.md)                                                                                                                                                                        | The manifest carries `schemaVersion: 1`. No rule on when it changes is documented.                |
| [CloudWatch metrics (EMF)](#cloudwatch-metrics-emf)                                         | [Yjs operations](../development/yjs-operations.md#metrics-and-incident-checks)                                                                                                                                                               | Names listed in the guide. No stability rule documented.                                          |
| [REST API](#rest-api)                                                                       | No published reference                                                                                                                                                                                                                       | Not documented. Route changes appear in the changelog.                                            |
| [Error and notice codes](#error-and-notice-codes)                                           | No catalog                                                                                                                                                                                                                                   | Not documented.                                                                                   |
| [Documentation URLs cited by the application](#documentation-urls-cited-by-the-application) | `frontend/src`                                                                                                                                                                                                                               | Three citations; moving a cited page breaks the link in releases already deployed.                |
| [Log lines](#log-lines)                                                                     | Not applicable                                                                                                                                                                                                                               | Not a contract.                                                                                   |

## Terraform variables and outputs

The input variables are declared in `terraform/variables.tf` with descriptions and validation, and a starting file is in [`terraform/environments/dev.tfvars.example`](https://github.com/aws-samples/sample-collaborative-ai-dlc/blob/main/terraform/environments/dev.tfvars.example). The deployment scripts read Terraform outputs (for example `deploy-frontend.sh` generates `frontend/.env` from them; see [Setup](../getting-started/setup.md#deploy-to-s3-and-cloudfront)), so outputs are also depended on.

What the repository shows about compatibility:

- New behavior is added behind a variable whose default keeps the previous behavior, for example `runtime_mcp_credentials` (default `"allow"`), `lambda_vpc_scope` (the existing default is unchanged) and the Cognito token lifetimes (without values the previous lifetimes stay).
- Resources that moved between modules are moved in state with `moved` blocks (`terraform/main.tf`).
- Changes that need an operator action are listed in the changelog notes and collected in [Upgrading](../getting-started/upgrading.md): for example `iam_role_path` replaces roles when changed, and 2.3.1 raised the required AWSCC provider version.
- No variable is marked deprecated in `variables.tf`, and no alias for a renamed variable exists today. A rule for renaming variables is not documented.

## `install.sh` command line

The commands (`versions`, `install`, `adopt`, `update`, `status`, `destroy`) and options are listed by `install.sh --help` and described in [Setup](../getting-started/setup.md#managed-installation) and the [README](https://github.com/aws-samples/sample-collaborative-ai-dlc/blob/main/README.md#versions-and-updates).

- `--include-prereleases` and `--allow-prerelease` are kept as compatibility options and still accepted (`--help` labels them so).
- `update` stops when the release is unchanged unless `--reapply` is given; options such as `--auth-mode` and the custom domain flags apply on `update` as well.
- A downgrade needs `--allow-downgrade`.

The installer's output text is not described as a contract.

## Notification events

The optional EventBridge feed is versioned: every event's detail has `schemaVersion` (`1`), which changes only for a breaking change, while new fields can appear at any time; consumers should ignore unknown fields. Delivery is at least once, so consumers deduplicate on `eventId`. The source and the versioning constant are in [`lambda/shared/notification-events.js`](https://github.com/aws-samples/sample-collaborative-ai-dlc/blob/main/lambda/shared/notification-events.js). Details: [Notification events](../using-the-platform/notification-events.md#events).

How long an old `schemaVersion` keeps being published after a breaking change is not documented.

## MCP tools

- **Built-in `aidlc` server.** Agents get the platform's tools through one `aidlc` MCP server. The tool definitions behind the Gateway path are in `lambda/mcp-tools/gateway-tools.json`; the server in the agent runtime is declared in `lambda/agentcore/mcp/`. In 2.3.0 the four agent CLIs kept the same server and tool names when the Gateway path was introduced, and the `collect_metric` tool was removed in the same release.
- **Customer MCP servers behind the Gateway.** A call carries an `x-aidlc-caller` header with a version field `v`; a receiving server must reject unknown versions. See [Contract for the customer MCP server](../using-the-platform/customer-mcp-servers.md#contract-for-the-customer-mcp-server).

There is no reference page listing the tools and their arguments, and no rule is documented for adding, renaming or removing a tool.

## Workspace export format

The [export](../using-the-platform/exporting-workspaces.md#what-the-zip-contains) is a ZIP with the intent's workflow state, artifacts, audit trail and an `export-manifest.json` listing files, sizes and SHA-256 hashes. The manifest carries `schemaVersion: 1` (`lambda/shared/native-workspace-projector.js`). The guide describes the export as a one-way handoff. When the manifest version changes, and how consumers should handle an unknown version, is not documented.

## CloudWatch metrics (EMF)

The Yjs server writes embedded-metric-format log lines to the `CollaborativeAI/Yjs` namespace with the dimension `ServiceName` (`lambda/yjs-server/service.js`, `config.js`). [Yjs operations](../development/yjs-operations.md#metrics-and-incident-checks) names the metrics used in incident checks, such as `EventLoopDelayP99Ms`, `ResidentMemoryBytes`, `DocumentBytes`, `CapacityUtilization`, `QueuedBytes`, `PersistenceErrors` and `NotReady`. No other embedded-metric emitter was found in `lambda/` or `terraform/` when this page was written. Whether metric names are stable is not documented; alarms or dashboards built on them should be reviewed at each update.

## REST API

Frontend code reaches the API through `frontend/src/services/api.ts`. There is no published API reference. The changelog records route additions and removals (for example the paged `GET /projects/{projectId}/intents/{intentId}/artifacts` in 2.4.0 and the removed CodeCommit routes in 2.3.0). The changelog also records how existing clients stay supported when a response shape changes: a response without the new query parameter keeps its previous shape (the intent detail in 2.4.0), project and member lists still return arrays unless `paged=1` is sent, and legacy `admin` role inputs are accepted as `owner` ([membership migration](../development/membership-migration.md#api-compatibility)).

## Error and notice codes

No catalog of error or notice codes exists. Individual codes appear in the docs where they matter to an operator (for example `deletion_pending` in [Yjs operations](../development/yjs-operations.md#deletion-and-snapshot-retention) and `runtime_mcp_gateway_only` in [Customer MCP servers](../using-the-platform/customer-mcp-servers.md#gateway-only-profile)), but the docs do not say that they are stable.

## Documentation URLs cited by the application

The application links to the documentation from three places. A page that moves or loses a heading breaks these links in every deployment still running an earlier release, because they point at the published site or at the `main` branch:

| Where in the application                                    | Cited target                                                                                                                          |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Platform admin: agent sandboxing card (domains per harness) | [Agent sandboxing](../using-the-platform/agent-sandboxing.md#domains-for-each-harness), on the published site                         |
| Platform admin: Source Control tab, AWS CodeCommit card     | [CodeCommit (code host)](../getting-started/setup.md#codecommit-code-host), on `main`                                                 |
| Platform admin: AI-DLC releases tab (operator runbook)      | `docs/concepts/aidlc-release-compatibility.md`, shown as a path ([release compatibility](../concepts/aidlc-release-compatibility.md)) |

Sources: `frontend/src/components/admin/AgentSandboxingCard.tsx`, `CodeCommitSourceControlCard.tsx` and `AidlcReleasesTab.tsx`.

## Log lines

The text of log lines is not a contract. In 2.2.0 the Lambdas and container runtimes moved to structured JSON logging, and the changelog notes that log queries or filters that depend on the previous plain-text format may need updating. Field names in structured logs are not documented as stable either; build alarms on the metrics above, not on log text.

## Versions and releases

Releases use strict SemVer tags (`vX.Y.Z`; see [`RELEASING.md`](https://github.com/aws-samples/sample-collaborative-ai-dlc/blob/main/RELEASING.md)). The repository does not state which kinds of change are allowed in a minor release, and removals have shipped in minor releases (see "Removed" under 2.3.0 in the changelog). Treat each release's `Notes` and [Upgrading](../getting-started/upgrading.md) as the authority for what an update asks of you.

!!! note "Proposal for discussion, not current policy"

    The sections above describe only what the code and docs show today. A policy could add, for each surface in the table: a stability label (stable or beta), a rule that a renamed variable keeps its old name as an alias with a warning for at least one minor release, and an "Action required" heading at the top of each release's notes. None of this is adopted; it is listed here so maintainers can accept, change or reject it.
