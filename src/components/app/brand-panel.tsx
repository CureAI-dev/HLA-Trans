import { ConcordMark } from "./concord-logo"

const HALF =
  "M51 36 C47 30 41 27 34.5 27 C24.5 27 19 35.5 19 46 C19 63 33 80 51 100"

/** Deep teal in both themes: the brand field, not a themed surface. Used by sign-in and onboarding. */
export function BrandPanel() {
  return (
    <aside className="relative flex flex-col justify-between gap-8 overflow-hidden bg-[#0a4f5c] px-4 py-6 text-[#e8f3f4] sm:px-10 md:py-10">
      <div className="flex items-center gap-2.5 text-base font-semibold">
        <ConcordMark className="size-6 md:hidden" />
        Concord
      </div>
      <svg
        viewBox="12 20 104 88"
        aria-hidden="true"
        className="hidden w-[min(78%,26rem)] self-center text-[#9fd3da] md:block"
      >
        <g
          fill="none"
          stroke="currentColor"
          strokeWidth="5"
          strokeLinecap="round"
        >
          <g className="concord-half-left">
            <path d={HALF} />
          </g>
          <g className="concord-half-right">
            <path d={HALF} transform="translate(128 0) scale(-1 1)" />
          </g>
        </g>
      </svg>
      <div className="max-w-[26rem] space-y-4">
        <p className="text-lg leading-snug font-light text-pretty md:text-2xl">
          Check donor hearts against waiting patients, and record who decided
          what, and why.
        </p>
        <p className="text-xs leading-relaxed text-[#9fc4c9]">
          Demo environment. Every patient and donor here is made up. Do not
          enter real patient information.
        </p>
      </div>
    </aside>
  )
}
