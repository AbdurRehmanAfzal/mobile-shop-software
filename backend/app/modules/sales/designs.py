"""The looks of the sale bill (shopkeepers 2026-11-29, ADR-150): five more designs for the A4 page
and five for the 80 mm slip, beside the bill as it always was ("classic", `service.receipt_html`).

A design is only a look. `service.receipt_html` works out everything a bill says — the lines, the
tax by rate, an exchange's trade-in, installments, the change, the FBR number, the bill's QR — and
hands it over here as `P`; a design lays those same pieces out and adds nothing of its own. So a
figure is never computed twice, and a design can never say something the bill does not know:
no made-up FBR reference, no "checks passed" (the inspection page prints an empty list to tick by
hand), a real QR and real bars (`barcodes.codes.svg`).

80 mm designs end their style with `profile.THERMAL_INK` like every slip (ADR-135): a thermal head
prints black or nothing, so they use lines and boxes, never grey or a filled band.
"""

import html

from app.modules.auth import profile
from app.modules.barcodes.codes import svg as code_svg

e = html.escape

# words only the designs use: (English, Urdu)
_W = {
    "invoice": ("Sale invoice", "سیل بل"),
    "billTo": ("Customer", "گاہک"),
    "phone": ("Phone", "فون"),
    "cnic": ("CNIC", "شناختی کارڈ"),
    "sr": ("Sr", "نمبر"),
    "words": ("Amount in words", "رقم الفاظ میں"),
    "signC": ("Customer's signature", "گاہک کے دستخط"),
    "signS": ("Authorised signature and stamp", "مجاز دستخط اور مہر"),
    "stamp": ("Shop's stamp", "دکان کی مہر"),
    "thumb": ("Customer's thumb", "گاہک کا انگوٹھا"),
    "terms": ("Terms", "شرائط"),
    "payTo": ("Pay to", "ادائیگی"),
    "device": ("What was sold", "جو بیچا گیا"),
    "checks": (
        "Checked at the counter — tick each one",
        "کاؤنٹر پر چیک کیا — ہر ایک پر نشان لگائیں",
    ),
    "declare": (
        "The buyer has checked the item, its IMEI / serial number and its condition before leaving the counter.",
        "خریدار نے کاؤنٹر چھوڑنے سے پہلے چیز، اس کا IMEI / سیریل نمبر اور حالت خود چیک کر لی ہے۔",
    ),
    "stub": ("Shop's copy", "دکان کی کاپی"),
}
_CHECKS = (
    ("Display and touch", "ڈسپلے اور ٹچ"),
    ("Cameras", "کیمرے"),
    ("Face / fingerprint", "فیس / فنگر پرنٹ"),
    ("Charging port", "چارجنگ پورٹ"),
    ("Mic and earpiece", "مائیک اور ایئر پیس"),
    ("Wi-Fi and Bluetooth", "وائی فائی اور بلوٹوتھ"),
    ("Body and frame", "باڈی اور فریم"),
    ("Loudspeaker", "لاؤڈ اسپیکر"),
    ("Network / SIM", "نیٹ ورک / سم"),
    ("Buttons", "بٹن"),
    ("Battery", "بیٹری"),
    ("Box and accessories", "ڈبہ اور لوازمات"),
)


def _w(P: dict, key: str) -> str:
    # ADR-190: another document laid out by these designs (a payment receipt) names its own words
    en, ur = P.get("W", {}).get(key) or _W[key]
    return f"{en} / {ur}" if P["bi"] else (ur if P["ur"] else en)


# ---- shared pieces ----------------------------------------------------------------------------


def _doc(P: dict, css: str, body: str) -> str:
    thermal = P["thermal"]
    nast = P["ur"] or P["bi"]
    font = (
        '<link href="https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;700&display=swap" rel="stylesheet">'
        if nast
        else ""
    )
    family = "'Noto Nastaliq Urdu', serif" if P["ur"] else "Arial, Helvetica, sans-serif"
    from app.modules.exports.frame import PRINT_SAFE

    return f"""<!doctype html><html lang="{P["lang"]}" dir="{P["dir"]}"><head><meta charset="utf-8"><title>{P["no"]}</title>
{font}
<style>
@page {{ size: {"80mm auto" if thermal else "A4"}; margin: {"4mm" if thermal else "10mm"}; }}
* {{ box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }}
body {{ width: {"72mm" if thermal else "190mm"}; margin: 0 auto; font-family: {family}; font-size: {"11px" if thermal else "12.5px"}; color: #111; {"line-height: 1.9;" if P["ur"] else "line-height: 1.35;"} }}
h1 {{ margin: 0; font-size: {"15px" if thermal else "22px"}; }}
table {{ width: 100%; border-collapse: collapse; }} td, th {{ padding: 3px 2px; vertical-align: top; text-align: start; }}
.n {{ text-align: {P["num"]}; white-space: nowrap; direction: ltr; }} .c {{ text-align: center; }}
small {{ color: #555; direction: ltr; unicode-bidi: isolate; }}
.ur {{ font-family: 'Noto Nastaliq Urdu', serif; line-height: 1.9; }}
.mono {{ font-family: 'Courier New', monospace; direction: ltr; unicode-bidi: isolate; }} .imei {{ display: inline-block; }}
.row {{ display: flex; justify-content: space-between; gap: 8px; align-items: flex-start; }}
.tots td {{ padding: 2px 0; }} .tots tr.tot td {{ border-top: 1px solid #111; font-weight: bold; }}
.fbr {{ margin-top: 8px; }} .qr {{ width: 1in; height: 1in; margin: 4px auto; }} .qr svg, .bars svg {{ display: block; width: 100%; height: 100%; }}
.bars {{ height: 11mm; margin: 2px auto; }} .terms {{ white-space: pre-line; }}
img.logo {{ object-fit: contain; display: block; }}
{css}
{profile.THERMAL_INK if thermal else PRINT_SAFE}
</style></head><body>
{body}
</body></html>"""


