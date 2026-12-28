import sys; sys.path.insert(0, __file__.rsplit("/", 1)[0] + "/../../engine")
from mathcheck import *
c = Check(__file__)
def grow(to):  # add 6 cm, one birthday at a time
    h, a = 140, 12
    while a < to: a += 1; h += 6
    return h
for age, cm in [(12, 140), (15, 158), (18, 176), (40, 308)]:
    c.eq(f"Height at {age} = {cm} cm", cm, grow(age), "add 6 cm on every birthday after 12")
c.eq("The slope is 6 cm a year", 6, F(308 - 140, 40 - 12), "rise over run between (12, 140) and (40, 308)")
c.true("308 cm is about 3 metres and taller than a 2 m door", 300 <= grow(40) and grow(40) > 200, "compare with the door")
c.done()
