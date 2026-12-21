import Link from "next/link";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="max-w-xl py-10">
      <p className="text-sm text-muted">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">There is no page at this address</h1>
      <p className="mt-3 text-muted leading-relaxed">
        The inbox holds twelve documents, numbered inv-001 to inv-012. Anything else is not part of the demo.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/" className="rounded-md bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-ink/85">Back to the overview</Link>
        <Link href="/try" className="rounded-md border border-line bg-card px-4 py-2 text-sm font-medium hover:border-ink/40">Run a document</Link>
      </div>
    </div>
  );
}
