# Semantic model

The graph is independent of the picture. The same miss, hit, and fill can be drawn as plates, a cutaway, or a chart. The events do not change when the camera does.

## Evidence

| Class | Meaning |
| --- | --- |
| stated | The source or the viewer said this. |
| derived | A named rule produced it from stated facts. |
| assumption | A modelling choice. It must be visible in the film. |
| metaphor | The space stands for something that is not laid out that way in the world. |
| uncertain | The source does not settle it. Do not animate it as a fact. |

## Objects

- **Entity.** A component, actor, resource, datum, concept, or quantity. Attributes keep units.
- **Relation.** `contains`, `backed-by`, `flows-to`, `calls`, `depends-on`, `causes`, `precedes`, `joins`, `measures`.
- **Event.** A thing that happens: request, miss, hit, fill, transfer, call, merge. It names source, target, trigger, preconditions, dependencies, state changes, evidence, and the rule that produced it.
- **Motion.** The picture of an event. It has a primitive, a start, and a duration. If it is not decorative, `semanticEventId` is required.

`causes` is the only relation that lets a caption say one thing happened because of another. `calls` is syntax, not a cause. `flows-to` is a path the note declared, not a physical law.

## Cache model `inclusive-lookup-v1`

Stated: the viewer places the line in one level.

Derived: every faster level misses, because the line was not there. A miss is why the next level is checked (`on-miss-continue`).

Assumption: after a hit, the line is copied into every faster cache (`inclusive-fill`). Teaching latencies are 4, 12, 44, and 200 cycles. They are not a measurement.

Metaphor: vertical position is cost. A cell is the line. The grid is not a datasheet count.
