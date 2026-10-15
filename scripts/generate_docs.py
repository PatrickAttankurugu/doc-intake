"""
Generate the synthetic accounts-payable inbox used by the demo.

Every company, address, VAT number, IBAN and reference here is fictional and
generated. Each document is rendered from HTML, then degraded to look like a
real scan or phone photo. The exact values printed on each document are saved
as ground truth so extraction accuracy can be measured.

Usage: python -I scripts/generate_docs.py   (run from the project root)
"""

import json
import random
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

import numpy as np
import qrcode
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT_IMG = ROOT / "public" / "docs"
OUT_DATA = ROOT / "data"
random.seed(7)
np.random.seed(7)

D = Decimal
CENT = D("0.01")


def r2(x: Decimal) -> Decimal:
    return x.quantize(CENT, rounding=ROUND_HALF_UP)


# ---------------------------------------------------------------- identifiers

def iban_check(country: str, bban: str) -> str:
    def to_num(s: str) -> str:
        return "".join(str(int(c, 36)) for c in s)
    n = int(to_num(bban + country + "00"))
    return f"{98 - n % 97:02d}"


def make_iban(country: str, bban: str) -> str:
    return country + iban_check(country, bban) + bban


def ch_iban(iid: int) -> str:
    acct = "".join(str(random.randint(0, 9)) for _ in range(12))
    return make_iban("CH", f"{iid:05d}{acct}")


def de_iban() -> str:
    blz = "".join(str(random.randint(0, 9)) for _ in range(8))
    acct = "".join(str(random.randint(0, 9)) for _ in range(10))
    return make_iban("DE", blz + acct)


def iban_valid(iban: str) -> bool:
    s = iban[4:] + iban[:4]
    return int("".join(str(int(c, 36)) for c in s)) % 97 == 1


def make_uid() -> str:
    while True:
        digits = [random.randint(0, 9) for _ in range(8)]
        s = sum(d * w for d, w in zip(digits, [5, 4, 3, 2, 7, 6, 5, 4]))
        c = 11 - s % 11
        if c == 11:
            c = 0
        if c == 10:
            continue
        n = "".join(map(str, digits)) + str(c)
        return f"CHE-{n[0:3]}.{n[3:6]}.{n[6:9]}"


def qrr(base26: str) -> str:
    table = [0, 9, 4, 6, 8, 2, 7, 1, 3, 5]
    carry = 0
    for ch in base26:
        carry = table[(carry + int(ch)) % 10]
    return base26 + str((10 - carry) % 10)


def fmt_qrr(ref: str) -> str:
    return ref[:2] + " " + " ".join(ref[i:i + 5] for i in range(2, 27, 5))


def fmt_iban(iban: str) -> str:
    return " ".join(iban[i:i + 4] for i in range(0, len(iban), 4))


def chf(x: Decimal) -> str:
    """Swiss formatting: 2'810.60"""
    neg = x < 0
    s = f"{abs(x):,.2f}".replace(",", "'")
    return ("-" if neg else "") + s


def eur_de(x: Decimal) -> str:
    """German formatting: 3.000,00"""
    s = f"{x:,.2f}"
    return s.replace(",", "X").replace(".", ",").replace("X", ".")


# ---------------------------------------------------------------- suppliers

S = {}


def supplier(key, name, street, city, country="CH", vat_id=None, iban=None):
    S[key] = dict(key=key, name=name, street=street, city=city, country=country,
                  vat_id=vat_id or (make_uid() if country == "CH" else None), iban=iban)
    return S[key]


supplier("S001", "Druckerei Aare AG", "Mattenenge 12", "3011 Bern", iban=ch_iban(30808))  # QR-IBAN
supplier("S002", "Boulangerie du Flon Sàrl", "Rue de Genève 41", "1003 Lausanne", iban=ch_iban(9000))
supplier("S003", "Hôtel des Alpes SA", "Avenue de la Gare 7", "1950 Sion", iban=ch_iban(765))
supplier("S004", "Elektro Brunner GmbH", "Hardstrasse 210", "8005 Zürich", iban=ch_iban(700))
supplier("S005", "Papeterie Rive SA", "Rue du Rhône 88", "1204 Genève", iban=ch_iban(788))
supplier("S006", "Nettoyage Léman Services Sàrl", "Chemin de Malley 3", "1007 Lausanne", iban=ch_iban(767))
supplier("S007", "Softwarehaus Nord GmbH", "Großer Burstah 31", "20457 Hamburg", country="DE",
         vat_id="DE" + "".join(str(random.randint(0, 9)) for _ in range(9)), iban=de_iban())
supplier("S008", "Transports Rhône SA", "Rue du Simplon 19", "1920 Martigny", iban=ch_iban(8440))

kiosk = dict(name="Kiosk de la Gare", street="Place de la Gare 1", city="1003 Lausanne", vat_id=make_uid())

