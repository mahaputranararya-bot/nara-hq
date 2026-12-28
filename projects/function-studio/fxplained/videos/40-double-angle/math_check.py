import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import math
c = Check(__file__)
# second way: no sine button, only triangles. 30°/60° come from half of an equilateral triangle with side 10.
c.eq("30°: height 5 m", 5, F(10, 2), "half of an equilateral triangle: the short side is half the ladder")
c.eq("60°: height about 8.7 m", 8.7, math.sqrt(10**2 - 5**2), "Pythagoras in the same triangle: √(100 − 25)", tol=0.05)
c.eq("90°: height 10 m", 10, 10 * math.sin(math.pi / 2), "sine in radians", tol=1e-9)
h = [0, 5, math.sqrt(75), 10]
c.eq("Steps are 5, 3.7 and 1.3 m", [5.0, 3.7, 1.3], [round(b - a, 1) for a, b in zip(h, h[1:])], "subtract neighbours")
def sine(t, n=12):  # power series
    s = 0; p = t
    for k in range(n): s += p; p *= -t * t / ((2*k + 2) * (2*k + 3))
    return s
c.eq("sin 60° = 0.87 but 2 · sin 30° = 1", (0.87, 1.0), (round(sine(math.pi / 3), 2), round(2 * sine(math.pi / 6), 9)), "power series")
c.true("The ladder is never higher than 10 m", max(10 * sine(math.radians(d)) for d in range(0, 181)) <= 10 + 1e-9, "tested 0° to 180°")
c.true("Doubling works for lines through zero", all(3 * (2 * x) == 2 * (3 * x) for x in range(-20, 21)) and 2 * 2 + 1 != 2 * (2 + 1), "y = 3x works, y = x + 1 does not")
c.done()
