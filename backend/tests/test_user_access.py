"""Owner 2026-11-27 (ADR-146): the owner's switches for one staff member. A switch can only take
away what the role has; a user with no switches set behaves exactly as before."""

from app.core.permissions import FLAGS, Cap, Role, caps_of, clean_access, flags_for
from tests.conftest import login
from tests.test_devices import _stock
from tests.test_reports_owner import A


def _staff(client, owner, role, phone, **extra):
    r = owner.post(
        "/api/v1/staff",
        json={"name": "Staff One", "phone": phone, "password": "secret123", "role": role, **extra},
    )
    assert r.status_code == 201, r.text
    return r.json(), login(client, phone)


def test_matrix_unchanged_for_the_old_capabilities():
    """the capabilities that existed before are exactly where they were"""
    old = {
        Cap.TRANSACT,
        Cap.VIEW_COST,
        Cap.VOID,
        Cap.EXPENSES,
        Cap.REPAIR_CREATE,
        Cap.REPAIR_WORK,
        Cap.MANAGE_STAFF,
        Cap.MANAGE_SETTINGS,
        Cap.CATALOGUE_EDIT,
        Cap.REPORTS_ALL,
        Cap.REPORTS_OWN,
        Cap.VERIFY_OVERRIDE,
    }
    assert caps_of(Role.OWNER) & old == old
    assert caps_of(Role.MANAGER) & old == old - {
        Cap.MANAGE_STAFF,
        Cap.MANAGE_SETTINGS,
        Cap.VERIFY_OVERRIDE,
    }
    assert caps_of(Role.SALESMAN) & old == {Cap.TRANSACT, Cap.REPAIR_CREATE, Cap.REPORTS_OWN}
    assert caps_of(Role.TECHNICIAN) & old == {Cap.REPAIR_WORK, Cap.REPORTS_OWN}


def test_a_switch_only_takes_away():
    every = dict.fromkeys(FLAGS, True)
    for role in Role:
        assert caps_of(role, every) == caps_of(role)  # all on = the role
        assert caps_of(role, None) == caps_of(role, {})
    # the owner is never restricted
    assert caps_of(Role.OWNER, dict.fromkeys(FLAGS, False)) == caps_of(Role.OWNER)
    # cost off takes profit with it; profit off leaves cost
    assert not {Cap.VIEW_COST, Cap.VIEW_PROFIT} & caps_of(
        Role.MANAGER, {"can_view_cost_price": False}
    )
    m = caps_of(Role.MANAGER, {"can_view_profit": False})
    assert Cap.VIEW_COST in m and Cap.VIEW_PROFIT not in m
    # a salesman never gets cost by a tick
    assert Cap.VIEW_COST not in caps_of(Role.SALESMAN, {"can_view_cost_price": True})
    assert "can_view_cost_price" not in flags_for(Role.SALESMAN)
    assert set(flags_for(Role.MANAGER)) == set(FLAGS)
    assert flags_for(Role.OWNER) == []
    # only known switches that are off are kept
    assert clean_access(Role.SALESMAN, {"can_export_share": False, "x": False, "y": True}) == {
        "can_export_share": False
    }
    assert clean_access(Role.SALESMAN, {"can_view_cost_price": False}) is None
    assert clean_access(Role.OWNER, {"can_export_share": False}) is None


