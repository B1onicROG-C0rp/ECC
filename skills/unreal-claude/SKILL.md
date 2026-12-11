---
name: unreal-claude
description: "Set up and drive UnrealClaude, an Unreal Engine 5.7 editor plugin that embeds Claude Code in the editor, and its UE5 MCP bridge that lets Claude Code spawn actors, edit Blueprints and Animation Blueprint state machines, query assets, materials and Enhanced Input, and capture the viewport. Use when the user works on an Unreal Engine project and wants Claude to act in the editor, asks to install UnrealClaude or the unrealclaude MCP bridge, or an `unreal_*` MCP tool reports NOT CONNECTED."
metadata:
  origin: community
  upstream: https://github.com/Natfii/UnrealClaude
  upstream-commit: 1f978379f0ff9d3af2b3e4032131cc003fa04dcb
  bridge: https://github.com/Natfii/unrealclaude-mcp-bridge
  bridge-commit: e7c96c617143f43070d47e41d3783a449d2519a4
  license: "Plugin: MIT. Bridge: MIT with attribution and disclosure requirements"
---

# UnrealClaude

UnrealClaude has two parts:

- **The editor plugin** (C++, Unreal Engine 5.7). It adds a Claude panel to the
  editor and starts an HTTP server on port 3000 that exposes editor operations.
- **The UE5 MCP bridge** (Node.js 18+, stdio). It turns that HTTP API into MCP
  tools (`unreal_status`, actor, level, asset, Blueprint, Animation Blueprint,
  character, material, Enhanced Input and viewport tools, plus
  `unreal_get_ue_context` for UE 5.7 API notes). The plugin ships the bridge as
  the git submodule `Resources/mcp-bridge`.

It is a workflow accelerator for editor chores, not a text-to-game generator:
it does not make meshes, textures or animations.

## When to Use

- The user has an Unreal Engine 5.7 project and wants Claude to edit the level,
  Blueprints, state machines, input mappings or materials.
- The user asks to install UnrealClaude or its MCP bridge, or to connect Claude
  Code to a running Unreal Editor.
- An `unreal_*` tool answers NOT CONNECTED or times out.

Do not use it for Web/Three.js, Godot or Unity projects. For those, use
`game-studios` (studio workflow) or `reference-to-game` (game from a reference).

## How It Works

### 1. Build and install the plugin

No prebuilt binaries exist. The user needs Unreal Engine 5.7 and its build
tools on their own machine; a cloud container cannot build or run the editor.

```bash
git clone --recurse-submodules https://github.com/Natfii/UnrealClaude.git
# Windows
Engine\Build\BatchFiles\RunUAT.bat BuildPlugin -Plugin="C:\src\UnrealClaude\UnrealClaude\UnrealClaude.uplugin" -Package="C:\build\UnrealClaude" -TargetPlatforms=Win64
# Linux (use -TargetPlatforms=Mac on macOS)
Engine/Build/BatchFiles/RunUAT.sh BuildPlugin -Plugin="$HOME/src/UnrealClaude/UnrealClaude/UnrealClaude.uplugin" -Package="$HOME/build/UnrealClaude" -TargetPlatforms=Linux
```

Copy the build output to `YourProject/Plugins/UnrealClaude/` (recommended) or
to the engine's `Engine/Plugins/Marketplace/UnrealClaude/`. Then install the
bridge dependencies and launch the editor:

```bash
cd YourProject/Plugins/UnrealClaude/Resources/mcp-bridge
npm install
```

### 2. Connect Claude Code to the editor

Register the bridge as a stdio MCP server with an absolute path:

```bash
claude mcp add unreal \
  --env UNREAL_MCP_URL=http://127.0.0.1:3000 \
  -- node /abs/path/YourProject/Plugins/UnrealClaude/Resources/mcp-bridge/index.js
```

ECC's `mcp-configs/mcp-servers.json` has the same entry under `unreal`.
Restart Claude Code, then call `unreal_status`: it must report a connection
before you use any other tool.

Bridge settings (environment variables):

| Variable | Default | Use |
|---|---|---|
| `UNREAL_MCP_URL` | `http://localhost:3000` | Plugin HTTP endpoint |
| `MCP_REQUEST_TIMEOUT_MS` | `30000` | Request timeout |
| `INJECT_CONTEXT` | `false` | Append UE 5.7 context to tool results |
| `DEBUG` | unset | Bridge debug logging |

### 3. Work in the editor

- Read before writing: list actors, assets or Blueprint graphs first, then make
  the smallest change, then read again to confirm it.
- Query `unreal_get_ue_context` (animation, blueprint, slate, actor, assets,
  replication) before you write UE 5.7 API calls from memory.
- Use the async task tools for long operations instead of raising timeouts.
- Ask the user to save and to check the result in the editor. A capture from
  the viewport tool is evidence; a successful tool call is not.

## Security notes

- **The plugin's HTTP server has no authentication.** Anyone who can reach port
  3000 can drive the editor. Keep it on the local machine: check the listening
  address (`ss -ltnp | grep 3000`, `netstat -an | findstr 3000`), block the
  port in the firewall, and if it listens on all interfaces, set
  `DefaultBindAddress=127.0.0.1` under `[HTTPServer.Listeners]` in the
  project's `Config/DefaultEngine.ini`. Point `UNREAL_MCP_URL` at
  `127.0.0.1`, never at a remote host.
- **Script tools stay hidden.** The bridge hides `execute_script`,
  `run_console_command`, `cleanup_scripts` and `get_script_history` from the
  model (`HIDDEN_TOOL_NAMES` in `tool-router.js`). `run_console_command` can
  reach Python, so un-hiding it allows arbitrary code execution. Do not un-hide
  them unless the user asks, and never enable auto-approval of scripts for them.
  Every script still goes through the editor's permission dialog: tell the user
  what a script does before they approve it.
- Pin the plugin and the bridge to the commits in this skill's metadata, or
  review the diff before you update.

## Attribution

The bridge licence (MIT with Attribution) requires credit and disclosure in any
project that uses it or builds on it. Add this to the project's README or
credits:

> Uses UE5 MCP Server by Natali Caggiano (Natfii),
> <https://github.com/Natfii/unrealclaude-mcp-bridge>

If you build another MCP server or AI integration from the bridge's code, say
so in that project's documentation.

## Anti-Patterns

- Calling editor tools before `unreal_status` reports a connection.
- Exposing port 3000 to a LAN, a VPN or the internet, or tunnelling it.
- Un-hiding the script tools to save time on a structured-tool task.
- Writing large Blueprint graphs in one call without reading the result back.
- Telling the user it works from a cloud session: the editor runs only on their
  machine.

## Examples

- "Install UnrealClaude in `D:\Games\MyShooter`": check UE 5.7, build with
  RunUAT, copy to `Plugins/UnrealClaude`, `npm install` in the bridge, run
  `claude mcp add unreal ...`, restart, then `unreal_status`.
- "Add a sprint input to BP_Player": list the Enhanced Input actions and
  mapping contexts, create `IA_Sprint`, map it, add the Blueprint logic, then
  read the graph back and ask the user to test in Play In Editor.
- "The unreal tools say NOT CONNECTED": confirm the editor is open with the
  plugin enabled, `npm install` ran in `Resources/mcp-bridge`, the
  `index.js` path is absolute, and `UNREAL_MCP_URL` responds at `/mcp/status`.
