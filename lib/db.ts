import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";

const cache = globalThis as unknown as {
  dbPool?: pg.Pool;
  dbLocal?: Promise<PGlite>;
  dbPostgresReady?: Promise<void>;
};

function databaseUrl(): string {
  return process.env.DATABASE_URL?.trim() ?? "";
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const url = databaseUrl();
  if (url !== "") {
    cache.dbPool ??= new pg.Pool({ connectionString: url, max: 5 });
    cache.dbPostgresReady ??= ensurePostgresSchema(cache.dbPool).catch(
      (error: unknown) => {
        cache.dbPostgresReady = undefined;
        throw error;
      },
    );
    await cache.dbPostgresReady;
    return (await cache.dbPool.query(text, params)).rows as T[];
  }
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  return (await (await cache.dbLocal).query<T>(text, params)).rows;
}

async function migrationFiles(): Promise<string[]> {
  const dir = path.join(process.cwd(), "migrations");
  return (await readdir(dir).catch(() => []))
    .filter((file) => file.endsWith(".sql"))
    .sort();
}

async function ensurePostgresSchema(pool: pg.Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("set lock_timeout = '60s'");
    await client.query("select pg_advisory_lock(7272741)");
    await client.query(
      "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
    );
    const done = new Set(
      (await client.query<{ name: string }>("select name from schema_migrations"))
        .rows.map((row) => row.name),
    );
    const dir = path.join(process.cwd(), "migrations");
    for (const file of (await migrationFiles()).filter((name) => !done.has(name))) {
      await client.query("begin");
      try {
        await client.query(await readFile(path.join(dir, file), "utf8"));
        await client.query("insert into schema_migrations (name) values ($1)", [
          file,
        ]);
        await client.query("commit");
      } catch (error) {
        await client.query("rollback");
        throw error;
      }
    }
  } finally {
    await client.query("select pg_advisory_unlock(7272741)").catch(() => undefined);
    client.release();
  }
}

async function startLocal(): Promise<PGlite> {
  const db = new PGlite(
    process.env.NODE_ENV === "production" ? undefined : ".pglite",
  );
  try {
    await db.exec(
      "create table if not exists schema_migrations (name text primary key)",
    );
    const done = new Set(
      (await db.query<{ name: string }>("select name from schema_migrations"))
        .rows.map((row) => row.name),
    );
    const dir = path.join(process.cwd(), "migrations");
    const files = await migrationFiles();
    for (const file of files.filter((name) => !done.has(name))) {
      const migration = await readFile(path.join(dir, file), "utf8");
      await db.transaction(async (tx) => {
        await tx.exec(migration);
        await tx.query("insert into schema_migrations (name) values ($1)", [
          file,
        ]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}
