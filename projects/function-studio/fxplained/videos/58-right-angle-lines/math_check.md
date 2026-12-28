# Math check: 8/8 passed

Every example in the video, solved again a second way.

| Claim in the video | Shown | Second way gives | How the second way works | Result |
|---|---|---|---|---|
| Slope 2 turned by 90° is −1/2 | -1/2 | -1/2 | rotation matrix | ✅ |
| The triangle corner (1, 2) moves to (−2, 1) | (-2, 1) | (-2, 1) | rotation matrix | ✅ |
| 2 × (−1/2) = −1 | -1 | -1 | fractions | ✅ |
| Recipe: 3 → −1/3, −4 → 1/4, 2/5 → −5/2 | (Fraction(-1, 3), Fraction(1, 4), Fraction(-5, 2)) | (Fraction(-1, 3), Fraction(1, 4), Fraction(-5, 2)) | rotation matrix | ✅ |
| Angle between slopes 2 and −1/2 is 90° | 90 | 90.0 | angles with atan2 (shown rounded, tolerance 1e-09) | ✅ |
| First scene: slopes 0.5 and −2 at the end, −0.22 at the start (130°) | (-1, -0.22) | (-1.0, -0.21673151530220816) | tangent of the angles (shown rounded, tolerance 0.005) | ✅ |
| 90° exactly when m · n = −1 | m*n + 1 | m*n + 1 | the dot product is 1 + mn, and it is 0 only for mn = −1 | ✅ |
| Flat ⟂ vertical | true | True | dot product | ✅ |
