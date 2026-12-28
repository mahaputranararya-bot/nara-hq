import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import itertools, math
c = Check(__file__)
c.eq("2 times bigger → 8 cubes", 8, len(list(itertools.product(range(2), repeat=3))), "count every small cube in a 2×2×2 block")
c.eq("2 times thicker → 4 squares", 4, len(list(itertools.product(range(2), repeat=2))), "count every small square in a 2×2 cut")
c.eq("300² = 90,000", 90000, 9 * 10**4, "3² × 100²")
c.eq("300³ = 27,000,000", 27000000, 27 * 10**6, "3³ × 100³")
c.eq("Weight on every bit of leg grows 300 times", 300, F(27000000, 90000), "weight ÷ strength")
c.eq("Round leg: 2 times thicker has 4 times the area", 4, (math.pi * 2**2) / (math.pi * 1**2), "circle areas, r = 2 and r = 1")
c.eq("At size 4: 16 and 64", (16, 64), (sum([4]*4), sum([16]*4)), "4 fours, then 4 sixteens")
c.eq("An ant of about 5.5 mm × 300 is as tall as a person (1.65 m)", 1.65, 5.5 * 300 / 1000, "mm → m", tol=0.001)
c.done()
