import { Injectable } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class DataCacheService {
  private store = new Map<string, unknown>();
  private namespace = 'anon';

  setNamespace(id: string | null): void {
    const next = id || 'anon';
    if (next !== this.namespace) {
      this.store.clear();
      this.namespace = next;
    }
  }

  private fullKey(key: string): string {
    return `${this.namespace}:${key}`;
  }

  get<T>(key: string): T | null {
    const k = this.fullKey(key);
    return this.store.has(k) ? (this.store.get(k) as T) : null;
  }

  set<T>(key: string, value: T): void {
    this.store.set(this.fullKey(key), value);
  }

  invalidate(prefixes?: string[]): void {
    if (!prefixes || prefixes.length === 0) {
      this.store.clear();
      return;
    }
    for (const fullKey of Array.from(this.store.keys())) {
      const rawKey = fullKey.slice(this.namespace.length + 1);
      if (prefixes.some(prefix => rawKey.startsWith(prefix))) {
        this.store.delete(fullKey);
      }
    }
  }

  clear(): void {
    this.store.clear();
  }
}
