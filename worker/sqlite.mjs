import { DatabaseSync } from 'node:sqlite';
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

class Query {
  constructor(sqlite, sql, args = []) { Object.assign(this, { sqlite, sql, args }); }
  bind(...args) { return new Query(this.sqlite, this.sql, args); }
  first() { return this.sqlite.prepare(this.sql).get(...this.args) ?? null; }
  all() { return { results: this.sqlite.prepare(this.sql).all(...this.args) }; }
  run() { return { meta: { changes: this.sqlite.prepare(this.sql).run(...this.args).changes } }; }
}

export function connect(filename) {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true });
  const sqlite = new DatabaseSync(filename);
  sqlite.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3500;');
  sqlite.exec(readFileSync(new URL('./migrations/0001_init.sql', import.meta.url), 'utf8'));
  return {
    prepare(sql) { return new Query(sqlite, sql); },
    batch(queries) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const result = queries.map(query => query.run());
        sqlite.exec('COMMIT');
        return result;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
    close() { sqlite.close(); }
  };
}
