'use strict';

/**
 * Claude Code Game Studios (CCGS) project installer logic.
 *
 * CCGS (MIT, https://github.com/Donchitos/Claude-Code-Game-Studios) is a
 * project template: its skills call `.claude/scripts/*.sh` and read
 * `project.yaml` relative to the project root, so it is installed into a game
 * project rather than shipped as loose ECC skills. This module plans and
 * applies that install without overwriting anything the project already owns.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const CCGS_REPO_URL = 'https://github.com/Donchitos/Claude-Code-Game-Studios';
// Pinned upstream commit (framework 1.3.0). Bump deliberately after review.
const CCGS_PINNED_COMMIT = 'abc0de79d6ceb0b5d7aa693945849b3937afbe6a';

const INSTALL_DIRS = ['.claude', 'design', 'docs', 'production', 'studio-tests'];
const INSTALL_FILES = ['CLAUDE.md', 'project.yaml', '.gitattributes', '.worktreeinclude'];
// Root files that are kept as a side copy when the project already has one.
const REDIRECTS = {
  'CLAUDE.md': 'CLAUDE.ccgs.md',
  [path.join('.claude', 'settings.json')]: path.join('.claude', 'settings.ccgs.json'),
};
const EXCLUDED = new Set([
  path.join('.claude', 'agent-memory'),
  path.join('.claude', 'worktrees'),
  path.join('.claude', 'settings.local.json'),
]);
const PROVENANCE_FILE = path.join('.claude', 'ccgs-source.json');

function isCcgsSource(root) {
  return fs.existsSync(path.join(root, '.claude', 'skills'))
    && fs.existsSync(path.join(root, '.claude', 'agents'))
    && fs.existsSync(path.join(root, 'project.yaml'));
}

function listFiles(root, rel) {
  const abs = path.join(root, rel);
  if (EXCLUDED.has(rel) || !fs.existsSync(abs)) return [];
  const stat = fs.lstatSync(abs);
  if (stat.isSymbolicLink()) return [];
  if (stat.isFile()) return [rel];
  if (!stat.isDirectory()) return [];
  return fs.readdirSync(abs).sort().flatMap((name) => listFiles(root, path.join(rel, name)));
}

function sameContent(a, b) {
  const sa = fs.statSync(a);
  const sb = fs.statSync(b);
  return sa.size === sb.size && fs.readFileSync(a).equals(fs.readFileSync(b));
}

/**
 * Build the list of actions for installing CCGS from sourceRoot into targetRoot.
 * Actions: copy (new file), same (identical, nothing to do), redirect (kept as a
 * side copy), conflict (differs, left untouched), overwrite (differs, --force).
 */
function planInstall(sourceRoot, targetRoot, options = {}) {
  const force = Boolean(options.force);
  const rels = [...INSTALL_DIRS, ...INSTALL_FILES].flatMap((rel) => listFiles(sourceRoot, rel));
  const actions = [];
  for (const rel of rels) {
    const from = path.join(sourceRoot, rel);
    const to = path.join(targetRoot, rel);
    if (!fs.existsSync(to)) { actions.push({ op: 'copy', rel, from, to }); continue; }
    if (sameContent(from, to)) { actions.push({ op: 'same', rel, from, to }); continue; }
    if (REDIRECTS[rel]) {
      actions.push({ op: 'redirect', rel, from, to: path.join(targetRoot, REDIRECTS[rel]) });
    } else if (force) {
      actions.push({ op: 'overwrite', rel, from, to });
    } else {
      actions.push({ op: 'conflict', rel, from, to });
    }
  }
  return actions;
}

function summarize(actions) {
  const counts = { copy: 0, same: 0, redirect: 0, conflict: 0, overwrite: 0 };
  for (const a of actions) counts[a.op] += 1;
  return counts;
}

/** Append upstream .gitignore lines the project does not have yet. */
function mergeGitignore(existing, upstream) {
  const have = new Set(existing.split(/\r?\n/).map((l) => l.trim()));
  const missing = upstream.split(/\r?\n/)
    .filter((l) => l.trim() && !l.trim().startsWith('#') && !have.has(l.trim()));
  if (!missing.length) return existing;
  const sep = existing && !existing.endsWith('\n') ? '\n' : '';
  return `${existing}${sep}\n# === Claude Code Game Studios ===\n${missing.join('\n')}\n`;
}

function applyPlan(actions, sourceRoot, targetRoot, meta = {}) {
  for (const a of actions) {
    if (a.op === 'same' || a.op === 'conflict') continue;
    fs.mkdirSync(path.dirname(a.to), { recursive: true });
    fs.copyFileSync(a.from, a.to);
    if (a.rel.endsWith('.sh')) fs.chmodSync(a.to, 0o755);
  }
  const upstreamIgnore = path.join(sourceRoot, '.gitignore');
  if (fs.existsSync(upstreamIgnore)) {
    const target = path.join(targetRoot, '.gitignore');
    const existing = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
    const merged = mergeGitignore(existing, fs.readFileSync(upstreamIgnore, 'utf8'));
    if (merged !== existing) fs.writeFileSync(target, merged);
  }
  const provenance = {
    source: CCGS_REPO_URL,
    commit: meta.commit || null,
    license: 'MIT',
    installed_at: new Date().toISOString(),
    installer: 'ECC skills/game-studios',
  };
  fs.mkdirSync(path.join(targetRoot, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(targetRoot, PROVENANCE_FILE), `${JSON.stringify(provenance, null, 2)}\n`);
  return provenance;
}

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

/** Fetch exactly one upstream commit into a fresh temporary directory. */
function fetchSource(commit = CCGS_PINNED_COMMIT, url = CCGS_REPO_URL) {
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error(`commit must be a full 40-hex SHA, got "${commit}"`);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccgs-'));
  git(['init', '-q'], dir);
  git(['fetch', '-q', '--depth', '1', url, commit], dir);
  git(['-c', 'advice.detachedHead=false', 'checkout', '-q', 'FETCH_HEAD'], dir);
  const head = git(['rev-parse', 'HEAD'], dir);
  if (head !== commit) throw new Error(`fetched ${head}, expected ${commit}`);
  return dir;
}

module.exports = {
  CCGS_REPO_URL,
  CCGS_PINNED_COMMIT,
  PROVENANCE_FILE,
  isCcgsSource,
  planInstall,
  summarize,
  mergeGitignore,
  applyPlan,
  fetchSource,
};
