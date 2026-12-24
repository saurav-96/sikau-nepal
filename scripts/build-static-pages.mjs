import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const apiDir = path.join(root, 'src', 'app', 'api');
const middlewareFile = path.join(root, 'src', 'middleware.js');
const stashDir = path.join(root, '.static-export-stash');
const stashApiDir = path.join(stashDir, 'api');
const stashMiddlewareFile = path.join(stashDir, 'middleware.js');
const outDir = path.join(root, 'out');
const nextDir = path.join(root, '.next');

function moveIfExists(from, to) {
  if (!fs.existsSync(from)) return false;
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.renameSync(from, to);
  return true;
}

// Recover if a previous interrupted run left files stashed
if (!fs.existsSync(apiDir) && fs.existsSync(stashApiDir)) {
  moveIfExists(stashApiDir, apiDir);
}
if (!fs.existsSync(middlewareFile) && fs.existsSync(stashMiddlewareFile)) {
  moveIfExists(stashMiddlewareFile, middlewareFile);
}

let movedApi = false;
let movedMiddleware = false;

try {
  if (fs.existsSync(outDir)) {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
  if (fs.existsSync(nextDir)) {
    fs.rmSync(nextDir, { recursive: true, force: true });
  }

  fs.mkdirSync(stashDir, { recursive: true });
  movedApi = moveIfExists(apiDir, stashApiDir);
  movedMiddleware = moveIfExists(middlewareFile, stashMiddlewareFile);

  const isWindows = process.platform === 'win32';
  const npxBin = isWindows ? 'npx.cmd' : 'npx';
  const basePath = (process.env.NEXT_PUBLIC_BASE_PATH ?? '/sikau-nepal').trim();

  const env = {
    ...process.env,
    SIKAU_STATIC_EXPORT: 'true',
    SIKAU_DEMO_MODE: 'true',
    NEXT_PUBLIC_SIKAU_DEMO_MODE: 'true',
    SIKAU_ALLOW_DEMO_IN_PROD: 'true',
    NEXT_PUBLIC_STATIC_PAGES: 'true',
    NEXT_PUBLIC_BASE_PATH: basePath,
  };

  console.log(`[sikau:static-export] Building static GitHub Pages bundle (basePath="${basePath}")...`);
  const res = spawnSync(npxBin, ['next', 'build'], {
    cwd: root,
    env,
    stdio: 'inherit',
    shell: isWindows,
  });

  if (res.status !== 0) {
    process.exitCode = res.status || 1;
  } else {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, '.nojekyll'), '', 'utf8');
    console.log('[sikau:static-export] Static export succeeded -> out/ (with .nojekyll).');
  }
} finally {
  if (movedApi && fs.existsSync(stashApiDir) && !fs.existsSync(apiDir)) {
    moveIfExists(stashApiDir, apiDir);
  }
  if (movedMiddleware && fs.existsSync(stashMiddlewareFile) && !fs.existsSync(middlewareFile)) {
    moveIfExists(stashMiddlewareFile, middlewareFile);
  }
  if (fs.existsSync(stashDir)) {
    fs.rmSync(stashDir, { recursive: true, force: true });
  }
}
