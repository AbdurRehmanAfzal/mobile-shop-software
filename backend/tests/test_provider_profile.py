"""Owner 2026-12-20 (ADR-199): the provider's own profile — company, person, services and logo —
typed in the control room and printed on the renewal invoice and the login card."""

import base64

import pytest

from app.modules.admin import profile
from tests.test_plan_reminders import _admin, _expire_in

A = "/api/v1/admin"
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
)
BODY = {
    "name": "OOP Solutions (Pvt) Ltd",
    "tagline": "Software that runs your shop",
    "email": "hello@oopsolutions.com",
    "phone": "+92 334 1500888",
    "whatsapp": "+92 300 1112223",
    "address": "Office 4, Arfa Tower, Lahore",
    "sites": ["https://oopsolutions.com/", "oopsolutions.com/pos"],
    "person": {"name": "Abdur Rehman Afzal", "title": "Founder", "phone": "", "email": ""},
    "services": {"en": ["Websites", "  ", "AI receptionist"], "ur": [], "roman": []},
}


@pytest.fixture()
def brand_dir(tmp_path, monkeypatch):
    monkeypatch.setattr("app.core.config.settings.upload_dir", str(tmp_path), raising=False)
    return tmp_path


def test_the_built_in_profile_has_the_right_email(client, monkeypatch):
    admin = _admin(client, monkeypatch)
    p = admin.get(f"{A}/profile").json()
    assert p["email"] == "oopsolutions786@gmail.com" and p["name"] == "OOP Solutions"
    assert p["sites"] == ["oopsolutions.com", "mobileshop.oopsolutions.com", "oopsolutions.com/pos"]


def test_what_is_typed_is_what_the_papers_print(client, db, owner, monkeypatch, brand_dir):
    admin = _admin(client, monkeypatch)
    _expire_in(db, owner, 7)
    r = admin.put(f"{A}/profile", json=BODY)
    assert r.status_code == 200, r.text
    saved = r.json()
    assert saved["sites"] == [
        "oopsolutions.com",
        "oopsolutions.com/pos",
    ]  # scheme and slash dropped
    assert saved["services"]["en"] == ["Websites", "AI receptionist"]
    assert admin.get(f"{A}/profile").json()["person"]["name"] == "Abdur Rehman Afzal"
    card = admin.get(f"{A}/shops/{owner.shop_id}/login-card", params={"lang": "en"}).text
    for word in (
        "OOP Solutions (Pvt) Ltd",
        "Software that runs your shop",
        "hello@oopsolutions.com",
        "Abdur Rehman Afzal · Founder",
        "WhatsApp +92 300 1112223",
        "Office 4, Arfa Tower, Lahore",
        "AI receptionist",
    ):
        assert word in card, word
    assert "AI voice agent" not in card  # the typed services replace the built-in ones
    # a language with no typed services keeps the built-in lines
    assert (
        "AI voice agent"
        in admin.get(f"{A}/shops/{owner.shop_id}/login-card", params={"lang": "roman"}).text
    )
    inv = admin.get(f"{A}/shops/{owner.shop_id}/renewal-invoice", params={"lang": "en"}).text
    assert "OOP Solutions (Pvt) Ltd" in inv and "hello@oopsolutions.com" in inv
    msg = admin.get(f"{A}/shops/{owner.shop_id}/renewal-invoice/message", params={"lang": "en"})
    assert "Abdur Rehman Afzal · Founder" in msg.json()["text"]


def test_the_logo(client, owner, monkeypatch, brand_dir):
    admin = _admin(client, monkeypatch)
    card = f"{A}/shops/{owner.shop_id}/login-card"
    assert "<svg" in admin.get(card, params={"lang": "en"}).text  # the drawn mark
    r = admin.post(f"{A}/profile/logo", files={"file": ("logo.png", PNG, "image/png")})
    assert r.status_code == 200, r.text
    assert r.json()["logo"].startswith("data:image/png;base64,")
    page = admin.get(card, params={"lang": "en"}).text
    assert 'class="logo" src="data:image/png;base64,' in page and "<svg" not in page
    assert (brand_dir / "_provider" / "brand" / "logo.png").is_file()
    bad = admin.post(f"{A}/profile/logo", files={"file": ("x.svg", b"<svg/>", "image/svg+xml")})
    assert bad.status_code == 422 and bad.json()["error"]["code"] == "file_type"
    big = admin.post(
        f"{A}/profile/logo", files={"file": ("b.png", b"0" * (profile.LOGO_MAX + 1), "image/png")}
    )
    assert big.status_code == 422 and big.json()["error"]["code"] == "file_too_large"
    assert admin.delete(f"{A}/profile/logo").json()["logo"] is None
    assert "<svg" in admin.get(card, params={"lang": "en"}).text


def test_wrong_lines_are_refused_and_only_the_provider_gets_in(client, owner, monkeypatch):
    admin = _admin(client, monkeypatch)
    assert admin.put(f"{A}/profile", json={**BODY, "email": "not-an-email"}).status_code == 422
    assert admin.put(f"{A}/profile", json={**BODY, "sites": ["<script>"]}).status_code == 422
    assert admin.put(f"{A}/profile", json={**BODY, "name": ""}).status_code == 422
    assert owner.get(f"{A}/profile").status_code == 403
    assert owner.put(f"{A}/profile", json=BODY).status_code == 403
    assert (
        owner.post(f"{A}/profile/logo", files={"file": ("l.png", PNG, "image/png")}).status_code
        == 403
    )
