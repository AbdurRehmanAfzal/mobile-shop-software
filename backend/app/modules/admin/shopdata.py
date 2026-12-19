"""A customer's data in the provider's hands (owner 2026-12-06, ADR-171): the full copy as a file,
clearing its entries, and removing it for ever.

Three things, all for the super admin only and never on the provider's own shop:

* `backup_zip` — every row the customer has, table by table (JSON, and CSV for Excel). Read-only.
* `clear` — the customer's entries go (bills, stock, people, khata, money); the shop itself, its
  logins, its settings, its lists of brands and models, its cash accounts and its fee record stay.
* `erase` — the customer goes altogether, logins too. Only from the bin (ADR-054).

Before `clear` or `erase` removes a row the server writes that same full copy to its own disk and
keeps a `data_wipes` record of what was done, by whom and why; the uploaded files are moved beside
the copy, not deleted. Without the copy on disk nothing is removed.

Every table is in exactly one of `KEPT`, `GLOBAL` or (everything else that belongs to a customer)
the entries. `tests/test_admin_shopdata.py` fails when a new table is in none of them — decide
there whether a clear keeps it.
"""

import base64
import csv
import datetime as dt
import io
import json
import shutil
import uuid
import zipfile
from decimal import Decimal
from pathlib import Path

from sqlalchemy import JSON, DateTime, Integer, String, Table, delete, func, select, text, update
from sqlalchemy.orm import Mapped, Session, mapped_column
from sqlalchemy.sql.elements import ColumnElement

from app.core.config import settings
from app.core.errors import Conflict, Forbidden, NotFound, ValidationFailed
from app.core.permissions import Role
from app.db.base import Base, UUIDPk, utcnow
from app.modules.audit.service import record_audit
from app.modules.auth import service as auth
from app.modules.auth.models import Organisation, Shop, User

# the provider's own tables and the ones that belong to no customer
GLOBAL = {"otp_codes", "platform_settings", "site_visits", "shop_requests", "data_wipes"}

# what a clear leaves: the customer, its logins and sign-in, its settings and lists, its fee record
KEPT = {
    "organisations",
    "shops",
    "users",
    "user_shops",
    "staff_access",
    "staff_terms",
    "shop_privacy",
    "login_keys",
    "login_sessions",
    "trusted_devices",
    "credential_changes",
    "password_requests",
    "pin_resets",
    "cash_accounts",
    "expense_categories",
    "partners",
    "brands",
    "models",
    "model_specs",
    "colours",
    "storages",
    "fee_dues",
    "fee_payments",
    "license_keys",
    "plan_reminder_states",
    "plan_renewal_codes",
    "ai_usage",
    "job_runs",
    "audit_log",
}

# never in a copy: how people sign in (hashes, keys, open sessions) — not the customer's data
NO_COPY = {"login_keys", "login_sessions", "trusted_devices", "idempotency_keys"}
SECRET_COLUMNS = {"password_hash", "pin_hash", "code_hash", "secret_hash", "key_hash", "public_key"}
SECRET_JSON_KEYS = {"token_enc"}  # the FBR token inside shops.fbr_settings

COUNTERS = (
    "next_invoice_no",
    "next_purchase_no",
    "next_repair_no",
    "next_payment_no",
    "next_return_no",
    "next_expense_no",
    "next_exchange_no",
)


class DataWipe(UUIDPk, Base):
    """What the provider cleared or removed for ever, and where the copy taken first lies."""

    __tablename__ = "data_wipes"

    organisation_id: Mapped[uuid.UUID] = mapped_column(nullable=False, index=True)
    kind: Mapped[str] = mapped_column(String(10), nullable=False)  # cleared | erased
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    shops: Mapped[list] = mapped_column(JSON, nullable=False, default=list)  # [{name, city}]
    owner_name: Mapped[str | None] = mapped_column(String(200))
    owner_phone: Mapped[str | None] = mapped_column(String(20))
    reason: Mapped[str] = mapped_column(String(200), nullable=False)
    done_by: Mapped[uuid.UUID | None] = mapped_column()
    done_by_name: Mapped[str | None] = mapped_column(String(200))
    done_at: Mapped[dt.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    rows: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)  # table -> rows removed
    total_rows: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    copy_path: Mapped[str] = mapped_column(String(300), nullable=False)
    copy_bytes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    files_moved: Mapped[int] = mapped_column(Integer, nullable=False, default=0)


