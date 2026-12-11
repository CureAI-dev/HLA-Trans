import { z } from "zod"

const part = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `Enter your ${label}.`)
    .max(120, `Use at most 120 characters.`)

/** What a new user tells us before they start: shown next to their name in the app. */
export const profileInput = z.object({
  hospital: part("hospital name"),
  department: part("department"),
  post: part("post"),
})
export type ProfileInput = z.infer<typeof profileInput>
export type UserProfile = ProfileInput & { updatedAt: string }