def _logo(P: dict, height: int, extra: str = "") -> str:
    logo = P["H"]["logo"]
    return (
        f'<img class="logo" src="{logo}" alt="" style="max-height:{height}px;max-width:60%;{extra}">'
        if logo
        else ""
    )


def _head_lines(P: dict, *, address: bool = True, tax: bool = True) -> list[str]:
    """the shop's small lines, escaped: address, phones and contact, owner, tax numbers, social"""
    H = P["H"]
    out = []
    if address and H["address"]:
        out.append(e(H["address"]))
    line = " · ".join(H["phones"] + H["contact"])
    if line:
        out.append(e(line))
    if H["owner"]:
        out.append(e(("پروپرائٹر " if P["ur"] else "Prop. ") + H["owner"]))
    if tax and H["tax"]:
        out.append(e(" · ".join(f"{k} {v}" for k, v in H["tax"])))
    if H["social"]:
        out.append(e(" · ".join(H["social"])))
    return out


def _desc(ln: dict, *, bars: bool = False) -> str:
    """one line's description: the name, its details, the IMEI, what came with it"""
    out = f"<b>{ln['title']}</b>{ln['bits_html']}"
    if ln["imei"]:
        out += f'<div class="imei mono">IMEI {ln["imei"]}</div>'
        if bars:
            out += f'<div class="bars">{code_svg("code128", ln["imei_raw"])}</div>'
    if ln["extra"]:
        out += f"<div><small>{ln['extra']}</small></div>"
    return out


def _items(P: dict, *, sr: bool = False, bars: bool = False) -> str:
    T = P["T"]
    head = (f"<th>{_w(P, 'sr')}</th>" if sr else "") + (
        f'<th>{T["item"]}</th><th class="n">{T["qty"]}</th><th class="n">{T["price"]}</th><th class="n">{T["total"]}</th>'
    )
    rows = "".join(
        "<tr>"
        + (f'<td class="mono">{i:02d}</td>' if sr else "")
        + f'<td>{_desc(ln, bars=bars)}</td><td class="n">{ln["qty"]}</td><td class="n">{ln["price"]}</td><td class="n"><b>{ln["total"]}</b></td></tr>'
        for i, ln in enumerate(P["lines"], 1)
    )
    return f'<table class="it"><thead><tr>{head}</tr></thead><tbody>{rows}</tbody></table>'


def _tots(P: dict) -> str:
    return f'<table class="tots">{P["tot_rows"]}</table>'


def _terms(P: dict) -> str:
    F = P["F"]
    if P["bi"]:
        parts = [e(x) for x in (F["terms_en"], F["terms_ur"]) if x]
        if len(parts) == 2:
            return f'<div class="terms">{parts[0]}</div><div class="terms ur" dir="rtl">{parts[1]}</div>'
        return f'<div class="terms">{parts[0]}</div>' if parts else ""
    return f'<div class="terms">{e(F["terms"])}</div>' if F["terms"] else ""


def _bank(P: dict) -> str:
    return f"<div><b>{_w(P, 'payTo')}:</b> {e(P['F']['bank'])}</div>" if P["F"]["bank"] else ""


def _qr(P: dict, size: str = "0.9in") -> str:
    if not P["qr_svg"]:
        return ""
    return f'<div class="bq c"><div class="qr" style="width:{size};height:{size}">{P["qr_svg"]}</div><small>{P["qr_hint"]}</small></div>'


def _who(P: dict) -> str:
    """the customer with phone and CNIC when the bill has them"""
    bits = [f"<b>{P['party']}</b>"]
    if P["party_phone"]:
        bits.append(f"<small>{_w(P, 'phone')}: {P['party_phone']}</small>")
    if P["party_cnic"]:
        bits.append(f"<small>{_w(P, 'cnic')}: {P['party_cnic']}</small>")
    return "<br>".join(bits)


def _signs(P: dict) -> str:
    return f'<div class="signs"><div>{_w(P, "signC")}</div><div>{_w(P, "signS")}</div></div>'


def _tail(P: dict) -> str:
    """what every bill may carry after its totals: the amount in words, FBR, pending items"""
    return f'<div class="words"><small>{P["words"]}</small></div>{P["fbr_html"]}{P["pending_html"]}'


_SIGNS = ".signs { display: grid; grid-template-columns: 1fr 1fr; gap: 18mm; margin-top: 16mm; } .signs div { border-top: 1px solid #444; padding-top: 3px; text-align: center; font-size: 11px; }"


