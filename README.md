# Puntu kritikoaren inguruan · Around the critical point

Going from liquid to gas around the critical point, for the Thermodynamics course: a colour stripe, a chain of
pigeons from Bilbao to New York, and Aitor's frog (as told: road A walked slowly, with the entropy produced in
N steps; and changed so that it fits: water in a sealed pot driven around its real critical point, IAPWS-95).
Sources on the boiling-frog story at the end of section 3. English and Basque (add `#eu` to the address).
All mathematics in LaTeX (MathJax, SVG output).

Live: https://jmigartua.github.io/puntu-kritikoa/

- `src/page.html` — the page source (text in EN and EU, widgets).
- `tools/water.py` — water along both roads with IAPWS-95 (`pip install iapws`), writes `data/water.json`.
- `tools/build.py` — `src/page.html` + `data/water.json` → `index.html`.
