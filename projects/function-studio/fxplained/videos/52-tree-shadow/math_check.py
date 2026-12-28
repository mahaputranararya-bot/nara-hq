import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import math
c = Check(__file__)
c.eq("Stick: 1 ÷ 1.5 ≈ 0.67", 0.67, F(1) / F(3, 2), "fraction 2/3", tol=0.005)
c.eq("Tree: 8 m", 8, F(1) * F(12) / F(3, 2), "similar triangles: 12 is 8 times 1.5, so the height is 8 times 1")
a = math.degrees(math.acos(12 / math.hypot(12, 8)))
c.eq("The angle is about 34°", 34, a, "cosine of the big triangle (Pythagoras for the long side)", tol=0.5)
c.eq("tan 34° ≈ 0.67", 0.67, math.sin(math.radians(34)) / math.cos(math.radians(34)), "sine divided by cosine", tol=0.006)
c.eq("12 · 0.67 ≈ 8", 8, F(12) * F(67, 100), "multiply", tol=0.05)
c.eq("Both triangles have the same angle", math.atan2(8, 12), math.atan2(1, 1.5), "angle from both triangles", tol=1e-12)
c.done()
