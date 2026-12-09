import { finiteVec } from "./math";
import { FORMAT, FORMAT_VERSION, type CausaDocument, type Issue } from "./types";

const LIMITS = {
  nodes: 200,
  motions: 500,
  events: 500,
  entities: 200,
  duration: 180,
  text: 4_000,
};

function push(issues: Issue[], level: Issue["level"], code: string, message: string) {
  issues.push({ level, code, message });
}

/** Structural and evidence checks. Does not invent missing facts. */
export function validate(doc: CausaDocument): Issue[] {
  const issues: Issue[] = [];
  if (doc.format !== FORMAT) {
    push(issues, "error", "format", "This file is not a CausaFrame document.");
  }
  if (doc.version !== FORMAT_VERSION) {
    push(issues, "error", "version", `Unsupported document version ${doc.version}.`);
  }
  if (!doc.metaphor.active || doc.metaphor.statement.trim().length < 12) {
    push(
      issues,
      "error",
      "metaphor",
      "A spatial explanation needs an explicit statement of what the picture stands for.",
    );
  }
  if (doc.duration <= 0 || doc.duration > LIMITS.duration || !Number.isFinite(doc.duration)) {
    push(issues, "error", "duration", "Duration must be a finite length up to three minutes.");
  }
  if (doc.entities.length > LIMITS.entities || doc.nodes.length > LIMITS.nodes || doc.motions.length > LIMITS.motions) {
    push(issues, "error", "size", "The document exceeds the local safety limits.");
  }

  const entityIds = new Set(doc.entities.map((entity) => entity.id));
  const eventIds = new Set(doc.events.map((event) => event.id));
  const nodeIds = new Set(doc.nodes.map((node) => node.id));
  const pathIds = new Set(doc.paths.map((path) => path.id));
  const gridIds = new Set(doc.grids.map((grid) => grid.id));
  const packetIds = new Set(doc.packets.map((packet) => packet.id));

  for (const relation of doc.relations) {
    if (!entityIds.has(relation.sourceId) || !entityIds.has(relation.targetId)) {
      push(issues, "error", "relation", `Relation ${relation.id} points at a missing entity.`);
    }
  }
  for (const event of doc.events) {
    if (!event.evidence) push(issues, "error", "evidence", `Event ${event.id} has no evidence class.`);
    for (const dep of event.dependencies) {
      if (!eventIds.has(dep)) push(issues, "error", "dependency", `Event ${event.id} depends on a missing event.`);
    }
  }
  for (const motion of doc.motions) {
    if (!(motion.duration > 0) || !Number.isFinite(motion.start)) {
      push(issues, "error", "motion", `Motion ${motion.id} has a bad interval.`);
    }
    if (!motion.decorative && !motion.semanticEventId) {
      push(issues, "error", "binding", `Motion ${motion.id} moves something without a semantic event.`);
    }
    if (motion.semanticEventId && !eventIds.has(motion.semanticEventId)) {
      push(issues, "error", "binding", `Motion ${motion.id} cites a missing event.`);
    }
    if (motion.pathId && !pathIds.has(motion.pathId)) {
      push(issues, "error", "path", `Motion ${motion.id} uses a missing path.`);
    }
    if (motion.gridId && !gridIds.has(motion.gridId)) {
      push(issues, "error", "grid", `Motion ${motion.id} uses a missing grid.`);
    }
    if (motion.packetId && !packetIds.has(motion.packetId)) {
      push(issues, "error", "packet", `Motion ${motion.id} uses a missing packet.`);
    }
    if (motion.targetId && !nodeIds.has(motion.targetId)) {
      push(issues, "error", "target", `Motion ${motion.id} targets a missing node.`);
    }
  }
  for (const node of doc.nodes) {
    if (!finiteVec(node.position) || !finiteVec(node.size)) {
      push(issues, "error", "node", `Node ${node.id} has a non-finite transform.`);
    }
    if (node.entityId && !entityIds.has(node.entityId)) {
      push(issues, "error", "node", `Node ${node.id} cites a missing entity.`);
    }
  }
  for (const key of doc.camera.keys) {
    if (!finiteVec(key.position) || !finiteVec(key.lookAt)) {
      push(issues, "error", "camera", "A camera key is not finite.");
    }
  }
  if (doc.camera.keys.length < 2) {
    push(issues, "error", "camera", "The camera track needs at least two keys.");
  }
  const keyTimes = doc.camera.keys.map((key) => key.t);
  for (let i = 1; i < keyTimes.length; i += 1) {
    if (keyTimes[i] < keyTimes[i - 1]) {
      push(issues, "error", "camera", "Camera keys must be in time order.");
      break;
    }
  }

  if (doc.pattern === "spatial-chart") {
    if (doc.camera.projection !== "orthographic") {
      push(
        issues,
        "error",
        "chart-camera",
        "A quantitative chart uses an orthographic camera so perspective does not change the reading.",
      );
    }
    const key = doc.camera.keys[0];
    if (key && Math.abs(key.position[1] - key.lookAt[1]) > 0.05) {
      push(issues, "error", "chart-camera", "The chart camera must stay level so bar heights share a baseline.");
    }
    if (doc.readings.length === 0 || doc.readings.every((reading) => reading.segments.length === 0)) {
      push(issues, "error", "chart-2d", "A 3D chart must carry a 2D reading of the same numbers.");
    }
  }

  const causalMotions = doc.motions.filter((motion) => !motion.decorative && motion.primitive !== "wait");
  if (doc.events.length > 0 && causalMotions.length === 0) {
    push(issues, "warning", "still", "The document has events but no motion bound to them.");
  }

  for (const issue of issues) {
    if (issue.message.length > LIMITS.text) issue.message = issue.message.slice(0, LIMITS.text);
  }
  return issues;
}

export function report(doc: CausaDocument): Issue[] {
  return [...doc.issues, ...validate(doc)];
}

export function hasErrors(issues: Issue[]): boolean {
  return issues.some((issue) => issue.level === "error");
}
