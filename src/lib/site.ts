// The demo's public identity in one place: metadata, footer, social card and README links use it.
export const SITE = {
  name: "Document Intake",
  url: "https://intake.patrickattankurugu.com",
  tagline: "LLM extraction with deterministic routing",
  description:
    "Supplier invoices, receipts and credit notes are transcribed by Claude into a fixed contract. Deterministic rules decide whether each one posts, goes to a reviewer or is held from payment. All data is synthetic.",
  author: "Patrick Attankurugu",
  authorUrl: "https://patrickattankurugu.com",
  caseStudyUrl: "https://patrickattankurugu.com/projects/document-intake",
  sourceUrl: "https://github.com/PatrickAttankurugu/doc-intake",
} as const;
