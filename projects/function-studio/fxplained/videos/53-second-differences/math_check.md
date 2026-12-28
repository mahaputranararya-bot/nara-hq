# Math check: 8/8 passed

Every example in the video, solved again a second way.

| Claim in the video | Shown | Second way gives | How the second way works | Result |
|---|---|---|---|---|
| Square numbers 1, 4, 9, 16, 25 | [1, 4, 9, 16, 25] | [1, 4, 9, 16, 25] | add the odd numbers 1 + 3 + 5 + … | ✅ |
| Jumps 3, 5, 7, 9 | [3, 5, 7, 9] | [3, 5, 7, 9] | subtract neighbours | ✅ |
| Second jumps 2, 2, 2 | [2, 2, 2] | [2, 2, 2] | subtract again | ✅ |
| Corner tiles 3, 5, 7 | [3, 5, 7] | [3, 5, 7] | count the new tiles on a grid | ✅ |
| 3x²: 3, 12, 27, 48, 75 with second jumps 6, 6, 6 | [3, 12, 27, 48, 75, 6, 6, 6] | [3, 12, 27, 48, 75, 6, 6, 6] | subtract twice | ✅ |
| Every quadratic: second jump = 2a | a*n**2 - 2*a*(n + 1)**2 + a*(n + 2)**2 + b*n - 2*b*(n + 1) + b*(n + 2) | 2*a | computer algebra | ✅ |
| 2, 5, 8, 11: same first jumps | [3, 3, 3] | [3, 3, 3] | subtract neighbours | ✅ |
| The next square number is 36 | 36 | 36 | last number + last jump + 2 | ✅ |
