"""Water along road A (open pot, 1 bar) and road B (around the critical point), IAPWS-95.
Writes data/water.json, read by tools/build.py. Run: work/venv/bin/python tools/water.py"""
import json, math
from pathlib import Path
from iapws import IAPWS95
from iapws._iapws import Tc, Pc, rhoc

K = 273.15
N = 40  # intervals per leg


def rho(T, P):
    return IAPWS95(T=T + K, P=P).rho


sat_l, sat_v = IAPWS95(P=0.1, x=0), IAPWS95(P=0.1, x=1)
Tsat = sat_l.T - K

# road A at 0.1 MPa: liquid 20 C -> Tsat, then vapour Tsat -> 120 C
A = [[20 + (Tsat - 20) * i / N, 0.1] for i in range(N)] + [[Tsat - 1e-6, 0.1]]
A += [[Tsat + 1e-6 + (120 - Tsat - 1e-6) * i / N, 0.1] for i in range(N + 1)]
A = [[T, P, rho(T, P)] for T, P in A]

# road B: compress at 20 C to 25 MPa, heat to 400 C, expand to 0.1 MPa, cool to 120 C
B = []
for kind, fixed, a, b in [("P", 20, 0.1, 25.0), ("T", 25.0, 20, 400), ("P", 400, 25.0, 0.1), ("T", 0.1, 400, 120)]:
    for i in range(N + 1):
        if kind == "P":
            T, P = fixed, math.exp(math.log(a) + (math.log(b) - math.log(a)) * i / N)
        else:
            T, P = a + (b - a) * i / N, fixed
        B.append([T, P, rho(T, P)])

# road B never meets the coexistence curve: legs 2-3 lie above Pc or Tc, legs 1 and 4 in one phase
assert all(P > Pc for T, P, _ in B[N + 1:2 * N + 2]) and all(T > Tc - K for T, P, _ in B[2 * N + 2:3 * N + 3])
assert abs(B[0][2] - A[0][2]) < 1e-6 and abs(B[-1][2] - A[-1][2]) < 1e-6, "both roads must share their end states"

# steepest density drop on the 25 MPa isobar (quoted in the page)
steep = max(((rho(T, 25.0) - rho(T + 0.02, 25.0)) / 0.02, T) for T in [370 + 30 * i / 3000 for i in range(3001)])

sat_curve = [[5 + (Tc - K - 5) * i / 60, IAPWS95(T=5 + (Tc - K - 5) * i / 60 + K, x=0).P] for i in range(60)]
sat_curve.append([Tc - K, Pc])

r = lambda L: [[round(T, 3), round(P, 5), round(d, 4)] for T, P, d in L]
out = {"A": r(A), "B": r(B), "sat": [round(Tsat, 3), round(sat_l.rho, 2), round(sat_v.rho, 4)],
       "crit": [round(Tc - K, 3), Pc, rhoc], "satcurve": [[round(T, 3), round(P, 5)] for T, P in sat_curve],
       "steep": [round(steep[1], 1), round(steep[0], 1)], "latent_kJkg": round(sat_v.h - sat_l.h, 1)}
Path(__file__).resolve().parents[1].joinpath("data/water.json").write_text(json.dumps(out, separators=(",", ":")))
print("Tc %.3f C, Pc %.3f MPa; Tsat(1 bar) %.2f C, rho_l %.1f, rho_v %.3f; steepest at 250 bar: %.1f C, %.1f kg/m3/K"
      % (Tc - K, Pc, Tsat, sat_l.rho, sat_v.rho, steep[1], steep[0]))
print("A ends", A[0], A[-1]); print("B ends", B[0], B[-1])
