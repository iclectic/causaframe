import { add } from "./math";
import type {
  Beat,
  CameraKey,
  CausaDocument,
  Entity,
  Motion,
  Relation,
  SceneNode,
  SemanticEvent,
  Vec3,
} from "./types";
import { FORMAT, FORMAT_VERSION } from "./types";

export const TEACHING_LATENCY = { l1: 4, l2: 12, l3: 44, dram: 200 } as const;
export type ResidentLevel = keyof typeof TEACHING_LATENCY;

const ESTABLISH = 5;
const REQUEST = 2.6;
const SCAN = 3.3;
const TRAVEL = 1.6;
const HOP = 1.8;
const RESOLVE = 3.9;
const THICK = 0.12;

interface Level {
  id: ResidentLevel;
  name: string;
  label: string;
  cycles: number;
  rows: number;
  cols: number;
  plate: number;
  y: number;
  color: string;
  emissive: string;
}

const LEVELS: Level[] = [
  { id: "l1", name: "L1 cache", label: "L1 CACHE", cycles: 4, rows: 4, cols: 4, plate: 2.15, y: 3.45, color: "#1b3850", emissive: "#071820" },
  { id: "l2", name: "L2 cache", label: "L2 CACHE", cycles: 12, rows: 6, cols: 6, plate: 3.05, y: 2.3, color: "#183248", emissive: "#06161e" },
  { id: "l3", name: "L3 cache", label: "L3 CACHE", cycles: 44, rows: 8, cols: 8, plate: 4.05, y: 1.15, color: "#162c40", emissive: "#06141c" },
  { id: "dram", name: "Main memory", label: "MAIN MEMORY", cycles: 200, rows: 10, cols: 10, plate: 5.15, y: 0, color: "#142838", emissive: "#050f16" },
];

const DISCLAIMER =
  "Teaching model of an inclusive lookup, not a specific processor and not a photograph of a chip. Height stands for cost. One cell stands for the line, and the grid is not a datasheet. Copies into faster caches follow a rule of this model. Real policies differ.";

function fitCells(plate: number, count: number): { cell: number; gap: number } {
  const inner = plate - 0.38;
  const cell = inner / (count + (count - 1) * 0.18);
  return { cell, gap: cell * 0.18 };
}

function hover(node: SceneNode, lift = 0.24): Vec3 {
  return [node.position[0], node.position[1] + node.size[1] / 2 + lift, node.position[2]];
}

function heroKey(t: number, center: Vec3, drift: Vec3): CameraKey {
  return {
    t,
    position: add(center, drift),
    lookAt: [center[0] + 0.15, center[1] - 0.05, center[2]],
    fov: 32,
  };
}

function closeKey(t: number, focus: Vec3): CameraKey {
  return {
    t,
    position: [focus[0] + 2.45, focus[1] + 1.2, focus[2] + 3.05],
    lookAt: [focus[0] - 0.08, focus[1] + 0.02, focus[2]],
    fov: 28,
  };
}

export function teachingCycles(resident: ResidentLevel): number {
  const hitAt = LEVELS.findIndex((level) => level.id === resident);
  return LEVELS.slice(0, hitAt + 1).reduce((sum, level) => sum + level.cycles, 0);
}