papeterie_old_iban = ch_iban(483)       # retired 31.03.2025
nettoyage_new_iban = ch_iban(8686)      # appears on an invoice, never on file
druck_qrr = qrr("".join(str(random.randint(0, 9)) for _ in range(26)))

# Transport invoice prints the IBAN on file with two adjacent digits swapped.
t = S["S008"]["iban"]
for i in range(10, len(t) - 1):
    cand = t[:i] + t[i + 1] + t[i] + t[i + 2:]
    if t[i] != t[i + 1] and not iban_valid(cand):
        transport_typo_iban = cand
        break

BUYER = ("Atelier Lémanique Sàrl", "Rue du Midi 14", "1003 Lausanne")

# SCD type 2 supplier master: one row per version of the supplier record.
master = []
sk = 1
for key, s in S.items():
    if key == "S005":
        master.append(dict(supplier_sk=sk, supplier_id=key, name=s["name"], vat_id=s["vat_id"],
                           iban=papeterie_old_iban, country=s["country"],
                           valid_from="2021-01-01", valid_to="2025-03-31", is_current=False,
                           change_reason="Initial onboarding"))
        sk += 1
        master.append(dict(supplier_sk=sk, supplier_id=key, name=s["name"], vat_id=s["vat_id"],
                           iban=s["iban"], country=s["country"], valid_from="2025-04-01",
                           valid_to=None, is_current=True,
                           change_reason="Bank change, verified by call-back 2025-03-28"))
    else:
        master.append(dict(supplier_sk=sk, supplier_id=key, name=s["name"], vat_id=s["vat_id"],
                           iban=s["iban"], country=s["country"], valid_from="2023-06-01",
                           valid_to=None, is_current=True, change_reason="Initial onboarding"))
    sk += 1

# ---------------------------------------------------------------- documents


def L(desc, qty, unit, rate):
    qty, unit, rate = D(str(qty)), D(str(unit)), D(str(rate))
    return dict(description=desc, quantity=qty, unit_price=unit, vat_rate=rate, net_amount=r2(qty * unit))


def summarise(lines, include_vat=False):
    by = {}
    for ln in lines:
        by.setdefault(ln["vat_rate"], D(0))
        by[ln["vat_rate"]] += ln["net_amount"]
    summ = []
    for rate, base in sorted(by.items(), reverse=True):
        if include_vat:
            vat = r2(base - base / (1 + rate / 100))
        else:
            vat = r2(base * rate / 100)
        summ.append(dict(rate=rate, base=base, vat_amount=vat))
    return summ


docs = []


def add_doc(**kw):
    docs.append(kw)


# D1 clean German invoice with QR-bill (QR-IBAN + QR reference)
l1 = [L("Flyer A5, 4/4-farbig, 2'000 Ex.", 2000, "0.21", "8.1"),
      L("Broschüre A4, 16 Seiten, 500 Ex.", 500, "3.40", "8.1"),
      L("Gestaltung und Satz", 4, "120.00", "8.1")]
add_doc(id="inv-001", supplier="S001", lang="de", style="classic", condition="digital",
        received_at="2026-09-02T08:14:00Z", channel="email (PDF)",
        scenario="Clean German invoice with a Swiss QR-bill payment slip.",
        document_type="invoice", number="2026-0418", date="2026-09-01", due="2026-09-11",
        currency="CHF", lines=l1, iban=S["S001"]["iban"], reference=druck_qrr, reference_type="QRR",
        qr_bill=True, expected_route="approve", expected_flags=[])

# D2 French catering invoice, two VAT rates, scanned
l2 = [L("Plateaux de mini-sandwiches (40 pièces)", 3, "64.00", "2.6"),
      L("Viennoiseries assorties", 60, "2.20", "2.6"),
      L("Jus de fruits frais 1 L", 12, "4.50", "2.6"),
      L("Service traiteur et mise en place (heures)", 2, "55.00", "8.1"),
      L("Livraison", 1, "25.00", "8.1")]
add_doc(id="inv-002", supplier="S002", lang="fr", style="warm", condition="scan",
        received_at="2026-09-09T10:02:00Z", channel="paper, scanned",
        scenario="French catering invoice mixing the 2.6% food rate and the 8.1% service rate. Scanned at an angle.",
        document_type="invoice", number="F-26-1187", date="2026-09-08", due="2026-10-08",
        currency="CHF", lines=l2, iban=S["S002"]["iban"], expected_route="approve", expected_flags=[])

# D3 Hotel folio, three VAT rates plus an exempt tourist tax, phone photo
l3 = [L("Chambre double, 2 nuits", 2, "185.00", "3.8"),
      L("Petit-déjeuner", 4, "22.00", "3.8"),
      L("Minibar", 1, "18.50", "8.1"),
      L("Parking", 2, "15.00", "8.1"),
      L("Taxe de séjour (non soumise à la TVA)", 4, "3.50", "0")]
