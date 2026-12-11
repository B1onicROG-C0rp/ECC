/**
 * Tests for scripts/lib/game-studios.js and scripts/game-studios-install.js
 *
 * Run with: node tests/lib/game-studios.test.js
 */

const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');

const lib = require('../../scripts/lib/game-studios');
const { parseArgs } = require('../../scripts/game-studios-install');

const CLI = path.join(__dirname, '..', '..', 'scripts', 'game-studios-install.js');

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    return true;
  } catch (err) {
    console.log(`  ✗ ${name}`);
    console.log(`    Error: ${err.message}`);
    return false;
  }
}

function write(root, rel, content) {
  const p = path.join(root, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, content);
}

function makeSource() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ccgs-src-'));
  write(root, '.claude/skills/start/SKILL.md', '---\nname: start\n---\n');
  write(root, '.claude/agents/game-designer.md', '---\nname: game-designer\n---\n');
  write(root, '.claude/hooks/session-start.sh', '#!/usr/bin/env bash\nexit 0\n');
  write(root, '.claude/settings.json', '{"upstream":true}\n');
  write(root, '.claude/agent-memory/lead/notes.md', 'private\n');
  write(root, '.claude/settings.local.json', '{}\n');
  write(root, 'docs/engine-reference/web/VERSION.md', 'web\n');
  write(root, 'design/README.md', 'design\n');
  write(root, 'CLAUDE.md', '# Studio\n');
  write(root, 'project.yaml', 'schema_version: 1\n');
  write(root, '.gitignore', '# comment\nproject.local.yaml\n.claude/agent-memory/\n');
  write(root, 'README.md', 'not installed\n');
  return root;
}

function makeTarget() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'ccgs-dst-'));
}

function cleanup(...dirs) {
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
}

