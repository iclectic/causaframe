# Cinematography

The camera is a track of keys. Between keys it eases and settles. It does not swing past the subject.

## Rules the compiler follows

1. Open on a frame that shows the whole structure. The memory film holds this for the first title.
2. During a check of one level, move in and hold. The caption names the level, so the callouts can fade.
3. Travel with a packet while it moves between levels. Hold again when the next check starts.
4. If a beat has more than one focus, stay wide enough that none of them leave the frame. A split is not a close-up.
5. End on the whole structure again, with the state the story produced.
6. Charts stay orthographic and level. An orbit would make equal bars look unequal.

## What you may change

Keys live on `camera.keys` in the scene file. You may lengthen a hold or ease a move. You may not aim the chart camera downward, and you may not cut away from a concurrent event to hide it.

Close views are for a single focus. The memory film’s lookup shots are close. Its opening and ending are wide.

## Capture

`/?capture=1&film=cache&resident=l3` renders a 1280×720 frame with the lower third burned in. `npm run render:film` steps that page and encodes PNG frames with ffmpeg. The clock is the scene clock, not the wall clock, so a dropped browser frame cannot change the cut.
