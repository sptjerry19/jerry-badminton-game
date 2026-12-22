# Adoption Plan

> **Generated**: 2026-12-19
> **Project phase**: Production by file count (10+ source files); `project.stage` is not set
> **Engine**: Web (Vite 8.4.4, TypeScript, three.js)
> **Template version**: v1.0+

The game was copied from `D:\jerry\game_cau_long\badminton` (branch `badminton-v1`, commit
`bf1e1db`) with its history. The original folder was not changed. Work now happens here.

---

## Step 1: Fix Blocking Gaps

None.

## Step 2: Fix High-Priority Gaps

- [x] Engine recorded in `project.yaml`, `CLAUDE.md` and technical preferences
- [x] `design/game-brief.md` written from the design spec. Read it once and correct the
      lines marked *(guessed)*

## Step 3: Bootstrap Infrastructure

Not on the minimal path: the brief's build order is the plan.

**Next:** resume the existing plan `docs/superpowers/plans/2026-12-19-badminton-v1.md` at
**Task 7**. Its ledger is `.superpowers/sdd/2026-12-19-badminton-v1/progress.md`; read the
carry-forwards at its end first. The plan already holds tasks and tests, so do not also run
`/create-stories` for the same work.

## Step 4: Medium-Priority Gaps

- [ ] No game-state hook (`window.game`): the studio's scripted play checks and replays are
      NOT ASSESSED. Add it with `/setup-engine web` if you want them.

## Step 5: Optional Improvements

- [ ] The built page loads only from a web server, so the from-disk screenshot check is
      NOT ASSESSED. Use `npm run dev` or `npx vite preview`.
- [ ] The design spec is still marked as awaiting approval.
- [ ] `npm run sync-models` reads Blender exports from `D:/jerry/game_cau_long` (override with
      `MODELS_SRC`). The Blender scripts stay there, outside this repository.
- [ ] The plan and spec still name the old folder in places.

---

## Checked at adoption

- Vitest: 124 of 124 passed
- Build (with type check): passed
- Served build: court, player, net and shuttle render, no console errors
  (`production/qa/evidence/setup-engine-web/02-served.png`)

## Re-run

Run `/adopt` again to re-check.
