"""ADR-167: the eye on the screen. A user hides cost, profit, the khata or dealers' balances on his
own screen for someone looking on: the request says so (`X-Hide`) and the server answers as it does
for a login without those — no PIN, no stored setting, reading only, never more than before."""

from tests.conftest import login
from tests.test_purchases import _dev, _party

A = "490154203237518"


def _setup(owner, cat):
    dealer = _party(owner)
    cust = _party(owner, name="Ahmed Khan", phone="03219876543", kinds=("customer",))
    pur = owner.post(
        "/api/v1/purchases",
        json={
            "kind": "supplier",
            "party_id": dealer["id"],
            "devices": [{"device": _dev(cat, A), "cost": 4000, "asking_price": 5000}],
            "paid": 1000,
        },
    ).json()
    dev = pur["lines"][0]["device_id"]
    inv = owner.post(
        "/api/v1/sales",
        json={"party_id": cust["id"], "devices": [{"device_id": dev, "price": 5000}], "paid": 5000},
    ).json()
    return dealer, cust, pur, dev, inv


def test_the_eye_hides_cost_and_profit_for_that_request_only(owner, cat):
    _dealer, _cust, _pur, dev, inv = _setup(owner, cat)
    hide = {"X-Hide": "cost"}
    # open: the owner sees cost and profit
    assert owner.get(f"/api/v1/sales/{inv['id']}").json()["profit"] == "1000.00"
    assert owner.get(f"/api/v1/devices/{dev}").json()["cost_price"] == "4000.00"
    # eye closed on cost: the same answers come without them
    s = owner.get(f"/api/v1/sales/{inv['id']}", headers=hide).json()
    assert s["profit"] is None and s["cost_total"] is None and s["total"] == "5000.00"
    assert owner.get(f"/api/v1/devices/{dev}", headers=hide).json()["cost_price"] is None
    # a page that is all cost says it is hidden — and does not ask for a PIN
    r = owner.get("/api/v1/purchases", headers=hide)
    assert r.status_code == 403 and r.json()["error"]["code"] == "screen_hidden"
    # profit only: the profit pages go; a line's own margin beside its cost stays (ADR-146)
    r = owner.get("/api/v1/reports/profit-loss", headers={"X-Hide": "profit"})
    assert r.status_code == 403 and r.json()["error"]["code"] == "screen_hidden"
    assert owner.get("/api/v1/purchases", headers={"X-Hide": "profit"}).status_code == 200
    # nothing is stored: the next request without the header is as before
    assert owner.get(f"/api/v1/sales/{inv['id']}").json()["profit"] == "1000.00"
    assert owner.get("/api/v1/purchases").status_code == 200


def test_the_eye_hides_the_khata_and_dealers_balances(owner, cat):
    dealer, cust, _pur, _dev, _inv = _setup(owner, cat)
    assert owner.get(f"/api/v1/parties/{dealer['id']}").json()["balance"] == "-3000.00"
    r = owner.get(f"/api/v1/ledger/parties/{cust['id']}/statement", headers={"X-Hide": "ledger"})
    assert r.status_code == 403 and r.json()["error"]["code"] == "screen_hidden"
    people = owner.get("/api/v1/parties", headers={"X-Hide": "dealer_totals"}).json()
    assert next(p for p in people if p["id"] == dealer["id"])["balance"] is None
    # a customer's balance is not a dealer's total
    assert next(p for p in people if p["id"] == cust["id"])["balance"] is not None


def test_the_eye_never_writes_never_gives_more_and_ignores_other_names(client, owner, cat):
    dealer, cust, _pur, _dev, inv = _setup(owner, cat)
    # writing is never hidden: a sale is still made with the eye closed
    r = owner.post(
        "/api/v1/payments",
        json={"party_id": dealer["id"], "direction": "out", "amount": 500},
        headers={"X-Hide": "cost,ledger"},
    )
    assert r.status_code == 201, r.text
    # Settings, reports and downloads are not the eye's to close; nonsense is ignored
    assert owner.get("/api/v1/shops/current", headers={"X-Hide": "settings"}).status_code == 200
    s = owner.get(f"/api/v1/sales/{inv['id']}", headers={"X-Hide": "settings,reports,zzz"}).json()
    assert s["profit"] == "1000.00"
    # a salesman has no cost to begin with: the eye changes nothing for him, and gives nothing
    owner.post(
        "/api/v1/staff",
        json={"name": "Bilal", "phone": "03211112222", "password": "secret123", "role": "salesman"},
    )
    sm = login(client, "03211112222")
    assert sm.get(f"/api/v1/sales/{inv['id']}", headers={"X-Hide": "cost"}).json()["profit"] is None
    assert sm.get(f"/api/v1/sales/{inv['id']}").json()["profit"] is None
    assert cust["id"]
