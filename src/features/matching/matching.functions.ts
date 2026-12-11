import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"
import { isoDay } from "@/features/shared/search"
import { readMiddleware, writeMiddleware } from "@/features/shared/middleware"
import { getDb } from "@/server/db/client.server"
import {
  getRun,
  listActiveRuns,
  listRunHistory,
  requestCancel,
} from "@/server/repos/runs.server"

export const runHistorySearch = z.object({
  status: z
    .enum(["queued", "running", "succeeded", "failed", "cancelled"])
    .optional()
    .catch(undefined),
  subjectKind: z.enum(["patient", "donor"]).optional().catch(undefined),
  subjectId: z.string().max(64).optional().catch(undefined),
  from: isoDay.optional().catch(undefined),
  to: isoDay.optional().catch(undefined),
  cursor: z.string().max(600).optional().catch(undefined),
})
export type RunHistorySearch = z.infer<typeof runHistorySearch>
const idInput = z.object({ id: z.string().min(1).max(64) })

export const activeRunsFn = createServerFn({ method: "GET" })
  .middleware([readMiddleware])
  .handler(({ context }) => listActiveRuns(getDb(), context.owner))

export const runHistoryFn = createServerFn({ method: "GET" })
  .middleware([readMiddleware])
  .validator(runHistorySearch)
  .handler(({ data, context }) => listRunHistory(getDb(), context.owner, data))

export const getRunFn = createServerFn({ method: "GET" })
  .middleware([readMiddleware])
  .validator(idInput)
  .handler(({ data, context }) => getRun(getDb(), context.owner, data.id))

export const cancelRunFn = createServerFn({ method: "POST" })
  .middleware([writeMiddleware])
  .validator(idInput)
  .handler(({ data, context }) =>
    requestCancel(getDb(), context.owner, data.id, context.actor)
  )
