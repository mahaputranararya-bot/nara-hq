import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); x, y = sp.symbols("x y")
c.eq("f(1) = 5", 5, 1 + 1 + 3, "arithmetic")
c.eq("Undo: (5 − 3) ÷ 2 = 1", 1, next(v for v in range(-50, 51) if v + v + 3 == 5), "search for the input that gives 5")
c.same("The inverse of 2x + 3 is (x − 3)/2", (x - 3) / 2, sp.solve(sp.Eq(x, 2*y + 3), y)[0], "swap x and y, then solve")
V = [F(i, 4) for i in range(-40, 41)]
c.true("Undo works for every number tested", all((2*v + 3 - 3) / 2 == v for v in V), "81 numbers, there and back")
def mirror(px, py):  # reflect in y = x with vectors: p − 2 (p·n) n, n = (1, −1)/√2
    d = F(px - py); return (px - d, py + d)
c.eq("(1, 5) mirrored in y = x is (5, 1)", (5, 1), mirror(1, 5), "vector reflection")
c.true("The whole line lands on its twin", all((lambda q: q[1] == (q[0] - 3) / 2)(mirror(v, 2*v + 3)) for v in V), "81 points reflected")
c.eq("x² = 9 has two inputs", [-3, 3], [v for v in range(-100, 101) if v * v == 9], "test 201 whole numbers")
c.done()