# ---- A4 ---------------------------------------------------------------------------------------


def _a4_navy(P: dict) -> str:
    """a dark band on top, the customer and cashier as two cards, the totals in a dark box"""
    T = P["T"]
    lines = "".join(f"<div>{x}</div>" for x in _head_lines(P, tax=False))
    tax = " · ".join(f"{k} {e(v)}" for k, v in P["H"]["tax"])
    css = (
        """
.band { background: #0B1120; color: #fff; padding: 7mm 8mm; border-bottom: 4px solid #2F6FE4; }
.band small, .band .sub { color: #C9D4E5; } .band h1 { color: #fff; } .band .no { font-size: 20px; font-weight: 800; }
.band .lab { color: #7FB0FF; font-size: 10px; letter-spacing: .18em; text-transform: uppercase; font-weight: bold; }
.cards { display: grid; grid-template-columns: 1fr 1fr; gap: 5mm; margin-top: 6mm; }
.card { border: 1px solid #D5DBE5; background: #F6F8FB; border-radius: 3mm; padding: 4mm; }
.lab2 { font-size: 10px; text-transform: uppercase; letter-spacing: .08em; color: #2F6FE4; font-weight: bold; }
.chip { display: inline-block; border-radius: 99px; padding: 1px 10px; font-weight: 800; font-size: 11px; background: #D9F5E3; color: #0B6B3A; }
.chip.due { background: #FDE7C8; color: #8A4B00; }
.it { margin-top: 6mm; border: 1px solid #D5DBE5; } .it th { background: #EEF1F6; padding: 8px 10px; font-size: 10.5px; text-transform: uppercase; border-bottom: 1px solid #D5DBE5; }
.it td { padding: 10px; border-bottom: 1px solid #E6EAF0; } .it b { font-size: 14px; }
.imei { background: #0B1120; color: #fff; border-radius: 4px; padding: 2px 8px; margin-top: 4px; font-size: 11px; font-weight: bold; }
.low { display: grid; grid-template-columns: 7fr 5fr; gap: 6mm; margin-top: 6mm; align-items: start; }
.dark { background: #0B1120; color: #fff; border-radius: 3mm; padding: 5mm; } .dark small { color: #C9D4E5; }
.dark .tots tr.tot td { border-top: 1px solid #44506A; font-size: 16px; padding-top: 5px; }
.note { border: 1px solid #D5DBE5; background: #F6F8FB; border-radius: 3mm; padding: 4mm; margin-bottom: 3mm; font-size: 11.5px; }
.words { margin-top: 3mm; } .foot { margin-top: 6mm; border-top: 1px solid #D5DBE5; padding-top: 4mm; }
"""
        + _SIGNS
    )
    status = (
        f'<span class="chip">{T["paid"]}</span>'
        if P["clear"]
        else f'<span class="chip due">{T["due"]} {P["due"]}</span>'
    )
    terms, bank = _terms(P), _bank(P)
    body = f"""
<div class="band row">
  <div class="row" style="justify-content:flex-start;gap:5mm">{_logo(P, 56)}<div><h1>{e(P["H"]["name"])}</h1>
  {f'<div class="sub"><i>{e(P["H"]["tagline"])}</i></div>' if P["H"]["tagline"] else ""}<small>{lines}</small></div></div>
  <div style="text-align:end"><div class="lab">{_w(P, "invoice")}</div><div class="no mono">{P["no"]}</div><small>{P["when"]}</small>{f"<div><small>{tax}</small></div>" if tax else ""}</div>
</div>
<div class="cards">
  <div class="card"><div class="lab2">{_w(P, "billTo")}</div>{_who(P)}</div>
  <div class="card row"><div><div class="lab2">{T["cashier"]}</div><b>{P["cashier"] or "—"}</b></div><div>{status}</div></div>
</div>
{_items(P)}
<div class="low">
  <div>{f'<div class="note">{bank}</div>' if bank else ""}{f'<div class="note"><b>{_w(P, "terms")}</b>{terms}</div>' if terms else ""}{_tail(P)}</div>
  <div class="dark">{_tots(P)}</div>
</div>
{_signs(P)}
<div class="foot row"><div><b>{P["thanks"]}</b>{f"<div><small>{e(P['F']['hours'])}</small></div>" if P["F"]["hours"] else ""}</div>{_qr(P, "0.8in")}</div>
"""
    return _doc(P, css, body)


