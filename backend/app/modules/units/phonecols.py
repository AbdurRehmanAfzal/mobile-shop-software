"""What a phone's line can show on a person's papers (shopkeepers 2026-12-17, ADR-186): the same facts
as the stock tally sheet — storage, RAM, colour, condition, PTA, SIM lock, battery, region, code,
shelf — with the bill, where it is now and its money. One list for the full ledger report and the
person's own tally sheet, so a new fact is added here once.

A cell holds one or more parts (`GROUPS`); the reader leaves a part out by its key, and a cell whose
every part is out (or empty on every line) is not printed."""

import html
from decimal import Decimal

from app.modules.devices.types import cpid_label, lock_text

L = {
    "ids": ("IMEI 2 / Serial", "IMEI 2 / سیریل"),
    "storage": ("Storage", "اسٹوریج"),
    "ram": ("RAM", "RAM"),
    "colour": ("Colour", "رنگ"),
    "condition": ("Condition", "حالت"),
    "pta": ("PTA", "PTA"),
    "simlock": ("SIM lock", "سم لاک"),
    "battery": ("Battery", "بیٹری"),
    "region": ("Region · SIM", "ریجن · سم"),
    "code": ("Barcode", "بارکوڈ"),
    "shelf": ("Shelf", "شیلف"),
    "bill": ("Bill", "بل"),
    "state": ("Now", "اب"),
    "days": ("Days", "دن"),
    "cost": ("Cost", "لاگت"),
    "asking": ("Asking", "قیمتِ فروخت"),
    "soldFor": ("Sold for", "بکا"),
    "paid": ("Paid", "ادا"),
    "left": ("Left", "باقی"),
    "profit": ("Profit", "منافع"),
}
S = {
    "in_shop": ("In shop", "دکان میں"),
    "sold": ("Sold", "بک گیا"),
    "returned": ("Returned", "واپس"),
    "other": ("Moved", "منتقل"),
    "sold_to": ("Sold to them", "انہیں بیچا"),
}
STATES = tuple(S)
GROUPS = (
    ("storage", "ram", "colour"),
    ("condition", "pta", "simlock"),
    ("battery", "region"),
    ("code", "shelf"),
    ("bill",),
    ("state", "days"),
    ("cost",),
    ("asking",),
    ("paid", "left"),
    ("soldFor",),
    ("profit",),
)
MONEY = {"cost", "asking", "soldFor", "paid", "left", "profit"}


def wanted(states: str | None) -> list[str]:
    """the states asked for, in their usual order; none = all"""
    got = {x.strip() for x in (states or "").split(",")}
    return [s for s in STATES if s in got]


def pick(units: list[dict], states: list[str]) -> list[dict]:
    return [u for u in units if u["state"] in states] if states else units


def add_facts(db, shop, units: list[dict], ur: bool) -> None:
    """put each unit's device facts on it (`facts`), as words"""
    from app.modules.devices import service as devices
    from app.modules.devices.models import Device
    from app.modules.exports.tally import COND, PTA

    ids = list({u["device_id"] for u in units})
    rows = {}
    for at in range(0, len(ids), 500):
        stmt = devices._base_query(shop.id).where(Device.id.in_(ids[at : at + 500]))
        for row in db.execute(stmt).all():
            d = devices.to_out(row)
            rows[d["id"]] = d
    cp = cpid_label(shop)
    for u in units:
        d = rows.get(u["device_id"]) or {}
        lock = d.get("sim_lock")
        join = lambda *xs: " · ".join(str(x) for x in xs if x)
        u["facts"] = {
            "ids": join(d.get("imei2"), d.get("serial")),
            "storage": d.get("storage_name") or "",
            "ram": f"{d['ram_gb']}GB RAM" if d.get("ram_gb") else "",
            "colour": d.get("colour_name") or "",
            "condition": join(
                COND.get(d.get("condition"), d.get("condition")),
                d.get("grade"),
                lock_text(d.get("lock_type"), ur),
            ),
            "pta": cp
            if d.get("pta_status") == "cpid"
            else PTA.get(d.get("pta_status"), d.get("pta_status") or ""),
            "simlock": ""
            if not lock
            else "Unlocked"
            if lock == "unlocked"
            else " ".join(x for x in ("Locked", d.get("sim_lock_carrier")) if x),
            "battery": join(
                f"{d['battery_health']}%" if d.get("battery_health") else "",
                f"{d['battery_cycles']} cyc" if d.get("battery_cycles") is not None else "",
            ),
            "region": join(d.get("region_code"), d.get("sim_type")),
            "code": d.get("barcode") or "",
            "shelf": d.get("location") or "",
        }
        # an asking price is said only of a phone that can still be sold
        u["asking"] = d.get("asking_price") if u["state"] == "in_shop" else None


