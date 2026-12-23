// Live style hints: while you type, the code is compared with what the chosen style would produce, and every run of lines that
// differs gets a blue underline. Ctrl+. (the lightbulb) offers to fix that run, or to format the whole file. The comparison is
// debounced, runs in the browser (clang-format as WebAssembly) and never changes the text by itself.
import type * as Monaco from "monaco-editor";
import { getPrefs, subscribePrefs } from "../prefs/prefs";
import { lineHunks } from "./diff";
import type { Hunk } from "./diff";
import { formatSource } from "./format";
import { styleOf } from "./styles";

export const STYLE_OWNER = "zth-style";
const DEBOUNCE_MS = 700;

interface Result {
  version: number;
  after: string;
  hunks: Hunk[];
}
/** The latest comparison for each model, so the lightbulb can offer the matching fix. */
const results = new Map<string, Result>();
let providerFor: typeof Monaco | null = null;

const fileOf = (m: Monaco.editor.ITextModel): string => m.uri.path.replace(/^\//, "") || "main.cpp";

/** The text edit that writes `h`'s lines the way the formatter does. */
export function hunkEdit(model: Monaco.editor.ITextModel, h: Hunk): { range: Monaco.IRange; text: string } {
  const last = model.getLineCount();
  if (h.end < h.start) return { range: { startLineNumber: h.start, startColumn: 1, endLineNumber: h.start, endColumn: 1 }, text: h.lines.join("\n") + "\n" }; // an insertion
  if (h.lines.length > 0) return { range: { startLineNumber: h.start, startColumn: 1, endLineNumber: h.end, endColumn: model.getLineMaxColumn(h.end) }, text: h.lines.join("\n") };
  // removing lines takes their line break with them
  if (h.end < last) return { range: { startLineNumber: h.start, startColumn: 1, endLineNumber: h.end + 1, endColumn: 1 }, text: "" };
  if (h.start > 1) return { range: { startLineNumber: h.start - 1, startColumn: model.getLineMaxColumn(h.start - 1), endLineNumber: h.end, endColumn: model.getLineMaxColumn(h.end) }, text: "" };
  return { range: { startLineNumber: 1, startColumn: 1, endLineNumber: h.end, endColumn: model.getLineMaxColumn(h.end) }, text: "" };
}

function message(label: string, h: Hunk): string {
  if (h.lines.length === 0) return `${label} style removes ${h.end > h.start ? "these lines" : "this line"}.`;
  if (h.end < h.start) return `${label} style puts ${h.lines.length > 1 ? "lines" : "a line"} here.`;
  if (h.start === h.end && h.lines.length === 1) {
    const w = h.lines[0]!.trim();
    return `${label} style writes this line as:\n${w.length > 90 ? w.slice(0, 87) + "…" : w}`;
  }
  return `${label} style lays these ${h.end - h.start + 1} lines out differently.`;
}

function markersFor(model: Monaco.editor.ITextModel, hunks: Hunk[], label: string): Monaco.editor.IMarkerData[] {
  const lines = model.getLineCount();
  return hunks.map((h, i) => {
    // an insertion (or a removal) has no text of its own to underline: use the line it sits at
    const first = Math.min(Math.max(h.start, 1), lines);
    const last = Math.min(Math.max(h.end, first), lines);
    return {
      severity: 2, // MarkerSeverity.Info: a blue wave, not an error
      message: `${message(label, h)}\nQuick fix: Ctrl+. · Format the file: Shift+Alt+F`,
      source: "style",
      code: String(i),
      startLineNumber: first,
      startColumn: Math.max(1, model.getLineFirstNonWhitespaceColumn(first)),
      endLineNumber: last,
      endColumn: model.getLineMaxColumn(last),
    };
  });
}

function ensureProvider(monaco: typeof Monaco): void {
  if (providerFor === monaco) return;
  providerFor = monaco;
  monaco.languages.registerCodeActionProvider(
    "cpp",
    {
      provideCodeActions(model, _range, context) {
        const r = results.get(model.uri.toString());
        const mine = context.markers.filter((m) => m.source === "style");
        if (!r || r.version !== model.getVersionId() || mine.length === 0) return { actions: [], dispose() {} };
        const actions: Monaco.languages.CodeAction[] = [];
        for (const m of mine) {
          const h = r.hunks[Number(m.code)];
          if (!h) continue;
          const e = hunkEdit(model, h);
          actions.push({
            title: "Fix the style here",
            kind: "quickfix",
            diagnostics: [m],
            isPreferred: true,
            edit: { edits: [{ resource: model.uri, versionId: r.version, textEdit: e }] },
          });
        }
        actions.push({
          title: "Format the whole file",
          kind: "quickfix",
          edit: { edits: [{ resource: model.uri, versionId: r.version, textEdit: { range: model.getFullModelRange(), text: r.after } }] },
        });
        return { actions, dispose() {} };
      },
    },
    { providedCodeActionKinds: ["quickfix"] },
  );
}

export interface StyleHints {
  /** Look again (the file shown, the style or the setting changed). */
  refresh(): void;
  dispose(): void;
}

/**
 * Keep an editor's style hints up to date. `allowed` says whether this editor may show them at all (not while a lesson
 * grades its own layout, say); hints are never shown in a read-only editor.
 */
export function attachStyleHints(editor: Monaco.editor.IStandaloneCodeEditor, monaco: typeof Monaco, allowed: () => boolean): StyleHints {
  ensureProvider(monaco);
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;

  const clear = (model: Monaco.editor.ITextModel | null) => {
    if (!model) return;
    results.delete(model.uri.toString());
    monaco.editor.setModelMarkers(model, STYLE_OWNER, []);
  };

  const run = async () => {
    const model = editor.getModel();
    if (disposed || !model) return;
    const readOnly = editor.getOption(monaco.editor.EditorOption.readOnly);
    if (!getPrefs().styleHints || readOnly || !allowed()) return clear(model);
    const version = model.getVersionId();
    const before = model.getValue();
    let after: string;
    try {
      after = await formatSource(before, fileOf(model), getPrefs().style);
    } catch {
      return; // the formatter could not load: no hints, and nothing else is affected
    }
    if (disposed || model.isDisposed() || model.getVersionId() !== version) return; // typed again meanwhile: a newer run follows
    const hunks = lineHunks(before, after);
    results.set(model.uri.toString(), { version, after, hunks });
    monaco.editor.setModelMarkers(model, STYLE_OWNER, markersFor(model, hunks, styleOf(getPrefs().style).label));
  };

  const soon = (ms = DEBOUNCE_MS) => {
    clearTimeout(timer);
    timer = setTimeout(() => void run(), ms);
  };

  // Only a change (typing, a fix, Format) starts the comparison, not opening a file: code you have not touched is left alone.
  const onContent = editor.onDidChangeModelContent(() => soon());
  // A setting changed (the style, hints on or off) or the file shown did: refresh what is already underlined, or clear it.
  const refresh = () => {
    const model = editor.getModel();
    if (!getPrefs().styleHints || editor.getOption(monaco.editor.EditorOption.readOnly) || !allowed()) clear(model);
    else if (model && results.has(model.uri.toString())) soon(0);
  };
  const off = subscribePrefs(refresh);
  return {
    refresh,
    dispose() {
      disposed = true;
      clearTimeout(timer);
      onContent.dispose();
      off();
      clear(editor.getModel());
    },
  };
}