def _a4_minimal(P: dict) -> str:
    """much white, thin lines, the amount set apart"""
    lines = "".join(f"<div>{x}</div>" for x in _head_lines(P))
    css = """
body { padding-top: 6mm; } h1 { font-weight: 300; font-size: 28px; letter-spacing: -.01em; }
.top { border-bottom: 1px solid #DDD; padding-bottom: 9mm; } .lab { font-size: 10px; letter-spacing: .22em; text-transform: uppercase; color: #888; }
.no { font-size: 22px; font-weight: 600; margin-top: 2px; } .to { margin-top: 7mm; border-top: 1px solid #EEE; padding-top: 4mm; }
.it { margin-top: 9mm; } .it th { font-size: 10px; letter-spacing: .18em; text-transform: uppercase; color: #888; font-weight: 600; border-bottom: 1px solid #DDD; padding: 0 0 4mm; }
.it td { padding: 6mm 0; border-bottom: 1px solid #EEE; } .it b { font-size: 17px; font-weight: 600; }
.imei { border: 1px solid #DDD; background: #FAFAFA; border-radius: 4px; padding: 3px 10px; margin-top: 5px; font-size: 11px; }
.sum { width: 78mm; margin-inline-start: auto; margin-top: 8mm; } .sum .tots tr.tot td { border-top: 1px solid #111; font-size: 20px; padding-top: 6px; }
.words { text-align: end; margin-top: 2mm; } .foot { margin-top: 12mm; border-top: 1px solid #DDD; padding-top: 6mm; color: #555; font-size: 11.5px; }
"""
    body = f"""
<div class="top row">
  <div>{_logo(P, 46, "margin-bottom:5mm")}<h1>{e(P["H"]["name"])}</h1>{f"<div><i>{e(P['H']['tagline'])}</i></div>" if P["H"]["tagline"] else ""}<small>{lines}</small></div>
  <div style="text-align:end"><div class="lab">{_w(P, "invoice")}</div><div class="no mono">{P["no"]}</div><small>{P["when"]}</small>
    <div class="to"><div class="lab">{_w(P, "billTo")}</div>{_who(P)}{f"<div><small>{P['T']['cashier']}: {P['cashier']}</small></div>" if P["cashier"] else ""}</div></div>
</div>
{_items(P)}
<div class="sum">{_tots(P)}</div>
{_tail(P)}
<div class="foot row"><div>{_bank(P)}{_terms(P)}{f"<div>{e(P['F']['hours'])}</div>" if P["F"]["hours"] else ""}<div style="color:#111;font-weight:600;margin-top:3mm">{P["thanks"]}</div></div>{_qr(P, "0.85in")}</div>
"""
    return _doc(P, css, body)


def _a4_tax(P: dict) -> str:
    """a ruled commercial invoice: the tax numbers in a grid, the buyer's particulars, a numbered
    table, the amount in words, a place for the stamp and the signature"""
    T = P["T"]
    H = P["H"]
    tax = "".join(f"<tr><td>{k}</td><td class='n'><b>{e(v)}</b></td></tr>" for k, v in H["tax"])
    lines = "".join(f"<div>{x}</div>" for x in _head_lines(P, tax=False))
    css = """
.box { border: 2px solid #111; } .strip { background: #111; color: #fff; padding: 2mm 4mm; font-weight: 800; text-transform: uppercase; letter-spacing: .06em; font-size: 11px; }
.hd { display: grid; grid-template-columns: 7fr 5fr; border-bottom: 2px solid #111; } .hd > div { padding: 4mm; } .hd > div + div { border-inline-start: 2px solid #111; }
h1 { text-transform: uppercase; font-weight: 900; } .two { display: grid; grid-template-columns: 1fr 1fr; border-bottom: 2px solid #111; } .two > div { padding: 3mm 4mm; } .two > div + div { border-inline-start: 2px solid #111; }
.lab { font-size: 10px; text-transform: uppercase; color: #555; font-weight: bold; }
.it th { background: #EEE; border-bottom: 2px solid #111; padding: 2mm; font-size: 10px; text-transform: uppercase; } .it td { padding: 3mm 2mm; border-bottom: 1px solid #999; }
.it th + th, .it td + td { border-inline-start: 1px solid #999; } .imei { border: 1px solid #777; background: #F3F3F3; padding: 1px 6px; margin-top: 3px; font-weight: bold; font-size: 11px; }
.bot { display: grid; grid-template-columns: 7fr 5fr; border-top: 2px solid #111; } .bot > div { padding: 3mm 4mm; } .bot > div + div { border-inline-start: 2px solid #111; }
.tots tr.tot td { background: #111; color: #fff; padding: 3px 5px; font-size: 14px; border: 0; }
.end { border-top: 2px solid #111; padding: 4mm; display: grid; grid-template-columns: auto 1fr auto auto; gap: 5mm; align-items: end; }
.stamp { border: 2px dashed #888; border-radius: 3mm; padding: 6mm 5mm; font-size: 10px; text-transform: uppercase; color: #666; font-weight: bold; }
.sg { width: 45mm; border-top: 1px solid #111; padding-top: 2px; text-align: center; font-size: 10px; text-transform: uppercase; font-weight: bold; }
.words small { color: #111; font-weight: bold; font-size: 12px; }
"""
    body = f"""
<div class="box">
  <div class="strip">{_w(P, "invoice")}</div>
  <div class="hd"><div class="row" style="justify-content:flex-start;gap:4mm">{_logo(P, 52)}<div><h1>{e(H["name"])}</h1>{f"<div><small>{e(H['legal'])}</small></div>" if H["legal"] else ""}<small>{lines}</small></div></div>
    <div><table>{tax or "<tr><td></td></tr>"}</table></div></div>
  <div class="two"><div><div class="lab">{_w(P, "billTo")}</div>{_who(P)}</div>
    <div><table><tr><td>{_w(P, "invoice")}</td><td class="n mono"><b>{P["no"]}</b></td></tr><tr><td colspan="2" class="n">{P["when"]}</td></tr>
    {f'<tr><td>{T["cashier"]}</td><td class="n"><b>{P["cashier"]}</b></td></tr>' if P["cashier"] else ""}</table></div></div>
  {_items(P, sr=True)}
  <div class="bot"><div><div class="lab">{_w(P, "words")}</div><div class="words"><small>{P["words"]}</small></div>{_bank(P)}{P["fbr_html"]}{P["pending_html"]}</div><div>{_tots(P)}</div></div>
  <div class="end">{_qr(P, "0.8in") or "<div></div>"}<div style="font-size:11px">{_terms(P)}<div><b>{P["thanks"]}</b></div></div><div class="stamp">{_w(P, "stamp")}</div><div class="sg">{_w(P, "signS")}</div></div>
</div>
"""
    return _doc(P, css, body)


