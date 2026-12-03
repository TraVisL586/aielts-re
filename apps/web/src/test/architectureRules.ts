/**
 * Luật kiến trúc FE được kiểm bằng code (AGENTS.md §2, §4). Mỗi luật là hàm thuần nhận
 * đường dẫn tương đối từ `src/` (dùng "/") và nội dung file, trả về danh sách vi phạm.
 * Sửa luật = sửa file này + test mẫu trong architecture.test.ts, qua PR của DS owner.
 */

export interface SourceFile {
  /** Đường dẫn tương đối từ src/, dùng dấu "/". Ví dụ: "features/writing/WritingRoom.tsx". */
  path: string;
  content: string;
}

export interface Rule {
  id: string;
  description: string;
  check: (file: SourceFile) => string[];
}

const isCss = (p: string) => p.endsWith(".css");
const isScript = (p: string) => /\.(ts|tsx)$/.test(p);
const isTestFile = (p: string) => /\.test\.(ts|tsx)$/.test(p);
const under = (p: string, prefix: string) => p === prefix || p.startsWith(`${prefix}/`);

function lineOf(content: string, index: number): number {
  return content.slice(0, index).split("\n").length;
}

function findAll(content: string, pattern: RegExp): Array<{ match: string; line: number }> {
  const flags = pattern.flags.includes("g") ? pattern.flags : `${pattern.flags}g`;
  const re = new RegExp(pattern.source, flags);
  const out: Array<{ match: string; line: number }> = [];
  for (let m = re.exec(content); m; m = re.exec(content)) {
    out.push({ match: m[0], line: lineOf(content, m.index) });
    if (m[0].length === 0) re.lastIndex += 1;
  }
  return out;
}

