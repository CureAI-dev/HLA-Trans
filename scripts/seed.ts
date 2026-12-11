import { createDb } from "@/server/db/client.server"
import { runMigrations } from "@/server/db/migrate.server"
import { seedDemo } from "@/server/repos/data.server"
import { env } from "@/server/env.server"

// Records belong to one signed-in user: pass their Neon Auth user id (Data page shows nothing otherwise).
const OWNER = process.argv[2] ?? process.env.SEED_OWNER_ID
if (!OWNER) {
  console.error("Usage: bun run db:seed <user-id>  (or set SEED_OWNER_ID)")
  process.exit(1)
}

const { pool, db } = createDb(env().DATABASE_URL, {
  max: 2,
  statementTimeoutMs: 60_000,
})
await runMigrations(db)
const r = await seedDemo(db, OWNER, "Demo seed")
console.log(
  `Seeded ${r.patients} patients, ${r.donors} donors; queued ${r.runs} match runs (start the worker to process them).`
)
await pool.end()