# ---- which rows are a customer's ------------------------------------------------------------------


def _tables() -> list[Table]:
    return list(Base.metadata.sorted_tables)


def _scope(t: Table, org_id: uuid.UUID, shop_ids: list[uuid.UUID]) -> ColumnElement | None:
    """The customer's rows of a table; None for a table that belongs to no customer."""
    if t.name in GLOBAL:
        return None
    if t.name == "organisations":
        return t.c.id == org_id
    if "organisation_id" in t.c:
        return t.c.organisation_id == org_id
    if "shop_id" in t.c:
        return t.c.shop_id.in_(shop_ids)
    # a child with no column of its own (bill lines, sign-in keys): through the row it hangs on
    for fk in sorted(t.foreign_keys, key=lambda f: f.parent.name):
        if fk.ondelete == "CASCADE" and fk.column.table is not t:
            parent = fk.column.table
            inner = _scope(parent, org_id, shop_ids)
            if inner is not None:
                return fk.parent.in_(select(fk.column).where(inner))
    return None


def unclassified() -> list[str]:
    """tables that are a customer's but that nobody decided about (must stay empty)"""
    some_org, some_shop = uuid.uuid4(), [uuid.uuid4()]
    return [
        t.name for t in _tables() if t.name not in GLOBAL and _scope(t, some_org, some_shop) is None
    ]


def entry_tables() -> list[Table]:
    """what a clear removes, children first"""
    return [t for t in reversed(_tables()) if t.name not in KEPT and t.name not in GLOBAL]


def _org_shops(db: Session, org: Organisation) -> list[Shop]:
    return list(
        db.scalars(
            select(Shop).where(Shop.organisation_id == org.id).order_by(Shop.created_at)
        ).all()
    )


def _counts(db: Session, org: Organisation, tables: list[Table]) -> dict[str, int]:
    shop_ids = [s.id for s in _org_shops(db, org)]
    out: dict[str, int] = {}
    for t in tables:
        where = _scope(t, org.id, shop_ids)
        if where is None:
            continue
        n = db.scalar(select(func.count()).select_from(t).where(where)) or 0
        if n:
            out[t.name] = int(n)
    return out


# ---- the copy -------------------------------------------------------------------------------------


def _plain(v):
    if v is None or isinstance(v, bool | int | float | str):
        return v
    if isinstance(v, Decimal):
        return str(v)
    if isinstance(v, dt.datetime | dt.date | dt.time):
        return v.isoformat()
    if isinstance(v, uuid.UUID):
        return str(v)
    if isinstance(v, bytes):
        return base64.b64encode(v).decode()
    if isinstance(v, dict):
        return {str(k): _plain(x) for k, x in v.items() if k not in SECRET_JSON_KEYS}
    if isinstance(v, list | tuple | set):
        return [_plain(x) for x in v]
    return str(v)


def _cell(v) -> str:
    v = _plain(v)
    if v is None:
        return ""
    if isinstance(v, dict | list):
        return json.dumps(v, ensure_ascii=False)
    return str(v)


def _revision(db: Session) -> str | None:
    try:
        return db.scalar(text("select version_num from alembic_version"))
    except Exception:  # noqa: BLE001 - a database made without migrations (tests)
        return None


