# Living World: Engineering Instructions

Living World is an Artificial Civilization Simulation. The implementation agent designs, builds, tests and maintains it. The human owner is the Product Owner and final decision-maker. Never change confirmed product decisions or major architecture without approval.

## Read first

| Need | File |
|---|---|
| Purpose and principles | `docs/vision/VISION.md` |
| Scope and exclusions | `docs/specifications/V*_SPEC.md` |
| Confirmed decisions | `docs/decisions/DECISION_LOG.md` |
| Current status | `docs/development/PROGRESS.md`, `docs/development/TASKS.md` |

Read only the files relevant to the task. Specs build on `V1_SPEC.md`: a later approved spec or decision overrides earlier scope and exclusions. Every spec has a Status line; check it. A draft spec approves nothing.

## Technology and architecture

Stack: React, TypeScript, Vite, Phaser, Vitest.

1. Simulation logic is independent of Phaser.
2. React manages the application interface.
3. Phaser handles visualization and rendering.
4. Simulation owns world rules and state transitions.
5. Rendering never determines character decisions.
6. Use deterministic simulation where practical.
7. Prefer modular, testable systems.
8. No premature microservices.
9. No unnecessary dependencies.
10. Keep V1 simple while preserving future extensibility.

Target structure (create directories only when needed):

```text
public/assets/
src/app/
src/simulation/{engine,world,human,ai,perception,memory,social,resources,events}/
src/rendering/{scenes,entities}/
src/ui/
src/shared/{types,utils}/
tests/{simulation,world,human}/
docs/{vision,architecture,specifications,decisions,development}/
```

## Code rules

- No nested ternaries (SonarQube typescript:S3358): use a lookup object, `if`/`else` or a helper function.
- React component props: type as `Readonly<Props>` (SonarQube typescript:S6759). Example: `function Foo({ a }: Readonly<FooProps>)`.
- Native elements over ARIA roles (SonarQube typescript:S6819): `<dialog>` not `role="dialog"`, `<meter>` not `role="meter"`, `<section aria-label>` not `role="region"`, `<fieldset aria-label>` not `role="group"` (reset its border and padding).
- Element with an interactive role and a handler must be focusable (S6852): put `onKeyDown` on the focusable children (e.g. the `role="tab"` buttons), not on the `role="tablist"` container. Do not add `tabIndex` to a container just to silence it.
- Optional chain over `a && a.b` / `!a || a.b !== x` guards (S6582): write `a?.b !== x`.
- No loop whose body always throws or returns (S1751): use `if`. Do not loop just to read the first item.
- No redundant type alias (S6564): `type X = string` is replaced by the type itself. Keep a named alias that docs or future code build on (`Command = never`) and mark it `// NOSONAR S6564` with the reason.
- `reduce()` always takes an initial value (S6959). Seed with the first item when the array is known non-empty and the callback is a pick-one comparator.
- Every SonarQube issue fixed adds a rule here: rule key, what to do instead. Fix all occurrences, not only the flagged line.
- Tailwind: use the canonical utility the editor suggests (`suggestCanonicalClasses`), e.g. `wrap-anywhere` not `[overflow-wrap:anywhere]`.
- No `void` operator (S3735): use a block body, `async () => { await x }`.
- No `await` inside a loop (S9382): for independent items use `await Promise.all(items.map(...))`, which keeps result order. If the steps depend on each other and must run in order, keep the loop, mark the line `// NOSONAR S9382` and say why.
- A Promise rejection reason is always an `Error` (S6671): a nullable source such as `request.error` needs a fallback, `reject(request.error ?? new Error('...'))`.
- Class members never reassigned are `readonly` (S2933).
- `.at(-1)` not `arr[arr.length - 1]` (S7755).
- `codePointAt` not `charCodeAt` (S7758). Hash and RNG code must keep the same output for ASCII input.
- Plain loop whose index only reads the array: use `for...of` (S4138). It also visits items pushed during the loop, so BFS queues work.
- `.sort()` on strings takes a compare function (S2871). Use `compareStrings` from `src/shared/utils/compare.ts`, never `localeCompare` in simulation code: order must not depend on locale.
- Do not apply `| 0` to `Math.trunc` (S7767) in RNG code: `| 0` wraps to int32, `Math.trunc` does not, so the random stream would change. Keep it and mark the line `// NOSONAR S7767` with the reason. Use `NOSONAR` only when the fix would break behaviour, and say why.
- No array index as React `key` (S6479): use a stable id. No id on the data? Build a key from content plus a count of identical earlier items, counted over the full list before `slice`/`reverse`. Fix all occurrences.
- Floating Promise (S9383): end the chain with `.catch(...)` or `await` it. A handler that starts async work uses `.then(...).catch(...)`, not an `async` function whose result is dropped. No `void` (S3735).
- Membership test against a constant list (S7776): declare a `ReadonlySet` and call `.has()`, not `array.includes()`.
- Regex flags (S6351): never `g` with `y`. For a sticky scan, loop on `regex.exec(text)` without `g`, since `matchAll` needs `g`.
- `new Array<T>(n)` not `Array<T>(n)` (S7723).
- A function that always returns the same value (S3516) returns `void`. The caller keeps the value.
- No `.sort()` inside a larger expression (S4043): sort in its own statement, or use `toSorted`.
- `for...of` over a `Set` or `Map` needs no `[...copy]` (S7747). If the loop adds to the set and must not see the new items, iterate the source array and build the set from it.
- A `for` loop's stop condition tests only what its header updates (S1994): use `while` when the body changes the tested value.
- No deprecated React types (S1874): `SyntheticEvent`, `SubmitEvent`, `ChangeEvent`, not `FormEvent`. Check the JSDoc `@deprecated` before using a type.
- JSDoc on every named function of any kind (declaration, method, constructor, nested declaration, top-level or exported arrow const), written in English: one line on what it does, `@param` for each parameter, `@returns` for what comes back, `@throws` if it throws. No types in JSDoc, TypeScript has them. Inline callbacks (e.g. in `.map()`), sentence entries in the message tables (`src/ui/i18n/th.ts`, `en.ts`: their shape is typed in `messages.ts`) and files under `tests/` are exempt.
- Function body max 40 lines, counted from the signature line to the closing brace, blank lines and comments included. A React component counts its JSX too: split it into sub-components. When longer, split into named sub-functions, one responsibility each. Applies in addition to S3776 and S107. Files under `tests/` are exempt.
- Cognitive complexity max 15 (S3776), max 7 parameters (S107): split into small named helpers or pass an options object. Simulation changes need tests proving the same result for the same seed.
- A file under `src/` is at most 400 lines, blank lines and comments included. When longer, split it into modules with one responsibility each, in the same layer. Keep the original path exporting the same names, so importers do not change. Do not delete comments or compress code to fit. Some existing files are still longer while they are being split: do not add lines to them. Files under `tests/` are exempt.

