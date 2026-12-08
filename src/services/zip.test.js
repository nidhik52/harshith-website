import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { crc32, makeZip } from "./zip";

describe("zip", () => {
  it("computes the standard CRC-32", () => {
    expect(crc32(new TextEncoder().encode("123456789")).toString(16)).toBe("cbf43926");
  });
  it("writes an archive that standard tools can read", () => {
    const enc = new TextEncoder();
    const zip = makeZip([
      { name: "01-how-to-log-in.png", bytes: enc.encode("first file") },
      { name: "02-logins.png", bytes: enc.encode("second, longer file contents") }
    ]);
    const dir = mkdtempSync(join(tmpdir(), "zip-"));
    writeFileSync(join(dir, "a.zip"), zip);
    execFileSync("python3", ["-I", "-c", "import zipfile,sys; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])", join(dir, "a.zip"), dir]);
    expect(readFileSync(join(dir, "02-logins.png"), "utf8")).toBe("second, longer file contents");
    expect(readFileSync(join(dir, "01-how-to-log-in.png"), "utf8")).toBe("first file");
  });
});
