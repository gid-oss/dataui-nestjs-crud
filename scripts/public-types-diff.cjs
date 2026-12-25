#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { generateReport, listPackages } = require('./public-types-report.cjs');

const root = path.resolve(__dirname, '..');
const tmpRoot = path.join(root, '.tmp', 'public-types');
const publishedRoot = path.join(tmpRoot, 'published');
const reportsDir = path.join(root, 'reports');

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, encoding: 'utf8', ...options });
  if (result.error) {
    throw result.error;
  }
  return result;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function downloadPublishedPackages() {
  const packages = listPackages(root);
  fs.rmSync(tmpRoot, { recursive: true, force: true });
  ensureDir(publishedRoot);

  for (const pkg of packages) {
    const versionResult = run('npm', ['view', pkg.name, 'version']);
    if (versionResult.status !== 0) {
      throw new Error(`npm view ${pkg.name} version failed: ${versionResult.stderr}`);
    }
    const version = versionResult.stdout.trim().split('\n').pop();
    const packResult = run('npm', [
      'pack',
      `${pkg.name}@${version}`,
      '--pack-destination',
      tmpRoot,
    ]);
    if (packResult.status !== 0) {
      throw new Error(`npm pack ${pkg.name}@${version} failed: ${packResult.stderr}`);
    }
    const tarball = packResult.stdout.trim().split('\n').pop();
    const extractDir = path.join(tmpRoot, 'extract', pkg.dir);
    ensureDir(extractDir);
    const tarResult = spawnSync('tar', ['-xzf', path.join(tmpRoot, tarball), '-C', extractDir], {
      encoding: 'utf8',
    });
    if (tarResult.error) {
      throw tarResult.error;
    }
    if (tarResult.status !== 0) {
      throw new Error(`tar failed for ${pkg.name}: ${tarResult.stderr}`);
    }
    const destination = path.join(publishedRoot, 'packages', pkg.dir);
    ensureDir(path.dirname(destination));
    fs.renameSync(path.join(extractDir, 'package'), destination);
  }
}

function exportedNames(report) {
  const result = new Map();
  let currentPackage = null;
  for (const line of report.split('\n')) {
    if (line.startsWith('# ')) {
      currentPackage = line.slice(2);
      result.set(currentPackage, new Set());
    } else if (line.startsWith('## export ') && currentPackage) {
      result.get(currentPackage).add(line.slice('## export '.length));
    }
  }
  return result;
}

function main() {
  downloadPublishedPackages();
  const oldReport = generateReport(publishedRoot);
  const newReport = generateReport(root);

  ensureDir(reportsDir);
  const oldPath = path.join(reportsDir, 'public-types.old.txt');
  const newPath = path.join(reportsDir, 'public-types.new.txt');
  const diffPath = path.join(reportsDir, 'public-types.diff');
  fs.writeFileSync(oldPath, oldReport);
  fs.writeFileSync(newPath, newReport);

  const diffResult = spawnSync('diff', ['-u', oldPath, newPath], { encoding: 'utf8' });
  if (diffResult.error) {
    throw diffResult.error;
  }
  if (diffResult.status !== 0 && diffResult.status !== 1) {
    throw new Error(`diff failed: ${diffResult.stderr}`);
  }
  const diff = diffResult.status === 1 ? diffResult.stdout : '(no public type differences)\n';
  fs.writeFileSync(diffPath, diff);
  process.stdout.write(diff);

  const oldNames = exportedNames(oldReport);
  const newNames = exportedNames(newReport);
  const removed = [];
  for (const [pkg, names] of oldNames) {
    for (const name of names) {
      if (!newNames.get(pkg) || !newNames.get(pkg).has(name)) {
        removed.push(`${pkg}: ${name}`);
      }
    }
  }
  if (removed.length > 0) {
    console.error('Removed public exports detected:');
    for (const item of removed) {
      console.error(`- ${item}`);
    }
    process.exitCode = 1;
  }

  if (process.env.FAIL_ON_ANY_DIFF === '1' && diffResult.status === 1) {
    process.exitCode = 1;
  }
}

main();
