import Editor from "@monaco-editor/react";
import type { OnMount } from "@monaco-editor/react";
import type * as Monaco from "monaco-editor";
import { useEffect, useRef, useState } from "react";
import "../monaco";
import { activeTheme, usePrefs } from "../prefs/prefs";
import { styleOf } from "../format/styles";
import { attachStyleHints } from "../format/hints";
import type { StyleHints } from "../format/hints";
import type { ResolvedTheme } from "../prefs/prefs";
import { Tabs, panelProps } from "./Tabs";
import { FileTree } from "./FileTree";
import { SearchPanel } from "./SearchPanel";
import type { SearchMatch } from "./searchFiles";
import { languageOf, wantsTree } from "./fileTreeModel";
import type { CompileDiagnostic } from "../runner/types";
import { SAFETY_OWNER, setSafetyMarkers } from "../safety/markers";
import type { Finding } from "../../../code-safety/src/index.ts";

interface Props {
  files: Record<string, string>;
  active: string;
  readonlyFiles: string[];
  diagnostics: CompileDiagnostic[];
  onChange(file: string, value: string): void;
  onSelect(file: string): void;
  onRun(): void;
  onRunTests(): void;
  jumpTo?: { file: string; line: number; column: number; nonce: number } | null;
  /** Called once the editor exists (the debugger attaches here). */
  onEditorMount?(editor: Monaco.editor.IStandaloneCodeEditor, monaco: typeof Monaco): void;
  /** Every file read-only, with this as the reason (while a debug recording is open). */
  locked?: string;
  /** Show the glyph margin (breakpoints). */
  glyphMargin?: boolean;
  /** Safety findings to draw as squiggles (the Safety panel). */
  safety?: readonly Finding[];
  /** May the editor underline code that differs from the chosen style (still subject to the setting)? False where a lesson grades the layout itself. */
  styleHints?: boolean;
}

/** The model of a lesson file, as the editor names it (created when the editor has not shown the file yet). */
export function lessonModel(monaco: typeof Monaco, name: string, text: string): Monaco.editor.ITextModel {
  const uri = monaco.Uri.parse(name);
  return monaco.editor.getModel(uri) ?? monaco.editor.createModel(text, languageOf(name), uri);
}