def backup_zip(db: Session, org: Organisation) -> tuple[bytes, dict[str, int]]:
    """Every row of the customer, table by table. Sign-in secrets are left out."""
    shops = _org_shops(db, org)
    shop_ids = [s.id for s in shops]
    counts: dict[str, int] = {}
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for t in _tables():
            where = _scope(t, org.id, shop_ids)
            if where is None or t.name in NO_COPY:
                continue
            cols = [c for c in t.c if c.name not in SECRET_COLUMNS]
            order = [t.c.created_at] if "created_at" in t.c else []
            rows = db.execute(select(*cols).where(where).order_by(*order)).all()
            counts[t.name] = len(rows)
            names = [c.name for c in cols]
            z.writestr(
                f"json/{t.name}.json",
                json.dumps(
                    [dict(zip(names, (_plain(v) for v in r), strict=True)) for r in rows],
                    ensure_ascii=False,
                    indent=1,
                ),
            )
            buf = io.StringIO()
            buf.write("﻿")
            w = csv.writer(buf)
            w.writerow(names)
            for r in rows:
                w.writerow([_cell(v) for v in r])
            z.writestr(f"excel/{t.name}.csv", buf.getvalue().encode("utf-8"))
        taken = utcnow()
        z.writestr(
            "manifest.json",
            json.dumps(
                {
                    "taken_at": taken.isoformat(),
                    "organisation_id": str(org.id),
                    "customer": org.name,
                    "shops": [{"id": str(s.id), "name": s.name, "city": s.city} for s in shops],
                    "database_revision": _revision(db),
                    "rows": counts,
                    "left_out": {
                        "tables": sorted(NO_COPY),
                        "columns": sorted(SECRET_COLUMNS | SECRET_JSON_KEYS),
                    },
                },
                ensure_ascii=False,
                indent=1,
            ),
        )
        z.writestr(
            "README.txt",
            f'Mobile Shop - full copy of the customer "{org.name}", taken {taken:%d-%m-%Y %H:%M} UTC.\n\n'
            "json/   every table of this customer, exactly as stored (one file per table).\n"
            "excel/  the same rows as CSV files that open in Excel.\n"
            "manifest.json  the shops, the number of rows per table and the database version.\n\n"
            "Left out on purpose: passwords and PINs (only their hashes exist), sign-in keys and\n"
            "sessions, and the FBR token. Photos and other uploaded files are not in this file;\n"
            "the columns ending in _path say where each lies on the server.\n"
            "There is no button that loads this file back; a developer can, table by table.\n",
        )
    return out.getvalue(), counts


# ---- what may be done -----------------------------------------------------------------------------


def _same(a: str, b: str) -> bool:
    return " ".join(a.split()).casefold() == " ".join(b.split()).casefold()


def _is_provider(db: Session, admin: User, org: Organisation) -> bool:
    return org.id == admin.organisation_id or any(
        auth.is_superuser(u) for u in db.scalars(select(User).where(User.organisation_id == org.id))
    )


def _owner(db: Session, org: Organisation) -> User | None:
    return db.scalar(
        select(User)
        .where(User.organisation_id == org.id, User.role == Role.OWNER)
        .order_by(User.created_at)
    )


def preview(db: Session, admin: User, shop: Shop) -> dict:
    """What the customer holds and what each action would remove. Read-only."""
    from app.modules.admin.fees import FeePayment

    org = shop.organisation
    entries = _counts(db, org, entry_tables())
    everything = _counts(db, org, [t for t in reversed(_tables()) if t.name not in GLOBAL])
    own = _is_provider(db, admin, org)
    paid = db.execute(
        select(func.count(), func.coalesce(func.sum(FeePayment.amount), 0)).where(
            FeePayment.organisation_id == org.id, FeePayment.status == "approved"
        )
    ).one()
    return {
        "customer": org.name,
        "shops": [{"name": s.name, "city": s.city} for s in _org_shops(db, org)],
        "entries": entries,
        "entries_total": sum(entries.values()),
        "everything": everything,
        "everything_total": sum(everything.values()),
        "fee_payments": int(paid[0] or 0),
        "fee_paid": Decimal(paid[1] or 0),
        "in_bin": not org.is_active,
        "can_clear": not own,
        "can_erase": not own and not org.is_active,
    }


def _guard(db: Session, admin: User, shop: Shop, confirm_name: str, reason: str) -> str:
    org = shop.organisation
    if _is_provider(db, admin, org):
        raise Forbidden(
            code="own_shop",
            message_en="Your own shop's data cannot be removed",
            message_ur="آپ اپنی دکان کا ڈیٹا نہیں ہٹا سکتے",
        )
    names = [s.name for s in _org_shops(db, org)] + [org.name]
    if not any(_same(confirm_name, n) for n in names):
        raise ValidationFailed(
            code="confirm_name",
            message_en="Type the shop's name exactly",
            message_ur="دکان کا نام بالکل ویسا ہی لکھیں",
        )
    reason = " ".join((reason or "").split())
    if len(reason) < 3:
        raise ValidationFailed(
            code="reason_required",
            message_en="Write why this is being done",
            message_ur="لکھیں کہ یہ کیوں کیا جا رہا ہے",
        )
    return reason[:200]


