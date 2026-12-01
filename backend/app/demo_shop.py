"""Fill an EMPTY demo shop with a week of believable trade, for the tutorial videos (docs/46).

It is a customer of the API like the app is: it logs in as the shop's owner and sends purchases,
sales, payments, expenses and repair jobs through the ordinary addresses, so every figure on the
screen comes from the same services a real shop uses. It writes no row itself.

    python backend/app/demo_shop.py --url https://your-site --phone 03XXXXXXXXX

The password is asked for (or read from DEMO_SHOP_PASSWORD). The shop must be empty: nothing made
here can be removed in one go afterwards, so a shop that already has people or bills is refused.
Needs only Python 3.10+ (no packages).
"""

from __future__ import annotations

import argparse
import datetime as dt
import getpass
import json
import os
import random
import sys
import urllib.error
import urllib.request

API = "/api/v1"

# (brand, what to search the model by, storage, condition, cost, asking price)
NEW_PHONES = [
    ("Samsung", "A15", "128", 46000, 51000),
    ("Samsung", "A15", "128", 46000, 51000),
    ("Samsung", "A25", "256", 78000, 85000),
    ("Infinix", "Hot 40", "256", 36500, 40500),
    ("Infinix", "Hot 40", "256", 36500, 40500),
    ("Tecno", "Spark 20", "128", 31000, 34500),
    ("Tecno", "Spark 20", "128", 31000, 34500),
    ("Xiaomi", "Redmi 13", "128", 38000, 42000),
    ("Vivo", "Y17", "128", 39500, 44000),
    ("Oppo", "A18", "128", 37000, 41000),
]
USED_PHONES = [  # bought over the counter from a person: these wait for the ID check
    ("Apple", "iPhone 13", "128", "pta_approved", 118000, 132000, 88),
    ("Apple", "iPhone 12", "64", "non_pta", 62000, 71000, 82),
    ("Samsung", "S21", "128", "pta_approved", 54000, 62000, None),
]
# name, category, retail price, cost per piece, dozens bought, more
ITEMS = [
    ("Fast charger 20W Type-C", "charger", 950, 620, 3, {"wattage": "20W", "connector": "Type-C"}),
    ("Fast charger 33W", "charger", 1450, 980, 2, {"wattage": "33W", "connector": "Type-C"}),
    ("Type-C cable 1m", "cable", 300, 140, 5, {"connector": "Type-C", "size": "1m"}),
    ("Lightning cable 1m", "cable", 450, 230, 3, {"connector": "Lightning", "size": "1m"}),
    ("Tempered glass (mixed models)", "glass", 250, 60, 10, {}),
    ("Silicone back cover", "cover", 350, 120, 8, {"color": "Black"}),
    ("Handsfree 3.5mm", "earphones", 400, 190, 4, {}),
    ("Bluetooth earbuds", "earphones", 2800, 1900, 1, {"warranty_days": 7}),
    (
        "Power bank 10000mAh",
        "power_bank",
        3200,
        2350,
        1,
        {"capacity": "10000mAh", "warranty_days": 30},
    ),
    ("Memory card 64GB", "memory", 1400, 980, 2, {"capacity": "64GB"}),
    ("Car charger dual USB", "car_charger", 750, 430, 1, {}),
    ("Mobile holder (bike)", "holder", 600, 320, 1, {}),
]


class Stop(Exception):
    """the server refused something: say what, and stop"""


class Http:
    """the smallest client of the API: JSON in, (status, JSON) out"""

    def __init__(self, base: str):
        self.base = base.rstrip("/")
        self.headers: dict[str, str] = {
            "Content-Type": "application/json",
            "User-Agent": "demo-shop",
        }

    def call(self, method: str, path: str, body=None, params: dict | None = None):
        url = self.base + path
        if params:
            from urllib.parse import urlencode

            url += "?" + urlencode(params)
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(url, data=data, method=method, headers=self.headers)
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                raw = r.read()
                return r.status, (json.loads(raw) if raw else None)
        except urllib.error.HTTPError as e:
            raw = e.read()
            try:
                return e.code, json.loads(raw)
            except ValueError:
                return e.code, {"error": {"message": raw[:200].decode("utf-8", "replace")}}


