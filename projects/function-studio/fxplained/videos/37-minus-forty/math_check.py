import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); FH = lambda t: F(212 - 32, 100) * t + 32
c.eq("Freezing 0 °C = 32 °F, boiling 100 °C = 212 °F", (32, 212), (FH(0), FH(100)), "line through the two water points")
c.eq("1 °C step = 1.8 °F steps", F(18, 10), FH(1) - FH(0), "difference of two neighbours")
c.eq("Both agree at −40", [-40], [t for t in range(-500, 501) if FH(t) == t], "test 1,001 whole temperatures")
x = sp.symbols("x"); c.eq("x = 1.8x + 32 gives −40", -40, sp.solve(sp.Eq(x, sp.Rational(9, 5)*x + 32), x)[0], "computer algebra")
c.eq("32 ÷ (−0.8) = −40", -40, F(32) / F(-8, 10), "exact fractions")
c.eq("30 °C = 86 °F (start of the video)", 86, FH(30), "line through the two water points")
c.done()