add_doc(id="inv-003", supplier="S003", lang="fr", style="hotel", condition="photo",
        received_at="2026-09-15T07:40:00Z", channel="phone photo (expense)",
        scenario="Hotel folio with the 3.8% lodging rate, the 8.1% standard rate and a VAT-exempt tourist tax. Phone photo.",
        document_type="invoice", number="88213", date="2026-09-14", due=None,
        currency="CHF", lines=l3, iban=S["S003"]["iban"], date_style="long",
        expected_route="approve", expected_flags=[])

# D4 Outdated VAT rate (7.7% was replaced by 8.1% on 1 Jan 2024)
l4 = [L("Installation Bürobeleuchtung LED", 1, "1850.00", "7.7"),
      L("Material (Leuchten, Kabel, Kleinmaterial)", 1, "940.00", "7.7"),
      L("Anfahrt Pauschale", 1, "65.00", "7.7")]
add_doc(id="inv-004", supplier="S004", lang="de", style="modern", condition="scan_light",
        received_at="2026-09-23T13:20:00Z", channel="email (scan)",
        scenario="Arithmetic is correct, but the supplier still charges 7.7% VAT, a rate that ended on 31 Dec 2023.",
        document_type="invoice", number="RE-26-00731", date="2026-09-22", due="2026-10-22",
        currency="CHF", lines=l4, iban=S["S004"]["iban"],
        expected_route="review", expected_flags=["vat_rate_valid"])

# D5 Printed subtotal does not equal the sum of the lines (1'240 printed as 1'420)
l5 = [L("Papier A4 80 g, carton 5 x 500 feuilles", 12, "38.50", "8.1"),
      L("Classeurs fédéraux A4", 40, "6.20", "8.1"),
      L("Cartouches toner noir", 4, "132.50", "8.1")]
add_doc(id="inv-005", supplier="S005", lang="fr", style="classic", condition="scan",
        received_at="2026-09-25T09:05:00Z", channel="paper, scanned",
        scenario="The lines add up to CHF 1'240.00 but the invoice prints a subtotal of 1'420.00 and charges VAT on it.",
        document_type="invoice", number="2026/553", date="2026-09-24", due="2026-10-24",
        currency="CHF", lines=l5, iban=S["S005"]["iban"], subtotal_override=D("1420.00"),
        expected_route="review", expected_flags=["line_sum"])

# D6 Payment reminder for D1, photographed: a duplicate payment risk
add_doc(id="inv-006", supplier="S001", lang="de", style="classic", condition="photo",
        received_at="2026-09-29T15:47:00Z", channel="phone photo (forwarded)",
        scenario="A payment reminder for invoice 2026-0418, which is already in the inbox. Paying both would pay twice.",
        document_type="payment_reminder", number="2026-0418", date="2026-09-28", due="2026-10-08",
        currency="CHF", lines=l1, iban=S["S001"]["iban"], reference=druck_qrr, reference_type="QRR",
        qr_bill=True, reminder_of="2026-0418", original_date="2026-09-01",
        expected_route="hold", expected_flags=["duplicate"])

# D7 Known supplier announces new bank details: the classic payment diversion pattern
l7 = [L("Nettoyage des bureaux, septembre 2026 (forfait)", 1, "1200.00", "8.1"),
      L("Nettoyage des vitres", 1, "280.00", "8.1")]
add_doc(id="inv-007", supplier="S006", lang="fr", style="modern", condition="digital",
        received_at="2026-10-01T06:58:00Z", channel="email (PDF)",
        scenario="A known supplier's invoice says it has new bank details. The IBAN is valid but has never been on file.",
        document_type="invoice", number="2026-09-112", date="2026-09-30", due="2026-10-30",
        currency="CHF", lines=l7, iban=nettoyage_new_iban,
        banner="Important : nouvelles coordonnées bancaires. Merci de mettre à jour vos données.",
        expected_route="hold", expected_flags=["bank_account_history"])

# D8 German supplier, EUR, reverse charge
l8 = [L("Lizenz DocFlow Pro, 10 Nutzer, 10/2026 bis 09/2027", 10, "240.00", "0"),
      L("Onboarding-Workshop (remote, 1 Tag)", 1, "600.00", "0")]
add_doc(id="inv-008", supplier="S007", lang="de-DE", style="modern", condition="digital",
        received_at="2026-10-02T11:30:00Z", channel="email (PDF)",
        scenario="Foreign supplier invoicing in EUR with German number formatting and reverse charge. No Swiss VAT on the invoice.",
        document_type="invoice", number="2026-1093", date="2026-10-01", due="2026-10-15",
        currency="EUR", lines=l8, iban=S["S007"]["iban"], reverse_charge=True,
        expected_route="approve", expected_flags=[])

