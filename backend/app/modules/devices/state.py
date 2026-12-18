"""Device enums and the status state machine (FR-DEV-03, FR-DEV-04).

A device's `status` is a projection of its event log. Only `apply_event()` in the service may
change it, and only through the transitions listed here.
"""

from enum import StrEnum


class DeviceCondition(StrEnum):
    BOX_PACK = "box_pack"
    OPEN_BOX = "open_box"
    USED = "used"
    PATCHED = "patched"


class PtaStatus(StrEnum):
    PTA_APPROVED = "pta_approved"
    NON_PTA = "non_pta"
    JV = "jv"
    CPID = "cpid"  # owner 2026-11-13: registered by CP ID (ADR-071)
    UNKNOWN = "unknown"


class VerificationStatus(StrEnum):
    NOT_REQUIRED = "not_required"  # box-pack from a supplier
    PENDING = "pending"
    CLEAR = "clear"
    FLAGGED = "flagged"


class DeviceStatus(StrEnum):
    IN_STOCK = "in_stock"
    ON_LOAN = "on_loan"  # amanat with another shop
    WITH_CUSTOMER_FOR_APPROVAL = "with_customer_for_approval"
    SOLD = "sold"
    IN_REPAIR = "in_repair"
    FAULTY = "faulty"
    RETURNED_TO_SUPPLIER = "returned_to_supplier"
    TRANSFERRED = "transferred"  # docs/35 §5 item 2: sent to another branch of the same owner
    # owner 2026-11-15 (ADR-085): taken apart; its camera / screen / battery … used in the shop
    USED_FOR_PARTS = "used_for_parts"


class EventType(StrEnum):
    PURCHASED = "purchased"
    VERIFIED = "verified"
    LOANED_OUT = "loaned_out"
    LOAN_RETURNED = "loan_returned"
    APPROVAL_OUT = "approval_out"
    APPROVAL_RETURNED = "approval_returned"
    SOLD = "sold"
    SALE_RETURNED = "sale_returned"
    SENT_TO_REPAIR = "sent_to_repair"
    REPAIR_RETURNED = "repair_returned"
    MARKED_FAULTY = "marked_faulty"
    FAULTY_CLEARED = "faulty_cleared"
    RETURNED_TO_SUPPLIER = "returned_to_supplier"
    PRICE_CHANGED = "price_changed"
    NOTE = "note"
    # owner addendum 4: the barcode on the timeline (backfill) and every label print
    BARCODE_ASSIGNED = "barcode_assigned"
    LABEL_PRINTED = "label_printed"
    # owner addendum 6: a used unit's lock check (who / when / what), and a type change
    LOCK_CHECKED = "lock_checked"
    RECLASSIFIED = "reclassified"
    # docs/35 §5 item 2: moved between two branches of one owner (the row in each shop keeps its own
    # history; the receiving shop's row starts with "transferred_in")
    TRANSFERRED_OUT = "transferred_out"
    TRANSFERRED_IN = "transferred_in"
    # owner 2026-11-09 (ADR-056): a typing mistake put right after the purchase (IMEI, the seller);
    # the event keeps what it was, what it is now and why
    CORRECTED = "corrected"
    # ADR-060: held for one customer / the hold ended
    RESERVED = "reserved"
    UNRESERVED = "unreserved"
    # owner 2026-11-15 (ADR-082): what PTA's DIRBS (website or SMS 8484) said about the IMEI
    PTA_CHECKED = "pta_checked"
    # owner 2026-11-15 (ADR-085): the unit is taken apart for its parts (its cost becomes a cost)
    USED_FOR_PARTS = "used_for_parts"
    # owner 2026-11-25: money spent on the unit after its purchase (a part, a screen guard ...)
    # added to its cost through `devices/expenses.py` — never through the generic events endpoint
    COST_ADDED = "cost_added"


# Events that move money and therefore may only be raised by document modules (purchase, sale,
# loan settlement, returns), never through the generic events endpoint.
MONEY_EVENTS = frozenset(
    {
        EventType.PURCHASED,
        EventType.SOLD,
        EventType.SALE_RETURNED,
        EventType.RETURNED_TO_SUPPLIER,
        EventType.TRANSFERRED_OUT,
        EventType.TRANSFERRED_IN,
        EventType.USED_FOR_PARTS,
        EventType.COST_ADDED,
    }
)

# Events that never change status.
NEUTRAL_EVENTS = frozenset(
    {
        EventType.VERIFIED,
        EventType.PRICE_CHANGED,
        EventType.NOTE,
        EventType.BARCODE_ASSIGNED,
        EventType.LABEL_PRINTED,
        EventType.LOCK_CHECKED,
        EventType.RECLASSIFIED,
        EventType.CORRECTED,
        EventType.RESERVED,
        EventType.UNRESERVED,
        EventType.PTA_CHECKED,
        EventType.COST_ADDED,
    }
)

# owner 2026-11-17 (ADR-099): things that may happen to a phone without it having "moved" — a
# wrong entry can still be deleted after them. A fault marked or cleared is one: the phone never
# left the shop and no money was posted.
HARMLESS_EVENTS = NEUTRAL_EVENTS | {EventType.MARKED_FAULTY, EventType.FAULTY_CLEARED}