def test_owner_sets_the_switches_and_me_reports_them(client, owner, cat):
    made, man = _staff(client, owner, "manager", "03451110001")
    assert made["access"] is None and "can_view_profit" in made["flags"]
    assert "view_cost" in man.me["user"]["caps"] and "view_profit" in man.me["user"]["caps"]
    # the owner's own /me is complete
    assert set(owner.get("/api/v1/me").json()["user"]["caps"]) == {c.value for c in Cap}

    _stock(owner, cat, imei=A, condition="used", cost_price=1234, asking_price=5678)
    seen = man.get("/api/v1/devices").json()
    assert "1234" in str(seen)

    r = owner.patch(
        f"/api/v1/staff/{made['id']}",
        json={"access": {"can_view_cost_price": False, "can_view_ledger": True}},
    )
    assert r.status_code == 200, r.text
    assert r.json()["access"] == {"can_view_cost_price": False}
    caps = man.get("/api/v1/me").json()["user"]["caps"]
    assert "view_cost" not in caps and "view_profit" not in caps and "view_ledger" in caps
    # the server's own cost rule now answers as for a salesman
    assert "1234" not in str(man.get("/api/v1/devices").json())
    assert man.get("/api/v1/balances/opening").status_code in (403, 404, 405)

    # switched back on: nothing is stored
    r = owner.patch(f"/api/v1/staff/{made['id']}", json={"access": {"can_view_cost_price": True}})
    assert r.json()["access"] is None
    assert "1234" in str(man.get("/api/v1/devices").json())

    # only the owner may set them, and never on the owner
    assert man.patch(f"/api/v1/staff/{made['id']}", json={"access": {}}).status_code == 403
    me_id = owner.me["user"]["id"]
    r = owner.patch(f"/api/v1/staff/{me_id}", json={"access": {"can_export_share": False}})
    assert r.json()["access"] is None


def test_role_change_drops_switches_the_new_role_cannot_have(client, owner):
    made, _ = _staff(client, owner, "manager", "03451110002", access={"can_view_cost_price": False})
    assert made["access"] == {"can_view_cost_price": False}
    r = owner.patch(f"/api/v1/staff/{made['id']}", json={"role": "salesman"})
    assert r.json()["access"] is None


# ---- the gate: what a switched-off capability refuses (core/access.py) ------------------------

from tests.test_crud import _party
from tests.test_payments import _sale


def _set(owner, staff, **flags):
    r = owner.patch(f"/api/v1/staff/{staff['id']}", json={"access": flags})
    assert r.status_code == 200, r.text


def _world(owner, cat):
    cust = _party(owner, name="Ahmed Khan", phone="03219876543", kinds=("customer",))
    dealer = _party(owner, name="Rehman Traders", phone="03005555555", kinds=("supplier",))
    inv = _sale(owner, cat, cust, A, 50000, 30000)
    return cust, dealer, inv


def _addresses(cust, dealer, inv):
    """what a salesman could open before the switches existed"""
    return [
        "/api/v1/exports/parties?format=csv",
        f"/api/v1/exports/parties/{cust['id']}/statement?format=csv",
        f"/api/v1/ledger/parties/{cust['id']}/statement",
        f"/api/v1/ledger/parties/{dealer['id']}/statement",
        f"/api/v1/parties/{cust['id']}/khata",
        f"/api/v1/parties/{dealer['id']}/khata",
        "/api/v1/reports/day",
        "/api/v1/reports/trends?days=7",
        "/api/v1/reports/dashboard",
        "/api/v1/sales",
        f"/api/v1/sales/{inv['id']}",
        f"/api/v1/sales/{inv['id']}/receipt",
        "/api/v1/bills-hub/sales",
        "/api/v1/invoices",
        "/api/v1/parties?with_balance=true",
        f"/api/v1/parties/{dealer['id']}",
    ]


def test_untouched_login_opens_everything_it_did(client, owner, cat):
    """a login nobody set a switch on is not looked at by the gate at all"""
    cust, dealer, inv = _world(owner, cat)
    made, sm = _staff(client, owner, "salesman", "03451110003")
    for url in _addresses(cust, dealer, inv):
        assert sm.get(url).status_code == 200, url
    # all switches sent as "on" is the same thing
    _set(owner, made, **dict.fromkeys(FLAGS, True))
    for url in _addresses(cust, dealer, inv):
        assert sm.get(url).status_code == 200, url
    assert sm.get(f"/api/v1/parties/{dealer['id']}").json()["balance"] is not None


