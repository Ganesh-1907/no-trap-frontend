import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  EditorContent,
  useEditor,
  useEditorState,
  type Editor,
  type JSONContent,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Link } from "@tiptap/extension-link";
import { isSafeHref, normalizeLinkUrl, LINK_ERROR } from "@/lib/scope-link";
import { Placeholder } from "@tiptap/extension-placeholder";
import { TextAlign } from "@tiptap/extension-text-align";
import { Highlight } from "@tiptap/extension-highlight";
import { Color, FontSize, TextStyle } from "@tiptap/extension-text-style";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Baseline,
  Bold,
  Code2,
  Heading1,
  Heading2,
  Heading3,
  Highlighter,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Minus,
  Quote,
  Redo2,
  RemoveFormatting,
  Strikethrough,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react";

type Doc = JSONContent;
const EMPTY_DOC: Doc = { type: "doc", content: [{ type: "paragraph" }] };

/** The API stores a TipTap doc; anything else (a new entry may be `{}` or null) is shown as an empty one. */
function toDoc(value: unknown): Doc {
  if (value && typeof value === "object" && (value as { type?: unknown }).type === "doc") {
    const doc = value as Doc;
    return doc.content && doc.content.length > 0 ? doc : EMPTY_DOC;
  }
  return EMPTY_DOC;
}

const sameDoc = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

const SURFACE_CLASS = [
  "[&_.ProseMirror]:px-3 [&_.ProseMirror]:py-2 [&_.ProseMirror]:outline-none",
  "[&_.ProseMirror]:text-base [&_.ProseMirror]:leading-relaxed [&_.ProseMirror]:text-app-ink",
  "[&_.ProseMirror>*+*]:mt-3",
  "[&_.ProseMirror_h1]:text-2xl [&_.ProseMirror_h1]:font-bold",
  "[&_.ProseMirror_h2]:text-xl [&_.ProseMirror_h2]:font-semibold [&_.ProseMirror_h3]:text-lg [&_.ProseMirror_h3]:font-semibold",
  "[&_.ProseMirror_ul]:list-disc [&_.ProseMirror_ol]:list-decimal [&_.ProseMirror_ul]:pl-6 [&_.ProseMirror_ol]:pl-6",
  "[&_.ProseMirror_blockquote]:border-l-4 [&_.ProseMirror_blockquote]:border-app-line [&_.ProseMirror_blockquote]:pl-4 [&_.ProseMirror_blockquote]:italic [&_.ProseMirror_blockquote]:text-app-muted",
  "[&_.ProseMirror_hr]:my-4 [&_.ProseMirror_hr]:border-app-line",
  "[&_.ProseMirror_pre]:rounded-md [&_.ProseMirror_pre]:bg-app-canvas [&_.ProseMirror_pre]:p-3 [&_.ProseMirror_pre]:font-mono [&_.ProseMirror_pre]:text-sm",
  "[&_.ProseMirror_code]:rounded [&_.ProseMirror_code]:bg-app-canvas [&_.ProseMirror_code]:px-1 [&_.ProseMirror_code]:font-mono [&_.ProseMirror_code]:text-sm",
  "[&_.ProseMirror_mark]:rounded-sm [&_.ProseMirror_mark]:px-0.5",
  "[&_.ProseMirror_a]:text-app-accent [&_.ProseMirror_a]:underline",
  "[&_.ProseMirror_p.is-editor-empty:first-child::before]:pointer-events-none [&_.ProseMirror_p.is-editor-empty:first-child::before]:float-left",
  "[&_.ProseMirror_p.is-editor-empty:first-child::before]:h-0 [&_.ProseMirror_p.is-editor-empty:first-child::before]:text-app-muted",
  "[&_.ProseMirror_p.is-editor-empty:first-child::before]:content-[attr(data-placeholder)]",
].join(" ");

const BUTTON_CLASS =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-md border border-transparent px-1.5 text-app-ink " +
  "hover:bg-app-accent-soft focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-app-accent " +
  "aria-pressed:border-app-line aria-pressed:bg-app-accent-soft disabled:cursor-not-allowed disabled:opacity-50";

