"""A4 report page shared by the long reports (owner 2026-11-15, ADR-084): the shop's header (name,
address, number, the chosen period, who printed it and when), figure boxes, then sections — each a
title, a table and notes. Fits A4 portrait whatever the number of columns: more columns get smaller
type and wrap; table headers repeat on each page; a row is never split; numbers are right-aligned
and signed. The same page prints from the browser and becomes the app's PDF."""

import datetime as dt
import html
import re
from decimal import Decimal

from fastapi.responses import JSONResponse, Response

from app.modules.exports import frame, options, tones

NUM = (int, float, Decimal)
# ADR-145: a stored code word ("partially_paid") is printed as words ("Partially paid")
_CODE = re.compile(r"[a-z]+(?:_[a-z]+)+")
# columns that are never added up: rates, ages, and a running balance beside debit / credit
_NO_SUM = re.compile(
    r"%|rate|days|months|cycles|\bram\b|year|\bage\b|sim time|battery|each", re.IGNORECASE
)
_COUNT = re.compile(
    r"qty|pieces|phones|units|sold|bought|returned|in stock|count|تعداد", re.IGNORECASE
)
_RUNNING = re.compile(r"balance|بقایا", re.IGNORECASE)


# a row that is already the report's total, at its end (ADR-180: it was added up once more)
_OWN = frozenset(
    {
        "Total",
        "کل",
        "Total of the list",
        "فہرست کا کل",
        "Grand total",
        "کل میزان",
        "Closing balance",
    }
)
# a deleted / cancelled entry stays in the list but is not part of its total
_GONE = frozenset({"void", "voided", "cancelled", "deleted", "منسوخ"})


# columns that hold a status word (ADR-187)
_STATUS = frozenset({"Status", "State", "Now", "حیثیت", "اب", "حالت"})


# a list of facts (shopaudit's summary): its lines are different things, they have no sum
_FACTS = ["Item", "Value"]


def _first(row: list) -> str:
    return str(next((v for v in row if v not in ("", None)), ""))


def body_rows(header: list, rows: list[list]) -> tuple[list[list], list[list]]:
    """(the entries that count, the report's own total rows at its end)"""
    n = len(rows)
    while n and _first(rows[n - 1]) in _OWN:
        n -= 1
    at = next((i for i, h in enumerate(header) if str(h) in ("Status", "حیثیت")), None)
    body = [
        r for r in rows[:n] if at is None or at >= len(r) or str(r[at]).strip().lower() not in _GONE
    ]
    return body, rows[n:]


def totals(header: list, rows: list[list]) -> list | None:
    """the sum under each money / quantity column of a table of two or more rows (ADR-145), or
    None when it has no such column. Only figures already in the report are added; a report that
    ends with its own total row has that row's figures."""
    if list(header) == _FACTS:
        return None
    rows, own = body_rows(header, rows)
    if own:
        return _own_totals(header, own)
    if len(rows) < 2:
        return None
    ledger = any(re.search(r"debit|credit|ڈیبٹ|کریڈٹ", str(h), re.IGNORECASE) for h in header)
    out: list = [None] * len(header)
    for i, h in enumerate(header):
        h = str(h)
        if _NO_SUM.search(h) or (ledger and _RUNNING.search(h)):
            continue
        vals = [
            r[i]
            for r in rows
            if i < len(r) and isinstance(r[i], NUM) and not isinstance(r[i], bool)
        ]
        if not vals or (all(isinstance(v, int) for v in vals) and not _COUNT.search(h)):
            continue
        out[i] = sum((Decimal(str(v)) for v in vals), Decimal(0))
    return out if any(v is not None for v in out) else None


def _own_totals(header: list, own: list[list]) -> list | None:
    ledger = any(re.search(r"debit|credit|ڈیبٹ|کریڈٹ", str(h), re.IGNORECASE) for h in header)
    out: list = [None] * len(header)
    for r in own:
        for i, v in enumerate(r[: len(header)]):
            running = ledger and _RUNNING.search(str(header[i]))
            if isinstance(v, NUM) and not isinstance(v, bool) and not running:
                out[i] = Decimal(str(v))
    return out if any(v is not None for v in out) else None


