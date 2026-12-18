"""The owner's switches for one staff member, enforced in one place (owner 2026-11-27, ADR-146).

`core/permissions.caps_of` says what a login may do; the cost / profit / report rules that were
already in the handlers (`ctx.can(Cap.VIEW_COST)` …) follow it by themselves. This module adds the
rest:

- `gate` — called for every request with a shop (`tenancy.get_current_context`). It does nothing
  at all for a login whose switches are untouched, so a shop that never used them is as before.
  For a restricted login it refuses the addresses a switched-off capability covers: downloads and
  print pages, khata / statements / the books, reports, and a dealer's own pages.
- `since`, `recent`, `todays` — "what earlier bills were sold for": without that capability the
  bill lists hold today's bills only and an older bill is not opened.
- `party_balance` — a dealer's balance is left out without the dealer capability.

Only reading is restricted here. Selling, buying and taking money go on as the role allows; a
customer's own slip (receipt, repair slip, declaration, sticker) is never a "download".
"""

import datetime as dt
import re
import uuid

from fastapi import Request
from sqlalchemy.orm import Session

from app.core.clock import today as shop_today
from app.core.errors import Forbidden
from app.core.permissions import Cap, caps_of

_ID = r"[0-9a-fA-F-]{36}"

# GET addresses per capability. A customer's own document of one deal is not listed on purpose:
# /sales/{id}/receipt, /payments/{id}/receipt, /repairs/{id}/job-sheet, the declaration,
# /devices/{id}/sheet and the stickers under /labels.
_RULES: list[tuple[frozenset[Cap], re.Pattern[str]]] = [
    (
        frozenset({Cap.EXPORT}),
        re.compile(
            r"^/api/v1/(?:exports/"
            r"|bills-hub/[a-z]+/sheet$|returns/ledger/sheet$"
            rf"|devices/{_ID}/ledger-sheet$"
            r"|repairs/report$|repairs/labs/report$|shop-audit/report$"
            r"|reports/overview/export$|bulk/export/|plan/backup$"
            rf"|parties/{_ID}/khata-report$)"
        ),
    ),
    (
        frozenset({Cap.VIEW_LEDGER}),
        re.compile(
            rf"^/api/v1/(?:ledger/parties/{_ID}/(?:statement|opening-balances)$"
            rf"|ledger/groups/|ledger/accounts/{_ID}/book$|cash-days"
            rf"|parties/{_ID}/(?:khata|khata-report)$"
            rf"|exports/khata$|exports/general-ledger$|exports/cash-days$"
            rf"|exports/parties/{_ID}/(?:ledger|statement|statement\.csv|journey|stock-tally)$"
            r"|reports/(?:general-ledger|trial-balance|chart-of-accounts)$)"
        ),
    ),
    (
        # any one of the two report capabilities opens these (a salesman has only REPORTS_OWN)
        frozenset({Cap.REPORTS_ALL, Cap.REPORTS_OWN}),
        re.compile(
            r"^/api/v1/(?:reports/(?:day|trends)$|returns/(?:report|ledger|ledger/sheet)$|accessories/reports/"
            r"|exports/day$)"
        ),
    ),
    (
        frozenset({Cap.VIEW_SALE_HISTORY}),
        re.compile(rf"^/api/v1/(?:exports/sales|exports/devices/{_ID}/history$)"),
    ),
    (frozenset({Cap.VIEW_DEALER_TOTALS}), re.compile(r"^/api/v1/stock-hub/parties$")),
    (
        # what the shop earned: the profit pages. A line's own profit beside its cost and price is
        # not hidden from a login that sees cost — it is the one minus the other.
        frozenset({Cap.VIEW_PROFIT}),
        re.compile(
            r"^/api/v1/(?:shop-audit/|reports/(?:profit-loss|overview|overview/export|top-sellers)$"
            r"|accessories/reports/profit$|exports/(?:profit-loss|top-sellers|day)$"
            rf"|exports/parties/{_ID}/journey$|devices/{_ID}/ledger-sheet$)"
        ),
    ),
]
# the keys of a profit figure in the answers `no_profit` is used on
_PROFIT_KEY = re.compile(r"profit|margin|^gain$|^loss$|^net$")

# one person's own pages: refused for a dealer without the dealer capability
_PARTY = re.compile(
    rf"^/api/v1/(?:ledger/parties|parties|exports/parties|shop-audit/parties|payments/lending)"
    rf"/({_ID})/[a-z.-]+$"
)
DEALER_KINDS = frozenset({"supplier", "shop"})
# one bill and its slip: an older one is not opened without the sale-history capability
_BILL = re.compile(rf"^/api/v1/(sales|exchanges|returns)/({_ID})(?:/receipt)?$")


def _refuse() -> Forbidden:
    return Forbidden(
        code="switched_off",
        message_en="The owner has switched this off for your login.",
        message_ur="مالک نے آپ کے لاگ اِن کے لیے یہ بند کر رکھا ہے۔",
    )


def pin_needed() -> Forbidden:
    """ADR-147: the owner's PIN lock is closed on this — the app asks for the PIN and tries again"""
    return Forbidden(
        code="locked",
        message_en="Locked. Enter the security PIN to see this.",
        message_ur="یہ بند ہے۔ دیکھنے کے لیے سیکیورٹی پن لکھیں۔",
    )


