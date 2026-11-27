<!-- GENERATED FILE: do not edit. Source: lambda/mcp-tools/gateway-tools.json. Regenerate with `npm run docs:reference`. -->

# MCP tools

!!! note "Generated page"
    This page is generated from `lambda/mcp-tools/gateway-tools.json`. Do not edit it by hand: change the tool definition and run `npm run docs:reference`.

With `enable_mcp_gateway = true`, the built-in AI-DLC tools are served through the AgentCore Gateway. This is the schema of the 24 tools registered on the Gateway target. It lists every optional argument any release may send, so a session can see fewer arguments, and fewer tools, than listed here: the runtime proxy offers each session the subset its role and stage allow. The Gateway schema describes names, types and required arguments; the tools re-check every call against the full rules.

## Tools

### get_artifact

Fetch one business artifact by id. Use mode "toc" or "summary" to avoid loading full markdown unless needed.

| Parameter | Type | Required |
| --- | --- | --- |
| `id` | string | Yes |
| `mode` | string | No |

### lookup_artifacts

List existing artifacts of a given type in this intent as compact metadata (incl. summary_gist/summary_claims when enriched), without full markdown content.

| Parameter | Type | Required |
| --- | --- | --- |
| `artifactType` | string | Yes |

### get_intent_graph

Snapshot every artifact in this intent (id, type, title, and summary_gist/summary_claims when enriched) to orient before working — often enough context without any full read.

This tool takes no arguments.

### get_artifact_neighbors

Artifacts directly linked to a given artifact, optionally by edge + direction. Returns compact metadata, not full markdown.

| Parameter | Type | Required |
| --- | --- | --- |
| `id` | string | Yes |
| `edge` | string | No |
| `direction` | string | No |

### get_artifact_toc

List derived markdown sections for one artifact as compact metadata (heading, slug, order, content length).

| Parameter | Type | Required |
| --- | --- | --- |
| `id` | string | Yes |

### get_section

Fetch one derived markdown section by artifact id and heading or slug.

| Parameter | Type | Required |
| --- | --- | --- |
| `artifactId` | string | Yes |
| `heading` | string | No |
| `slug` | string | No |

### get_items

List derived typed items in this intent, optionally filtered by item label (Story, Requirement, Component, etc.) and artifact type.

| Parameter | Type | Required |
| --- | --- | --- |
| `itemType` | string | No |
| `artifactType` | string | No |
| `limit` | integer | No |

### search_graph

Substring search across this intent’s artifacts (title/content/type + enrichment summaries), returning compact metadata and snippets.

| Parameter | Type | Required |
| --- | --- | --- |
| `query` | string | Yes |
| `artifactType` | string | No |
| `limit` | integer | No |

### get_coverage

One-call coverage report over the typed graph items: requirements uncovered by stories (incl. must-haves), stories unmapped to units, unknown references. Pass unitSlug for one lane’s stories + contracts.

| Parameter | Type | Required |
| --- | --- | --- |
| `unitSlug` | string | No |

### get_team_knowledge

Read the PROJECT's accrued team knowledge — durable learnings from prior intents in this project (conventions, decisions, gotchas). Shared across all intents. Optionally narrow to one agent (the 'shared' corpus is always included). The relevant entries are also injected into your prompt; use this to re-read or pull another agent's corpus.

| Parameter | Type | Required |
| --- | --- | --- |
| `agentRef` | string | No |

### get_learning_rules

Read the PROJECT's accrued learning rules — guardrails (ALWAYS/NEVER conventions) prior intents recorded. These already steer you: they are merged into your resolved rules at their layer's precedence. Use this to see them explicitly.

This tool takes no arguments.

### create_artifact

Record a business artifact this stage produces. artifactType is the v2 artifact name (e.g. "requirements-analysis"). Output NOT written through a tool is discarded.

| Parameter | Type | Required |
| --- | --- | --- |
| `artifactType` | string | Yes |
| `id` | string | Yes |
| `title` | string | No |
| `content` | string | No |
| `props` | object | No |
| `links` | array of object | No |
| `links[].toId` | string | Yes |
| `links[].edge` | string | Yes |

### update_artifact

Update mutable properties on an existing artifact (never its id/type/provenance).

| Parameter | Type | Required |
| --- | --- | --- |
| `id` | string | Yes |
| `props` | object | Yes |

### link_artifacts

Create a typed edge between two existing artifacts.

| Parameter | Type | Required |
| --- | --- | --- |
| `fromId` | string | Yes |
| `toId` | string | Yes |
| `edge` | string | Yes |

### record_team_knowledge

Record a durable learning for the PROJECT — a reusable convention, decision, constraint, or gotcha that should steer FUTURE intents (not a per-intent output; use create_artifact for those). Shared across every intent in this project. Use a stable kebab-case id so a later run updates the same entry instead of duplicating it. agentRef scopes it to one agent's corpus, or 'shared' for cross-cutting knowledge.

