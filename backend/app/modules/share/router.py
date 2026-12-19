"""The ready WhatsApp message of one document or one person (ADR-180). Read-only."""

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel

from app.core.tenancy import DB, Ctx
from app.modules.share import service

router = APIRouter(prefix="/api/v1/share", tags=["share"])
Kind = Literal[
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
]


class ShareMessage(BaseModel):
    text: str
    name: str | None = None
    phone: str | None = None
    # a report's message: cost or profit is among its figures (left out unless asked for)
    has_cost: bool = False


@router.get("/message", response_model=ShareMessage)
def message(
    ctx: Ctx,
    db: DB,
    kind: Kind,
    id: uuid.UUID,
    lang: Annotated[Literal["en", "ur", "roman"], Query()] = "en",
):
    return service.message(db, ctx, kind, id, lang)
