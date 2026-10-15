// Deterministic validators for financial identifiers. No model involved.

export const compact = (s: string) => s.replace(/\s+/g, "").toUpperCase();

const IBAN_LENGTH: Record<string, number> = { CH: 21, LI: 21, DE: 22, FR: 27, AT: 20, IT: 27 };

/** ISO 13616 mod-97 check. */
export function ibanIsValid(input: string): boolean {
  const iban = compact(input);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(iban)) return false;
  const len = IBAN_LENGTH[iban.slice(0, 2)];
  if (len && iban.length !== len) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) {
    const v = parseInt(ch, 36).toString();
    for (const d of v) remainder = (remainder * 10 + Number(d)) % 97;
  }
  return remainder === 1;
}

/** Swiss QR-IBAN: institution id in 30000-31999. Payments to it must carry a QR reference. */
export function isQrIban(input: string): boolean {
  const iban = compact(input);
  if (!/^(CH|LI)/.test(iban)) return false;
  const iid = Number(iban.slice(4, 9));
  return iid >= 30000 && iid <= 31999;
}

/** QR reference (QRR): 27 digits, last digit is a recursive mod-10 check. */
export function qrReferenceIsValid(input: string): boolean {
  const ref = compact(input);
  if (!/^\d{27}$/.test(ref)) return false;
  const table = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5];
  let carry = 0;
  for (const ch of ref.slice(0, 26)) carry = table[(carry + Number(ch)) % 10];
  return (10 - carry) % 10 === Number(ref[26]);
}

/** Creditor reference (ISO 11649, "RF..."): mod-97 like an IBAN. */
export function creditorReferenceIsValid(input: string): boolean {
  const ref = compact(input);
  if (!/^RF\d{2}[A-Z0-9]{1,21}$/.test(ref)) return false;
  return mod97(ref);
}

function mod97(ref: string): boolean {
  const rearranged = ref.slice(4) + ref.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) for (const d of parseInt(ch, 36).toString()) remainder = (remainder * 10 + Number(d)) % 97;
  return remainder === 1;
}

/** Swiss company UID (CHE-123.456.789): mod-11 check digit with weights 5,4,3,2,7,6,5,4. */
export function swissUidIsValid(input: string): boolean {
  const digits = input.replace(/\D/g, "");
  if (!/^CHE/i.test(input.trim()) || digits.length !== 9) return false;
  const weights = [5, 4, 3, 2, 7, 6, 5, 4];
  const sum = weights.reduce((acc, w, i) => acc + w * Number(digits[i]), 0);
  let check = 11 - (sum % 11);
  if (check === 11) check = 0;
  if (check === 10) return false;
  return check === Number(digits[8]);
}

/** If `bad` is one adjacent-character swap away from a known IBAN, return that IBAN. */
export function findTransposition(bad: string, known: string[]): string | null {
  const b = compact(bad);
  for (const k of known.map(compact)) {
    if (k.length !== b.length) continue;
    const diff: number[] = [];
    for (let i = 0; i < k.length; i++) if (k[i] !== b[i]) diff.push(i);
    if (diff.length === 2 && diff[1] === diff[0] + 1 && k[diff[0]] === b[diff[1]] && k[diff[1]] === b[diff[0]]) return k;
  }
  return null;
}

export const formatIban = (iban: string) => compact(iban).replace(/(.{4})/g, "$1 ").trim();
