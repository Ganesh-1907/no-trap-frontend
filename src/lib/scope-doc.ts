/** True for a missing TipTap doc or one that holds nothing but empty paragraphs. */
export function isEmptyDoc(doc: unknown): boolean {
  if (!doc || typeof doc !== "object") return true;
  const content = (doc as { content?: unknown[] }).content;
  if (!Array.isArray(content) || content.length === 0) return true;
  return content.every(
    (n) =>
      !!n &&
      typeof n === "object" &&
      (n as { type?: string }).type === "paragraph" &&
      !((n as { content?: unknown[] }).content?.length ?? 0),
  );
}
