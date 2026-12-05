"""Render the README banners (light and dark) and the social preview image.
usage: python scripts/build_assets.py   (needs: pip install playwright; playwright install chromium)
"""
import json, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
run = json.loads((ROOT / "docs/data/run-v1.json").read_text())
refused = sum(1 for e in run["log"] if e["row"].startswith("R") and e["outcome"] == "reject")
paid = sum(1 for e in run["log"] if e["row"].startswith("A") and e["outcome"] == "success")
FONTS = ("https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;600"
         "&family=Source+Serif+4:opsz,wght@8..60,500&display=swap")
THEMES = {
    "light": dict(paper="#F6F4EE", ink="#1A1C1E", muted="#5B6066", line="#D5D2C8", acc="#1F4E8C"),
    "dark": dict(paper="#14171A", ink="#E8E6E1", muted="#9AA1A8", line="#2E343A", acc="#8FB3E8"),
}

def page(t, w, h, big):
    facts = [("5 CCD", "per payment"), ("8 CCD", "per day"), ("1", "allowlisted vendor"),
             (str(paid), "payments made"), (str(refused), "refused on chain")]
    cells = "".join(
        f"<div style='padding:0 {28 if big else 20}px;border-left:1px solid {t['line']}'>"
        f"<div style='font:500 {30 if big else 22}px IBM Plex Mono;color:{t['ink']}'>{v}</div>"
        f"<div style='font:400 {16 if big else 13}px IBM Plex Sans;color:{t['muted']};margin-top:4px'>{k}</div></div>"
        for v, k in facts)
    return f"""<html><head><link href="{FONTS}" rel="stylesheet"></head>
<body style="margin:0;width:{w}px;height:{h}px;background:{t['paper']};position:relative;overflow:hidden">
<div style="position:absolute;left:{64 if big else 48}px;top:{96 if big else 44}px;display:flex;align-items:center;gap:20px">
  <div style="width:8px;height:{72 if big else 52}px;background:{t['acc']}"></div>
  <div style="font:500 {84 if big else 60}px 'Source Serif 4';color:{t['ink']};letter-spacing:-1px">trustline</div>
</div>
<div style="position:absolute;left:{92 if big else 76}px;top:{204 if big else 120}px;font:400 {30 if big else 21}px IBM Plex Sans;color:{t['muted']};width:{w-180}px">
  Spending limits for an AI agent, enforced by a smart contract on Concordium testnet.</div>
<div style="position:absolute;left:{64 if big else 48}px;bottom:{96 if big else 36}px;display:flex">{cells}</div>
<div style="position:absolute;right:{64 if big else 48}px;bottom:{40 if big else 16}px;font:400 {16 if big else 12}px IBM Plex Mono;color:{t['muted']}">contract &lt;13262,0&gt; · badge token 1774</div>
</body></html>"""

with sync_playwright() as pw:
    b = pw.chromium.launch()
    for name, t in THEMES.items():
        pg = b.new_page(viewport={"width": 1280, "height": 300})
        pg.set_content(page(t, 1280, 300, False)); pg.wait_for_timeout(1200)
        pg.screenshot(path=str(ROOT / f"docs/assets/banner-{name}.png"))
    pg = b.new_page(viewport={"width": 1280, "height": 640})
    pg.set_content(page(THEMES["light"], 1280, 640, True)); pg.wait_for_timeout(1200)
    pg.screenshot(path=str(ROOT / "docs/assets/social-preview.png"))
    b.close()
print("ok", paid, refused)
