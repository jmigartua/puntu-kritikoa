"""Build the page: src/page.html + data/water.json + the lab kit (palette "indigo")
-> index.html (GitHub Pages, full document) and work/artifact.html (the same page without the
document skeleton, for claude.ai). The kit lives in ../20261214_lab_kit; a copy of what was
inlined is kept in vendor/lab-kit so the repo rebuilds without it."""
import shutil
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[1]
kit_repo = root.parent / "20261214_lab_kit"
vendor = root / "vendor" / "lab-kit"
if (kit_repo / "tools" / "labkit.py").exists():
    if vendor.exists():
        shutil.rmtree(vendor)
    shutil.copytree(kit_repo / "kit", vendor / "kit")
    shutil.copytree(kit_repo / "tools", vendor / "tools", ignore=shutil.ignore_patterns("__pycache__"))
sys.path.insert(0, str(vendor / "tools"))
import labkit  # noqa: E402  (the vendored copy, refreshed above when the kit repo is present)

page = (root / "src/page.html").read_text()
water = (root / "data/water.json").read_text().strip()
assert page.count("__WATER__") == 1
page = labkit.inline(page.replace("__WATER__", water), palette="indigo")
head, body = page.split('<div class="wrap', 1)
doc = ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
       '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
       + head + '</head>\n<body>\n<div class="wrap' + body + '\n</body>\n</html>\n')
(root / "index.html").write_text(doc)
(root / "work").mkdir(exist_ok=True)
(root / "work/artifact.html").write_text(page)
print("index.html", len(doc), "bytes")
