import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { sample } from "@engine/sample";
import type { CausaDocument, Frame, SceneNode } from "@engine/types";

export interface StageHandle {
  sync: (doc: CausaDocument) => void;
  frame: (time: number) => Frame | null;
  pick: (x: number, y: number) => string | null;
  setSize: (width: number, height: number, pixelRatio: number) => void;
  resize: () => void;
  dispose: () => void;
  readonly canvas: HTMLCanvasElement;
}

interface Built {
  doc: CausaDocument;
  root: THREE.Group;
  pickables: THREE.Object3D[];
  pulses: { id: string; material: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial }[];
  grids: {
    id: string;
    mesh: THREE.InstancedMesh;
    hot: THREE.Color;
    base: THREE.Color;
    miss: THREE.Color;
    scratch: THREE.Color;
  }[];
  packets: Map<string, THREE.Group>;
  trails: THREE.Mesh[];
  rings: THREE.Mesh[];
  labels: { id: string; text: string; anchor: THREE.Vector3; el: HTMLDivElement; line: SVGLineElement }[];
}

const HOT = new THREE.Color("#7ef6e4");
const BASE = new THREE.Color("#1a3d56");
const MISS = new THREE.Color("#e08b98");

function glowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(canvas);
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, "rgba(244,255,252,0.95)");
  grad.addColorStop(0.22, "rgba(90,235,205,0.55)");
  grad.addColorStop(1, "rgba(40,180,160,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function gridTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#0c1218";
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "rgba(130,170,190,0.16)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 256; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(256, i);
      ctx.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(10, 10);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeMaterial(node: SceneNode): THREE.MeshPhysicalMaterial {
  return new THREE.MeshPhysicalMaterial({
    color: node.color,
    emissive: node.emissive,
    emissiveIntensity: 0.35,
    metalness: node.metalness,
    roughness: node.roughness,
    clearcoat: node.shape === "plate" || node.shape === "core" ? 0.35 : 0.12,
    clearcoatRoughness: 0.45,
  });
}

function anchorFor(node: SceneNode): THREE.Vector3 {
  if (node.shape === "bar") {
    return new THREE.Vector3(node.position[0], node.position[1] + node.size[1] / 2 + 0.18, node.position[2]);
  }
  if (node.shape === "monolith") {
    return new THREE.Vector3(node.position[0], node.position[1] + node.size[1] + 0.12, node.position[2]);
  }
  return new THREE.Vector3(
    node.position[0] + node.size[0] / 2,
    node.position[1] + node.size[1] / 2,
    node.position[2],
  );
}

export function mountStage(
  canvas: HTMLCanvasElement,
  labelLayer: HTMLElement,
  leaderLayer: SVGSVGElement,
): StageHandle {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const perspective = new THREE.PerspectiveCamera(30, 1, 0.08, 80);
  const ortho = new THREE.OrthographicCamera(-4, 4, 3, -3, 0.1, 50);
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const clockPos = new THREE.Vector3();
  const clockLook = new THREE.Vector3();

  const hemi = new THREE.HemisphereLight("#d5ecff", "#0c141c", 0.55);
  scene.add(hemi);
  const key = new THREE.DirectionalLight("#f7fbff", 2.6);
  key.position.set(6.5, 9.5, 5.5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 28;
  key.shadow.camera.left = -8;
  key.shadow.camera.right = 8;
  key.shadow.camera.top = 8;
  key.shadow.camera.bottom = -8;
  key.shadow.bias = -0.00025;
  scene.add(key);
  const rim = new THREE.DirectionalLight("#7ad7ff", 1.35);
  rim.position.set(-6, 3.5, -4);
  scene.add(rim);
  const fill = new THREE.DirectionalLight("#89f0dc", 0.45);
  fill.position.set(-2, 6, 6);
  scene.add(fill);

  const content = new THREE.Group();
  scene.add(content);
  let built: Built | null = null;
  let width = 1;
  let height = 1;
  let pixelRatio = 1;
  let shown = 0;

  const applySize = () => {
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    perspective.aspect = width / Math.max(1, height);
    perspective.updateProjectionMatrix();
    leaderLayer.setAttribute("viewBox", `0 0 ${width} ${height}`);
    leaderLayer.setAttribute("width", String(width));
    leaderLayer.setAttribute("height", String(height));
  };

  const disposeBuilt = () => {
    if (!built) return;
    content.remove(built.root);
    built.root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const material = mesh.material;
      if (Array.isArray(material)) material.forEach((item) => item.dispose());
      else material?.dispose();
    });
    for (const label of built.labels) {
      label.el.remove();
      label.line.remove();
    }
    built = null;
  };

  const sync = (doc: CausaDocument) => {
    disposeBuilt();
    const root = new THREE.Group();
    const pickables: THREE.Object3D[] = [];
    const pulses: Built["pulses"] = [];
    const grids: Built["grids"] = [];
    const labels: Built["labels"] = [];

    if (doc.environment === "stack") {
      const disc = new THREE.Mesh(
        new THREE.CircleGeometry(8.2, 72),
        new THREE.MeshStandardMaterial({ color: "#070b10", roughness: 1, metalness: 0 }),
      );
      disc.rotation.x = -Math.PI / 2;
      disc.position.y = -0.04;
      disc.receiveShadow = true;
      root.add(disc);
    } else {
      const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(28, 28),
        new THREE.MeshStandardMaterial({ map: gridTexture(), color: "#ffffff", roughness: 1, metalness: 0 }),
      );
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.02;
      floor.receiveShadow = true;
      root.add(floor);
    }

    const glow = glowTexture();
    for (const node of doc.nodes) {
      const material = makeMaterial(node);
      material.userData.baseIntensity = node.shape === "core" ? 0.55 : 0.22;
      let mesh: THREE.Mesh;
      const edge = Math.min(node.size[0], node.size[1], node.size[2]);
      const radius = Math.max(0.01, Math.min(0.09, edge * 0.28));
      if (node.shape === "sphere") {
        mesh = new THREE.Mesh(new THREE.SphereGeometry(node.size[0] / 2, 32, 24), material);
      } else {
        mesh = new THREE.Mesh(
          new RoundedBoxGeometry(node.size[0], Math.max(node.size[1], 0.05), node.size[2], 3, radius),
          material,
        );
      }
      mesh.position.set(node.position[0], node.position[1], node.position[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.entityId = node.entityId ?? node.id;
      root.add(mesh);
      pickables.push(mesh);
      pulses.push({ id: node.id, material });

      if (node.shape === "core") {
        const radius = node.size[0] * 0.12;
        const sphereMat = new THREE.MeshStandardMaterial({
          color: "#f4fffc",
          emissive: "#b8fff4",
          emissiveIntensity: 1.4,
          roughness: 0.18,
          metalness: 0.05,
        });
        sphereMat.userData.baseIntensity = 1.15;
        const sphere = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 24), sphereMat);
        sphere.position.set(node.position[0], node.position[1] + node.size[1] / 2 + radius * 0.72, node.position[2]);
        sphere.userData.entityId = node.entityId ?? node.id;
        root.add(sphere);
        pickables.push(sphere);
        pulses.push({ id: node.id, material: sphereMat });
        const sprite = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
        );
        sprite.position.copy(sphere.position);
        sprite.scale.setScalar(1.25);
        sprite.userData.coreGlow = node.id;
        root.add(sprite);
      }

      if (node.shape === "monolith") {
        const lamp = new THREE.Mesh(
          new THREE.SphereGeometry(0.08, 16, 12),
          new THREE.MeshStandardMaterial({ color: "#d9fff6", emissive: "#7ef3dd", emissiveIntensity: 0.4 }),
        );
        (lamp.material as THREE.MeshStandardMaterial).userData.baseIntensity = 0.35;
        lamp.position.set(node.position[0], node.position[1] + node.size[1] / 2 + 0.1, node.position[2]);
        lamp.userData.lamp = node.id;
        root.add(lamp);
        pulses.push({ id: node.id, material: lamp.material as THREE.MeshStandardMaterial });
      }

      if (node.label) {
        const el = document.createElement("div");
        el.className = "cf-label";
        const above = doc.pattern !== "layered-hierarchy";
        el.style.transform = above ? "translate(-50%, -145%)" : "translateY(-50%)";
        el.textContent = node.label;
        labelLayer.appendChild(el);
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("stroke", "rgba(190,220,230,0.55)");
        line.setAttribute("stroke-width", "1");
        leaderLayer.appendChild(line);
        labels.push({ id: node.id, text: node.label, anchor: anchorFor(node), el, line });
      }
    }

    for (const grid of doc.grids) {
      const node = doc.nodes.find((item) => item.id === grid.nodeId);
      if (!node) continue;
      const count = grid.rows * grid.cols;
      const geo = new THREE.BoxGeometry(grid.cell[0], grid.cell[1], grid.cell[2]);
      const material = new THREE.MeshStandardMaterial({
        color: "#ffffff",
        roughness: 0.48,
        metalness: 0.08,
        emissive: "#071820",
        emissiveIntensity: 0.25,
      });
      const mesh = new THREE.InstancedMesh(geo, material, count);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
      const dummy = new THREE.Object3D();
      const stepX = grid.cell[0] + grid.gap;
      const stepZ = grid.cell[2] + grid.gap;
      for (let row = 0; row < grid.rows; row += 1) {
        for (let col = 0; col < grid.cols; col += 1) {
          const index = row * grid.cols + col;
          dummy.position.set(
            node.position[0] + (col - (grid.cols - 1) / 2) * stepX,
            node.position[1] + node.size[1] / 2 + grid.cell[1] / 2 + 0.01,
            node.position[2] + (row - (grid.rows - 1) / 2) * stepZ,
          );
          dummy.updateMatrix();
          mesh.setMatrixAt(index, dummy.matrix);
        }
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.frustumCulled = false;
      root.add(mesh);
      grids.push({
        id: grid.id,
        mesh,
        hot: HOT.clone(),
        base: new THREE.Color(grid.base || BASE),
        miss: MISS.clone(),
        scratch: new THREE.Color(),
      });
    }

    const packets = new Map<string, THREE.Group>();
    for (const packet of doc.packets) {
      const group = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({
        color: packet.color,
        emissive: "#bfffed",
        emissiveIntensity: 2,
        roughness: 0.2,
      });
      group.add(new THREE.Mesh(new THREE.SphereGeometry(packet.radius, 24, 16), mat));
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      sprite.scale.setScalar(packet.radius * 7);
      group.add(sprite);
      group.visible = false;
      root.add(group);
      packets.set(packet.id, group);
    }

    const trails: THREE.Mesh[] = [];
    for (let i = 0; i < 8; i += 1) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.045, 12, 10),
        new THREE.MeshBasicMaterial({ color: "#d9fff6", transparent: true, opacity: 0.3, depthWrite: false }),
      );
      mesh.visible = false;
      root.add(mesh);
      trails.push(mesh);
    }

    const rings: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i += 1) {
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.018, 8, 64),
        new THREE.MeshBasicMaterial({
          color: "#bffff2",
          transparent: true,
          opacity: 0.8,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      mesh.rotation.x = Math.PI / 2;
      mesh.visible = false;
      root.add(mesh);
      rings.push(mesh);
    }

    content.add(root);
    built = { doc, root, pickables, pulses, grids, packets, trails, rings, labels };
  };

  const projectLabels = (camera: THREE.Camera, frame: Frame) => {
    if (!built) return;
    const distance = clockPos.distanceTo(clockLook);
    const stacked = built.doc.pattern === "layered-hierarchy";
    const show = !stacked || distance > 7.2;
    const column = width - 156;
    const placed: { el: HTMLDivElement; line: SVGLineElement; y: number; ax: number; ay: number }[] = [];
    for (const label of built.labels) {
      const projected = label.anchor.clone().project(camera);
      const visible = show && projected.z < 1;
      const ax = (projected.x * 0.5 + 0.5) * width;
      const ay = (-projected.y * 0.5 + 0.5) * height;
      label.el.style.opacity = visible ? "1" : "0";
      label.line.style.opacity = visible && stacked ? "1" : "0";
      if (!visible) continue;
      if (!stacked) {
        label.el.style.left = `${ax}px`;
        label.el.style.top = `${ay}px`;
        continue;
      }
      placed.push({ el: label.el, line: label.line, y: ay, ax, ay });
    }
    placed.sort((a, b) => a.y - b.y);
    for (let i = 1; i < placed.length; i += 1) {
      if (placed[i].y - placed[i - 1].y < 26) placed[i].y = placed[i - 1].y + 26;
    }
    for (const item of placed) item.y = Math.min(height - 16, Math.max(16, item.y));
    for (const item of placed) {
      item.el.style.left = `${column}px`;
      item.el.style.top = `${item.y}px`;
      item.line.setAttribute("x1", String(item.ax));
      item.line.setAttribute("y1", String(item.ay));
      item.line.setAttribute("x2", String(column - 10));
      item.line.setAttribute("y2", String(item.y));
    }
    void frame;
  };

  const frameAt = (time: number): Frame | null => {
    if (!built) return null;
    const frame = sample(built.doc, time);
    const camera = frame.camera.projection === "orthographic" ? ortho : perspective;
    if (frame.camera.projection === "orthographic") {
      const aspect = width / Math.max(1, height);
      const half = frame.camera.orthoSize;
      ortho.left = -half * aspect;
      ortho.right = half * aspect;
      ortho.top = half;
      ortho.bottom = -half;
      ortho.updateProjectionMatrix();
    } else {
      perspective.fov = frame.camera.fov;
      perspective.updateProjectionMatrix();
    }
    clockPos.set(frame.camera.position[0], frame.camera.position[1], frame.camera.position[2]);
    clockLook.set(frame.camera.lookAt[0], frame.camera.lookAt[1], frame.camera.lookAt[2]);
    camera.position.copy(clockPos);
    camera.lookAt(clockLook);

    for (const pulse of built.pulses) {
      const amount = frame.pulse[pulse.id] ?? 0;
      const base = (pulse.material.userData.baseIntensity as number | undefined) ?? 0.22;
      pulse.material.emissiveIntensity = base + amount * 1.7;
    }
    built.root.traverse((obj) => {
      const sprite = obj as THREE.Sprite;
      if (sprite.userData.coreGlow) {
        const amount = frame.pulse[sprite.userData.coreGlow as string] ?? 0.3;
        sprite.scale.setScalar(1.05 + amount * 0.7);
      }
    });

    for (const grid of built.grids) {
      const heat = frame.grids[grid.id];
      if (!heat || !grid.mesh.instanceColor) continue;
      for (let i = 0; i < heat.length; i += 1) {
        const value = heat[i];
        if (value >= 0) grid.scratch.copy(grid.base).lerp(grid.hot, Math.min(1, value * 0.9));
        else grid.scratch.copy(grid.base).lerp(grid.miss, Math.min(1, -value));
        if (value > 0.92) {
          grid.scratch.r += 0.25;
          grid.scratch.g += 0.4;
          grid.scratch.b += 0.35;
        }
        grid.mesh.setColorAt(i, grid.scratch);
      }
      grid.mesh.instanceColor.needsUpdate = true;
    }

    let trail = 0;
    for (const packet of frame.packets) {
      const group = built.packets.get(packet.id);
      if (!group) continue;
      group.visible = packet.opacity > 0.01;
      group.position.set(packet.position[0], packet.position[1], packet.position[2]);
      if (group.visible) {
        for (let step = 1; step <= 6 && trail < built.trails.length; step += 1) {
          const past = sample(built.doc, time - step * 0.05);
          const earlier = past.packets.find((item) => item.id === packet.id);
          const dot = built.trails[trail];
          trail += 1;
          if (!earlier || earlier.opacity < 0.5) {
            dot.visible = false;
            continue;
          }
          dot.visible = true;
          dot.position.set(earlier.position[0], earlier.position[1], earlier.position[2]);
          (dot.material as THREE.MeshBasicMaterial).opacity = 0.28 * (1 - step / 7);
          dot.scale.setScalar(1 - step * 0.08);
        }
      }
    }
    for (; trail < built.trails.length; trail += 1) built.trails[trail].visible = false;

    built.rings.forEach((ring, index) => {
      const data = frame.rings[index];
      if (!data) {
        ring.visible = false;
        return;
      }
      ring.visible = true;
      ring.position.set(data.position[0], data.position[1], data.position[2]);
      ring.scale.setScalar(data.scale);
      (ring.material as THREE.MeshBasicMaterial).opacity = data.opacity;
    });

    shown = time;
    camera.updateMatrixWorld(true);
    renderer.render(scene, camera);
    projectLabels(camera, frame);
    return frame;
  };

  const repaint = () => {
    applySize();
    if (built) frameAt(shown);
  };

  applySize();

  return {
    canvas,
    sync,
    frame: frameAt,
    pick(x, y) {
      if (!built) return null;
      pointer.set(x, y);
      const camera = built.doc.camera.projection === "orthographic" ? ortho : perspective;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(built.pickables, false);
      const id = hits[0]?.object.userData.entityId;
      return typeof id === "string" ? id : null;
    },
    setSize(nextWidth, nextHeight, nextRatio) {
      width = Math.max(1, nextWidth);
      height = Math.max(1, nextHeight);
      pixelRatio = nextRatio;
      repaint();
    },
    resize() {
      const rect = canvas.parentElement?.getBoundingClientRect();
      if (!rect) return;
      const nextWidth = Math.max(1, rect.width);
      const nextHeight = Math.max(1, rect.height);
      const nextRatio = Math.min(2, window.devicePixelRatio || 1);
      if (nextWidth === width && nextHeight === height && nextRatio === pixelRatio && built) return;
      width = nextWidth;
      height = nextHeight;
      pixelRatio = nextRatio;
      repaint();
    },
    dispose() {
      disposeBuilt();
      renderer.dispose();
    },
  };
}
