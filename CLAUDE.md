# Claude Code Instructions

@AGENTS.md

## Model routing

Check `/model` for what the account offers. At the start of each substantial task, state the recommended model, the reason, the expected complexity and whether a higher model is needed. Ask the owner to switch; do not assume you can.

| Model | Use for |
|---|---|
| Haiku | File discovery, quick explanations, small doc edits, simple tests, summaries |
| Sonnet (default) | Features, React, TypeScript, Phaser, tests, common bugs, small or medium refactoring |
| Opus | Architecture, simulation engine design, complex debugging, cross-module refactoring, security review, high-risk decisions |
| Highest tier | Only after a demonstrated capability gap with Opus |

Escalate only for a real need. Do not retry the same failed approach.

## Context use

- Read only relevant files and keep task scope small.
- Use `/status`, `/context`, `/compact` and `/clear` as needed.
- Rely on project documents, not past conversations.
- Summarize completed work before ending a long session.
