import { createHash } from "node:crypto"
import { and, eq, inArray, isNull, sql } from "drizzle-orm"
import {
  auditLog,
  criteriaVersions,
  decisions,
  donors,
  matchResults,
  matchRuns,
  patients,
} from "../db/schema.server"
import type { Db, Executor, Tx } from "../db/client.server"
import { appendAudit } from "./audit.server"
import { ensureInitialCriteria, listCriteriaVersions } from "./criteria.server"
import { donorCols } from "./donors.server"
import { patientCols } from "./patients.server"
import { enqueueRun } from "./runs.server"
import { canonicalJson, putSnapshots } from "./snapshots.server"
import { validatedDbSchema } from "@/domain/backup-schema"
import { demoDonors, demoPatients } from "@/domain/demo-data"
import { LEGACY_AUDIT_ACTION } from "@/domain/match-types"
import type { CriteriaVersion, Donor, Patient } from "@/domain/schema"
import { AppError } from "@/lib/app-error"

export type ImportSummary = {
  patients: number
  donors: number
  matches: number
  decisions: number
  skipped: number
}

/**
 * Ids are primary keys shared by every owner, so records copied in from a file or the demo set
 * get an id of their own per owner: the same input id always maps to the same scoped id for one
 * owner (re-importing skips what is already there), and never to another owner's id.
 */
export function scopedId(owner: string, id: string): string {
  const hash = createHash("sha256").update(`${owner}\0${id}`).digest("hex")
  return `${id.slice(0, 40)}-${hash.slice(0, 16)}`
}

const scopeRecord = <T extends { id: string }>(owner: string, r: T): T => ({
  ...r,
  id: scopedId(owner, r.id),
})

async function upsertPatients(
  tx: Tx,
  owner: string,
  list: Patient[],
  deletedAt: Date | null
): Promise<number> {
  let inserted = 0
  for (const r of list) {
    const rows = await tx
      .insert(patients)
      .values({
        id: r.id,
        ownerId: owner,
        version: 1,
        createdAt: new Date(r.createdAt),
        updatedAt: new Date(r.updatedAt),
        deletedAt,
        ...patientCols(r),
        data: r,
      })
      .onConflictDoNothing()
      .returning({ id: patients.id })
    inserted += rows.length
  }
  return inserted
}

async function upsertDonors(
  tx: Tx,
  owner: string,
  list: Donor[],
  deletedAt: Date | null
): Promise<number> {
  let inserted = 0
  for (const r of list) {
    const rows = await tx
      .insert(donors)
      .values({
        id: r.id,
        ownerId: owner,
        version: 1,
        createdAt: new Date(r.createdAt),
        updatedAt: new Date(r.updatedAt),
        deletedAt,
        ...donorCols(r),
        data: r,
      })
      .onConflictDoNothing()
      .returning({ id: donors.id })
    inserted += rows.length
  }
  return inserted
}

