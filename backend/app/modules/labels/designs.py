"""The looks of a price sticker (shopkeepers 2026-11-29, ADR-151): five designs beside the sticker
as it always was ("classic", `service._label`).

A design only lays out the parts `service` already made — the same ticks decide what is printed
(`want`), the bars are the same real code (`barcodes.codes.svg`, the IMEI or the shop's code as
chosen, ADR-106) and a price in code is the shop's own (`shop_code`, only for a login that may see
cost, ADR-117). A short roll (under `COMPACT_H`) keeps the compact sticker whatever the design:
nothing else fits it.
"""

import html

from app.modules.barcodes import codes

DESIGNS = ("classic", "standard", "grid", "tag", "qr", "showcase")
e = html.escape


def css(s: float) -> str:
    """the designs' style; `s` is the type scale of the page (a 25 mm sticker is 1)"""
    m = lambda v: f"{v * s:.2f}mm"
    return f"""
    .dz{{justify-content:flex-start;gap:{m(0.35)}}}
    .dz .one{{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}}
    .dz .nm{{font-size:{m(2.6)};font-weight:900;line-height:1.1}}
    .dz .two{{overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;min-width:0;flex:0 0 auto;line-height:1.18;padding-bottom:{m(0.15)}}}
    .dz .sp{{font-size:{m(1.9)};font-weight:600;line-height:1.15}}
    .dz .sh{{font-size:{m(1.9)};font-weight:800;text-transform:uppercase;letter-spacing:.02em}}
    .dz .mn{{font-family:'Courier New',monospace;font-size:{m(1.8)};font-weight:700;line-height:1.15}}
    .dz .pr{{font-size:{m(3.4)};font-weight:900;white-space:nowrap;letter-spacing:-.01em;line-height:1}}
    .dz .sp,.dz .sh,.dz .hd,.dz .ft,.dz .mid{{flex-shrink:0}}
    .dz .hd,.dz .ft{{display:flex;align-items:center;justify-content:space-between;gap:1mm;flex:0 0 auto;min-width:0}}
    .dz .ft{{align-items:flex-end}} .dz .ft>div:first-child{{min-width:0}}
    .dz .grow{{flex:1 1 auto;min-height:0;display:flex;flex-direction:column;justify-content:center}}
    .dz .grow .bar{{flex:1 1 {m(7)};height:auto;min-height:{m(3.5)};max-height:{m(8)};position:relative}}
    .dz .grow .bar svg{{position:absolute;top:0;left:0;width:100%;height:100%}}
    .dz .txt{{font-family:'Courier New',monospace;font-size:{m(1.8)};font-weight:700;text-align:center;letter-spacing:.06em;white-space:nowrap}}
    .d-standard .hd{{border-bottom:0.25mm solid #000;padding-bottom:{m(0.2)}}}
    .d-standard .ft{{border-top:0.25mm solid #000;padding-top:{m(0.3)}}}
    .d-grid .tagx{{background:#000;color:#fff;font-size:{m(1.6)};font-weight:800;text-transform:uppercase;padding:0 {m(0.6)};white-space:nowrap}}
    .d-grid .g{{display:grid;grid-template-columns:1fr 1fr;border:0.25mm solid #000;font-size:{m(1.75)};font-weight:700;flex:0 0 auto}}
    .d-grid .g div{{padding:{m(0.15)} {m(0.5)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}}
    .d-grid .g div:nth-child(odd){{border-inline-end:0.25mm solid #000}} .d-grid .g div:nth-child(-n+2){{border-bottom:0.25mm solid #000}}
    .d-grid .im{{border:0.2mm solid #000;padding:{m(0.1)} {m(0.5)};flex:0 0 auto}}
    .d-grid .ft .bar{{flex:1 1 auto;min-width:0;height:{m(5.5)}}} .d-grid .ft>div:last-child{{flex:0 0 auto}} .d-grid .pr{{font-size:{m(2.8)}}}
    .d-grid .tagx{{max-width:42%;overflow:hidden;text-overflow:ellipsis;flex:0 1 auto}} .d-grid .hd .nm{{flex:1 1 auto}}
    .d-tag{{text-align:center}} .d-tag .ft{{border-top:0.25mm solid #000;padding-top:{m(0.3)}}}
    .d-tag .pr{{background:#000;color:#fff;padding:{m(0.3)} {m(0.8)};border-radius:{m(0.4)};font-size:{m(3)}}}
    .d-qr .hd{{border-bottom:0.25mm solid #000;padding-bottom:{m(0.2)}}} .d-qr .ft{{border-top:0.25mm solid #000;padding-top:{m(0.2)}}}
    .d-qr .mid{{display:flex;gap:{m(1)};align-items:center;flex:1 1 auto;min-height:0;overflow:hidden}}
    .d-qr .q{{flex:0 0 auto;width:{m(10.5)};height:{m(10.5)};border:0.2mm solid #000;padding:{m(0.2)}}} .d-qr .q svg{{display:block;width:100%;height:100%}}
    .d-qr .hd .sh{{max-width:45%}} .d-qr .pr{{font-size:{m(2.7)}}} .d-qr .ft .mn{{font-size:{m(1.65)}}}
    .d-qr .rt{{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:{m(0.4)}}} .d-qr .rt .bar{{height:{m(5.5)}}}
    .d-qr .bd{{display:flex;flex-wrap:wrap;gap:{m(0.4)}}} .d-qr .bd span{{font-size:{m(1.5)};font-weight:800;text-transform:uppercase;border:0.2mm solid #000;padding:0 {m(0.5)};white-space:nowrap}}
    .d-qr .bd span:first-child{{background:#000;color:#fff}}
    .label.d-showcase{{padding:0}} .d-showcase .hd{{background:#000;color:#fff;padding:{m(0.5)} {m(1.2)}}} .d-showcase .hd .mn{{font-weight:600}}
    .d-showcase .mid{{display:flex;justify-content:space-between;gap:{m(1)};padding:{m(0.3)} {m(1.2)} 0;flex:0 0 auto;min-width:0}}
    .d-showcase .mid>div:first-child{{min-width:0}} .d-showcase .rt{{text-align:end;flex:0 0 auto}} .d-showcase .pr{{font-size:{m(3)}}}
    .d-showcase .lab{{font-size:{m(1.4)};font-weight:800;text-transform:uppercase;color:#444}}
    .d-showcase .grow{{padding:0 {m(1.4)} {m(0.6)}}}
    """


