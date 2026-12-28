import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); x = sp.symbols("x", real=True)
def steps(v):  # walk one step at a time to zero and count
    n = 0
    while v != 0: v += 1 if v < 0 else -1; n += 1
    return n
for v in (-5, 5, -3, 3, -7, -2, -9): c.eq(f"|{v}| = {abs(v)}", abs(v), steps(v), "count the steps back to zero")
c.eq("|x| = 3 has two answers", {3, -3}, {v for v in range(-20, 21) if steps(v) == 3}, "test every whole number from −20 to 20")
P = sp.Piecewise((x, x >= 0), (-x, True))
c.true("The two rules give |x|", all(P.subs(x, v) == abs(v) for v in range(-10, 11)), "tested 21 numbers")
c.same("|x| is also √(x²)", sp.sqrt(x**2), sp.Abs(x), "computer algebra")
c.done()
