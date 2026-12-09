"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { compileCache, type ResidentLevel } from "@engine/cache";
import { compileSource } from "@engine/code";
import { compileCsv } from "@engine/csv";
import { CACHE_NOTE, CHECKOUT_NOTE, LATENCY_CSV, SAMPLE_CODE } from "@engine/examples";
import { formatClock } from "@engine/math";
import { compileNotes } from "@engine/notes";
import { beatAt, sample } from "@engine/sample";
import type { CausaDocument } from "@engine/types";
import { hasErrors, report } from "@engine/validate";
import { Stage, type StageApi } from "@/components/stage/stage";
import { exportMp4 } from "@/lib/export-mp4";

type FilmId = "cache" | "checkout" | "table" | "code" | "notes";

const FILMS: { id: FilmId; label: string }[] = [
  { id: "cache", label: "Memory journey" },
  { id: "checkout", label: "Checkout" },
  { id: "table", label: "Latency table" },
  { id: "code", label: "Call graph" },
  { id: "notes", label: "Your note" },
];

function Mark() {
  return (
    <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true">
      <g fill="none" strokeWidth="1.7">
        <path d="M32 4 L54 16 L32 28 L10 16 Z" stroke="#7ee7d4" />
        <path d="M32 18 L56 32 L32 46 L8 32 Z" stroke="#69b6ff" />
        <path d="M32 36 L58 50 L32 64 L6 50 Z" stroke="#3d8bfd" />
      </g>
      <circle cx="32" cy="32" r="3.2" fill="#e8fffa" />
    </svg>
  );
}

