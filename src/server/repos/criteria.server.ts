import { and, desc, eq, sql } from "drizzle-orm"
import type { SQL } from "drizzle-orm"
import { criteriaVersions } from "../db/schema.server"
import type { Executor } from "../db/client.server"
import { appendAudit } from "./audit.server"
import { first } from "./sql.server"
import { DEFAULT_CRITERIA, validateCriteria } from "@/domain/criteria"
import { criteriaSchema } from "@/domain/schema"
import type { Criteria, CriteriaVersion } from "@/domain/schema"
import { newId } from "@/domain/factories"
import { AppError } from "@/lib/app-error"

type Row = typeof criteriaVersions.$inferSelect
const toVersion = (r: Row): CriteriaVersion => ({
  id: r.id,
  version: r.version,
  createdAt: r.createdAt.toISOString(),
  author: r.author,
  changeNote: r.changeNote,
  criteria: r.criteria,
})

/** Gives an owner version 1 (the defaults) if they have none yet. */
export async function ensureInitialCriteria(
  exec: Executor,
  owner: string
): Promise<void> {
  await exec
    .insert(criteriaVersions)
    .values({
      id: newId("crv"),
      ownerId: owner,
      version: 1,
      author: "System",
      changeNote: "Initial default criteria",
      criteria: structuredClone(DEFAULT_CRITERIA),
      createdAt: new Date(),
    })
    .onConflictDoNothing()
}

export async function latestCriteria(
  exec: Executor,
  owner: string
): Promise<CriteriaVersion> {
  const row = first(
    await exec
      .select()
      .from(criteriaVersions)
      .where(eq(criteriaVersions.ownerId, owner))
      .orderBy(desc(criteriaVersions.version))
      .limit(1)
  )
  if (row) return toVersion(row)
  await ensureInitialCriteria(exec, owner)
  return latestCriteria(exec, owner)
}

/**
 * One numeric criterion of the latest criteria version as a SQL scalar, so a
 * list filter and its counts read the same threshold in one statement. Falls
 * back to the default when no version exists yet.
 */
export function latestCriterion<
  TSection extends keyof Criteria,
  TKey extends keyof Criteria[TSection] & string,
>(owner: string | SQL, section: TSection, key: TKey): SQL<number> {
  const fallback = DEFAULT_CRITERIA[section][key]
  if (typeof fallback !== "number")
    throw new Error(`Criterion ${String(section)}.${key} is not numeric.`)
  return sql<number>`coalesce((select (${criteriaVersions.criteria} -> ${section} ->> ${key})::real from ${criteriaVersions} where ${criteriaVersions.ownerId} = ${owner} order by ${criteriaVersions.version} desc limit 1), ${fallback})`
}

export async function getCriteriaVersion(
  exec: Executor,
  owner: string,
  id: string
): Promise<CriteriaVersion> {
  const row = first(
    await exec
      .select()
      .from(criteriaVersions)
      .where(
        and(eq(criteriaVersions.id, id), eq(criteriaVersions.ownerId, owner))
      )
  )
  if (!row) throw new AppError("NOT_FOUND", "Criteria version not found.")
  return toVersion(row)
}

export async function listCriteriaVersions(
  exec: Executor,
  owner: string
): Promise<CriteriaVersion[]> {
  const rows = await exec
    .select()
    .from(criteriaVersions)
    .where(eq(criteriaVersions.ownerId, owner))
    .orderBy(desc(criteriaVersions.version))
  return rows.map(toVersion)
}

/** Concurrent publishes race on UNIQUE(owner, version); the loser gets CONFLICT via toAppError. */
export async function publishCriteria(
  exec: Executor,
  owner: string,
  input: Criteria,
  changeNote: string,
  actor: string
): Promise<CriteriaVersion> {
  const criteria = criteriaSchema.parse(input)
  const issues = validateCriteria(criteria)
  if (issues.length)
    throw new AppError(
      "VALIDATION",
      "Criteria are inconsistent.",
      Object.fromEntries(issues.map((i) => [i.path, i.message]))
    )
  const latest = await latestCriteria(exec, owner)
  const now = new Date()
  const [row] = await exec
    .insert(criteriaVersions)
    .values({
      id: newId("crv"),
      ownerId: owner,
      version: latest.version + 1,
      author: actor,
      changeNote,
      criteria,
      createdAt: now,
    })
    .returning()
  await appendAudit(exec, {
    owner,
    actor,
    action: "criteria.published",
    subjectId: row.id,
    summary: `Published criteria version ${row.version}`,
    at: now,
  })
  return toVersion(row)
}