# D9 Credit note
l9 = [L("Rücknahme Leuchten (2 Stk., unbenutzt)", -2, "85.00", "8.1")]
add_doc(id="inv-009", supplier="S004", lang="de", style="modern", condition="scan_light",
        received_at="2026-10-06T08:10:00Z", channel="email (scan)",
        scenario="A credit note with negative amounts, linked to invoice RE-26-00731.",
        document_type="credit_note", number="GS-26-0044", date="2026-10-05", due=None,
        currency="CHF", lines=l9, iban=None, reminder_of="RE-26-00731",
        expected_route="approve", expected_flags=[])

# D10 Crumpled till receipt, prices include VAT, unknown vendor
l10 = [L("Café crème", 2, "4.20", "2.6"),
       L("Croissant", 2, "2.30", "2.6"),
       L("Eau minérale 50 cl", 1, "2.90", "2.6")]
add_doc(id="inv-010", supplier=None, lang="fr", style="receipt", condition="receipt_photo",
        received_at="2026-10-07T17:22:00Z", channel="phone photo (expense)",
        scenario="A crumpled till receipt from a vendor that is not in the supplier master. Prices include VAT.",
        document_type="receipt", number="004417", date="2026-10-06", due=None,
        currency="CHF", lines=l10, iban=None, include_vat=True,
        expected_route="review", expected_flags=["supplier_match"])

# D11 IBAN with two digits transposed
l11 = [L("Transport mobilier Lausanne - Genève", 1, "780.00", "8.1"),
       L("Manutention (2 personnes, 3 h)", 6, "65.00", "8.1")]
add_doc(id="inv-011", supplier="S008", lang="fr", style="warm", condition="scan",
        received_at="2026-10-08T09:44:00Z", channel="paper, scanned",
        scenario="The IBAN printed on the invoice has two adjacent digits swapped, so its checksum fails.",
        document_type="invoice", number="TR-2026-2291", date="2026-10-07", due="2026-11-06",
        currency="CHF", lines=l11, iban=transport_typo_iban,
        expected_route="review", expected_flags=["iban_checksum"])

# D12 Supplier template still carries the bank account retired in March 2025
l12 = [L("Enveloppes C5, boîte de 500", 10, "12.00", "8.1"),
       L("Stylos à bille bleus", 50, "1.80", "8.1")]
add_doc(id="inv-012", supplier="S005", lang="fr", style="classic", condition="digital",
        received_at="2026-10-10T14:03:00Z", channel="email (PDF)",
        scenario="A regular supplier, but the invoice carries the bank account it closed in March 2025. Only visible with supplier history (SCD type 2).",
        document_type="invoice", number="2026/601", date="2026-10-09", due="2026-11-08",
        currency="CHF", lines=l12, iban=papeterie_old_iban,
        expected_route="hold", expected_flags=["bank_account_history"])

# ---------------------------------------------------------------- rendering

LABELS = {
    "de": dict(invoice="Rechnung", credit_note="Gutschrift", reminder="1. Zahlungserinnerung", no="Rechnung Nr.",
               cn_no="Gutschrift Nr.", date="Datum", due="Zahlbar bis", desc="Bezeichnung", qty="Menge",
               unit="Preis", vat="MWST", amount="Betrag", subtotal="Total exkl. MWST", vat_on="MWST {r}% auf",
               total="Total inkl. MWST", vatno="MWST-Nr.", to="Rechnungsadresse", ref_cn="betrifft Rechnung",
               pay="Zahlbar innert 10 Tagen netto.", iban="IBAN"),
    "de-DE": dict(invoice="Rechnung", no="Rechnungsnummer", date="Rechnungsdatum", due="Fällig am",
                  desc="Leistung", qty="Menge", unit="Einzelpreis", vat="USt.", amount="Gesamt",
                  subtotal="Nettobetrag", total="Rechnungsbetrag", vatno="USt-IdNr.", to="Rechnungsempfänger",
                  pay="Zahlbar ohne Abzug bis zum Fälligkeitsdatum.", iban="IBAN"),
    "fr": dict(invoice="Facture", no="Facture N°", date="Date", due="Échéance", desc="Désignation",
               qty="Qté", unit="Prix unit.", vat="TVA", amount="Montant", subtotal="Total HT",
               vat_on="TVA {r}% sur", total="Total TTC", vatno="N° TVA", to="Adressé à",
               pay="Payable à 30 jours net.", iban="IBAN"),
}
FR_MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre",
             "octobre", "novembre", "décembre"]


def dmy(iso, style="dot", lang="de"):
    y, m, d = iso.split("-")
    if style == "long" and lang == "fr":
        return f"{int(d)} {FR_MONTHS[int(m) - 1]} {y}"
    return f"{d}.{m}.{y}"


def qr_png(path: Path, payload: str):
    img = qrcode.make(payload, box_size=6, border=0)
    img.save(path)