| Parameter | Type | Required |
| --- | --- | --- |
| `id` | string | Yes |
| `title` | string | No |
| `content` | string | Yes |
| `agentRef` | string | No |
| `props` | object | No |

### record_learning_rule

Record a durable GUARDRAIL for the project — a binding ALWAYS/NEVER convention that should constrain FUTURE intents (e.g. 'NEVER store secrets in plaintext config'). Unlike record_team_knowledge (reference prose the agent reads), a learning rule enters the rule-resolution stack at its layer's precedence and overrides broader layers. Use a stable kebab-case id so a later run updates it. layer: 'team-learnings' for a broad convention, 'project-learnings' for a specific binding constraint that should win.

| Parameter | Type | Required |
| --- | --- | --- |
| `id` | string | Yes |
| `title` | string | No |
| `content` | string | Yes |
| `layer` | string | No |
| `pairing` | string | No |

### ask_question

Ask the human team one or more structured questions. Use for ambiguous requirements or decisions you cannot make alone. Returns EITHER the answer inline (if the human responds quickly) OR { parked: true } — when parked, STOP IMMEDIATELY: end your turn with no further tool calls (do not send_output or summarize). You will be resumed with the answer and can continue then.

| Parameter | Type | Required |
| --- | --- | --- |
| `questions` | array of object | Yes |
| `questions[].text` | string | Yes |
| `questions[].type` | string | Yes |
| `questions[].options` | array of object | Yes |
| `questions[].options[].label` | string | Yes |
| `questions[].options[].description` | string | No |

### send_output

Stream a unit of human-facing output (markdown) to the UI. Persisted so it survives a page reload.

| Parameter | Type | Required |
| --- | --- | --- |
| `content` | string | Yes |
| `kind` | string | No |

### emit_stage_note

Append a short process/progress note to the execution audit trail. Set loopBackRecommended to a one-line reason when build/test results show the generated code itself must be revised and you must NOT revise it yourself. It records a recommendation for the human reviewer — it does not re-run anything, and the human decides at the stage gate.

| Parameter | Type | Required |
| --- | --- | --- |
| `summary` | string | Yes |
| `type` | string | No |
| `loopBackRecommended` | string | No |

### submit_review

Reviewer-only: submit your clean-room stage review verdict. Use READY only when the stage artifacts satisfy the stage definition and constraints; use NOT-READY with concrete findings when the builder must revise. Pass your agent name as \`reviewer\` and start \`findings\` with the identity marker line \`\*\*Reviewer:\*\* &lt;your-agent-name&gt;\`.

| Parameter | Type | Required |
| --- | --- | --- |
| `reviewer` | string | No |
| `verdict` | string | Yes |
| `findings` | string | No |
| `round` | number | No |

### record_project_type

Workspace Detection only: persist the deterministic workspace classification for later stages and native exports.

| Parameter | Type | Required |
| --- | --- | --- |
| `projectType` | string | Yes |

### confirm_summary

Raise the ONE consolidated confirmation checkpoint for this stage. Render every decision you are about to commit as bullets in \`summary\`. The human answers exactly "Looks correct" or "Request changes". You MUST call this and receive "Looks correct" BEFORE you create or update any stage output artifact. On "Request changes" you receive the requested change, revise, and call this again. Returns EITHER the decision inline OR { parked: true } — when parked, STOP IMMEDIATELY: end your turn with no further tool calls; you will be resumed with the decision.

| Parameter | Type | Required |
| --- | --- | --- |
| `summary` | string | Yes |
| `decisions` | array of string | No |

### request_plan_approval

Present your implementation plan and how to test it, and wait for approval BEFORE you write any code. The human answers exactly "Approve plan" or "Request changes". The normal platform completion path checks for the recorded approval before it proceeds; this workflow check does not constrain direct writes made with the container credentials. On "Request changes" you receive the requested change, revise the plan, and call this again. Returns EITHER the decision inline OR { parked: true } — when parked, STOP IMMEDIATELY: end your turn with no further tool calls; you will be resumed with the decision.

| Parameter | Type | Required |
| --- | --- | --- |
| `plan` | string | Yes |
| `testInstructions` | string | Yes |

### describe_changes

Describe what this stage changed in the repository, as a Conventional Commits entry. The engine uses it for the commit message, so release tooling reads it to choose the next version and write the changelog. Call it once, after your last change and before you finish; a later call replaces the earlier one. type: feat for new behaviour, fix for a bug fix, perf, refactor (no behaviour change), docs (documentation or AI-DLC artifacts only), test, build, ci, style or chore. summary: what changed, imperative and lower case, for example "add retry to the payment client", without issue keys (the engine adds the intent's own). Set breaking to true only when existing users must change something (a removed or renamed API, option or field, or changed behaviour they rely on), and say what breaks and how to migrate in breakingChange.

| Parameter | Type | Required |
| --- | --- | --- |
| `type` | string | Yes |
| `scope` | string | No |
| `summary` | string | Yes |
| `breaking` | boolean | No |
| `breakingChange` | string | No |
