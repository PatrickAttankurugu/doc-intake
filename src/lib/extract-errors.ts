// What a failed extraction call means for the person looking at the upload page.
// Kept apart from the route so each case is unit-tested without a network call.

export type ExtractFailure = {
  // unavailable: the provider is refusing this deployment's account (no key, bad key, no credit).
  //   Retrying cannot help, and the file is not at fault.
  // busy: rate limit, overload or timeout. Retrying later can help.
  // unreadable: the provider rejected this particular request, so another file may work.
  // unknown: anything else. The file is not blamed.
  kind: "unavailable" | "busy" | "unreadable" | "unknown";
  message: string;
};

export const UNAVAILABLE_MESSAGE =
  "Live extraction is unavailable right now: the model provider is not accepting requests from this demo's account. " +
  "The inbox documents on this page still run, from their stored model output.";

type ErrorLike = { name?: string; status?: number; message?: string };

export function classifyExtractError(e: unknown): ExtractFailure {
  const err = (e ?? {}) as ErrorLike;
  const status = err.status ?? 0;
  const text = (err.message ?? "").toLowerCase();

  if (status === 401 || status === 403 || text.includes("credit balance") || text.includes("api key")) {
    return { kind: "unavailable", message: UNAVAILABLE_MESSAGE };
  }
  if (err.name === "TimeoutError" || err.name === "AbortError" || err.name === "APIConnectionTimeoutError") {
    return { kind: "busy", message: "The model took too long to respond. Please try again." };
  }
  if (status === 429 || status >= 500) {
    return { kind: "busy", message: "The model is busy right now. Please try again in a minute." };
  }
  if (status === 400 || status === 413 || status === 422) {
    return { kind: "unreadable", message: "The model could not accept this file. Please try another one." };
  }
  return { kind: "unknown", message: "Extraction failed on the server. Please try again." };
}