def value(u: dict, part: str, ur: bool):
    """the part's plain value: text, a date, a number of days or an amount"""
    i = 1 if ur else 0
    if part in u["facts"]:
        return u["facts"][part]
    if part == "bill":
        return u["no"]
    if part == "state":
        return S[u["state"]][i]
    if part == "days":
        return u["days_in_shop"]
    return u[{"soldFor": "sold_for", "left": "remaining"}.get(part, part)]


def columns(
    units: list[dict], hidden: set[str], *, ur: bool, rs, cost: bool, profit: bool
) -> list[tuple]:
    """(key, head, cell(unit), class, sum(units)) for every cell that has something to say"""
    i = 1 if ur else 0
    e = html.escape
    ltr = lambda v: f'<span class="l">{e(str(v))}</span>'

    # ADR-187: the meaning colours — where the phone stands, what is paid, left and earned
    def text(u: dict, p: str) -> str:
        t, v = plain(u, p), value(u, p, ur)
        if p == "state" and t:
            tone = {"in_shop": "t-in", "returned": "t-warn", "other": ""}.get(u["state"], "t-get")
        elif p in ("paid", "left", "profit") and t and Decimal(v):
            left = "t-get" if u["state"] == "sold_to" else "t-out"
            tone = left if p == "left" else "t-out" if Decimal(v) < 0 else "t-in"
        else:
            tone = ""
        return f'<span class="{tone}">{t}</span>' if tone else t

    def plain(u: dict, p: str) -> str:
        v = value(u, p, ur)
        if v is None or v == "":
            return ""
        if p == "bill":
            return f"{ltr(v)}<br><small>{ltr(u['date'].strftime('%d-%m-%Y'))}</small>"
        if p == "days":
            return f"{v} {'دن' if ur else 'd'}"
        if p == "state" and u["state"] == "returned" and u.get("returned_at"):
            at = u["returned_at"]
            return f"{e(v)}<br><small>{ltr(at.strftime('%d-%m-%Y'))}</small>"
        if p in MONEY:
            # `rs` writes the amount alone: a loss keeps its minus
            return ("−" if p == "profit" and Decimal(v) < 0 else "") + rs(v)
        return (
            ltr(v)
            if p in ("storage", "ram", "pta", "simlock", "battery", "region", "code")
            else e(str(v))
        )

    out = []
    for g in GROUPS:
        parts = [
            p
            for p in g
            if p not in hidden
            and (p != "profit" or profit)
            and any(value(u, p, ur) not in (None, "") for u in units)
            # what was paid to them for a phone is the shop's cost side
            and (p != "cost" or cost)
        ]
        if not parts:
            continue
        money_ = parts[0] in MONEY

        def cell(u, parts=parts, money_=money_) -> str:
            got = [t for t in (text(u, p) for p in parts) if t]
            if not got:
                return "—" if money_ else ""
            # the first line reads as the value, the rest as its details
            return got[0] + "".join(f"<br><small>{t}</small>" for t in got[1:])

        def total(us, parts=parts, money_=money_) -> str:
            if not money_:
                return ""
            # a phone that came back is no longer a sale: it stays out of "sold for" and profit
            sums = [
                sum(
                    (
                        Decimal(value(u, p, ur) or 0)
                        for u in us
                        if not (p in ("soldFor", "profit") and u["state"] == "returned")
                    ),
                    Decimal(0),
                )
                for p in parts
            ]
            return "<br>".join(("−" if s < 0 else "") + rs(s) for s in sums)

        out.append(
            (parts[0], " / ".join(e(L[p][i]) for p in parts), cell, "n" if money_ else "", total)
        )
    return out
