import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"
import { readMiddleware, writeMiddleware } from "@/features/shared/middleware"
import {
  ABO_VALUES,
  CANDIDATE_STATE_VALUES,
  URGENCY_STATUS_VALUES,
} from "@/domain/options"
import { patientSchema } from "@/domain/schema"
import { getDb } from "@/server/db/client.server"
import {
  getPatient,
  listPatients,
  patientStats,
  softDeletePatient,
  updatePatient,
} from "@/server/repos/patients.server"
import {
  createPatientWithRun,
  rerunForPatient,
} from "@/server/services/records.server"

/** The filters shared by the list and its KPI counts (no paging or sort). */
export const patientFilter = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  state: z.enum(CANDIDATE_STATE_VALUES).optional().catch(undefined),
  abo: z.enum(ABO_VALUES).optional().catch(undefined),
  urgency: z.enum(URGENCY_STATUS_VALUES).optional().catch(undefined),
  flag: z.enum(["urgent", "mcs", "sensitized"]).optional().catch(undefined),
})
export type PatientFilter = z.infer<typeof patientFilter>
export const patientListSearch = patientFilter.extend({
  sort: z.enum(["updated", "name", "listed"]).optional().catch(undefined),
  cursor: z.string().max(600).optional().catch(undefined),
})
export type PatientListSearch = z.infer<typeof patientListSearch>
const idInput = z.object({ id: z.string().min(1).max(64) })

export const listPatientsFn = createServerFn({ method: "GET" })
  .middleware([readMiddleware])
  .validator(patientListSearch)
  .handler(({ data, context }) => listPatients(getDb(), context.owner, data))

export const patientStatsFn = createServerFn({ method: "GET" })
  .middleware([readMiddleware])
  .validator(patientFilter)
  .handler(({ data, context }) => patientStats(getDb(), context.owner, data))

export const getPatientFn = createServerFn({ method: "GET" })
  .middleware([readMiddleware])
  .validator(idInput)
  .handler(({ data, context }) => getPatient(getDb(), context.owner, data.id))

export const createPatientFn = createServerFn({ method: "POST" })
  .middleware([writeMiddleware])
  .validator(patientSchema)
  .handler(({ data, context }) =>
    createPatientWithRun(getDb(), context.owner, data, context.actor)
  )

export const updatePatientFn = createServerFn({ method: "POST" })
  .middleware([writeMiddleware])
  .validator(
    z.object({
      patient: patientSchema,
      expectedVersion: z.number().int().min(1),
    })
  )
  .handler(({ data, context }) =>
    updatePatient(
      getDb(),
      context.owner,
      data.patient,
      data.expectedVersion,
      context.actor
    )
  )

export const deletePatientFn = createServerFn({ method: "POST" })
  .middleware([writeMiddleware])
  .validator(idInput)
  .handler(({ data, context }) =>
    softDeletePatient(getDb(), context.owner, data.id, context.actor)
  )

export const rerunPatientFn = createServerFn({ method: "POST" })
  .middleware([writeMiddleware])
  .validator(idInput)
  .handler(({ data, context }) =>
    rerunForPatient(getDb(), context.owner, data.id, context.actor)
  )
