import Link from "next/link";
import { FEATURES, featureTile } from "@/components/site/features";
import { LegalLinks } from "@/components/site/legal-page";
import { ScrollLink } from "@/components/site/scroll-link";
import { SiteHeader, Wordmark } from "@/components/site/site-header";
import { scriptFont as script } from "@/lib/fonts";
import { cn } from "@/lib/utils";

const CORAL = "text-[#f2645e]";

export default function Home() {
  return (
    <div className="min-h-svh overflow-x-clip bg-white text-[#374151] dark:bg-background dark:text-foreground">
      <SiteHeader />

      <section className="mx-auto max-w-6xl px-4 pt-14 text-center sm:px-6">
        <h1
          className={cn(
            script.className,
            "text-[3.4rem] leading-[0.95] text-[#111827] sm:text-7xl lg:text-[6.5rem] dark:text-foreground",
          )}
        >
          One CRM, <span className={CORAL}>Every Project</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-pretty sm:text-xl sm:leading-relaxed">
          <strong className="font-semibold text-[#1f2937] dark:text-foreground">
            Multi-project CRM
          </strong>{" "}
          to capture leads, never miss a follow-up and turn enquiries into
          customers.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-4">
          <Link
            href="/sign-up"
            className="rounded-xl border border-[#115e59] bg-[#0f766e] px-6 py-3 text-lg font-medium text-white shadow-md transition hover:-translate-y-px hover:bg-[#115e59]"
          >
            Get Started
          </Link>
          <Link
            href="/sign-in"
            className="rounded-lg bg-[#f1f2f4] px-6 py-3 text-lg font-medium text-[#0f766e] transition hover:bg-[#e7e9ed] dark:bg-secondary dark:text-foreground"
          >
            Sign in
          </Link>
        </div>
        <p className="mt-5 text-[15px]">
          Ready in under a minute, with a branded login page for each project.{" "}
          <ScrollLink
            href="#features"
            className="font-medium text-[#0f766e] hover:underline dark:text-primary"
          >
            See why
          </ScrollLink>
        </p>
      </section>

      <section
        id="features"
        className="mt-16 -scroll-mt-10 bg-[#f1f2f4] pb-10 md:pb-16 dark:bg-muted"
      >
        <div className="mx-auto max-w-6xl px-4 pt-20 sm:px-6">
          <h2 className="text-center text-3xl font-semibold tracking-tight text-[#111827] sm:text-5xl dark:text-foreground">
            Everything your team needs,{" "}
            <span
              className={cn(
                script.className,
                "relative inline-block text-[1.25em] font-normal text-[#0f766e] dark:text-primary",
              )}
            >
              nothing it doesn&apos;t
              <svg
                viewBox="0 0 300 16"
                preserveAspectRatio="none"
                className="absolute -bottom-2 left-0 h-3 w-full"
                aria-hidden
              >
                <path
                  d="M3 11 Q150 1 297 9"
                  className="fill-none stroke-[#f2645e] stroke-[4]"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </h2>
          <p className="mx-auto mt-6 max-w-2xl text-center text-lg">
            Spin up a separate, fully isolated CRM for each business in under a
            minute — with its own pipeline, team, branches and branded login
            page.
          </p>

          <div className="-mx-4 mt-14 overflow-hidden mask-x-from-90% mask-x-to-100% motion-reduce:overflow-x-auto sm:mx-0 sm:overflow-visible sm:mask-none">
            <div className="flex w-max items-start animate-marquee hover:[animation-play-state:paused] motion-reduce:animate-none sm:grid sm:w-auto sm:animate-none sm:grid-cols-2 sm:gap-x-8 sm:gap-y-12 lg:grid-cols-4">
              {[...FEATURES, ...FEATURES].map((f, i) => (
                <div
                  key={`${f.id}-${i}`}
                  id={i < FEATURES.length ? f.id : undefined}
                  aria-hidden={i >= FEATURES.length || undefined}
                  className={cn(
                    "mr-6 flex w-64 shrink-0 scroll-mt-28 flex-col items-center rounded-xl p-2 text-center target:bg-white target:shadow-md target:ring-1 target:ring-[#0f766e]/20 sm:mr-0 sm:w-auto dark:target:bg-card",
                    i >= FEATURES.length && "motion-reduce:hidden sm:hidden",
                  )}
                >
                  <span
                    className="grid size-16 place-items-center rounded-2xl text-white shadow-md"
                    style={featureTile(f.color)}
                  >
                    <f.icon className="size-7" />
                  </span>
                  <h3 className="mt-4 text-lg font-semibold text-[#111827] dark:text-foreground">
                    {f.title}
                  </h3>
                  <p className="mt-1 text-[15px] leading-relaxed">{f.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="px-4 py-16 text-center sm:px-6">
        <h2
          className={cn(
            script.className,
            "text-5xl leading-tight text-[#111827] sm:text-7xl dark:text-foreground",
          )}
        >
          Unleash your <span className={CORAL}>growth</span> potential
        </h2>
        <div className="mt-8 flex flex-wrap justify-center gap-4">
          <Link
            href="/sign-up"
            className="rounded-lg border border-[#115e59] bg-[#0f766e] px-8 py-4 text-lg font-medium text-white shadow-md transition hover:-translate-y-px hover:bg-[#115e59]"
          >
            Create your first project
          </Link>
        </div>
        <p className="mt-5 text-[15px]">
          Leads, follow-ups, appointments and reports — for every business you
          run.
        </p>
      </section>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm sm:px-6">
          <Wordmark className="text-2xl" />
          <span className="text-muted-foreground">
            One CRM for all your projects
          </span>
          <LegalLinks />
        </div>
      </footer>
    </div>
  );
}
