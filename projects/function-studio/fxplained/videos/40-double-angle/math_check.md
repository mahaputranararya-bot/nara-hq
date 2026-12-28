# Math check: 7/7 passed

Every example in the video, solved again a second way.

| Claim in the video | Shown | Second way gives | How the second way works | Result |
|---|---|---|---|---|
| 30°: height 5 m | 5 | 5 | half of an equilateral triangle: the short side is half the ladder | ✅ |
| 60°: height about 8.7 m | 8.7 | 8.660254037844387 | Pythagoras in the same triangle: √(100 − 25) (shown rounded, tolerance 0.05) | ✅ |
| 90°: height 10 m | 10 | 10.0 | sine in radians (shown rounded, tolerance 1e-09) | ✅ |
| Steps are 5, 3.7 and 1.3 m | [5.0, 3.7, 1.3] | [5, 3.7, 1.3] | subtract neighbours | ✅ |
| sin 60° = 0.87 but 2 · sin 30° = 1 | (0.87, 1.0) | (0.87, 1.0) | power series | ✅ |
| The ladder is never higher than 10 m | true | True | tested 0° to 180° | ✅ |
| Doubling works for lines through zero | true | True | y = 3x works, y = x + 1 does not | ✅ |
