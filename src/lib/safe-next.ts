/**
 * Chỉ nhận đường dẫn nội bộ ("/abc") làm đích chuyển hướng.
 * Chặn "//evil.com" và "/\evil.com" (trình duyệt coi "\" như "/" → thành URL sang domain khác).
 */
export function safeNextPath(next: unknown): string {
  const n = typeof next === "string" ? next : "";
  if (!n.startsWith("/") || n.startsWith("//") || n.includes("\\")) return "/";
  return n;
}