def _a4_bilingual(P: dict) -> str:
    """English and Urdu side by side: both names, both headings, both terms"""
    T = P["T"]
    H = P["H"]
    lines = "".join(f"<div>{x}</div>" for x in _head_lines(P))
    css = (
        """
.hd { border: 2px solid #111; border-radius: 4mm; background: #F7F7F5; padding: 5mm; display: grid; grid-template-columns: 1fr auto 1fr; gap: 4mm; align-items: center; }
.pill { background: #111; color: #fff; border-radius: 99px; padding: 2px 12px; font-weight: bold; font-size: 11px; display: inline-block; }
.who { margin-top: 5mm; border: 1px solid #BBB; border-radius: 3mm; padding: 3mm 4mm; display: grid; grid-template-columns: 1fr 1fr; gap: 4mm; }
.it { margin-top: 5mm; border: 2px solid #111; } .it th { background: #111; color: #fff; padding: 2.5mm 3mm; } .it td { padding: 4mm 3mm; border-bottom: 1px solid #DDD; } .it b { font-size: 15px; }
.imei { border: 1px solid #C9A227; background: #FFF8E1; border-radius: 4px; padding: 2px 8px; margin-top: 4px; font-weight: bold; font-size: 11px; }
.low { display: grid; grid-template-columns: 7fr 5fr; gap: 5mm; margin-top: 6mm; align-items: start; }
.tbox { border: 2px solid #111; border-radius: 3mm; padding: 4mm; } .tbox .tots tr.tot td { background: #111; color: #fff; padding: 4px 6px; font-size: 14px; border: 0; }
.note { border: 1px solid #BBB; border-radius: 3mm; padding: 3mm 4mm; margin-bottom: 3mm; } .foot { margin-top: 7mm; border-top: 2px solid #111; padding-top: 4mm; }
"""
        + _SIGNS
    )
    terms, bank = _terms(P), _bank(P)
    body = f"""
<div class="hd">
  <div>{_logo(P, 44, "margin-bottom:2mm")}<h1>{e(H["name_en"])}</h1><small>{lines}</small></div>
  <div class="c"><span class="pill">{_w(P, "invoice")}</span><div class="mono" style="font-weight:900;font-size:17px;margin-top:2mm">{P["no"]}</div><small>{P["when"]}</small></div>
  <div style="text-align:right" dir="rtl">{f'<h1 class="ur">{e(H["name_ur"])}</h1>' if H["name_ur"] else ""}</div>
</div>
<div class="who"><div><small>{_w(P, "billTo")}</small><br>{_who(P)}</div><div><small>{T["cashier"]}</small><br><b>{P["cashier"] or "—"}</b></div></div>
{_items(P)}
<div class="low">
  <div>{f'<div class="note"><b>{_w(P, "terms")}</b>{terms}</div>' if terms else ""}{f'<div class="note">{bank}</div>' if bank else ""}{_tail(P)}</div>
  <div class="tbox">{_tots(P)}</div>
</div>
{_signs(P)}
<div class="foot row"><div><b>{P["thanks"]}</b></div>{_qr(P, "0.8in")}</div>
"""
    return _doc(P, css, body)


