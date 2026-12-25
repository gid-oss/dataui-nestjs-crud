#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const ts = require('typescript');

function listPackages(root) {
  const packagesDir = path.join(root, 'packages');
  return fs
    .readdirSync(packagesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((dir) => {
      const pkgPath = path.join(packagesDir, dir, 'package.json');
      const entryPath = path.join(packagesDir, dir, 'lib', 'index.d.ts');
      return fs.existsSync(pkgPath) && fs.existsSync(entryPath);
    })
    .map((dir) => {
      const pkg = JSON.parse(
        fs.readFileSync(path.join(packagesDir, dir, 'package.json'), 'utf8'),
      );
      return {
        dir,
        name: pkg.name,
        entry: path.join(packagesDir, dir, 'lib', 'index.d.ts'),
      };
    })
    .sort((a, b) => a.dir.localeCompare(b.dir));
}

function resolveAlias(checker, symbol) {
  if ((symbol.flags & ts.SymbolFlags.Alias) !== 0) {
    try {
      return checker.getAliasedSymbol(symbol);
    } catch {
      return symbol;
    }
  }
  return symbol;
}

function normalizeDeclaration(text) {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim();
}

function declarationText(symbol) {
  const declaration = (symbol.declarations || [])[0];
  if (!declaration) {
    return `export ${symbol.name};`;
  }
  const text = normalizeDeclaration(declaration.getText());
  return text.startsWith('export ') ? text : `export ${text}`;
}

function generatePackageReport(pkg) {
  const program = ts.createProgram([pkg.entry], {
    target: ts.ScriptTarget.ES2018,
    module: ts.ModuleKind.CommonJS,
    strict: true,
    skipLibCheck: true,
    noEmit: true,
    esModuleInterop: true,
  });
  const checker = program.getTypeChecker();
  const sourceFile = program.getSourceFile(pkg.entry);
  const moduleSymbol = sourceFile && sourceFile.symbol;
  if (!moduleSymbol) {
    throw new Error(`No module symbol for ${pkg.entry}`);
  }

  const exports = checker
    .getExportsOfModule(moduleSymbol)
    .map((symbol) => resolveAlias(checker, symbol))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id - b.id);

  const lines = [`# ${pkg.name}`];
  for (const symbol of exports) {
    lines.push(`## export ${symbol.name}`);
    lines.push(declarationText(symbol));
  }
  return lines.join('\n');
}

function generateReport(root) {
  return listPackages(root)
    .map((pkg) => generatePackageReport(pkg))
    .join('\n\n') + '\n';
}

function main() {
  const root = path.resolve(process.argv[2] || process.cwd());
  const out = process.argv[3] ? path.resolve(process.argv[3]) : null;
  const report = generateReport(root);
  if (out) {
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, report);
    console.log(`Wrote ${out}`);
  } else {
    process.stdout.write(report);
  }
}

if (require.main === module) {
  main();
}

module.exports = { generateReport, listPackages };