/** The lesson file a model holds (the reverse of lessonModel). */
export const lessonFileOf = (model: Monaco.editor.ITextModel): string => model.uri.path.replace(/^\//, "");

const SEVERITY = { error: 8, warning: 4, note: 2 } as const; // monaco MarkerSeverity values

export const MONACO_THEME: Record<ResolvedTheme, string> = { dark: "vs-dark", light: "vs", contrast: "hc-black" };

export function CodeEditor(p: Props) {
  const [ready, setReady] = useState(false);
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof Monaco | null>(null);
  // Keep latest callbacks reachable from Monaco commands registered once at mount.
  const [treeOpen, setTreeOpen] = useState(true);
  const [sidebar, setSidebar] = useState<"files" | "search">("files");
  const [seed, setSeed] = useState({ text: "", nonce: 0 });
  const [found, setFound] = useState<{ file: string; match: SearchMatch; nonce: number } | null>(null);

  // Ctrl+Shift+F (and the Search button): open the search panel, seeded with a one-line selection in the editor.
  const openSearch = () => {
    const editor = editorRef.current;
    const sel = editor?.getSelection();
    const text = sel && !sel.isEmpty() && sel.startLineNumber === sel.endLineNumber ? (editor?.getModel()?.getValueInRange(sel) ?? "") : "";
    setSeed((s) => ({ text, nonce: s.nonce + 1 }));
    setSidebar("search");
    setTreeOpen(true);
  };
  const cb = useRef({ run: p.onRun, tests: p.onRunTests, search: openSearch });
  cb.current = { run: p.onRun, tests: p.onRunTests, search: openSearch };
  const latest = useRef(p);
  latest.current = p;

  // Which file does a change belong to? Ask the editor's CURRENT model rather than trusting the
  // `active` prop captured by a render: when the user switches tabs Monaco swaps models and emits a
  // change event, and attributing that to the previously active file would overwrite it with the
  // new file's text. Events that do not actually change the file's text are ignored.
  const handleChange = (value: string | undefined) => {
    const model = editorRef.current?.getModel();
    const name = model ? lessonFileOf(model) : undefined;
    const cur = latest.current;
    if (!name || value === undefined || cur.files[name] === undefined) return;
    if (cur.files[name] === value) return;
    if (cur.readonlyFiles.includes(name)) return;
    cur.onChange(name, value);
  };

  const onMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    setReady(true);
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => cb.current.run());
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter, () => cb.current.tests());
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyF, () => cb.current.search());
    hintsRef.current = attachStyleHints(editor, monaco, () => latest.current.styleHints !== false);
    latest.current.onEditorMount?.(editor, monaco);
  };
  const hintsRef = useRef<StyleHints | null>(null);
  useEffect(() => () => hintsRef.current?.dispose(), []);

  // Compiler diagnostics -> squiggles on the matching file's model.
  useEffect(() => {
    const monaco = monacoRef.current;
    if (!monaco) return;
    for (const model of monaco.editor.getModels()) {
      const name = model.uri.path.replace(/^\//, "");
      const markers = p.diagnostics
        .filter((d) => d.file === name && d.line > 0 && d.severity !== "note")
        .map((d) => ({
          severity: SEVERITY[d.severity],
          message: d.friendly ? `${d.friendly}\n\n${d.message}` : d.message,
          startLineNumber: d.line,
          startColumn: d.column,
          endLineNumber: d.line,
          endColumn: Math.max(d.column + 1, model.getLineMaxColumn(Math.min(d.line, model.getLineCount()))),
        }));
      monaco.editor.setModelMarkers(model, "clang", markers);
    }
  }, [p.diagnostics, p.files, p.active]);

  // Safety findings -> squiggles under their own owner.
  useEffect(() => {
    const monaco = monacoRef.current;
    if (!monaco) return;
    for (const model of monaco.editor.getModels()) {
      if (p.safety) setSafetyMarkers(monaco, model, lessonFileOf(model), p.safety);
      else monaco.editor.setModelMarkers(model, SAFETY_OWNER, []);
    }
  }, [p.safety, p.files, p.active, ready]);

  useEffect(() => {
    if (p.jumpTo && p.jumpTo.file === p.active && editorRef.current) {
      editorRef.current.revealLineInCenter(p.jumpTo.line);
      editorRef.current.setPosition({ lineNumber: p.jumpTo.line, column: p.jumpTo.column });
      editorRef.current.focus();
    }
  }, [p.jumpTo, p.active]);

  // A search result: open its file (the editor swaps models when `active` changes), then select the match.
  useEffect(() => {
    const editor = editorRef.current;
    if (!found || found.file !== p.active || !editor) return;
    const { line, column, length } = found.match;
    editor.revealLineInCenter(line);
    editor.setSelection({ startLineNumber: line, startColumn: column, endLineNumber: line, endColumn: column + length });
    editor.focus();
  }, [found, p.active]);

  // Vim or Emacs keys: loaded on demand so the default editor does not pay for them.
  const prefs = usePrefs();
  // The file shown, or the lock on it, changed: the style hints follow (they are never shown in a read-only editor).
  useEffect(() => hintsRef.current?.refresh(), [p.active, p.locked, p.styleHints, p.readonlyFiles, ready]);
  const statusRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const editor = editorRef.current;
    if (!ready || !editor || prefs.keys === "default") return;
    let off: { dispose(): void } | null = null;
    let cancelled = false;
    void (async () => {
      try {
        if (prefs.keys === "vim") {
          const { initVimMode } = await import("monaco-vim");
          if (!cancelled && statusRef.current) off = initVimMode(editor, statusRef.current);
        } else {
          const { EmacsExtension } = await import("monaco-emacs");
          if (cancelled) return;
          const emacs = new EmacsExtension(editor);
          emacs.start();
          off = emacs;
        }
      } catch (e) {
        console.error("Could not load the keybindings; using the default ones.", e);
      }
    })();
    return () => {
      cancelled = true;
      off?.dispose();
    };
  }, [ready, prefs.keys]);

  const names = Object.keys(p.files);
  const tree = wantsTree(names);
  const errorFiles = new Set(p.diagnostics.filter((d) => d.severity === "error").map((d) => d.file));
  const ro = p.readonlyFiles.includes(p.active);
  const label = `Code editor, ${p.active}${ro ? ", read-only" : ""}. Press Ctrl+M to make the Tab key move focus out of the editor.`;
  const editor = (
    <Editor
      height="100%"
      theme={MONACO_THEME[activeTheme()]}
      language={languageOf(p.active)}
      path={p.active}
      value={p.files[p.active] ?? ""}
      onChange={handleChange}
      onMount={onMount}
      wrapperProps={panelProps("files", p.active)}
      options={{
        readOnly: !!p.locked || p.readonlyFiles.includes(p.active),
        ...(p.locked ? { readOnlyMessage: { value: p.locked } } : {}),
        glyphMargin: !!p.glyphMargin,
        minimap: { enabled: false },
        fontSize: prefs.editorFont,
        wordWrap: prefs.wordWrap ? "on" : "off",
        scrollBeyondLastLine: false,
        automaticLayout: true,
        tabSize: styleOf(prefs.style).indent,
        insertSpaces: true,
        detectIndentation: false,
        renderWhitespace: "selection",
        ariaLabel: label,
        accessibilitySupport: "auto",
      }}
    />
  );
  const vim = prefs.keys === "vim" && <div ref={statusRef} className="vim-status" aria-live="polite" />;
  if (!tree)
    return (
      <div className="editor">
        <Tabs
          prefix="files"
          label="Source files"
          tabs={names.map((n) => ({ id: n, label: <>{n}{p.readonlyFiles.includes(n) && <span className="ro"> (read-only)</span>}</> }))}
          value={p.active}
          onChange={p.onSelect}
        />
        {editor}
        {vim}
      </div>
    );
  // Many files, or files in folders: a collapsible tree beside the editor, and the open file's path above it.
  return (
    <div
      className="editor with-tree"
      onKeyDown={(e) => {
        // Outside the code editor (the tree, the search box) the shortcut is handled here; inside it, by the editor's own command.
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "f") {
          e.preventDefault();
          openSearch();
        }
      }}
    >
      <div className="editor-bar">
        <button
          type="button"
          className="ft-toggle"
          aria-expanded={treeOpen && sidebar === "files"}
          aria-controls="file-tree"
          onClick={() => {
            if (sidebar === "files") setTreeOpen((o) => !o);
            else {
              setSidebar("files");
              setTreeOpen(true);
            }
          }}
        >
          <span aria-hidden="true">{treeOpen && sidebar === "files" ? "◂" : "▸"}</span> Files
        </button>
        <button type="button" className="ft-toggle" aria-expanded={treeOpen && sidebar === "search"} aria-controls="file-tree" aria-keyshortcuts="Control+Shift+F" title="Find in all files (Ctrl+Shift+F)" onClick={openSearch}>
          Search
        </button>
        <span className="ft-current">
          {p.active}
          {ro && <span className="ro"> (read-only)</span>}
        </span>
      </div>
      <div className="editor-body">
        <div id="file-tree" className={`ft-panel${sidebar === "search" ? " wide" : ""}`} hidden={!treeOpen}>
          <div hidden={sidebar !== "files"}>
            <FileTree files={names} readonlyFiles={p.readonlyFiles} errorFiles={errorFiles} active={p.active} onOpen={p.onSelect} />
          </div>
          <div hidden={sidebar !== "search"}>
            <SearchPanel
              files={p.files}
              seed={seed}
              onOpen={(file, match) => {
                setFound({ file, match, nonce: Date.now() });
                p.onSelect(file);
              }}
            />
          </div>
        </div>
        <div className="editor-pane">{editor}</div>
      </div>
      {vim}
    </div>
  );
}
