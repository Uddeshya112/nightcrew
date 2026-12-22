"""Retakes the screens shown on the landing page and in the README. Needs Playwright, Pillow and a running site.
Usage: python scripts/screens.py http://127.0.0.1:3000"""
import io, os, sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

base, root = sys.argv[1], Path(__file__).resolve().parent.parent
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME_PATH"), args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 1360, "height": 850}, device_scale_factor=1.5)
    for name, path in {"board": "", "channel": "/channel", "research": "/research", "memory": "/memory"}.items():
        page.goto(f"{base}/demo{path}", wait_until="networkidle")
        page.add_style_tag(content=".askbar, .stage > .notice { display: none !important }")
        page.wait_for_timeout(400)
        shot = Image.open(io.BytesIO(page.screenshot())).convert("RGB")
        shot.save(root / f"apps/web/public/tour/{name}.webp", quality=84, method=6)
    page.goto(base, wait_until="networkidle")
    page.wait_for_timeout(5000)
    Image.open(io.BytesIO(page.screenshot())).convert("RGB").save(root / "docs/images/home.png")
    browser.close()