export function compileCache(options: { resident?: ResidentLevel } = {}): CausaDocument {
  const resident = options.resident ?? "l3";
  const hitAt = LEVELS.findIndex((level) => level.id === resident);
  const consulted = LEVELS.slice(0, hitAt + 1);
  const missed = consulted.slice(0, -1);
  const hit = consulted[consulted.length - 1];
  const fillOrder = [...missed].reverse();

  const core: SceneNode = {
    id: "core",
    entityId: "core",
    shape: "core",
    position: [0, 4.6, 0],
    size: [1.35, THICK, 1.35],
    color: "#1f9d86",
    emissive: "#0c6e5c",
    metalness: 0.35,
    roughness: 0.28,
    label: "PROCESSOR",
    basePulse: 0.28,
  };

  const plates: SceneNode[] = LEVELS.map((level) => ({
    id: level.id,
    entityId: level.id,
    shape: "plate" as const,
    position: [0, level.y, 0] as Vec3,
    size: [level.plate, THICK, level.plate] as Vec3,
    color: level.color,
    emissive: level.emissive,
    metalness: 0.62,
    roughness: 0.34,
    label: level.label,
  }));
  const nodes = [core, ...plates];
  const nodeById = new Map(nodes.map((node) => [node.id, node]));

  const grids = LEVELS.map((level) => {
    const fitted = fitCells(level.plate, level.rows);
    const count = level.rows * level.cols;
    const residentCell = level.id === resident ? Math.floor(count * 0.62) : undefined;
    return {
      id: `g-${level.id}`,
      nodeId: level.id,
      rows: level.rows,
      cols: level.cols,
      residentCell,
      cell: [fitted.cell, 0.045, fitted.cell] as [number, number, number],
      gap: fitted.gap,
      base: "#143044",
    };
  });

  const entities: Entity[] = [
    {
      id: "core",
      name: "Processor",
      kind: "component",
      summary: "The core that needs a value before it can continue.",
      attributes: [{ key: "Role", value: "Requester", evidence: "stated" }],
      evidence: "stated",
      sourceIds: ["model"],
    },
    ...LEVELS.map((level) => ({
      id: level.id,
      name: level.name,
      kind: "component" as const,
      summary:
        level.id === "dram"
          ? "The backing store in this model. The search ends here if every cache missed."
          : "A cache level in the teaching model. Closer to the core means a smaller teaching cost.",
      attributes: [
        { key: "Teaching latency", value: String(level.cycles), unit: "cycles", evidence: "assumption" as const },
        {
          key: "Line",
          value: level.id === resident ? "Resident before the request." : "Empty for this line at the start.",
          evidence: level.id === resident ? ("stated" as const) : ("derived" as const),
        },
      ],
      evidence: "assumption" as const,
      sourceIds: ["model", "control"],
    })),
  ];

  const relations: Relation[] = [
    { id: "r-core-l1", type: "flows-to", sourceId: "core", targetId: "l1", evidence: "assumption", sourceIds: ["model"], note: "The request is offered to L1 first." },
    { id: "r-l1-l2", type: "backed-by", sourceId: "l1", targetId: "l2", evidence: "assumption", sourceIds: ["model"] },
    { id: "r-l2-l3", type: "backed-by", sourceId: "l2", targetId: "l3", evidence: "assumption", sourceIds: ["model"] },
    { id: "r-l3-dram", type: "backed-by", sourceId: "l3", targetId: "dram", evidence: "assumption", sourceIds: ["model"] },
  ];

  const events: SemanticEvent[] = [];
  const motions: Motion[] = [];
  const beats: Beat[] = [];
  const paths: CausaDocument["paths"] = [];
  const keys: CameraKey[] = [];
  let cursor = 0;
  let pathCount = 0;
  let beatCount = 1;

  const center: Vec3 = [0, 2.3, 0];
  const pushBeat = (beat: Omit<Beat, "start" | "end"> & { duration: number }) => {
    const start = cursor;
    const end = cursor + beat.duration;
    cursor = end;
    beats.push({
      id: beat.id,
      kicker: beat.kicker,
      title: beat.title,
      body: beat.body,
      focusIds: beat.focusIds,
      camera: beat.camera,
      eventIds: beat.eventIds,
      start,
      end,
    });
    return beats[beats.length - 1];
  };

  keys.push(heroKey(0, center, [3.4, 4.8, 10.6]));
  pushBeat({
    id: "establish",
    kicker: `${String(beatCount).padStart(2, "0")}  ·  Request`,
    title: "The processor requests data",
    body: "A processor core needs a value to continue execution. The stack is a diagram of where that value might wait.",
    duration: ESTABLISH,
    focusIds: ["core"],
    camera: "hero",
    eventIds: [],
  });
  beatCount += 1;
  keys.push(heroKey(cursor, center, [3.1, 5.6, 9.6]));

  const requestPath = `p-${pathCount++}`;
  const l1 = nodeById.get("l1")!;
  paths.push({
    id: requestPath,
    color: "#9ff6e8",
    points: [[0, hover(core)[1] + 0.85, 0], hover(core, 0.32), hover(l1)],
  });
  events.push({
    id: "request",
    type: "request",
    sourceId: "core",
    targetId: "l1",
    trigger: "The core needs a value.",
    preconditions: ["The line's starting level was chosen for this run."],
    dependencies: [],
    stateChanges: [{ entityId: "core", attribute: "Line", to: "Waiting on the lookup." }],
    evidence: "stated",
    sourceIds: ["model"],
    rule: "request-first-level",
  });
  motions.push({
    id: "m-request",
    primitive: "flow",
    start: cursor,
    duration: REQUEST,
    semanticEventId: "request",
    decorative: false,
    evidence: "stated",
    packetId: "request",
    pathId: requestPath,
  });
  pushBeat({
    id: "request",
    kicker: `${String(beatCount).padStart(2, "0")}  ·  Request`,
    title: "The request leaves the core",
    body: "The request is offered to L1 first. That order is a rule of this model.",
    duration: REQUEST,
    focusIds: ["core", "l1"],
    camera: "follow",
    eventIds: ["request"],
  });
  beatCount += 1;
  keys.push(closeKey(cursor, hover(l1, 0)));

  consulted.forEach((level, index) => {
    const isHit = index === consulted.length - 1;
    const eventId = `${isHit ? "hit" : "miss"}-${level.id}`;
    const next = consulted[index + 1];
    events.push({
      id: eventId,
      type: isHit ? "hit" : "miss",
      sourceId: "core",
      targetId: level.id,
      trigger: index === 0 ? "The request arrived." : `The previous level missed.`,
      preconditions: [index === 0 ? "The request has reached L1." : `${consulted[index - 1].name} does not hold the line.`],
      dependencies: index === 0 ? ["request"] : [`miss-${consulted[index - 1].id}`],
      stateChanges: [
        {
          entityId: level.id,
          attribute: "Line",
          to: isHit ? "Checked. The line is here." : "Checked. The line is not here.",
        },
      ],
      evidence: isHit ? "stated" : "derived",
      sourceIds: isHit ? ["control", "model"] : ["model"],
      rule: isHit ? "resident-level" : "on-miss-continue",
    });
    if (!isHit && next) {
      relations.push({
        id: `cause-${level.id}-${next.id}`,
        type: "causes",
        sourceId: level.id,
        targetId: next.id,
        evidence: "derived",
        sourceIds: ["model"],
        note: "Inside this model, a miss is why the next level is checked. The picture order is not itself the cause.",
      });
    }
    motions.push({
      id: `m-${eventId}`,
      primitive: "scan",
      start: cursor,
      duration: SCAN,
      semanticEventId: eventId,
      decorative: false,
      evidence: isHit ? "stated" : "derived",
      gridId: `g-${level.id}`,
      targetId: level.id,
      result: isHit ? "hit" : "miss",
      cell: isHit ? grids.find((grid) => grid.nodeId === level.id)?.residentCell : undefined,
    });
    const previousName = index === 0 ? "the core" : consulted[index - 1].name;
    pushBeat({
      id: eventId,
      kicker: `${String(beatCount).padStart(2, "0")}  ·  ${level.label}`,
      title: isHit ? `The line is in ${level.name}` : `${level.name} is checked`,
      body: isHit
        ? `The search stops here because this run placed the line in ${level.name}. The bright cell stands for that line. Its square is not a memory address.`
        : `${previousName === "the core" ? "L1" : level.name} does not hold the line, so the model continues. Continuing is the miss rule, not an inference from the order of the shots.`,
      duration: SCAN,
      focusIds: [level.id],
      camera: "close",
      eventIds: [eventId],
    });
    beatCount += 1;
    const plate = nodeById.get(level.id)!;
    keys.push(closeKey(cursor, hover(plate, 0)));

    if (next) {
      const travelId = `travel-${level.id}-${next.id}`;
      const pathId = `p-${pathCount++}`;
      paths.push({
        id: pathId,
        color: "#9ff6e8",
        points: [hover(nodeById.get(level.id)!), hover(nodeById.get(next.id)!)],
      });
      events.push({
        id: travelId,
        type: "continue",
        sourceId: level.id,
        targetId: next.id,
        trigger: `${level.name} missed.`,
        preconditions: [`${eventId} resolved as a miss.`],
        dependencies: [eventId],
        stateChanges: [],
        evidence: "derived",
        sourceIds: ["model"],
        rule: "on-miss-continue",
      });
      motions.push({
        id: `m-${travelId}`,
        primitive: "flow",
        start: cursor,
        duration: TRAVEL,
        semanticEventId: travelId,
        decorative: false,
        evidence: "derived",
        packetId: "request",
        pathId,
      });
      pushBeat({
        id: travelId,
        kicker: `${String(beatCount).padStart(2, "0")}  ·  ${next.label}`,
        title: `The search moves to ${next.name}`,
        body: `${next.name} is next because ${level.name} missed. That dependence is recorded on the event, not implied by the camera.`,
        duration: TRAVEL,
        focusIds: [level.id, next.id],
        camera: "follow",
        eventIds: [travelId],
      });
      beatCount += 1;
      keys.push(closeKey(cursor, hover(nodeById.get(next.id)!, 0)));
    }
  });

  let carry = hit.id;
  fillOrder.forEach((level) => {
    const eventId = `fill-${level.id}`;
    const pathId = `p-${pathCount++}`;
    paths.push({
      id: pathId,
      color: "#d8fff6",
      points: [hover(nodeById.get(carry)!), hover(nodeById.get(level.id)!)],
    });
    events.push({
      id: eventId,
      type: "fill",
      sourceId: carry,
      targetId: level.id,
      trigger: "The line was found and the inclusive-fill rule applies.",
      preconditions: [`Hit at ${hit.name}.`],
      dependencies: [carry === hit.id ? `hit-${hit.id}` : `fill-${carry}`],
      stateChanges: [{ entityId: level.id, attribute: "Line", to: "Holds a copy because the fill rule said so." }],
      evidence: "assumption",
      sourceIds: ["model"],
      rule: "inclusive-fill",
    });
    relations.push({
      id: `fill-cause-${carry}-${level.id}`,
      type: "causes",
      sourceId: hit.id,
      targetId: level.id,
      evidence: "assumption",
      sourceIds: ["model"],
      note: "The copy exists because the inclusive-fill rule says so. It is not evidence that the hardware does this.",
    });
    const cell = Math.floor(level.rows * level.cols * 0.62);
    motions.push({
      id: `m-${eventId}`,
      primitive: "flow",
      start: cursor,
      duration: HOP,
      semanticEventId: eventId,
      decorative: false,
      evidence: "assumption",
      packetId: "request",
      pathId,
    });
    motions.push({
      id: `m-${eventId}-cell`,
      primitive: "fill",
      start: cursor,
      duration: HOP,
      semanticEventId: eventId,
      decorative: false,
      evidence: "assumption",
      gridId: `g-${level.id}`,
      targetId: level.id,
      cell,
    });
    pushBeat({
      id: eventId,
      kicker: `${String(beatCount).padStart(2, "0")}  ·  Fill`,
      title: `${level.name} receives a copy`,
      body: "This teaching model copies the line into the faster cache. Many real caches do not. The copy is marked as an assumption.",
      duration: HOP,
      focusIds: [level.id],
      camera: "follow",
      eventIds: [eventId],
    });
    beatCount += 1;
    keys.push(closeKey(cursor, hover(nodeById.get(level.id)!, 0)));
    carry = level.id;
  });

  const deliverFrom = fillOrder.length ? fillOrder[fillOrder.length - 1].id : hit.id;
  const deliverPath = `p-${pathCount++}`;
  paths.push({
    id: deliverPath,
    color: "#f4fffd",
    points: [hover(nodeById.get(deliverFrom)!), hover(core, 0.34)],
  });
  events.push({
    id: "deliver",
    type: "deliver",
    sourceId: deliverFrom,
    targetId: "core",
    trigger: "The line is now available on the path back to the core.",
    preconditions: [fillOrder.length ? "The fill reached the fastest cache." : "The hit was already in L1."],
    dependencies: [fillOrder.length ? `fill-${deliverFrom}` : `hit-${hit.id}`],
    stateChanges: [{ entityId: "core", attribute: "Line", to: "The core has the value." }],
    evidence: "derived",
    sourceIds: ["model"],
    rule: "return-to-core",
  });
  motions.push({
    id: "m-deliver",
    primitive: "flow",
    start: cursor,
    duration: HOP,
    semanticEventId: "deliver",
    decorative: false,
    evidence: "derived",
    packetId: "request",
    pathId: deliverPath,
  });
  motions.push({
    id: "m-core-on",
    primitive: "activate",
    start: cursor + HOP * 0.72,
    duration: Math.max(0.45, HOP * 0.28 + RESOLVE),
    semanticEventId: "deliver",
    decorative: false,
    evidence: "derived",
    targetId: "core",
  });
  pushBeat({
    id: "deliver",
    kicker: `${String(beatCount).padStart(2, "0")}  ·  Return`,
    title: "The core receives the value",
    body: `The request is satisfied from ${hit.name}. Teaching cost for this path: ${teachingCycles(resident)} cycles.`,
    duration: HOP,
    focusIds: ["core"],
    camera: "close",
    eventIds: ["deliver"],
  });
  beatCount += 1;
  keys.push(closeKey(cursor, hover(core, 0.2)));

  pushBeat({
    id: "resolve",
    kicker: `${String(beatCount).padStart(2, "0")}  ·  Resolved`,
    title: "One request, one path",
    body: "The lit levels are the ones this model touched. Levels that stayed dark were never consulted. The numbers are teaching figures.",
    duration: RESOLVE,
    focusIds: ["core", hit.id],
    camera: "hero",
    eventIds: [],
  });
  keys.push(heroKey(cursor, center, [3.5, 5.4, 10.2]));

  const segments = consulted.map((level, index) => {
    const scanBeat = beats.find((beat) => beat.id === `${index === consulted.length - 1 ? "hit" : "miss"}-${level.id}`);
    return {
      label: `${level.name} ${index === consulted.length - 1 ? "hit" : "miss"}`,
      value: level.cycles,
      color: index === consulted.length - 1 ? "#3ee0c3" : "#e07a8a",
      revealAt: scanBeat?.end ?? 0,
      note: "teaching cycles",
    };
  });

  const doc: CausaDocument = {
    format: FORMAT,
    version: FORMAT_VERSION,
    id: `cache-${resident}`,
    title: "Processor memory journey",
    kicker: "Processor memory journey",
    summary: `A single memory request. The line starts in ${hit.name}. Faster levels miss, then this model optionally copies the line upward.`,
    disclaimer: DISCLAIMER,
    pattern: "layered-hierarchy",
    metaphor: {
      active: true,
      statement:
        "Vertical position encodes teaching latency and capacity, not coordinates on a die. One cell stands for the requested line. Grid density is not a published line count.",
    },
    environment: "stack",
    model: {
      id: "inclusive-lookup-v1",
      assumptions: [
        { id: "order", text: "The lookup order is L1, then L2, then L3, then main memory.", evidence: "assumption" },
        { id: "resident", text: "The line starts only in the level selected for this run.", evidence: "stated" },
        { id: "miss", text: "A miss is why the next level is checked.", evidence: "derived" },
        { id: "fill", text: "After a hit, the model copies the line into every faster cache. This is the inclusive-fill rule, not a claim about all hardware.", evidence: "assumption" },
        { id: "latency", text: "The cycle counts 4, 12, 44 and 200 are round teaching figures, not a measurement of a chip.", evidence: "assumption" },
      ],
    },
    duration: cursor,
    fps: 30,
    sources: [
      { id: "model", locator: "inclusive-lookup-v1", excerpt: "CausaFrame teaching model. Not a vendor manual." },
      { id: "control", locator: "parameter:resident", excerpt: `The viewer placed the line in ${hit.name}.` },
    ],
    entities,
    relations,
    events,
    nodes,
    grids,
    paths,
    packets: [{ id: "request", color: "#f4fffd", radius: 0.11 }],
    beats,
    motions,
    camera: { projection: "perspective", fov: 30, orthoSize: 4, keys },
    readings: [{ id: "latency", title: "Teaching latency", unit: "cycles", segments }],
    parameters: [
      {
        id: "resident",
        label: "Data located in",
        kind: "select",
        value: resident,
        options: [
          { value: "l1", label: "L1 cache" },
          { value: "l2", label: "L2 cache" },
          { value: "l3", label: "L3 cache" },
          { value: "dram", label: "Main memory" },
        ],
      },
    ],
    issues: [
      { level: "warning", code: "teaching-latency", message: "Latencies are round teaching figures, not a measurement of a processor." },
      { level: "warning", code: "grid-metaphor", message: "Cell counts picture relative capacity. They are not a datasheet line count." },
    ],
  };

  return doc;
}
