import { eq } from "drizzle-orm"
import { userProfiles } from "../db/schema.server"
import type { Executor } from "../db/client.server"
import { first } from "./sql.server"
import { profileInput } from "@/domain/profile"
import type { ProfileInput, UserProfile } from "@/domain/profile"

export async function getProfile(
  exec: Executor,
  userId: string
): Promise<UserProfile | null> {
  const row = first(
    await exec
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.userId, userId))
  )
  if (!row) return null
  return {
    hospital: row.hospital,
    department: row.department,
    post: row.post,
    updatedAt: row.updatedAt.toISOString(),
  }
}

/** Creates the profile on first save (onboarding) and overwrites it after that. */
export async function saveProfile(
  exec: Executor,
  userId: string,
  input: ProfileInput
): Promise<UserProfile> {
  const values = profileInput.parse(input)
  const now = new Date()
  await exec
    .insert(userProfiles)
    .values({ userId, ...values, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: userProfiles.userId,
      set: { ...values, updatedAt: now },
    })
  return { ...values, updatedAt: now.toISOString() }
}