function ToolButton(props: {
  label: string;
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
  expanded?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={props.label}
      title={props.label}
      aria-pressed={props.pressed}
      aria-expanded={props.expanded}
      disabled={props.disabled}
      // Keep focus (and the selection) in the editor, so typing carries on right after a click.
      onMouseDown={(e) => e.preventDefault()}
      onClick={props.onClick}
      className={BUTTON_CLASS}
    >
      {props.children}
    </button>
  );
}

/** Text colours offered in the toolbar. The editor stores the hex value on a `textStyle` mark. */
const TEXT_COLORS = [
  { name: "Black", value: "#111827" },
  { name: "Grey", value: "#6b7280" },
  { name: "Red", value: "#dc2626" },
  { name: "Orange", value: "#ea580c" },
  { name: "Amber", value: "#ca8a04" },
  { name: "Green", value: "#16a34a" },
  { name: "Teal", value: "#0d9488" },
  { name: "Blue", value: "#2563eb" },
  { name: "Indigo", value: "#4f46e5" },
  { name: "Purple", value: "#9333ea" },
  { name: "Pink", value: "#db2777" },
];

/** Highlight (background) colours. */
const HIGHLIGHT_COLORS = [
  { name: "Yellow", value: "#fef08a" },
  { name: "Green", value: "#bbf7d0" },
  { name: "Blue", value: "#bfdbfe" },
  { name: "Pink", value: "#fbcfe8" },
  { name: "Orange", value: "#fed7aa" },
  { name: "Purple", value: "#e9d5ff" },
  { name: "Grey", value: "#e5e7eb" },
];

const FONT_SIZES = [
  { name: "Small", value: "14px" },
  { name: "Normal", value: "" },
  { name: "Large", value: "20px" },
  { name: "Extra large", value: "24px" },
];

type Panel = "link" | "color" | "highlight" | null;

function Swatches({
  label,
  colors,
  current,
  onPick,
  onClear,
  clearLabel,
}: {
  label: string;
  colors: { name: string; value: string }[];
  current: string | undefined;
  onPick: (value: string) => void;
  onClear: () => void;
  clearLabel: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex flex-wrap items-center gap-1.5 border-t border-app-line p-2"
    >
      {colors.map((c) => (
        <button
          key={c.value}
          type="button"
          aria-label={`${label}: ${c.name}`}
          title={c.name}
          aria-pressed={current?.toLowerCase() === c.value}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onPick(c.value)}
          className="h-6 w-6 rounded-full border border-app-line shadow-xs ring-offset-1 aria-pressed:ring-2 aria-pressed:ring-app-accent"
          style={{ backgroundColor: c.value }}
        />
      ))}
      <label className="ml-1 inline-flex items-center gap-1 text-xs text-app-muted">
        Custom
        <input
          type="color"
          aria-label={`${label}: custom colour`}
          value={current && /^#[0-9a-f]{6}$/i.test(current) ? current : "#000000"}
          onChange={(e) => onPick(e.target.value)}
          className="h-6 w-8 cursor-pointer rounded border border-app-line bg-transparent p-0"
        />
      </label>
      <button type="button" onClick={onClear} className={`${BUTTON_CLASS} ml-auto px-2 text-xs`}>
        {clearLabel}
      </button>
    </div>
  );
}

function Divider() {
  return <span aria-hidden="true" className="mx-1 h-5 w-px bg-app-line" />;
}

