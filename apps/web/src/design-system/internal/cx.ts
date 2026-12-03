/** Ghép className, bỏ giá trị rỗng. */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export type Size = "sm" | "md" | "lg";
export type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "ai";
