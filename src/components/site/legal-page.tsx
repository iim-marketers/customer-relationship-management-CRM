import Link from "next/link";
import { SiteHeader } from "@/components/site/site-header";
import { LEGAL } from "@/lib/legal";

export function LegalPage({ title, intro, children }: { title: string; intro: string; children: React.ReactNode }) {
  return (
    <div className="min-h-svh bg-white text-[#374151] dark:bg-background dark:text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 pt-10 pb-20 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight text-[#111827] sm:text-4xl dark:text-foreground">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last updated {LEGAL.updated}</p>
        <p className="mt-6 leading-relaxed">{intro}</p>
        <div className="mt-10 space-y-10">{children}</div>
      </main>
      <footer className="border-t">
        <LegalLinks className="mx-auto max-w-3xl px-4 py-6 sm:px-6" />
      </footer>
    </div>
  );
}

export function LegalSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="text-xl font-semibold text-[#111827] dark:text-foreground">{title}</h2>
      <div className="mt-3 space-y-3 leading-relaxed [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6">
        {children}
      </div>
    </section>
  );
}

export function ContactEmail() {
  return (
    <a href={`mailto:${LEGAL.email}`} className="font-medium break-words text-[#0f766e] hover:underline dark:text-primary">
      {LEGAL.email}
    </a>
  );
}

export function LegalLinks({ className }: { className?: string }) {
  return (
    <nav aria-label="Legal" className={className}>
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
        <Link href="/privacy" className="hover:text-foreground hover:underline">
          Privacy policy
        </Link>
        <Link href="/data-deletion" className="hover:text-foreground hover:underline">
          Data deletion
        </Link>
      </div>
    </nav>
  );
}