# ---- the copy on the server and the files ---------------------------------------------------------


def _vault() -> Path:
    """Beside the uploads, in a folder no shop's file address can reach (it is not a shop id)."""
    p = Path(settings.upload_dir).resolve() / "_provider" / "wipes"
    p.mkdir(parents=True, exist_ok=True)
    return p


def _kept_files(db: Session, org: Organisation) -> set[str]:
    """files a clear must leave where they are: the shops' logos and the fee proofs"""
    from app.modules.admin.fees import FeePayment

    keep = {s.logo_path for s in _org_shops(db, org) if s.logo_path}
    keep |= {
        p
        for p in db.scalars(
            select(FeePayment.proof_path).where(FeePayment.organisation_id == org.id)
        )
        if p
    }
    return keep


def _move_files(wipe_id: uuid.UUID, shop_ids: list[uuid.UUID], keep: set[str]) -> int:
    """The customer's uploaded files go beside the copy (never deleted). Best effort: the rows
    are already gone, so a file that will not move is left where it was."""
    root = Path(settings.upload_dir).resolve()
    moved = 0
    for sid in shop_ids:
        folder = root / str(sid)
        if not folder.is_dir():
            continue
        dest = _vault() / str(wipe_id) / "files" / str(sid)
        for f in list(folder.iterdir()):
            if not f.is_file() or f"{sid}/{f.name}" in keep:
                continue
            try:
                dest.mkdir(parents=True, exist_ok=True)
                shutil.move(str(f), str(dest / f.name))
                moved += 1
            except OSError:
                continue
        try:
            folder.rmdir()  # only when nothing was kept
        except OSError:
            pass
    return moved


def _remove(db: Session, org: Organisation, tables: list[Table], keep: set[str]) -> dict[str, int]:
    """Delete the customer's rows of `tables` (children first). A kept table that points at a row
    going away is cleared of that pointer first, whatever the database would do by itself."""
    shop_ids = [s.id for s in _org_shops(db, org)]
    going = {t.name for t in tables}
    for t in _tables():
        if t.name not in keep or t.name in GLOBAL:
            continue
        where = _scope(t, org.id, shop_ids)
        if where is None:
            continue
        for fk in t.foreign_keys:
            if fk.column.table.name in going and fk.parent.nullable:
                db.execute(update(t).where(where, fk.parent.is_not(None)).values({fk.parent: None}))
    removed: dict[str, int] = {}
    for t in tables:
        where = _scope(t, org.id, shop_ids)
        if where is None:
            continue
        n = db.execute(delete(t).where(where)).rowcount or 0
        if n:
            removed[t.name] = int(n)
    return removed


def _wipe(db: Session, admin: User, shop: Shop, *, kind: str, reason: str) -> DataWipe:
    org = shop.organisation
    shops = _org_shops(db, org)
    shop_ids = [s.id for s in shops]
    owner = _owner(db, org)
    wipe_id = uuid.uuid4()
    blob, _ = backup_zip(db, org)
    path = _vault() / f"{wipe_id}.zip"
    path.write_bytes(blob)
    if not path.is_file() or path.stat().st_size != len(blob):
        raise Conflict(
            code="copy_failed",
            message_en="The copy could not be saved on the server, so nothing was removed",
            message_ur="سرور پر کاپی محفوظ نہ ہو سکی، اس لیے کچھ نہیں ہٹایا گیا",
        )
    try:
        row = DataWipe(
            id=wipe_id,
            organisation_id=org.id,
            kind=kind,
            name=org.name,
            shops=[{"name": s.name, "city": s.city} for s in shops],
            owner_name=owner.name if owner else None,
            owner_phone=owner.phone if owner else None,
            reason=reason,
            done_by=admin.id,
            done_by_name=admin.name,
            copy_path=f"_provider/wipes/{wipe_id}.zip",
            copy_bytes=len(blob),
        )
        if kind == "cleared":
            keep_files = _kept_files(db, org)
            removed = _remove(db, org, entry_tables(), KEPT)
            db.execute(update(Shop).where(Shop.id.in_(shop_ids)).values(dict.fromkeys(COUNTERS, 1)))
            record_audit(
                db,
                shop_id=shops[0].id,
                user_id=admin.id,
                entity="organisation",
                entity_id=org.id,
                action="entries_cleared",
                after={"reason": reason, "rows": sum(removed.values()), "copy": str(wipe_id)},
            )
        else:
            keep_files = set()
            removed = _remove(
                db, org, [t for t in reversed(_tables()) if t.name not in GLOBAL], set()
            )
            # the customer's own audit trail goes with it; the record of this act is the provider's
            home = db.scalar(
                select(Shop).where(Shop.organisation_id == admin.organisation_id).limit(1)
            )
            if home is not None:
                record_audit(
                    db,
                    shop_id=home.id,
                    user_id=admin.id,
                    entity="organisation",
                    entity_id=org.id,
                    action="customer_erased",
                    after={"name": row.name, "reason": reason, "copy": str(wipe_id)},
                )
        row.rows = removed
        row.total_rows = sum(removed.values())
        db.add(row)
        db.flush()
        db.commit()
    except Exception:
        db.rollback()
        path.unlink(missing_ok=True)
        raise
    db.expire_all()
    moved = _move_files(wipe_id, shop_ids, keep_files)
    if moved:
        row = db.get(DataWipe, wipe_id)
        row.files_moved = moved
        db.commit()
    return db.get(DataWipe, wipe_id)


