# Claude Code Instructions

@AGENTS.md

## Model routing

Check `/model` for what the account offers. At the start of each substantial task, state the recommended model, the reason, the expected complexity and whether a higher model is needed. Do not switch the main session model yourself: ask the owner. Running a task as a subagent with its own model (see Auto delegation) is allowed.

| Model | Use for |
|---|---|
| Haiku | File discovery, quick explanations, small doc edits, simple tests, summaries |
| Sonnet (default) | Features, React, TypeScript, Phaser, tests, common bugs, small or medium refactoring |
| Opus | Architecture, simulation engine design, complex debugging, cross-module refactoring, security review, high-risk decisions |
| Highest tier | Only after a demonstrated capability gap with Opus |

Escalate only for a real need. Do not retry the same failed approach.

## Auto delegation

The owner authorizes calling subagents without being asked, for tasks that are not small. A small task (typo, one-line fix, quick answer) stays in the main session. A subagent starts with no context, so give it the full task and the approval level.

| Need | Agent |
|---|---|
| Find files, map code, summarize | `Explore`, or `caveman:cavecrew-investigator` if the caveman plugin is installed (haiku-tier work) |
| Self-contained feature, bug, refactor, tests that need a clean context | `feature-dev` (sonnet). The main session is already sonnet: do other coding there |
| Screens, components, flows, accessibility | `ux-ui-designer` (sonnet) |
| Architecture, engine design, hard debugging | `simulation-architect` (opus) |
| Review a diff | `caveman:cavecrew-reviewer` if the caveman plugin is installed, otherwise `/code-review` |

- A reviewer prompt must say: also check the "Code rules" section of `AGENTS.md` (JSDoc, function length, complexity, SonarQube rules). Reviewers may skip these by default.
- `ux-ui-designer` needs the Playwright MCP tools set up on the machine. Without them it cannot take screenshots: say so in the report.
- Approval gates in `AGENTS.md` still apply. The main session asks the owner for YELLOW and RED approval before it delegates implementation. Subagents cannot ask the owner.
- Subagents never commit, push or delete data.
- Project agent files live in `.claude/agents/`. Each of those tells the agent to read `AGENTS.md` first. Built-in and plugin agents do not: put that instruction in the prompt.

## Context use

- Read only relevant files and keep task scope small.
- Use `/status`, `/context`, `/compact` and `/clear` as needed.
- Rely on project documents, not past conversations.
- Summarize completed work before ending a long session.
