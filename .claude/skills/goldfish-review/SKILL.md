---
name: goldfish-review
description: Review a change an agent just made, with fresh-context reviewers for security, performance, readability and scalability, then verify every finding before acting on it. Use after an agent (or /orchestrate) finishes a change and before it is committed, pushed or merged, or when the user asks for a review or audit of agent-written code. Pass a base ref to review a range, and "lite" for small, low-risk diffs.
argument-hint: "[base-ref] [lite]"
---

# Goldfish review

Adapted from Google's Elephant-Goldfish Model (github.com/google/elephant-goldfish-model, Apache-2.0):
design with an elephant, review with a goldfish. Here the **elephant** is the agent that wrote the change.
It remembers the whole conversation, every trade-off it made and every reason it believes the code is
right. That memory is exactly what makes it a poor reviewer of its own work. **Goldfish** reviewers start
with none of it: they see the diff, the files around it and the task as the user stated it, and they judge
the code on what it says, not on what its author meant.

You, running this skill, are the elephant. Your job is to package the change, keep yourself out of the
reviewers' way, verify what they find, and bring the result to the human. **You never merge.**

## Rules that keep the goldfish a goldfish

1. **Give reviewers the code, not your conclusions.** The packet holds the diff, the file list, the task in
   the user's words and the gate results. It never holds your summary of the change, your reasoning, or
   claims like "this is safe because" or "I tested X". A reviewer handed your hypothesis tends to return it
   confirmed.
2. **Every reviewer is a fresh subagent.** Use the `goldfish-*` agents in `.claude/agents/`. If you cannot
   start fresh subagents, stop and say so: a review in your own context is not a goldfish review.
3. **Verify before you act.** Every finding goes to `goldfish-verifier`, which tries to refute it. Only
   CONFIRMED and PLAUSIBLE findings reach the report.
4. **Reports go to files, not chat.** Write everything under `.reviews/<id>/`, and give the human the path
   and a short summary.
5. **Review does not replace tests.** The mechanical gates run first, and their real output goes in the
   packet, failures included.
6. **The human decides.** Stop at each gate, ask one question, and wait for the answer.

## Step 1: Scope the change

- `id` = `YYYY-MM-DD-<branch>-<short-sha>`. Create `.reviews/<id>/` (git ignores it).
- Base:
  - If an argument names a ref, review `<ref>...HEAD`, plus any uncommitted changes.
  - Otherwise, if the tree has uncommitted changes, review them against `HEAD`.
  - Otherwise, review the branch against its PR target (`git merge-base HEAD origin/<target>`).
  - If there is no merge base (in this repo `v3` shares no history with `main`; it stacks on `v2`), ask
    the human for the base. Do not guess.
- Write `diff.patch`: `git diff <base>` with `--stat` first, then the full patch. For each untracked file,
  append `git diff --no-index /dev/null <file>`. Do not stage anything.
- Skip generated files in the patch (`package-lock.json`, `out/`, `.next/`), but list them in the packet,
  and say whether the lockfile changed: dependency changes are a security question.

**Lite mode** (argument `lite`, or a diff under ~40 changed lines that touches no `supabase/`, `.github/`,
auth, CSP, `next.config.*` or dependency files): run one `goldfish-lite` reviewer that covers all four
lenses, then verify as usual. Otherwise run the full review. Tell the human which mode you chose and why.

## Step 2: Mechanical gates

Run them in this order, and keep going after a failure so that every result gets recorded:

```
npm run lint
npm run typecheck
npm test
npm run build      # includes the CSP step
```

Record each command's pass or fail and, for a failure, its last ~30 lines. A failing gate is a 🔴 Blocker
in the report whatever the reviewers say.

## Step 3: Write the packet

Write `.reviews/<id>/packet.md` from this template, and nothing else:

```markdown
# Review packet <id>

## Task, as the user stated it
<the user's words, verbatim, plus any acceptance criteria they gave. If the change came from /orchestrate,
the GOAL and DONE WHEN lines of the spec. Not your summary.>

## Scope
- Base: <ref>   Head: <sha or "working tree">
- Diff: .reviews/<id>/diff.patch
- Changed files: <list, with +/- counts>
- Generated or lock files changed: <list or "none">

## Gate results
<command: pass/fail, plus the failure output>

## Project rules reviewers must read
- CLAUDE.md and AGENTS.md (this repo uses a Next.js with breaking changes; docs are in node_modules/next/dist/docs/)
- .claude/skills/portfolio-motion/SKILL.md, when the diff touches src/components, src/lib/animation or globals.css
```

## Step 4: Goldfish swarm (one message, in parallel)

