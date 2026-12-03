// @vitest-environment node
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { palette } from "../design-system/tokens/palette";
import { comparePalette, extractImports, resolveFromSrc, rules, type SourceFile } from "./architectureRules";

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const toRel = (abs: string) => relative(SRC, abs).split(sep).join("/");

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const abs = join(dir, name);
    return statSync(abs).isDirectory() ? walk(abs) : [abs];
  });
}

// Bỏ qua chính thư mục test kiến trúc vì nó chứa các mẫu vi phạm để tự kiểm.
const sources: SourceFile[] = walk(SRC)
  .filter((abs) => /\.(css|ts|tsx)$/.test(abs))
  .map((abs) => ({ path: toRel(abs), content: readFileSync(abs, "utf8") }))
  .filter((f) => !f.path.startsWith("test/"));

describe("luật kiến trúc trên toàn bộ src/", () => {
  for (const rule of rules) {
    it(`${rule.id}: ${rule.description}`, () => {
      const violations = sources.flatMap((file) => rule.check(file));
      expect(violations).toEqual([]);
    });
  }

  it("palette.ts khớp từng mã hex trong tokens/primitives.css", () => {
    const css = readFileSync(join(SRC, "design-system/tokens/primitives.css"), "utf8");
    expect(comparePalette(css, palette)).toEqual([]);
  });

  it("mỗi thư mục features/<module> có README.md mô tả chủ sở hữu và phạm vi", () => {
    const featuresDir = join(SRC, "features");
    const missing = readdirSync(featuresDir)
      .filter((name) => statSync(join(featuresDir, name)).isDirectory())
      .filter((name) => !existsSync(join(featuresDir, name, "README.md")));
    expect(missing).toEqual([]);
  });
});