def _undone(events) -> set[int]:
    """owner 2026-12-02 (ADR-165): a sale that was deleted, and a loan that was cancelled, left
    the phone where it was — in the shop, at its cost, with the ledger reversed. The pair (out
    and back) is not a move, so the wrong purchase behind it can still be deleted."""
    gone: set[int] = set()
    for e in events:
        data = e.data or {}
        if (
            e.type == EventType.SALE_RETURNED
            and e.document_type == "invoice_void"
            and data.get("void")
        ):
            out = EventType.SOLD
        elif e.type == EventType.LOAN_RETURNED and data.get("cancelled"):
            out = EventType.LOANED_OUT
        else:
            continue
        gone.add(e.seq)
        before = [
            x.seq
            for x in events
            if x.type == out and x.seq < e.seq and x.document_id == e.document_id
        ]
        if before:
            gone.add(max(before))
    return gone


def is_cost_fix(e) -> bool:
    """a correction of the unit's cost (ADR-063 / ADR-168 / ADR-175): the unit stayed where it was"""
    return e.type == EventType.CORRECTED and (e.data or {}).get("field") == "cost"


def moved_since(events, seq: int) -> list:
    """the events after `seq` that really changed where the phone or its money is"""
    gone = _undone(events)
    return [
        e
        for e in events
        if e.seq > seq
        and e.seq not in gone
        and (e.type not in HARMLESS_EVENTS or e.ledger_group_id is not None)
    ]


S = DeviceStatus
E = EventType

TRANSITIONS: dict[tuple[DeviceStatus | None, EventType], DeviceStatus] = {
    (None, E.PURCHASED): S.IN_STOCK,
    (S.SOLD, E.PURCHASED): S.IN_STOCK,  # bought back → new cycle
    (S.RETURNED_TO_SUPPLIER, E.PURCHASED): S.IN_STOCK,
    (S.IN_STOCK, E.LOANED_OUT): S.ON_LOAN,
    (S.ON_LOAN, E.LOAN_RETURNED): S.IN_STOCK,
    (S.ON_LOAN, E.SOLD): S.SOLD,  # loan settled as a sale to that shop
    (S.IN_STOCK, E.APPROVAL_OUT): S.WITH_CUSTOMER_FOR_APPROVAL,
    # shopkeepers 2026-12-18 (ADR-189): a faulty phone goes out like a good one — on amanat, to
    # a customer to look at, to a branch; when it comes back it is faulty again (`back_as`)
    (S.FAULTY, E.LOANED_OUT): S.ON_LOAN,
    (S.FAULTY, E.APPROVAL_OUT): S.WITH_CUSTOMER_FOR_APPROVAL,
    (S.FAULTY, E.TRANSFERRED_OUT): S.TRANSFERRED,
    (S.WITH_CUSTOMER_FOR_APPROVAL, E.APPROVAL_RETURNED): S.IN_STOCK,
    (S.WITH_CUSTOMER_FOR_APPROVAL, E.SOLD): S.SOLD,
    (S.IN_STOCK, E.SOLD): S.SOLD,
    (S.FAULTY, E.SOLD): S.SOLD,  # owner 2026-11-12: sold as it is (ADR-066)
    (S.SOLD, E.SALE_RETURNED): S.IN_STOCK,
    (S.IN_STOCK, E.SENT_TO_REPAIR): S.IN_REPAIR,
    (S.FAULTY, E.SENT_TO_REPAIR): S.IN_REPAIR,
    (S.IN_REPAIR, E.REPAIR_RETURNED): S.IN_STOCK,
    (S.IN_STOCK, E.MARKED_FAULTY): S.FAULTY,
    (S.IN_REPAIR, E.MARKED_FAULTY): S.FAULTY,
    (S.FAULTY, E.FAULTY_CLEARED): S.IN_STOCK,
    (S.FAULTY, E.MARKED_FAULTY): S.FAULTY,  # the faults are changed
    (S.IN_STOCK, E.RETURNED_TO_SUPPLIER): S.RETURNED_TO_SUPPLIER,
    (S.FAULTY, E.RETURNED_TO_SUPPLIER): S.RETURNED_TO_SUPPLIER,
    (S.TRANSFERRED, E.PURCHASED): S.IN_STOCK,  # bought back after it went to a branch
    (S.IN_STOCK, E.TRANSFERRED_OUT): S.TRANSFERRED,
    (None, E.TRANSFERRED_IN): S.IN_STOCK,
    (S.SOLD, E.TRANSFERRED_IN): S.IN_STOCK,  # was here before, comes back from a branch
    (S.RETURNED_TO_SUPPLIER, E.TRANSFERRED_IN): S.IN_STOCK,
    (S.TRANSFERRED, E.TRANSFERRED_IN): S.IN_STOCK,
    (S.IN_STOCK, E.USED_FOR_PARTS): S.USED_FOR_PARTS,  # ADR-085
    (S.FAULTY, E.USED_FOR_PARTS): S.USED_FOR_PARTS,
}


# ADR-189: the ways a phone comes back into the shop's own stock
BACK_EVENTS = frozenset(
    {E.LOAN_RETURNED, E.APPROVAL_RETURNED, E.SALE_RETURNED, E.TRANSFERRED_IN}
)
# where a phone lies when it is the shop's and on its shelf: what is sold, lent, held, sent
ON_SHELF = (S.IN_STOCK, S.FAULTY)


def back_as(new: DeviceStatus, event: EventType, faults, shelf_before) -> DeviceStatus:
    """A phone that left the shelf faulty and still has its faults comes back faulty, not as
    good stock. `shelf_before` is the status it had when it last lay on the shelf."""
    if new == S.IN_STOCK and event in BACK_EVENTS and faults and shelf_before == S.FAULTY:
        return S.FAULTY
    return new


def next_status(current: DeviceStatus | None, event: EventType) -> DeviceStatus | None:
    """Return the new status, the same status for neutral events, or None if not allowed."""
    if event in NEUTRAL_EVENTS:
        return current
    return TRANSITIONS.get((current, event))