def _bars(parts: dict, kind: str | None = None) -> str:
    kind = kind or parts.get("barcode_type") or "code128"
    return (
        f'<div class="bar{" qr" if kind == "qr" else ""}">{codes.svg(kind, parts["barcode"])}</div>'
    )


def label(design: str, parts: dict, want: set[str]) -> str:
    """one sticker in a design; `want` is the ticks, exactly as for the classic sticker"""

    def v(key: str) -> str:
        return e(str(parts.get(key) or "")) if key in want else ""

    shop, name, price = v("shop"), v("name"), v("price")
    specs = " · ".join(x for x in (v("specs"), v("ram"), v("battery"), v("cycles")) if x)
    meta = [x for x in (v("condition"), v("pta")) if x]
    date = v("date")
    has_bar = "barcode" in want and bool(parts.get("barcode"))
    imei = v("imei") or v("last4")
    serial = v("serial")
    if serial and serial == v("imei"):
        serial = ""  # a unit without an IMEI: its IMEI line is already the serial
    idline = " · ".join(
        x
        for x in (
            f"IMEI {imei}" if imei and "imei" in want else imei,
            f"S/N {serial}" if serial else "",
        )
        if x
    )
    codes_ = " ".join(
        x
        for x in (f"C:{v('code')}" if v("code") else "", f"A:{v('pcode')}" if v("pcode") else "")
        if x
    )
    code_text = e(str(parts.get("barcode") or "")) if has_bar else ""
    line = " · ".join([specs] * bool(specs) + meta)
    # the number under the bars is not repeated beside the price
    under = str(parts.get("barcode") or "") if has_bar else ""
    rest = "" if under and under == str(parts.get("imei") or "") and not serial else idline

    bars = _bars(parts) + f'<div class="txt">{code_text}</div>' if has_bar else ""
    if design == "standard":
        body = f"""<div class="hd"><span class="sh one">{shop}</span><span class="mn">{date}</span></div>
<div class="nm two">{name}</div>{f'<div class="sp one">{line}</div>' if line else ""}
<div class="grow">{bars}</div>
<div class="ft"><div class="mn"><div class="one">{rest}</div><div class="one">{codes_}</div></div><div class="pr">{price}</div></div>"""
    elif design == "grid":
        cells = [specs, v("pta"), v("condition"), codes_]
        ids = "".join(
            f'<div class="one">{x}</div>'
            for x in (f"IMEI {imei}" if imei else "", f"S/N {serial}" if serial else "")
            if x
        )
        body = f"""<div class="hd"><span class="nm one">{name}</span>{f'<span class="tagx">{shop}</span>' if shop else ""}</div>
{'<div class="g">' + "".join(f"<div>{c or '&nbsp;'}</div>" for c in cells) + "</div>" if any(cells) else ""}
{f'<div class="im mn">{ids}</div>' if ids else ""}
<div class="grow">{_bars(parts) if has_bar else ""}</div>
<div class="ft"><span class="mn">{date}</span><span class="pr">{price}</span></div>"""
    elif design == "tag":
        body = f"""{f'<div class="sh one">{shop}</div>' if shop else ""}<div class="nm two">{name}</div>
{f'<div class="sp one">{" | ".join([specs] * bool(specs) + meta)}</div>' if line else ""}
<div class="grow">{bars}</div>
<div class="ft"><span class="mn one">{" ".join(x for x in (rest, f"({v('code')})" if v("code") else "") if x)}</span>{f'<span class="pr">{price}</span>' if price else ""}</div>"""
    elif design == "qr":
        badges = "".join(f"<span>{x}</span>" for x in (v("pta"), v("condition")) if x)
        ids = " ".join(
            x
            for x in (
                imei,
                f"S/N {serial}" if serial else "",
                f"[{v('code')}]" if v("code") else "",
            )
            if x
        )
        body = f"""<div class="hd"><span class="nm one">{name}</span><span class="sh one">{shop}</span></div>
<div class="mid">{f'<div class="q">{codes.svg("qr", parts["barcode"])}</div>' if has_bar else ""}
<div class="rt">{f'<div class="sp one">{specs}</div>' if specs else ""}{f'<div class="bd">{badges}</div>' if badges else ""}{_bars(parts, "code128") if has_bar else ""}</div></div>
<div class="ft"><span class="mn one">{ids}</span><span class="pr">{price}</span></div>"""
    else:  # showcase
        body = f"""<div class="hd"><span class="sh one">{shop}</span><span class="mn">{date}</span></div>
<div class="mid"><div><div class="nm two">{name}</div>{f'<div class="sp one">{line}</div>' if line else ""}{f'<div class="mn one">{rest}</div>' if rest else ""}</div>
<div class="rt">{f'<div class="pr">{price}</div>' if price else ""}{f'<div class="mn">{codes_}</div>' if codes_ else ""}</div></div>
<div class="grow">{bars}</div>"""
    return f'<div class="label dz d-{design}">{body}</div>'
