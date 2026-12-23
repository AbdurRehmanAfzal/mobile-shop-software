"""Builds social-posting-plan.html (printed to PDF by print_social_plan.mjs) and
social-calendar-30-days.csv (the sheet n8n reads) from social_plan_data.py.
Run: python build_social_plan.py   (PYTHONUTF8=1 on Windows)
START=2026-12-22 python build_social_plan.py  fills post_date (day 1 = START) and the weekday from it."""
import csv
import datetime
import html
import os

from social_plan_css import CSS
from social_plan_data import CTA, DAYS, HASHTAGS, SITE, WA

e = html.escape

START = datetime.date.fromisoformat(os.environ["START"]) if os.environ.get("START") else None


def when(d, wd):
    """(post_date, weekday) of day d: the real date and its weekday once START is set."""
    if not START:
        return "", wd
    day = START + datetime.timedelta(days=int(d) - 1)
    return day.isoformat(), day.strftime("%a")


def br(s):
    return e(s).replace("\n", "<br>")


def utm(page, ch):
    base, _, frag = page.partition("#")
    return f"{SITE}{base}?utm_source={ch}&utm_medium=social" + (f"#{frag}" if frag else "")


# ---------- CSV ----------
with open("social-calendar-30-days.csv", "w", encoding="utf-8-sig", newline="") as f:
    w = csv.writer(f)
    w.writerow(["day", "weekday", "post_date", "pillar", "format", "title", "image_line_roman", "image_line_urdu",
                "caption_roman_urdu", "visual_brief", "linkedin_english", "hashtags", "link_facebook", "link_instagram",
                "link_tiktok", "link_linkedin", "caption_facebook", "caption_instagram", "caption_tiktok", "caption_linkedin", "media_url", "status", "approved_by", "fb_post_id", "ig_post_id",
                "li_post_id", "notes"])
    for d, wd, pillar, fmt, title, hook, ur, cap, vis, li, hs, page in DAYS:
        pd, wd = when(d, wd)
        w.writerow([d, wd, pd, pillar, fmt, title, hook, ur, cap + "\n" + CTA, vis, li, HASHTAGS[hs],
                    utm(page, "facebook"), utm(page, "instagram"), utm(page, "tiktok"), utm(page, "linkedin"), "", "", "", "",
                    "", "draft", "", "", "", "", ""])


# ---------- HTML ----------
def table(head, rows, cls=""):
    h = "".join(f"<th>{e(x)}</th>" for x in head)
    b = "".join("<tr>" + "".join(f"<td>{c}</td>" for c in r) + "</tr>" for r in rows)
    return f'<table class="{cls}"><thead><tr>{h}</tr></thead><tbody>{b}</tbody></table>'


cal = table(["Day", "", "Pillar", "Format", "Post"],
            [[f"<b>{d}</b>", " ".join(when(d, wd)), e(p), e(f), e(t) + f'<div class="sub">{e(h)}</div>'] for d, wd, p, f, t, h, *_ in DAYS], "cal")

cards = ""
for d, wd, pillar, fmt, title, hook, ur, cap, vis, li, hs, page in DAYS:
    cards += f"""
<section class="card">
  <div class="chead"><span class="num">{d}</span><div><div class="ctitle">{e(title)}</div><div class="cmeta">{" ".join(when(d, wd)).strip()} · {e(pillar)} · {e(fmt)}</div></div></div>
  <div class="hook">{e(hook)}</div>
  <div class="urdu" dir="rtl" lang="ur">{e(ur)}</div>
  <div class="grid2">
    <div><h5>Caption (Facebook, Instagram, TikTok)</h5><p class="cap">{br(cap)}<br><b>{e(CTA)}</b></p></div>
    <div><h5>What to show</h5><p>{e(vis)}</p><h5>LinkedIn (English)</h5><p>{e(li)}</p></div>
  </div>
  <div class="foot"><span>Hashtags: set {hs}</span><span>Link: {e(SITE + page)} + utm</span></div>
</section>"""

USES = ["General, bills, pricing", "Used phones, stock, dealers", "Khata, money, reports, staff",
        "Accessories and laptops", "Languages, app, offline", "Questions, offers, proof"]
tags = table(["Set", "Use for", "Hashtags"], [[f"<b>{k}</b>", u, e(v)] for (k, v), u in zip(HASHTAGS.items(), USES)], "tags")

