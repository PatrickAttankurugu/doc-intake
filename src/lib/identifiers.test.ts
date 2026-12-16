import { describe, expect, it } from "vitest";
import { compact, creditorReferenceIsValid, findTransposition, formatIban, ibanIsValid, isQrIban, qrReferenceIsValid, swissUidIsValid } from "./identifiers";

describe("IBAN mod-97", () => {
  it("accepts valid IBANs regardless of spacing and case", () => {
    expect(ibanIsValid("CH9300762011623852957")).toBe(true);
    expect(ibanIsValid("ch93 0076 2011 6238 5295 7")).toBe(true);
    expect(ibanIsValid("GB82 WEST 1234 5698 7654 32")).toBe(true); // published example, letters in BBAN
  });
  it("rejects a single wrong digit and an adjacent swap", () => {
    expect(ibanIsValid("CH9300762011623852958")).toBe(false);
    expect(ibanIsValid("CH9300762011623859257")).toBe(false);
  });
  it("rejects wrong length for a known country and malformed input", () => {
    expect(ibanIsValid("CH93007620116238529")).toBe(false);
    expect(ibanIsValid("CH93-0076-2011")).toBe(false);
    expect(ibanIsValid("")).toBe(false);
    expect(ibanIsValid("9300762011623852957")).toBe(false);
  });
  it("formats in groups of four", () => {
    expect(formatIban("ch9300762011623852957")).toBe("CH93 0076 2011 6238 5295 7");
    expect(compact(" a b ")).toBe("AB");
  });
});

describe("QR-IBAN and QR reference (mod-10 recursive)", () => {
  it("classifies QR-IBANs by institution id 30000-31999", () => {
    expect(isQrIban("CH4431999123000889012")).toBe(true);
    expect(isQrIban("CH1030808526018159083")).toBe(true);
    expect(isQrIban("CH9300762011623852957")).toBe(false);
    expect(isQrIban("DE89370400440532013000")).toBe(false);
  });
  it("checks the 27th digit", () => {
    expect(qrReferenceIsValid("210000000003139471430009017")).toBe(true);
    expect(qrReferenceIsValid("210000000003139471430009010")).toBe(false);
    expect(qrReferenceIsValid("21000000000313947143000901")).toBe(false); // 26 digits
    expect(qrReferenceIsValid("21000000000313947143000901A")).toBe(false);
  });
});

describe("creditor reference ISO 11649", () => {
  it("validates RF references", () => {
    expect(creditorReferenceIsValid("RF18 5390 0754 7034")).toBe(true); // published example
    expect(creditorReferenceIsValid("RF18 5390 0754 7035")).toBe(false);
    expect(creditorReferenceIsValid("XX18 5390 0754 7034")).toBe(false);
  });
});

describe("Swiss UID mod-11", () => {
  it("accepts valid UIDs with or without the VAT suffix", () => {
    expect(swissUidIsValid("CHE-116.281.710")).toBe(true);
    expect(swissUidIsValid("CHE-016.613.183 MWST")).toBe(true);
  });
  it("rejects a wrong check digit, a missing prefix and the wrong length", () => {
    expect(swissUidIsValid("CHE-016.613.184")).toBe(false);
    expect(swissUidIsValid("116.281.710")).toBe(false);
    expect(swissUidIsValid("CHE-116.281.71")).toBe(false);
  });
});

describe("transposition finder", () => {
  it("finds the on-file IBAN one adjacent swap away and nothing else", () => {
    const onFile = "CH9300762011623852957";
    expect(findTransposition("CH9300762011623859257", [onFile])).toBe(onFile);
    expect(findTransposition("CH9300762011623852975", [onFile])).toBe(onFile);
    expect(findTransposition("CH9300762011623852900", [onFile])).toBeNull(); // two changes, not a swap
    expect(findTransposition("CH930076201162385295", [onFile])).toBeNull(); // different length
  });
});
