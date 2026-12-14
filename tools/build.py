"""Build the page: src/page.html + data/water.json -> index.html (GitHub Pages, full document)
and work/artifact.html (the same page without the document skeleton, for claude.ai)."""
from pathlib import Path

root = Path(__file__).resolve().parents[1]
page = (root / "src/page.html").read_text()
water = (root / "data/water.json").read_text().strip()
assert page.count("__WATER__") == 1
page = page.replace("__WATER__", water)
head, body = page.split('<div class="wrap">', 1)
doc = ('<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n'
       '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
       + head + '</head>\n<body>\n<div class="wrap">' + body + '\n</body>\n</html>\n')
(root / "index.html").write_text(doc)
(root / "work").mkdir(exist_ok=True)
(root / "work/artifact.html").write_text(page)
print("index.html", len(doc), "bytes")