/** Trích các module specifier từ import/export/dynamic import (TS) và @import/composes (CSS). */
export function extractImports(file: SourceFile): string[] {
  const specs: string[] = [];
  const patterns = isCss(file.path)
    ? [/@import\s+(?:url\()?["']([^"']+)["']/g, /composes:[^;]*?from\s+["']([^"']+)["']/g]
    : [/(?:import|export)\s+(?:type\s+)?(?:[^"';]*?\s+from\s+)?["']([^"']+)["']/g, /import\(\s*["']([^"']+)["']\s*\)/g];
  for (const re of patterns) {
    for (let m = re.exec(file.content); m; m = re.exec(file.content)) specs.push(m[1]);
  }
  return specs;
}

/** Chuẩn hóa import tương đối thành đường dẫn tương đối từ src/. Trả null cho package ngoài. */
export function resolveFromSrc(fromPath: string, spec: string): string | null {
  if (!spec.startsWith(".")) return null;
  const parts = fromPath.split("/").slice(0, -1);
  for (const seg of spec.split("/")) {
    if (seg === "" || seg === ".") continue;
    if (seg === "..") parts.pop();
    else parts.push(seg);
  }
  return parts.join("/");
}

const featureOf = (p: string): string | null => {
  const m = /^features\/([^/]+)/.exec(p);
  return m ? m[1] : null;
};

export const rules: Rule[] = [
  {
    id: "no-hex-in-features",
    description: "Không mã màu hex trong features/ và app/ — dùng token (CSS) hoặc palette.ts (JS).",
    check: ({ path, content }) => {
      if (!(under(path, "features") || under(path, "app")) || isTestFile(path)) return [];
      // Trong TS/TSX chỉ bắt hex 6/8 ký tự và số 0x: hex 3 ký tự trùng với neo liên kết như "#add".
      const pattern = isCss(path)
        ? /#[0-9a-fA-F]{3,8}\b/
        : /["'`]#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})["'`]|\b0x[0-9a-fA-F]{6}\b/;
      return findAll(content, pattern).map((h) => `${path}:${h.line} có màu cứng ${h.match}`);
    },
  },
  {
    id: "light-only",
    description: "Chỉ giao diện sáng: cấm dark mode, data-theme, prefers-color-scheme: dark.",
    check: ({ path, content }) =>
      findAll(content, /prefers-color-scheme:\s*dark|data-theme|dataTheme|LearnerThemeContext/).map(
        (h) => `${path}:${h.line} có dấu vết dark mode "${h.match}"`,
      ),
  },
  {
    id: "glass-only-in-design-system",
    description: "backdrop-filter chỉ được viết trong design-system/.",
    check: ({ path, content }) => {
      if (under(path, "design-system")) return [];
      return findAll(content, /backdrop-?filter/i).map(
        (h) => `${path}:${h.line} tự viết hiệu ứng kính — dùng primitive GlassSurface`,
      );
    },
  },
  {
    id: "three-only-in-dashboard",
    description: "three chỉ được import trong features/dashboard; cấm Spline.",
    check: (file) => {
      const out: string[] = [];
      for (const spec of extractImports(file)) {
        if (spec.startsWith("@splinetool")) out.push(`${file.path} import ${spec} — Spline đã bị loại (ADR 0006)`);
        const isThree = spec === "three" || spec.startsWith("three/");
        if (isThree && !under(file.path, "features/dashboard")) {
          out.push(`${file.path} import ${spec} ngoài features/dashboard`);
        }
      }
      return out;
    },
  },
  {
    id: "feature-public-api",
    description: "Feature chỉ import feature khác qua features/<tên>/index.",
    check: (file) => {
      const self = featureOf(file.path);
      if (!self) return [];
      const out: string[] = [];
      for (const spec of extractImports(file)) {
        const target = resolveFromSrc(file.path, spec);
        if (!target) continue;
        const other = featureOf(target);
        if (!other || other === self) continue;
        const allowed = new Set([`features/${other}`, `features/${other}/index`, `features/${other}/index.ts`]);
        if (!allowed.has(target)) out.push(`${file.path} import sâu vào ${target} — dùng features/${other}/index.ts`);
      }
      return out;
    },
  },
  {
    id: "layering",
    description:
      "design-system/brand/services/types không phụ thuộc ngược lên app/features; feature chỉ dùng app/providers.",
    check: (file) => {
      const forbidden: Array<[string, string[]]> = [
        ["design-system", ["app", "features", "brand", "services"]],
        ["brand", ["app", "features", "services"]],
        ["services", ["app", "features", "design-system", "brand"]],
        ["types", ["app", "features", "design-system", "brand", "services"]],
        ["features", ["app"]],
      ];
      const layer = forbidden.find(([prefix]) => under(file.path, prefix));
      if (!layer) return [];
      const out: string[] = [];
      for (const spec of extractImports(file)) {
        const target = resolveFromSrc(file.path, spec);
        if (!target) continue;
        if (layer[0] === "features" && under(target, "app/providers")) continue;
        const hit = layer[1].find((p) => under(target, p));
        if (hit) out.push(`${file.path} (${layer[0]}) không được import ${target}`);
      }
      return out;
    },
  },
  {
    id: "css-modules-only",
    description: "features/ và app/ chỉ import *.module.css; CSS toàn cục duy nhất là design-system/index.css.",
    check: (file) => {
      if (!(under(file.path, "features") || under(file.path, "app")) || !isScript(file.path)) return [];
      return extractImports(file)
        .filter((s) => s.endsWith(".css") && !s.endsWith(".module.css"))
        .map((s) => `${file.path} import CSS toàn cục ${s}`);
    },
  },
  {
    id: "no-console-content",
    description: "Không console.log/info/debug trong code ứng dụng (đề tài 4.4: không rò bài làm/transcript ra log).",
    check: ({ path, content }) => {
      if (!isScript(path) || isTestFile(path)) return [];
      return findAll(content, /\bconsole\.(?:log|info|debug|trace|table|dir)\s*\(/).map(
        (h) => `${path}:${h.line} dùng ${h.match.replace(/\s*\($/, "")} — chỉ dùng console.error/warn với mã lỗi`,
      );
    },
  },
  {
    id: "no-legacy-tokens",
    description: "Không dùng biến CSS của hệ cũ (--v-*, --navy, --blue, --canvas…).",
    check: ({ path, content }) => {
      if (under(path, "design-system")) return [];
      return findAll(
        content,
        /var\(--(?:v-[a-z]|navy(?:-2)?\)|blue(?:-2|-soft)?\)|canvas\)|surface\)|line\)|muted\)|quiet\)|green\)|orange\)|red\))/,
      ).map((h) => `${path}:${h.line} dùng token cũ ${h.match}`);
    },
  },
  {
    id: "no-internal-uc-codes-in-ui",
    description: "Không hiện mã nội bộ (UC02, UC05…) cho người dùng — gọi theo tên người học nhận ra.",
    check: ({ path, content }) => {
      if (!(under(path, "features") || under(path, "app")) || !isScript(path) || isTestFile(path)) return [];
      // Bỏ comment nhưng giữ số dòng; mã lỗi API dạng UC03_REPORTING không bị bắt vì "_" nối liền sau số.
      const code = content
        .replace(/\/\*[\s\S]*?\*\//g, (block) => block.replace(/[^\n]/g, " "))
        .replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
      return findAll(code, /\bUC ?0?\d{1,2}\b/).map((h) => `${path}:${h.line} hiện mã nội bộ "${h.match}"`);
    },
  },
  {
    id: "motion-durations-from-tokens",
    description:
      "Thời lượng/độ trễ animation và transition trong features/ lấy từ token --dur-* (docs/design-system/motion.md).",
    check: ({ path, content }) => {
      if (!under(path, "features") || !isCss(path)) return [];
      // Bắt số có đơn vị thời gian trong khai báo transition*/animation*; 0s/0ms được phép.
      return findAll(content, /(?:transition|animation)(?:-[a-z-]+)?\s*:[^;{}]*;/).flatMap((h) => {
        const literal = /(?<![\w.-])(?!0m?s\b)\d*\.?\d+m?s\b/.exec(h.match);
        return literal ? [`${path}:${h.line} dùng thời lượng cứng ${literal[0]} — dùng var(--dur-*)`] : [];
      });
    },
  },
  {
    id: "no-layout-transitions",
    description: "Không transition/animate thuộc tính bố cục (width, height, top, margin…) — chỉ transform/opacity.",
    check: ({ path, content }) => {
      if (!(under(path, "features") || under(path, "app")) || !isCss(path)) return [];
      const layout =
        /(?<![\w-])(?:width|height|min-height|max-height|min-width|max-width|inline-size|block-size|top|left|right|bottom|inset|margin(?:-[a-z]+)?|padding(?:-[a-z]+)?)(?![\w-])/;
      return findAll(content, /transition(?:-property)?\s*:[^;{}]*;/).flatMap((h) => {
        const prop = layout.exec(h.match.replace(/^transition(?:-property)?\s*:/, ""));
        return prop ? [`${path}:${h.line} transition thuộc tính bố cục "${prop[0]}" — đổi sang transform/opacity`] : [];
      });
    },
  },
  {
    id: "no-motion-library-without-adr",
    description: "Không thêm thư viện animation (motion, framer-motion, gsap, lottie, rive) khi chưa có ADR.",
    check: ({ path, content }) => {
      if (!isScript(path)) return [];
      return extractImports({ path, content })
        .filter((spec) =>
          /^(?:framer-motion|motion(?:\/.*)?|gsap(?:\/.*)?|lottie-web|@lottiefiles\/.+|@rive-app\/.+)$/.test(spec),
        )
        .map((spec) => `${path} import ${spec} — cần ADR trong docs/decisions trước khi dùng thư viện animation`);
    },
  },
];

/** So khớp palette.ts với các biến hex trong primitives.css. */
export function comparePalette(primitivesCss: string, palette: Record<string, string>): string[] {
  const css = new Map<string, string>();
  for (const m of primitivesCss.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{3,8})\s*;/g)) {
    css.set(m[1], m[2].toLowerCase());
  }
  const out: string[] = [];
  for (const [name, hex] of css) {
    if (!(name in palette)) out.push(`palette.ts thiếu "${name}" (${hex})`);
    else if (palette[name].toLowerCase() !== hex) out.push(`"${name}": CSS ${hex} ≠ palette.ts ${palette[name]}`);
  }
  for (const name of Object.keys(palette)) {
    if (!css.has(name)) out.push(`palette.ts có "${name}" nhưng primitives.css không có`);
  }
  return out;
}
