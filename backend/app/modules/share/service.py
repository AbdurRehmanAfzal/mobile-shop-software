"""The WhatsApp message of a bill, a payment, a khata … and of a report (ADR-180).

The server writes the message, so every screen sends the same words and the figures are the
document's own. Nothing is posted or stored, and nothing is sent from here: the app opens WhatsApp
with the text and the shopkeeper taps send. A message to a customer or dealer never holds the
shop's cost, profit or who sold it; what a login may not see is refused or left out by the same
rules as on the screens (`core/access`)."""

import datetime as dt
import uuid
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core import access
from app.core.clock import local_date
from app.core.clock import today as shop_today
from app.core.errors import Forbidden, NotFound
from app.core.permissions import Cap
from app.db.base import ZERO
from app.modules.auth import profile
from app.modules.auth.models import Shop
from app.modules.devices.models import Device
from app.modules.ledger.service import money
from app.modules.parties.models import Party
from app.modules.share.words import METHODS, REPORTS, F, W, pick

MAX_LINES = 25  # a WhatsApp link has a length limit; a longer bill says how many more there are
KINDS = (
    "sale",
    "purchase",
    "return",
    "payment",
    "party",
    "loan",
    "repair",
    "lab",
    "plan",
    "item",
    "order",
)


def day(d) -> str:
    return d.strftime("%d-%m-%Y") if d else ""


class Msg:
    """one message in one language"""

    def __init__(self, db: Session | None, ctx, lang: str, shop: Shop | None = None):
        self.db, self.ctx, self.lang = db, ctx, lang
        self.shop = shop or db.get(Shop, ctx.shop_id)
        self.lines: list[str] = []

    def t(self, key: str, **kw) -> str:
        return pick(W[key], self.lang).format(**kw)

    def amt(self, v) -> str:
        return profile.money(self.shop, v)

    def add(self, text: str = "") -> None:
        self.lines.append(text)

    def kv(self, key: str, value, bold: bool = False) -> None:
        line = f"{self.t(key)}: {value}"
        self.add(f"*{line}*" if bold else line)

    def name(self, p: Party) -> str:
        return (p.name_ur if self.lang == "ur" else None) or p.name

    def hello(self, p: Party | None) -> None:
        if p is not None:
            self.add(self.t("hi", name=self.name(p)))

    def khata(self, p: Party | None) -> None:
        """the person's khata as it stands now, for a login that may see it"""
        if p is None or not self.ctx.can(Cap.VIEW_LEDGER):
            return
        b = access.party_balance(self.ctx, p.kinds, p.balance)
        if b is None:
            return
        word = self.t("k_owes" if b > ZERO else "k_owed" if b < ZERO else "k_clear")
        self.kv("khata", f"{self.amt(abs(b))} ({word})" if b != ZERO else word)

    def out(self, p: Party | None = None, **extra) -> dict:
        shop = self.shop
        name = (shop.name_ur if self.lang == "ur" else None) or shop.name
        foot = [x for x in (shop.phone, shop.city) if x]
        text = "\n".join([f"*{name}*", *self.lines, "", f"— {' · '.join([name, *foot])}"])
        return {
            "text": text,
            "name": p.name if p else None,
            "phone": (p.whatsapp or p.phone) if p else None,
            "has_cost": False,
            **extra,
        }


def _need(ctx, cap: Cap) -> None:
    if not ctx.can(cap):
        raise access.held_back(ctx, cap) if cap in ctx.locked else Forbidden()


def _party(db: Session, pid) -> Party | None:
    return db.get(Party, pid) if pid else None


def _names(db: Session, ids) -> tuple[dict, dict]:
    """the phones of a document and their names ("Vivo X90 Pro 12/512")"""
    from app.modules.exports.statements import _names as names

    ids = [i for i in ids if i]
    ds = list(db.scalars(select(Device).where(Device.id.in_(ids))).all()) if ids else []
    return {d.id: d for d in ds}, names(db, ds)


def _what(d: Device | None, label: str, qty: int = 1) -> str:
    code = (d.imei1 or d.serial) if d is not None else None
    return f"{label}{f' × {qty}' if qty > 1 else ''}{f' ({code})' if code else ''}"