def _a4_inspection(P: dict) -> str:
    """the sale with a hand-over sheet: what was sold with its IMEI, a list of checks to tick at the
    counter (printed empty — the software does not claim a check it did not record), the buyer's
    declaration, thumb and signature"""
    T = P["T"]
    H = P["H"]
    lines = " · ".join(_head_lines(P))
    plain = bool(P.get("plain"))  # ADR-190: no phone is handed over on a payment receipt
    checks = "".join(
        f"<div><span></span>{f'{en} / {ur}' if P['bi'] else (ur if P['ur'] else en)}</div>"
        for en, ur in _CHECKS
    )
    css = """
.hd { border-bottom: 2px solid #111; padding-bottom: 4mm; } h1 { font-size: 19px; text-transform: uppercase; font-weight: 900; }
.two { display: grid; grid-template-columns: 5fr 7fr; gap: 4mm; margin-top: 4mm; } .card { border: 1px solid #BBB; border-radius: 3mm; padding: 3.5mm; }
.card.strong { border: 2px solid #111; background: #F6F6F4; } .lab { font-size: 10px; text-transform: uppercase; font-weight: bold; color: #1D4FB8; }
.it { margin-top: 2mm; } .it th { font-size: 10px; text-transform: uppercase; border-bottom: 1px solid #111; } .it td { padding: 2mm 1mm; border-bottom: 1px solid #DDD; }
.imei { border: 1px solid #999; background: #fff; border-radius: 3px; padding: 1px 8px; margin-top: 3px; font-weight: 900; font-size: 12px; letter-spacing: .04em; }
.qc { border: 1px solid #BBB; border-radius: 3mm; padding: 3.5mm; margin-top: 4mm; } .qc .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 1.5mm 4mm; margin-top: 2mm; font-size: 11.5px; }
.qc .grid div { display: flex; align-items: center; gap: 2mm; } .qc .grid span { width: 4mm; height: 4mm; border: 1.5px solid #111; border-radius: 2px; flex: none; }
.money { border: 1px solid #BBB; border-radius: 3mm; padding: 3.5mm; margin-top: 4mm; } .money .tots { width: 80mm; margin-inline-start: auto; }
.last { display: grid; grid-template-columns: 7fr 5fr; gap: 4mm; margin-top: 4mm; align-items: stretch; } .decl { border: 1px solid #BBB; border-radius: 3mm; padding: 3.5mm; background: #FFFBEF; font-size: 11.5px; }
.sig { border: 2px solid #111; border-radius: 3mm; padding: 3mm; display: grid; grid-template-columns: 22mm 1fr; gap: 3mm; }
.thumb { border: 1px dashed #777; border-radius: 2mm; height: 26mm; font-size: 9px; color: #666; display: flex; align-items: center; justify-content: center; text-align: center; }
.sline { display: flex; flex-direction: column; justify-content: flex-end; } .sline div { border-top: 1px solid #111; padding-top: 2px; text-align: center; font-size: 10px; font-weight: bold; text-transform: uppercase; }
.foot { margin-top: 4mm; border-top: 1px solid #BBB; padding-top: 3mm; }
"""
    body = f"""
<div class="hd row"><div class="row" style="justify-content:flex-start;gap:4mm">{_logo(P, 46)}<div><h1>{e(H["name"])}</h1><small>{lines}</small></div></div>
  <div style="text-align:end"><div class="mono" style="font-size:17px;font-weight:900">{P["no"]}</div><small>{P["when"]}</small></div></div>
<div class="two"><div class="card"><div class="lab">{_w(P, "billTo")}</div>{_who(P)}{f"<div><small>{T['cashier']}: {P['cashier']}</small></div>" if P["cashier"] else ""}</div>
  <div class="card strong"><div class="lab" style="color:#555">{_w(P, "device")}</div>{_items(P)}</div></div>
{f'<div class="qc"><b>{_w(P, "checks")}</b><div class="grid">{checks}</div></div>' if not plain else ""}
<div class="money">{_tots(P)}{_tail(P)}</div>
<div class="last"><div class="decl">{f'<p style="margin:0 0 2mm">{_w(P, "declare")}</p>' if not plain else ""}{_terms(P)}{_bank(P)}</div>
  <div class="sig"><div class="thumb">{_w(P, "thumb")}</div><div class="sline"><div>{_w(P, "signC")}</div></div></div></div>
<div class="foot row"><div><b>{P["thanks"]}</b></div>{_qr(P, "0.7in")}</div>
"""
    return _doc(P, css, body)


# ---- 80 mm ------------------------------------------------------------------------------------


def _slip_head(P: dict, *, logo: int = 44) -> str:
    H = P["H"]
    lines = "".join(f"<div><small>{x}</small></div>" for x in _head_lines(P))
    return f'<div class="c">{_logo(P, logo, "margin:0 auto 3px")}<h1>{e(H["name"])}</h1>{f"<div><i>{e(H['tagline'])}</i></div>" if H["tagline"] else ""}{lines}</div>'


def _slip_foot(P: dict) -> str:
    F = P["F"]
    return (
        f"{_terms(P)}{_bank(P)}{f'<div><small>{e(F["hours"])}</small></div>' if F['hours'] else ''}"
    )


def _80_sharp(P: dict) -> str:
    """boxed and ruled: the bill's facts in a box, the item table framed, the total in a heavy box"""
    T = P["T"]
    css = """
.cut { border-bottom: 2px dashed #000; padding-bottom: 5px; margin-bottom: 5px; } .meta { border: 1px solid #000; border-radius: 4px; padding: 3px 5px; }
.meta .row:first-child { border-bottom: 1px solid #000; padding-bottom: 2px; margin-bottom: 2px; font-weight: 800; }
.it { border: 1.5px solid #000; margin-top: 5px; } .it th { border-bottom: 1.5px solid #000; font-size: 10px; text-transform: uppercase; padding: 2px 3px; } .it td { padding: 3px; }
.imei { border: 1.5px solid #000; border-radius: 3px; padding: 1px 5px; margin-top: 3px; font-weight: 800; font-size: 10.5px; letter-spacing: .03em; }
.tots { margin-top: 5px; border-top: 2px solid #000; } .tots tr.tot td { border: 2px solid #000; border-inline: 0; font-size: 14px; padding: 3px 0; }
.words { border-top: 1px dashed #000; margin-top: 3px; padding-top: 2px; } .end { border-top: 2px dashed #000; margin-top: 6px; padding-top: 5px; }
"""
    body = f"""
<div class="cut">{_slip_head(P)}</div>
<div class="meta"><div class="row"><span class="mono">{P["no"]}</span><span class="mono">{P["when"]}</span></div>
<div class="row"><span>{P["party"]}</span><span>{f"{T['cashier']}: {P['cashier']}" if P["cashier"] else ""}</span></div></div>
{_items(P)}{_tots(P)}{_tail(P)}
<div class="c" style="margin-top:4px">{_slip_foot(P)}</div>
<div class="end c">{_qr(P, "0.85in")}<div style="font-weight:800;text-transform:uppercase">{P["thanks"]}</div></div>
"""
    return _doc(P, css, body)


