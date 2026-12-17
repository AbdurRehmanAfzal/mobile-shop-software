"""The meaning colours of a printed report (shopkeepers 2026-12-17, ADR-187) — the same as on the
screen (`frontend/src/lib/actions.ts`): money that came in and profit green, money that goes out or
is owed red, money still to get blue, and a status word green / amber / red. Dark enough to read on
a black and white printer, and never the only sign: the heading and the minus say it too. An 80 mm
slip stays black (ADR-135). A total row, an IMEI, a price and a plain count keep the ink."""

import re

IN, OUT, GET, WARN = "#067647", "#B42318", "#175CD3", "#9A4406"
CSS = (
    f".t-in{{color:{IN}}}.t-out{{color:{OUT}}}.t-get{{color:{GET}}}.t-warn{{color:{WARN}}}"
    ".t-in,.t-out,.t-get,.t-warn{font-weight:700}"
)

_SKIP = re.compile(
    r"%|\bdays?\b|\bmonths?\b|count|\bage\b|\bper\b|rate|دن|مہین|تعداد", re.IGNORECASE
)
_IN = re.compile(
    r"\b(paid|received|money in|cash in|came in|settled|profit|margin|gross)\b|^in$|وصول|ادا|منافع|آئے",
    re.IGNORECASE,
)
_OUT = re.compile(
    r"\b(to give|payable|owed|we owe|money out|cash out|went out|expenses?|refund(ed)?|loss)\b"
    r"|^out$|دینا|دینے|خرچ|گئے",
    re.IGNORECASE,
)
_DUE = re.compile(
    r"\b(to get|receivable|due|remaining|left|udhaar|on credit)\b|لینا|لینے|باقی|ادھار",
    re.IGNORECASE,
)
# a list of what the shop bought: what is left there is the shop's own debt
_BOUGHT = re.compile(r"purchase|supplier|dealer|bought|خرید|سپلائر|ڈیلر", re.IGNORECASE)

_WORDS = {
    "t-in": "paid|in stock|in shop|ready|delivered|approved|accepted|active|fixed|clear|verified|"
    "present|returned to us|ادا|اسٹاک میں|دکان میں|تیار|منظور",
    "t-get": "sold|sold to them|بک گیا|انہیں بیچا",
    "t-warn": "partial|partially paid|pending|due|due today|in repair|reserved|on loan|returned|"
    "with customer|waiting|at lab|half|کچھ ادا|باقی|مرمت میں|ریزرو|واپس",
    "t-out": "unpaid|open|overdue|late|faulty|flagged|rejected|void|voided|cancelled|deleted|absent|"
    "expired|locked|غیر ادا|لیٹ|خراب|منسوخ",
}
_WORD = {w: cls for cls, words in _WORDS.items() for w in words.split("|")}


def column(header: object, about: str = "") -> str:
    """the class of the figures under this heading ('' = plain ink); `about` is the report's title"""
    h = str(header)
    if _SKIP.search(h):
        return ""
    if _OUT.search(h):
        return "t-out"
    if _DUE.search(h):
        return "t-out" if _BOUGHT.search(about) else "t-get"
    return "t-in" if _IN.search(h) else ""


def word(text: object) -> str:
    """the class of a status cell ('' when it is not a status)"""
    return _WORD.get(str(text).strip().replace("_", " ").lower(), "")
