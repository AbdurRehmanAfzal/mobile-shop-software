"""The two return lists (shopkeepers 2026-12-02, ADR-160): what came back from buyers, and what went
back to sellers — each on its own, with filters (dates, person, dealers / customers, brand, model,
a search), the money of every return (value, handed back, cut, what went on the khata), totals by
brand and model and by person with each person's balance now, and the same list as a file.

Read-only. It is the returns report (`report.report`, ADR-097) of the period, narrowed and added
up: no figure is worked out a second way. A filter keeps whole returns — a return is in when one
of its items matches — so a return's money is never split."""

import datetime as dt
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import access
from app.core.permissions import Cap
from app.db.base import ZERO
from app.modules.catalogue.models import Brand, Model
from app.modules.catalogue.service import name_key
from app.modules.devices.models import Device
from app.modules.ledger.service import money
from app.modules.parties.models import Party
from app.modules.returns import report as rep
from app.modules.returns.candidates import role_of

MONEY = ("amount", "refund", "kept", "to_khata")


def _by_id(db: Session, model, ids) -> dict:
    ids = {i for i in ids if i}
    if not ids:
        return {}
    return {r.id: r for r in db.scalars(select(model).where(model.id.in_(ids))).all()}


def _norm(v: str | None) -> str:
    return " ".join((v or "").lower().split())


def ledger(
    db: Session,
    shop_id: uuid.UUID,
    ctx,
    side: str,
    d_from: dt.date,
    d_to: dt.date,
    *,
    party_id: uuid.UUID | None = None,
    who: str = "all",
    brand: str | None = None,
    model: str | None = None,
    q: str | None = None,
) -> dict:
    show_cost = ctx.can(Cap.VIEW_COST)
    data = rep.report(db, shop_id, d_from, d_to, show_cost)[side]
    rows = data["rows"]

    devices = _by_id(db, Device, {it["device_id"] for r in rows for it in r["items"]})
    brands = _by_id(db, Brand, {d.brand_id for d in devices.values()})
    models = _by_id(db, Model, {d.model_id for d in devices.values()})
    parties = _by_id(db, Party, {r["party_id"] for r in rows})

    for r in rows:
        p = parties.get(r["party_id"])
        r["party_kind"] = role_of(p)
        for it in r["items"]:
            d = devices.get(it["device_id"])
            b = brands.get(d.brand_id) if d else None
            m = models.get(d.model_id) if d else None
            it["brand"] = b.name if b else None
            # a counted item has no model: its own name stands in, under no brand
            it["model"] = m.name if m else it["label"]
            it["model_key"] = name_key(m.name) if m else _norm(it["label"])

    # what the filters may offer: everything of the period, before narrowing
    options = {
        "brands": sorted({it["brand"] for r in rows for it in r["items"] if it["brand"]}),
        "models": sorted(
            {(it["brand"] or "", it["model"]) for r in rows for it in r["items"] if it["model"]}
        ),
        "parties": sorted(
            {(r["party_name"] or "", str(r["party_id"]), r["party_kind"]) for r in rows}
        ),
    }

    want_brand, want_model, needle = _norm(brand), name_key(model) if model else "", _norm(q)

    def keep(r: dict) -> bool:
        if party_id and r["party_id"] != party_id:
            return False
        if who in ("dealer", "customer") and r["party_kind"] != who:
            return False
        if want_brand and not any(_norm(it["brand"]) == want_brand for it in r["items"]):
            return False
        if want_model and not any(it["model_key"] == want_model for it in r["items"]):
            return False
        if needle:
            hay = [r["no"], r["bill_no"], r["party_name"], r["party_phone"]]
            hay += [x for it in r["items"] for x in (it["label"], it["imei"])]
            if not any(needle in _norm(str(h)) for h in hay if h):
                return False
        return True

    rows = [r for r in rows if keep(r)]

    totals = {"count": len(rows), "pieces": 0, **{k: ZERO for k in MONEY}}
    by_brand: dict[str, dict] = {}
    by_party: dict = {}
    for r in rows:
        totals["pieces"] += len(r["items"])
        for k in MONEY:
            totals[k] += r[k]
        for it in r["items"]:
            b = by_brand.setdefault(
                it["brand"] or "",
                {"brand": it["brand"], "pieces": 0, "amount": ZERO, "models": {}},
            )
            b["pieces"] += 1
            b["amount"] += it["price"]
            m = b["models"].setdefault(
                it["model_key"], {"model": it["model"], "pieces": 0, "amount": ZERO}
            )
            m["pieces"] += 1
            m["amount"] += it["price"]
        p = parties.get(r["party_id"])
        a = by_party.setdefault(
            r["party_id"],
            {
                "party_id": r["party_id"],
                "name": r["party_name"],
                "phone": r["party_phone"],
                "kind": r["party_kind"],
                "count": 0,
                "pieces": 0,
                **{k: ZERO for k in MONEY},
                # ADR-146: a dealer's balance only for a login that may see dealers' totals
                "balance": access.party_balance(ctx, p.kinds, money(p.balance)) if p else None,
            },
        )
        a["count"] += 1
        a["pieces"] += len(r["items"])
        for k in MONEY:
            a[k] += r[k]
        if show_cost and side == "sale":
            # owner 2026-12-31: what the shop has made on this person's returned pieces now
            a["profit_left"] = money(a.get("profit_left", ZERO) + (r.get("profit_left") or ZERO))
    if show_cost and side == "sale":
        totals["profit_undone"] = money(sum((r.get("profit_undone") or ZERO for r in rows), ZERO))
        totals["cost_lowered"] = money(sum((r.get("cost_lowered") or ZERO for r in rows), ZERO))
        totals["net"] = money(totals["kept"] - totals["profit_undone"] - totals["cost_lowered"])
        totals["profit_left"] = money(totals["profit_undone"] + totals["net"])
    for k in MONEY:
        totals[k] = money(totals[k])

    groups = []
    for b in sorted(by_brand.values(), key=lambda x: (-x["pieces"], x["brand"] or "~")):
        ms = sorted(b["models"].values(), key=lambda x: (-x["pieces"], x["model"] or ""))
        groups.append({**b, "amount": money(b["amount"]), "models": ms})
    people = sorted(by_party.values(), key=lambda x: (-x["amount"], x["name"] or ""))

    return access.no_profit(
        ctx,
        {
            "side": side,
            "date_from": d_from,
            "date_to": d_to,
            "show_cost": show_cost,
            "totals": totals,
            "by_brand": groups,
            "by_party": people,
            "rows": rows,
            "options": {
                "brands": options["brands"],
                "models": [{"brand": b or None, "model": m} for b, m in options["models"]],
                "parties": [{"id": i, "name": n, "kind": k} for n, i, k in options["parties"]],
            },
        },
    )


