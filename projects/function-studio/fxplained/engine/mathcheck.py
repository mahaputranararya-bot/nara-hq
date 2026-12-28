"""f(x)plained math check: every number shown in a video is worked out again a second, different way.

    from mathcheck import Check
    c = Check(__file__)
    c.eq("f(1) for f(x) = 2x + 3", shown=5, second=..., how="how the second way works")
    c.true("the line never crosses zero", condition, how="...")
    c.done()
"""
import json, os, sys
from fractions import Fraction as F
import sympy as sp

class Check:
    def __init__(self, file):
        self.dir = os.path.dirname(os.path.abspath(file)); self.rows = []; self.ok = True
    def _add(self, claim, shown, second, how, ok):
        self.ok &= bool(ok); self.rows.append((claim, str(shown), str(second), how, bool(ok)))
        if not ok: print("MATH MISMATCH:", claim, "| shown", shown, "| second way", second)
    def eq(self, claim, shown, second, how, tol=0):
        if isinstance(shown, (set, frozenset)) or isinstance(second, (set, frozenset)):
            a, b = {sp.nsimplify(q) for q in shown}, {sp.nsimplify(q) for q in second}; ok = a == b; shown, second = sorted(a), sorted(b)
        elif isinstance(shown, (tuple, list)):
            ok = len(shown) == len(second) and all(abs(float(a) - float(b)) <= max(tol, 1e-9 * max(1, abs(float(b)))) for a, b in zip(shown, second))
        else:
            ok = abs(float(shown) - float(second)) <= max(tol, 1e-9 * max(1, abs(float(second))))
        self._add(claim, shown, second, how + (f" (shown rounded, tolerance {tol})" if tol else ""), ok)
    def true(self, claim, cond, how): self._add(claim, "true", bool(cond), how, bool(cond))
    def same(self, claim, a, b, how):
        """Two formulas are the same."""
        d = sp.simplify(sp.sympify(a) - sp.sympify(b)); self._add(claim, a, b, how, d == 0)
    def done(self):
        n = len(self.rows); p = sum(r[4] for r in self.rows)
        clean = lambda s: s.replace("|", "\\|")
        with open(os.path.join(self.dir, "math_check.md"), "w") as f:
            f.write(f"# Math check: {p}/{n} passed\n\nEvery example in the video, solved again a second way.\n\n| Claim in the video | Shown | Second way gives | How the second way works | Result |\n|---|---|---|---|---|\n")
            for r in self.rows: f.write("| " + " | ".join(clean(q) for q in r[:4]) + f" | {'✅' if r[4] else '❌'} |\n")
        with open(os.path.join(self.dir, "math_check.json"), "w") as f: json.dump({"passed": p, "total": n}, f)
        print(f"math check: {p}/{n} passed"); sys.exit(0 if self.ok and n else 1)
