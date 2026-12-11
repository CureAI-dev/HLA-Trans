import { useState } from "react"
import { createFileRoute, redirect } from "@tanstack/react-router"
import { z } from "zod"
import {
  useGoogleSignIn,
  useSignIn,
  useSignUp,
} from "@/features/auth/auth.mutations"
import { completeSocialSignInFn } from "@/features/auth/auth.functions"
import { authKeys } from "@/features/auth/auth.queries"
import { errorMessage, isAppError } from "@/lib/app-error"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { BrandPanel } from "@/components/app/brand-panel"
import { GoogleIcon } from "@/components/app/google-icon"
import { Badge } from "@/components/ui/badge"

/** Off until our own Google OAuth app is set up in Neon Auth (shared dev keys only for now). */
const GOOGLE_SIGN_IN_ENABLED = false as boolean

/** Only same-app paths: never redirect to another origin (e.g. `//evil.example`). */
const safePath = z
  .string()
  .regex(/^\/(?!\/)/)
  .max(500)
  .optional()
  .catch(undefined)

export const Route = createFileRoute("/sign-in")({
  validateSearch: z.object({
    redirect: safePath,
    /** Set by Neon Auth when Google sends the browser back here. */
    neon_auth_session_verifier: z
      .string()
      .max(2000)
      .optional()
      .catch(undefined),
    googleFailed: z.boolean().optional().catch(undefined),
  }),
  beforeLoad: async ({ context, search }) => {
    const target = search.redirect ?? "/"
    if (context.user) throw redirect({ to: target })
    const verifier = search.neon_auth_session_verifier
    if (!verifier) return
    try {
      await completeSocialSignInFn({ data: { verifier } })
    } catch {
      throw redirect({
        to: "/sign-in",
        search: { redirect: search.redirect, googleFailed: true },
        replace: true,
      })
    }
    // The root guard cached "signed out"; drop it so the next check sees the new session.
    context.queryClient.removeQueries({ queryKey: authKeys.session() })
    throw redirect({ to: target, replace: true })
  },
  head: () => ({ meta: [{ title: "Sign in · Concord" }] }),
  component: SignInPage,
})

type Mode = "sign-in" | "sign-up"

function SignInPage() {
  const search = Route.useSearch()
  const target = search.redirect ?? "/"
  const [mode, setMode] = useState<Mode>("sign-in")
  const signIn = useSignIn(target)
  const signUp = useSignUp(target)
  const google = useGoogleSignIn(target)
  const active = mode === "sign-in" ? signIn : signUp
  const issues = isAppError(active.error) ? active.error.issues : {}
  const formError =
    active.error && Object.keys(issues).length === 0
      ? errorMessage(active.error, "Sign-in failed. Try again.")
      : null
  const googleError = google.error
    ? errorMessage(google.error, "Google sign-in failed. Try again.")
    : search.googleFailed
      ? "Google sign-in did not finish. Try again."
      : null

  return (
    <ScrollArea className="h-dvh">
      <main className="grid min-h-dvh bg-background md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <BrandPanel />
        <section className="flex items-center px-4 py-10 sm:px-10 md:justify-center md:px-16">
          <div className="w-full max-w-[22rem]">
            <h1 className="text-2xl font-semibold tracking-tight text-balance">
              {mode === "sign-in" ? "Sign in" : "Create your account"}
            </h1>
            <p className="mt-2 text-sm text-pretty text-muted-foreground">
              {mode === "sign-in"
                ? GOOGLE_SIGN_IN_ENABLED
                  ? "Use Google, or the email and password you registered with."
                  : "Use the email and password you registered with."
                : "Your name is recorded on every change and decision you make."}
            </p>
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="mt-8 h-10 w-full gap-2.5"
              disabled={
                !GOOGLE_SIGN_IN_ENABLED || google.isPending || google.isSuccess
              }
              onClick={() => google.mutate()}
            >
              <GoogleIcon className="size-4" />
              {google.isPending || google.isSuccess
                ? "Opening Google…"
                : "Continue with Google"}
              {!GOOGLE_SIGN_IN_ENABLED && (
                <Badge variant="secondary" className="ml-1">
                  Coming soon
                </Badge>
              )}
            </Button>
            {googleError && (
              <p
                role="alert"
                className="mt-3 border-l-2 border-destructive pl-3 text-sm text-destructive"
              >
                {googleError}
              </p>
            )}
            <FieldSeparator className="my-6">or use email</FieldSeparator>
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault()
                const form = new FormData(event.currentTarget)
                const value = (key: string) => String(form.get(key) ?? "")
                if (mode === "sign-in")
                  signIn.mutate({
                    email: value("email"),
                    password: value("password"),
                  })
                else
                  signUp.mutate({
                    name: value("name"),
                    email: value("email"),
                    password: value("password"),
                  })
              }}
            >
              <FieldGroup>
                {mode === "sign-up" && (
                  <Field>
                    <FieldLabel htmlFor="name">Full name</FieldLabel>
                    <Input
                      id="name"
                      name="name"
                      autoComplete="name"
                      required
                      className="h-10"
                    />
                    <FieldError>{issues.name}</FieldError>
                  </Field>
                )}
                <Field>
                  <FieldLabel htmlFor="email">Email</FieldLabel>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    className="h-10"
                  />
                  <FieldError>{issues.email}</FieldError>
                </Field>
                <Field>
                  <FieldLabel htmlFor="password">Password</FieldLabel>
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete={
                      mode === "sign-in" ? "current-password" : "new-password"
                    }
                    required
                    className="h-10"
                  />
                  <FieldError>{issues.password}</FieldError>
                </Field>
                {formError && (
                  <p
                    role="alert"
                    className="border-l-2 border-destructive pl-3 text-sm text-destructive"
                  >
                    {formError}
                  </p>
                )}
                <Button
                  type="submit"
                  size="lg"
                  className="h-10"
                  disabled={active.isPending}
                >
                  {active.isPending
                    ? mode === "sign-in"
                      ? "Signing in…"
                      : "Creating account…"
                    : mode === "sign-in"
                      ? "Sign in"
                      : "Create account"}
                </Button>
              </FieldGroup>
            </form>
            <p className="mt-8 border-t pt-6 text-sm text-muted-foreground">
              {mode === "sign-in" ? "New to Concord? " : "Already registered? "}
              <Button
                type="button"
                variant="link"
                className="h-auto p-0 text-sm font-medium"
                onClick={() => {
                  signIn.reset()
                  signUp.reset()
                  setMode(mode === "sign-in" ? "sign-up" : "sign-in")
                }}
              >
                {mode === "sign-in" ? "Create an account" : "Sign in instead"}
              </Button>
            </p>
          </div>
        </section>
      </main>
    </ScrollArea>
  )
}
