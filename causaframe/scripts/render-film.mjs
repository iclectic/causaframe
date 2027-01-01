import { spawn } from "node:child_process";
import { mkdir, readdir, rm } from "node:fs/promises";
import { dirname } from "node:path";
import puppeteer from "puppeteer-core";

const args = new Map();
for (let i = 2; i < process.argv.length; i += 2) args.set(process.argv[i], process.argv[i + 1]);
const url = args.get("--url") ?? "http://127.0.0.1:4177/?capture=1&film=cache&resident=l3";
const out = args.get("--out") ?? "films/processor-memory-journey.mp4";
const fps = Number(args.get("--fps") ?? 30);
const givenDir = args.get("--frames");
const dir = givenDir ?? "/tmp/causaframe-frames";

// Only the default folder is ours to clear. A folder the user names may hold their own files.
if (givenDir !== undefined) {
  const existing = await readdir(givenDir).catch((error) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  if (existing.length > 0) {
    console.error(`--frames ${givenDir} is not empty. Choose a new or empty folder. Nothing was changed.`);
    process.exit(1);
  }
}

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? "/usr/bin/google-chrome",
  headless: true,
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--enable-webgl",
    "--ignore-gpu-blocklist",
    "--hide-scrollbars",
  ],
});
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
await page.goto(url, { waitUntil: "networkidle0", timeout: 120000 });
await page.waitForFunction(() => window.__cf && window.__cf.ready, { timeout: 30000 });
const duration = await page.evaluate(() => window.__cf.duration);
const frames = Math.round(duration * fps);
if (givenDir === undefined) await rm(dir, { recursive: true, force: true });
await mkdir(dir, { recursive: true });

for (let index = 0; index < frames; index += 1) {
  const time = index / fps;
  await page.evaluate((next) => window.__cf.seek(next), time);
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const root = await page.$("#capture-root");
  if (!root) throw new Error("Capture frame is missing.");
  await root.screenshot({ path: `${dir}/frame-${String(index + 1).padStart(4, "0")}.png` });
  if (index % 30 === 0) console.log(`frame ${index + 1}/${frames}`);
}

await browser.close();
await mkdir(dirname(out), { recursive: true });
await new Promise((resolve, reject) => {
  const ffmpeg = spawn("ffmpeg", [
    "-y",
    "-framerate",
    String(fps),
    "-i",
    `${dir}/frame-%04d.png`,
    "-c:v",
    "libx264",
    "-pix_fmt",
    "yuv420p",
    "-crf",
    "18",
    "-movflags",
    "+faststart",
    out,
  ], { stdio: "inherit" });
  ffmpeg.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`))));
});
console.log(out);
