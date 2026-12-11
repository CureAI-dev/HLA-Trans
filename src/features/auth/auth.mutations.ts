import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useRouter } from "@tanstack/react-router"
import {
  googleSignInFn,
  saveProfileFn,
  signInFn,
  signOutFn,
  signUpFn,
} from "./auth.functions"
import type { SignInInput, SignUpInput } from "./auth.functions"
import { authQueries } from "./auth.queries"
import type { ProfileInput } from "@/domain/profile"

/**
 * After any session change, drop every cached query (they belong to the previous user).
 * The new session is loaded before navigating, so the root guard answers from cache and
 * sends a user without a profile straight to onboarding: no half-loaded page in between.
 */
function useResetSession() {
  const queryClient = useQueryClient()
  const router = useRouter()
  return async (to: string) => {
    queryClient.clear()
    const session = await queryClient.fetchQuery(authQueries.session())
    if (session && !session.profile)
      await router.navigate({
        to: "/onboarding",
        search: { redirect: to },
        replace: true,
      })
    else await router.navigate({ to, replace: true })
    await router.invalidate()
  }
}

export function useSignIn(redirectTo: string) {
  const reset = useResetSession()
  return useMutation({
    mutationFn: (data: SignInInput) => signInFn({ data }),
    onSuccess: () => reset(redirectTo),
    meta: { silent: true },
  })
}

export function useSignUp(redirectTo: string) {
  const reset = useResetSession()
  return useMutation({
    mutationFn: (data: SignUpInput) => signUpFn({ data }),
    onSuccess: () => reset(redirectTo),
    meta: { silent: true },
  })
}

/** Leaves the app for Google; the browser comes back to /sign-in with a verifier. */
export function useGoogleSignIn(redirectTo: string) {
  return useMutation({
    mutationFn: () => googleSignInFn({ data: { redirect: redirectTo } }),
    onSuccess: ({ url }) => window.location.assign(url),
    meta: { silent: true },
  })
}

export function useSaveProfile(redirectTo: string) {
  const queryClient = useQueryClient()
  const router = useRouter()
  return useMutation({
    mutationFn: (data: ProfileInput) => saveProfileFn({ data }),
    onSuccess: async (profile) => {
      // The root guard reads this cache entry; update it so it sees the new profile at once.
      queryClient.setQueryData(authQueries.session().queryKey, (session) =>
        session ? { ...session, profile } : session
      )
      await router.navigate({ to: redirectTo, replace: true })
    },
    meta: { silent: true },
  })
}

export function useSignOut() {
  const reset = useResetSession()
  return useMutation({
    mutationFn: () => signOutFn(),
    onSuccess: () => reset("/sign-in"),
    meta: { errorTitle: "Sign-out failed" },
  })
}
