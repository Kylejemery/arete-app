// lib/load-ts.js
//
// Loads an Academy data file (academy/web/src/data/*.ts) into Node without the
// Next.js build: sucrase strips the types and turns the imports into requires.
// The data files import only types and each other, so '@/x' resolves to
// academy/web/src/x and anything else is required as usual.

const fs = require('fs');
const path = require('path');
const Module = require('module');
const { transform } = require('sucrase');

const WEB_SRC = path.resolve(__dirname, '../../web/src');
const cache = new Map();

function resolveTs(spec, fromDir) {
  const base = spec.startsWith('@/') ? path.join(WEB_SRC, spec.slice(2)) : path.resolve(fromDir, spec);
  for (const cand of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')]) {
    if (fs.existsSync(cand) && fs.statSync(cand).isFile()) return cand;
  }
  return null;
}

function loadTs(file) {
  const abs = path.resolve(file);
  if (cache.has(abs)) return cache.get(abs).exports;
  const src = fs.readFileSync(abs, 'utf8');
  const { code } = transform(src, { transforms: ['typescript', 'imports'], filePath: abs });
  const mod = new Module(abs);
  mod.filename = abs;
  mod.paths = Module._nodeModulePaths(path.dirname(abs));
  cache.set(abs, mod);
  const req = spec => {
    if (spec.startsWith('@/') || spec.startsWith('.')) {
      const target = resolveTs(spec, path.dirname(abs));
      if (target && /\.tsx?$/.test(target)) return loadTs(target);
      if (target) return require(target);
      throw new Error(`load-ts: cannot resolve ${spec} from ${abs}`);
    }
    return require(spec);
  };
  // eslint-disable-next-line no-new-func
  new Function('exports', 'require', 'module', '__filename', '__dirname', code)(mod.exports, req, mod, abs, path.dirname(abs));
  return mod.exports;
}

module.exports = { loadTs, WEB_SRC };
