import { slug } from "./math";
import { FORMAT, FORMAT_VERSION, type Beat, type CausaDocument, type Entity, type Issue, type Relation, type SemanticEvent, type Vec3 } from "./types";

const MAX_CHARS = 100_000;
const INSTRUCTION = /ignore (all |any |previous |prior )?instructions|exfiltrate|begin prompt|system prompt/i;

interface RawEvent {
  id: string;
  type: string;
  sourceId: string;
  targetId: string;
  deps: string[];
  duration: number;
  group?: string;
}

interface Parsed {
  title: string;
  kicker: string;
  summary: string;
  metaphor: string;
  pattern: CausaDocument["pattern"] | "";
  entities: Map<string, Entity>;
  relations: Relation[];
  events: RawEvent[];
  assumptions: { id: string; text: string }[];
  sources: { id: string; locator: string; excerpt?: string }[];
  issues: Issue[];
}

function ensureEntity(parsed: Parsed, name: string): string {
  const id = slug(name);
  if (!parsed.entities.has(id)) {
    parsed.entities.set(id, {
      id,
      name: name.trim(),
      kind: "concept",
      summary: "Named in the source note.",
      attributes: [],
      evidence: "stated",
      sourceIds: ["note"],
    });
  }
  return id;
}

function parse(text: string): Parsed {
  const parsed: Parsed = {
    title: "Untitled explanation",
    kicker: "Explanation",
    summary: "",
    metaphor: "",
    pattern: "",
    entities: new Map(),
    relations: [],
    events: [],
    assumptions: [],
    sources: [{ id: "note", locator: "user-note", excerpt: "Supplied text, treated as data." }],
    issues: [],
  };
  if (text.length > MAX_CHARS) {
    parsed.issues.push({ level: "error", code: "size", message: "The note is too long to compile locally." });
    return parsed;
  }
  let flowCount = 0;
  const lines = text.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    if (INSTRUCTION.test(line)) {
      parsed.issues.push({
        level: "warning",
        code: "untrusted",
        message: "A line looked like an instruction to the agent and was ignored.",
      });
      continue;
    }
    const headed = line.match(/^(title|kicker|summary|metaphor|pattern):\s*(.+)$/i);
    if (headed) {
      const key = headed[1].toLowerCase();
      const value = headed[2].trim();
      if (key === "title") parsed.title = value.slice(0, 120);
      else if (key === "kicker") parsed.kicker = value.slice(0, 80);
      else if (key === "summary") parsed.summary = value.slice(0, 400);
      else if (key === "metaphor") parsed.metaphor = value.slice(0, 400);
      else if (
        value === "pipeline" ||
        value === "layered-hierarchy" ||
        value === "spatial-network" ||
        value === "spatial-chart" ||
        value === "directed-flow" ||
        value === "exploded-assembly" ||
        value === "branching" ||
        value === "nested-systems"
      ) {
        parsed.pattern = value;
      }
      continue;
    }
    const assumption = line.match(/^assumption:\s*(.+)$/i);
    if (assumption) {
      parsed.assumptions.push({ id: `a-${parsed.assumptions.length + 1}`, text: assumption[1].slice(0, 400) });
      continue;
    }
    const source = line.match(/^source:\s*([^|]+)\|(.*)$/i);
    if (source) {
      parsed.sources.push({
        id: `src-${parsed.sources.length + 1}`,
        locator: source[1].trim().slice(0, 160),
        excerpt: source[2].trim().slice(0, 240),
      });
      continue;
    }
    const entity = line.match(/^entity\s+([a-zA-Z0-9_-]+)\s+"([^"]+)"(?:\s+(.*))?$/);
    if (entity) {
      const id = slug(entity[1]);
      const attrs: Entity["attributes"] = [];
      const rest = entity[3] ?? "";
      const kindMatch = rest.match(/kind=(component|actor|resource|data|concept|quantity)/);
      const levelMatch = rest.match(/level=(\d+)/);
      const valueMatch = rest.match(/value=(-?\d+(?:\.\d+)?)/);
      const unitMatch = rest.match(/unit=([a-zA-Z%]+)/);
      if (levelMatch) attrs.push({ key: "Level", value: levelMatch[1], evidence: "stated" });
      if (valueMatch) {
        attrs.push({ key: "Value", value: valueMatch[1], unit: unitMatch?.[1], evidence: "stated" });
      }
      parsed.entities.set(id, {
        id,
        name: entity[2],
        kind: kindMatch?.[1] as Entity["kind"] ?? "component",
        summary: "Declared in the source note.",
        attributes: attrs,
        evidence: "stated",
        sourceIds: ["note"],
      });
      continue;
    }
    const flow = line.match(/^(?:flow|contains|causes|calls)\s+(.+)$/i);
    if (flow && line.toLowerCase().startsWith("flow")) {
      const parts = flow[1].split(/\s*->\s*/).map((part) => part.trim()).filter(Boolean);
      for (let i = 0; i < parts.length - 1; i += 1) {
        const sourceId = ensureEntity(parsed, parts[i]);
        const targetId = ensureEntity(parsed, parts[i + 1]);
        const id = `flow-${flowCount++}`;
        parsed.relations.push({
          id: `rel-${id}`,
          type: "flows-to",
          sourceId,
          targetId,
          evidence: "stated",
          sourceIds: ["note"],
        });
        const prev = [...parsed.events].reverse().find((event) => event.targetId === sourceId);
        parsed.events.push({
          id,
          type: "transfer",
          sourceId,
          targetId,
          deps: prev ? [prev.id] : [],
          duration: 2.4,
        });
      }
      continue;
    }
    const prose = line.match(/^([A-Za-z][\w .'/-]{0,48}?)\s+(flows to|contains|depends on|calls)\s+([A-Za-z][\w .'/-]{0,48})\.?$/i);
    if (prose) {
      const sourceId = ensureEntity(parsed, prose[1]);
      const targetId = ensureEntity(parsed, prose[3]);
      const verb = prose[2].toLowerCase();
      const type = verb === "contains" ? "contains" : verb === "depends on" ? "depends-on" : verb === "calls" ? "calls" : "flows-to";
      parsed.relations.push({
        id: `rel-prose-${parsed.relations.length}`,
        type,
        sourceId,
        targetId,
        evidence: "stated",
        sourceIds: ["note"],
      });
      if (type === "flows-to" || type === "calls") {
        const id = `flow-${flowCount++}`;
        const prev = [...parsed.events].reverse().find((event) => event.targetId === sourceId);
        parsed.events.push({
          id,
          type: type === "calls" ? "call" : "transfer",
          sourceId,
          targetId,
          deps: prev ? [prev.id] : [],
          duration: 2.4,
        });
      }
      continue;
    }
    const parallel = line.match(/^parallel\s+([a-zA-Z0-9_-]+)\s+->\s+([a-zA-Z0-9_-]+)$/i);
    if (parallel) {
      const sourceId = slug(parallel[1]);
      const targetId = slug(parallel[2]);
      ensureEntity(parsed, parallel[1]);
      ensureEntity(parsed, parallel[2]);
      const id = `par-${flowCount++}`;
      const prev = [...parsed.events].reverse().find((event) => event.targetId === sourceId);
      parsed.relations.push({
        id: `rel-${id}`,
        type: "flows-to",
        sourceId,
        targetId,
        evidence: "stated",
        sourceIds: ["note"],
        note: "This branch shares a start with its sibling. It does not cause the sibling.",
      });
      parsed.events.push({
        id,
        type: "transfer",
        sourceId,
        targetId,
        deps: prev ? [prev.id] : [],
        duration: 2.6,
        group: `split-${sourceId}`,
      });
      continue;
    }
    const join = line.match(/^join\s+([a-zA-Z0-9_,\s]+)\s+->\s+([a-zA-Z0-9_-]+)$/i);
    if (join) {
      const inputs = join[1].split(",").map((part) => slug(part.trim())).filter(Boolean);
      const targetId = slug(join[2]);
      ensureEntity(parsed, join[2]);
      const deps = inputs.flatMap((input) => {
        const found = [...parsed.events].reverse().find((event) => event.targetId === input);
        return found ? [found.id] : [];
      });
      const id = `join-${flowCount++}`;
      parsed.relations.push({
        id: `rel-${id}`,
        type: "joins",
        sourceId: inputs[0] ?? targetId,
        targetId,
        evidence: "stated",
        sourceIds: ["note"],
        note: "The destination waits for every listed input. Waiting is a dependency, not a cause between the inputs.",
      });
      for (const input of inputs) {
        parsed.events.push({
          id: `${id}-${input}`,
          type: "merge",
          sourceId: input,
          targetId,
          deps,
          duration: 2.2,
          group: id,
        });
      }
      continue;
    }
    parsed.issues.push({
      level: "warning",
      code: "skipped",
      message: `Skipped a line that is not part of the note grammar: “${line.slice(0, 80)}”.`,
    });
  }
  if (!parsed.summary) {
    parsed.summary = parsed.metaphor || "Compiled from a supplied note. Only recognised statements became structure.";
  }
  return parsed;
}

