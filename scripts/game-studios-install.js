#!/usr/bin/env node
'use strict';

/**
 * Install Claude Code Game Studios (78 skills, 49 agents) into a game project.
 *
 * Usage:
 *   node scripts/game-studios-install.js [--target DIR] [--source DIR] [--commit SHA]
 *                                        [--dry-run] [--force] [--json]
 *
 * --target  project to install into (default: current directory)
 * --source  existing CCGS checkout to copy from (default: fetch the pinned commit)
 * --commit  upstream commit to fetch (full SHA; default: the reviewed pinned one)
 * --dry-run print the plan, write nothing
 * --force   overwrite differing files instead of reporting them as conflicts
 *           (CLAUDE.md and .claude/settings.json are never overwritten: they are
 *           written beside the originals as CLAUDE.ccgs.md / settings.ccgs.json)
 */

const fs = require('fs');
const path = require('path');
const lib = require('./lib/game-studios');

const USAGE = `Install Claude Code Game Studios (78 skills, 49 agents) into a game project.

Usage: node scripts/game-studios-install.js [--target DIR] [--source DIR] [--commit SHA]
                                            [--dry-run] [--force] [--json]
  --target   project to install into (default: current directory)
  --source   existing CCGS checkout to copy from (default: fetch the pinned commit)
  --commit   upstream commit to fetch (full SHA; default: ${lib.CCGS_PINNED_COMMIT})
  --dry-run  print the plan, write nothing
  --force    overwrite differing files (CLAUDE.md and .claude/settings.json are
             never overwritten; upstream copies go to CLAUDE.ccgs.md / settings.ccgs.json)`;

function parseArgs(argv) {
  const opts = { target: process.cwd(), source: null, commit: lib.CCGS_PINNED_COMMIT, dryRun: false, force: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--target') opts.target = argv[++i];
    else if (a === '--source') opts.source = argv[++i];
    else if (a === '--commit') opts.commit = argv[++i];
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--force') opts.force = true;
    else if (a === '--json') opts.json = true;
    else if (a === '-h' || a === '--help') opts.help = true;
    else throw new Error(`unknown argument: ${a}`);
  }
  if (!opts.target || (opts.source === undefined)) throw new Error('missing value for an option');
  return opts;
}

function main() {
  let opts;
  try { opts = parseArgs(process.argv.slice(2)); } catch (err) {
    console.error(`[game-studios] ${err.message}`);
    process.exit(2);
  }
  if (opts.help) {
    console.log(USAGE);
    return;
  }

  const target = path.resolve(opts.target);
  if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
    console.error(`[game-studios] target is not a directory: ${target}`);
    process.exit(2);
  }

  let source = opts.source ? path.resolve(opts.source) : null;
  let fetched = null;
  let commit = opts.commit;
  try {
    if (!source) {
      fetched = lib.fetchSource(opts.commit);
      source = fetched;
    } else {
      commit = null;
    }
    if (!lib.isCcgsSource(source)) throw new Error(`not a Claude Code Game Studios checkout: ${source}`);
    if (path.relative(source, target) === '') throw new Error('source and target are the same directory');

    const plan = lib.planInstall(source, target, { force: opts.force });
    const counts = lib.summarize(plan);
    if (!opts.dryRun) lib.applyPlan(plan, source, target, { commit });

    const notes = plan.filter((a) => a.op === 'redirect' || a.op === 'conflict')
      .map((a) => ({ op: a.op, file: a.rel, written_to: a.op === 'redirect' ? path.relative(target, a.to) : null }));
    if (opts.json) {
      console.log(JSON.stringify({ target, commit, dryRun: opts.dryRun, counts, notes }, null, 2));
    } else {
      console.log(`[game-studios] ${opts.dryRun ? 'plan' : 'installed'} into ${target}`);
      console.log(`  new ${counts.copy}, identical ${counts.same}, side copies ${counts.redirect}, ` +
        `conflicts ${counts.conflict}, overwritten ${counts.overwrite}`);
      for (const n of notes) {
        console.log(n.op === 'redirect'
          ? `  kept your ${n.file}; upstream version written to ${n.written_to}`
          : `  conflict (left untouched): ${n.file}`);
      }
      if (!opts.dryRun) console.log('  next: open Claude Code in the project and run /start');
    }
  } catch (err) {
    console.error(`[game-studios] ${err.message}`);
    process.exitCode = 1;
  } finally {
    if (fetched) fs.rmSync(fetched, { recursive: true, force: true });
  }
}

if (require.main === module) main();

module.exports = { parseArgs };