def test_export_ledger_reports_switches(client, owner, cat):
    cust, _dealer, inv = _world(owner, cat)
    made, sm = _staff(client, owner, "salesman", "03451110004")

    _set(owner, made, can_export_share=False)
    r = sm.get("/api/v1/exports/parties?format=csv")
    assert r.status_code == 403 and r.json()["error"]["code"] == "switched_off", r.text
    assert sm.get(f"/api/v1/exports/parties/{cust['id']}/statement?format=pdf").status_code == 403
    # a customer's own slip is not a download; the screens still open
    assert sm.get(f"/api/v1/sales/{inv['id']}/receipt").status_code == 200
    assert sm.get(f"/api/v1/ledger/parties/{cust['id']}/statement").status_code == 200

    _set(owner, made, can_view_ledger=False)
    assert sm.get(f"/api/v1/ledger/parties/{cust['id']}/statement").status_code == 403
    assert sm.get(f"/api/v1/parties/{cust['id']}/khata").status_code == 403
    assert sm.get("/api/v1/exports/parties?format=csv").status_code == 200  # export is back on
    assert sm.get(f"/api/v1/parties/{cust['id']}").status_code == 200

    _set(owner, made, can_view_reports=False)
    assert sm.get("/api/v1/reports/day").status_code == 403
    assert sm.get("/api/v1/reports/trends?days=7").status_code == 403
    assert sm.get("/api/v1/reports/dashboard").status_code == 200  # the home screen
    # taking money and selling go on
    r = sm.post(
        "/api/v1/payments",
        json={"party_id": cust["id"], "direction": "in", "amount": 1000, "method": "cash"},
    )
    assert r.status_code == 201, r.text


def test_dealer_switch(client, owner, cat):
    cust, dealer, _inv = _world(owner, cat)
    made, sm = _staff(client, owner, "salesman", "03451110005")
    _set(owner, made, can_view_dealer_totals=False)
    rows = {p["id"]: p for p in sm.get("/api/v1/parties").json()}
    assert rows[dealer["id"]]["balance"] is None
    assert rows[cust["id"]]["balance"] is not None
    assert sm.get(f"/api/v1/parties/{dealer['id']}").json()["balance"] is None
    assert sm.get(f"/api/v1/parties/{dealer['id']}/khata").status_code == 403
    assert sm.get(f"/api/v1/ledger/parties/{dealer['id']}/statement").status_code == 403
    assert sm.get(f"/api/v1/parties/{cust['id']}/khata").status_code == 200
    # the owner is as before
    assert owner.get(f"/api/v1/parties/{dealer['id']}").json()["balance"] is not None


def test_sale_history_switch(client, owner, cat, monkeypatch):
    import datetime as dt

    from app.core import access

    _cust, _dealer, inv = _world(owner, cat)
    made, sm = _staff(client, owner, "salesman", "03451110006")
    _set(owner, made, can_view_sale_price_history=False)
    # today's bill: the counter works as before (the slip, a return of today's sale)
    assert [x["id"] for x in sm.get("/api/v1/sales").json()] == [inv["id"]]
    assert sm.get(f"/api/v1/sales/{inv['id']}").status_code == 200
    assert sm.get(f"/api/v1/sales/{inv['id']}/receipt").status_code == 200

    # the next day the same bill is history
    tomorrow = access.shop_today() + dt.timedelta(days=1)
    monkeypatch.setattr(access, "shop_today", lambda: tomorrow)
    assert sm.get("/api/v1/sales").json() == []
    assert sm.get(f"/api/v1/sales/{inv['id']}").status_code == 403
    assert sm.get(f"/api/v1/sales/{inv['id']}/receipt").status_code == 403
    assert sm.get("/api/v1/invoices").json()["rows"] == []
    hub = sm.get("/api/v1/bills-hub/sales").json()
    assert inv["no"] not in str(hub)
    assert sm.get("/api/v1/exports/sales?format=csv").status_code == 403
    # the owner still has it
    assert [x["id"] for x in owner.get("/api/v1/sales").json()] == [inv["id"]]


