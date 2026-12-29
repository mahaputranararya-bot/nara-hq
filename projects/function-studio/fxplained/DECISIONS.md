# Decisions

Nara was asleep while this pack was made, so every choice is written here with the reason.

1. **Brand and topics.** The group's own Content Tracker (Google Drive) already has a name, three series (Curriculum, Break the Model, Curiosity) and planned topics. I read it, changed nothing in it, and used all 19 topics I could see. Their tracker IDs are in QUEUE.md. The other 41 topics are new.
2. **Host.** The tracker says "placeholder host". I used our own characters from Functionia (Ori, Delta, The Glitch), redrawn in a flat style. They are ours, so nothing is copied.
3. **Colours.** Each function family has one colour, the same as its kingdom in Functionia. Families that are not in the game (logarithm, trigonometry, square root, piecewise) got new ones.
4. **Tool.** The tracker's prompt for C01 mentions Remotion. I wrote a small engine in Node with an open-source canvas library instead: it is free, it renders a video in about half a minute, and it can check the layout by itself.
5. **Fonts.** Fredoka (SIL Open Font License) for everything, Inter Bold only for symbols such as √ and π. The licences are in `engine/fonts/`.
6. **No voice yet, but quiet sound effects.** The MP4s have small sounds (pop, ding, whoosh) that I made from sine waves and noise in code. No music. To remove them: `ffmpeg -i in.mp4 -an -c:v copy out.mp4`.
7. **Voice timing.** The times come from counting syllables at about 165 words a minute. When a real voice exists, put the length of each line in `voDur` in `video.js` and render again: pictures and captions move with it.
8. **Safe area.** Text stays away from the top bar, the right-hand buttons and the title area of the Shorts app. Captions sit at about 73% of the height.
9. **MP4s are in git.** The computer this runs on is deleted afterwards, so the videos are committed and pushed with the code (a few MB each). Nothing was uploaded while the pack was made. On 29 Dec Nara asked for the MP4s on Google Drive, so they were added to "02 Videos (MP4)".
10. **Money examples** use rupiah and round numbers. Prices and rules (parking, phone plans, ride apps) are invented examples, and the description says so when it matters.
11. **Scores** are my own honest review of frames from the finished MP4. They are not audience data. Anything under 8 is redone before it counts.
12. **Real-life facts.** The math checks prove the math, not the facts around it (for example the common 1 : 12 ramp rule, or the old Korean way to count age). Uno should read these before a video goes online.
13. **Repairs after finishing.** Videos 16 and 56 were rendered again later: 16 had a star in the wrong colour, 56 had numbers in the wrong font. Both passed all checks again.
14. **Skipped videos.** None. No step failed 3 times, so no `SKIPPED.md` was needed.
