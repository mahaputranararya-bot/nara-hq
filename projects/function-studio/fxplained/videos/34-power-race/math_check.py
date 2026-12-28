import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__)
A = lambda x: x * x; B = lambda x: 2.0 ** x
def root(lo, hi):  # halve the interval until the crossing is found
    for _ in range(80):
        m = (lo + hi) / 2
        if (A(lo) > B(lo)) == (A(m) > B(m)): lo = m
        else: hi = m
    return hi
c.eq("At −2: x² = 4 and 2ˣ = 1/4", (4, F(1, 4)), ((-2) * (-2), F(1) / 2 / 2), "arithmetic")
c.eq("First crossing near −0.77", -0.77, root(-2, 0), "halving search", tol=0.005)
c.eq("Second crossing at 2 (both 4)", 2, root(1.1, 3.1), "halving search", tol=1e-9)
c.eq("Third crossing at 4 (both 16)", 4, root(3.1, 5.3), "halving search", tol=1e-9)
s = [A(i / 100) > B(i / 100) for i in range(-300, 3001) if i not in (200, 400)]
c.eq("The lead changes exactly 3 times", 3, sum(s[i] != s[i + 1] for i in range(len(s) - 1)), "walk from −3 to 30 in steps of 0.01")
d = 1
for _ in range(10): d += d
c.eq("At 10: 100 against 1,024", (100, 1024), (sum([10] * 10), d), "add 10 tens; double 10 times")
for _ in range(10): d += d
c.eq("At 20: 400 against 1,048,576", (400, 1048576), (sum([20] * 20), d), "add 20 twenties; double 20 times")
c.eq("x² grows by 11, 13, 15 from 5 to 8", [11, 13, 15], [(k + 1)**2 - k**2 for k in (5, 6, 7)], "subtract neighbours")
c.eq("At 3: 9 against 8", (9, 8), (3 + 3 + 3, 2 * 2 * 2), "arithmetic")
c.done()
