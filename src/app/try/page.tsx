import { TryClient, type Sample } from "./try-client";

export const metadata = { title: "Try it" };

const SAMPLES: Sample[] = [
  { id: "inv-001", file: "/docs/inv-001.jpg", title: "Invoice with QR-bill", note: "Known supplier, German" },
  { id: "inv-007", file: "/docs/inv-007.jpg", title: "New bank details", note: "IBAN never on file" },
  { id: "inv-006", file: "/docs/inv-006.jpg", title: "Payment reminder", note: "Phone photo, already invoiced" },
  { id: "inv-010", file: "/docs/inv-010.jpg", title: "Till receipt", note: "Crumpled, unknown vendor" },
];

export default function TryPage() {
  return (
    <div className="space-y-8">
      <section className="max-w-2xl">
        <h1 className="text-2xl font-semibold tracking-tight">Try it</h1>
        <p className="mt-2 text-muted leading-relaxed">
          Your document goes through the same extraction, rules and routing as the inbox, live. It is checked against
          the demo&apos;s fictional supplier master, so a real supplier comes back as unknown, which is correct for a
          supplier nobody has onboarded. An inbox document you run again is checked against the inbox as it stood when it
          first arrived.
        </p>
        <p className="mt-3 text-xs text-muted">
          Files are sent to the Anthropic API for extraction and are not stored by this site. Do not upload a document
          you are not free to share. If the live model is unavailable, the four inbox documents still run from their
          stored model output and are labelled as such.
        </p>
      </section>
      <TryClient samples={SAMPLES} />
    </div>
  );
}
