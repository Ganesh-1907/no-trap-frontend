/** Wait this long after the last change before saving by itself. */
export const AUTOSAVE_MS = 1500;
export const TITLE_MAX = 200;

export function validateTitle(title: string): string | null {
  const t = title.trim();
  if (t.length === 0) return "Title is required.";
  if (t.length > TITLE_MAX) return `Title must be ${TITLE_MAX} characters or fewer.`;
  return null;
}