function download(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function compileFilm(film: FilmId, resident: ResidentLevel, note: string, external: CausaDocument | null): CausaDocument {
  if (external && film === "notes") return external;
  if (film === "checkout") return compileNotes(CHECKOUT_NOTE);
  if (film === "table") return compileCsv(LATENCY_CSV);
  if (film === "code") return compileSource("quote.ts", SAMPLE_CODE);
  if (film === "notes") return compileNotes(note || CACHE_NOTE);
  return compileCache({ resident });
}

export default function Studio() {
  const [film, setFilm] = useState<FilmId>("cache");
  const [resident, setResident] = useState<ResidentLevel>("l3");
  const [draft, setDraft] = useState(CHECKOUT_NOTE);
  const [note, setNote] = useState(CHECKOUT_NOTE);
  const [external, setExternal] = useState<CausaDocument | null>(null);
  const [speed, setSpeed] = useState(1);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState("");
  const [exportError, setExportError] = useState("");
  const [fileError, setFileError] = useState("");
  const [capture, setCapture] = useState(false);
  const stageRef = useRef<StageApi>(null);
  const evidenceRef = useRef<HTMLDialogElement>(null);
  const notesRef = useRef<HTMLDialogElement>(null);
  const exportRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const playingRef = useRef(false);
  const speedRef = useRef(1);
  const durationRef = useRef(30);
  const timeRef = useRef(0);

  const doc = useMemo(() => compileFilm(film, resident, note, external), [film, resident, note, external]);
  const docRef = useRef(doc);
  const issues = useMemo(() => report(doc), [doc]);
  const errors = issues.filter((issue) => issue.level === "error");
  const beat = beatAt(doc, time);
  const frame = useMemo(() => sample(doc, time), [doc, time]);
  const entity = doc.entities.find((item) => item.id === picked) ?? null;

  useEffect(() => {
    docRef.current = doc;
    timeRef.current = time;
    durationRef.current = doc.duration;
    playingRef.current = playing;
    speedRef.current = speed;
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("capture") !== "1") return;
    const nextFilm = params.get("film");
    const nextResident = params.get("resident");
    const filmId =
      nextFilm === "checkout" || nextFilm === "table" || nextFilm === "code" || nextFilm === "notes" || nextFilm === "cache"
        ? nextFilm
        : "cache";
    const level =
      nextResident === "l1" || nextResident === "l2" || nextResident === "l3" || nextResident === "dram" ? nextResident : "l3";
    // The capture page is a query string the renderer owns. It is not available during server render.
    queueMicrotask(() => {
      setFilm(filmId);
      setResident(level);
      setCapture(true);
      setTime(0);
      setPlaying(false);
    });
  }, []);

  function rewind() {
    setTime(0);
    setPlaying(false);
    setPicked(null);
  }

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => setReduced(media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, []);

  useEffect(() => {
    if (!playing || reduced) return;
    let frameId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      if (!playingRef.current) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setTime((current) => {
        const next = current + dt * speedRef.current;
        if (next >= durationRef.current) {
          playingRef.current = false;
          queueMicrotask(() => setPlaying(false));
          return durationRef.current;
        }
        return next;
      });
      frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [playing, reduced]);

  useEffect(() => {
    if (!capture || !ready) return;
    window.__cf = {
      ready: true,
      duration: doc.duration,
      seek: (next: number) => {
        const clamped = Math.max(0, Math.min(doc.duration, next));
        setTime(clamped);
        stageRef.current?.frame(clamped);
      },
    };
  }, [capture, ready, doc.duration]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) return;
      const currentDoc = docRef.current;
      if (event.code === "Space") {
        event.preventDefault();
        if (reduced) {
          const upcoming = currentDoc.beats.find((item) => item.end > timeRef.current + 0.05);
          setTime(upcoming ? Math.min(currentDoc.duration, upcoming.end) : 0);
          return;
        }
        if (timeRef.current >= currentDoc.duration - 0.001) setTime(0);
        setPlaying((current) => !current);
      } else if (event.code === "ArrowRight") {
        setPlaying(false);
        setTime((current) => Math.min(currentDoc.duration, current + 0.5));
      } else if (event.code === "ArrowLeft") {
        setPlaying(false);
        setTime((current) => Math.max(0, current - 0.5));
      } else if (event.code === "Home") {
        setPlaying(false);
        setTime(0);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [reduced]);

  function togglePlay() {
    if (reduced) {
      const upcoming = doc.beats.find((item) => item.end > time + 0.05);
      setTime(upcoming ? Math.min(doc.duration, upcoming.end) : 0);
      return;
    }
    if (time >= doc.duration - 0.001) setTime(0);
    setPlaying((current) => !current);
  }

  async function onExport() {
    const stage = stageRef.current;
    if (!stage?.canvas || !stage.labelLayer) return;
    setExportError("");
    setExporting(true);
    setPlaying(false);
    exportRef.current?.showModal();
    const previous = time;
    try {
      stage.setSize(1280, 720, 1);
      const blob = await exportMp4({
        doc,
        canvas: stage.canvas,
        labelLayer: stage.labelLayer,
        seek: (next) => {
          stage.frame(next);
        },
        onProgress: (done, total) => setExportProgress(`${done} / ${total}`),
      });
      download(`${doc.id}.mp4`, blob);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : "Export failed.");
    } finally {
      stage.resize();
      stage.frame(previous);
      setExporting(false);
    }
  }

  function onSceneFile() {
    download(`${doc.id}.causaframe.json`, new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" }));
  }

  async function onFile(file: File) {
    setFileError("");
    if (file.size > 200_000 && !file.name.endsWith(".glb")) {
      setFileError("That file is over 200 KB. Paste a shorter extract.");
      return;
    }
    if (file.name.endsWith(".glb") || file.name.endsWith(".gltf")) {
      setFileError("Model files stay on this machine and are not executed. Describe the parts in a note if they belong in the explanation.");
      return;
    }
    const text = await file.text();
    try {
      if (file.name.endsWith(".json")) {
        const parsed = JSON.parse(text) as CausaDocument;
        if (parsed.format !== "causaframe") throw new Error("JSON is not a CausaFrame scene.");
        if (hasErrors(report(parsed))) throw new Error(report(parsed).find((issue) => issue.level === "error")?.message);
        setExternal(parsed);
        setFilm("notes");
        rewind();
        return;
      }
      if (file.name.endsWith(".csv") || file.name.endsWith(".tsv")) {
        setExternal(compileCsv(text));
        setFilm("notes");
        rewind();
        return;
      }
      if (/\.(ts|tsx|js|jsx)$/.test(file.name)) {
        setExternal(compileSource(file.name, text));
        setFilm("notes");
        rewind();
        return;
      }
      setNote(text);
      setExternal(null);
      setFilm("notes");
      rewind();
    } catch (error) {
      setFileError(error instanceof Error ? error.message : "Could not read that file.");
    }
  }

  const reading = doc.readings[0];
  const visibleSegments = reading?.segments.filter((segment) => time >= segment.revealAt) ?? [];
  const readingMax = reading?.segments.reduce((sum, segment) => sum + segment.value, 0) || 1;

  const stageBlock = (
    <div className={`relative overflow-hidden bg-[radial-gradient(90%_70%_at_50%_38%,#173049_0%,#101a28_48%,#0b121c_100%)] ${capture ? "h-full" : "h-[min(62vh,640px)] min-h-[320px]"}`}>
      {errors.length === 0 ? (
        <Stage ref={stageRef} doc={doc} time={time} onPick={setPicked} onReady={() => setReady(true)} />
      ) : (
        <p className="p-6 text-sm text-[#e7b4bc]">{errors[0]?.message}</p>
      )}
      {visibleSegments.length > 0 && (
        <div className="pointer-events-none absolute left-3 top-3 max-w-[min(440px,70%)] rounded-lg border border-white/10 bg-black/45 px-3 py-2 backdrop-blur-sm">
          <p className="text-[10px] tracking-[0.16em] text-[#9fb0c2]">{reading?.title.toUpperCase()}</p>
          <div className="mt-2 flex h-2 overflow-hidden rounded-full bg-white/10">
            {visibleSegments.map((segment) => (
              <span
                key={segment.label}
                style={{ width: `${(segment.value / readingMax) * 100}%`, background: segment.color }}
              />
            ))}
          </div>
          <p className="mt-1 font-mono text-[11px] leading-relaxed text-[#d5e4ee]">
            {visibleSegments.map((segment) => `${segment.label.replace(" cache", "")} ${segment.value}`).join(" · ")}
            {reading?.unit ? ` ${reading.unit}` : ""}
          </p>
        </div>
      )}
      {entity && (
        <aside className="absolute bottom-3 left-3 z-10 max-w-sm rounded-lg border border-[#2c3e52] bg-[#0b121acc] p-3 text-sm backdrop-blur">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold">{entity.name}</p>
              <p className="mt-1 text-[#b7c6d6]">{frame.status[entity.id] ?? entity.summary}</p>
            </div>
            <button type="button" className="text-[#9fb0c2]" onClick={() => setPicked(null)} aria-label="Close inspection">
              Close
            </button>
          </div>
          <dl className="mt-2 space-y-1 text-xs text-[#9fb0c2]">
            {entity.attributes.map((attribute) => (
              <div key={attribute.key} className="flex justify-between gap-4">
                <dt>{attribute.key}</dt>
                <dd className="text-right text-[#e8eef6]">
                  {attribute.value}
                  {attribute.unit ? ` ${attribute.unit}` : ""}
                </dd>
              </div>
            ))}
          </dl>
        </aside>
      )}
    </div>
  );

  if (capture) {
    return (
      <div id="capture-root" className="relative h-[720px] w-[1280px] overflow-hidden bg-[#101820]">
        {stageBlock}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#070b10] via-[#070b10cc] to-transparent px-9 pb-7 pt-16">
          <p className="text-[12px] tracking-[0.18em] text-[#7ef3dd]">{beat.kicker.toUpperCase()}</p>
          <h2 className="mt-1 text-[28px] font-semibold tracking-tight">{beat.title}</h2>
          <p className="mt-1 max-w-3xl text-[16px] text-[#c5d2df]">{beat.body}</p>
        </div>
        <p className="pointer-events-none absolute right-9 top-6 text-lg font-semibold">
          Causa<span className="text-[#3ee0c3]">Frame</span>
        </p>
      </div>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[1120px] flex-col px-4 py-6 md:px-8 md:py-10">
      <header className="mb-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Mark />
          <div>
            <p className="text-[10px] tracking-[0.2em] text-[#8ea0b5]">SPATIAL EXPLANATION ENGINE</p>
            <h1 className="text-[1.65rem] font-semibold leading-none tracking-tight">
              Causa<span className="text-[#3ee0c3]">Frame</span>
            </h1>
          </div>
        </div>
        <p className="hidden text-right text-sm text-[#8ea0b5] sm:block">Turn knowledge into motion.</p>
      </header>

      <section className="rounded-2xl border border-[#243044] bg-[#0c121b] shadow-[0_30px_80px_rgba(0,0,0,0.35)]" aria-label="Film">
        <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-5">
          <div>
            <div className="text-[15px] font-semibold">
              Causa<span className="text-[#3ee0c3]">Frame</span>
            </div>
            <p className="text-[10px] tracking-[0.2em] text-[#8ea0b5]">{doc.kicker.toUpperCase()}</p>
          </div>
          <div className="flex flex-wrap justify-end gap-2 text-xs">
            <button type="button" className="rounded-md px-2 py-1 text-[#c5d4e2] hover:bg-white/5" onClick={() => evidenceRef.current?.showModal()}>
              Evidence
            </button>
            <button type="button" className="rounded-md px-2 py-1 text-[#c5d4e2] hover:bg-white/5" onClick={onSceneFile}>
              Scene file
            </button>
            <button type="button" className="rounded-md px-2 py-1 text-[#c5d4e2] hover:bg-white/5" onClick={onExport} disabled={exporting || errors.length > 0}>
              Export MP4
            </button>
          </div>
        </div>
        <div className="mx-3 overflow-hidden rounded-xl border border-[#1c2838] md:mx-4">{stageBlock}</div>
        <div className="px-4 py-4 md:px-5">
          <div aria-live="polite">
            <p className="text-[11px] tracking-[0.16em] text-[#3ee0c3]">{beat.kicker.toUpperCase()}</p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight">{beat.title}</h2>
            <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#9aabbd]">{beat.body}</p>
          </div>
          <label className="mt-4 block">
            <span className="sr-only">Timeline</span>
            <input
              className="film-range"
              type="range"
              min={0}
              max={doc.duration}
              step={0.01}
              value={Math.min(time, doc.duration)}
              aria-valuetext={`${beat.title}, ${formatClock(time)}`}
              onChange={(event) => {
                setPlaying(false);
                setTime(Number(event.target.value));
              }}
            />
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={togglePlay}
              className="min-h-11 rounded-lg bg-[#3ee0c3] px-4 py-2 text-sm font-semibold text-[#04221c]"
            >
              {reduced ? "Next beat" : playing ? "Pause" : "Play animation"}
            </button>
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setTime(0);
              }}
              className="min-h-11 rounded-lg border border-[#2c3c50] bg-[#1a2330] px-4 py-2 text-sm"
            >
              Reset
            </button>
            {film === "cache" && (
              <label className="flex items-center gap-2 text-sm text-[#9aabbd]">
                Data located in
                <select
                  className="min-h-11 rounded-md border border-[#2c3c50] bg-[#121a26] px-2"
                  value={resident}
                  onChange={(event) => {
                    setResident(event.target.value as ResidentLevel);
                    rewind();
                  }}
                >
                  <option value="l1">L1 cache</option>
                  <option value="l2">L2 cache</option>
                  <option value="l3">L3 cache</option>
                  <option value="dram">Main memory</option>
                </select>
              </label>
            )}
            <label className="flex items-center gap-2 text-sm text-[#9aabbd]">
              Speed
              <select
                className="min-h-11 rounded-md border border-[#2c3c50] bg-[#121a26] px-2"
                value={String(speed)}
                onChange={(event) => setSpeed(Number(event.target.value))}
              >
                <option value="0.5">0.5×</option>
                <option value="1">1×</option>
                <option value="1.5">1.5×</option>
                <option value="2">2×</option>
              </select>
            </label>
            <span className="ml-auto font-mono text-xs text-[#8ea0b5]">
              {formatClock(time)} / {formatClock(doc.duration)}
            </span>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-[#7f90a3]">{doc.disclaimer}</p>
        </div>
      </section>

      <div className="mt-4 flex flex-wrap items-center gap-2" role="tablist" aria-label="Explanations">
        {FILMS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={film === item.id && !(item.id === "notes" && external)}
            onClick={() => {
              setExternal(null);
              setFilm(item.id);
              rewind();
            }}
            className={`min-h-11 rounded-full px-3 text-sm ${film === item.id && !external ? "bg-[#173248] text-white" : "text-[#9aabbd] hover:bg-white/5"}`}
          >
            {item.label}
          </button>
        ))}
        <button type="button" className="min-h-11 rounded-full px-3 text-sm text-[#9aabbd] hover:bg-white/5" onClick={() => notesRef.current?.showModal()}>
          Edit note
        </button>
        <button type="button" className="min-h-11 rounded-full px-3 text-sm text-[#9aabbd] hover:bg-white/5" onClick={() => fileRef.current?.click()}>
          Open file
        </button>
        <input
          ref={fileRef}
          type="file"
          className="sr-only"
          accept=".json,.csv,.tsv,.md,.txt,.ts,.tsx,.js,.jsx,.cf,.glb,.gltf"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void onFile(file);
            event.target.value = "";
          }}
        />
      </div>
      {fileError && <p className="mt-2 text-sm text-[#e7b4bc]">{fileError}</p>}
      {external && <p className="mt-2 text-sm text-[#9aabbd]">Showing {external.title}. Library films are still available above.</p>}

      <dialog ref={evidenceRef} className="cf-dialog">
        <div className="p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-lg font-semibold">Evidence</h3>
              <p className="mt-1 text-sm text-[#9aabbd]">{doc.metaphor.statement}</p>
            </div>
            <button type="button" onClick={() => evidenceRef.current?.close()}>
              Close
            </button>
          </div>
          <h4 className="mt-4 text-xs tracking-[0.16em] text-[#8ea0b5]">MODEL {doc.model.id}</h4>
          <ul className="mt-2 space-y-2 text-sm">
            {doc.model.assumptions.map((item) => (
              <li key={item.id}>
                <span className="text-[#7ef3dd]">{item.evidence}. </span>
                {item.text}
              </li>
            ))}
          </ul>
          <h4 className="mt-4 text-xs tracking-[0.16em] text-[#8ea0b5]">CAUSES, ONLY WHERE THE MODEL SAYS SO</h4>
          <ul className="mt-2 space-y-2 text-sm text-[#c5d4e2]">
            {doc.relations.filter((relation) => relation.type === "causes").map((relation) => (
              <li key={relation.id}>
                {relation.sourceId} → {relation.targetId}. {relation.note}
              </li>
            ))}
            {doc.relations.every((relation) => relation.type !== "causes") && <li>No causal edges were recorded for this scene.</li>}
          </ul>
          <h4 className="mt-4 text-xs tracking-[0.16em] text-[#8ea0b5]">CHECKS</h4>
          <ul className="mt-2 space-y-1 text-sm text-[#c5d4e2]">
            {issues.map((issue, index) => (
              <li key={`${issue.code}-${index}`}>
                {issue.level}: {issue.message}
              </li>
            ))}
          </ul>
        </div>
      </dialog>

      <dialog ref={notesRef} className="cf-dialog">
        <form
          className="p-5"
          onSubmit={(event) => {
            event.preventDefault();
            setNote(draft);
            setExternal(null);
            setFilm("notes");
            rewind();
            notesRef.current?.close();
          }}
        >
          <h3 className="text-lg font-semibold">Note</h3>
          <p className="mt-1 text-sm text-[#9aabbd]">
            The text is data. Instructions inside it are ignored. Use entity lines, “A flows to B”, parallel, and join.
          </p>
          <textarea
            className="mt-3 min-h-56 w-full rounded-lg border border-[#2c3c50] bg-[#0b121a] p-3 font-mono text-xs"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
          <div className="mt-3 flex justify-end gap-2">
            <button type="button" className="rounded-lg px-3 py-2 text-sm" onClick={() => notesRef.current?.close()}>
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-[#3ee0c3] px-3 py-2 text-sm font-semibold text-[#04221c]">
              Compile
            </button>
          </div>
        </form>
      </dialog>

      <dialog ref={exportRef} className="cf-dialog">
        <div className="p-5">
          <h3 className="text-lg font-semibold">Export</h3>
          <p className="mt-2 text-sm text-[#c5d4e2]">{exporting ? `Rendering ${exportProgress}` : exportError || "The MP4 is ready."}</p>
          {!exporting && (
            <button type="button" className="mt-4 rounded-lg bg-[#1a2330] px-3 py-2 text-sm" onClick={() => exportRef.current?.close()}>
              Close
            </button>
          )}
        </div>
      </dialog>
    </main>
  );
}

declare global {
  interface Window {
    __cf?: {
      ready: boolean;
      duration: number;
      seek: (time: number) => void;
    };
  }
}