def _80_barcode(P: dict) -> str:
    """the bill number and each IMEI as bars a scanner reads; total, paid and due in three boxes"""
    T = P["T"]
    H = P["H"]
    css = """
.top { border-bottom: 2px solid #000; padding-bottom: 4px; margin-bottom: 4px; } .billbars { border: 1px solid #000; border-radius: 4px; padding: 3px; margin-bottom: 4px; }
.it th { display: none; } .it td { padding: 3px 0; border-bottom: 1px dashed #000; } .imei { font-weight: 800; font-size: 10.5px; }
.three { display: grid; grid-template-columns: 1fr 1fr 1fr; border: 2px solid #000; border-radius: 4px; margin-top: 5px; text-align: center; }
.three div { padding: 3px 1px; } .three div + div { border-inline-start: 1px solid #000; } .three small { display: block; text-transform: uppercase; font-size: 9px; } .three b { font-size: 12.5px; direction: ltr; unicode-bidi: isolate; }
.tots { margin-top: 4px; } .end { border-top: 1px solid #000; margin-top: 5px; padding-top: 4px; }
"""
    phone = e(" · ".join(([H["city"]] if H["city"] else []) + H["phones"][:1]))
    body = f"""
<div class="top row"><div><h1 style="text-align:start">{e(H["name"])}</h1><small>{phone}</small></div>{_logo(P, 34)}</div>
<div class="billbars c"><div class="bars">{code_svg("code128", P["no_raw"])}</div><b class="mono">{P["no"]}</b><div><small>{P["when"]}</small></div></div>
<div class="row"><span>{P["party"]}</span><span>{f"{T['cashier']}: {P['cashier']}" if P["cashier"] else ""}</span></div>
{_items(P, bars=True)}
<div class="three"><div><small>{T["grand"]}</small><b>{P["grand"]}</b></div><div><small>{T["paid"]}</small><b>{P["paid"]}</b></div><div><small>{T["due"]}</small><b>{P["due"]}</b></div></div>
{_tots(P)}{_tail(P)}
<div class="c" style="margin-top:4px">{_slip_foot(P)}</div>
<div class="end row"><div><b>{P["thanks"]}</b></div>{_qr(P, "0.7in")}</div>
"""
    return _doc(P, css, body)


def _80_compact(P: dict) -> str:
    """as little paper as the bill allows: one line of shop, the items one under the other"""
    T = P["T"]
    H = P["H"]
    css = """
body { font-size: 10.5px; line-height: 1.25; } h1 { font-size: 13px; } .top { border-bottom: 1px solid #000; padding-bottom: 3px; margin-bottom: 3px; }
.it th { display: none; } .it td { padding: 1px 0; } .it { border-bottom: 1px solid #000; margin-bottom: 2px; } .it small { font-size: 9.5px; }
.imei { font-weight: 800; font-size: 10px; } .tots td { padding: 0; } .tots tr.tot td { border-top: 1px solid #000; border-bottom: 1px solid #000; font-size: 12px; }
.end { border-top: 1px dashed #000; margin-top: 4px; padding-top: 3px; font-size: 9.5px; } .words small { font-size: 9.5px; }
"""
    first = " · ".join(
        x for x in ([e(H["city"])] if H["city"] else []) + [e(p) for p in H["phones"][:1]]
    )
    tax = " · ".join(f"{k} {e(v)}" for k, v in H["tax"])
    body = f"""
<div class="top c"><h1>{e(H["name"])}</h1><div>{first}</div>{f"<div>{tax}</div>" if tax else ""}<div class="mono">{P["no"]} · {P["when"]}</div></div>
<div class="row" style="border-bottom:1px dashed #000;padding-bottom:2px;margin-bottom:2px"><span>{P["party"]}</span><span>{f"{T['cashier']}: {P['cashier']}" if P["cashier"] else ""}</span></div>
{_items(P)}{_tots(P)}{_tail(P)}
<div class="end row"><div>{_slip_foot(P)}<b>{P["thanks"]}</b></div>{_qr(P, "0.6in")}</div>
"""
    return _doc(P, css, body)