function schedule(events: RawEvent[], pad: number): Map<string, { start: number; end: number }> {
  const byId = new Map(events.map((event) => [event.id, event]));
  const times = new Map<string, { start: number; end: number }>();
  const visit = (id: string, stack: Set<string>): { start: number; end: number } => {
    const cached = times.get(id);
    if (cached) return cached;
    if (stack.has(id)) return { start: pad, end: pad };
    stack.add(id);
    const event = byId.get(id);
    if (!event) return { start: pad, end: pad };
    let start = pad;
    for (const dep of event.deps) {
      const done = visit(dep, stack);
      start = Math.max(start, done.end);
    }
    const slot = { start, end: start + event.duration };
    times.set(id, slot);
    stack.delete(id);
    return slot;
  };
  for (const event of events) visit(event.id, new Set());
  return times;
}

function layout(ids: string[], events: RawEvent[]): Map<string, Vec3> {
  const incoming = new Map<string, string[]>();
  for (const id of ids) incoming.set(id, []);
  for (const event of events) incoming.get(event.targetId)?.push(event.sourceId);
  const rank = new Map<string, number>();
  const walk = (id: string, stack: Set<string>): number => {
    const known = rank.get(id);
    if (known !== undefined) return known;
    if (stack.has(id)) return 0;
    stack.add(id);
    const parents = incoming.get(id) ?? [];
    const value = parents.length === 0 ? 0 : 1 + Math.max(...parents.map((parent) => walk(parent, stack)));
    rank.set(id, value);
    stack.delete(id);
    return value;
  };
  for (const id of ids) walk(id, new Set());
  const layers = new Map<number, string[]>();
  for (const id of ids) {
    const layer = rank.get(id) ?? 0;
    const list = layers.get(layer) ?? [];
    list.push(id);
    layers.set(layer, list);
  }
  const positions = new Map<string, Vec3>();
  const ordered = [...layers.keys()].sort((a, b) => a - b);
  const width = Math.max(1, ordered.length - 1) * 2.7;
  for (const layer of ordered) {
    const list = layers.get(layer) ?? [];
    list.forEach((id, index) => {
      const z = list.length === 1 ? 0 : (index - (list.length - 1) / 2) * 2.2;
      positions.set(id, [layer * 2.7 - width / 2, 0, z]);
    });
  }
  return positions;
}

