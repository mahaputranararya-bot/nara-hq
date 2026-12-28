import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import math
c = Check(__file__); x = sp.symbols("x", real=True)
d = lambda v: [q - p for p, q in zip(v, v[1:])]
v = lambda f: [f(i) for i in range(-4, 5)]
c.true("Graph 1 (x + 1) is linear", len(set(d(v(lambda t: t + 1)))) == 1, "all jumps are the same")
c.eq("Graph 2 (x² − 3) is quadratic, lowest point (0, −3)", (2, 0, -3), (d(d(v(lambda t: t*t - 3)))[0], min(range(-4, 5), key=lambda t: t*t - 3), min(v(lambda t: t*t - 3))), "second jumps are always 2, search for the lowest value")
c.eq("Graph 3 (|x| − 2) has a sharp corner at (0, −2): slope −1, then +1", (-1, 1, -2), (d(v(lambda t: abs(t) - 2))[0], d(v(lambda t: abs(t) - 2))[-1], abs(0) - 2), "jumps left and right of 0")
c.true("Graph 4 (2^x) grows faster and faster", all(b == 2 * a for a, b in zip(v(lambda t: F(2) ** t), v(lambda t: F(2) ** t)[1:])), "every step multiplies by 2")
c.true("Graph 5 (3 sin x) repeats after 2π", all(abs(3*math.sin(t/10) - 3*math.sin(t/10 + 2*math.pi)) < 1e-9 for t in range(-100, 101)), "201 points compared")
c.eq("Graph 5: tops at −3π/2 and π/2 with height 3", (3, 3), (3*math.sin(-1.5*math.pi), 3*math.sin(math.pi/2)), "put in the numbers", tol=1e-9)
c.true("Graph 6 (4/x): 2 parts that never meet, never touch the axes", sp.solveset(4/x, x, sp.S.Reals) == sp.EmptySet and sp.limit(4/x, x, 0, "+") == sp.oo and sp.limit(4/x, x, 0, "-") == -sp.oo, "no zeros, and the limits at 0 are +∞ and −∞")
c.true("Bonus is a logarithm: f(a·b) = f(a) + f(b), f(1) = 0", all(abs(math.log2(a*b) - math.log2(a) - math.log2(b)) < 1e-9 for a in range(1, 30) for b in range(1, 30)) and math.log2(1) == 0, "841 pairs tested")
c.done()