def _80_bilingual(P: dict) -> str:
    """Urdu and English together on the slip: both names, both words for every amount, both terms"""
    T = P["T"]
    H = P["H"]
    css = """
.top { border-bottom: 2px solid #000; padding-bottom: 4px; margin-bottom: 5px; } .meta { border: 1px solid #000; border-radius: 4px; padding: 3px 5px; }
.it { margin-top: 5px; border: 1px solid #000; } .it th { border-bottom: 1px solid #000; font-size: 9.5px; padding: 2px 3px; } .it td { padding: 3px; }
.imei { border: 1px solid #000; border-radius: 3px; padding: 1px 5px; margin-top: 2px; font-weight: 800; font-size: 10.5px; }
.tots { margin-top: 4px; border-top: 1px solid #000; } .tots tr.tot td { font-size: 13px; } .note { border: 1px solid #000; border-radius: 4px; padding: 3px 5px; margin-top: 5px; text-align: center; }
.end { border-top: 1px dashed #000; margin-top: 5px; padding-top: 4px; }
"""
    lines = "".join(f"<div><small>{x}</small></div>" for x in _head_lines(P))
    body = f"""
<div class="top c">{_logo(P, 40, "margin:0 auto 3px")}{f'<div class="ur" dir="rtl" style="font-size:16px;font-weight:bold">{e(H["name_ur"])}</div>' if H["name_ur"] else ""}<h1>{e(H["name_en"])}</h1>{lines}</div>
<div class="meta"><div class="row"><b class="mono">{P["no"]}</b><span class="mono">{P["when"]}</span></div>
<div class="row"><span>{P["party"]}</span><span>{f"{T['cashier']}: {P['cashier']}" if P["cashier"] else ""}</span></div></div>
{_items(P)}{_tots(P)}{_tail(P)}
{f'<div class="note">{_slip_foot(P)}</div>' if _slip_foot(P) else ""}
<div class="end c">{_qr(P, "0.8in")}<b>{P["thanks"]}</b></div>
"""
    return _doc(P, css, body)


def _80_warranty(P: dict) -> str:
    """the bill's QR first, the terms in a box, and a strip to cut off for the shop"""
    T = P["T"]
    H = P["H"]
    css = """
.top { border-bottom: 1px solid #000; padding-bottom: 4px; } .qbox { border: 2px solid #000; border-radius: 5px; padding: 4px; margin: 5px 0; display: flex; gap: 6px; align-items: center; }
.qbox .qr { margin: 0; flex: none; } .it th { display: none; } .it td { padding: 3px 0; } .it { border-top: 1px solid #000; }
.imei { border: 1.5px solid #000; border-radius: 3px; padding: 1px 5px; margin-top: 2px; font-weight: 800; font-size: 10.5px; }
.tots { border-top: 2px solid #000; border-bottom: 2px solid #000; margin-top: 4px; } .note { border: 1px solid #000; border-radius: 4px; padding: 3px 5px; margin-top: 5px; text-align: center; }
.stub { border-top: 2px dashed #000; margin-top: 8px; padding-top: 5px; } .stub .lab { text-align: center; font-size: 9px; letter-spacing: .15em; text-transform: uppercase; font-weight: 800; margin-bottom: 2px; }
"""
    phone = e(" · ".join(([H["city"]] if H["city"] else []) + H["phones"][:1]))
    qbox = (
        f'<div class="qbox"><div class="qr" style="width:0.95in;height:0.95in">{P["qr_svg"]}</div><div><b>{P["qr_hint"]}</b><div class="mono">{P["no"]}</div></div></div>'
        if P["qr_svg"]
        else ""
    )
    stub_items = "".join(
        f"<div>{ln['title']}{' · ' + ln['imei'] if ln['imei'] else ''}</div>" for ln in P["lines"]
    )
    foot = _slip_foot(P)
    body = f"""
<div class="top c">{_logo(P, 40, "margin:0 auto 3px")}<h1>{e(H["name"])}</h1><small>{phone}</small><div class="mono">{P["no"]} · {P["when"]}</div></div>
{qbox}
<div class="row"><span>{_w(P, "billTo")}</span><b>{P["party"]}</b></div>
{f'<div class="row"><span>{T["cashier"]}</span><b>{P["cashier"]}</b></div>' if P["cashier"] else ""}
{_items(P)}{_tots(P)}{_tail(P)}
{f'<div class="note">{foot}</div>' if foot else ""}
<div class="c" style="margin-top:4px"><b>{P["thanks"]}</b></div>
<div class="stub"><div class="lab">- - - {_w(P, "stub")} - - -</div>
<div class="row"><b class="mono">{P["no"]}</b><b class="mono">{P["grand"]}</b></div>{stub_items}
<div>{P["party"]}{f" · {T['cashier']}: {P['cashier']}" if P["cashier"] else ""}</div></div>
"""
    return _doc(P, css, body)


_A4 = {
    "navy": _a4_navy,
    "minimal": _a4_minimal,
    "tax": _a4_tax,
    "bilingual": _a4_bilingual,
    "inspection": _a4_inspection,
}
_80 = {
    "sharp": _80_sharp,
    "barcode": _80_barcode,
    "compact": _80_compact,
    "bilingual": _80_bilingual,
    "warranty": _80_warranty,
}


def pick(shop, fmt: str, asked: str | None) -> str:
    """the design to print: the one asked for (a preview) when it exists for this paper, else the
    shop's own choice, else the bill as it always was"""
    key = "design_80" if fmt == "thermal" else "design_a4"
    allowed = profile.DESIGNS[key]
    if asked in allowed:
        return asked
    return profile.print_prefs(shop)[key]


def render(design: str, P: dict) -> str:
    return (_80 if P["thermal"] else _A4)[design](P)
