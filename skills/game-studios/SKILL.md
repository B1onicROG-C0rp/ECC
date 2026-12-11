---
name: game-studios
description: "Install and drive Claude Code Game Studios (CCGS) in a game project: 78 studio skills (/start, /brainstorm, /prototype, /dev-story, /playtest-report, /release-checklist ...) and 49 role agents (creative director, game designer, gameplay programmer, QA, audio, release) for Web/Three.js, Godot, Unity and Unreal. Use when starting or structuring a video game project, when the user asks for game-studio skills, GDDs, sprints, playtests or a game release pipeline, or when a project already has .claude/ccgs-source.json."
metadata:
  origin: community
  upstream: https://github.com/Donchitos/Claude-Code-Game-Studios
  license: MIT
---

# Game Studios

Claude Code Game Studios (CCGS) turns a project into an indie studio: design
documents, architecture decisions, epics and stories, sprints, reviews, QA,
playtests and release gates, each owned by a specialised agent. ECC installs it
per project from a reviewed, pinned upstream commit.

## When to Use

- The user starts a video game, or wants structure (GDD, sprints, QA) on an
  existing one.
- The user asks for "game studio" skills, a game designer / level designer /
  gameplay programmer agent, or any command listed in
  [references/catalog.md](references/catalog.md).
- The project already contains `.claude/ccgs-source.json`: CCGS is installed,
  so use its commands directly instead of reinstalling.

## How It Works

1. **Preview.** From the game project root, run the installer in dry-run mode
   and show the user the counts and any notes:

   ```bash
   ECC_ROOT="${CLAUDE_PLUGIN_ROOT:-${CLAUDE_CONFIG_DIR:-$HOME/.claude}}"
   [ -f "$ECC_ROOT/scripts/game-studios-install.js" ] || { echo "ECC installer not found (set CLAUDE_PLUGIN_ROOT to an ECC checkout)" >&2; exit 1; }
   node "$ECC_ROOT/scripts/game-studios-install.js" --target . --dry-run
   ```

   With no `--source`, the installer fetches exactly the pinned commit over git
   and verifies the fetched SHA.

2. **Install** after the user agrees (drop `--dry-run`). The installer:
   - copies `.claude/` (skills, agents, rules, hooks, scripts, docs),
     `design/`, `docs/`, `production/`, `studio-tests/`, `CLAUDE.md`,
     `project.yaml`, `.gitattributes` and `.worktreeinclude`;
   - never touches a file the project already has: an existing `CLAUDE.md` or
     `.claude/settings.json` gets the upstream version beside it
     (`CLAUDE.ccgs.md`, `.claude/settings.ccgs.json`) and every other
     differing file is reported as a conflict (`--force` overwrites those);
   - appends missing CCGS lines to `.gitignore`, skips agent memory and local
     settings, and records the source, commit and license in
     `.claude/ccgs-source.json`.

3. **Wire up side copies.** If `CLAUDE.ccgs.md` was written, ask before adding
   `@CLAUDE.ccgs.md` to the project's `CLAUDE.md`. If
   `.claude/settings.ccgs.json` was written, merge its `hooks` and
   `permissions` into `.claude/settings.json` only with the user's approval:
   CCGS hooks run on every Read, Write, Edit and Bash call.

4. **Configure.** CCGS reads skills and hooks at session start, so the user
   opens a new Claude Code session in the project and runs `/start`. For a
   known stack, set it directly:

   ```bash
   bash .claude/scripts/config-set.sh engine.name=Web
   bash .claude/scripts/config-set.sh engine.code_root=src
   ```

   and add `@docs/engine-reference/<engine>/VERSION.md` under the
   `ENGINE-REFERENCE-IMPORT` comment in `CLAUDE.md` (or run `/setup-engine`).

5. **Work through the studio.** Typical path: `/start` → `/brainstorm` →
   `/map-systems` → `/design-system` → `/create-architecture` →
   `/create-epics` → `/create-stories` → `/dev-story` → `/code-review` →
   `/playtest-report` → `/release-checklist`. `/help` and `/next-step` say
   what to do next from the project's actual state.

### Security notes

The pinned commit was reviewed before it was added: hooks and scripts make no
network calls except an optional GitHub release check
(`/project-settings --local updates.check=false` turns it off), and the
shipped settings deny `rm -rf`, force pushes, `git reset --hard` and `.env`
reads. Review the upstream diff before bumping `CCGS_PINNED_COMMIT` in
`scripts/lib/game-studios.js`, and treat CCGS skill text like any other
third-party instructions.

### Upstream variants

- `Donchitos/Claude-Code-Game-Studios`: the original, installed here.
- `mgrillo75/claude-code-game-studios`: an older fork (72 skills, all
  included upstream); its "CCGS Skill Testing Framework" became
  `studio-tests/`, which the installer copies.
- `pixel-cellar/Claude-Code-Game-Studios`: a Simplified Chinese translation of
  37 older skills. Not installed, because its names collide with the English
  skills; pass `--source <checkout>` to install a variant deliberately.

## Anti-Patterns

- Copying single CCGS skills into `skills/` or `~/.claude/skills/`: 73 of the
  78 call CCGS scripts, hooks and templates through project-relative paths
  (`.claude/scripts/*.sh`, `project.yaml`) and break when moved alone.
- Installing it in non-game projects, or reinstalling over a project that
  already has `.claude/ccgs-source.json` instead of using its commands.
- Running with `--force` before reading the conflict list.
- Bumping the pinned commit, or installing a fork with `--source`, without
  reviewing its hooks and scripts first.

## Examples

Install into the current game project after a preview:

```bash
node "$ECC_ROOT/scripts/game-studios-install.js" --target . --dry-run
node "$ECC_ROOT/scripts/game-studios-install.js" --target .
```

Install from a local checkout (offline, or a reviewed fork):

```bash
node scripts/game-studios-install.js --source ../Claude-Code-Game-Studios --target ../my-game
```

Machine-readable plan for an agent to inspect:

```bash
node scripts/game-studios-install.js --target . --dry-run --json
```

After installing into a Three.js runner, a session might go: `/start` (pick
the Web engine and a light rigor), `/quick-design` for a new obstacle type,
`/dev-story` to implement it, `/balance-check` on speed and gap tuning, then
`/playtest-report` and `/release-checklist` before building the APK.
