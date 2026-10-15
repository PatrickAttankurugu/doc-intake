import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Intake: financial document pipeline",
  description:
    "A working demo: messy supplier invoices, receipts and reminders are read by an LLM, checked by deterministic rules and routed to post, review or payment hold.",
  robots: { index: false, follow: false },
};

const nav = [
  { href: "/", label: "Inbox" },
  { href: "/data-model", label: "Data model" },
  { href: "/warehouse", label: "Warehouse" },
  { href: "/accuracy", label: "Accuracy" },
  { href: "/architecture", label: "Architecture" },
  { href: "/try", label: "Try your own" },
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <header className="border-b border-line bg-card">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-3 flex flex-wrap items-center gap-x-8 gap-y-2">
            <Link href="/" className="flex items-baseline gap-2">
              <span className="font-semibold tracking-tight text-lg">Intake</span>
              <span className="text-xs text-muted hidden sm:inline">financial document pipeline</span>
            </Link>
            <nav className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {nav.map((n) => (
                <Link key={n.href} href={n.href} className="text-muted hover:text-ink">
                  {n.label}
                </Link>
              ))}
            </nav>
          </div>
        </header>
        <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-8">{children}</main>
        <footer className="border-t border-line">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-6 text-xs text-muted flex flex-col sm:flex-row gap-2 justify-between">
            <span>Built by Patrick Attankurugu as a working demonstration.</span>
            <span>Every company, VAT number, IBAN and document here is synthetic.</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
