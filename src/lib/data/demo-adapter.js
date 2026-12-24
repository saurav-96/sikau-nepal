import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createInitialDemoStore } from './fixtures.js';
import { createDemoCore } from './demo-core.js';

const DEFAULT_STORE_PATH = path.resolve(process.cwd(), '.demo-data', 'store.json');

function atomicWriteJson(filePath, data) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function ensureStoreFile(storePath) {
  const dir = path.dirname(storePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!fs.existsSync(storePath)) {
    atomicWriteJson(storePath, createInitialDemoStore());
  }
}

function readStoreFile(storePath) {
  ensureStoreFile(storePath);
  return JSON.parse(fs.readFileSync(storePath, 'utf8'));
}

export function createDemoAdapter(options = {}) {
  const storePath = options.storePath || DEFAULT_STORE_PATH;
  return createDemoCore({
    storeLabel: storePath,
    readStore: () => readStoreFile(storePath),
    writeStore: (data) => atomicWriteJson(storePath, data),
    resetStore: () => {
      const initial = createInitialDemoStore();
      atomicWriteJson(storePath, initial);
      return initial;
    },
  });
}
