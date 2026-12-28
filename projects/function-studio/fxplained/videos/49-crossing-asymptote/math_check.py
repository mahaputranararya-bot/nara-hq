import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import math
c = Check(__file__); x = sp.symbols("x", real=True); f = 6*x/(x**2 + 1)
c.eq("Values at 1, 10, 100: 3, 0.59, 0.06", (3, 0.59, 0.06), tuple(round(float(F(6*v, v*v + 1)), 2) for v in (1, 10, 100)), "exact fractions")
c.eq("Far away it goes to 0", (0, 0), (sp.limit(f, x, sp.oo), sp.limit(f, x, -sp.oo)), "limits")
c.eq("It crosses y = 0 only at x = 0", [0], sp.solve(sp.Eq(f, 0), x), "solve f(x) = 0")
c.true("It really goes through (minus on the left, plus on the right)", f.subs(x, F(-1, 100)) < 0 < f.subs(x, F(1, 100)), "sign on both sides")
def sin(t): # power series
    t = math.fmod(t, 2*math.pi); s = 0; p = t
    for k in range(25): s += p; p *= -t*t/((2*k+2)*(2*k+3))
    return s
v = [sin(i/100) for i in range(1, 3001)]
c.eq("sin x ÷ x crosses 0 nine times up to x = 30", 9, sum(a*b < 0 for a, b in zip(v, v[1:])), "count the sign changes in 3,000 steps")
c.true("sin x ÷ x gets close to 0", all(abs(sin(t)/t) <= 1/t + 1e-12 for t in range(1, 2000)), "it stays between −1/x and 1/x")
c.true("1 ÷ 0 does not exist", not any(F(0) * n == 1 for n in range(-1000, 1001)), "no number times 0 gives 1")
c.done()
