import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { closeTestDb, resetTestDb, testDb } from "../../db/test-db.server"
import {
  exportAll,
  importBackup,
  resetAll,
  scopedId,
  seedDemo,
} from "../data.server"
import { listMatches } from "../matches.server"
import { listPatients } from "../patients.server"
import { evaluate } from "@/domain/engine"
import { DEFAULT_CRITERIA } from "@/domain/criteria"
import { defaultPairInputs } from "@/domain/factories"
import { donor, patient } from "@/domain/__tests__/builders"

/** Owner of every record a test writes (the Neon Auth user id in the app). */
const OWNER = "user_test"

const at = "2026-11-10T10:00:00.000Z"
function legacyBackup() {
  const p = patient({ id: "pat_legacy" })
  const gone = patient({ id: "pat_deleted" }) // deleted in the old app; only its snapshot survives
  const d = donor({ id: "don_legacy" })
  const ev = (id: string, pt: typeof p) => ({
    id,
    createdAt: at,
    createdBy: "Dr Old",
    patientId: pt.id,
    donorId: d.id,
    patientSnapshot: pt,
    donorSnapshot: d,
    criteriaVersionId: "criteria-v1",
    criteriaVersion: 1,
    criteriaSnapshot: DEFAULT_CRITERIA,
    pair: defaultPairInputs(),
    result: evaluate({
      patient: pt,
      donor: d,
      pair: defaultPairInputs(),
      criteria: DEFAULT_CRITERIA,
      now: new Date(at),
    }),
    decision: null,
  })
  return {
    schemaVersion: 1,
    clinicianName: "Dr Old",
    patients: [p],
    donors: [d],
    evaluations: [ev("evl_1", p), ev("evl_2", gone)],
    criteriaVersions: [
      {
        id: "criteria-v1",
        version: 1,
        createdAt: at,
        author: "System",
        changeNote: "Initial",
        criteria: DEFAULT_CRITERIA,
      },
    ],
    audit: [
      {
        id: "aud_old",
        at,
        actor: "Dr Old",
        action: "evaluation.created",
        subjectId: "evl_1",
        summary: "x",
      },
    ],
  }
}

describe("data import/export", () => {
  beforeEach(resetTestDb)
  afterAll(closeTestDb)

  it("imports a v1 localStorage backup under owner-scoped ids, and is idempotent", async () => {
    const db = testDb()
    const first = await importBackup(db, OWNER, legacyBackup(), "Dr New")
    expect(first).toMatchObject({ patients: 1, donors: 1, matches: 2 })
    expect((await listPatients(db, OWNER, {})).items.map((r) => r.id)).toEqual([
      scopedId(OWNER, "pat_legacy"),
    ]) // deleted one stays hidden
    expect((await listMatches(db, OWNER, {})).items).toHaveLength(2)
    const second = await importBackup(db, OWNER, legacyBackup(), "Dr New")
    expect(second).toMatchObject({ patients: 0, donors: 0, matches: 0 })
  })

  it("rejects an invalid backup without writing", async () => {
    const db = testDb()
    await expect(
      importBackup(db, OWNER, { schemaVersion: 1 }, "Dr New")
    ).rejects.toBeTruthy()
    expect((await listPatients(db, OWNER, {})).items).toHaveLength(0)
  })

  it("exports what it imported and resets to a single criteria version", async () => {
    const db = testDb()
    await importBackup(db, OWNER, legacyBackup(), "Dr New")
    const out = await exportAll(db, OWNER)
    expect(out.patients.map((p) => p.id)).toContain(
      scopedId(OWNER, "pat_legacy")
    )
    await resetAll(db, OWNER, "Dr New")
    const after = await exportAll(db, OWNER)
    expect(after.patients).toHaveLength(0)
    expect(after.criteriaVersions).toHaveLength(1)
  })

  it("keeps each owner's data apart: two users import the same backup and seed the demo", async () => {
    const db = testDb()
    const other = "user_other"
    await importBackup(db, OWNER, legacyBackup(), "Dr New")
    const second = await importBackup(db, other, legacyBackup(), "Dr Other")
    expect(second).toMatchObject({ patients: 1, donors: 1, matches: 2 })
    await seedDemo(db, OWNER, "Dr New")
    await seedDemo(db, other, "Dr Other")
    const mine = (await listPatients(db, OWNER, { limit: 200 })).items
    const theirs = (await listPatients(db, other, { limit: 200 })).items
    expect(mine.length).toBe(theirs.length)
    const theirIds = new Set(theirs.map((r) => r.id))
    expect(mine.some((r) => theirIds.has(r.id))).toBe(false)

    // A reset only touches the owner who asked for it.
    await resetAll(db, OWNER, "Dr New")
    expect((await exportAll(db, OWNER)).patients).toHaveLength(0)
    expect((await exportAll(db, other)).patients.length).toBe(theirs.length)
    expect((await listMatches(db, other, {})).items.length).toBeGreaterThan(0)
  })
})
