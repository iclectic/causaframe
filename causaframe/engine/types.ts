/** CausaFrame scene document. One file drives the player and the video. */

export const FORMAT = "causaframe" as const;
export const FORMAT_VERSION = "1.0.0" as const;

export type Vec3 = [number, number, number];

export type EvidenceClass =
  | "stated"
  | "derived"
  | "metaphor"
  | "assumption"
  | "uncertain";

export type PatternId =
  | "layered-hierarchy"
  | "pipeline"
  | "spatial-network"
  | "directed-flow"
  | "exploded-assembly"
  | "branching"
  | "nested-systems"
  | "spatial-chart"
  | "cross-section";

export type Primitive =
  | "flow"
  | "scan"
  | "fill"
  | "pulse"
  | "activate"
  | "deactivate"
  | "split"
  | "merge"
  | "reveal"
  | "wait";

export interface SourceRef {
  id: string;
  locator: string;
  excerpt?: string;
}

export interface Attribute {
  key: string;
  value: string;
  unit?: string;
  evidence: EvidenceClass;
}

export interface Entity {
  id: string;
  name: string;
  kind: "component" | "actor" | "resource" | "data" | "concept" | "quantity";
  summary: string;
  attributes: Attribute[];
  evidence: EvidenceClass;
  sourceIds: string[];
}

export interface Relation {
  id: string;
  type:
    | "contains"
    | "backed-by"
    | "flows-to"
    | "calls"
    | "depends-on"
    | "causes"
    | "precedes"
    | "joins"
    | "measures";
  sourceId: string;
  targetId: string;
  evidence: EvidenceClass;
  sourceIds: string[];
  note?: string;
}

export interface StateChange {
  entityId: string;
  attribute: string;
  to: string;
}

export interface SemanticEvent {
  id: string;
  type: string;
  sourceId?: string;
  targetId?: string;
  trigger?: string;
  preconditions: string[];
  dependencies: string[];
  stateChanges: StateChange[];
  evidence: EvidenceClass;
  sourceIds: string[];
  rule?: string;
}

export interface Assumption {
  id: string;
  text: string;
  evidence: EvidenceClass;
}

export interface SceneNode {
  id: string;
  entityId?: string;
  shape: "plate" | "core" | "monolith" | "bar" | "sphere";
  position: Vec3;
  /** width, height, depth */
  size: Vec3;
  color: string;
  emissive: string;
  metalness: number;
  roughness: number;
  label?: string;
  basePulse?: number;
  /** Bar and chart values, in source units. */
  value?: number;
  unit?: string;
}

export interface CellGrid {
  id: string;
  nodeId: string;
  rows: number;
  cols: number;
  /** Cell that stands for a resident line before the story starts. */
  residentCell?: number;
  cell: [number, number, number];
  gap: number;
  base: string;
}

export interface PathDef {
  id: string;
  points: Vec3[];
  color: string;
}

export interface PacketDef {
  id: string;
  color: string;
  radius: number;
}

export type CameraMode = "hero" | "close" | "wide" | "follow";

export interface Beat {
  id: string;
  kicker: string;
  title: string;
  body: string;
  start: number;
  end: number;
  focusIds: string[];
  camera: CameraMode;
  eventIds: string[];
}

export interface Motion {
  id: string;
  primitive: Primitive;
  start: number;
  duration: number;
  semanticEventId?: string;
  decorative: boolean;
  evidence: EvidenceClass;
  packetId?: string;
  pathId?: string;
  gridId?: string;
  targetId?: string;
  result?: "hit" | "miss";
  cell?: number;
}

export interface CameraKey {
  t: number;
  position: Vec3;
  lookAt: Vec3;
  fov: number;
}

export interface CameraTrack {
  projection: "perspective" | "orthographic";
  fov: number;
  /** Half-height of the orthographic frustum, in world units. */
  orthoSize: number;
  keys: CameraKey[];
}

export interface ReadingSegment {
  label: string;
  value: number;
  color: string;
  revealAt: number;
  note?: string;
}

export interface Reading {
  id: string;
  title: string;
  unit?: string;
  segments: ReadingSegment[];
}

export interface ParameterOption {
  value: string;
  label: string;
}

export interface ParameterDef {
  id: string;
  label: string;
  kind: "select";
  value: string;
  options: ParameterOption[];
}

export interface Issue {
  level: "error" | "warning";
  code: string;
  message: string;
}

export interface CausaDocument {
  format: typeof FORMAT;
  version: typeof FORMAT_VERSION;
  id: string;
  title: string;
  kicker: string;
  summary: string;
  disclaimer: string;
  pattern: PatternId;
  metaphor: { active: boolean; statement: string };
  environment: "stack" | "floor";
  model: { id: string; assumptions: Assumption[] };
  duration: number;
  fps: number;
  sources: SourceRef[];
  entities: Entity[];
  relations: Relation[];
  events: SemanticEvent[];
  nodes: SceneNode[];
  grids: CellGrid[];
  paths: PathDef[];
  packets: PacketDef[];
  beats: Beat[];
  motions: Motion[];
  camera: CameraTrack;
  readings: Reading[];
  parameters: ParameterDef[];
  issues: Issue[];
}

export interface PacketFrame {
  id: string;
  position: Vec3;
  opacity: number;
  color: string;
  radius: number;
}

export interface RingFrame {
  position: Vec3;
  scale: number;
  opacity: number;
}

export interface Frame {
  time: number;
  beat: Beat;
  camera: {
    projection: CameraTrack["projection"];
    position: Vec3;
    lookAt: Vec3;
    fov: number;
    orthoSize: number;
  };
  pulse: Record<string, number>;
  grids: Record<string, Float32Array>;
  packets: PacketFrame[];
  rings: RingFrame[];
  status: Record<string, string>;
}
