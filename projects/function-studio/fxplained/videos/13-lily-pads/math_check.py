import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__)
def back(day):  # start full on day 30 and cut in half for each day back
    f, d = F(1), 30
    while d > day: f /= 2; d -= 1
    return f
for d, v, t in [(29, F(1, 2), "1/2"), (28, F(1, 4), "1/4"), (27, F(1, 8), "1/8")]: c.eq(f"Day {d}: {t} full", v, back(d), "cut in half for every day back from day 30")
c.true("Day 23 is less than 1%", back(23) < F(1, 100), f"cut in half 7 times: 1/{back(23).denominator} = {float(back(23))*100:.2f}%")
c.true("Day 24 is still more than 1%, so day 23 is a fair example", back(24) > F(1, 100), "1/64 = 1.56%")
c.true("Day 15 is almost empty", back(15) < F(1, 10000), f"1/{back(15).denominator}")
f = back(29); c.eq("One more doubling after day 29 fills the pond", 1, f + f, "go forward again: half + half")
c.eq("The 128 lily pads in the drawing", [128, 64, 32, 16, 1], [int(128 * back(d)) for d in (30, 29, 28, 27, 23)], "fraction × 128 places")
c.done()
