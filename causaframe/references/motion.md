# Motion

Motion is a record of an event, not a decoration added afterwards. The sampler replays the timeline from zero on every frame, so the player and the MP4 cannot drift.

## Primitives

| Primitive | Picture | Typical event |
| --- | --- | --- |
| flow | A packet moves along a path | request, transfer, deliver |
| scan | A level is checked, cell by cell | miss, hit |
| fill | A cell comes to hold a copy | fill |
| split | Two packets leave one stage together | parallel transfers |
| merge | Packets arrive at one stage that waited | join |
| activate / deactivate | A part changes state and stays | deliver |
| pulse | A brief ring on a part | emphasis tied to an event |
| reveal | Introducing a structure | decorative only, and labelled as such |
| wait | Time passes with no new claim | a dependency that has not finished |

`reveal` may be decorative. Anything else needs `semanticEventId`.

## Time

Events in the graph do not carry clock times. The compiler assigns start and duration when it builds motions. Dependencies set the earliest start. Parallel branches that share a predecessor share a start. A join starts when every input has finished.

Overlapping motions are concurrent. Do not describe them as a sequence, and do not add `causes` between them.

## What the picture must not say

A scan that lights cells left to right is a metaphor for “this level is being checked”. The caption must not say the hardware walks the grid in that order.

A packet is the request or the copy. It is not a photograph of an electron.