def _s(v) -> str:
    if v is None:
        return ""
    if isinstance(v, bool):
        return "✓" if v else ""
    if isinstance(v, Decimal | float):
        return f"{v:,.0f}" if v == int(v) else f"{v:,.2f}"
    if isinstance(v, int):
        return f"{v:,}"
    if isinstance(v, dt.datetime):
        return v.strftime("%d-%m-%Y %I:%M %p")
    if isinstance(v, dt.date):
        return v.strftime("%d-%m-%Y")
    if isinstance(v, str) and _CODE.fullmatch(v):
        return v.replace("_", " ").capitalize()
    return str(v)


def _short(v) -> str:
    """a bill number, a date, an IMEI: kept on one line (a name or a note may wrap)"""
    t = _s(v)
    return "k" if 0 < len(t) <= 18 and " " not in t else ""


def _cell(v, tone: str, status: bool) -> str:
    """the classes of a cell: a number to the end side, its colour by what its column means (ADR-187)"""
    if isinstance(v, NUM):
        return "n neg" if v < 0 else f"n {tone}".strip() if v else "n"
    return f"{_short(v)} {tones.word(v) if status else ''}".strip()


def _table(header: list, rows: list[list], total_word: str | None = None, about: str = "") -> str:
    e = html.escape
    tone = [tones.column(h, about) for h in header]
    stat = [str(h) in _STATUS for h in header]
    n = max(1, len(header))
    fs, pad = (10.5, "4px 6px") if n <= 5 else (9.5, "3px 5px") if n <= 8 else (8.5, "2px 3px")
    head = "".join(f"<th>{e(str(h))}</th>" for h in header)
    body = (
        "".join(
            "<tr>"
            + "".join(
                f'<td class="{_cell(v, tone[i] if i < len(tone) else "", i < len(stat) and stat[i])}" dir="auto">{e(_s(v))}</td>'
                for i, v in enumerate(r)
            )
            + "</tr>"
            for r in rows
        )
        or f'<tr><td colspan="{n}" class="muted">—</td></tr>'
    )
    # a report with its own total row gets no second one
    tot = totals(header, rows) if total_word and not body_rows(header, rows)[1] else None
    if tot:
        first = next((i for i, v in enumerate(tot) if v is None), None)
        body += (
            '<tr class="tot">'
            + "".join(
                f'<td class="n">{e(_s(v))}</td>'
                if v is not None
                else f"<td>{e(total_word) if i == first else ''}</td>"
                for i, v in enumerate(tot)
            )
            + "</tr>"
        )
    return f'<table style="font-size:{fs}px" data-pad="{pad}"><thead><tr>{head}</tr></thead><tbody>{body}</tbody></table>'


def _heads(sections: list[dict]) -> list[tuple[str, object]]:
    """a report without figure boxes: its opening list of facts when it has one, otherwise the
    first total of each of its sections"""
    if sections and list(sections[0]["header"]) == _FACTS:
        return [(str(r[0]), r[1]) for r in sections[0]["rows"]]
    out = []
    for sec in sections:
        tot = totals(list(sec["header"]), sec["rows"]) or []
        hit = next(((str(sec["header"][i]), v) for i, v in enumerate(tot) if v is not None), None)
        if hit:
            out.append((f"{sec['title']} · {hit[0]}", hit[1]))
    return out