class Shop:
    """one logged-in owner; `call(method, path, body, params)` is all it needs from a transport"""

    def __init__(self, call, say=print):
        self._call = call
        self.say = say
        self.made: dict[str, int] = {}

    def _do(self, method, path, body=None, params=None, what=""):
        status, out = self._call(method, API + path, body, params)
        if status >= 400:
            err = (out or {}).get("error") or {}
            detail = err.get("message") or err.get("message_en") or err.get("code") or out
            raise Stop(f"{what or path}: the server said {status} — {detail}")
        return out

    def get(self, path, **params):
        return self._do("GET", path, params=params or None)

    def post(self, path, body, what=""):
        return self._do("POST", path, body, what=what)

    def put(self, path, body, what=""):
        return self._do("PUT", path, body, what=what)

    def patch(self, path, body, what=""):
        return self._do("PATCH", path, body, what=what)

    def count(self, key: str, n: int = 1):
        self.made[key] = self.made.get(key, 0) + n


def imei(rng: random.Random) -> str:
    """a 15-digit number that passes the check digit (not a real phone's)"""
    body = "35" + "".join(str(rng.randint(0, 9)) for _ in range(12))
    total = 0
    for i, ch in enumerate(reversed(body)):
        d = int(ch)
        if i % 2 == 0:
            d = d * 2 - 9 if d * 2 > 9 else d * 2
        total += d
    return body + str((10 - total % 10) % 10)


def is_empty(shop: Shop) -> bool:
    return not (
        shop.get("/parties")
        or shop.get("/purchases")
        or shop.get("/sales")
        or shop.get("/accessories")
    )


class Catalogue:
    def __init__(self, shop: Shop):
        self.shop = shop
        self.brands = {b["name"].lower(): b for b in shop.get("/catalogue/brands")}
        self.storages = shop.get("/catalogue/storages")
        self.colours = shop.get("/catalogue/colours")
        self._models: dict[tuple[str, str], dict | None] = {}

    def model(self, brand: str, q: str) -> tuple[dict, dict] | None:
        b = self.brands.get(brand.lower())
        if not b:
            return None
        key = (brand, q)
        if key not in self._models:
            found = self.shop.get("/catalogue/models", brand_id=b["id"], q=q)
            if not found:  # the list has no such model: any model of the brand will do for a demo
                found = self.shop.get("/catalogue/models", brand_id=b["id"])
            self._models[key] = found[0] if found else None
        m = self._models[key]
        return (b, m) if m else None

    def storage(self, gb: str) -> str | None:
        for s in self.storages:
            if str(s.get("name", "")).replace(" ", "").lower().startswith(gb.lower()):
                return s["id"]
        return None

    def colour(self, i: int) -> str | None:
        return self.colours[i % len(self.colours)]["id"] if self.colours else None


