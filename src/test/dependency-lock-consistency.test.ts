import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const manifest = JSON.parse(readFileSync("package.json", "utf8"));
const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));

describe("reproducible npm CI dependencies", () => {
  it("locks every declared dependency without changing its declared range", () => {
    for (const group of ["dependencies", "devDependencies"]) {
      expect(lock.packages[""][group]).toEqual(manifest[group]);
      for (const name of Object.keys(manifest[group])) {
        expect(lock.packages[`node_modules/${name}`], name).toBeDefined();
      }
    }
  });

  it("keeps the gateway compiler alias separate from the app compiler", () => {
    const gateway = lock.packages["node_modules/@lovable.dev/ai-gateway"];
    expect(gateway).toBeDefined();
    const alias = lock.packages["node_modules/@lovable.dev/ai-gateway/node_modules/typescript"];
    expect(`npm:${alias.name}@${alias.version}`).toBe(gateway.dependencies.typescript);
    expect(lock.packages["node_modules/typescript"].version).not.toBe(alias.version);
    expect(lock.packages["node_modules/@typescript/old"].name).toBe("typescript");
  });
});