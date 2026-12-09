import { clamp, pointOnPolyline, sampleCameraKeys } from "./math";
import type {
  Beat,
  CausaDocument,
  Frame,
  Motion,
  PacketFrame,
  RingFrame,
  Vec3,
} from "./types";

export function beatAt(doc: CausaDocument, time: number): Beat {
  const beats = doc.beats;
  if (beats.length === 0) {
    return {
      id: "empty",
      kicker: "—",
      title: doc.title,
      body: doc.summary,
      start: 0,
      end: doc.duration,
      focusIds: [],
      camera: "hero",
      eventIds: [],
    };
  }
  const t = clamp(time, 0, doc.duration);
  if (t >= doc.duration) return beats[beats.length - 1];
  return beats.find((beat) => t >= beat.start && t < beat.end) ?? beats[0];
}

export function stateAt(doc: CausaDocument, time: number): Record<string, string> {
  const status: Record<string, string> = {};
  for (const entity of doc.entities) {
    const line = entity.attributes.find((attribute) => attribute.key === "Line");
    status[entity.id] = line?.value ?? entity.summary;
  }
  const motions = [...doc.motions].sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));
  for (const motion of motions) {
    if (!motion.semanticEventId) continue;
    if (time + 1e-6 < motion.start + motion.duration) continue;
    const event = doc.events.find((item) => item.id === motion.semanticEventId);
    if (!event) continue;
    for (const change of event.stateChanges) status[change.entityId] = change.to;
  }
  return status;
}

function writeScan(heat: Float32Array, motion: Motion, local: number): void {
  const count = heat.length;
  if (count === 0) return;
  const head = local * (count + 1.5);
  for (let i = 0; i < count; i += 1) {
    const passed = head - i;
    if (passed < 0) continue;
    const wave = Math.exp(-passed * 0.45);
    if (motion.result === "miss") {
      heat[i] = -wave * (local > 0.82 ? 0.35 : 1);
    } else if (motion.cell === i && passed > 0.2) {
      heat[i] = Math.max(wave, local);
    } else {
      heat[i] = wave * 0.85;
    }
  }
  if (local >= 1) {
    heat.fill(0);
    if (motion.result === "hit" && motion.cell !== undefined && motion.cell >= 0 && motion.cell < count) {
      heat[motion.cell] = 1;
    }
  }
}

function nodePosition(doc: CausaDocument, nodeId: string | undefined): Vec3 {
  const node = doc.nodes.find((item) => item.id === nodeId);
  if (!node) return [0, 0, 0];
  return [
    node.position[0],
    node.position[1] + node.size[1] * 0.5,
    node.position[2],
  ];
}

/**
 * Pure frame function. Replays the timeline from the start so the interactive
 * player and the video encoder cannot drift apart.
 */
export function sample(doc: CausaDocument, time: number): Frame {
  const t = clamp(time, 0, Math.max(doc.duration, 0));
  const grids: Record<string, Float32Array> = {};
  for (const grid of doc.grids) {
    const heat = new Float32Array(grid.rows * grid.cols);
    if (grid.residentCell !== undefined && grid.residentCell >= 0 && grid.residentCell < heat.length) {
      heat[grid.residentCell] = 0.42;
    }
    grids[grid.id] = heat;
  }

  const pulse: Record<string, number> = {};
  for (const node of doc.nodes) pulse[node.id] = node.basePulse ?? 0;

  const packetLive = new Map<string, { position: Vec3; opacity: number }>();
  const rings: RingFrame[] = [];
  const motions = [...doc.motions].sort((a, b) => a.start - b.start || a.id.localeCompare(b.id));

  for (const motion of motions) {
    if (t < motion.start) continue;
    const local = motion.duration <= 0 ? 1 : clamp((t - motion.start) / motion.duration, 0, 1);
    if (motion.primitive === "scan" && motion.gridId && grids[motion.gridId]) {
      writeScan(grids[motion.gridId], motion, local);
      if (motion.result === "hit" && local > 0.72 && local < 1 && motion.targetId) {
        const flare = (local - 0.72) / 0.28;
        rings.push({
          position: nodePosition(doc, motion.targetId),
          scale: 0.35 + flare * 1.8,
          opacity: 1 - flare,
        });
      }
    } else if (motion.primitive === "fill" && motion.gridId && grids[motion.gridId]) {
      const heat = grids[motion.gridId];
      if (motion.cell !== undefined && motion.cell >= 0 && motion.cell < heat.length) {
        heat[motion.cell] = 0.15 + 0.75 * local;
      }
    } else if (
      (motion.primitive === "flow" || motion.primitive === "split" || motion.primitive === "merge") &&
      motion.packetId &&
      motion.pathId
    ) {
      const path = doc.paths.find((item) => item.id === motion.pathId);
      if (path) {
        packetLive.set(motion.packetId, {
          position: pointOnPolyline(path.points, local),
          opacity: 1,
        });
      }
    } else if (motion.primitive === "activate" && motion.targetId) {
      const base = pulse[motion.targetId] ?? 0;
      pulse[motion.targetId] = Math.max(base, local);
    } else if (motion.primitive === "deactivate" && motion.targetId) {
      pulse[motion.targetId] = 1 - local;
    } else if (motion.primitive === "pulse" && motion.targetId) {
      pulse[motion.targetId] = Math.sin(Math.PI * local);
      if (local > 0 && local < 1) {
        rings.push({
          position: nodePosition(doc, motion.targetId),
          scale: 0.4 + local * 1.4,
          opacity: 1 - local,
        });
      }
    }
  }

  const packets: PacketFrame[] = doc.packets.map((packet) => {
    const live = packetLive.get(packet.id);
    return {
      id: packet.id,
      position: live?.position ?? [0, 0, 0],
      opacity: live?.opacity ?? 0,
      color: packet.color,
      radius: packet.radius,
    };
  });

  const shot = sampleCameraKeys(doc.camera.keys, t);
  return {
    time: t,
    beat: beatAt(doc, t),
    camera: {
      projection: doc.camera.projection,
      position: shot.position,
      lookAt: shot.lookAt,
      fov: shot.fov,
      orthoSize: doc.camera.orthoSize,
    },
    pulse,
    grids,
    packets,
    rings,
    status: stateAt(doc, t),
  };
}