STYLES = {
    "classic": dict(font="'Times New Roman', serif", accent="#1f3a5f", head="left"),
    "modern": dict(font="Arial, Helvetica, sans-serif", accent="#0f766e", head="right"),
    "warm": dict(font="Georgia, serif", accent="#9a3412", head="left"),
    "hotel": dict(font="'Palatino Linotype', Palatino, serif", accent="#4a3b2a", head="center"),
}


def money(doc, x):
    return eur_de(x) if doc["currency"] == "EUR" else chf(x)


def render_html(doc, tmp: Path) -> str:
    sup = S[doc["supplier"]] if doc["supplier"] else kiosk
    if doc["style"] == "receipt":
        return render_receipt(doc, sup)
    lab = LABELS[doc["lang"]]
    st = STYLES[doc["style"]]
    include = doc.get("include_vat", False)
    lines = doc["lines"]
    summ = summarise(lines, include)
    sub = doc.get("subtotal_override") or sum(l["net_amount"] for l in lines)
    if doc.get("subtotal_override"):
        summ = [dict(rate=summ[0]["rate"], base=sub, vat_amount=r2(sub * summ[0]["rate"] / 100))]
    vat = sum(s["vat_amount"] for s in summ)
    gross = sub + vat
    doc["_totals"] = dict(subtotal=sub, vat=vat, gross=gross, summary=summ)
    cur = doc["currency"]
    title = {"invoice": lab["invoice"], "credit_note": lab.get("credit_note", "Gutschrift"),
             "payment_reminder": lab.get("reminder", "Zahlungserinnerung")}[doc["document_type"]]
    ds = doc.get("date_style", "dot")

    rows = ""
    for ln in lines:
        rate = f"{ln['vat_rate']}%" if ln["vat_rate"] != 0 else ("RC" if doc.get("reverse_charge") else "0%")
        qty = f"{ln['quantity']:,}".replace(",", "'") if cur == "CHF" else f"{ln['quantity']:,}".replace(",", ".")
        rows += (f"<tr><td>{ln['description']}</td><td class=r>{qty}</td>"
                 f"<td class=r>{money(doc, ln['unit_price'])}</td><td class=r>{rate}</td>"
                 f"<td class=r>{money(doc, ln['net_amount'])}</td></tr>")

    totals = f"<tr><td>{lab['subtotal']}</td><td class=r>{cur} {money(doc, sub)}</td></tr>"
    if doc.get("reverse_charge"):
        totals += f"<tr><td>{lab['vat']} 0 %</td><td class=r>{cur} {money(doc, D(0))}</td></tr>"
    else:
        for s in summ:
            if s["rate"] == 0:
                continue
            totals += (f"<tr><td>{lab['vat_on'].format(r=s['rate'])} {money(doc, s['base'])}</td>"
                       f"<td class=r>{cur} {money(doc, s['vat_amount'])}</td></tr>")
    totals += f"<tr class=grand><td>{lab['total'] if not doc.get('reverse_charge') else lab['total']}</td><td class=r>{cur} {money(doc, gross)}</td></tr>"

    meta = f"<div><b>{lab['no'] if doc['document_type'] != 'credit_note' else lab['cn_no']}</b> {doc['number']}</div>"
    meta += f"<div><b>{lab['date']}</b> {dmy(doc['date'], ds, doc['lang'][:2])}</div>"
    if doc["due"]:
        meta += f"<div><b>{lab['due']}</b> {dmy(doc['due'], ds, doc['lang'][:2])}</div>"
    if doc["document_type"] == "credit_note":
        meta += f"<div><b>{lab['ref_cn']}</b> {doc['reminder_of']}</div>"

    intro = ""
    if doc["document_type"] == "payment_reminder":
        intro = (f"<p class=intro>Sehr geehrte Damen und Herren<br>Unsere Rechnung Nr. {doc['reminder_of']} vom "
                 f"{dmy(doc['original_date'])} über CHF {chf(gross)} ist noch offen. Wir bitten Sie, den Betrag "
                 f"bis {dmy(doc['due'])} zu überweisen. Die Rechnung liegt nochmals bei.</p>")
    if doc.get("banner"):
        intro += f"<p class=banner>{doc['banner']}</p>"
    notes = ""
    if doc.get("reverse_charge"):
        notes = ("<p class=note>Steuerschuldnerschaft des Leistungsempfängers (Reverse Charge). "
                 "Die Umsatzsteuer ist vom Leistungsempfänger zu entrichten.</p>")
    pay = ""
    if doc["iban"] and not doc.get("qr_bill"):
        pay = f"<p class=pay>{lab['pay']}<br>{lab['iban']}: {fmt_iban(doc['iban'])}</p>"

    qr_section = ""
    if doc.get("qr_bill"):
        payload = "\n".join(["SPC", "0200", "1", doc["iban"], "S", sup["name"], sup["street"].rsplit(" ", 1)[0],
                             sup["street"].rsplit(" ", 1)[1], sup["city"].split(" ")[0],
                             sup["city"].split(" ", 1)[1], "CH", "", "", "", "", "", "", "",
                             f"{gross:.2f}", "CHF", "S", BUYER[0], "Rue du Midi", "14", "1003", "Lausanne",
                             "CH", "QRR", doc["reference"], f"Rechnung {doc['reminder_of'] if doc.get('reminder_of') else doc['number']}",
                             "EPD"])
        qp = tmp / f"{doc['id']}-qr.png"
        qr_png(qp, payload)
        qr_section = f"""
        <div class=qrbill>
          <div class=receipt>
            <h4>Empfangsschein</h4>
            <div class=lbl>Konto / Zahlbar an</div><div>{fmt_iban(doc['iban'])}<br>{sup['name']}<br>{sup['street']}<br>{sup['city']}</div>
            <div class=lbl>Referenz</div><div>{fmt_qrr(doc['reference'])}</div>
            <div class=lbl>Zahlbar durch</div><div>{BUYER[0]}<br>{BUYER[1]}<br>{BUYER[2]}</div>
            <div class=amt><span class=lbl>Währung</span> CHF <span class=lbl>Betrag</span> {chf(gross).replace("'", " ")}</div>
          </div>
          <div class=paypart>
            <h4>Zahlteil</h4>
            <img src="{qp.as_uri()}" width=260 height=260>
            <div class=amt><span class=lbl>Währung</span> CHF <span class=lbl>Betrag</span> {chf(gross).replace("'", " ")}</div>
          </div>
          <div class=payinfo>
            <div class=lbl>Konto / Zahlbar an</div><div>{fmt_iban(doc['iban'])}<br>{sup['name']}<br>{sup['street']}<br>{sup['city']}</div>
            <div class=lbl>Referenz</div><div>{fmt_qrr(doc['reference'])}</div>
            <div class=lbl>Zusätzliche Informationen</div><div>Rechnung {doc['reminder_of'] or doc['number'] if doc.get('reminder_of') else doc['number']}</div>
            <div class=lbl>Zahlbar durch</div><div>{BUYER[0]}<br>{BUYER[1]}<br>{BUYER[2]}</div>
          </div>
        </div>"""

    head_align = {"left": "flex-start", "right": "flex-end", "center": "center"}[st["head"]]
    vat_line = f"{lab['vatno']} {sup['vat_id']}{' MWST' if doc['lang'] == 'de' else (' TVA' if doc['lang'] == 'fr' else '')}"
    return f"""<!doctype html><html><head><meta charset=utf-8><style>
    body {{ margin:0; width:1240px; min-height:1754px; background:#fff; font-family:{st['font']}; color:#1a1a1a; font-size:21px; }}
    .sheet {{ position:relative; min-height:1754px; }}
    .page {{ padding:90px 100px 60px; position:relative; min-height:1600px; }}
    .head {{ display:flex; justify-content:{head_align}; text-align:{'right' if st['head']=='right' else ('center' if st['head']=='center' else 'left')}; border-bottom:4px solid {st['accent']}; padding-bottom:22px; }}
    .logo {{ font-size:40px; font-weight:bold; color:{st['accent']}; letter-spacing:0.5px; }}
    .small {{ font-size:18px; color:#444; line-height:1.4; }}
    .addr {{ margin-top:70px; margin-left:620px; line-height:1.45; }}
    h1 {{ font-size:38px; margin:60px 0 18px; color:{st['accent']}; }}
    .meta div {{ margin:4px 0; }}
    table.items {{ width:100%; border-collapse:collapse; margin-top:40px; }}
    table.items th {{ text-align:left; border-bottom:2px solid #333; padding:10px 6px; font-size:19px; }}
    table.items td {{ padding:12px 6px; border-bottom:1px solid #ddd; }}
    .r {{ text-align:right; white-space:nowrap; }}
    table.tot {{ margin-left:auto; margin-top:28px; border-collapse:collapse; min-width:560px; }}
    table.tot td {{ padding:7px 6px; }}
    tr.grand td {{ font-weight:bold; border-top:2px solid #333; font-size:24px; padding-top:12px; }}
    .intro {{ margin-top:30px; line-height:1.5; }}
    .banner {{ margin-top:24px; padding:16px 20px; border:3px solid #b91c1c; color:#b91c1c; font-weight:bold; }}
    .note {{ margin-top:30px; font-style:italic; }}
    .pay {{ margin-top:40px; line-height:1.5; }}
    .qrbill {{ position:absolute; left:0; right:0; bottom:0; height:520px; border-top:2px dashed #000; display:flex; font-family:Arial, sans-serif; font-size:17px; }}
    .qrbill h4 {{ margin:0 0 14px; font-size:22px; }}
    .receipt {{ width:300px; padding:26px; border-right:2px dashed #000; }}
    .paypart {{ width:320px; padding:26px; }}
    .payinfo {{ padding:26px; flex:1; }}
    .lbl {{ font-weight:bold; font-size:15px; margin-top:10px; }}
    .amt {{ margin-top:22px; }}
    </style></head><body><div class=sheet><div class=page>
    <div class=head><div><div class=logo>{sup['name']}</div>
      <div class=small>{sup['street']} · {sup['city']}{' · Deutschland' if sup['country']=='DE' else ''}<br>{vat_line}</div></div></div>
    <div class=addr><div class=small>{lab['to']}</div>{BUYER[0]}<br>{BUYER[1]}<br>{BUYER[2]}{'<br>Schweiz' if sup['country']=='DE' else ''}</div>
    <h1>{title}</h1>
    <div class=meta>{meta}</div>
    {intro}
    <table class=items><tr><th>{lab['desc']}</th><th class=r>{lab['qty']}</th><th class=r>{lab['unit']}</th><th class=r>{lab['vat']}</th><th class=r>{lab['amount']} {cur}</th></tr>{rows}</table>
    <table class=tot>{totals}</table>
    {notes}{pay}
    </div>{qr_section}</div></body></html>"""


