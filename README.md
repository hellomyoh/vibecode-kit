# VibeCode Kit

[한국어 README](README.ko.md)

A spec-driven development kit for vibe coding with Claude Code, Codex, or Cursor Agent. When a plan changes in chat, the agent updates the spec in Git. Teammates can review the new rule and its implementation in the same pull request (PR).

## Quick start

You need Git, a GitHub repository, an authenticated GitHub CLI (`gh`), and Node.js 18 or later.

1. Copy the [vibecode-kit/](vibecode-kit/) folder into your project root.
2. Put any existing requirements in `vibecode-kit/SOURCES/`. You can also describe the project in chat.
3. For a new project, tell your agent **“Read `vibecode-kit/kit/KICKOFF.md` and initialize the project from my requirements.”** For an existing codebase, point it to [ADOPT.md](vibecode-kit/kit/ADOPT.md) instead.
4. Review the initialization PR and ask the agent to merge it. Then give it a first task, such as “Let players dodge twice in a row.”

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