// Test mẫu: chứng minh mỗi luật bắt được vi phạm thật và không báo nhầm trường hợp hợp lệ.
describe("tự kiểm các luật bằng mẫu vi phạm", () => {
  const run = (id: string, file: SourceFile) => rules.find((r) => r.id === id)!.check(file);

  it("no-hex-in-features", () => {
    expect(
      run("no-hex-in-features", { path: "features/writing/a.module.css", content: ".x{color:#1561a1}" }),
    ).toHaveLength(1);
    expect(run("no-hex-in-features", { path: "features/writing/A.tsx", content: 'const c = "#ffffff";' })).toHaveLength(
      1,
    );
    expect(run("no-hex-in-features", { path: "app/A.tsx", content: "style={{ color: '#1561a1cc' }}" })).toHaveLength(1);
    expect(run("no-hex-in-features", { path: "features/dashboard/s.ts", content: "new Color(0x1d4ed8)" })).toHaveLength(
      1,
    );
    expect(run("no-hex-in-features", { path: "features/writing/A.tsx", content: '<a href="#add">' })).toEqual([]);
    expect(run("no-hex-in-features", { path: "design-system/tokens/x.css", content: "--a:#fff;" })).toEqual([]);
  });

  it("light-only", () => {
    expect(
      run("light-only", { path: "features/x/a.css", content: "@media (prefers-color-scheme: dark){}" }),
    ).toHaveLength(1);
    expect(run("light-only", { path: "app/A.tsx", content: '<div data-theme="dark">' })).toHaveLength(1);
    expect(run("light-only", { path: "app/A.tsx", content: "color-scheme: light" })).toEqual([]);
  });

  it("glass-only-in-design-system", () => {
    expect(
      run("glass-only-in-design-system", { path: "features/x/a.module.css", content: "backdrop-filter: blur(4px);" }),
    ).toHaveLength(1);
    expect(
      run("glass-only-in-design-system", {
        path: "features/x/A.tsx",
        content: "style={{ backdropFilter: 'blur(2px)' }}",
      }),
    ).toHaveLength(1);
    expect(
      run("glass-only-in-design-system", {
        path: "design-system/surfaces/glass.css",
        content: "backdrop-filter: none;",
      }),
    ).toEqual([]);
  });

  it("three-only-in-dashboard", () => {
    expect(
      run("three-only-in-dashboard", { path: "features/writing/A.tsx", content: 'import * as THREE from "three";' }),
    ).toHaveLength(1);
    expect(
      run("three-only-in-dashboard", { path: "features/dashboard/S.tsx", content: 'import("@splinetool/runtime")' }),
    ).toHaveLength(1);
    expect(
      run("three-only-in-dashboard", {
        path: "features/dashboard/S.tsx",
        content: 'import { X } from "three/examples/jsm/x.js";',
      }),
    ).toEqual([]);
  });

  it("feature-public-api", () => {
    const deep = { path: "features/writing/A.tsx", content: 'import { WordSaver } from "../vocabulary/WordSaver";' };
    const pub = { path: "features/writing/A.tsx", content: 'import { WordSaver } from "../vocabulary";' };
    expect(run("feature-public-api", deep)).toHaveLength(1);
    expect(run("feature-public-api", pub)).toEqual([]);
  });

  it("layering", () => {
    expect(
      run("layering", { path: "design-system/primitives/B.tsx", content: 'import x from "../../features/writing";' }),
    ).toHaveLength(1);
    expect(
      run("layering", { path: "features/writing/A.tsx", content: 'import { routes } from "../../app/routes";' }),
    ).toHaveLength(1);
    expect(
      run("layering", {
        path: "features/writing/A.tsx",
        content: 'import { useFocusMode } from "../../app/providers";',
      }),
    ).toEqual([]);
  });

  it("css-modules-only", () => {
    expect(
      run("css-modules-only", { path: "features/speaking/A.tsx", content: 'import "./speaking.css";' }),
    ).toHaveLength(1);
    expect(
      run("css-modules-only", { path: "features/speaking/A.tsx", content: 'import s from "./A.module.css";' }),
    ).toEqual([]);
  });

  it("no-console-content", () => {
    expect(run("no-console-content", { path: "features/writing/A.tsx", content: "console.log(essay);" })).toHaveLength(
      1,
    );
    expect(run("no-console-content", { path: "services/http.ts", content: "console.debug (body)" })).toHaveLength(1);
    expect(run("no-console-content", { path: "services/http.ts", content: 'console.error("E_HTTP_500");' })).toEqual(
      [],
    );
    expect(run("no-console-content", { path: "features/writing/A.test.tsx", content: "console.log(x);" })).toEqual([]);
  });

  it("no-legacy-tokens", () => {
    expect(run("no-legacy-tokens", { path: "features/x/a.module.css", content: "color: var(--v-text);" })).toHaveLength(
      1,
    );
    expect(run("no-legacy-tokens", { path: "features/x/a.module.css", content: "color: var(--navy);" })).toHaveLength(
      1,
    );
    expect(
      run("no-legacy-tokens", { path: "features/x/a.module.css", content: "color: var(--color-surface);" }),
    ).toEqual([]);
  });

  it("no-internal-uc-codes-in-ui", () => {
    const rule = "no-internal-uc-codes-in-ui";
    expect(run(rule, { path: "features/x/A.tsx", content: '<PageHeader eyebrow="UC02 · Writing" />' })).toHaveLength(1);
    expect(run(rule, { path: "features/x/A.tsx", content: "<span>Lưu vào sổ tay UC06.</span>" })).toHaveLength(1);
    expect(run(rule, { path: "features/x/a.ts", content: 'const t = "Đã có kết quả ôn UC06";' })).toHaveLength(1);
    expect(run(rule, { path: "features/x/A.tsx", content: "// Chủ module UC03\n/** UC05 */\n{/* UC07 */}" })).toEqual(
      [],
    );
    expect(
      run(rule, { path: "features/x/A.tsx", content: 'if (code === "UC03_REPORTING_NOT_CONFIGURED") {}' }),
    ).toEqual([]);
    expect(run(rule, { path: "features/x/A.test.tsx", content: '"UC05 · Lộ trình"' })).toEqual([]);
  });

  it("motion-durations-from-tokens", () => {
    const rule = "motion-durations-from-tokens";
    expect(run(rule, { path: "features/x/a.module.css", content: ".a{transition: opacity 200ms ease;}" })).toHaveLength(
      1,
    );
    expect(
      run(rule, { path: "features/x/a.module.css", content: ".a{animation: spin 1.2s linear infinite;}" }),
    ).toHaveLength(1);
    expect(run(rule, { path: "features/x/a.module.css", content: ".a{animation-delay: 80ms;}" })).toHaveLength(1);
    expect(
      run(rule, {
        path: "features/x/a.module.css",
        content: ".a{transition: transform var(--dur-fast) var(--ease-spring);}",
      }),
    ).toEqual([]);
    expect(run(rule, { path: "features/x/a.module.css", content: ".a{transition-delay: 0s;}" })).toEqual([]);
    expect(run(rule, { path: "design-system/x.module.css", content: ".a{transition: opacity 200ms;}" })).toEqual([]);
  });

  it("no-layout-transitions", () => {
    const rule = "no-layout-transitions";
    expect(
      run(rule, { path: "features/x/a.module.css", content: ".a{transition: height var(--dur-base);}" }),
    ).toHaveLength(1);
    expect(
      run(rule, {
        path: "features/x/a.module.css",
        content: ".a{transition:\n  opacity var(--dur-base),\n  max-height var(--dur-base);}",
      }),
    ).toHaveLength(1);
    expect(
      run(rule, {
        path: "features/x/a.module.css",
        content: ".a{transition: transform var(--dur-base), opacity var(--dur-base);}",
      }),
    ).toEqual([]);
    expect(
      run(rule, { path: "features/x/a.module.css", content: ".a{transition: border-color var(--dur-fast);}" }),
    ).toEqual([]);
  });

  it("no-motion-library-without-adr", () => {
    const rule = "no-motion-library-without-adr";
    expect(run(rule, { path: "features/x/A.tsx", content: 'import { motion } from "motion/react";' })).toHaveLength(1);
    expect(run(rule, { path: "features/x/A.tsx", content: 'import gsap from "gsap";' })).toHaveLength(1);
    expect(
      run(rule, { path: "features/x/A.tsx", content: 'import { useRive } from "@rive-app/react-canvas";' }),
    ).toHaveLength(1);
    expect(
      run(rule, { path: "features/x/A.tsx", content: 'import { useMotion } from "../../design-system";' }),
    ).toEqual([]);
  });

  it("trích import và phân giải đường dẫn", () => {
    expect(
      extractImports({ path: "a.tsx", content: 'import type { A } from "./a";\nexport { b } from "../b";' }),
    ).toEqual(["./a", "../b"]);
    expect(
      extractImports({ path: "a.css", content: '@import "./t.css";\n.x { composes: s from "../y.module.css"; }' }),
    ).toEqual(["./t.css", "../y.module.css"]);
    expect(resolveFromSrc("features/writing/room/A.tsx", "../../vocabulary")).toBe("features/vocabulary");
    expect(resolveFromSrc("features/writing/A.tsx", "react")).toBeNull();
  });

  it("so khớp palette phát hiện lệch màu", () => {
    expect(comparePalette("--ai-x: #000000;", { "ai-x": "#111111" })).toHaveLength(1);
    expect(comparePalette("--ai-x: #000000;", { "ai-x": "#000000" })).toEqual([]);
  });
});
