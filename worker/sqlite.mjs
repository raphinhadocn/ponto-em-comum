import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

class Query {
  constructor(sqlite, sql, args = []) { Object.assign(this, { sqlite, sql, args }); }
  bind(...args) { return new Query(this.sqlite, this.sql, args); }
  first() { return this.sqlite.prepare(this.sql).get(...this.args) ?? null; }
  all() { return { results: this.sqlite.prepare(this.sql).all(...this.args) }; }
  run() { return { meta: { changes: this.sqlite.prepare(this.sql).run(...this.args).changes } }; }
}

function transaction(sqlite, operation) {
  sqlite.exec('BEGIN IMMEDIATE');
  try {
    const result = operation();
    sqlite.exec('COMMIT');
    return result;
  } catch (error) {
    sqlite.exec('ROLLBACK');
    throw error;
  }
}

function migrate(sqlite) {
  const directory = new URL('./migrations/', import.meta.url);
  sqlite.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY)');
  const recorded = sqlite.prepare('SELECT name FROM schema_migrations WHERE name = ?');
  const record = sqlite.prepare('INSERT INTO schema_migrations(name) VALUES(?)');
  for (const name of readdirSync(directory).filter(file => /^\d+_.*\.sql$/.test(file)).sort()) {
    transaction(sqlite, () => {
      if (recorded.get(name)) return;
      sqlite.exec(readFileSync(new URL(name, directory), 'utf8'));
      record.run(name);
    });
  }
}

export function connect(filename) {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true });
  const sqlite = new DatabaseSync(filename);
  try {
    sqlite.exec('PRAGMA busy_timeout=3500; PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;');
    migrate(sqlite);
  } catch (error) {
    sqlite.close();
    throw error;
  }
  return {
    prepare(sql) { return new Query(sqlite, sql); },
    batch(queries) { return transaction(sqlite, () => queries.map(query => query.run())); },
    close() { sqlite.close(); }
  };
}