REASONS = {
    "changed_mind": "Changed mind",
    "fault": "Fault",
    "not_as_told": "Not as told",
    "price": "Price",
    "another_phone": "Wants another phone",
    "not_selling": "Did not sell",
    "other": "Other",
}
UR = {
    "Return": "واپسی",
    "Date": "تاریخ",
    "Bill": "بل",
    "Party": "نام",
    "Type": "قسم",
    "Phone": "فون",
    "Item": "چیز",
    "Brand": "برانڈ",
    "Model": "ماڈل",
    "IMEI / serial": "IMEI / سیریل",
    "Reason": "وجہ",
    "Sold for": "بیچا",
    "Bought for": "خریدا",
    "Return value": "واپسی کی مالیت",
    "Handed back": "نقد واپس دیا",
    "Got back": "نقد واپس ملا",
    "Cut": "کٹوتی",
    "To khata": "کھاتے میں",
    "Sale profit taken back": "واپس لیا گیا منافع",
    "Effect on profit": "منافع پر اثر",
    "Profit now": "اب کل منافع",
    "Total of the list": "فہرست کا کل",
}


def sheet(data: dict, ur: bool) -> tuple[list[str], list[list], str]:
    """the list as rows of a file: one line per item; a return's own money stands on its first
    line only, so the columns add up to the totals"""
    sale = data["side"] == "sale"
    head = ["Return", "Date", "Bill", "Party", "Type", "Phone", "Item", "Brand", "Model"]
    head += ["IMEI / serial", "Reason", "Sold for" if sale else "Bought for", "Return value"]
    head += ["Handed back" if sale else "Got back", "Cut", "To khata"]
    # owner 2026-12-31: the profit columns, only where the answer holds them (VIEW_COST, a
    # login that may see profit, customers' returns)
    prof = sale and data.get("show_cost") and data["totals"].get("profit_left") is not None
    pkeys = ("profit_undone", "net", "profit_left")
    if prof:
        head += ["Sale profit taken back", "Effect on profit", "Profit now"]
    out = []
    for r in data["rows"]:
        for n, it in enumerate(r["items"]):
            first = n == 0
            out.append(
                [
                    r["no"],
                    r["date"],
                    r["bill_no"],
                    r["party_name"] or "",
                    r["party_kind"],
                    r["party_phone"] or "",
                    it["label"],
                    it["brand"] or "",
                    it["model"] or "",
                    it["imei"] or "",
                    REASONS.get(r["reason_code"] or "", r["reason"] or ""),
                    it["price"],
                    r["amount"] if first else "",
                    r["refund"] if first else "",
                    r["kept"] if first else "",
                    r["to_khata"] if first else "",
                ]
                + ([(r.get(k) if first else "") for k in pkeys] if prof else [])
            )
    t = data["totals"]
    lines = sum((it["price"] for r in data["rows"] for it in r["items"]), ZERO)
    out.append(
        ["Total of the list", "", "", "", "", "", "", "", "", "", "", money(lines)]
        + [t["amount"], t["refund"], t["kept"], t["to_khata"]]
        + ([t[k] for k in pkeys] if prof else [])
    )
    if ur:
        head = [UR.get(h, h) for h in head]
        out[-1][0] = UR["Total of the list"]
    title = "Sale returns ledger" if sale else "Purchase returns ledger"
    return head, out, title
