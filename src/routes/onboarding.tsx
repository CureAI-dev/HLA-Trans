import { Link, createFileRoute, redirect } from "@tanstack/react-router"
import { z } from "zod"
import { useSaveProfile } from "@/features/auth/auth.mutations"
import { errorMessage, isAppError } from "@/lib/app-error"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { BrandPanel } from "@/components/app/brand-panel"

/** Only same-app paths: never redirect to another origin (e.g. `//evil.example`). */
const safePath = z
  .string()
  .regex(/^\/(?!\/)/)
  .max(500)
  .optional()
  .catch(undefined)

/**
 * First stop after a new user signs in: hospital, department and post. The root guard sends
 * users here until they save it. Users with a profile can come back to change it.
 */
export const Route = createFileRoute("/onboarding")({
  validateSearch: z.object({ redirect: safePath }),
  beforeLoad: ({ context, location }) => {
    if (!context.user)
      throw redirect({ to: "/sign-in", search: { redirect: location.href } })
    return { user: context.user }
  },
  head: () => ({ meta: [{ title: "Your details · Concord" }] }),
  component: OnboardingPage,
})

const FIELDS = [
  {
    name: "hospital",
    label: "Hospital name",
    autoComplete: "organization",
    placeholder: "For example, City General Hospital",
  },
  {
    name: "department",
    label: "Department",
    autoComplete: "off",
    placeholder: "For example, Cardiac Surgery",
  },
  {
    name: "post",
    label: "Post",
    autoComplete: "organization-title",
    placeholder: "For example, Transplant Coordinator",
  },
] as const

function OnboardingPage() {
  const { user } = Route.useRouteContext()
  const search = Route.useSearch()
  const editing = user.profile !== null
  const save = useSaveProfile(search.redirect ?? "/")
  const issues = isAppError(save.error) ? save.error.issues : {}
  const formError =
    save.error && Object.keys(issues).length === 0
      ? errorMessage(save.error, "Could not save your details. Try again.")
      : null
  const firstName = user.name.split(" ")[0]

  return (
    <ScrollArea className="h-dvh">
      <main className="grid min-h-dvh bg-background md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <BrandPanel />
        <section className="flex items-center px-4 py-10 sm:px-10 md:justify-center md:px-16">
          <div className="w-full max-w-[22rem]">
            {!editing && (
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                One last step
              </p>
            )}
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-balance">
              {editing ? "Your details" : `Welcome, ${firstName}`}
            </h1>
            <p className="mt-2 text-sm text-pretty text-muted-foreground">
              {editing
                ? "Change where you work and your post. Your records stay the same."
                : "Tell us where you work. Your records are private to your account."}
            </p>
            <form
              noValidate
              className="mt-8"
              onSubmit={(event) => {
                event.preventDefault()
                const form = new FormData(event.currentTarget)
                const value = (key: string) => String(form.get(key) ?? "")
                save.mutate({
                  hospital: value("hospital"),
                  department: value("department"),
                  post: value("post"),
                })
              }}
            >
              <FieldGroup>
                {FIELDS.map((f, i) => (
                  <Field key={f.name}>
                    <FieldLabel htmlFor={f.name}>{f.label}</FieldLabel>
                    <Input
                      id={f.name}
                      name={f.name}
                      autoComplete={f.autoComplete}
                      placeholder={f.placeholder}
                      defaultValue={user.profile?.[f.name] ?? ""}
                      autoFocus={i === 0}
                      maxLength={120}
                      required
                      className="h-10"
                    />
                    <FieldError>{issues[f.name]}</FieldError>
                  </Field>
                ))}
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
                  disabled={save.isPending}
                >
                  {save.isPending
                    ? "Saving…"
                    : editing
                      ? "Save changes"
                      : "Continue"}
                </Button>
                {editing && (
                  <Button
                    variant="ghost"
                    size="lg"
                    className="h-10"
                    render={<Link to={search.redirect ?? "/"} />}
                  >
                    Cancel
                  </Button>
                )}
              </FieldGroup>
            </form>
          </div>
        </section>
      </main>
    </ScrollArea>
  )
}