/** All-or-nothing. Records already imported by this owner are skipped (reported), never overwritten. */
export async function importBackup(
  db: Db,
  owner: string,
  raw: unknown,
  actor: string
): Promise<ImportSummary> {
  const backup = validatedDbSchema.parse(raw)
  const sid = (id: string) => scopedId(owner, id)
  return db.transaction(async (tx) => {
    // Criteria history must agree version-by-version, or result references would point at different thresholds.
    const existing = new Map(
      (await listCriteriaVersions(tx, owner)).map((v) => [v.version, v])
    )
    const criteriaId = new Map<string, string>()
    for (const v of backup.criteriaVersions) {
      const mine = existing.get(v.version)
      if (mine) {
        if (canonicalJson(mine.criteria) !== canonicalJson(v.criteria))
          throw new AppError(
            "CONFLICT",
            `Criteria version ${v.version} in the backup differs from yours. Reset your data before importing.`
          )
        criteriaId.set(v.id, mine.id)
        continue
      }
      const id = sid(v.id)
      await tx.insert(criteriaVersions).values({
        id,
        ownerId: owner,
        version: v.version,
        author: v.author,
        changeNote: v.changeNote,
        criteria: v.criteria,
        createdAt: new Date(v.createdAt),
      })
      criteriaId.set(v.id, id)
    }
    const summary: ImportSummary = {
      patients: 0,
      donors: 0,
      matches: 0,
      decisions: 0,
      skipped: 0,
    }
    const scope = <T extends { id: string }>(r: T) => scopeRecord(owner, r)
    summary.patients = await upsertPatients(
      tx,
      owner,
      backup.patients.map(scope),
      null
    )
    summary.donors = await upsertDonors(
      tx,
      owner,
      backup.donors.map(scope),
      null
    )

    // Records deleted in v1 survive only as snapshots: restore them as soft-deleted rows so FKs hold.
    const known = new Set([
      ...backup.patients.map((p) => p.id),
      ...backup.donors.map((d) => d.id),
    ])
    const now = new Date()
    for (const e of backup.evaluations) {
      const patientSnapshot = scope(e.patientSnapshot)
      const donorSnapshot = scope(e.donorSnapshot)
      if (!known.has(e.patientId))
        await upsertPatients(tx, owner, [patientSnapshot], now)
      if (!known.has(e.donorId))
        await upsertDonors(tx, owner, [donorSnapshot], now)
      const versionId = criteriaId.get(e.criteriaVersionId)
      if (!versionId)
        throw new AppError(
          "VALIDATION",
          "A match result in the backup points at a missing criteria version."
        )
      const [ph, dh] = await putSnapshots(tx, [
        { kind: "patient", data: patientSnapshot },
        { kind: "donor", data: donorSnapshot },
      ])
      const id = sid(e.id)
      const rows = await tx
        .insert(matchResults)
        .values({
          id,
          ownerId: owner,
          runId: null,
          source: "checked",
          patientId: sid(e.patientId),
          donorId: sid(e.donorId),
          patientName:
            `${e.patientSnapshot.identity.firstName} ${e.patientSnapshot.identity.lastName}`.trim(),
          donorCode: e.donorSnapshot.identity.donorId,
          patientSnapshot: ph,
          donorSnapshot: dh,
          criteriaVersionId: versionId,
          engineVersion: e.result.engineVersion,
          pair: e.pair,
          result: e.result,
          overall: e.result.overall,
          blockerCount: e.result.blockers.length,
          missingCount: e.result.missingCount,
          screenKey: null,
          createdBy: e.createdBy || "Unspecified clinician",
          createdAt: new Date(e.createdAt),
        })
        .onConflictDoNothing()
        .returning({ id: matchResults.id })
      if (!rows.length) {
        summary.skipped++
        continue
      }
      summary.matches++
      if (e.decision) {
        await tx
          .insert(decisions)
          .values({
            id: `dec_${id}`,
            matchId: id,
            verdict: e.decision.verdict,
            clinician: e.decision.clinician,
            rationale: e.decision.rationale,
            reasons: e.decision.reasons,
            acknowledgedFindings: e.decision.acknowledgedFindings,
            decidedAt: new Date(e.decision.decidedAt),
          })
          .onConflictDoNothing()
        summary.decisions++
      }
    }
    const subject = new Map(
      [...backup.patients, ...backup.donors, ...backup.evaluations].map(
        (r) => [r.id, sid(r.id)] as const
      )
    )
    for (const a of backup.audit)
      await tx
        .insert(auditLog)
        .values({
          id: sid(a.id),
          ownerId: owner,
          at: new Date(a.at),
          actor: a.actor,
          action: LEGACY_AUDIT_ACTION[a.action] ?? a.action,
          subjectId: subject.get(a.subjectId) ?? a.subjectId,
          summary: a.summary,
        })
        .onConflictDoNothing()
    await appendAudit(tx, {
      owner,
      actor,
      action: "data.imported",
      subjectId: "backup",
      summary: `Imported ${summary.patients} patients, ${summary.donors} donors, ${summary.matches} match results`,
    })
    return summary
  })
}

