---
name: craft-anything
description: "Study how shipped software works (executables, libraries, APK/DEX, .NET, Electron and JavaScript bundles, WebAssembly, firmware, crash dumps, packet captures, game files, live websites) with evidence-backed answers through the Craft Anything MCP tools and CLI, and drive its Study, Build, Check and Ready rebuild workflow for a site, app or game you are allowed to recreate. Use when an answer depends on a built artefact rather than its source, when the user asks to install or connect craft-anything-cli, or when craft-anything MCP tools fail to start."
metadata:
  origin: community
  upstream: https://github.com/storytold/craft-anything
  upstream-commit: 803bc7079ea25879a5472ea1188018eb50584646
  license: "MIT OR Apache-2.0 (MIT text in LICENSE-MIT)"
---

# Craft Anything

Craft Anything is an open-source reverse-engineering engine written in Rust
(early alpha). It ships a desktop app, the `craft-anything-cli` command and an
MCP server with about 320 tools. Its own parsers, disassembler and decompiler
need no other program; Deep mode can also use Ghidra.

It does two jobs:

- **Study:** answer questions about built software from evidence: what a
  binary calls, what an APK requests, how a bundle is wired, what a capture
  contains.
- **Rebuild:** run a coding agent (the user's own Claude Code by default) that
  builds a new project from a request, compares it with the original, and
  refines it.

## When to Use

- The answer depends on something built and shipped, not on source you have.
  If you have the source, read the source instead.
- The user asks to install, connect or repair `craft-anything-cli` or its MCP
  server.
- The user wants a rebuild of their own product, of something whose licence
  allows it, or a new design inspired by a target's mechanics (see Limits).

Use `reference-to-game` instead when the input is art or a brief rather than a
program, and `game-studios` for a full game production workflow.

## How It Works

### 1. Install the CLI

There is no packaged release for every platform yet. Build from source with
Rust 1.97 or newer:

```bash
git clone https://github.com/storytold/craft-anything
cd craft-anything
cargo install --path apps/craft-anything-cli
craft-anything-cli doctor
```

`doctor` checks the install, signed-in coding agents and optional engines.

### 2. Connect the MCP server

Prefer the tool's own setup. Show the plan first and apply only after the user
agrees:

```bash
craft-anything-cli setup --client claude_code --dry-run
```

To add it by hand, run `claude mcp add craft-anything -- craft-anything-cli mcp`
(the entry is also in ECC's `mcp-configs/mcp-servers.json`). Restart Claude
Code afterwards. Never run `setup --yes` on an entry whose args end in
`--all-tools`: setup rewrites it to the plain command and the full tool list is
lost. Details: [connection and recovery](references/connection-recovery.md).

### 3. Investigate with evidence

Follow [the upstream investigation method](references/investigation-method.md).
In short:

1. `core_investigation_show` first, then resume from the handoff if there is
   one.
2. Write the brief (`core_brief_write`) and plan (`core_plan_update`) before
   any analysis call.
3. Only a core toolset is listed at first: `list_toolsets`, then
   `enable_toolset` for native, Android, Apple, web or runtime tools.
4. Label each claim as observed, derived or inferred, and cite its `ev_…`
   evidence id. Record findings with `core_finding_record`; chat text is not a
   finding.
5. End every turn with `core_handoff_write`.

### 4. Rebuild (optional)

```bash
craft-anything-cli rebuild - "A snake game in Rust" --rounds 1
craft-anything-cli rebuild https://example.com "Recreate this website"
```

Projects go in `Documents/Craft Anything/<project>/`: `craft.json`,
`capture/`, `app/` (the generated project), `checks/`, `investigation.cany/`
and `inbox/`.

## Modes and safety

- **Clean room (default):** nothing inside the target is read; only tools that
  work from outside are listed, others return `details.reason: clean_room`.
  If a question needs Deep mode, tell the user and let them switch it
  (`settings_set deep_mode true` or `mcp --deep`). Do not work around it.
- **Deep mode** reads the target's bytes and lists every tool.
- Tools that run the target's code or change a connected device return
  `consent_required`. Explain what the call would do and ask; never route
  around it. Static analysis never runs the target.
- A rebuild's builder works through an approval tool. Commands set to "allow"
  run with the user's own permissions, so keep "push", "delete" and "system
  change" on ask.
- Never put secrets, cookies or personal data in notes, findings or handoffs.

## Limits

- **Ownership and licences.** Study is fine for interoperability, security
  review, debugging and learning. A rebuild must not copy another company's
  code, art, audio, levels, names, logos or trade dress, and must not
  reproduce a commercial product as a lookalike. Offer an original design that
  keeps the mechanics the user likes, as with any game or site in this
  ecosystem.
- Respect a target's terms of service and the law where the user lives
  (anti-circumvention, DRM, licence keys). Never use the tool to bypass
  licensing, extract credentials or attack a service.
- Early alpha: some agents and features are "built, not yet run live". Say so
  when a result depends on one of them.

## Anti-Patterns

- Answering from a disassembly guess without an evidence id.
- Claiming runtime behaviour from static evidence.
- Switching to Deep mode or approving `consent_required` calls on the user's
  behalf.
- Running `setup --yes` before showing the dry-run plan.
- Calling a lookalike of a commercial app "original" because it was renamed.

## Examples

- "What network hosts does this APK contact?": `core_target_open` on the APK,
  enable the Android toolset, search strings and manifest permissions, record
  each host as a finding with its evidence id, and state the search boundary.
- "Why does my Electron app crash on start?": open the `.asar`, enable the
  JavaScript toolset, trace the start-up module, and check hypotheses against
  the crash dump.
- "Recreate this website": ask whether it is theirs or licensed; if not,
  propose an original site with the same structure and features, then run
  `rebuild -` with that brief.
