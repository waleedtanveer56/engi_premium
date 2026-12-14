import fs from 'fs';
import path from 'path';
import type { KVNamespaceLike } from './api.ts';

/**
 * Local-dev-only KVNamespaceLike adapter backed by a gitignored JSON file so
 * Express local development (`npm run dev`) exercises the exact same KV contract
 * as Cloudflare Workers KV (`APPROVED_STUDENTS_KV`).
 *
 * Production deployments on Cloudflare Workers always pass the native KV binding.
 */
export function createLocalFileKV(filePath = path.resolve(process.cwd(), '.local-kv', 'approved-students.json')): KVNamespaceLike {
  const dir = path.dirname(filePath);

  const readStore = (): Record<string, string> => {
    try {
      if (!fs.existsSync(filePath)) return {};
      const raw = fs.readFileSync(filePath, 'utf8');
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
    } catch {
      return {};
    }
  };

  const writeStore = (data: Record<string, string>): void => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  };

  return {
    async get(key: string): Promise<string | null> {
      const store = readStore();
      return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
    },
    async put(key: string, value: string): Promise<void> {
      const store = readStore();
      store[key] = value;
      writeStore(store);
    },
    async delete(key: string): Promise<void> {
      const store = readStore();
      delete store[key];
      writeStore(store);
    },
    async list(options?: { prefix?: string; cursor?: string; limit?: number }) {
      const store = readStore();
      const prefix = options?.prefix || '';
      const limit = options?.limit ?? 1000;
      const keys = Object.keys(store)
        .filter((k) => k.startsWith(prefix))
        .sort()
        .slice(0, limit)
        .map((name) => ({ name }));
      return {
        keys,
        list_complete: true,
      };
    },
  };
}
