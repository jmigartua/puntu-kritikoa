"""Inline the lab kit into a page, so every page stays one self-contained HTML file
(GitHub Pages and the claude.ai artifact viewer both accept it).

In the page source put
    <!--LAB:head-->   where the fonts, palette + kit CSS and the MathJax set-up go (top of the page)
    <!--LAB:js-->     where lab.js goes (before the page's own script)
and call  inline(source, palette="indigo")  or run
    python3 tools/labkit.py page.src.html out.html indigo
"""
import sys
from pathlib import Path

KIT = Path(__file__).resolve().parents[1] / "kit"

FONTS = ('<link rel="preconnect" href="https://fonts.googleapis.com">\n'
         '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
         '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Crimson+Pro:ital,wght@0,400;0,600;1,400'
         '&family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans+Condensed:wght@400;500;600&display=swap">\n')

MATHJAX = r"""<script>
window.MathJax = {
  tex: { inlineMath: [['\\(', '\\)']], macros: { degC: '{\\,{}^{\\circ}\\mathrm{C}}', un: ['{\\,\\mathrm{#1}}', 1] } },
  svg: { fontCache: 'none' },
  options: { enableMenu: false },
  startup: { typeset: false, ready() { MathJax.startup.defaultReady(); MathJax.startup.promise.then(() => { window.__texReady = true; if (window.__labTexReady) window.__labTexReady(); }); } },
};
</script>
<script src="https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-svg.js" async></script>
"""


def head(palette: str) -> str:
    pal = (KIT / "palettes" / f"{palette}.css").read_text()
    css = (KIT / "lab.css").read_text()
    return FONTS + "<style>\n" + pal + "\n" + css + "</style>\n" + MATHJAX


def js() -> str:
    return "<script>\n" + (KIT / "lab.js").read_text() + "</script>\n"


def inline(source: str, palette: str) -> str:
    for mark in ("<!--LAB:head-->", "<!--LAB:js-->"):
        if source.count(mark) != 1:
            raise SystemExit(f"labkit: the page must contain {mark} exactly once")
    return source.replace("<!--LAB:head-->", head(palette)).replace("<!--LAB:js-->", js())


if __name__ == "__main__":
    src, out, pal = sys.argv[1], sys.argv[2], sys.argv[3]
    Path(out).write_text(inline(Path(src).read_text(), pal))
    print("wrote", out)