def page(
    *,
    shop,
    title: str,
    period: str,
    who: str | None,
    stats: list[tuple[str, object]],
    sections: list[dict],
    ur: bool = False,
) -> Response:
    """sections: [{"title", "header": [...], "rows": [[...]], "notes": [...] (optional)}]"""
    e = html.escape
    # ADR-144: the columns the reader left out, cost and profit when asked
    every = options.labels([sec["header"] for sec in sections])
    o = options.get()
    if o and o.cols:
        return options.fields([sec["header"] for sec in sections])
    if o and o.msg:
        from app.modules.share.service import report

        return JSONResponse(
            report(shop, name="", title=title, figures=stats or _heads(sections), when=period)
        )
    stats = options.stats(stats)
    stat_html = "".join(
        f'<div class="st"><span>{e(k)}</span><b class="{_cell(v, tones.column(k, title), False)}">{e(_s(v))}</b></div>'
        for k, v in stats
    )
    parts = []
    for sec in sections:
        notes = "".join(f"<li>{e(str(x))}</li>" for x in sec.get("notes") or [])
        header, rows = options.cut(list(sec["header"]), sec["rows"], every)
        count = sec.get("count")
        parts.append(
            f"<section><h2>{e(sec['title'])}{f' <span>· {count}</span>' if count is not None else ''}</h2>"
            f"{_table(header, rows, 'کل' if ur else 'Total', f'{title} {sec["title"]}')}"
            f"{f'<ul class=notes>{notes}</ul>' if notes else ''}</section>"
        )
    out = frame.shell(
        shop,
        title=title,
        period=period,
        who=who,
        ur=ur,
        body=(f'<div class="stats">{stat_html}</div>' if stats else "") + "".join(parts),
    )
    return Response(content=out, media_type="text/html; charset=utf-8")


def workbook(
    name: str, title: str, period: str, stats: list[tuple[str, object]], sections: list[dict]
) -> Response:
    """the same report as Excel: a Summary sheet (figures) and a sheet per section, set for A4"""
    import io

    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill
    from openpyxl.worksheet.properties import PageSetupProperties

    def num(v):
        return float(v) if isinstance(v, Decimal) else v

    def setup(ws, cols: int):
        ws.page_setup.paperSize = ws.PAPERSIZE_A4
        ws.page_setup.orientation = "landscape" if cols > 6 else "portrait"
        ws.sheet_properties.pageSetUpPr = PageSetupProperties(fitToPage=True)
        ws.page_setup.fitToWidth = 1
        ws.page_setup.fitToHeight = 0

    every = options.labels([sec["header"] for sec in sections])
    o = options.get()
    if o and o.cols:
        return options.fields([sec["header"] for sec in sections])
    stats = options.stats(stats)
    sections = [
        {
            **sec,
            **dict(
                zip(
                    ("header", "rows"),
                    options.cut(list(sec["header"]), sec["rows"], every),
                    strict=True,
                )
            ),
        }
        for sec in sections
    ]
    wb = Workbook()
    s = wb.active
    s.title = "Summary"
    s.append([title])
    s["A1"].font = Font(bold=True, size=14)
    s.append([period])
    s.append([])
    for k, v in stats:
        s.append([k, num(v)])
        s.cell(row=s.max_row, column=1).font = Font(bold=True)
    s.column_dimensions["A"].width = 34
    s.column_dimensions["B"].width = 18
    setup(s, 2)
    used: set[str] = {"Summary"}
    for sec in sections:
        base = "".join(ch for ch in sec["title"] if ch not in "[]:*?/\\")[:28] or "Sheet"
        nm, k = base, 2
        while nm in used:
            nm, k = f"{base[:25]} {k}", k + 1
        used.add(nm)
        ws = wb.create_sheet(nm)
        ws.append(list(sec["header"]))
        for c in ws[1]:
            c.font = Font(bold=True)
            c.fill = PatternFill("solid", fgColor="E6E2DA")
        for r in sec["rows"]:
            ws.append([num(v) for v in r])
        ws.freeze_panes = "A2"
        ws.print_title_rows = "1:1"
        for i, col in enumerate(zip(sec["header"], *sec["rows"], strict=False), start=1):
            width = max(len(_s(v)) for v in col) + 2
            ws.column_dimensions[ws.cell(row=1, column=i).column_letter].width = min(
                max(width, 8), 40
            )
        setup(ws, len(sec["header"]))
    buf = io.BytesIO()
    wb.save(buf)
    return Response(
        content=buf.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{name}.xlsx"'},
    )
