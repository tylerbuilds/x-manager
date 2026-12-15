import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { expect, test } from 'vitest';

test('repeating a SQLite schema push preserves existing tables and rows', () => {
  // Keep the real config and schema, but isolate all database and migration paths.
  const root = process.cwd();
  const dir = mkdtempSync(join(root, '.sqlite-schema-test-'));
  try {
    mkdirSync(join(dir, 'src/lib/db'), { recursive: true });
    for (const file of ['drizzle.config.ts', 'src/lib/db/schema.ts']) {
      copyFileSync(join(root, file), join(dir, file));
    }
    const file = join(dir, 'schema.db');
    const push = () => execFileSync(process.execPath, [
      join(root, 'node_modules/drizzle-kit/bin.cjs'), 'push',
    ], {
      cwd: dir,
      env: { ...process.env, X_MANAGER_DB_PATH: file },
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      timeout: 15000,
    });
    push();
    const db = new Database(file, { fileMustExist: true });
    try {
      db.prepare('INSERT INTO app_settings (setting_key, setting_value) VALUES (?, ?)').run('test', 'kept');
      const version = db.pragma('schema_version', { simple: true });
      push();
      expect(db.pragma('schema_version', { simple: true })).toEqual(version);
      expect(db.prepare('SELECT setting_value FROM app_settings WHERE setting_key = ?').get('test'))
        .toEqual({ setting_value: 'kept' });
    } finally {
      db.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 35000);
