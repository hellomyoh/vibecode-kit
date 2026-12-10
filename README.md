<div align="center">

# VibeCode Kit

**Spec-driven development for vibe coding**

Turn a plan into a shared spec. Track each feature from its work item to its pull request.
The kit uses Markdown and Git with Claude Code, Codex, or Cursor Agent. Solo developers and teams follow the same workflow for games and apps.

Kit version **0.3.1** · 2026-12-04

**English** · [한국어](README.ko.md)

[Quick start](#quick-start) · [Request to merge](#from-request-to-merge) · [Project records](#how-a-conversation-becomes-a-project-record) · [Team workflow](#working-together)

[Files](#files-and-folders) · [Tools](vibecode-kit/kit/tools/README.md) · [Game development case study](#game-development-case-study)

</div>

## What the kit solves

| What goes wrong | How the team keeps track |
|---|---|
| A decision stays in one developer’s chat. | The spec captures the agreed rule. A decision record (ADR) preserves the alternatives and rationale for major choices. |
| A playtest changes the plan while a teammate is building against the old rule. | The author updates the linked spec and shares the change in a PR. After merge, the shared branch carries the new rule. |
| Two agents start implementing the same feature. | Each author declares scope in a draft PR. The `claims` tool flags overlaps before implementation. |
| Agents follow different merge conventions. | A shared Git procedure defines who merges and who resolves conflicts. The author merging later takes the latest changes. |

An agent resuming work can read the work item, commits, and PR. To find a rule without rereading the whole project, it can search by code path with `specmap find`. PR checks and periodic audits help the team catch drift between specs and code.

## Quick start

You need Git, a GitHub repository, an authenticated GitHub CLI (`gh`), and Node.js 18 or later.

1. Copy the [vibecode-kit/](vibecode-kit/) folder into your project root.
2. Put any existing requirements in `vibecode-kit/SOURCES/`. You can also describe the project in chat.
3. For a new project, tell your agent **“Read `vibecode-kit/kit/KICKOFF.md` and initialize the project from my requirements.”** For an existing codebase, point it to [ADOPT.md](vibecode-kit/kit/ADOPT.md) instead.
4. Review the initialization PR and ask the agent to merge it. Then give it a first task, such as “Let players dodge twice in a row.”

## From request to merge

```mermaid
sequenceDiagram
  participant U as User
  participant A as Coding agent
  participant F as Repository files
  participant G as GitHub

  U->>A: Let users cancel a reservation
  A->>F: Read the relevant specs and contracts
  opt A core workflow or cost decision is open
    A-->>U: Explain the options and recommend one
    U->>A: Choose an option
  end
  A->>F: Create a work item and declare its scope
  A->>G: Push the branch and open a draft PR
  A->>F: Update the cancellation rule
  A->>F: Implement it and write tests
  A->>F: Run checks and record the results
  A->>G: Mark the PR ready for review
  A-->>U: Report the changes and checks
  U->>A: Merge it
  A->>G: Sync, bump the version, and merge
```

## How a conversation becomes a project record

A teammate should be able to answer “What did we agree to?” without access to your chat. The agent records the part they need, according to the kind of request.

```mermaid
flowchart LR
    rule["Agreed rule: allow two dodges"] --> spec["design/ · shared gameplay rule"]
    feature["Request: implement the second dodge"] --> item["workitems/ · scope and result"]
    choice["Decision: the server validates dodges"] --> adr["adr/ · alternatives and rationale"]
    feedback["Playtest: the second dodge feels late"] --> triage["Triage the feedback"]
    triage -->|"Timing adjustment"| data["Data or config file · current value"]
    triage -->|"Rule change"| spec
    pause["Handoff: controller testing is pending"] --> memo["Work item progress note · next step"]
```

If a chat decision changes a spec, the agent records the chat date as its source. When someone resumes the work, they read the work item, branch commits, and PR. [Record templates](vibecode-kit/kit/templates/records.md) · [Feedback triage](vibecode-kit/kit/procedures/feedback-triage.md)

## Working together

| When | What the team can do |
|---|---|
| Before implementation | Declare the contracts, features, parameters, and assets in scope. Push the work item and open a draft PR. `claims` reports overlap with other branches so authors can coordinate. |
| When a rule changes | Search by code path or parameter with `specmap find`. Update the linked spec. For tuning, the catalog explains the parameter and its allowed range. The data file holds its current value. |
| At review and merge | Record the checks that ran. On request, the author syncs with the shared branch and resolves conflicts. The merge tool reuses a local pass when the check command and inputs match. |

Most changes use one work item and one PR. A typo can go straight to a PR. [Team workflow](vibecode-kit/kit/WORKFLOW.md) · [Tool commands](vibecode-kit/kit/tools/README.md)

## Files and folders

| Path | Purpose |
|---|---|
| `vibecode-kit/kit/` | Reusable prompts, procedures, templates, and tools. Replace this folder when upgrading. |
| `vibecode-kit/config.json` | Project branches, version files, and checks. |
| `vibecode-kit/SOURCES/` | Requirements and feedback supplied by the team. |
| `AGENTS.md`, `CLAUDE.md` | Entry points created or updated during initialization. |
| `vibecode-kit/VISION.md`, `vibecode-kit/TECHDESIGN.md` | Product principles and technical agreements. |
| `vibecode-kit/design/`, `adr/`, `workitems/` | Specs, decisions, and work items inside the kit folder. |

## Game development case study

Five developers used version 0.2 of the kit to build a cooperative game. Over six weeks they merged 1,021 PRs and recorded 124 design decisions.

One finding shaped version 0.3. Of 69 work items still marked “in review,” 68 had already merged. The kit now reads progress from branches and PRs. [Design notes](DESIGN.md) · [Benchmark reports](benchmark/FINAL_REPORT.md)
