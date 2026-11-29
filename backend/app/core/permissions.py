"""Role → capability matrix (docs/04-DATA-MODEL.md)."""

from enum import StrEnum


class Role(StrEnum):
    OWNER = "owner"
    MANAGER = "manager"
    SALESMAN = "salesman"
    TECHNICIAN = "technician"


class Cap(StrEnum):
    TRANSACT = "transact"  # sell / purchase / payments
    VIEW_COST = "view_cost"  # cost price and profit
    VOID = "void"  # reverse / void documents
    EXPENSES = "expenses"
    REPAIR_CREATE = "repair_create"
    REPAIR_WORK = "repair_work"
    MANAGE_STAFF = "manage_staff"
    MANAGE_SETTINGS = "manage_settings"
    CATALOGUE_EDIT = "catalogue_edit"  # rename / delete shop-own brands, models, storages, colours
    REPORTS_ALL = "reports_all"
    REPORTS_OWN = "reports_own"
    VERIFY_OVERRIDE = "verify_override"
    # owner 2026-11-27 (ADR-146): what the owner can switch off for one staff member. Every role
    # that could see these before still has them, so nothing changes until a switch is turned off.
    VIEW_PROFIT = "view_profit"  # profit / margin figures (needs VIEW_COST too)
    VIEW_SALE_HISTORY = "view_sale_history"  # what earlier bills were sold for
    VIEW_DEALER_TOTALS = "view_dealer_totals"  # what the shop owes a dealer, and the totals
    VIEW_LEDGER = "view_ledger"  # khata / statements / the books
    EXPORT = "export"  # download, print or share a report (a customer's own slip is not one)


_EVERYONE = frozenset({Cap.VIEW_SALE_HISTORY, Cap.VIEW_DEALER_TOTALS, Cap.VIEW_LEDGER, Cap.EXPORT})

_MATRIX: dict[Role, frozenset[Cap]] = {
    Role.OWNER: frozenset(Cap),
    Role.MANAGER: frozenset(
        {
            Cap.TRANSACT,
            Cap.VIEW_COST,
            Cap.VOID,
            Cap.EXPENSES,
            Cap.REPAIR_CREATE,
            Cap.REPAIR_WORK,
            Cap.REPORTS_ALL,
            Cap.REPORTS_OWN,
            Cap.CATALOGUE_EDIT,
            Cap.VIEW_PROFIT,
        }
    )
    | _EVERYONE,
    Role.SALESMAN: frozenset({Cap.TRANSACT, Cap.REPAIR_CREATE, Cap.REPORTS_OWN}) | _EVERYONE,
    Role.TECHNICIAN: frozenset({Cap.REPAIR_WORK, Cap.REPORTS_OWN}) | _EVERYONE,
}

# the staff screen's switches (ADR-146) and what each one takes away when it is off. A switch never
# gives a role more than it has: VIEW_COST also guards owner / manager work (bulk import, branch
# transfers, opening stock), so it is not handed to a salesman by a tick.
FLAGS: dict[str, frozenset[Cap]] = {
    "can_view_cost_price": frozenset({Cap.VIEW_COST, Cap.VIEW_PROFIT}),
    "can_view_profit": frozenset({Cap.VIEW_PROFIT}),
    "can_view_sale_price_history": frozenset({Cap.VIEW_SALE_HISTORY}),
    "can_view_dealer_totals": frozenset({Cap.VIEW_DEALER_TOTALS}),
    "can_view_ledger": frozenset({Cap.VIEW_LEDGER}),
    "can_view_reports": frozenset({Cap.REPORTS_ALL, Cap.REPORTS_OWN}),
    "can_export_share": frozenset({Cap.EXPORT}),
}


def caps_of(role: Role | str, access: dict | None = None) -> frozenset[Cap]:
    """What this user may do: the role's capabilities less what the owner switched off for them.
    The owner is never restricted."""
    role = Role(role)
    caps = _MATRIX[role]
    if role == Role.OWNER or not access:
        return caps
    off: set[Cap] = set()
    for flag, taken in FLAGS.items():
        if access.get(flag) is False:
            off |= taken
    return caps - off


def flags_for(role: Role | str) -> list[str]:
    """the switches that mean something for this role (the ones it has anything to lose by)"""
    caps = _MATRIX[Role(role)]
    return [] if Role(role) == Role.OWNER else [f for f, taken in FLAGS.items() if taken & caps]


def clean_access(role: Role | str, access: dict | None) -> dict | None:
    """only the known switches that are off, or None when nothing is switched off"""
    known = set(flags_for(role))
    out = {k: False for k, v in (access or {}).items() if k in known and v is False}
    return out or None


def role_has(role: Role | str, cap: Cap) -> bool:
    return cap in _MATRIX[Role(role)]
