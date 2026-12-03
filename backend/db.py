import sqlite3
from contextlib import contextmanager
from pathlib import Path

MIGRATIONS = Path(__file__).with_name("migrations")


def connect(path):
    db = sqlite3.connect(path, isolation_level=None, timeout=5)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    return db


@contextmanager
def atomic(db):
    db.execute("BEGIN IMMEDIATE")
    try:
        yield
        db.execute("COMMIT")
    except BaseException:
        db.execute("ROLLBACK")
        raise


def sql_statements(contents):
    statement = ""
    for line in contents.splitlines(keepends=True):
        statement += line
        if sqlite3.complete_statement(statement):
            yield statement
            statement = ""
    if statement.strip():
        raise ValueError("Migração SQL incompleta.")


def initialize(path):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    db = connect(path)
    try:
        db.execute("PRAGMA journal_mode=WAL")
        db.execute("CREATE TABLE IF NOT EXISTS schema_migrations(name TEXT PRIMARY KEY)")
        for script in sorted(MIGRATIONS.glob("*.sql")):
            with atomic(db):
                if db.execute("SELECT 1 FROM schema_migrations WHERE name=?", (script.name,)).fetchone():
                    continue
                for statement in sql_statements(script.read_text(encoding="utf-8")):
                    db.execute(statement)
                db.execute("INSERT INTO schema_migrations(name) VALUES(?)", (script.name,))
    finally:
        db.close()