def held_back(ctx, caps) -> Forbidden:
    """what to answer when a capability the lock or the screen's eye took away is needed: hidden
    by the user's own eye (ADR-167) says so — no PIN is asked for; else the PIN lock's answer"""
    caps = {caps} if isinstance(caps, Cap) else set(caps)
    if caps & getattr(ctx, "hidden", frozenset()):
        return Forbidden(
            code="screen_hidden",
            message_en="Hidden on this screen. Tap the eye at the top to show it.",
            message_ur="اس اسکرین پر چھپایا ہوا ہے۔ دکھانے کے لیے اوپر آنکھ دبائیں۔",
        )
    return pin_needed()


def restricted(ctx) -> bool:
    """is anything taken away from this request — a switch of the owner's for this login
    (ADR-146) or the owner's PIN lock (ADR-147)?"""
    if getattr(ctx, "locked", None):
        return True
    return bool(ctx.user.access) and caps_of(ctx.role, ctx.user.access) != caps_of(ctx.role)


def gate(ctx, request: Request, db: Session) -> None:
    if request.method != "GET" or not restricted(ctx):
        return
    path = request.url.path
    base = caps_of(ctx.role)
    for need, rule in _RULES:
        # only what the role had and the owner took away is refused here
        if rule.search(path) and need & base and not any(ctx.can(c) for c in need):
            raise held_back(ctx, need) if need & ctx.locked else _refuse()
    if profit_off(ctx):
        from app.modules.exports import options

        options.login()["noprofit"] = True  # every report leaves its profit columns out
    if not ctx.can(Cap.VIEW_SALE_HISTORY):
        m = _BILL.match(path)
        if m:
            recent(ctx, _bill_day(db, ctx.shop_id, m.group(1), uuid.UUID(m.group(2))))
    if not ctx.can(Cap.VIEW_DEALER_TOTALS):
        m = _PARTY.match(path)
        if m and is_dealer(db, ctx.shop_id, uuid.UUID(m.group(1))):
            raise (
                held_back(ctx, Cap.VIEW_DEALER_TOTALS)
                if Cap.VIEW_DEALER_TOTALS in ctx.locked
                else _refuse()
            )


def is_dealer(db: Session, shop_id: uuid.UUID, party_id: uuid.UUID) -> bool:
    from app.modules.parties.models import Party

    p = db.get(Party, party_id)
    return p is not None and p.shop_id == shop_id and bool(DEALER_KINDS & set(p.kinds or []))


# ---- what earlier bills were sold for --------------------------------------------------------


def _bill_day(db: Session, shop_id: uuid.UUID, kind: str, doc_id: uuid.UUID) -> dt.date | None:
    from app.modules.exchanges.models import Exchange
    from app.modules.returns.models import ReturnDoc
    from app.modules.sales.models import Invoice

    doc = db.get({"sales": Invoice, "exchanges": Exchange, "returns": ReturnDoc}[kind], doc_id)
    if doc is None or doc.shop_id != shop_id:
        return shop_today()  # not this shop's: the handler answers "not found" as before
    return doc.date


def since(ctx, date_from: dt.date | None) -> dt.date | None:
    """the first day a bill list may start on: today, without the sale-history capability"""
    if ctx.can(Cap.VIEW_SALE_HISTORY):
        return date_from
    t = shop_today()
    return t if date_from is None or date_from < t else date_from


def recent(ctx, day: dt.date | None) -> None:
    """an older bill is not opened without the sale-history capability"""
    if not ctx.can(Cap.VIEW_SALE_HISTORY) and (day is None or day < shop_today()):
        raise (
            held_back(ctx, Cap.VIEW_SALE_HISTORY)
            if Cap.VIEW_SALE_HISTORY in ctx.locked
            else _refuse()
        )


def todays(ctx, rows: list, day=lambda r: r.date) -> list:
    """the rows of today only, without the sale-history capability"""
    if ctx.can(Cap.VIEW_SALE_HISTORY):
        return rows
    t = shop_today()
    return [r for r in rows if (day(r) or dt.date.min) >= t]


# ---- what the shop earned ---------------------------------------------------------------------


def profit_off(ctx) -> bool:
    """sees cost, but the owner switched profit off"""
    return ctx.can(Cap.VIEW_COST) and not ctx.can(Cap.VIEW_PROFIT)


def no_profit(ctx, data):
    """the answer with its profit figures emptied (None), for a login that sees cost but not
    profit; every other login gets it untouched"""
    if not profit_off(ctx):
        return data

    def walk(v):
        if isinstance(v, dict):
            return {
                k: (
                    None
                    if _PROFIT_KEY.search(str(k)) and not isinstance(x, dict | list)
                    else walk(x)
                )
                for k, x in v.items()
            }
        if isinstance(v, list):
            return [walk(x) for x in v]
        return v

    return walk(data)


# ---- a dealer's balance ----------------------------------------------------------------------


def party_balance(ctx, kinds, balance):
    """a dealer's balance, or None without the dealer capability"""
    if ctx.can(Cap.VIEW_DEALER_TOTALS) or not (DEALER_KINDS & {str(k) for k in kinds or []}):
        return balance
    return None
