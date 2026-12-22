"""Retakes the pictures in the README, the link preview and the app icons. Needs Playwright, Pillow and a running site.
Usage: python scripts/screens.py http://127.0.0.1:3000"""

import io
import os
import sys
from pathlib import Path

from PIL import Image
from playwright.sync_api import sync_playwright

base, root = sys.argv[1], Path(__file__).resolve().parent.parent
hide = ".live, .stage > .notice { display: none !important }"
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME_PATH"))

    def take(path: str, out: str, width: int, height: int) -> None:
        page = browser.new_page(viewport={"width": width, "height": height})
        page.goto(f"{base}{path}", wait_until="networkidle")
        page.add_style_tag(content=hide)
        page.wait_for_timeout(700)
        Image.open(io.BytesIO(page.screenshot())).convert("RGB").save(root / out)
        page.close()

    take("/", "docs/images/home.png", 1360, 850)
    take("/demo", "docs/images/desk.png", 1360, 850)
    take("/demo/brain", "docs/images/brain.png", 1360, 850)
    take("/demo/videos/6", "docs/images/video.png", 1360, 850)
    take("/", "apps/web/src/app/opengraph-image.png", 1200, 630)

    svg = (root / "apps/web/src/app/icon.svg").read_text()
    for size, out in [(192, "public/icon-192.png"), (512, "public/icon-512.png"), (180, "src/app/apple-icon.png")]:
        page = browser.new_page(viewport={"width": size, "height": size})
        page.set_content(f"<style>body{{margin:0;background:#1f2023}}svg{{display:block;width:{size}px;height:{size}px}}</style>{svg}")
        page.screenshot(path=str(root / "apps/web" / out))
        page.close()
    browser.close()