def fill(shop: Shop, today: dt.date | None = None, seed: int = 46) -> dict[str, int]:
    """make the week. Raises Stop with the server's own words if anything is refused."""
    today = today or dt.date.today()
    rng = random.Random(seed)
    say = shop.say

    def day(back: int) -> str | None:
        """a date `back` days ago; today's entries carry no date (the server stamps them)"""
        return (today - dt.timedelta(days=back)).isoformat() if back > 0 else None

    def dated(body: dict, back: int) -> dict:
        d = day(back)
        return {**body, "date": d} if d else body

    cat = Catalogue(shop)

    # ---- people -------------------------------------------------------------------------------
    say("People…")

    def person(name, phone, kinds, **more):
        p = shop.post("/parties", {"name": name, "phone": phone, "kinds": kinds, **more}, name)
        shop.count("people")
        return p

    dealer = person("Rehman Traders (Hall Road)", "03995550001", ["supplier"], city="Lahore")
    acc_dealer = person("Al-Madina Accessories", "03995550002", ["supplier"], city="Lahore")
    other_shop = person("City Mobile (Shop 14)", "03995550003", ["shop"])
    lab = person("Ali Repair Lab", "03995550004", ["technician"])
    customers = [
        person("Ahmed Khan", "03995550011", ["customer"]),
        person("Bilal Hussain", "03995550012", ["customer"]),
        person("Sana Tariq", "03995550013", ["customer"]),
        person("Usman Ghani", "03995550014", ["customer"]),
        person("Hamza Electronics", "03995550015", ["customer"], wholesale=True),
        person("Zainab Bibi", "03995550016", ["customer"]),
    ]
    seller_a = person("Imran Ashraf", "03995550021", ["customer"], cnic="35202-1234567-1")
    seller_b = person("Kashif Mehmood", "03995550022", ["customer"], cnic="35201-7654321-3")

    # ---- new phones from the dealer, 7 days ago -----------------------------------------------
    say("Phones from the dealer…")
    lines, skipped = [], []
    for i, (brand, q, gb, cost, asking) in enumerate(NEW_PHONES):
        bm = cat.model(brand, q)
        if not bm:
            skipped.append(f"{brand} {q}")
            continue
        b, m = bm
        lines.append(
            {
                "device": {
                    "imei1": imei(rng),
                    "brand_id": b["id"],
                    "model_id": m["id"],
                    "storage_id": cat.storage(gb),
                    "colour_id": cat.colour(i),
                    "condition": "box_pack",
                    "pta_status": "pta_approved",
                    "warranty_months": 12,
                    "warranty_by": "brand",
                },
                "cost": cost,
                "asking_price": asking,
                "accessories": [{"kind": "box"}, {"kind": "charger"}],
            }
        )
    if not lines:
        raise Stop("the catalogue has none of the brands this demo uses")
    total = sum(ln["cost"] for ln in lines)
    pur = shop.post(
        "/purchases",
        dated(
            {
                "kind": "supplier",
                "party_id": dealer["id"],
                "devices": lines,
                "paid": round(total * 0.6, -3),
                "supplier_invoice_no": "RT-2041",
            },
            7,
        ),
        "dealer purchase",
    )
    shop.count("purchases")
    shop.count("phones", len(lines))
    new_ids = [ln["device_id"] for ln in pur["lines"] if ln.get("device_id")]
    price_of = {ln["device_id"]: lines[i]["asking_price"] for i, ln in enumerate(pur["lines"])}

    # ---- accessories: the items, then a bill in dozens with freight ---------------------------
    say("Accessories…")
    items, misc = [], []
    for name, category, price, cost, dozens, more in ITEMS:
        it = shop.post(
            "/accessories",
            {"name": name, "category": category, "price": price, "reorder_level": 6, **more},
            name,
        )
        items.append({**it, "_price": price})
        shop.count("items")
        misc.append(
            {
                "description": name,
                "accessory_id": it["id"],
                "qty": dozens,
                "unit": "dozen",
                "unit_cost": cost * 12,
            }
        )
    acc_total = sum(m["qty"] * m["unit_cost"] for m in misc)
    shop.post(
        "/purchases",
        dated(
            {
                "kind": "supplier",
                "party_id": acc_dealer["id"],
                "misc": misc,
                "extra_costs": 600,
                "extra_costs_note": "rickshaw",
                "paid": round(acc_total * 0.5, -3),
                "supplier_invoice_no": "AM-778",
            },
            6,
        ),
        "accessories purchase",
    )
    shop.count("purchases")

    # ---- used phones bought over the counter --------------------------------------------------
    say("Used phones…")
    used_ids = []
    for i, (brand, q, gb, pta, cost, asking, health) in enumerate(USED_PHONES):
        bm = cat.model(brand, q)
        if not bm:
            skipped.append(f"{brand} {q}")
            continue
        b, m = bm
        device = {
            "imei1": imei(rng),
            "brand_id": b["id"],
            "model_id": m["id"],
            "storage_id": cat.storage(gb),
            "colour_id": cat.colour(i + 3),
            "condition": "used",
            "pta_status": pta,
        }
        if health:
            device["battery_health"] = health
        if pta == "non_pta":
            device["sim_time_months"] = 2
        p = shop.post(
            "/purchases",
            dated(
                {
                    "kind": "walk_in",
                    "party_id": (seller_a if i % 2 == 0 else seller_b)["id"],
                    "devices": [{"device": device, "cost": cost, "asking_price": asking}],
                    "paid": cost,
                },
                5 - i,
            ),
            "used purchase",
        )
        used_ids.append(p["lines"][0]["device_id"])
        shop.count("purchases")
        shop.count("phones")

    # ---- the week's sales ---------------------------------------------------------------------
    say("Sales…")

    def item_line(i: int, qty: int) -> dict:
        it = items[i % len(items)]
        return {
            "description": it["name"],
            "accessory_id": it["id"],
            "qty": qty,
            "unit_price": it["_price"],
        }

    def sell(back, phone_ids=(), acc=(), party=None, paid=None, due_back=None):
        devices = [{"device_id": d, "price": price_of[d], "warranty_days": 7} for d in phone_ids]
        misc = [item_line(i, q) for i, q in acc]
        total = sum(d["price"] for d in devices) + sum(m["qty"] * m["unit_price"] for m in misc)
        body = {"devices": devices, "misc": misc, "paid": total if paid is None else paid}
        if party:
            body["party_id"] = party["id"]
        if due_back is not None:
            body["due_date"] = (today + dt.timedelta(days=due_back)).isoformat()
        inv = shop.post("/sales", dated(body, back), "sale")
        shop.count("sales")
        return inv

    stock = list(new_ids)

    def take() -> list[str]:
        return [stock.pop(0)] if stock else []

    sell(6, take(), [(4, 1), (5, 1)], customers[0])  # phone + glass + cover, cash
    sell(6, acc=[(2, 2), (0, 1)])  # counter sale of accessories
    sell(5, take(), party=customers[1], paid=20000, due_back=10)  # udhaar
    sell(5, acc=[(6, 1), (4, 2)])
    sell(4, take(), [(0, 1)], customers[2])
    sell(4, acc=[(2, 12), (4, 24), (5, 12)], party=customers[4], paid=4000, due_back=14)  # dealer
    sell(3, take(), party=customers[3], paid=15000, due_back=-1)  # udhaar, now late
    sell(3, acc=[(7, 1), (9, 1)])
    sell(2, take(), [(4, 1)], customers[5])
    sell(2, acc=[(3, 2), (10, 1), (4, 3)])
    sell(1, take(), [(8, 1)])
    sell(1, acc=[(0, 2), (2, 3), (6, 2), (11, 1)])
    sell(0, acc=[(4, 2), (5, 1), (2, 1)])

    # ---- money in and out ---------------------------------------------------------------------
    say("Payments and expenses…")
    shop.post(
        "/payments",
        dated({"party_id": customers[1]["id"], "direction": "in", "amount": 10000}, 2),
        "payment in",
    )
    shop.post(
        "/payments",
        dated(
            {
                "party_id": dealer["id"],
                "direction": "out",
                "amount": 50000,
                "method": "bank",
                "reference": "TXN-88412",
            },
            3,
        ),
        "payment to the dealer",
    )
    shop.count("payments", 2)
    shop.post(
        "/payments",
        dated(
            {
                "party_id": other_shop["id"],
                "direction": "out",
                "purpose": "lending",
                "amount": 25000,
                "due_date": (today + dt.timedelta(days=5)).isoformat(),
                "notes": "cash lent for a day's stock",
            },
            2,
        ),
        "len-den",
    )
    shop.count("len-den")
    cats = {c["key"]: c for c in shop.get("/expenses/categories")}
    for key, amount, back, note in (
        ("rent", 35000, 6, "Shop rent"),
        ("electricity", 8400, 4, "Bill"),
        ("tea", 450, 3, None),
        ("tea", 380, 1, None),
        ("transport", 700, 2, "Hall Road trip"),
    ):
        if key in cats:
            shop.post(
                "/expenses",
                dated(
                    {"category_id": cats[key]["id"], "amount": amount, "description": note}, back
                ),
                "expense",
            )
            shop.count("expenses")

    # ---- exchange: an old phone in, a new one out (today) -------------------------------------
    bm = cat.model("Samsung", "A12")
    if stock and bm:
        say("An exchange…")
        b, m = bm
        new = stock.pop(0)
        shop.post(
            "/exchanges",
            {
                "party_id": customers[2]["id"],
                "trade_in": [
                    {
                        "device": {
                            "imei1": imei(rng),
                            "brand_id": b["id"],
                            "model_id": m["id"],
                            "condition": "used",
                            "pta_status": "pta_approved",
                        },
                        "cost": 14000,
                        "asking_price": 17500,
                    }
                ],
                "devices": [{"device_id": new, "price": price_of[new], "warranty_days": 7}],
                "paid": price_of[new] - 14000,
            },
            "exchange",
        )
        shop.count("exchanges")
        shop.count("phones")

    # ---- repairs in every state ---------------------------------------------------------------
    say("Repair jobs…")

    def job(customer, desc, faults, estimate, advance, promise_in):
        j = shop.post(
            "/repairs",
            {
                "party_id": customer["id"],
                "device_desc": desc,
                "fault_codes": faults,
                "received_accessories": ["sim", "cover"],
                "estimate": estimate,
                "advance": advance,
                "promised_at": (today + dt.timedelta(days=promise_in)).isoformat(),
            },
            "repair job",
        )
        shop.count("repairs")
        return j

    def status(j, s, note=None):
        shop.post(f"/repairs/{j['id']}/status", {"status": s, "note": note}, "repair status")

    job(customers[0], "Samsung A32 blue", ["charging"], 1800, 500, 2)  # just received

    j = job(customers[3], "iPhone 11 white", ["screen"], 14000, 5000, 3)  # at the lab
    shop.post(
        f"/repairs/{j['id']}/lab",
        {"lab_party_id": lab["id"], "problem": "change screen", "quoted_cost": 9000},
        "send to lab",
    )

    j = job(customers[5], "Infinix Note 30 black", ["battery"], 3500, 1000, 1)  # ready to collect
    shop.put(
        f"/repairs/{j['id']}/parts",
        [{"description": "Battery Note 30", "qty": 1, "unit_cost": 1600, "unit_price": 2500}],
        "repair parts",
    )
    shop.patch(f"/repairs/{j['id']}", {"labour": 800, "warranty_days": 15}, "repair labour")
    status(j, "in_progress")
    status(j, "repaired", "battery changed, tested")

    j = job(customers[1], "Tecno Camon 20", ["software"], 1500, 0, 0)  # delivered and paid
    shop.patch(f"/repairs/{j['id']}", {"labour": 1500}, "repair labour")
    status(j, "in_progress")
    status(j, "repaired")
    shop.post(f"/repairs/{j['id']}/deliver", {"paid": 1500}, "deliver repair")

    if skipped:
        say("Not in this server's catalogue, left out: " + ", ".join(skipped))
    if used_ids:
        say(f"{len(used_ids)} used phone(s) wait for their ID check — video 2 shows that step.")
    return shop.made


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Fill an empty demo shop with a week of trade.")
    ap.add_argument("--url", required=True, help="the site, e.g. https://mobileshop.example.com")
    ap.add_argument("--phone", required=True, help="the demo shop owner's login number")
    ap.add_argument("--yes", action="store_true", help="do not ask before writing")
    a = ap.parse_args(argv)
    password = os.environ.get("DEMO_SHOP_PASSWORD") or getpass.getpass("Password: ")

    http = Http(a.url)
    status, out = http.call("POST", API + "/auth/login", {"phone": a.phone, "password": password})
    if status != 200:
        print("Login refused. Check the address, the number and the password.")
        return 1
    me = out["me"]
    http.headers["Authorization"] = "Bearer " + out["tokens"]["access_token"]
    http.headers["X-Shop-Id"] = me["active_shop_id"]
    shop = Shop(http.call)
    try:
        name = shop.get("/shops/current").get("name", "?")
        if not is_empty(shop):
            print(f'"{name}" already has people, bills or items. This fills only an empty shop.')
            return 1
        if not a.yes:
            ok = input(f'Fill "{name}" on {a.url} with demo data? It cannot be removed. Type yes: ')
            if ok.strip().lower() != "yes":
                print("Nothing was written.")
                return 1
        made = fill(shop)
    except Stop as e:
        print(f"Stopped. {e}")
        if shop.made:
            print("Made before it stopped: " + ", ".join(f"{v} {k}" for k, v in shop.made.items()))
        return 1
    print("Done: " + ", ".join(f"{v} {k}" for k, v in made.items()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