Launch these at once with the Agent tool, each with the same short prompt: *"Review the change described in
`.reviews/<id>/packet.md`. Read the packet, the patch, and whatever surrounding code you need. Return your
report in the format your instructions give."* Add nothing about the change itself.

| Agent | Sees | Looks for |
|---|---|---|
| `goldfish-security` | packet + code | exploitable or data-exposing flaws |
| `goldfish-performance` | packet + code | measurable cost on hot paths, bundles, network |
| `goldfish-readability` | packet + code + project rules | code the next reader will misread or fight |
| `goldfish-scalability` | packet + code | what breaks as content, traffic or team grows |
| `goldfish-comprehension` | **the patch only**, no task statement | what the code appears to do, cold |

The comprehension reviewer is the EGM self-containment test: it gets no task statement, so the code has to
explain itself. Its prompt is: *"Read `.reviews/<id>/diff.patch` and the files it touches. Do not read
`packet.md`."*

Save each report as `.reviews/<id>/<lens>.md`.

**Comprehension check (you do this).** Compare the comprehension report with the task statement. Each place
where the goldfish describes the code doing something other than the task asked, or says it could not tell,
becomes a finding: lens `readability` if the code is right but unclear, lens `correctness` if the code
really does something else.

## Step 5: Verify

Send every finding (all lenses, plus the comprehension findings) to **one** `goldfish-verifier`. Give it each
finding's id, file:line, claim and failure scenario, and point it at the patch. Do not include the reviewer's
wider reasoning. It returns CONFIRMED, PLAUSIBLE or REFUTED for each, with evidence, and may change a
severity. Drop REFUTED findings, and list them at the end of the report so nobody re-raises them. Save the
output as `.reviews/<id>/verification.md`.

## Step 6: Consolidate

Write `.reviews/<id>/report.md`:

```markdown
# Review <id>
Mode: full | lite   Base: <ref>   Verdict: BLOCKED | CHANGES REQUESTED | READY FOR HUMAN REVIEW

## Gates
| Command | Result |

## Findings
### 🔴 Blocker: must be fixed before merge
### 🟡 Major: should be fixed in this change
### 🟢 Nit: optional; at most 5, the rest dropped

Each finding: `ID [lens] file:line: claim`, then the failure scenario, the suggested fix, and the
verifier's verdict.

## Traceability
| Finding | Lens | Verdict | Resolution |    ← Resolution filled in at step 8

## Checked and clean
<per lens, what the reviewers examined and found no problem with>

## Refuted
<id: claim, plus why the verifier refuted it>
```

Severity:
- 🔴 **Blocker:** a failing gate, an exploitable security flaw, data loss or exposure, a crash or broken core
  flow, or a migration that cannot run against production.
- 🟡 **Major:** a real bug in a less central path, a measurable performance regression on a hot path, a
  convention break that will spread, or a scaling cliff that is reachable on the current roadmap.
- 🟢 **Nit:** everything else worth saying. Nits never block.

Verdict: any 🔴 → BLOCKED; any 🟡 → CHANGES REQUESTED; otherwise READY FOR HUMAN REVIEW. Even then, a human
still approves the merge.

## Step 7: Gate (stop here)

Tell the human, in at most 8 lines: the verdict, the count per severity, the one-line titles of the 🔴 and 🟡
findings, and the path to `report.md`. Then ask one question:

> Resolve the findings with me, fix them yourself, or stop here?

Wait for the answer.

## Step 8: Resolve (only if the human says so)

For each confirmed finding, choose one, and write it in the Traceability table:

- **PROPOSE FIX:** the smallest change that removes the failure scenario.
- **CONTEST:** you think the finding is wrong. Give code evidence the verifier did not consider. Never
  contest a finding just because you wrote the code that way on purpose.
- **ESCALATE:** a trade-off the human has to decide (product, cost, scope).
- **DECLINE:** nits only, with a one-line reason.

Show the table, and wait for approval before you edit anything. Apply only the approved fixes, then rerun
the Step 2 gates.

## Step 9: One re-audit

Write the fix diff to `.reviews/<id>/fix.patch`. Send it to the lenses that had findings (or to
`goldfish-lite`, if there were only one or two), each as a new fresh agent, with the original findings
listed as "claimed fixed". They check that each fix works and adds no new problem. **One re-audit at most.**
Anything still open after it goes to the human as is: don't keep looping.

Update `report.md` and finish with: the verdict, what changed, the gate results, and what is left for the
human. Do not commit, push or merge unless the human asks.

## Cost

A full review starts 6 agents (5 reviewers and 1 verifier), plus up to 4 for the re-audit; lite mode starts
2. Use lite mode for small diffs, and skip review for trivial ones (a copy change, a version bump) unless
the human asks for it.
