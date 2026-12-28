import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__); v = sp.symbols("v", positive=True)
def drive(speed, dist):  # drive minute by minute and count the minutes
    km, m = F(0), 0
    while km < dist: km += F(speed, 60); m += 1
    return F(m, 60)
a, b = drive(30, 60), drive(60, 60)
c.eq("60 km at 30 km/h takes 2 hours", 2, a, "drive minute by minute and count")
c.eq("60 km at 60 km/h takes 1 hour", 1, b, "drive minute by minute and count")
c.eq("Average speed is 40 km/h", 40, F(120) / (a + b), "total distance ÷ counted time")
c.eq("Same answer with the harmonic mean", 40, 2 / (F(1, 30) + F(1, 60)), "2 ÷ (1/30 + 1/60)")
c.eq("Average weighted by time", 40, F(30 * 2 + 60 * 1, 3), "2 hours at 30 and 1 hour at 60")
A = 120 / (sp.Integer(2) + 60 / v)
c.same("Curve in the graph", A, 60*v/(30 + v), "simplify 120 ÷ (2 + 60/v)")
c.eq("Ceiling: the average gets close to 60", 60, sp.limit(A, v, sp.oo), "limit for a very fast trip home")
c.true("It never reaches 60", sp.solve(sp.Eq(A, 60), v) == [], "solve average = 60: no answer")
c.eq("Home at 1,040 km/h gives 58.3", 58.3, float(A.subs(v, 1040)), "120 km ÷ (2 h + 60/1040 h)", tol=0.05)
c.done()
