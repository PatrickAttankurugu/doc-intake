import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { NavLinks } from "@/components/nav-links";
import { SITE } from "@/lib/site";
import "./globals.css";

const sans = IBM_Plex_Sans({ variable: "--font-plex-sans", subsets: ["latin"], weight: ["400", "500", "600"] });
const mono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });

const title = `${SITE.name} | ${SITE.tagline}`;

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: title, template: `%s | ${SITE.name}` },
  description: SITE.description,
  authors: [{ name: SITE.author, url: SITE.authorUrl }],
  creator: SITE.author,
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: SITE.name, title, description: SITE.description, url: SITE.url },
  twitter: { card: "summary_large_image", title, description: SITE.description },
  // A demo with invented companies in it: kept out of search results on purpose.
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#16202e", colorScheme: "light" };

const nav = [
  { href: "/", label: "Overview" },
  { href: "/data-model", label: "Data model" },
  { href: "/warehouse", label: "Warehouse" },
  { href: "/approvals", label: "Approvals" },
  { href: "/accuracy", label: "Accuracy" },
  { href: "/architecture", label: "Design" },
];

const footerLink = "underline underline-offset-4 decoration-line hover:text-ink hover:decoration-faint";

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-10 focus:rounded-md focus:bg-ink focus:px-3 focus:py-1.5 focus:text-sm focus:text-white"
        >
          Skip to content
        </a>
        <header className="border-b border-line bg-card">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 h-14 flex items-center gap-x-6 sm:gap-x-8">
            <Link href="/" className="shrink-0 font-semibold tracking-tight">{SITE.name}</Link>
            <nav aria-label="Sections" className="no-scrollbar flex flex-1 items-center gap-x-5 overflow-x-auto text-sm whitespace-nowrap">
              <Suspense fallback={null}>
                <NavLinks items={nav} />
              </Suspense>
            </nav>
            <Link href="/try" className="shrink-0 rounded-md bg-ink px-3 py-1.5 text-sm font-medium text-white hover:bg-ink/85">
              Try it
            </Link>
          </div>
        </header>
        <main id="main" className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-10">{children}</main>
        <footer className="border-t border-line">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 text-xs text-muted">
            <p>Every company, VAT number, IBAN and document on this site is synthetic.</p>
            <p className="flex flex-wrap gap-x-5 gap-y-1">
              <a href={SITE.authorUrl} className={footerLink}>Built by {SITE.author}</a>
              <a href={SITE.caseStudyUrl} className={footerLink}>Case study</a>
              <a href={SITE.sourceUrl} className={footerLink}>Source</a>
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
