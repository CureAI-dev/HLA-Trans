import { currentUser } from "../auth.server"
import type { SessionUser } from "../auth.server"
import { getDb } from "../db/client.server"
import { getProfile } from "../repos/profiles.server"
import type { UserProfile } from "@/domain/profile"

export type Session = SessionUser & {
  /** Null until the user finishes onboarding. */
  profile: UserProfile | null
}

/** The signed-in user with their onboarding profile, or null when signed out. */
export async function currentSession(): Promise<Session | null> {
  const user = await currentUser()
  if (!user) return null
  return { ...user, profile: await getProfile(getDb(), user.id) }
}