export type BackupV2 = {
  format: "hla-trans.v2"
  exportedAt: string
  patients: Patient[]
  donors: Donor[]
  criteriaVersions: CriteriaVersion[]
  matches: Array<{
    id: string
    source: string
    patientId: string
    donorId: string
    createdAt: string
    overall: string
  }>
}

export async function exportAll(
  exec: Executor,
  owner: string
): Promise<BackupV2> {
  const [ps, ds, cv, ms] = await Promise.all([
    exec
      .select({ data: patients.data })
      .from(patients)
      .where(and(eq(patients.ownerId, owner), isNull(patients.deletedAt))),
    exec
      .select({ data: donors.data })
      .from(donors)
      .where(and(eq(donors.ownerId, owner), isNull(donors.deletedAt))),
    listCriteriaVersions(exec, owner),
    exec
      .select({
        id: matchResults.id,
        source: matchResults.source,
        patientId: matchResults.patientId,
        donorId: matchResults.donorId,
        createdAt: matchResults.createdAt,
        overall: matchResults.overall,
      })
      .from(matchResults)
      .where(eq(matchResults.ownerId, owner)),
  ])
  return {
    format: "hla-trans.v2",
    exportedAt: new Date().toISOString(),
    patients: ps.map((r) => r.data),
    donors: ds.map((r) => r.data),
    criteriaVersions: cv,
    matches: ms.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() })),
  }
}

/**
 * Deletes everything one owner has, then leaves them the default criteria and one audit entry.
 * Append-only tables accept DELETE only inside a transaction that sets hla.purge (migration 0004).
 * Content-addressed snapshots are shared and stay.
 */
export async function resetAll(
  db: Db,
  owner: string,
  actor: string
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`select set_config('hla.purge', 'on', true)`)
    const mine = tx
      .select({ id: matchResults.id })
      .from(matchResults)
      .where(eq(matchResults.ownerId, owner))
    await tx.delete(decisions).where(inArray(decisions.matchId, mine))
    await tx.delete(matchResults).where(eq(matchResults.ownerId, owner))
    await tx.delete(matchRuns).where(eq(matchRuns.ownerId, owner))
    await tx.delete(criteriaVersions).where(eq(criteriaVersions.ownerId, owner))
    await tx.delete(auditLog).where(eq(auditLog.ownerId, owner))
    await tx.delete(patients).where(eq(patients.ownerId, owner))
    await tx.delete(donors).where(eq(donors.ownerId, owner))
    await tx.execute(sql`select set_config('hla.purge', 'off', true)`)
    await ensureInitialCriteria(tx, owner)
    await appendAudit(tx, {
      owner,
      actor,
      action: "data.reset",
      subjectId: "database",
      summary: "Reset all data",
    })
  })
}

/** Loads the demo dataset (existing ids are kept) and queues a match run per available donor. */
export async function seedDemo(
  db: Db,
  owner: string,
  actor: string
): Promise<{ patients: number; donors: number; runs: number }> {
  return db.transaction(async (tx) => {
    await ensureInitialCriteria(tx, owner)
    const demoDonorList = demoDonors().map((r) => scopeRecord(owner, r))
    const p = await upsertPatients(
      tx,
      owner,
      demoPatients().map((r) => scopeRecord(owner, r)),
      null
    )
    const d = await upsertDonors(tx, owner, demoDonorList, null)
    let runs = 0
    for (const donor of demoDonorList.filter(
      (x) => x.identity.state === "available"
    )) {
      await enqueueRun(tx, {
        owner,
        subjectKind: "donor",
        subjectId: donor.id,
        subjectLabel: donor.identity.donorId,
        trigger: "seed",
        actor,
      })
      runs++
    }
    await appendAudit(tx, {
      owner,
      actor,
      action: "data.seeded",
      subjectId: "demo",
      summary: `Loaded demo dataset (${p} patients, ${d} donors)`,
    })
    return { patients: p, donors: d, runs }
  })
}
