import logging
import uuid
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.core.tenancy import DB, Ctx
from app.modules.delcheck import force, service
from app.modules.shopaudit.router import plain

router = APIRouter(prefix="/api/v1/delete-check", tags=["delete-check"])
log = logging.getLogger(__name__)
Kind = Literal[
    "sale",
    "purchase",
    "repair",
    "payment",
    "lending",
    "expense",
    "exchange",
    "saleReturn",
    "purchaseReturn",
]


@router.get("/{kind}/{doc_id}")
def delete_check(kind: Kind, doc_id: uuid.UUID, ctx: Ctx, db: DB):
    """owner 2026-11-17 (ADR-100): what must be undone before this entry can be deleted, each
    with the screen for it. Read-only. If the check itself fails it answers "nothing known" —
    the delete's own checks still stand, so a fault here can never let a wrong delete through
    nor stop a right one."""
    try:
        return plain(service.check(db, ctx.shop_id, kind, doc_id))
    except Exception:  # a helper for the screen: never an error of its own
        log.exception("delete-check failed for %s %s", kind, doc_id)
        db.rollback()
        return {"ok": True, "blockers": []}


# ---- delete with everything in the way (owner 2026-12-02, ADR-165) ---------------------------
ForceKind = Literal["sale", "purchase", "party"]


class ForceIn(BaseModel):
    reason: str = Field(min_length=3, max_length=300)


@router.post("/force/{kind}/{doc_id}/preview")
def force_preview(kind: ForceKind, doc_id: uuid.UUID, ctx: Ctx, db: DB):
    """what deleting this with everything attached would undo, in order — worked out by doing it
    and rolling it back, so nothing is written. Owner only."""
    return plain(force.preview(db, ctx.shop_id, ctx, kind, doc_id))


@router.post("/force/{kind}/{doc_id}")
def force_delete(kind: ForceKind, doc_id: uuid.UUID, data: ForceIn, ctx: Ctx, db: DB):
    """delete it with everything that stands in the way: each entry by its own delete (reversed
    in the ledger, kept as Deleted), all in one transaction. When something cannot be undone it
    answers `ok: false` with what, and nothing has changed. Owner only."""
    return plain(force.run(db, ctx.shop_id, ctx, kind, doc_id, data.reason.strip()))
