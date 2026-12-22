# Handoff (2026-12-23)

All sessions were stopped by owner order. Nothing below is running. Verify the state of each worktree, branch and PR before resuming anything.

## A. T-053 i18n (PR #118)

- **State:** PR #118 (branch `feat/t-053-4-i18n`) is OPEN, not merged. Worktree `.claude/worktrees/t-053-2` has an uncommitted merge of `origin/main` (04ea0e8) in progress. The `src/ui/time.ts` conflict is resolved in the file but not yet `git add`ed. Reported by that session, not re-run: typecheck, lint and build pass; `tests/ui` + `tests/app` 235/235; full `npm test` not run. Modified `tests/ui/__snapshots__` files are reported as line-ending noise. Untracked `.claude/agents/thai-reviewer.md` belongs to the later wording PR, not #118.
- **Next step:**
  1. `git add src/ui/time.ts`, commit the merge, push.
  2. Wait for CI.
  3. Merge #118. The owner had already said to merge it, per that session's note.
- **Wording PR (owner approved, merge not yet asked):** change these strings in `th.ts`:
  - `newGame.intro` to "เลือกความยากแล้วกดเริ่ม หรือปรับค่าอื่นเพิ่มก็ได้"
  - "จำนวนกลุ่มพุ่มไม้อาหาร" to "จำนวนกลุ่มพุ่มอาหาร"
  - `cause.hunger` "อดอาหาร" to "ขาดอาหาร"
  - "เข้าพักที่พัก" to "เข้าที่พัก" (6 lines)
  - Also add the agent file and an `AGENTS.md` "Thai text" step 1 that names the `thai-reviewer` agent for the second review.
  - Local branch `fix/t-053-thai-wording` exists and is empty. Update it after #118 merges.
- **Then step 5:** language switch in `GameMenu` and `NewGameDialog`:
  - localStorage key `living-world:locale` (with try/catch)
  - `<html lang>`
  - provider above `App`
  - `lang` attribute per button
  - docs
  - Approved strings: group label "ภาษา" / "Language"; buttons "ไทย" and "English".

## B. T-046 (R4)

- **State:** R3 complete. PR #117 merged. R4 (`max-lines-per-function` to error) plan NOT approved. No code changed.
- **Worktree:** `r4` (branch `chore/r4-max-lines-error`) is clean, `npm ci` done.
- **Next step:** owner approves or rejects the R4 plan first.

## C. Trait drift step 4 (balance)

- **State:** Steps 1-3 merged (PR #113). Worktree `trait-drift-balance` has only one new file, `tests/balance/traitDrift.balance.ts`, uncommitted. Reported: typecheck, lint and smoke run passed.
- Round 1 (gain 1, maxShift 0.2, dailyReturn 0.1) stopped part way: normal off 20/20, normal on 8/20, hard 0. Not analysed. Runs are deterministic, so rerun.
- Cost: about 2.8 min per run, 80 runs per full round, 10 in parallel.
- **Next step:**
  1. Finish round 1.
  2. Merge the parts with `BALANCE_FROM`.
  3. Compare with the gate in `docs/architecture/V2_TRAIT_DRIFT.md`.
  4. Tune in at most 3 rounds. Changing the rule table needs new approval.
  5. Update `V2_TRAIT_DRIFT`, `PROGRESS`, `TASKS`. `TASKS` T-055 still says "PR open" though #113 is merged.
- Resume only when the owner asks. Show results before any commit or push (step 4 plan approval).

## D. water-first (branch `fix/find-water-early`, D-073)

- **State:** Unfinished merge with conflicts in `docs/decisions/DECISION_LOG.md`, `docs/development/PROGRESS.md`, `docs/development/TASKS.md` and `src/simulation/engine/config.ts`. Staged and unstaged changes also present. No session reported it. Origin unknown.
- **Next step:** ask the owner before touching it.

## E. docs-progress-world-status

- **State:** Worktree `docs-progress-world-status` (branch far behind main) has one uncommitted line in `PROGRESS.md` (World Status redesign, PR #81 entry).
- **Next step:** owner decides keep or drop.

## F. Leftover worktree folders and main checkout

- **State:** Folders under `.claude/worktrees` (for example `r3-7`, `r3-9b`, `r3-10`, `trait-drift-visibility`) may remain after a failed `git worktree remove`. The main checkout is behind `origin/main`.
- **Next step:**
  1. Do not delete any folder without owner approval.
  2. Run `git pull` on the main checkout.
