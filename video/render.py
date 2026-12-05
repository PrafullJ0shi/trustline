"""Captioned walkthrough MP4 from slides (trustline palette).
usage: render.py spec.json out.mp4
Each slide: title, body, cmd, output, image, mono_size, max_h, and captions: [[text, seconds], ...]
(one frame per caption; a slide without captions uses "seconds").
"""
import base64, html, json, subprocess, sys, tempfile
from playwright.sync_api import sync_playwright

spec = json.load(open(sys.argv[1])); out = sys.argv[2]
ACC, PAPER, INK, MUTED, LINE = "#1F4E8C", "#F6F4EE", "#1A1C1E", "#5B6066", "#D5D2C8"
FONTS = "https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;600&family=Source+Serif+4:opsz,wght@8..60,500&display=swap"
tpl = """<html><head><link href="{fonts}" rel="stylesheet"></head>
<body style="margin:0;width:1920px;height:1080px;background:{paper};color:{ink};font-family:'IBM Plex Sans';position:relative;overflow:hidden">
<div style="position:absolute;left:120px;top:64px;font-size:22px;letter-spacing:.14em;text-transform:uppercase;color:{muted}">trustline · {idx}</div>
<div style="position:absolute;left:120px;top:104px;width:8px;height:64px;background:{acc}"></div>
<div style="position:absolute;left:152px;top:96px;font-family:'Source Serif 4';font-size:64px;font-weight:500">{title}</div>
<div style="position:absolute;left:152px;top:196px;width:1620px;font-size:{bsz}px;line-height:1.45;color:#33373B">{body}</div>
{extra}
<div style="position:absolute;left:0;right:0;bottom:96px;text-align:center">{cap}</div>
<div style="position:absolute;left:120px;right:120px;bottom:48px;border-top:1px solid {line};padding-top:12px;font-size:20px;color:{muted}">{foot}</div>
<div style="position:absolute;left:120px;bottom:48px;height:3px;width:{prog}px;background:{acc}"></div>
</body></html>"""
slides = spec["slides"]
with tempfile.TemporaryDirectory() as td, sync_playwright() as pw:
    b = pw.chromium.launch(); pg = b.new_page(viewport={"width": 1920, "height": 1080})
    lst = []
    total = sum(sum(c[1] for c in s["captions"]) if s.get("captions") else s.get("seconds", 6) for s in slides)
    t = 0
    for i, s in enumerate(slides):
        extra = ""
        top = 196 + (80 if s.get("body") else 0) + (48 if s.get("body") and len(s["body"]) > 95 else 0)
        if s.get("cmd") or s.get("output"):
            term = f"<div style='color:{ACC}'>$ {html.escape(s['cmd'])}</div>" if s.get("cmd") else ""
            if s.get("output"):
                term += f"<pre style='margin:12px 0 0;font:inherit;white-space:pre-wrap'>{html.escape(s['output'])}</pre>"
            extra += (f"<div style='position:absolute;left:152px;top:{top}px;width:1560px;padding:28px 36px;border:1px solid {LINE};"
                      f"font-family:\"IBM Plex Mono\";font-size:{s.get('mono_size', 26)}px;line-height:1.4;background:#ECEAE3'>{term}</div>")
        if s.get("image"):
            data = base64.b64encode(open(s["image"], "rb").read()).decode()
            mh = s.get("max_h", 1080 - top - 230)
            extra += f"<img src='data:image/png;base64,{data}' style='position:absolute;left:152px;top:{top}px;max-width:1616px;max-height:{mh}px;border:1px solid {LINE}'>"
        caps = s.get("captions") or [["", s.get("seconds", 6)]]
        for k, (text, sec) in enumerate(caps):
            cap = (f"<span style='display:inline-block;max-width:1500px;background:{INK};color:{PAPER};font-size:34px;line-height:1.35;"
                   f"padding:12px 24px'>{html.escape(text)}</span>") if text else ""
            pg.set_content(tpl.format(fonts=FONTS, paper=PAPER, ink=INK, muted=MUTED, acc=ACC, line=LINE,
                                      idx=f"{i + 1:02d} / {len(slides):02d}", title=html.escape(s.get("title", "")),
                                      body=s.get("body", ""), bsz=s.get("body_size", 32), extra=extra, cap=cap, foot=html.escape(spec.get("foot", "")),
                                      prog=int(1680 * (t + sec) / total)))
            pg.wait_for_timeout(900 if (i == 0 and k == 0) else 150)
            p = f"{td}/s{i:02d}_{k}.png"; pg.screenshot(path=p); lst.append((p, sec)); t += sec
    b.close()
    with open(f"{td}/list.txt", "w") as f:
        for p, d in lst:
            f.write(f"file '{p}'\nduration {d}\n")
        f.write(f"file '{lst[-1][0]}'\n")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", f"{td}/list.txt",
                    "-vf", "fps=30,format=yuv420p", "-c:v", "libx264", "-crf", "20", "-movflags", "+faststart", out], check=True)
    pg = None
print("ok", out, total, "s")
