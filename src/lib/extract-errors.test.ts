import { describe, expect, it } from "vitest";
import { classifyExtractError, UNAVAILABLE_MESSAGE } from "./extract-errors";

describe("classifyExtractError", () => {
  it("treats an exhausted credit balance as unavailable, although the provider sends it as a 400", () => {
    const f = classifyExtractError({
      name: "Error",
      status: 400,
      message: '400 {"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API."}}',
    });
    expect(f).toEqual({ kind: "unavailable", message: UNAVAILABLE_MESSAGE });
  });

  it("treats a rejected key as unavailable", () => {
    expect(classifyExtractError({ status: 401, message: "invalid x-api-key" }).kind).toBe("unavailable");
    expect(classifyExtractError({ status: 403, message: "forbidden" }).kind).toBe("unavailable");
  });

  it("treats timeouts, rate limits and server errors as busy", () => {
    expect(classifyExtractError({ name: "TimeoutError" }).kind).toBe("busy");
    expect(classifyExtractError({ status: 429 }).kind).toBe("busy");
    expect(classifyExtractError({ status: 529 }).kind).toBe("busy");
  });

  it("blames the file only when the provider rejected this request", () => {
    const f = classifyExtractError({ status: 400, message: "Could not process image" });
    expect(f.kind).toBe("unreadable");
    expect(f.message).toMatch(/another/);
  });

  it("does not blame the file for an error it cannot explain", () => {
    for (const e of [new Error("socket hang up"), null, undefined, "boom"]) {
      const f = classifyExtractError(e);
      expect(f.kind).toBe("unknown");
      expect(f.message).not.toMatch(/another file/);
    }
  });
});
