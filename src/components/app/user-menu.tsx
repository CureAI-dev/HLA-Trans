import { Link, getRouteApi, useRouterState } from "@tanstack/react-router"
import { useSignOut } from "@/features/auth/auth.mutations"
import { Button } from "@/components/ui/button"

const rootRoute = getRouteApi("__root__")

export function UserMenu() {
  const { user } = rootRoute.useRouteContext()
  const signOut = useSignOut()
  const here = useRouterState({ select: (s) => s.location.href })
  if (!user) return null
  const profile = user.profile
  return (
    <div className="flex items-center gap-2">
      <Link
        to="/onboarding"
        search={{ redirect: here }}
        title={`${user.email}. Change your details.`}
        className="hidden min-w-0 flex-col items-end text-right leading-tight hover:underline sm:flex"
      >
        <span className="text-sm text-muted-foreground">{user.name}</span>
        {profile && (
          <span className="max-w-56 truncate text-xs text-muted-foreground/80">
            {profile.post} · {profile.hospital}
          </span>
        )}
      </Link>
      <Button
        variant="ghost"
        size="sm"
        disabled={signOut.isPending}
        onClick={() => signOut.mutate()}
      >
        Sign out
      </Button>
    </div>
  )
}