def render_receipt(doc, sup):
    lines = doc["lines"]
    gross = sum(l["net_amount"] for l in lines)
    summ = summarise(lines, include_vat=True)
    vat = sum(s["vat_amount"] for s in summ)
    doc["_totals"] = dict(subtotal=gross - vat, vat=vat, gross=gross, summary=summ)
    rows = "".join(f"<div class=row><span>{l['quantity']} x {l['description']}</span><span>{chf(l['net_amount'])}</span></div>"
                   for l in lines)
    return f"""<!doctype html><html><head><meta charset=utf-8><style>
    body {{ margin:0; width:620px; background:#fbfaf6; font-family:'Courier New', monospace; font-size:24px; color:#222; }}
    .p {{ padding:50px 40px 80px; }} .c {{ text-align:center; }} .row {{ display:flex; justify-content:space-between; margin:6px 0; }}
    hr {{ border:none; border-top:2px dashed #555; margin:18px 0; }} .b {{ font-weight:bold; font-size:30px; }}
    </style></head><body><div class=p>
    <div class="c b">{sup['name'].upper()}</div><div class=c>{sup['street']}<br>{sup['city']}<br>TVA {sup['vat_id']}</div><hr>
    <div>Ticket {doc['number']}  {dmy(doc['date'])} 08:47</div><div>Caisse 2</div><hr>
    {rows}<hr>
    <div class="row b"><span>TOTAL CHF</span><span>{chf(gross)}</span></div>
    <div class=row><span>dont TVA 2.6%</span><span>{chf(vat)}</span></div>
    <div class=row><span>Carte de débit</span><span>{chf(gross)}</span></div><hr>
    <div class=c>Merci de votre visite</div></div></body></html>"""


