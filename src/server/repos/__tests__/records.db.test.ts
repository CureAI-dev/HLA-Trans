import { afterAll, beforeEach, describe, expect, it } from "vitest"
import { closeTestDb, resetTestDb, testDb } from "../../db/test-db.server"
import {
  getPatient,
  insertPatient,
  listPatients,
  softDeletePatient,
  updatePatient,
  activePatients,
} from "../patients.server"
import {
  availableDonors,
  getDonor,
  insertDonor,
  softDeleteDonor,
  updateDonor,
} from "../donors.server"
import { putSnapshots } from "../snapshots.server"
import { donor, patient } from "@/domain/__tests__/builders"
import { AppError } from "@/lib/app-error"

/** Owner of every record a test writes (the Neon Auth user id in the app). */
const OWNER = "user_test"

describe("patients repository", () => {
  beforeEach(resetTestDb)
  afterAll(closeTestDb)
  const actor = "Dr Ada Okafor"

  it("inserts, reads and lists with summary columns only", async () => {
    const db = testDb()
    const p = patient({
      id: "pat_a",
      identity: { firstName: "Maya", lastName: "Chen", mrn: "MRN-1" },
    })
    await insertPatient(db, OWNER, p, actor)
    const got = await getPatient(db, OWNER, "pat_a")
    expect(got.version).toBe(1)
    expect(got.record.identity.lastName).toBe("Chen")
    const page = await listPatients(db, OWNER, { q: "chen" })
    expect(page.items.map((r) => r.fullName)).toEqual(["Maya Chen"])
    expect(page.items[0]).not.toHaveProperty("data")
  })

  it("hides a patient from every other owner", async () => {
    const db = testDb()
    const p = patient({ id: "pat_private" })
    await insertPatient(db, OWNER, p, actor)
    const other = "user_other"
    expect((await listPatients(db, other, {})).items).toHaveLength(0)
    await expect(getPatient(db, other, p.id)).rejects.toMatchObject({
      code: "NOT_FOUND",
    })
    await expect(
      updatePatient(db, other, { ...p, notes: "x" }, 1, actor)
    ).rejects.toMatchObject({ code: "NOT_FOUND" })
    await expect(
      softDeletePatient(db, other, p.id, actor)
    ).rejects.toMatchObject({ code: "NOT_FOUND" })
    expect(await activePatients(db, other)).toHaveLength(0)
    expect((await getPatient(db, OWNER, p.id)).version).toBe(1)
  })

  it("rejects a stale version with CONFLICT", async () => {
    const db = testDb()
    const p = patient({ id: "pat_b" })
    await insertPatient(db, OWNER, p, actor)
    await updatePatient(db, OWNER, { ...p, notes: "one" }, 1, actor)
    await expect(
      updatePatient(db, OWNER, { ...p, notes: "two" }, 1, actor)
    ).rejects.toMatchObject({ code: "CONFLICT" })
  })

  it("soft-deletes: hidden from lists and candidate sets, NOT_FOUND on read", async () => {
    const db = testDb()
    await insertPatient(
      db,
      OWNER,
      patient({ id: "pat_c", listing: { state: "active" } }),
      actor
    )
    await softDeletePatient(db, OWNER, "pat_c", actor)
    expect((await listPatients(db, OWNER, {})).items).toHaveLength(0)
    expect(await activePatients(db, OWNER)).toHaveLength(0)
    await expect(getPatient(db, OWNER, "pat_c")).rejects.toBeInstanceOf(
      AppError
    )
  })

  it("paginates by keyset without gaps or duplicates", async () => {
    const db = testDb()
    for (let i = 0; i < 7; i++)
      await insertPatient(db, OWNER, patient({ id: `pat_${i}` }), actor)
    const seen: string[] = []
    let cursor: string | undefined
    do {
      const page = await listPatients(db, OWNER, { cursor, limit: 3 })
      seen.push(...page.items.map((r) => r.id))
      cursor = page.nextCursor ?? undefined
    } while (cursor)
    expect(new Set(seen).size).toBe(7)
  })

  it("deduplicates snapshots by content", async () => {
    const db = testDb()
    const p = patient({ id: "pat_s" })
    const [a, b] = await putSnapshots(db, [
      { kind: "patient", data: p },
      { kind: "patient", data: structuredClone(p) },
    ])
    expect(a).toBe(b)
  })
})

describe("donors repository", () => {
  beforeEach(resetTestDb)
  afterAll(closeTestDb)
  const actor = "Dr Ada Okafor"

  it("rejects a stale version with CONFLICT", async () => {
    const db = testDb()
    const d = donor({ id: "don_b" })
    await insertDonor(db, OWNER, d, actor)
    const updated = await updateDonor(
      db,
      OWNER,
      { ...d, notes: "one" },
      1,
      actor
    )
    expect(updated.version).toBe(2)
    await expect(
      updateDonor(db, OWNER, { ...d, notes: "two" }, 1, actor)
    ).rejects.toMatchObject({ code: "CONFLICT" })
  })

  it("soft-deletes: hidden from candidate sets, NOT_FOUND on read", async () => {
    const db = testDb()
    await insertDonor(
      db,
      OWNER,
      donor({ id: "don_c", identity: { state: "available" } }),
      actor
    )
    expect(await availableDonors(db, OWNER)).toHaveLength(1)
    await softDeleteDonor(db, OWNER, "don_c", actor)
    expect(await availableDonors(db, OWNER)).toHaveLength(0)
    await expect(getDonor(db, OWNER, "don_c")).rejects.toMatchObject({
      code: "NOT_FOUND",
    })
  })
})
