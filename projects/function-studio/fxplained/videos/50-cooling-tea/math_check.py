import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import math
c = Check(__file__)
# second way: no powers. Every tiny time step the tea loses a fixed share of the gap (Newton's law of cooling).
dt = 1e-3; share = math.log(2) / 15 * dt; g = 64.0; rec = {0: g}
for i in range(1, 60001):
    g -= share * (g - share * g / 2)
    if i % 1000 == 0: rec[i // 1000] = g
c.eq("Gap at 0, 15, 30, 45, 60 min: 64, 32, 16, 8, 4", (64, 32, 16, 8, 4), tuple(rec[m] for m in (0, 15, 30, 45, 60)), "60,000 small cooling steps", tol=0.01)
c.eq("First 5 minutes: 13 degrees lost", 13, rec[0] - rec[5], "small cooling steps", tol=0.5)
c.eq("Last 5 minutes of the hour: 1 degree lost", 1, rec[55] - rec[60], "small cooling steps", tol=0.1)
c.eq("Tea at 0, 5, 15, 30 min: 90, 77, 58, 42", (90, 77, 58, 42), tuple(26 + rec[m] for m in (0, 5, 15, 30)), "room 26 plus the gap", tol=0.5)
c.eq("90 − 26 = 64", 64, 90 - 26, "subtract")
c.true("The tea never goes below the room", all(v > 0 for v in rec.values()), "the gap stays above 0")
c.true("Every 5 minutes lose less than the 5 before", all(rec[m] - rec[m+5] > rec[m+5] - rec[m+10] for m in range(0, 51, 5)), "11 comparisons")
c.done()
