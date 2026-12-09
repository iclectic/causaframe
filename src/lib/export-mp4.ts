import { Muxer, ArrayBufferTarget } from "mp4-muxer";
import { beatAt, sample } from "@engine/sample";
import type { CausaDocument } from "@engine/types";

export interface ExportInput {
  doc: CausaDocument;
  canvas: HTMLCanvasElement;
  labelLayer: HTMLElement;
  seek: (time: number) => void;
  width?: number;
  height?: number;
  onProgress?: (done: number, total: number) => void;
}

function paint(ctx: CanvasRenderingContext2D, doc: CausaDocument, time: number, labels: HTMLElement, width: number, height: number) {
  const beat = beatAt(doc, time);
  const frame = sample(doc, time);
  ctx.fillStyle = "rgba(6, 10, 16, 0.55)";
  ctx.fillRect(0, height - 132, width, 132);
  ctx.fillStyle = "#7ef3dd";
  ctx.font = "600 12px Geist, ui-sans-serif, sans-serif";
  ctx.fillText(beat.kicker.toUpperCase(), 36, height - 96);
  ctx.fillStyle = "#f4f7fb";
  ctx.font = "600 28px Geist, ui-sans-serif, sans-serif";
  ctx.fillText(beat.title, 36, height - 64);
  ctx.fillStyle = "#c5d2df";
  ctx.font = "16px Geist, ui-sans-serif, sans-serif";
  const body = beat.body.length > 118 ? `${beat.body.slice(0, 115)}…` : beat.body;
  ctx.fillText(body, 36, height - 36);
  ctx.fillStyle = "#f4f7fb";
  ctx.font = "700 18px Geist, ui-sans-serif, sans-serif";
  ctx.fillText("Causa", 36, 40);
  const causa = ctx.measureText("Causa").width;
  ctx.fillStyle = "#3ee0c3";
  ctx.fillText("Frame", 36 + causa, 40);

  const reading = doc.readings[0];
  if (reading) {
    const visible = reading.segments.filter((segment) => time >= segment.revealAt);
    if (visible.length) {
      const total = visible.reduce((sum, segment) => sum + segment.value, 0);
      const max = reading.segments.reduce((sum, segment) => sum + segment.value, 0) || 1;
      let x = 36;
      const y = 64;
      for (const segment of visible) {
        const w = Math.max(8, (segment.value / max) * 280);
        ctx.fillStyle = segment.color;
        ctx.fillRect(x, y, w, 10);
        x += w + 3;
      }
      ctx.fillStyle = "#d5e4ee";
      ctx.font = "13px Geist, ui-sans-serif, sans-serif";
      ctx.fillText(`${reading.title}  ${total} ${reading.unit ?? ""}`.trim(), 36, y + 28);
    }
  }

  ctx.font = "600 12px Geist, ui-sans-serif, sans-serif";
  for (const child of labels.children) {
    const el = child as HTMLElement;
    if (Number.parseFloat(el.style.opacity || "1") < 0.4) continue;
    const left = Number.parseFloat(el.style.left || "0");
    const top = Number.parseFloat(el.style.top || "0");
    ctx.fillStyle = "rgba(213, 228, 238, 0.92)";
    ctx.fillText(el.textContent ?? "", left, top);
  }
  void frame;
}

export async function exportMp4({
  doc,
  canvas,
  labelLayer,
  seek,
  width = 1280,
  height = 720,
  onProgress,
}: ExportInput): Promise<Blob> {
  if (typeof VideoEncoder === "undefined") {
    throw new Error("This browser cannot encode MP4 locally. Use npm run render:film instead.");
  }
  const codec = "avc1.42001f";
  const support = await VideoEncoder.isConfigSupported({
    codec,
    width,
    height,
    bitrate: 5_000_000,
    framerate: doc.fps,
  });
  if (!support.supported) {
    throw new Error("H.264 encoding is not available in this browser.");
  }

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    fastStart: "in-memory",
    video: { codec: "avc", width, height, frameRate: doc.fps },
  });
  const encoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (error) => {
      throw error;
    },
  });
  encoder.configure({ codec, width, height, bitrate: 5_000_000, framerate: doc.fps, avc: { format: "avc" } });

  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const ctx = out.getContext("2d");
  if (!ctx) throw new Error("Could not prepare the export frame.");

  const frames = Math.round(doc.duration * doc.fps);
  for (let index = 0; index < frames; index += 1) {
    const time = index / doc.fps;
    seek(time);
    ctx.fillStyle = "#101820";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(canvas, 0, 0, width, height);
    paint(ctx, doc, time, labelLayer, width, height);
    const videoFrame = new VideoFrame(out, {
      timestamp: Math.round((index * 1_000_000) / doc.fps),
      duration: Math.round(1_000_000 / doc.fps),
    });
    encoder.encode(videoFrame, { keyFrame: index % 30 === 0 });
    videoFrame.close();
    if (index % 4 === 0) {
      onProgress?.(index + 1, frames);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
  }
  await encoder.flush();
  encoder.close();
  muxer.finalize();
  onProgress?.(frames, frames);
  return new Blob([target.buffer], { type: "video/mp4" });
}