def _sale(m: Msg, doc_id: uuid.UUID) -> dict:
    from app.modules.sales import bill_link
    from app.modules.sales.models import InvoiceStatus
    from app.modules.sales.service import get_invoice

    inv = get_invoice(m.db, m.ctx.shop_id, doc_id)
    access.recent(m.ctx, inv.date)  # ADR-146: an older bill needs the sale-history switch
    p = _party(m.db, inv.party_id)
    m.hello(p)
    void = inv.status == InvoiceStatus.VOID
    m.add(m.t("cancelled" if void else "sale"))
    m.add(f"{m.t('bill')}: {inv.no} · {day(inv.date)}")
    m.add()
    devs, names = _names(m.db, [ln.device_id for ln in inv.lines])
    for i, ln in enumerate(inv.lines[:MAX_LINES], 1):
        d = devs.get(ln.device_id)
        label = names.get(ln.device_id) or ln.description or ""
        back = f" [{m.t('returned')}]" if ln.returned_at else ""
        m.add(f"{i}. {_what(d, label, ln.qty)} — {m.amt(ln.line_total)}{back}")
        if ln.warranty_days:
            till = f" ({m.t('until')} {day(ln.warranty_until)})" if ln.warranty_until else ""
            m.add(f"   {m.t('warranty')}: {ln.warranty_days} {m.t('days')}{till}")
    if len(inv.lines) > MAX_LINES:
        m.add(m.t("and_more", n=len(inv.lines) - MAX_LINES))
    if void:
        return m.out(p)
    m.add()
    if inv.discount:
        m.kv("discount", m.amt(inv.discount))
    if inv.tax_amount:
        m.kv("tax", m.amt(inv.tax_amount))
    m.kv("total", m.amt(inv.total), bold=True)
    m.kv("paid", m.amt(inv.paid))
    if inv.returned_total:
        m.kv("returned", m.amt(inv.returned_total))
    if inv.status != InvoiceStatus.RETURNED:
        left = money(max(ZERO, inv.total - inv.returned_total - inv.paid))
        m.kv("left", m.amt(left), bold=left > ZERO)
        if left and inv.due_date:
            m.kv("promise", day(inv.due_date))
    m.khata(p)
    link = bill_link.url(inv.id) if profile.print_prefs(m.shop)["qr"] else None
    if link:
        m.kv("online", link)
    return m.out(p)


def _purchase(m: Msg, doc_id: uuid.UUID) -> dict:
    from app.modules.purchases.service import get_purchase

    pur = get_purchase(m.db, m.ctx.shop_id, doc_id)
    if not m.ctx.can(Cap.VIEW_COST) and pur.created_by != m.ctx.id:
        _need(m.ctx, Cap.VIEW_COST)
    p = _party(m.db, pur.party_id)
    m.hello(p)
    void = pur.status == "voided"
    m.add(m.t("cancelled" if void else "purchase"))
    m.add(f"{m.t('bill')}: {pur.no} · {day(pur.date)}")
    m.add()
    devs, names = _names(m.db, [ln.device_id for ln in pur.lines])
    for i, ln in enumerate(pur.lines[:MAX_LINES], 1):
        label = names.get(ln.device_id) or ln.description or ""
        back = f" [{m.t('returned')}]" if ln.returned_at else ""
        m.add(f"{i}. {_what(devs.get(ln.device_id), label, ln.qty)} — {m.amt(ln.net_cost)}{back}")
    if len(pur.lines) > MAX_LINES:
        m.add(m.t("and_more", n=len(pur.lines) - MAX_LINES))
    if void:
        return m.out(p)
    m.add()
    m.kv("total", m.amt(pur.total), bold=True)
    m.kv("paid", m.amt(pur.paid))
    if pur.returned_total:
        m.kv("returned", m.amt(pur.returned_total))
    m.kv("left", m.amt(money(max(ZERO, pur.total - pur.returned_total - pur.paid))), bold=True)
    m.khata(p)
    return m.out(p)