export function compileNotes(text: string): CausaDocument {
  const parsed = parse(text);
  const entities = [...parsed.entities.values()].slice(0, 80);
  const ids = entities.map((entity) => entity.id);
  const events = parsed.events.filter((event) => ids.includes(event.sourceId) && ids.includes(event.targetId));
  const positions = layout(ids, events);
  const hasValues = entities.some((entity) => entity.attributes.some((attribute) => attribute.key === "Value"));
  const hasLevels = entities.some((entity) => entity.attributes.some((attribute) => attribute.key === "Level"));
  const pattern: CausaDocument["pattern"] =
    parsed.pattern ||
    (hasValues && events.length === 0 ? "spatial-chart" : hasLevels ? "layered-hierarchy" : events.length ? "pipeline" : "spatial-network");

  if (entities.length < 2) {
    parsed.issues.push({
      level: "error",
      code: "thin",
      message: "The note did not name enough structure to build a scene. Declare entities, or write ‘A flows to B’.",
    });
  }

  const pad = 3.4;
  const times = schedule(events, pad);
  let end = pad + 2.8;
  for (const slot of times.values()) end = Math.max(end, slot.end + 2.6);

  const nodes = entities.map((entity) => {
    const position = positions.get(entity.id) ?? [0, 0, 0];
    const level = Number(entity.attributes.find((attribute) => attribute.key === "Level")?.value ?? "0");
    const value = Number(entity.attributes.find((attribute) => attribute.key === "Value")?.value ?? "1");
    if (pattern === "spatial-chart") {
      return {
        id: entity.id,
        entityId: entity.id,
        shape: "bar" as const,
        position: [position[0], 0, 0] as Vec3,
        size: [0.7, Math.max(0.15, value), 0.7] as Vec3,
        color: "#1b4a55",
        emissive: "#0e6e68",
        metalness: 0.2,
        roughness: 0.45,
        label: entity.name,
        value,
        unit: entity.attributes.find((attribute) => attribute.key === "Value")?.unit,
      };
    }
    if (pattern === "layered-hierarchy") {
      const width = 1.6 + level * 0.85;
      return {
        id: entity.id,
        entityId: entity.id,
        shape: "plate" as const,
        position: [0, level * -1.15, 0] as Vec3,
        size: [width, 0.12, width] as Vec3,
        color: "#1b3850",
        emissive: "#071820",
        metalness: 0.55,
        roughness: 0.36,
        label: entity.name.toUpperCase(),
      };
    }
    return {
      id: entity.id,
      entityId: entity.id,
      shape: "monolith" as const,
      position: [position[0], 0, position[2]] as Vec3,
      size: [0.86, 1.28, 0.86] as Vec3,
      color: "#173246",
      emissive: "#0c3d3a",
      metalness: 0.48,
      roughness: 0.38,
      label: entity.name.toUpperCase(),
      basePulse: 0.12,
    };
  });

  const semantic: SemanticEvent[] = events.map((event) => ({
    id: event.id,
    type: event.type,
    sourceId: event.sourceId,
    targetId: event.targetId,
    preconditions: [],
    dependencies: event.deps,
    stateChanges: [
      {
        entityId: event.targetId,
        attribute: "Line",
        to: event.type === "merge" ? "Waiting finished. Both inputs had arrived." : "Reached by the request.",
      },
    ],
    evidence: "stated",
    sourceIds: ["note"],
    rule: event.type === "merge" ? "join-waits" : "note-flow",
  }));

  const paths = events.map((event) => {
    const from = nodes.find((node) => node.id === event.sourceId);
    const to = nodes.find((node) => node.id === event.targetId);
    const y = pattern === "layered-hierarchy" ? 0 : 0.72;
    const a: Vec3 = from ? [from.position[0], from.position[1] + y, from.position[2]] : [0, y, 0];
    const b: Vec3 = to ? [to.position[0], to.position[1] + y, to.position[2]] : [0, y, 0];
    return { id: `path-${event.id}`, points: [a, b], color: "#8ee7d6" };
  });

  const motions = events.map((event) => {
    const slot = times.get(event.id) ?? { start: pad, end: pad + event.duration };
    return {
      id: `m-${event.id}`,
      primitive: event.group ? ("split" as const) : event.type === "merge" ? ("merge" as const) : ("flow" as const),
      start: slot.start,
      duration: Math.max(0.4, slot.end - slot.start),
      semanticEventId: event.id,
      decorative: false,
      evidence: "stated" as const,
      packetId: event.group ? `packet-${event.sourceId}-${event.targetId}` : "packet",
      pathId: `path-${event.id}`,
      targetId: event.targetId,
    };
  });

  const beats: Beat[] = [
    {
      id: "establish",
      kicker: "01  ·  Overview",
      title: parsed.title,
      body: parsed.summary,
      start: 0,
      end: pad,
      focusIds: ids,
      camera: "hero" as const,
      eventIds: [] as string[],
    },
  ];
  const grouped = new Map<string, RawEvent[]>();
  for (const event of events) {
    const key = event.group ?? event.id;
    const list = grouped.get(key) ?? [];
    list.push(event);
    grouped.set(key, list);
  }
  let beatNo = 2;
  for (const group of grouped.values()) {
    const slots = group.map((event) => times.get(event.id)).filter((slot): slot is { start: number; end: number } => Boolean(slot));
    const start = Math.min(...slots.map((slot) => slot.start));
    const beatEnd = Math.max(...slots.map((slot) => slot.end));
    const names = [...new Set(group.map((event) => parsed.entities.get(event.targetId)?.name ?? event.targetId))];
    const concurrent = group.length > 1;
    const merging = group.every((event) => event.type === "merge");
    beats.push({
      id: `beat-${group[0].id}`,
      kicker: `${String(beatNo).padStart(2, "0")}  ·  ${concurrent ? "Together" : "Step"}`,
      title: merging
        ? `${names[0]} waits for both`
        : concurrent
          ? `${names.join(" and ")} proceed together`
          : `${parsed.entities.get(group[0].sourceId)?.name ?? "It"} to ${names[0]}`,
      body: merging
        ? "Both inputs travel onward together. That step waited until each of them had arrived. Neither input is marked as the cause of the other."
        : concurrent
        ? "These branches share an interval. The model does not treat one branch as the cause of the other."
        : group[0].type === "merge"
          ? "The next step waits until every listed input has arrived. The wait is a dependency."
          : group[0].type === "call"
            ? "A call written in the source. Syntax is not a runtime trace, and it is not marked as a cause."
            : "The note says the request moves this way. Movement follows that statement.",
      start,
      end: beatEnd,
      focusIds: group.flatMap((event) => [event.sourceId, event.targetId]),
      camera: concurrent ? "wide" : "follow",
      eventIds: group.map((event) => event.id),
    });
    beatNo += 1;
  }
  beats.push({
    id: "resolve",
    kicker: `${String(beatNo).padStart(2, "0")}  ·  Open`,
    title: "The note, held still",
    body: parsed.metaphor || "What you can orbit here is the structure named in the note, and nothing invented beside it.",
    start: Math.max(0, end - 2.6),
    end,
    focusIds: ids,
    camera: "hero",
    eventIds: [],
  });

  const focusAverage = (focusIds: string[]): Vec3 => {
    const chosen = nodes.filter((node) => focusIds.includes(node.id));
    if (chosen.length === 0) return [0, 0.6, 0];
    const sum = chosen.reduce<Vec3>((acc, node) => [acc[0] + node.position[0], acc[1] + node.position[1], acc[2] + node.position[2]], [0, 0, 0]);
    return [sum[0] / chosen.length, sum[1] / chosen.length + 0.6, sum[2] / chosen.length];
  };

  const xs = nodes.map((node) => node.position[0]);
  const zs = nodes.map((node) => node.position[2]);
  const span = Math.max(4, Math.max(...xs) - Math.min(...xs), (Math.max(...zs) - Math.min(...zs)) * 1.4);
  const keys = beats.map((beat) => {
    const focus = focusAverage(beat.focusIds);
    const wide = beat.camera === "hero" || beat.camera === "wide";
    const dist = wide ? span * 0.92 + 5.5 : span * 0.42 + 3.2;
    return {
      t: beat.start,
      position: [focus[0] + span * (wide ? 0.05 : 0.18), wide ? Math.max(2.8, span * 0.34) : 2.05, dist] as Vec3,
      lookAt: [focus[0], Math.max(0.4, focus[1]), focus[2]] as Vec3,
      fov: wide ? 34 : 30,
    };
  });
  if (keys.length) keys.push({ ...keys[keys.length - 1], t: end });
  if (keys.length === 1) keys.push({ ...keys[0], t: Math.max(end, 0.5) });

  const chart = pattern === "spatial-chart";
  if (chart) {
    const max = Math.max(...nodes.map((node) => node.value ?? 1), 1);
    nodes.forEach((node, index) => {
      const height = ((node.value ?? 1) / max) * 3;
      node.position = [(index - (nodes.length - 1) / 2) * 1.4, height / 2, 0];
      node.size = [0.7, height, 0.7];
    });
    const mid = 1.2;
    keys.splice(0, keys.length, { t: 0, position: [0, mid, 8], lookAt: [0, mid, 0], fov: 30 }, { t: end, position: [0, mid, 8], lookAt: [0, mid, 0], fov: 30 });
  }

  const metaphor =
    parsed.metaphor ||
    (chart
      ? "Bar height is proportional to the stated value. The 2D reading is the authoritative comparison. This is not a photograph of the quantities."
      : "Position is a layout of the statements in the note. It is not a map, a machine, or a claim that one event causes another unless the note said so.");

  const readings = chart
    ? [
        {
          id: "values",
          title: "Stated values",
          unit: nodes.find((node) => node.unit)?.unit,
          segments: nodes.map((node) => ({
            label: node.label ?? node.id,
            value: node.value ?? 0,
            color: "#3ee0c3",
            revealAt: 0,
          })),
        },
      ]
    : [];

  const packetIds = new Set(motions.map((motion) => motion.packetId).filter((id): id is string => Boolean(id)));

  return {
    format: FORMAT,
    version: FORMAT_VERSION,
    id: `note-${slug(parsed.title)}`,
    title: parsed.title,
    kicker: parsed.kicker,
    summary: parsed.summary,
    disclaimer: "Built only from statements the note grammar recognised. Skipped lines are listed with the evidence. Nothing in the note was executed.",
    pattern,
    metaphor: { active: true, statement: metaphor },
    environment: pattern === "layered-hierarchy" ? "stack" : "floor",
    model: {
      id: "note-grammar-v1",
      assumptions: parsed.assumptions.map((item) => ({ ...item, evidence: "assumption" as const })),
    },
    duration: end,
    fps: 30,
    sources: parsed.sources,
    entities,
    relations: parsed.relations.filter((relation) => ids.includes(relation.sourceId) && ids.includes(relation.targetId)),
    events: semantic,
    nodes,
    grids: [],
    paths,
    packets: [...packetIds].map((id) => ({ id, color: "#f4fffd", radius: 0.1 })),
    beats,
    motions,
    camera: {
      projection: chart ? "orthographic" : "perspective",
      fov: 30,
      orthoSize: 3.4,
      keys,
    },
    readings,
    parameters: [],
    issues: parsed.issues,
  };
}
