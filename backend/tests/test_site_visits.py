"""ADR-156: visits to the public pages by source, and where a request came from."""

from app.core.config import settings
from app.modules.public import visits
from tests.test_provider_console import _admin

UA = {"user-agent": "Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Safari/537.36"}


def _visit(client, path, source=None, headers=UA):
    r = client.post("/api/v1/public/visit", json={"path": path, "source": source}, headers=headers)
    assert r.status_code == 204, r.text


def test_cleaning():
    assert visits.clean_source("Facebook") == "facebook"
    assert visits.clean_source("") == "direct" and visits.clean_source(None) == "direct"
    assert visits.clean_source("<script>") == "other" and visits.clean_source("x" * 41) == "other"
    assert (
        visits.clean_path("/welcome/") == "/welcome"
        and visits.clean_path("laptop-shop-software") == "/laptop-shop-software"
    )
    assert visits.clean_path("/sales") == "other" and visits.clean_path("") == "other"
    assert (
        visits.is_bot(None)
        and visits.is_bot("Googlebot/2.1")
        and not visits.is_bot(UA["user-agent"])
    )


def test_visits_are_counted_by_source_and_page(client, owner, monkeypatch):
    for _ in range(3):
        _visit(client, "/welcome", "facebook")
    _visit(client, "/welcome", "TikTok")
    _visit(client, "/used-mobile-shop-software", "facebook")
    _visit(client, "/welcome")  # no source: direct
    _visit(client, "/more/fees", "facebook")  # not a public page
    _visit(
        client,
        "/welcome",
        "facebook",
        headers={"user-agent": "facebookexternalhit/1.1 (preview bot)"},
    )
    _visit(client, "/welcome", "facebook", headers={"user-agent": ""})  # no browser at all

    # a request from the landing page carries its source
    r = client.post(
        "/api/v1/public/shop-requests",
        json={
            "name": "Ahmed",
            "shop_name": "Ahmed Mobiles",
            "phone": "03001112233",
            "source": "Facebook",
            "landing": "/welcome",
        },
    )
    assert r.status_code == 201, r.text
    r = client.post(
        "/api/v1/public/shop-requests",
        json={"name": "Bilal", "shop_name": "Bilal Mobiles", "phone": "03001112244"},
    )
    assert r.status_code == 201, r.text

    # only the provider reads the numbers
    assert owner.get("/api/v1/admin/visits").status_code == 403
    admin = _admin(client, monkeypatch)
    v = admin.get("/api/v1/admin/visits?days=7").json()
    assert v["visits"] == 7 and v["requests"] == 2
    by = {s["source"]: s for s in v["sources"]}
    assert by["facebook"] == {"source": "facebook", "visits": 5, "requests": 1, "shops": 0}
    assert by["tiktok"]["visits"] == 1 and by["direct"]["visits"] == 1
    assert by["unknown"] == {"source": "unknown", "visits": 0, "requests": 1, "shops": 0}
    assert v["sources"][0]["source"] == "facebook"  # the busiest first
    pages = {p["path"]: p["visits"] for p in v["pages"]}
    assert pages == {"/welcome": 5, "/used-mobile-shop-software": 1, "other": 1}
    assert len(v["days"]) == 1 and v["days"][0]["visits"] == 7

    reqs = {r["shop_name"]: r for r in admin.get("/api/v1/admin/shop-requests").json()}
    assert (
        reqs["Ahmed Mobiles"]["source"] == "facebook"
        and reqs["Ahmed Mobiles"]["landing"] == "/welcome"
    )
    assert reqs["Bilal Mobiles"]["source"] is None


def test_a_flood_of_names_lands_in_other_and_a_one_pc_install_counts_nothing(
    client, db, monkeypatch
):
    monkeypatch.setattr(visits, "MAX_SOURCES_A_DAY", 3)
    for s in ("a1", "a2", "a3", "a4", "a5"):
        _visit(client, "/welcome", s)
    rows = {r.source: r.count for r in db.query(visits.SiteVisit).all()}
    assert rows == {"a1": 1, "a2": 1, "a3": 1, "other": 2}
    monkeypatch.setattr(settings, "local_mode", True)
    _visit(client, "/welcome", "a1")
    db.expire_all()
    assert {r.source: r.count for r in db.query(visits.SiteVisit).all()} == rows
