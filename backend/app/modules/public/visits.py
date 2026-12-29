"""Which channel brings visitors to the public pages (owner 2026-11-30, ADR-156).

A daily count per page and source — "42 visits to /welcome from facebook on the 30th". Nothing
about the visitor is kept: no address, no device, no cookie, no id. The app says the source itself
(the `utm_source` of the link, else the kind of site it came from, else "direct"), so the numbers
are a guide to which channel works, not an audit: one person on two days is two visits, and anyone
may send a count. A one-PC install never counts."""

import datetime as dt
import re
import uuid

from sqlalchemy import Date, Integer, String, UniqueConstraint, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Mapped, Session, mapped_column

from app.db.base import Base, UUIDPk

# the public addresses (the landing page's `topics.ts`, the two guides); anything else is "other"
PAGES = (
    "/welcome",
    "/accessories-shop-software",
    "/laptop-shop-software",
    "/used-mobile-shop-software",
    "/mobile-shop-software",
    "/mobile-shop-pos-software",
    "/mobile-repair-shop-software",
    "/udhaar-khata-app-for-shops",
    "/imei-stock-software",
    "/mobile-wholesale-software",
    "/how-to-choose-mobile-shop-software",
    "/mobile-shop-software-urdu",
    "/printer-guide",
    "/fbr-guide",
)
OTHER = "other"
# a day never grows past this many sources: a flood of made-up names lands in "other"
MAX_SOURCES_A_DAY = 60
_SOURCE = re.compile(r"^[a-z0-9][a-z0-9_.-]{0,39}$")
_BOT = re.compile(
    r"bot|crawl|spider|slurp|preview|monitor|headless|curl|wget|python|http", re.IGNORECASE
)


class SiteVisit(UUIDPk, Base):
    __tablename__ = "site_visits"
    __table_args__ = (
        UniqueConstraint("day", "path", "source", name="uq_site_visits_day_path_source"),
    )

    day: Mapped[dt.date] = mapped_column(Date, nullable=False, index=True)
    path: Mapped[str] = mapped_column(String(80), nullable=False)
    source: Mapped[str] = mapped_column(String(40), nullable=False)
    count: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


def clean_source(raw: str | None) -> str:
    s = (raw or "").strip().lower()
    return s if _SOURCE.match(s) else ("direct" if not s else OTHER)


def clean_path(raw: str | None) -> str:
    p = "/" + (raw or "").strip().strip("/").lower()
    return p if p in PAGES else OTHER


def is_bot(user_agent: str | None) -> bool:
    return not user_agent or bool(_BOT.search(user_agent))


def record(db: Session, path: str | None, source: str | None, day: dt.date) -> None:
    """one more visit; commits"""
    p, s = clean_path(path), clean_source(source)
    if s not in ("direct", OTHER):
        known = set(db.scalars(select(SiteVisit.source).where(SiteVisit.day == day).distinct()))
        if s not in known and len(known) >= MAX_SOURCES_A_DAY:
            s = OTHER
    where = (SiteVisit.day == day, SiteVisit.path == p, SiteVisit.source == s)
    bump = update(SiteVisit).where(*where).values(count=SiteVisit.count + 1)
    if db.execute(bump).rowcount == 0:
        try:
            with db.begin_nested():
                db.add(SiteVisit(id=uuid.uuid4(), day=day, path=p, source=s, count=1))
        except IntegrityError:  # another visit made the row in between
            db.execute(bump)
    db.commit()


def summary(db: Session, since: dt.date, until: dt.date) -> dict:
    """visits and requests of the window, by source, by page and by day (newest first)"""
    from app.modules.public.router import ShopRequest

    rng = (SiteVisit.day >= since, SiteVisit.day <= until)

    def by(col):
        q = select(col, func.sum(SiteVisit.count)).where(*rng).group_by(col)
        return {k: int(v or 0) for k, v in db.execute(q).all()}

    start = dt.datetime.combine(since, dt.time.min, tzinfo=dt.UTC)
    end = dt.datetime.combine(until + dt.timedelta(days=1), dt.time.min, tzinfo=dt.UTC)
    reqs: dict[str, int] = {}
    for src in db.scalars(
        select(ShopRequest.source).where(
            ShopRequest.created_at >= start, ShopRequest.created_at < end
        )
    ):
        key = src or "unknown"
        reqs[key] = reqs.get(key, 0) + 1
    from app.modules.auth.models import Organisation

    shops: dict[str, int] = {}
    for src in db.scalars(
        select(Organisation.signup_source).where(
            Organisation.signup_source.is_not(None),
            Organisation.created_at >= start,
            Organisation.created_at < end,
        )
    ):
        shops[src] = shops.get(src, 0) + 1
    views = by(SiteVisit.source)
    sources = sorted(
        set(views) | set(reqs) | set(shops),
        key=lambda k: (-views.get(k, 0), -shops.get(k, 0), -reqs.get(k, 0), k),
    )
    pages = by(SiteVisit.path)
    days = by(SiteVisit.day)
    return {
        "since": since,
        "until": until,
        "visits": sum(views.values()),
        "requests": sum(reqs.values()),
        "shops": sum(shops.values()),
        "sources": [
            {
                "source": k,
                "visits": views.get(k, 0),
                "requests": reqs.get(k, 0),
                "shops": shops.get(k, 0),
            }
            for k in sources
        ],
        "pages": [
            {"path": k, "visits": v} for k, v in sorted(pages.items(), key=lambda x: (-x[1], x[0]))
        ],
        "days": [{"day": k, "visits": v} for k, v in sorted(days.items(), reverse=True)],
    }
