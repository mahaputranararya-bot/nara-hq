# Math check: 9/9 passed

Every example in the video, solved again a second way.

| Claim in the video | Shown | Second way gives | How the second way works | Result |
|---|---|---|---|---|
| At −2: x² = 4 and 2ˣ = 1/4 | (4, Fraction(1, 4)) | (4, Fraction(1, 4)) | arithmetic | ✅ |
| First crossing near −0.77 | -0.77 | -0.766664695962123 | halving search (shown rounded, tolerance 0.005) | ✅ |
| Second crossing at 2 (both 4) | 2 | 2.0000000000000004 | halving search (shown rounded, tolerance 1e-09) | ✅ |
| Third crossing at 4 (both 16) | 4 | 4.0 | halving search (shown rounded, tolerance 1e-09) | ✅ |
| The lead changes exactly 3 times | 3 | 3 | walk from −3 to 30 in steps of 0.01 | ✅ |
| At 10: 100 against 1,024 | (100, 1024) | (100, 1024) | add 10 tens; double 10 times | ✅ |
| At 20: 400 against 1,048,576 | (400, 1048576) | (400, 1048576) | add 20 twenties; double 20 times | ✅ |
| x² grows by 11, 13, 15 from 5 to 8 | [11, 13, 15] | [11, 13, 15] | subtract neighbours | ✅ |
| At 3: 9 against 8 | (9, 8) | (9, 8) | arithmetic | ✅ |