def clear(db: Session, admin: User, shop: Shop, *, confirm_name: str, reason: str) -> DataWipe:
    """The customer starts again from an empty shop; the shop, its logins and settings stay."""
    return _wipe(
        db, admin, shop, kind="cleared", reason=_guard(db, admin, shop, confirm_name, reason)
    )


def erase(db: Session, admin: User, shop: Shop, *, confirm_name: str, reason: str) -> DataWipe:
    """The customer is removed for ever. Only one that is already in the bin."""
    reason = _guard(db, admin, shop, confirm_name, reason)
    if shop.organisation.is_active:
        raise Conflict(
            code="not_in_bin",
            message_en="Move this shop to the bin first; only a shop in the bin can be removed for ever",
            message_ur="پہلے اس دکان کو ڈیلیٹ شدہ میں ڈالیں؛ صرف وہی دکان ہمیشہ کے لیے ہٹائی جا سکتی ہے",
        )
    return _wipe(db, admin, shop, kind="erased", reason=reason)


def copy_file(db: Session, wipe_id: uuid.UUID) -> tuple[DataWipe, Path]:
    row = db.get(DataWipe, wipe_id)
    if row is None:
        raise NotFound()
    p = (Path(settings.upload_dir).resolve() / row.copy_path).resolve()
    if _vault() not in p.parents or not p.is_file():
        raise NotFound(code="file_not_found")
    return row, p


def wipes(db: Session) -> list[DataWipe]:
    return list(db.scalars(select(DataWipe).order_by(DataWipe.done_at.desc()).limit(500)).all())


# ---- shops by city --------------------------------------------------------------------------------


def city_key(city: str | None) -> str:
    """One city whatever its capitals and spaces; "" = no city written."""
    return " ".join((city or "").split()).casefold()


def cities(db: Session) -> list[dict]:
    """How many shops and customers the provider has in each city (the bin is not counted)."""
    rows = db.execute(
        select(Shop.city, Shop.organisation_id, Organisation.frozen_at)
        .join(Organisation, Organisation.id == Shop.organisation_id)
        .where(Organisation.is_active.is_(True))
    ).all()
    by: dict[str, dict] = {}
    for city, org_id, frozen_at in rows:
        k = city_key(city)
        d = by.setdefault(k, {"spell": {}, "shops": 0, "orgs": set(), "frozen": 0})
        d["shops"] += 1
        d["orgs"].add(org_id)
        d["frozen"] += 1 if frozen_at else 0
        name = " ".join((city or "").split())
        d["spell"][name] = d["spell"].get(name, 0) + 1
    out = [
        {
            "key": k,
            "city": max(sorted(d["spell"]), key=lambda n: d["spell"][n]) or None,
            "shops": d["shops"],
            "customers": len(d["orgs"]),
            "frozen": d["frozen"],
        }
        for k, d in by.items()
    ]
    return sorted(out, key=lambda c: (c["key"] == "", -c["shops"], c["key"]))