# ---------------------------------------------------------------- degradation

def degrade(img: Image.Image, mode: str) -> Image.Image:
    img = img.convert("RGB")
    if mode == "digital":
        return img.resize((img.width * 3 // 4, img.height * 3 // 4), Image.LANCZOS)
    if mode in ("scan", "scan_light"):
        g = img.convert("L")
        angle = random.uniform(1.2, 2.2) * random.choice([-1, 1]) if mode == "scan" else random.uniform(0.3, 0.7)
        g = g.rotate(angle, resample=Image.BICUBIC, expand=True, fillcolor=245)
        a = np.asarray(g).astype(np.float32)
        a = a * 0.86 + 22
        a += np.random.normal(0, 9 if mode == "scan" else 5, a.shape)
        h, w = a.shape
        a[:, : int(w * 0.02)] -= 40  # scanner edge shadow
        g = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))
        g = g.resize((w * 2 // 3, h * 2 // 3), Image.LANCZOS)
        return g.convert("RGB")
    if mode in ("photo", "receipt_photo"):
        w, h = img.size
        pad = int(w * 0.12)
        bg = Image.new("RGB", (w + 2 * pad, h + 2 * pad), (96, 84, 72))
        # wood-ish table texture
        t = np.asarray(bg).astype(np.float32)
        t += np.random.normal(0, 6, t.shape)
        t += (np.sin(np.linspace(0, 40, t.shape[0]))[:, None, None] * 8)
        bg = Image.fromarray(np.clip(t, 0, 255).astype(np.uint8))
        if mode == "receipt_photo":
            img = ImageEnhance.Contrast(img).enhance(0.55)
            # fold creases
            dr = ImageDraw.Draw(img)
            for y in (h // 3, 2 * h // 3):
                dr.line([(0, y), (w, y + random.randint(-12, 12))], fill=(200, 196, 188), width=4)
        bg.paste(img, (pad, pad))
        angle = random.uniform(2.5, 4.5) * random.choice([-1, 1])
        bg = bg.rotate(angle, resample=Image.BICUBIC, expand=False, fillcolor=(90, 80, 70))
        # perspective: top narrower than bottom
        W, H = bg.size
        dx = int(W * 0.04)
        coeffs = find_coeffs([(dx, 0), (W - dx, 0), (W, H), (0, H)], [(0, 0), (W, 0), (W, H), (0, H)])
        bg = bg.transform((W, H), Image.PERSPECTIVE, coeffs, Image.BICUBIC)
        a = np.asarray(bg).astype(np.float32)
        yy, xx = np.mgrid[0:H, 0:W]
        light = 1.0 - 0.32 * (xx / W) - 0.12 * (yy / H)  # uneven lamp light
        a *= light[:, :, None]
        a += np.array([6, 2, -8])  # warm cast
        a += np.random.normal(0, 4, a.shape)
        bg = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).filter(
            ImageFilter.GaussianBlur(1.3 if mode == "receipt_photo" else 0.9))
        scale = 0.6 if mode == "photo" else 0.85
        return bg.resize((int(W * scale), int(H * scale)), Image.LANCZOS)
    raise ValueError(mode)


def find_coeffs(pa, pb):
    matrix = []
    for p1, p2 in zip(pa, pb):
        matrix.append([p1[0], p1[1], 1, 0, 0, 0, -p2[0] * p1[0], -p2[0] * p1[1]])
        matrix.append([0, 0, 0, p1[0], p1[1], 1, -p2[1] * p1[0], -p2[1] * p1[1]])
    A = np.array(matrix, dtype=np.float64)
    B = np.array(pb, dtype=np.float64).reshape(8)
    return np.linalg.solve(A, B).tolist()


# ---------------------------------------------------------------- main

def num(x):
    return float(x) if x is not None else None


def main():
    OUT_IMG.mkdir(parents=True, exist_ok=True)
    tmp = ROOT / "scripts" / ".render"
    tmp.mkdir(exist_ok=True)
    truth = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for doc in docs:
            html = render_html(doc, tmp)
            hp = tmp / f"{doc['id']}.html"
            hp.write_text(html, encoding="utf-8")
            width = 620 if doc["style"] == "receipt" else 1240
            page = browser.new_page(viewport={"width": width, "height": 800})
            page.goto(hp.as_uri())
            page.wait_for_timeout(150)
            raw = tmp / f"{doc['id']}.png"
            page.screenshot(path=str(raw), full_page=True)
            page.close()
            out = degrade(Image.open(raw), doc["condition"])
            out.save(OUT_IMG / f"{doc['id']}.jpg", quality=82 if doc["condition"] == "digital" else 72)
            sup = S[doc["supplier"]] if doc["supplier"] else kiosk
            tt = doc["_totals"]
            truth.append(dict(
                id=doc["id"], file=f"/docs/{doc['id']}.jpg", received_at=doc["received_at"],
                channel=doc["channel"], condition=doc["condition"], scenario=doc["scenario"],
                expected_route=doc["expected_route"], expected_flags=doc["expected_flags"],
                truth=dict(
                    document_type=doc["document_type"], supplier_name=sup["name"],
                    supplier_vat_id=sup["vat_id"], invoice_number=doc["number"], invoice_date=doc["date"],
                    due_date=doc["due"], currency=doc["currency"],
                    prices_include_vat=bool(doc.get("include_vat")),
                    # The key records only what is PRINTED: receipts print no unit price or line VAT rate,
                    # multi-rate invoices print no total VAT line, receipts print no net subtotal.
                    lines=[dict(description=l["description"], quantity=num(l["quantity"]),
                                unit_price=None if doc.get("include_vat") else num(l["unit_price"]),
                                vat_rate=None if doc.get("include_vat") else num(l["vat_rate"]),
                                line_amount=num(l["net_amount"])) for l in doc["lines"]],
                    subtotal_net=None if doc.get("include_vat") else num(tt["subtotal"]),
                    total_vat=None if len([s for s in tt["summary"] if s["rate"] != 0]) > 1 else num(tt["vat"]), total_gross=num(tt["gross"]),
                    iban=doc["iban"], payment_reference=doc.get("reference"),
                    related_document=doc.get("reminder_of"),
                ),
            ))
        browser.close()
    (OUT_DATA / "ground-truth.json").write_text(json.dumps(truth, indent=2, ensure_ascii=False), encoding="utf-8")
    (OUT_DATA / "supplier-master.json").write_text(json.dumps(master, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"wrote {len(truth)} documents; transport typo valid={iban_valid(transport_typo_iban)}")


if __name__ == "__main__":
    main()
