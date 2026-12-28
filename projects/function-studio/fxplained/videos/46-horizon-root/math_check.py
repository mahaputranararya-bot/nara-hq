import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
import math
c = Check(__file__); R = 6371.0  # radius of the Earth in km
exact = lambda h: math.sqrt((R + h/1000)**2 - R**2)  # Pythagoras: the line of sight touches the ball at a right angle
c.eq("The number 3.6 comes from the size of the Earth", 3.6, exact(1), "Pythagoras with radius 6,371 km and h = 1 m", tol=0.05)
c.eq("Eyes at 1.5 m: 4.4 km", 4.4, exact(1.5), "Pythagoras", tol=0.05)
c.eq("From 100 m: 36 km", 36, exact(100), "Pythagoras", tol=0.5)
c.true("At the beach you see less than 5 km (eyes up to 1.9 m high)", all(exact(h/100) < 5 for h in range(100, 191)), "Pythagoras for 91 eye heights")
c.eq("4 times higher (6 m) is 2 times as far: 8.8 km", (8.8, 2.0), (round(3.6 * math.sqrt(6), 1), round(exact(6) / exact(1.5), 3)), "formula and Pythagoras")
c.eq("24 m: 17.6 km", 17.6, 3.6 * math.exp(math.log(24) / 2), "root with logarithms", tol=0.05)
c.true("The root grows slower and slower", all(math.sqrt(h+2) - math.sqrt(h+1) < math.sqrt(h+1) - math.sqrt(h) for h in range(0, 200)), "200 steps compared")
c.done()
