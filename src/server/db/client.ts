import { mkdirSync } from "node:fs";
import path from "node:path";
import type { ExtractTablesWithRelations } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./tables";

export type Db = PgDatabase<
  PgQueryResultHKT,
  typeof schema,
  ExtractTablesWithRelations<typeof schema>
>;

type Handle = { db: Db; migrate: () => Promise<void>; close: () => Promise<void> };

const MIGRATIONS = path.join(process.cwd(), "drizzle");

/**
 * Один и тот же код работает с двумя базами:
 *  – DATABASE_URL задан: настоящий PostgreSQL (сервер редакции);
 *  – не задан: PGlite, PostgreSQL внутри Node. Ставить ничего не нужно, данные лежат в .data/.
 */
async function open(): Promise<Handle> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const [{ default: postgres }, { drizzle }, { migrate }] = await Promise.all([
      import("postgres"),
      import("drizzle-orm/postgres-js"),
      import("drizzle-orm/postgres-js/migrator"),
    ]);
    const sql = postgres(url, { max: 10 });
    const db = drizzle(sql, { schema });
    return {
      db: db as unknown as Db,
      migrate: () => migrate(db, { migrationsFolder: MIGRATIONS }),
      close: () => sql.end(),
    };
  }

  if (process.env.NODE_ENV === "production" && process.env.ALLOW_EMBEDDED_DB !== "1") {
    throw new Error(
      "DATABASE_URL орнатылмаған. Для рабочего сервера укажите адрес PostgreSQL в DATABASE_URL.",
    );
  }

  const [{ PGlite }, { drizzle }, { migrate }] = await Promise.all([
    import("@electric-sql/pglite"),
    import("drizzle-orm/pglite"),
    import("drizzle-orm/pglite/migrator"),
  ]);
  const dir = process.env.PGLITE_DIR ?? path.join(process.cwd(), ".data", "pg");
  if (!dir.startsWith("memory://")) mkdirSync(dir, { recursive: true });
  const client = new PGlite(dir);
  const db = drizzle(client, { schema });
  return {
    db: db as unknown as Db,
    migrate: () => migrate(db, { migrationsFolder: MIGRATIONS }),
    close: () => client.close(),
  };
}

const store = globalThis as unknown as { __db?: Promise<Handle> };

export function getHandle(): Promise<Handle> {
  store.__db ??= open().catch((error) => {
    store.__db = undefined;
    throw error;
  });
  return store.__db;
}

export async function getDb(): Promise<Db> {
  return (await getHandle()).db;
}