def _return(m: Msg, doc_id: uuid.UUID) -> dict:
    from app.modules.returns.models import ReturnKind
    from app.modules.returns.service import get_return

    r = get_return(m.db, m.ctx.shop_id, doc_id)
    sale = r.kind == ReturnKind.SALE
    if sale:
        access.recent(m.ctx, r.date)
    else:
        _need(m.ctx, Cap.VIEW_COST)
    p = _party(m.db, r.party_id)
    m.hello(p)
    void = r.status == "voided"
    m.add(m.t("cancelled" if void else "ret_sale" if sale else "ret_purchase"))
    m.add(f"{m.t('ret_no')}: {r.no} · {day(r.date)}")
    m.kv("bill", r.document_no)
    m.add()
    ids = [uuid.UUID(str(x["device_id"])) for x in r.lines or [] if x.get("device_id")]
    devs, names = _names(m.db, ids)
    for i, x in enumerate(r.lines or [], 1):
        did = uuid.UUID(str(x["device_id"])) if x.get("device_id") else None
        m.add(f"{i}. {_what(devs.get(did), names.get(did) or str(x.get('description') or ''))}")
    if void:
        return m.out(p)
    m.add()
    m.kv("value", m.amt(r.amount), bold=True)
    if r.refund_amount:
        m.kv("refund" if sale else "refund_got", m.amt(r.refund_amount))
    if r.kept_amount:
        m.kv("cut", m.amt(r.kept_amount))
    rest = money(r.amount - r.refund_amount - r.kept_amount)
    if rest:
        m.kv("on_khata", m.amt(rest))
    m.khata(p)
    return m.out(p)


def _payment(m: Msg, doc_id: uuid.UUID) -> dict:
    from app.modules.payments.service import get_payment

    pay = get_payment(m.db, m.ctx.shop_id, doc_id)
    p = _party(m.db, pay.party_id)
    came = pay.direction == "in"
    if pay.purpose == "lending":
        key = "borrowed" if came else "lent"
    else:
        key = "got" if came else "gave"
    m.hello(p)
    if pay.status == "voided":
        m.add(m.t("cancelled"))
    m.add(m.t(key, amount=f"*{m.amt(pay.amount)}*"))
    m.add(f"{m.t('receipt')}: {pay.no} · {day(pay.date)}")
    if pay.method in METHODS:
        ref = f" · {pay.reference}" if pay.reference else ""
        m.kv("method", f"{pick(METHODS[pay.method], m.lang)}{ref}")
    nos = _bill_nos(m.db, pay.allocations)
    if nos:
        m.kv("for", ", ".join(nos))
    if pay.purpose == "lending" and pay.due_date:
        m.kv("back_by", day(pay.due_date))
    if pay.status != "voided":
        m.khata(p)
    return m.out(p)


def _bill_nos(db: Session, allocations) -> list[str]:
    from app.modules.purchases.models import Purchase
    from app.modules.sales.models import Invoice

    out = []
    for a in allocations or []:
        kind = {"invoice": Invoice, "purchase": Purchase}.get(str(a.get("document_type")))
        doc = db.get(kind, uuid.UUID(str(a["document_id"]))) if kind else None
        if doc is not None:
            out.append(doc.no)
    return out


