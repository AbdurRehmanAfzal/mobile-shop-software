"""A khata line in plain words (owner 2026-12-29, ADR-210).

The statement's rows are ledger entries: a sale bill with money paid at the counter is two lines
that both say "INV-1 <name>", a return with a cut is two lines that both say "RET-1 return of
INV-1". The shopkeeper reads them as the owner's own flow picture does: "Bill: iPhone 18",
"Waqas gave", "Returned: iPhone 18", "Cut on the return". Here each row gets the facts for that —
`say = {what, item, ref}` — and the app writes the words (`pkh.say.<what>` in three languages).

Only facts the documents hold; nothing is worked out. A row this does not know keeps `say = None`
and the app shows its memo as before. A reversed entry is never explained (it is a mistake line).
"""

import uuid
from types import SimpleNamespace

from sqlalchemy.orm import Session


def _device_name(db: Session, device_id, cache: dict) -> str | None:
    from app.modules.catalogue.models import Brand, Model
    from app.modules.devices.models import Device

    if device_id is None:
        return None
    if device_id not in cache:
        d = db.get(Device, device_id)
        if d is None:
            cache[device_id] = None
        else:
            b, m = db.get(Brand, d.brand_id), db.get(Model, d.model_id)
            cache[device_id] = f"{b.name if b else ''} {m.name if m else ''}".strip() or d.imei1
    return cache[device_id]


def _items(db: Session, lines, cache: dict) -> str | None:
    names = [(_device_name(db, ln.device_id, cache) or ln.description) for ln in lines]
    names = [x for x in names if x]
    if not names:
        return None
    return names[0] if len(names) == 1 else f"{names[0]} +{len(names) - 1}"


def explain(db: Session, rows: list[dict]) -> None:
    """add `say` to every statement row, in place"""
    from app.modules.payments.models import Payment
    from app.modules.purchases.models import Purchase
    from app.modules.returns.models import ReturnDoc
    from app.modules.sales.models import Invoice

    cache: dict = {}
    docs: dict = {}
    left: dict = {}  # a return's refund still to be matched with its khata lines

    def doc(model, doc_id):
        key = (model.__name__, doc_id)
        if key not in docs:
            docs[key] = db.get(model, doc_id) if doc_id else None
        return docs[key]

    for r in rows:
        r["say"] = None
        dt, did = r["document_type"], r.get("document_id")
        if r.get("reversed") or not isinstance(did, uuid.UUID):
            continue
        debit, credit = r["debit"], r["credit"]
        if dt == "invoice":
            inv = doc(Invoice, did)
            if inv is not None:
                r["say"] = {
                    "what": "sale" if debit > 0 else "paid_at_sale",
                    "item": _items(db, inv.lines, cache) if debit > 0 else None,
                    "ref": inv.no,
                }
        elif dt == "purchase":
            pur = doc(Purchase, did)
            if pur is not None:
                r["say"] = {
                    "what": "purchase" if credit > 0 else "paid_at_purchase",
                    "item": _items(db, pur.lines, cache) if credit > 0 else None,
                    "ref": pur.no,
                }
        elif dt in ("sale_return", "purchase_return"):
            ret = doc(ReturnDoc, did)
            if ret is None:
                continue
            lines = [
                SimpleNamespace(
                    device_id=_uuid(x.get("device_id")), description=x.get("description")
                )
                for x in ret.lines or []
            ]
            sale = dt == "sale_return"
            back = credit > 0 if sale else debit > 0  # the goods coming back / going back
            if back:
                what, item = (
                    ("returned" if sale else "returned_to_seller"),
                    _items(db, lines, cache),
                )
            else:
                amount = debit if sale else credit
                refund = left.setdefault(ret.id, ret.refund_amount)
                if refund > 0 and amount <= refund:
                    left[ret.id] = refund - amount
                    what = "refund_given" if sale else "refund_taken"
                else:
                    what = "return_cut" if sale else "seller_cut"
                item = None
            r["say"] = {"what": what, "item": item, "ref": ret.document_no}
        elif dt in ("payment", "lending"):
            p = doc(Payment, did)
            if p is not None:
                lend = dt == "lending" or p.purpose == "lending"
                gave = credit > 0  # the person gave the shop money
                what = (
                    ("lent_to_us" if gave else "lent_by_us")
                    if lend
                    else ("paid_in" if gave else "paid_out")
                )
                r["say"] = {"what": what, "item": None, "ref": p.no}
        elif dt == "opening_balance":
            r["say"] = {"what": "old_balance", "item": None, "ref": None}


def _uuid(v):
    try:
        return uuid.UUID(str(v)) if v else None
    except ValueError:
        return None
