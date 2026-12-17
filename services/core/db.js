// Base de données d'Archfield (V1) : PostgreSQL.
//
// - En production : DATABASE_URL=postgres://… (base gérée chez l'hébergeur, sauvegardée chaque jour).
// - En développement et dans les tests : sans DATABASE_URL, un vrai PostgreSQL embarqué (PGlite), rien à installer.
//   Les données vont dans data/pg (CORE_DB_DIR pour changer), ou en mémoire avec CORE_DB_DIR=memory.
// Les migrations (migrations/*.sql) s'appliquent au démarrage, dans l'ordre, une seule fois chacune.
const fs = require("node:fs");
const path = require("node:path");

let impl = null;
let readyPromise = null;

async function open() {
  if (process.env.DATABASE_URL) {
    const { Pool } = require("pg");
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: Number(process.env.DB_POOL) || 10 });
    return {
      kind: "postgres",
      query: (sql, params) => pool.query(sql, params),
      async tx(fn) {
        const c = await pool.connect();
        try { await c.query("BEGIN"); const out = await fn({ query: (s, p) => c.query(s, p) }); await c.query("COMMIT"); return out; }
        catch (e) { await c.query("ROLLBACK").catch(() => {}); throw e; }
        finally { c.release(); }
      },
      exec: (sql) => pool.query(sql),
      close: () => pool.end()
    };
  }
  const { PGlite } = require("@electric-sql/pglite");
  const dir = process.env.CORE_DB_DIR || path.join(process.env.DATA_DIR || path.join(__dirname, "..", "..", "data"), "pg");
  if (dir !== "memory") fs.mkdirSync(dir, { recursive: true });
  const lite = dir === "memory" ? new PGlite() : new PGlite(dir);
  await lite.waitReady;
  // PGlite n'a qu'une connexion : les transactions passent l'une après l'autre.
  let queue = Promise.resolve();
  const serial = (fn) => { const run = queue.then(fn, fn); queue = run.catch(() => {}); return run; };
  return {
    kind: "pglite",
    query: (sql, params) => serial(() => lite.query(sql, params)),
    tx: (fn) => serial(() => lite.transaction((t) => fn({ query: (s, p) => t.query(s, p) }))),
    exec: (sql) => serial(() => lite.exec(sql)),
    close: () => lite.close()
  };
}

async function migrate(db) {
  await db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT now())");
  const done = new Set((await db.query("SELECT name FROM schema_migrations")).rows.map((r) => r.name));
  const dir = path.join(__dirname, "migrations");
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
    if (done.has(f)) continue;
    const sql = fs.readFileSync(path.join(dir, f), "utf8");
    await db.tx(async (t) => {
      for (const stmt of sql.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean)) await t.query(stmt);
      await t.query("INSERT INTO schema_migrations (name) VALUES ($1)", [f]);
    });
  }
}

function ready() {
  if (!readyPromise) readyPromise = (async () => { impl = await open(); await migrate(impl); return impl; })();
  return readyPromise;
}

const query = async (sql, params) => (await ready()).query(sql, params);
const one = async (sql, params) => (await query(sql, params)).rows[0] || null;
const all = async (sql, params) => (await query(sql, params)).rows;
const tx = async (fn) => (await ready()).tx(fn);
async function close() { if (impl) await impl.close(); impl = null; readyPromise = null; }

module.exports = { ready, query, one, all, tx, close };
