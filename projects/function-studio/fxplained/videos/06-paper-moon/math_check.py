import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__)
def fold(n):  # thickness in mm, doubling one fold at a time with exact fractions
    t = F(1, 10)
    for _ in range(n): t += t
    return t
c.eq("0, 1, 2, 3 folds in mm", [0.1, 0.2, 0.4, 0.8], [float(fold(i)) for i in range(4)], "add the thickness to itself, fold by fold")
c.eq("10 folds is about 10 cm", 10, float(fold(10) / 10), "fold by fold, then mm → cm", tol=0.3)
c.eq("20 folds is about 105 m", 105, float(fold(20) / 1000), "fold by fold, then mm → m", tol=0.5)
c.eq("30 folds is about 107 km", 107, float(fold(30) / 10**6), "fold by fold, then mm → km", tol=0.5)
c.eq("42 folds is about 440,000 km", 440000, float(fold(42) / 10**6), "fold by fold, then mm → km", tol=500)
c.true("42 folds pass the Moon, 41 do not", fold(41) / 10**6 < 384400 < fold(42) / 10**6, "average distance to the Moon: 384,400 km")
c.eq("7 folds make 128 layers", 128, len([0] * 2 * 2 * 2 * 2 * 2 * 2 * 2), "count the layers after 7 doublings")
c.true("105 m is about 30 floors", 28 <= 105 / 3.5 <= 32, "one floor is about 3.5 m")
c.done()