def _khata(m: Msg, doc_id: uuid.UUID) -> dict:
    """what stands between the shop and one person, with the bills still open"""
    from app.modules.payments.models import Payment
    from app.modules.sales.models import Invoice, InvoiceStatus

    p = m.db.get(Party, doc_id)
    if p is None or p.shop_id != m.ctx.shop_id:
        raise NotFound(code="party_not_found")
    _need(m.ctx, Cap.VIEW_LEDGER)
    if access.DEALER_KINDS & set(p.kinds or []):
        _need(m.ctx, Cap.VIEW_DEALER_TOTALS)
    m.hello(p)
    b = p.balance
    if b == ZERO:
        m.add(m.t("clear"))
    else:
        m.add(m.t("owes" if b > ZERO else "owed", amount=f"*{m.amt(abs(b))}*"))
    if b > ZERO:
        open_ = [
            i
            for i in m.db.scalars(
                select(Invoice)
                .where(
                    Invoice.shop_id == m.ctx.shop_id,
                    Invoice.party_id == p.id,
                    Invoice.status.in_([InvoiceStatus.OPEN, InvoiceStatus.PARTIALLY_PAID]),
                )
                .order_by(Invoice.date, Invoice.no)
            ).all()
            if i.total - i.returned_total - i.paid > ZERO
        ]
        open_ = access.todays(m.ctx, open_)
        if open_:
            m.add()
            m.add(m.t("unpaid"))
            for i in open_[:5]:
                left = m.amt(money(i.total - i.returned_total - i.paid))
                due = f" · {m.t('promise')} {day(i.due_date)}" if i.due_date else ""
                m.add(f"- {i.no} · {day(i.date)} — {left}{due}")
            if len(open_) > 5:
                m.add(m.t("and_more", n=len(open_) - 5))
    last = m.db.scalar(
        select(Payment)
        .where(
            Payment.shop_id == m.ctx.shop_id,
            Payment.party_id == p.id,
            Payment.status == "posted",
            Payment.direction == ("out" if b < ZERO else "in"),
        )
        .order_by(Payment.date.desc(), Payment.created_at.desc())
        .limit(1)
    )
    if last is not None:
        m.add()
        m.kv("last_paid", f"{m.amt(last.amount)} · {day(last.date)}")
    if b > ZERO:
        m.add(m.t("please"))
    return m.out(p)


def _loan(m: Msg, doc_id: uuid.UUID) -> dict:
    from app.modules.loans.models import LoanStatus
    from app.modules.loans.service import get_loan

    ln = get_loan(m.db, m.ctx.shop_id, doc_id)
    p = _party(m.db, ln.party_id)
    key = {LoanStatus.OUT: "loan_out", LoanStatus.RETURNED: "loan_back"}.get(
        ln.status, "loan_sold" if ln.status == LoanStatus.SOLD else "cancelled"
    )
    m.hello(p)
    m.add(m.t(key))
    devs, names = _names(m.db, [ln.device_id])
    m.add(f"*{_what(devs.get(ln.device_id), names.get(ln.device_id, ''))}*")
    m.kv("given_on", day(local_date(ln.out_at)))
    if ln.status == LoanStatus.OUT:
        if ln.expected_back_at:
            m.kv("back_by", day(ln.expected_back_at))
            if ln.expected_back_at < shop_today():
                m.add(m.t("loan_ask"))
    elif ln.status == LoanStatus.RETURNED and ln.settled_at:
        m.kv("got_on", day(local_date(ln.settled_at)))
    return m.out(p)


def _faults(job, lang: str) -> str:
    from app.modules.repairs.schemas import FAULT_CODES

    words = [FAULT_CODES[c][1 if lang == "ur" else 0] for c in job.fault_codes if c in FAULT_CODES]
    return ", ".join([*words, *([job.fault_text] if job.fault_text else [])])


def _repair(m: Msg, doc_id: uuid.UUID) -> dict:
    from app.modules.repairs import status_link
    from app.modules.repairs.models import RepairStatus as S
    from app.modules.repairs.service import get_job

    job = get_job(m.db, m.ctx.shop_id, doc_id)
    p = _party(m.db, job.party_id)
    key = {
        S.REPAIRED: "rep_ready",
        S.UNCLAIMED: "rep_ready",
        S.DELIVERED: "rep_done",
        S.RETURNED_UNREPAIRED: "rep_not",
        S.CANCELLED: "cancelled",
    }.get(job.status, "rep_in")
    m.hello(p)
    m.add(m.t(key))
    m.add(f"{m.t('job')}: {job.no}")
    m.kv("device", f"{job.device_desc}{f' ({job.imei})' if job.imei else ''}")
    faults = _faults(job, m.lang)
    if faults:
        m.kv("fault", faults)
    if key == "rep_in":
        if job.estimate:
            m.kv("estimate", m.amt(job.estimate))
        if job.advance:
            m.kv("advance", m.amt(job.advance))
        if job.promised_at:
            m.kv("ready_by", day(job.promised_at))
    elif key in ("rep_ready", "rep_done"):
        total = job.total or job.estimate
        m.kv("total", m.amt(total), bold=True)
        paid = job.paid or job.advance
        m.kv("paid", m.amt(paid))
        m.kv("left", m.amt(money(max(ZERO, total - paid))), bold=True)
        if job.warranty_days:
            m.kv("warranty", f"{job.warranty_days} {m.t('days')}")
    link = status_link.url(job.id) if p is not None and key in ("rep_in", "rep_ready") else None
    if link:
        m.kv("track", link)
    return m.out(p)