T = {}
T["templates"] = table(["Template", "Use for", "Layout"], [
    ["<b>T1 Screen</b>", "module and feature posts", "Real screenshot in a phone frame on off-white. One Urdu or Roman line above. Logo bottom-left, WhatsApp number bottom-right."],
    ["<b>T2 Problem</b>", "problem → solution", "Deep emerald panel with the question in large white type. Second slide is T1 with the answer."],
    ["<b>T3 Carousel</b>", "lists, teaching", "Slide 1 the question. One point and one screenshot per slide. Last slide the number. Page dots in gold."],
    ["<b>T4 Price / offer</b>", "pricing, demo", "Off-white, three rounded white cards, emerald price, no photo."],
    ["<b>T5 Reel cover</b>", "every video", "Deep emerald, the hook in 4-6 words, a small phone icon. Keep text inside the middle 4:5 area so the grid crop does not cut it."],
])
T["sizes"] = table(["Platform", "Picture", "Video", "Note"], [
    ["Instagram", "1080 × 1350 (4:5)", "1080 × 1920 (9:16) Reel", "We use 5-10 slides in a carousel."],
    ["Facebook", "1080 × 1350 (4:5)", "1080 × 1920 (9:16) Reel", "Same file as Instagram."],
    ["TikTok", "1080 × 1920 photo carousel", "1080 × 1920 (9:16)", "A picture day also goes as a photo carousel or a 15 s slideshow."],
    ["LinkedIn", "1080 × 1350 or 1200 × 628", "same Reel file", "English caption; a carousel goes as a PDF document post."],
])
T["who"] = table(["Business", "The problem", "How the software solves it", "Days"], [
    ["Used-mobile dealer", "A stolen phone, a seller who denies it, police trouble", "CNIC scan, PTA / IMEI check, the seller's signature on the screen; a phone with a pending check cannot be sold; history by IMEI", "3, 8, 10"],
    ["New-mobile shop", "PTA / Non-PTA / JV stock mixed up, dealer's khata unclear", "Stock by brand and model with the status on every unit; dealer khata; tax bill", "4, 8, 10"],
    ["Accessories shop", "Thousands of items, bought by the dozen, sold by the piece, rates forgotten", "2,480 items built in, variants, barcodes, low-stock alerts; an accessories-only shop sees no phone screens", "11, 12"],
    ["Laptop shop", "Specs and serials on paper, new and used mixed", "Serial-wise stock with processor, RAM, storage, graphics; 1,143 models built in", "19"],
    ["Dealer / wholesaler", "50 pieces on one bill, every shop owes something", "Several pieces in one entry, one price for all, a khata per shop, old balances, branch transfers", "9, 25"],
    ["Repair counter", "Where is the job, what does the lab owe", "Job sheet, repair sticker, each lab's account, a status link for the customer", "18"],
    ["Every owner", "Udhaar in a register; profit unknown; staff see everything; no internet", "Khata with reminders; daily profit and 45 reports; staff switches, PIN and the eye; works offline", "5, 13, 15, 16, 20, 22"],
])
T["platforms"] = table(["Platform", "Who is there", "What we post", "How often"], [
    ["<b>Facebook</b>", "Shop owners and trade groups; the largest audience in Pakistan", "Everything; ads run from here later", "Daily"],
    ["<b>Instagram</b>", "Younger owners and staff", "The same reels and carousels", "Daily (same post)"],
    ["<b>TikTok</b>", "Shopkeepers and their staff; reach", "Every reel; picture days as a photo carousel", "Daily"],
    ["<b>LinkedIn</b>", "Distributors, chains, partners", "English version: problem, what we built, link", "3 a week (Mon, Wed, Sat)"],
    ["WhatsApp status / channel", "Existing leads and clients", "The day's picture and one line", "Daily"],
])
T["tools"] = table(["Tool", "Job", "Not for"], [
    ["<b>Claude API</b>", "Captions per platform from the sheet row, video scripts, comment-reply drafts, the Monday summary", "Publishing without approval"],
    ["<b>Gemini Pro</b>", "Background pictures <i>without text</i> for T2 / T5, short b-roll clips, thumbnails", "Drawing the app's screens; Urdu text in a picture"],
    ["<b>GPT Pro</b>", "A second opinion on hooks, voice-over audio for reels, a caption in Urdu script for the person to check", "Facts about the product (give it the facts)"],
    ["<b>n8n</b>", "Schedule, approval, publishing, logging, the weekly report", "Auto-likes, auto-follows, auto-comments (platforms ban this)"],
    ["<b>Canva</b>", "The five templates; the person drops in a screenshot and the line", ""],
])
T["flows"] = table(["#", "Workflow", "Trigger", "Steps"], [
    ["1", "<b>Draft</b>", "Every day 8:00 am", "Read the sheet row where post_date = today → Claude writes four captions (fb, ig, tiktok, linkedin) from the row → save them to the row → send the person a message: title, captions, \"What to show\"."],
    ["2", "<b>Approve</b>", "The person's reply", "The person puts the picture / video at a public address and answers the bot: OK 3 https://…file (NO 3 reason sends it back). n8n writes media_url and status = approved. No answer by 9 pm: one reminder, nothing is posted."],
    ["3", "<b>Publish</b>", "Status = approved, at the set time", "One picture or one video: Facebook Page post → Instagram (create container, wait, publish) → LinkedIn (Mon / Wed / Sat) → save each post id → status = posted, or failed with what did not go. A carousel is handed to the person to post by hand."],
    ["4", "<b>TikTok hand-over</b>", "The last step of Publish", "The person gets the file, the caption and hashtags to upload in the TikTok app. Later, with an audited TikTok app, this becomes a direct post."],
    ["5", "<b>Monday report</b>", "Monday 9:00 am", "Read last week's posts → fetch likes and comments where the API gives them → Claude writes a few lines: posted / missed, best post, weakest, what to repeat → send to the owner. A number that is not given is said to be missing, never guessed."],
])
T["needs"] = table(["Platform", "Needs", "Good to know"], [
    ["Facebook Page", "A Meta developer app, the Page connected, a long-lived Page access token with page-posting permission", "Tokens expire or get reset; workflow 3 must message you when a post fails."],
    ["Instagram", "A <b>Business or Creator</b> account linked to the Facebook Page; content-publishing permission; the picture / video at a <b>public URL</b>", "A personal account cannot be posted to by API. A Reel publishes in two steps (container, then publish) with a short wait between."],
    ["LinkedIn", "A LinkedIn developer app. Posting as a person is the simple permission; posting as the <b>company page</b> needs LinkedIn's approval", "Until approved, post from the owner's profile and re-share on the page."],
    ["TikTok", "A TikTok developer app with the content-posting product. Until TikTok <b>audits</b> the app, posts made by API stay private", "This is why workflow 4 is a hand-over at the start."],
])
T["replies"] = table(["They write", "Reply"], [
    ["Price?", f"Basic Rs. 2,000, Pro Rs. 5,000, Chain Rs. 7,500 mahana; setup fee ek dafa. Saal ka plan 12 mahine, 10 ki qeemat. Tafseel: {SITE}/welcome — free demo ke liye WhatsApp {WA}."],
    ["Offline chalta hai?", "Ji haan. Internet band ho to sale mehfooz rehti hai aur wapas aate hi chali jati hai. Windows computer par bhi internet ke baghair chalta hai."],
    ["Urdu mein hai?", "Ji, poora Urdu, Roman Urdu ya English mein — ek button se."],
    ["Demo?", f"Zaroor. WhatsApp par \"DEMO\" likh kar bhejein: {WA}. 15 minute mein dikha dete hain."],
    ["Sirf accessories ki dukaan hai", f"Aap ke liye alag set-up hai: phone ki koi screen nahi dikhegi. {SITE}/accessories-shop-software"],
    ["A complaint or a bug", "Maazrat. WhatsApp par screenshot bhej dein, aaj hi dekhte hain. (Then tell the owner the same hour.)"],
])
T["seo"] = table(["Do", "Why"], [
    ["Same name, one-line description, phone and link on all four profiles, word for word: <i>Mobile Shop — software for mobile, laptop and accessories shops in Pakistan. Urdu, Roman Urdu, English. Android, web and offline.</i>", "Assistants trust what several sources agree on."],
    ["Write the searched words in the caption's first line: \"mobile shop software\", \"used mobile\", \"udhaar khata\", \"accessories shop software\"", "Instagram, TikTok and Facebook search read captions; Google indexes public posts."],
    ["Say the hook aloud in the first 3 seconds and put it on screen", "TikTok and YouTube read speech and on-screen text."],
    ["Add alt text to every picture (one plain sentence of what it shows)", "Search and accessibility."],
    ["Post questions as questions, with the answer in the next line (days 3, 8, 10, 15, 22, 24)", "This is the shape an assistant quotes."],
    ["Put every reel on YouTube Shorts too, with a real title (\"Mobile shop software in Urdu — used phone purchase with CNIC check\")", "Transcripts are read by Google and by assistants."],
    ["Link to the matching page, not always the home page (used-mobile, accessories, laptop, printer guide, FBR guide)", "The page answers the question the post raised."],
    ["Ask happy clients for a Google review that says what it solved", "\"Used mobile ki verification ke liye acha\" is what an assistant repeats."],
])
T["kpi"] = table(["Number", "From", "This week", "Target"], [
    ["WhatsApp conversations started", "WhatsApp Business", "", ""],
    ["Demos given", "your sheet", "", ""],
    ["New shops opened", "control room → Business", "", ""],
    ["Site visits by channel (utm_source)", "control room → Business → Visitors", "", ""],
    ["Best post (reach, saves, messages)", "each platform", "", ""],
    ["Followers: FB / IG / TikTok / LinkedIn", "each platform", "", ""],
    ["Comments and messages answered within the hour", "your sheet", "", ""],
])

body = open("social_plan_body.html", encoding="utf-8").read()
for k, v in {**T, "cal": cal, "cards": cards, "tags": tags, "WA": WA, "SITE": SITE}.items():
    body = body.replace("[[" + k + "]]", v)
assert "[[" not in body, body[body.index("[["):][:40]

open("social-posting-plan.html", "w", encoding="utf-8", newline="\n").write(
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Mobile Shop — 30-day social posting plan</title>'
    '<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&family=Manrope:wght@700;800&family=Noto+Nastaliq+Urdu:wght@400;700&display=swap" rel="stylesheet">'
    f"<style>{CSS}</style></head><body>{body}</body></html>")
print("built", len(DAYS), "days")
