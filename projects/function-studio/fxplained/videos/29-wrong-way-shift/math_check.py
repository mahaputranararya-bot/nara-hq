import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); x = sp.symbols("x", real=True); V = [F(i, 10) for i in range(-60, 61)]
c.eq("Lowest point of x² is at 0", 0, min(V, key=lambda v: v * v), "tried 121 values")
c.eq("Lowest point of (x − 3)² is at 3", 3, min(V, key=lambda v: v * v - 6 * v + 9), "tried 121 values in x² − 6x + 9")
c.eq("Lowest point of (x + 3)² is at −3", -3, min(V, key=lambda v: v * v + 6 * v + 9), "tried 121 values in x² + 6x + 9")
c.eq("Old: 2 gives 4. New: 5 gives 4", (4, 4), (2 + 2, 25 - 30 + 9), "arithmetic with x² − 6x + 9")
c.true("The new graph does the same thing 3 later, everywhere", all((v + 3)**2 - 6 * (v + 3) + 9 == v * v for v in V), "compared 121 pairs")
c.eq("x² − 3 has its lowest point at −3", -3, min(v * v - 3 for v in V), "tried 121 values")
c.done()