function runTests() {
  console.log('\n=== Testing game-studios.js ===\n');
  let passed = 0;
  let failed = 0;

  if (test('pins a full 40-hex upstream commit', () => {
    assert.match(lib.CCGS_PINNED_COMMIT, /^[0-9a-f]{40}$/);
  })) passed++; else failed++;

  if (test('recognises a CCGS checkout', () => {
    const src = makeSource();
    const dst = makeTarget();
    try {
      assert.strictEqual(lib.isCcgsSource(src), true);
      assert.strictEqual(lib.isCcgsSource(dst), false);
    } finally { cleanup(src, dst); }
  })) passed++; else failed++;

  if (test('plans a clean install into an empty project and skips private files', () => {
    const src = makeSource();
    const dst = makeTarget();
    try {
      const plan = lib.planInstall(src, dst);
      const rels = plan.map((a) => a.rel);
      assert.ok(plan.every((a) => a.op === 'copy'));
      assert.ok(rels.includes(path.join('.claude', 'skills', 'start', 'SKILL.md')));
      assert.ok(rels.includes('CLAUDE.md'));
      assert.ok(!rels.some((r) => r.includes('agent-memory')), 'agent-memory must not be copied');
      assert.ok(!rels.includes(path.join('.claude', 'settings.local.json')));
      assert.ok(!rels.includes('README.md'), 'upstream README is not part of the install');
    } finally { cleanup(src, dst); }
  })) passed++; else failed++;

  if (test('keeps existing CLAUDE.md and settings.json, writing side copies', () => {
    const src = makeSource();
    const dst = makeTarget();
    try {
      write(dst, 'CLAUDE.md', '# Mine\n');
      write(dst, '.claude/settings.json', '{"mine":true}\n');
      const plan = lib.planInstall(src, dst, { force: true });
      lib.applyPlan(plan, src, dst, { commit: 'x' });
      assert.strictEqual(fs.readFileSync(path.join(dst, 'CLAUDE.md'), 'utf8'), '# Mine\n');
      assert.strictEqual(fs.readFileSync(path.join(dst, 'CLAUDE.ccgs.md'), 'utf8'), '# Studio\n');
      assert.strictEqual(fs.readFileSync(path.join(dst, '.claude/settings.json'), 'utf8'), '{"mine":true}\n');
      assert.strictEqual(fs.readFileSync(path.join(dst, '.claude/settings.ccgs.json'), 'utf8'), '{"upstream":true}\n');
    } finally { cleanup(src, dst); }
  })) passed++; else failed++;

  if (test('reports conflicts without --force and overwrites with it', () => {
    const src = makeSource();
    const dst = makeTarget();
    try {
      write(dst, 'project.yaml', 'mine: 1\n');
      const plan = lib.planInstall(src, dst);
      assert.strictEqual(plan.find((a) => a.rel === 'project.yaml').op, 'conflict');
      lib.applyPlan(plan, src, dst);
      assert.strictEqual(fs.readFileSync(path.join(dst, 'project.yaml'), 'utf8'), 'mine: 1\n');
      const forced = lib.planInstall(src, dst, { force: true });
      assert.strictEqual(forced.find((a) => a.rel === 'project.yaml').op, 'overwrite');
    } finally { cleanup(src, dst); }
  })) passed++; else failed++;

  if (test('second run is idempotent (all identical)', () => {
    const src = makeSource();
    const dst = makeTarget();
    try {
      lib.applyPlan(lib.planInstall(src, dst), src, dst);
      const counts = lib.summarize(lib.planInstall(src, dst));
      assert.strictEqual(counts.copy, 0);
      assert.strictEqual(counts.conflict, 0);
      assert.ok(counts.same > 0);
    } finally { cleanup(src, dst); }
  })) passed++; else failed++;

  if (test('makes hook scripts executable and writes provenance', () => {
    const src = makeSource();
    const dst = makeTarget();
    try {
      lib.applyPlan(lib.planInstall(src, dst), src, dst, { commit: lib.CCGS_PINNED_COMMIT });
      if (process.platform !== 'win32') {
        const mode = fs.statSync(path.join(dst, '.claude/hooks/session-start.sh')).mode;
        assert.ok(mode & 0o100, 'hook should be executable');
      }
      const prov = JSON.parse(fs.readFileSync(path.join(dst, lib.PROVENANCE_FILE), 'utf8'));
      assert.strictEqual(prov.source, lib.CCGS_REPO_URL);
      assert.strictEqual(prov.commit, lib.CCGS_PINNED_COMMIT);
      assert.strictEqual(prov.license, 'MIT');
    } finally { cleanup(src, dst); }
  })) passed++; else failed++;

  if (test('mergeGitignore appends only missing non-comment lines, once', () => {
    const merged = lib.mergeGitignore('node_modules/\nproject.local.yaml\n', '# c\nproject.local.yaml\nCLAUDE.local.md\n');
    assert.ok(merged.startsWith('node_modules/\nproject.local.yaml\n'));
    assert.ok(merged.includes('CLAUDE.local.md'));
    assert.ok(!merged.includes('# c'));
    assert.strictEqual(lib.mergeGitignore(merged, '# c\nproject.local.yaml\nCLAUDE.local.md\n'), merged);
  })) passed++; else failed++;

  if (test('fetchSource rejects a non-SHA commit before touching the network', () => {
    assert.throws(() => lib.fetchSource('main'), /full 40-hex SHA/);
  })) passed++; else failed++;

  if (test('parseArgs reads flags and rejects unknown ones', () => {
    const o = parseArgs(['--target', '/tmp/x', '--dry-run', '--force']);
    assert.strictEqual(o.target, '/tmp/x');
    assert.strictEqual(o.dryRun, true);
    assert.strictEqual(o.force, true);
    assert.throws(() => parseArgs(['--nope']), /unknown argument/);
    assert.throws(() => parseArgs(['--source']), /missing value/);
  })) passed++; else failed++;

  if (test('CLI installs from a local source and --dry-run writes nothing', () => {
    const src = makeSource();
    const dst = makeTarget();
    try {
      const dry = spawnSync(process.execPath, [CLI, '--source', src, '--target', dst, '--dry-run', '--json'], { encoding: 'utf8' });
      assert.strictEqual(dry.status, 0, dry.stderr);
      assert.ok(JSON.parse(dry.stdout).counts.copy > 0);
      assert.strictEqual(fs.readdirSync(dst).length, 0);
      const real = spawnSync(process.execPath, [CLI, '--source', src, '--target', dst], { encoding: 'utf8' });
      assert.strictEqual(real.status, 0, real.stderr);
      assert.ok(fs.existsSync(path.join(dst, '.claude/skills/start/SKILL.md')));
    } finally { cleanup(src, dst); }
  })) passed++; else failed++;

  if (test('CLI fails cleanly when the source is not a CCGS checkout', () => {
    const src = makeTarget();
    const dst = makeTarget();
    try {
      const r = spawnSync(process.execPath, [CLI, '--source', src, '--target', dst], { encoding: 'utf8' });
      assert.strictEqual(r.status, 1);
      assert.match(r.stderr, /not a Claude Code Game Studios checkout/);
    } finally { cleanup(src, dst); }
  })) passed++; else failed++;

  console.log('\n=== Test Results ===');
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Total:  ${passed + failed}\n`);

  process.exit(failed > 0 ? 1 : 0);
}

runTests();