function Toolbar({ editor }: { editor: Editor }) {
  const linkInputId = useId();
  const sizeId = useId();
  const [panel, setPanel] = useState<Panel>(null);
  const linkOpen = panel === "link";
  const setLinkOpen = (open: boolean) => setPanel(open ? "link" : null);
  const togglePanel = (p: Exclude<Panel, "link" | null>) => {
    setLinkError(null);
    setPanel((cur) => (cur === p ? null : p));
  };
  const [linkValue, setLinkValue] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);

  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      h1: e.isActive("heading", { level: 1 }),
      h2: e.isActive("heading", { level: 2 }),
      h3: e.isActive("heading", { level: 3 }),
      bullets: e.isActive("bulletList"),
      numbers: e.isActive("orderedList"),
      link: e.isActive("link"),
      quote: e.isActive("blockquote"),
      codeBlock: e.isActive("codeBlock"),
      alignLeft: e.isActive({ textAlign: "left" }),
      alignCenter: e.isActive({ textAlign: "center" }),
      alignRight: e.isActive({ textAlign: "right" }),
      alignJustify: e.isActive({ textAlign: "justify" }),
      color: e.getAttributes("textStyle")["color"] as string | undefined,
      fontSize: (e.getAttributes("textStyle")["fontSize"] as string | undefined) ?? "",
      highlight: e.isActive("highlight"),
      highlightColor: e.getAttributes("highlight")["color"] as string | undefined,
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });

  const closeLink = () => {
    setLinkOpen(false);
    setLinkError(null);
    editor.chain().focus().run();
  };

  const openLink = () => {
    if (linkOpen) return closeLink();
    setLinkValue((editor.getAttributes("link")["href"] as string | undefined) ?? "");
    setLinkError(null);
    setLinkOpen(true);
  };

  const applyLink = () => {
    const href = normalizeLinkUrl(linkValue);
    if (!href) {
      setLinkError(LINK_ERROR);
      return;
    }
    const { from, to } = editor.state.selection;
    if (from === to && !editor.isActive("link")) {
      // Nothing selected: the address itself becomes the link text.
      editor
        .chain()
        .focus()
        .insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] })
        .run();
    } else {
      editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
    }
    setLinkOpen(false);
    setLinkError(null);
  };

  const removeLink = () => {
    editor.chain().focus().extendMarkRange("link").unsetLink().run();
    setLinkOpen(false);
    setLinkError(null);
  };

  const run = (fn: (chain: ReturnType<Editor["chain"]>) => { run: () => boolean }) => () => {
    fn(editor.chain().focus()).run();
  };

  return (
    <div className="border-b border-app-line">
      <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-1 p-1">
        <label htmlFor={sizeId} className="sr-only">
          Text size
        </label>
        <select
          id={sizeId}
          title="Text size"
          value={FONT_SIZES.some((f) => f.value === s.fontSize) ? s.fontSize : ""}
          onChange={(e) => {
            const v = e.target.value;
            if (v) editor.chain().focus().setFontSize(v).run();
            else editor.chain().focus().unsetFontSize().run();
          }}
          className="h-8 rounded-md border border-app-line bg-app-surface px-1.5 text-sm text-app-ink focus-visible:outline-2 focus-visible:outline-app-accent"
        >
          {FONT_SIZES.map((f) => (
            <option key={f.name} value={f.value}>
              {f.name}
            </option>
          ))}
        </select>
        <Divider />
        <ToolButton label="Bold" pressed={s.bold} onClick={run((c) => c.toggleBold())}>
          <Bold aria-hidden="true" />
        </ToolButton>
        <ToolButton label="Italic" pressed={s.italic} onClick={run((c) => c.toggleItalic())}>
          <Italic aria-hidden="true" />
        </ToolButton>
        <ToolButton
          label="Underline"
          pressed={s.underline}
          onClick={run((c) => c.toggleUnderline())}
        >
          <UnderlineIcon aria-hidden="true" />
        </ToolButton>
        <ToolButton label="Strikethrough" pressed={s.strike} onClick={run((c) => c.toggleStrike())}>
          <Strikethrough aria-hidden="true" />
        </ToolButton>
        <ToolButton
          label="Text colour"
          pressed={!!s.color}
          expanded={panel === "color"}
          onClick={() => togglePanel("color")}
        >
          <Baseline aria-hidden="true" style={s.color ? { color: s.color } : undefined} />
        </ToolButton>
        <ToolButton
          label="Highlight"
          pressed={s.highlight}
          expanded={panel === "highlight"}
          onClick={() => togglePanel("highlight")}
        >
          <Highlighter aria-hidden="true" />
        </ToolButton>
        <Divider />
        <ToolButton
          label="Heading 1"
          pressed={s.h1}
          onClick={run((c) => c.toggleHeading({ level: 1 }))}
        >
          <Heading1 aria-hidden="true" />
        </ToolButton>
        <ToolButton
          label="Heading 2"
          pressed={s.h2}
          onClick={run((c) => c.toggleHeading({ level: 2 }))}
        >
          <Heading2 aria-hidden="true" />
        </ToolButton>
        <ToolButton
          label="Heading 3"
          pressed={s.h3}
          onClick={run((c) => c.toggleHeading({ level: 3 }))}
        >
          <Heading3 aria-hidden="true" />
        </ToolButton>
        <Divider />
        <ToolButton
          label="Align left"
          pressed={s.alignLeft}
          onClick={run((c) => c.setTextAlign("left"))}
        >
          <AlignLeft aria-hidden="true" />
        </ToolButton>
        <ToolButton
          label="Align centre"
          pressed={s.alignCenter}
          onClick={run((c) => c.setTextAlign("center"))}
        >
          <AlignCenter aria-hidden="true" />
        </ToolButton>
        <ToolButton
          label="Align right"
          pressed={s.alignRight}
          onClick={run((c) => c.setTextAlign("right"))}
        >
          <AlignRight aria-hidden="true" />
        </ToolButton>
        <ToolButton
          label="Justify"
          pressed={s.alignJustify}
          onClick={run((c) => c.setTextAlign("justify"))}
        >
          <AlignJustify aria-hidden="true" />
        </ToolButton>
        <Divider />
        <ToolButton
          label="Bullet list"
          pressed={s.bullets}
          onClick={run((c) => c.toggleBulletList())}
        >
          <List aria-hidden="true" />
        </ToolButton>
        <ToolButton
          label="Numbered list"
          pressed={s.numbers}
          onClick={run((c) => c.toggleOrderedList())}
        >
          <ListOrdered aria-hidden="true" />
        </ToolButton>
        <ToolButton label="Quote" pressed={s.quote} onClick={run((c) => c.toggleBlockquote())}>
          <Quote aria-hidden="true" />
        </ToolButton>
        <ToolButton
          label="Code block"
          pressed={s.codeBlock}
          onClick={run((c) => c.toggleCodeBlock())}
        >
          <Code2 aria-hidden="true" />
        </ToolButton>
        <ToolButton label="Divider line" onClick={run((c) => c.setHorizontalRule())}>
          <Minus aria-hidden="true" />
        </ToolButton>
        <ToolButton label="Link" pressed={s.link} expanded={linkOpen} onClick={openLink}>
          <LinkIcon aria-hidden="true" />
        </ToolButton>
        <ToolButton
          label="Clear formatting"
          onClick={run((c) => c.unsetAllMarks().clearNodes().unsetTextAlign())}
        >
          <RemoveFormatting aria-hidden="true" />
        </ToolButton>
        <Divider />
        <ToolButton label="Undo" disabled={!s.canUndo} onClick={run((c) => c.undo())}>
          <Undo2 aria-hidden="true" />
        </ToolButton>
        <ToolButton label="Redo" disabled={!s.canRedo} onClick={run((c) => c.redo())}>
          <Redo2 aria-hidden="true" />
        </ToolButton>
      </div>

      {panel === "color" ? (
        <Swatches
          label="Text colour"
          colors={TEXT_COLORS}
          current={s.color}
          onPick={(v) => editor.chain().focus().setColor(v).run()}
          onClear={() => editor.chain().focus().unsetColor().run()}
          clearLabel="Default colour"
        />
      ) : null}
      {panel === "highlight" ? (
        <Swatches
          label="Highlight"
          colors={HIGHLIGHT_COLORS}
          current={s.highlightColor}
          onPick={(v) => editor.chain().focus().setHighlight({ color: v }).run()}
          onClear={() => editor.chain().focus().unsetHighlight().run()}
          clearLabel="No highlight"
        />
      ) : null}

      {linkOpen ? (
        <div className="flex flex-wrap items-start gap-2 border-t border-app-line p-2">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <label htmlFor={linkInputId} className="text-sm font-medium text-app-ink">
              Link URL
            </label>
            <input
              id={linkInputId}
              type="text"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              value={linkValue}
              aria-invalid={linkError ? true : undefined}
              aria-describedby={linkError ? `${linkInputId}-error` : undefined}
              placeholder="https://example.com"
              onChange={(e) => {
                setLinkValue(e.target.value);
                setLinkError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  applyLink();
                } else if (e.key === "Escape") {
                  e.preventDefault();
                  closeLink();
                }
              }}
              className="h-9 w-full rounded-md border border-app-line bg-app-surface px-2 text-sm text-app-ink focus-visible:outline-2 focus-visible:outline-app-accent"
            />
            {linkError ? (
              <p id={`${linkInputId}-error`} role="alert" className="text-sm text-destructive">
                {linkError}
              </p>
            ) : null}
          </div>
          <div className="flex items-center gap-1 self-end">
            <button
              type="button"
              onClick={applyLink}
              className={`${BUTTON_CLASS} bg-app-accent px-3 text-sm text-white hover:bg-app-accent`}
            >
              Apply link
            </button>
            {s.link ? (
              <button type="button" onClick={removeLink} className={`${BUTTON_CLASS} px-3 text-sm`}>
                Remove link
              </button>
            ) : null}
            <button type="button" onClick={closeLink} className={`${BUTTON_CLASS} px-3 text-sm`}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export type ScopeEditorProps = {
  /** A TipTap doc. Replaced in the editor whenever a different doc is passed in (not when its own change is echoed back). */
  value: unknown;
  editable: boolean;
  /** Called with the new TipTap doc JSON after each change the user makes. */
  onChange: (doc: unknown) => void;
  /** Accessible name of the writing surface. */
  label?: string;
};

/**
 * Rich-text editor for one scope entry (text size and colour, highlight, headings, alignment, lists, quotes, links). Read-only mode renders the same document
 * through TipTap with no toolbar. The editor is created in an effect (`immediatelyRender: false`), so it renders nothing
 * on the server and nothing touches `window` or `document` during render.
 */
export function ScopeEditor({
  value,
  editable,
  onChange,
  label = "Scope content",
}: ScopeEditorProps) {
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });
  const appliedRef = useRef<unknown>(value);

  const editor = useEditor(
    {
      immediatelyRender: false,
      editable,
      content: toDoc(value),
      extensions: [
        // StarterKit v3 bundles Link (configured separately below), Underline, Strike, Blockquote, CodeBlock and
        // HorizontalRule. Every render, read-only included, must register the same extensions, or a saved document
        // loses its alignment, colours and highlights when it is parsed.
        StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: false }),
        TextStyle,
        Color,
        FontSize,
        Highlight.configure({ multicolor: true }),
        TextAlign.configure({ types: ["heading", "paragraph"] }),
        Link.configure({
          openOnClick: false,
          autolink: false,
          HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" },
          isAllowedUri: (url) => isSafeHref(url),
        }),
        Placeholder.configure({ placeholder: "Describe the work in this part of the project…" }),
      ],
      editorProps: {
        attributes: editable
          ? { role: "textbox", "aria-multiline": "true", "aria-label": label }
          : { role: "document", "aria-label": label },
      },
      onUpdate: ({ editor: e }) => {
        const doc = e.getJSON();
        appliedRef.current = doc;
        onChangeRef.current(doc);
      },
    },
    [editable, label],
  );

  // A different document was passed in (switching entries, "Load latest"): show it without reporting it as an edit.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    if (value === appliedRef.current) return;
    appliedRef.current = value;
    const next = toDoc(value);
    if (!sameDoc(editor.getJSON(), next)) editor.commands.setContent(next, { emitUpdate: false });
  }, [editor, value]);

  if (!editor) {
    return (
      <div
        className="min-h-48 rounded-md border border-app-line bg-app-surface"
        aria-hidden="true"
      />
    );
  }

  return (
    <div className="rounded-md border border-app-line bg-app-surface focus-within:outline-2 focus-within:outline-app-accent">
      {editable ? <Toolbar editor={editor} /> : null}
      <div className={`${SURFACE_CLASS} ${editable ? "[&_.ProseMirror]:min-h-48" : ""}`}>
        <EditorContent editor={editor} />
      </div>
    </div>
  );
}
