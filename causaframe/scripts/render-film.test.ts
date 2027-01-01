import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("./render-film.mjs", import.meta.url));
const REFUSAL = "is not empty";

// The browser path does not exist, so a run that accepts the folder stops at launch.
function render(frames: string) {
  return spawnSync(process.execPath, [script, "--frames", frames], {
    encoding: "utf8",
    env: { ...process.env, CHROME: join(frames, "no-such-browser") },
  });
}

describe("render:film --frames", () => {
  let root: string;
  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "causaframe-test-"));
  });
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("refuses a folder that already holds files and leaves them alone", () => {
    const file = join(root, "notes.txt");
    writeFileSync(file, "keep me");
    const result = render(root);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(REFUSAL);
    expect(readFileSync(file, "utf8")).toBe("keep me");
  });

  it("accepts an empty folder and one that does not exist yet", () => {
    const empty = join(root, "empty");
    mkdirSync(empty);
    for (const folder of [empty, join(root, "new")]) {
      const result = render(folder);
      expect(result.stderr).not.toContain(REFUSAL);
      expect(result.stderr).toContain("no-such-browser");
    }
  });
});
