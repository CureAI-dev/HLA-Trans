import { createServerFn } from "@tanstack/react-start"
import { z } from "zod"
import { errorMiddleware, writeMiddleware } from "@/features/shared/middleware"
import {
  completeSocialSignIn,
  signInWithEmail,
  signInWithGoogle,
  signOutCurrent,
  signUpWithEmail,
} from "@/server/auth.server"
import { getDb } from "@/server/db/client.server"
import { saveProfile } from "@/server/repos/profiles.server"
import { currentSession } from "@/server/services/session.server"
import { profileInput } from "@/domain/profile"

const email = z.email("Enter a valid email address.").max(254)
const signInInput = z.object({
  email,
  password: z.string().min(1, "Enter your password.").max(128),
})
const signUpInput = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(200),
  email,
  password: z
    .string()
    .min(8, "Use at least 8 characters.")
    .max(128, "Use at most 128 characters."),
})
export type SignInInput = z.infer<typeof signInInput>
export type SignUpInput = z.infer<typeof signUpInput>

export const sessionFn = createServerFn({ method: "GET" })
  .middleware([errorMiddleware])
  .handler(() => currentSession())

export const signInFn = createServerFn({ method: "POST" })
  .middleware([errorMiddleware])
  .validator(signInInput)
  .handler(({ data }) => signInWithEmail(data.email, data.password))

export const signUpFn = createServerFn({ method: "POST" })
  .middleware([errorMiddleware])
  .validator(signUpInput)
  .handler(({ data }) => signUpWithEmail(data.name, data.email, data.password))

/** Starts Google sign-in. Returns the Google page to send the browser to. */
export const googleSignInFn = createServerFn({ method: "POST" })
  .middleware([errorMiddleware])
  .validator(
    z.object({
      redirect: z
        .string()
        .regex(/^\/(?!\/)/)
        .max(500),
    })
  )
  .handler(({ data }) => signInWithGoogle(data.redirect))

/** Back from Google: trades the one-time verifier for our session cookies. */
export const completeSocialSignInFn = createServerFn({ method: "POST" })
  .middleware([errorMiddleware])
  .validator(z.object({ verifier: z.string().min(1).max(2000) }))
  .handler(({ data }) => completeSocialSignIn(data.verifier))

export const saveProfileFn = createServerFn({ method: "POST" })
  .middleware([writeMiddleware])
  .validator(profileInput)
  .handler(({ data, context }) => saveProfile(getDb(), context.user.id, data))

export const signOutFn = createServerFn({ method: "POST" })
  .middleware([errorMiddleware])
  .handler(() => signOutCurrent())
