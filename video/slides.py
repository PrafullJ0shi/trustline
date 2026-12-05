"""Short slide deck (PDF, 16:9) from the same facts as the video.
usage: python video/slides.py out.pdf
"""
import base64, json, pathlib, sys
from playwright.sync_api import sync_playwright

R = pathlib.Path(__file__).resolve().parent.parent
FR = pathlib.Path("/workspace/contests/videos/trustline-frames")
run = json.loads((R / "docs/data/run-v1.json").read_text())
img = lambda p: "data:image/png;base64," + base64.b64encode(pathlib.Path(p).read_bytes()).decode()
FONTS = ("https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;600"
         "&family=Source+Serif+4:opsz,wght@8..60,500&display=swap")
slides = [
    ("trustline", "<p class=big>Spending limits for an AI agent, enforced by a smart contract on Concordium testnet.</p>"
     "<p class=m>Prafull Joshi · Concordium Trusted Agents Hackathon (Encode Club) · github.com/PrafullJ0shi/trustline</p>"),
    ("Problem", "<ul><li>Agents pay for APIs, data and bookings on their owner's behalf.</li>"
     "<li>A limit inside the agent is only as strong as the agent: a bad prompt or a bug gets around it.</li>"
     "<li>A service selling to an agent cannot see who stands behind it or what it may spend.</li></ul>"),
    ("How it works", f"<img src='{img(R / 'docs/assets/architecture.png')}' style='max-height:760px'>"),
    ("The policy", "<table><tr><th>Rule, in order</th><th>Testnet value</th><th>Refusal</th></tr>"
     "<tr><td>Caller is the agent account</td><td>one account</td><td>-2 NotAgent</td></tr>"
     "<tr><td>Not paused by the owner</td><td>running</td><td>-3 Paused</td></tr>"
     "<tr><td>Not expired</td><td>2027-01-31 UTC</td><td>-4 Expired</td></tr>"
     "<tr><td>Recipient allowlisted</td><td>1 vendor</td><td>-5 RecipientNotAllowed</td></tr>"
     "<tr><td>Per-payment cap</td><td>5 CCD</td><td>-6 OverPaymentCap</td></tr>"
     "<tr><td>Daily cap (UTC day)</td><td>8 CCD</td><td>-7 OverDailyCap</td></tr></table>"),
    ("Result: preregistered run", f"<img src='{img(FR / 'attempts-big.png')}' style='max-height:640px'>"
     f"<p class=m>3 paid · 7 refused on chain · prediction matched chain {run['pass']['predictions']} · contract 20 → 14 CCD · preregistration SHA-256 d5b2e5d9…fc48</p>"),
    ("Concordium parts used", "<ul><li><b>Smart contract</b> trustline_policy &lt;13262,0&gt; (Rust, concordium-std)</li>"
     "<li><b>Concordium ID</b>: accounts opened from an identity provider identity</li>"
     "<li><b>Agent Registry</b> CIS-8004 &lt;12802,0&gt;, token 1774, metadata key trustlinePolicy</li>"
     "<li><b>Agent Card + Verified by Concordium badge</b> via the hosted Agent Registry MCP service; badge check valid</li></ul>"),
    ("Path to mainnet", "<ol><li>Verifiable build, external review (253-line contract, owner is the only admin)</li>"
     "<li>Mainnet deploy, mainnet Agent Registry &lt;10082,0&gt;</li><li>Stablecoin limits (CIS-2 wrapper or sponsored approvals)</li>"
     "<li>x402: the agent pays sellers through the policy contract, fees sponsored</li></ol>"
     "<p class=m>Shadow/untested today: x402, stablecoins, ZK proofs about the owner, UTC day rollover on chain.</p>"),
    ("Links", "<p class=big>github.com/PrafullJ0shi/trustline<br>prafullj0shi.github.io/trustline</p>"
     "<p class=m>Contract &lt;13262,0&gt; on testnet.ccdscan.io · badge JyP9YNvJ2ZBoVtrc28XGZ · built with AI-assisted coding</p>"),
]
css = """@page{size:1920px 1080px;margin:0}body{margin:0;font-family:'IBM Plex Sans';color:#1A1C1E}
.s{width:1920px;height:1080px;background:#F6F4EE;position:relative;page-break-after:always;overflow:hidden}
.k{position:absolute;left:120px;top:64px;font-size:22px;letter-spacing:.14em;text-transform:uppercase;color:#5B6066}
.bar{position:absolute;left:120px;top:104px;width:8px;height:64px;background:#1F4E8C}
h1{position:absolute;left:152px;top:96px;margin:0;font:500 64px 'Source Serif 4'}
.c{position:absolute;left:152px;top:220px;width:1620px;font-size:36px;line-height:1.45}
.c img{border:1px solid #D5D2C8;max-width:1616px;display:block}
.big{font-size:48px;line-height:1.3;margin:24px 0}.m{font:400 24px 'IBM Plex Mono';color:#5B6066;margin-top:24px}
li{margin:12px 0}table{border-collapse:collapse;font-size:30px}th{text-align:left;font-size:18px;letter-spacing:.08em;text-transform:uppercase;color:#5B6066;border-bottom:1px solid #1A1C1E;padding:10px 48px 10px 0}
td{border-bottom:1px solid #D5D2C8;padding:12px 48px 12px 0}td:nth-child(n+2){font-family:'IBM Plex Mono';font-size:26px}
.f{position:absolute;left:120px;right:120px;bottom:48px;border-top:1px solid #D5D2C8;padding-top:12px;font-size:20px;color:#5B6066}"""
body = "".join(f"<div class=s><div class=k>trustline · {i+1:02d} / {len(slides):02d}</div><div class=bar></div><h1>{t}</h1>"
               f"<div class=c>{c}</div><div class=f>Concordium testnet only · no real funds</div></div>" for i, (t, c) in enumerate(slides))
with sync_playwright() as pw:
    b = pw.chromium.launch(); pg = b.new_page()
    pg.set_content(f"<html><head><link href='{FONTS}' rel=stylesheet><style>{css}</style></head><body>{body}</body></html>")
    pg.wait_for_timeout(1500)
    pg.pdf(path=sys.argv[1], width="1920px", height="1080px", print_background=True)
    b.close()
print("ok", sys.argv[1], len(slides), "slides")
