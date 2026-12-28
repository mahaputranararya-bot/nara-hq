import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); x = sp.symbols("x", real=True)
def mul3(a):  # add a to itself instead of multiplying
    add = lambda p, q: sum([p] * abs(q)) * (1 if q > 0 else -1)
    return add(add(a, a), a)
c.eq("2 · 2 · 2 = 8", 8, mul3(2), "repeated adding")
c.eq("(−2)(−2)(−2) = −8", -8, mul3(-2), "repeated adding, keeping the sign")
c.eq("(−2)² = 4", 4, sum([-2] * -(-2)) * -1, "repeated adding, keeping the sign")
rot = lambda p: (-p[0], -p[1])
c.true("Half a turn puts the graph on itself", all(rot((a, a**3))[1] == rot((a, a**3))[0]**3 for a in [F(i, 4) for i in range(-12, 13)]), "turned 25 points by 180° and tested each one")
c.same("f(−x) = −f(x)", (-x)**3, -x**3, "computer algebra")
c.true("Falls forever left, rises forever right", sp.limit(x**3, x, -sp.oo) == -sp.oo and sp.limit(x**3, x, sp.oo) == sp.oo, "limits at both ends")
c.done()
