"use client";

import { useEffect, useImperativeHandle, useRef, forwardRef } from "react";
import type { CausaDocument, Frame } from "@engine/types";
import type { StageHandle } from "./mount";

export interface StageApi {
  frame: (time: number) => Frame | null;
  pick: (x: number, y: number) => string | null;
  setSize: (width: number, height: number, pixelRatio: number) => void;
  resize: () => void;
  canvas: HTMLCanvasElement | null;
  labelLayer: HTMLElement | null;
}

interface StageProps {
  doc: CausaDocument;
  time: number;
  onPick: (entityId: string | null) => void;
  onReady?: () => void;
}

export const Stage = forwardRef<StageApi, StageProps>(function Stage({ doc, time, onPick, onReady }, ref) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const leaderRef = useRef<SVGSVGElement>(null);
  const handleRef = useRef<StageHandle | null>(null);
  const docRef = useRef(doc);
  const timeRef = useRef(time);
  docRef.current = doc;
  timeRef.current = time;

  useImperativeHandle(ref, () => ({
    frame: (next) => handleRef.current?.frame(next) ?? null,
    pick: (x, y) => handleRef.current?.pick(x, y) ?? null,
    setSize: (width, height, pixelRatio) => handleRef.current?.setSize(width, height, pixelRatio),
    resize: () => handleRef.current?.resize(),
    get canvas() {
      return canvasRef.current;
    },
    get labelLayer() {
      return labelRef.current;
    },
  }));

  useEffect(() => {
    const canvas = canvasRef.current;
    const labels = labelRef.current;
    const leaders = leaderRef.current;
    if (!canvas || !labels || !leaders) return;
    let dead = false;
    let handle: StageHandle | null = null;
    (async () => {
      const { mountStage } = await import("./mount");
      if (dead) return;
      handle = mountStage(canvas, labels, leaders);
      handle.resize();
      handle.sync(docRef.current);
      handle.frame(timeRef.current);
      handleRef.current = handle;
      onReady?.();
    })().catch(() => {
      if (!dead) onReady?.();
    });
    const observer = new ResizeObserver(() => handleRef.current?.resize());
    if (canvas.parentElement) observer.observe(canvas.parentElement);
    return () => {
      dead = true;
      observer.disconnect();
      handle?.dispose();
      handleRef.current = null;
    };
    // Mount once. Document updates flow through the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handle = handleRef.current;
    if (!handle) return;
    handle.sync(doc);
    handle.frame(timeRef.current);
  }, [doc]);

  useEffect(() => {
    handleRef.current?.frame(time);
  }, [time]);

  return (
    <div
      className="absolute inset-0"
      onClick={(event) => {
        const canvas = canvasRef.current;
        const handle = handleRef.current;
        if (!canvas || !handle) return;
        const rect = canvas.getBoundingClientRect();
        const x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
        const y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
        onPick(handle.pick(x, y));
      }}
    >
      <canvas ref={canvasRef} className="h-full w-full" aria-label="Three-dimensional explanation" />
      <svg ref={leaderRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />
      <div ref={labelRef} className="pointer-events-none absolute inset-0" aria-hidden />
    </div>
  );
});