def _lab(m: Msg, doc_id: uuid.UUID) -> dict:
    """a phone sent to an outside repair lab"""
    from app.modules.repairs.models import DispatchStatus, RepairDispatch, RepairJob

    trip = m.db.get(RepairDispatch, doc_id)
    if trip is None or trip.shop_id != m.ctx.shop_id:
        raise NotFound(code="dispatch_not_found")
    job = m.db.get(RepairJob, trip.job_id)
    p = _party(m.db, trip.lab_party_id)
    back = trip.status == DispatchStatus.BACK
    m.hello(p)
    m.add(
        m.t(
            "cancelled"
            if trip.status == DispatchStatus.CANCELLED
            else "lab_back"
            if back
            else "lab_out"
        )
    )
    m.add(f"*{job.device_desc}{f' ({job.imei})' if job.imei else ''}*")
    m.add(f"{m.t('job')}: {job.no}")
    faults = _faults(job, m.lang)
    if faults:
        m.kv("fault", faults)
    if trip.problem:
        m.kv("work", trip.problem)
    m.kv("given_on", day(trip.sent_on))
    if back:
        m.kv("got_on", day(trip.back_on))
        m.add(m.t("fixed" if trip.outcome == "fixed" else "not_fixed"))
        m.kv("charge", m.amt(trip.final_cost))
        if trip.paid_now:
            m.kv("paid", m.amt(trip.paid_now))
        m.khata(p)
    else:
        if trip.quoted_cost:
            m.kv("charge", m.amt(trip.quoted_cost))
        if trip.expected_back:
            m.kv("back_by", day(trip.expected_back))
    return m.out(p)


def _plan(m: Msg, doc_id: uuid.UUID) -> dict:
    from app.modules.installments.service import get_plan

    r = get_plan(m.db, m.ctx.shop_id, doc_id)
    p = _party(m.db, r["party_id"])
    m.hello(p)
    if r["status"] in ("cancelled", "void"):
        m.add(m.t("cancelled"))
        m.kv("bill", r["invoice_no"])
        return m.out(p)
    late = r["status"] == "active" and r["overdue_count"] > 0
    m.add(m.t("plan_done" if r["status"] == "closed" else "plan_late" if late else "plan"))
    m.kv("bill", r["invoice_no"])
    if r["item"]:
        m.kv("item", r["item"])
    m.kv("total", m.amt(r["total"]))
    m.kv("paid", m.amt(r["paid"]))
    m.kv("left", m.amt(r["remaining"]), bold=True)
    m.kv("monthly", m.amt(r["monthly"]))
    m.kv("paid_n", f"{r['paid_count']} / {r['months']}")
    if late:
        m.kv("late", f"{m.amt(r['overdue_amount'])} ({r['overdue_count']})", bold=True)
    if r["status"] == "active" and r["next_due"]:
        m.kv("next", f"{m.amt(r['next_amount'])} · {day(r['next_due'])}")
    return m.out(p)


def _item(m: Msg, doc_id: uuid.UUID) -> dict:
    """an accessory offered to a customer: its price, never its cost or the count in stock"""
    from app.modules.accessories.models import Accessory

    a = m.db.get(Accessory, doc_id)
    if a is None or a.shop_id != m.ctx.shop_id:
        raise NotFound(code="accessory_not_found")
    m.add(m.t("offer"))
    m.add(f"*{(a.name_ur if m.lang == 'ur' else None) or a.name}*")
    bits = (a.brand, a.color, a.size, a.capacity, a.connector, a.wattage, a.compatible)
    facts = [str(x) for x in bits if x]
    if facts:
        m.add(" · ".join(facts))
    if a.warranty_days:
        m.kv("warranty", f"{a.warranty_days} {m.t('days')}")
    today = shop_today()
    promo = (
        a.promo_price
        and (a.promo_from is None or a.promo_from <= today)
        and (a.promo_to is None or today <= a.promo_to)
    )
    price = a.promo_price if promo else a.price
    if price:
        m.kv("price", m.amt(price), bold=True)
    return m.out()