def test_profit_switch_for_a_manager(client, owner, cat):
    _cust, _dealer, _inv = _world(owner, cat)
    made, man = _staff(client, owner, "manager", "03451110007")
    assert man.get("/api/v1/reports/dashboard").json()["profit_today"] is not None
    head = man.get("/api/v1/exports/sales?format=csv").text.splitlines()[0]
    assert "Profit" in head and "Cost" in head

    _set(owner, made, can_view_profit=False)
    assert man.get("/api/v1/reports/dashboard").json()["profit_today"] is None
    assert man.get("/api/v1/reports/day").json()["profit"] is None
    for url in (
        "/api/v1/reports/profit-loss",
        "/api/v1/shop-audit/pnl",
        "/api/v1/reports/overview",
    ):
        assert man.get(url).status_code == 403, url
    head = man.get("/api/v1/exports/sales?format=csv").text.splitlines()[0]
    assert "Profit" not in head and "Cost" in head
    # cost itself is still his
    assert "49000" in str(man.get("/api/v1/devices").json())
    # and nothing leaks into the owner's next report
    head = owner.get("/api/v1/exports/sales?format=csv").text.splitlines()[0]
    assert "Profit" in head


def test_migration_on_a_database_with_rows(monkeypatch):
    """the column arrives empty on a database that already has users, and a second run is safe"""
    import os
    import tempfile

    from alembic.config import Config
    from sqlalchemy import create_engine, text

    from alembic import command
    from app.core import config as cfg
    from tests.test_migrations import BACKEND_DIR

    with tempfile.TemporaryDirectory() as tmp:
        url = "sqlite:///" + os.path.join(tmp, "old.db").replace("\\", "/")
        monkeypatch.setenv("DATABASE_URL", url)
        monkeypatch.setattr(cfg.settings, "database_url", url)
        conf = Config(os.path.join(BACKEND_DIR, "alembic.ini"))
        conf.set_main_option("script_location", os.path.join(BACKEND_DIR, "alembic"))
        command.upgrade(conf, "b4d6f8a0c2e4")  # the release before this one
        eng = create_engine(url)
        try:

            def add(c, table, **given):
                """a row with every required column filled, as an old database would hold"""
                row = dict(given)
                for _, name, kind, notnull, default, _pk in c.execute(
                    text(f"PRAGMA table_info({table})")
                ):
                    if name in row or not notnull or default is not None:
                        continue
                    k = (kind or "").upper()
                    row[name] = (
                        "2026-01-01 00:00:00"
                        if "DATE" in k or "TIME" in k
                        else 0
                        if any(x in k for x in ("INT", "NUM", "BOOL", "DEC", "FLOAT"))
                        else "[]"
                        if "JSON" in k
                        else "x"
                    )
                cols = ", ".join(row)
                c.execute(
                    text(
                        f"INSERT INTO {table} ({cols}) VALUES ({', '.join(':' + k for k in row)})"
                    ),
                    row,
                )

            with eng.begin() as c:
                assert "access" not in {r[1] for r in c.execute(text("PRAGMA table_info(users)"))}
                add(c, "organisations", id="o1", name="Old Shop")
                add(
                    c,
                    "users",
                    id="u1",
                    organisation_id="o1",
                    name="Old Salesman",
                    phone="03001112223",
                    role="salesman",
                )
            command.upgrade(conf, "head")
            with eng.begin() as c:
                row = c.execute(text("SELECT name, role, access FROM users")).one()
                assert tuple(row) == ("Old Salesman", "salesman", None)
            # run again from the revision before, on a database that already has the column
            command.stamp(conf, "b4d6f8a0c2e4")
            command.upgrade(conf, "head")
            command.downgrade(conf, "b4d6f8a0c2e4")
            with eng.begin() as c:
                assert "access" not in {r[1] for r in c.execute(text("PRAGMA table_info(users)"))}
                assert c.execute(text("SELECT count(*) FROM users")).scalar() == 1
        finally:
            eng.dispose()
