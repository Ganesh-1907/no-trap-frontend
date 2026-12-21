/**
 * The one place the rich-text editor code (TipTap/ProseMirror, the heaviest part of the app) is imported
 * lazily. The Scope pane renders it through `React.lazy(loadScopeEditor)`, and the project shell calls this early
 * (hovering or focusing the Scope link) so the chunk is usually in the cache before the tab opens.
 */
export const loadScopeEditor = () =>
  import("@/components/scope-editor").then((m) => ({ default: m.ScopeEditor }));
