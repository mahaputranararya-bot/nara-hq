import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); a, b, k, n = sp.symbols("a b c n")
d = lambda v: [q - p for p, q in zip(v, v[1:])]
S = [n_ * n_ for n_ in range(1, 6)]
c.eq("Square numbers 1, 4, 9, 16, 25", [1, 4, 9, 16, 25], [sum(2*i + 1 for i in range(m)) for m in range(1, 6)], "add the odd numbers 1 + 3 + 5 + …")
c.eq("Jumps 3, 5, 7, 9", [3, 5, 7, 9], d(S), "subtract neighbours")
c.eq("Second jumps 2, 2, 2", [2, 2, 2], d(d(S)), "subtract again")
c.eq("Corner tiles 3, 5, 7", [3, 5, 7], [len({(x, y) for x in range(m) for y in range(m)} - {(x, y) for x in range(m-1) for y in range(m-1)}) for m in (2, 3, 4)], "count the new tiles on a grid")
T = [3 * m * m for m in range(1, 6)]
c.eq("3x²: 3, 12, 27, 48, 75 with second jumps 6, 6, 6", [3, 12, 27, 48, 75, 6, 6, 6], T + d(d(T)), "subtract twice")
f = lambda t: a*t**2 + b*t + k
c.same("Every quadratic: second jump = 2a", f(n+2) - 2*f(n+1) + f(n), 2*a, "computer algebra")
c.eq("2, 5, 8, 11: same first jumps", [3, 3, 3], d([2, 5, 8, 11]), "subtract neighbours")
c.eq("The next square number is 36", 36, 25 + 9 + 2, "last number + last jump + 2")
c.done()