def _order(m: Msg, doc_id: uuid.UUID) -> dict:
    """ADR-192: what the shop asks a supplier to send — the list, the agreed rates and the date"""
    from app.modules.porders import service as orders

    _need(m.ctx, Cap.VIEW_COST)
    o = orders.get(m.db, m.ctx.shop_id, doc_id)
    p = _party(m.db, o.party_id)
    m.hello(p)
    m.add(m.t("order_cancelled" if o.status == "cancelled" else "order"))
    m.add(f"{m.t('order_no')}: {o.no} · {day(o.date)}")
    m.add()
    for i, x in enumerate(o.lines[:MAX_LINES], 1):
        rate = money(x["rate"])
        m.add(f"{i}. {x['name']} × {x['qty']}{f' — {m.amt(rate)}' if rate else ''}")
    if len(o.lines) > MAX_LINES:
        m.add(m.t("and_more", n=len(o.lines) - MAX_LINES))
    if o.status == "cancelled":
        return m.out(p)
    m.add()
    if o.total:
        m.kv("total", m.amt(o.total), bold=True)
    if o.expected_date:
        m.kv("order_by", day(o.expected_date))
    if o.notes:
        m.add(o.notes)
    return m.out(p)


_MAKE = dict(
    zip(
        KINDS,
        (_sale, _purchase, _return, _payment, _khata, _loan, _repair, _lab, _plan, _item, _order),
        strict=True,
    )
)


def message(db: Session, ctx, kind: str, doc_id: uuid.UUID, lang: str) -> dict:
    return _MAKE[kind](Msg(db, ctx, lang), doc_id)


# ---- a report ---------------------------------------------------------------------------------


def _report_name(name: str, title: str, lang: str) -> str:
    key = max((k for k in REPORTS if name.startswith(k)), key=len, default=None)
    return pick(REPORTS[key], lang) if key else title


def report(
    shop: Shop, *, name: str, title: str, figures, count=None, person=None, when=None, costly=False
) -> dict:
    """the message of a report: its name, its dates and its own totals. `figures` are (label,
    value) pairs the report already shows; a label is text or a key of `words.F`."""
    from app.modules.exports import options

    o = options.get()
    m = Msg(None, None, o.msg, shop)
    m.add(f"*{_report_name(name, title, o.msg)}*")
    if person is not None:
        m.kv("person", m.name(person))
    a, b = _iso(o.d_from), _iso(o.d_to)
    if when:
        m.kv("period", when)
    elif a and b:
        m.kv("period", day(a) if a == b else f"{day(a)} – {day(b)}")
    elif a or b:
        m.add(f"{day(a)} –" if a else f"{m.t('upto')}: {day(b)}")
    else:
        m.kv("made", day(shop_today()))
    if count is not None:
        m.kv("entries", f"{count:,}")
    figures = [(k, v) for k, v in figures if v is not None]
    costly = costly or any(options.is_cost(F[k][0] if k in F else k) for k, _v in figures)
    nop = options.no_profit()
    shown = []
    for k, v in figures:
        en = F[k][0] if k in F else str(k)
        if (o.nocost and options.is_cost(en)) or (nop and options.PROFITY.search(en)):
            continue
        shown.append((pick(F[k], o.msg) if k in F else str(k), v))
    if shown:
        m.add()
    for label, v in shown[:14]:
        m.add(f"{label}: {m.amt(v) if isinstance(v, Decimal | float) else v}")
    return m.out(person, has_cost=costly)


def _iso(v: str) -> dt.date | None:
    try:
        return dt.date.fromisoformat(v) if v else None
    except ValueError:
        return None