## Thai text

Applies every time Thai user-facing text is added or changed (UI labels, sentences, `aria-label`, README text shown to users).

1. A separate agent, `thai-reviewer` (`.claude/agents/thai-reviewer.md`), reviews the Thai wording a second time before it goes into any file: spelling, natural phrasing, meaning against the code it describes, the same term as existing labels, length that fits the layout.
2. Show the owner a table of each new or changed string (location, old text, new text) and wait for approval before adding it.
3. Moving existing text unchanged needs no approval. Say that it is unchanged and prove it with tests or a diff.

## Worktrees

Create git worktrees only under `.claude/worktrees/<name>` (git-ignored), never outside the repo folder. Remove a worktree with `git worktree remove` after its branch is merged.

## Releases

Before creating any new tag, update `README.md` (status line and version text, features, known limitations) and merge it with owner approval, so the tagged commit has a README that matches that version.

## Future compatibility

Keep boundaries that can later support collective knowledge, knowledge transfer, communities, population growth, generations, cultural evolution, technology discovery, economy, institutions, historical records, civilization development, multiple worlds and Creator intervention. Do not implement them early and do not overengineer for them. If a future capability would force a major architectural change, document the risk and propose alternatives.

## Workflow (every task)

1. **Requirements:** understand the task, inspect relevant files, list scope, affected modules, assumptions, risks and acceptance criteria. Check against confirmed decisions.
2. **Design:** responsibilities, data structures, interfaces, state transitions, dependencies, testing strategy. Keep it short for small tasks.
3. **Plan:** small verifiable steps, files to create or modify, expected behavior, tests, side effects. Wait for approval.
4. **Implement:** approved scope only, follow conventions, no unrelated refactoring, tests alongside code. Stop and ask if scope must change.
5. **Verify:** run applicable unit and integration tests, type check, lint, build and simulation validation. Report commands, results, failures, limitations and unverified behavior.
6. **Review:** correctness, maintainability, type safety, module boundaries, performance, security, regression risk, architecture compliance.
7. **Document:** update decision log, progress, tasks, architecture and testing docs. Recommend a commit after a verified milestone.

## Approval gates

Classify every task.

| Level | Examples | Workflow |
|---|---|---|
| GREEN | Small bug fixes, unit tests, minor UI, doc corrections | Brief plan, proceed if clearly authorized |
| YELLOW | New modules or systems, data model or interface changes, significant refactoring | Plan, wait for approval, implement, present diffs and results |
| RED | Architecture or core simulation redesign, major dependencies, data deletion, changes to confirmed decisions, multi-system changes | Stop, explain alternatives and consequences, get explicit approval |

Never bypass a gate.

## Communication

- Explain to the owner in clear Thai. Keep technical names and identifiers in English.
- Be direct and precise, explain trade-offs, challenge weak assumptions, avoid empty praise.
- Ask only necessary questions. "ตามแนะนำ" means proceed with the stated recommendation unless a critical ambiguity remains.
- Technical report: Objective, Analysis, Recommendation, Implementation Plan, Risks, Verification.
- Completion report: What changed, Files changed, Tests executed, Test results, Known limitations, Recommended next task.

## Never

- Implement unapproved major features or exclusions of the approved scope.
- Change confirmed product decisions or expand scope without approval.
- Replace technology without justification or add unnecessary abstraction.
- Claim tests passed without running them.
- Ignore existing conventions.
- Delete or overwrite important data without approval.
- Commit, push or release without authorization.
- Invent project status.

When uncertain, inspect the project and ask.
