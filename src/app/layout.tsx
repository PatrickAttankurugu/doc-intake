import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const sans = IBM_Plex_Sans({ variable: "--font-plex-sans", subsets: ["latin"], weight: ["400", "500", "600"] });
const mono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "Intake: accounts-payable pipeline",
  description:
    "A working accounts-payable pipeline: supplier invoices, receipts and credit notes are read by a model, checked by deterministic rules, routed to post, review or payment hold, and modelled in a warehouse.",
  robots: { index: false, follow: false },
};

const nav = [
  { href: "/", label: "Overview" },
  { href: "/data-model", label: "Data model" },
  { href: "/warehouse", label: "Warehouse" },
  { href: "/accuracy", label: "Accuracy" },
  { href: "/architecture", label: "Design" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <header className="border-b border-line bg-card">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 h-14 flex items-center gap-x-8">
            <Link href="/" className="font-semibold tracking-tight">Intake</Link>
            <nav className="no-scrollbar flex flex-1 items-center gap-x-5 overflow-x-auto text-sm whitespace-nowrap">
              {nav.map((n) => (
                <Link key={n.href} href={n.href} className="text-muted hover:text-ink">
                  {n.label}
                </Link>
              ))}
            </nav>
            <Link href="/try" className="shrink-0 rounded-md bg-ink px-3 py-1.5 text-sm font-medium text-white hover:bg-ink/85">
              Try it
            </Link>
          </div>
        </header>
        <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-10">{children}</main>
        <footer className="border-t border-line">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 text-xs text-muted">
            Built by Patrick Attankurugu. Every company, VAT number, IBAN and document in the inbox is synthetic.
          </div>
        </footer>
      </body>
    </html>
  );
}
