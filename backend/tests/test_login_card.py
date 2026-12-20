"""Owner 2026-12-20 (ADR-198): the login card the provider sends a shopkeeper who changed his phone
or laptop — the login number and the addresses, with the provider's services. Never a password."""

from app.modules.admin import profile
from app.modules.auth.profile import THERMAL_INK
from tests.test_plan_reminders import _admin

A = "/api/v1/admin"
SECRET = "secret123"  # the owner's password in the fixtures


def _url(owner):
    return f"{A}/shops/{owner.shop_id}/login-card"


def test_the_card_says_how_to_get_in_and_what_else_we_do(client, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    r = admin.get(_url(owner), params={"lang": "en", "site": "https://mobileshop.example.com"})
    assert r.status_code == 200, r.text
    for word in (
        "Login card",
        "Test Mobile",
        "Owner",
        "03001234567",
        "mobileshop.example.com",
        "mobileshop.example.com/app.apk",
        "Websites and online stores",
        "AI chatbot",
        "AI voice agent",
        "Automation",
        profile.DEFAULTS["name"],
        profile.DEFAULTS["phone"],
        *profile.DEFAULTS["sites"],
    ):
        assert word in r.text, word
    assert "size:A4" in r.text and THERMAL_INK not in r.text
    slip = admin.get(_url(owner), params={"lang": "en", "format": "thermal"})
    style = slip.text.split("<style>")[1].split("</style>")[0]
    assert "80mm" in style and style.endswith(THERMAL_INK) and "background:#0f172a" not in style


def test_no_password_or_hash_is_ever_on_it(client, db, owner, monkeypatch):
    from app.modules.auth.models import User

    admin = _admin(client, monkeypatch)
    hashes = [u.password_hash for u in db.query(User).all() if u.password_hash]
    assert hashes
    page = admin.get(_url(owner), params={"lang": "en"}).text
    msg = admin.get(_url(owner) + "/message", params={"lang": "en"}).json()["text"]
    for text in (page, msg):
        assert SECRET not in text
        assert not any(h in text for h in hashes)
    assert "We cannot see it" in page and "we set a new one" in msg


def test_language_words_and_number(client, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    own = admin.get(_url(owner))  # a new shop's language is Urdu
    assert 'dir="rtl"' in own.text and "لاگ اِن کارڈ" in own.text
    m = admin.get(_url(owner) + "/message", params={"lang": "roman"}).json()
    assert m["phone"] == "923001234567" and m["lang"] == "roman"
    for word in ("Login number: 03001234567", "/app.apk", "AI voice agent", "oopsolutions.com/pos"):
        assert word in m["text"], word
    # an address that is not a plain site is not printed
    bad = admin.get(_url(owner), params={"lang": "en", "site": "https://x.com/<script>"})
    assert bad.status_code == 200 and "<script>" not in bad.text and "x.com" not in bad.text


def test_only_the_provider(client, owner, monkeypatch):
    _admin(client, monkeypatch)
    assert owner.get(_url(owner)).status_code == 403
    assert owner.get(_url(owner) + "/message").status_code == 403
