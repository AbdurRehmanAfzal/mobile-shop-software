"""The demo shop for the tutorial videos (docs/46): the filler is a customer of the API, so this runs
it against a fresh shop and checks the week it leaves behind adds up in the shop's own reports."""

import datetime as dt
from decimal import Decimal

from app import demo_shop
from app.modules.expenses.service import seed_categories
from app.seeds.catalogue import seed_catalogue


def _shop(owner) -> demo_shop.Shop:
    def call(method, path, body=None, params=None):
        r = owner.client.request(method, path, json=body, params=params, headers=owner.headers())
        return r.status_code, (r.json() if r.content else None)

    return demo_shop.Shop(call, say=lambda _m: None)


def test_an_imei_made_for_the_demo_passes_the_check_digit():
    import random

    from app.core.pk import is_valid_imei

    rng = random.Random(1)
    made = {demo_shop.imei(rng) for _ in range(50)}
    assert len(made) == 50 and all(is_valid_imei(i) for i in made)


def test_the_demo_fills_an_empty_shop_with_a_week_that_adds_up(db, owner):
    seed_catalogue(db)
    seed_categories(db)
    shop = _shop(owner)
    assert demo_shop.is_empty(shop)
    made = demo_shop.fill(shop)
    assert made["people"] == 12 and made["items"] == len(demo_shop.ITEMS)
    assert made["sales"] == 13 and made["repairs"] == 4 and made["exchanges"] == 1
    assert made["phones"] == len(demo_shop.NEW_PHONES) + len(demo_shop.USED_PHONES) + 1
    assert not demo_shop.is_empty(shop)

    # the week is spread over its days, not all typed today
    days = {s["date"] for s in owner.get("/api/v1/sales").json()}
    assert len(days) >= 6 and min(days) < dt.date.today().isoformat()

    # udhaar is on the khata: Bilal bought on credit and paid 10,000 of it later
    people = {p["name"]: p for p in owner.get("/api/v1/parties").json()}
    assert Decimal(people["Bilal Hussain"]["balance"]) > 0
    assert Decimal(people["Rehman Traders (Hall Road)"]["balance"]) < 0  # the shop owes the dealer

    # the used phones wait for the ID check, the new ones were sellable
    waiting = [
        d
        for d in owner.get("/api/v1/devices", params={"status": "in_stock"}).json()
        if d["verification_status"] == "pending"
    ]
    assert len(waiting) == len(demo_shop.USED_PHONES) + 1

    # every repair state the video shows is there
    jobs = owner.get("/api/v1/repairs", params={"open_only": "false"}).json()
    assert {j["status"] for j in jobs} == {"received", "in_progress", "repaired", "delivered"}

    # the books balance
    tb = owner.get("/api/v1/reports/trial-balance").json()
    assert tb["balanced"] is True and Decimal(tb["debit"]) > 0


def test_a_shop_that_already_has_something_is_not_empty(owner):
    shop = _shop(owner)
    owner.post("/api/v1/parties", json={"name": "Ali Raza", "kinds": ["customer"]})
    assert not demo_shop.is_empty(shop)
