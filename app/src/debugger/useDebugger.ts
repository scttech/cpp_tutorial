import type * as Monaco from "monaco-editor";
import { useEffect, useRef, useState } from "react";
import type { DebugTrace, TestResult } from "../runner/types";
import { bpKey, move, view } from "./trace";
import type { Action, BpRule } from "./trace";

// The debugger's side of a code editor, shared by the Playground (one file) and the lesson page (several files in tabs):
// breakpoints in the glyph margin, the current line (and the selected caller's), the debugger's keys, and the recording
// being stepped through. Breakpoints and line marks are decorations on each file's MODEL, not on the editor, so they stay
// with their file when the editor switches tabs and move with the lines when the code is edited.

export interface DebugSession {
  trace: DebugTrace;
  stdout: string;
  stderr: string;
  /** Set when one test was recorded (not the program's main): its name and the result it gave. */
  test?: { name: string; result?: TestResult };
  /** How many of the trace's last watches were added only to print one expression: they are not shown as watches. */
  hiddenWatches?: number;
}

export interface Breakpoint {
  file: string;
  line: number;
  /** Stop here only when this expression holds (the recorder checks it when the program arrives at the line). */
  condition?: string;
  /** Stop here only from the Nth time on (counting only the arrivals where the condition held). */
  hits?: number;
}

/** What Continue needs to know about the breakpoints: "file:line" -> its condition and hit count. */
export const rulesOf = (list: readonly Breakpoint[]): Map<string, BpRule> =>
  new Map(list.map((b) => [bpKey(b.file, b.line), { ...(b.condition ? { condition: b.condition } : {}), ...(b.hits && b.hits > 1 ? { hits: b.hits } : {}) }]));

/** The keys the debugger answers to while a recording is open. */
export const DEBUG_KEYS: Record<string, Action> = { F8: "continue", "Shift+F8": "backContinue", F10: "over", F11: "into", "Shift+F11": "out" };

/** The keys of a keydown, as DEBUG_KEYS writes them ("F10", "Shift+F11"). */
export const keyName = (e: { key: string; shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean }) => {
  if (e.ctrlKey || e.altKey || e.metaKey) return "";
  return e.shiftKey ? `Shift+${e.key}` : e.key;
};

interface LineMark {
  file: string;
  line: number;
  cls: string;
  glyph: string;
  hover: string;
}

/** Where the program is at this step (and where the selected caller waits), as marks for the editor. */
export function lineMarks(session: DebugSession | null, step: number, frame: number): LineMark[] {
  if (!session || session.trace.steps.length === 0) return [];
  const last = session.trace.steps.length - 1;
  const v = view(session.trace, Math.min(step, last), session);
  const top = v.stack[0]!;
  const marks: LineMark[] = [
    step === last && session.trace.end.reason === "signal"
      ? { file: top.file, line: top.line, cls: "dbg-line crash", glyph: "dbg-at crash", hover: "The program crashed here" }
      : { file: top.file, line: top.line, cls: "dbg-line", glyph: "dbg-at", hover: "The program is here" },
  ];
  const sel = Math.min(frame, v.stack.length - 1);
  const caller = v.stack[sel]!;
  if (sel > 0) marks.push({ file: caller.file, line: caller.line, cls: "dbg-line caller", glyph: "dbg-at caller", hover: `${caller.fn} is here, waiting for the call to return` });
  return marks;
}

/** The frame the debugger shows (the selected one): its file and line. */
function shownPlace(session: DebugSession | null, step: number, frame: number): { file: string; line: number } | null {
  const marks = lineMarks(session, step, frame);
  return marks.at(-1) ?? null;
}

interface Options {
  /** The runner can debug: breakpoints and F9 are on. */
  enabled: boolean;
  /** The file a model holds, or null for a model that is not one of ours. */
  fileOf(model: Monaco.editor.ITextModel): string | null;
  /** The model of a file (created if the editor has not shown it yet), or null for a file that is not there. */
  modelOf(monaco: typeof Monaco, file: string): Monaco.editor.ITextModel | null;
  /** The file the editor shows now. */
  shownFile: string;
  /** Show this file in the editor (a lesson switches tabs; the Playground has only one file). */
  showFile?(file: string): void;
  /** Takes an action (a key, a button) before the recording does; returns true when it dealt with it (live debugging does). */
  intercept?(action: Action): boolean;
}

type Editor = Monaco.editor.IStandaloneCodeEditor;

export function useDebugger(opts: Options) {
  const o = useRef(opts);
  o.current = opts;
  const monacoRef = useRef<typeof Monaco | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const debuggingKey = useRef<Monaco.editor.IContextKey<boolean> | null>(null);
  const bpIds = useRef(new Map<Monaco.editor.ITextModel, string[]>());
  // a breakpoint's condition and hit count, by the id of its decoration (they move with the line when the code is edited)
  const bpMeta = useRef(new Map<string, { condition?: string; hits?: number }>());
  const markIds = useRef(new Map<Monaco.editor.ITextModel, string[]>());
  // What is drawn, kept to draw it again: replacing a model's whole text (the editor does, when it shows another file while
  // read-only) drops every decoration on it.
  const knownBreakpoints = useRef<Breakpoint[]>([]);
  const drawnMarks = useRef(new Map<string, Monaco.editor.IModelDeltaDecoration[]>());
  const [breakpoints, setBreakpoints] = useState<Breakpoint[]>([]);
  const [session, setSession] = useState<DebugSession | null>(null);
  const [step, setStepRaw] = useState(0);
  const [frame, setFrame] = useState(0);

  const live = <T,>(map: Map<Monaco.editor.ITextModel, T>) => {
    for (const m of [...map.keys()]) if (m.isDisposed()) map.delete(m);
    return map;
  };

  // ---- breakpoints
  const readBreakpoints = (): Breakpoint[] => {
    const out: Breakpoint[] = [];
    for (const [model, ids] of live(bpIds.current)) {
      const file = o.current.fileOf(model);
      if (!file) continue;
      const seen = new Set<number>();
      for (const id of ids) {
        const line = model.getDecorationRange(id)?.startLineNumber;
        if (line === undefined || seen.has(line)) continue;
        seen.add(line);
        out.push({ file, line, ...bpMeta.current.get(id) });
      }
    }
    return out.sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
  };
  const refresh = () => {
    knownBreakpoints.current = readBreakpoints();
    setBreakpoints(knownBreakpoints.current);
  };
  const setLines = (model: Monaco.editor.ITextModel, bps: { line: number; condition?: string; hits?: number }[]) => {
    const monaco = monacoRef.current;
    if (!monaco || model.isDisposed()) return;
    for (const old of bpIds.current.get(model) ?? []) bpMeta.current.delete(old);
    const ids = model.deltaDecorations(
      bpIds.current.get(model) ?? [],
      bps.map(({ line, condition, hits }) => ({
        range: new monaco.Range(line, 1, line, 1),
        options: {
          isWholeLine: true,
          glyphMarginClassName: condition || (hits ?? 1) > 1 ? "dbg-bp cond" : "dbg-bp",
          glyphMarginHoverMessage: {
            value: `Breakpoint${condition ? ` when ${condition}` : ""}${(hits ?? 1) > 1 ? `, from the ${hits}th time` : ""}: Continue stops here. Click to remove; edit it in the list of breakpoints.`,
          },
          stickiness: monaco.editor.TrackedRangeStickiness.NeverGrowsWhenTypingAtEdges,
        },
      })),
    );
    ids.forEach((id, k) => {
      const { condition, hits } = bps[k]!;
      if (condition || (hits ?? 1) > 1) bpMeta.current.set(id, { ...(condition ? { condition } : {}), ...(hits ? { hits } : {}) });
    });
    if (ids.length > 0) bpIds.current.set(model, ids);
    else bpIds.current.delete(model);
  };
  const toggleAt = (model: Monaco.editor.ITextModel, line: number) => {
    const file = o.current.fileOf(model);
    if (!file) return;
    const now = readBreakpoints().filter((b) => b.file === file);
    setLines(model, now.some((b) => b.line === line) ? now.filter((b) => b.line !== line) : [...now, { file, line }]);
    refresh();
  };
  const toggleHere = () => {
    const editor = editorRef.current;
    const model = editor?.getModel();
    const line = editor?.getPosition()?.lineNumber;
    if (model && line) toggleAt(model, line);
  };
  const clearBreakpoints = () => {
    for (const model of [...live(bpIds.current).keys()]) setLines(model, []);
    refresh();
  };
  /** Change a breakpoint's condition and hit count (an empty condition removes it). Returns whether the recording must be made
   *  again: the recorder checks a condition when it records, so a new or changed one needs a new recording. */
  const editBreakpoint = (file: string, line: number, edit: { condition?: string; hits?: number }): boolean => {
    for (const model of live(bpIds.current).keys()) {
      if (o.current.fileOf(model) !== file) continue;
      const all = readBreakpoints().filter((b) => b.file === file);
      const old = all.find((b) => b.line === line);
      if (!old) return false;
      const condition = edit.condition?.trim() || undefined;
      const hits = edit.hits && edit.hits > 1 ? Math.floor(edit.hits) : undefined;
      setLines(model, all.map((b) => (b.line === line ? { file, line, ...(condition ? { condition } : {}), ...(hits ? { hits } : {}) } : b)));
      refresh();
      return condition !== undefined && condition !== old.condition; // removing a condition needs nothing recorded
    }
    return false;
  };

  // ---- the recording
  /** Open a recording. `at`: the step to open at (recording the same run again with other watches keeps the place). */
  const start = (next: DebugSession, at?: number) => {
    const bps = rulesOf(readBreakpoints());
    const t = next.trace;
    // with breakpoints, the debugger opens at the first one; without, at the first line
    const first = t.steps.length > 0 ? t.frames[t.steps[0]!.s[0]!]! : null;
    setSession(next);
    if (at !== undefined) {
      setStepRaw(Math.min(Math.max(at, 0), Math.max(t.steps.length - 1, 0)));
      setFrame(0);
      return;
    }
    setStepRaw(bps.size > 0 && first && !bps.has(bpKey(first.file, first.line)) ? move(t, 0, "continue", bps) : 0);
    setFrame(0);
  };
  const act = (action: Action) => {
    if (o.current.intercept?.(action)) return;
    if (!session) return;
    setStepRaw(move(session.trace, step, action, rulesOf(breakpoints)));
    setFrame(0);
  };
  const actRef = useRef(act);
  actRef.current = act;
  const setStep = (i: number) => {
    setStepRaw(i);
    setFrame(0);
  };
  const stop = () => {
    setSession(null);
    editorRef.current?.focus();
  };

  /** Draw a model's breakpoints and marks again, after its text was replaced as a whole. */
  const redraw = (model: Monaco.editor.ITextModel | null) => {
    const file = model ? o.current.fileOf(model) : null;
    if (!model || !file) return;
    setLines(model, knownBreakpoints.current.filter((b) => b.file === file));
    const ids = model.deltaDecorations(markIds.current.get(model) ?? [], drawnMarks.current.get(file) ?? []);
    if (ids.length > 0) markIds.current.set(model, ids);
    else markIds.current.delete(model);
  };
  const redrawRef = useRef(redraw);
  redrawRef.current = redraw;

  /** Call from the editor's onMount. */
  const attach = (editor: Editor, monaco: typeof Monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
    // Monaco has its own F8 (next problem), so the debugger's keys apply in the editor only while a recording is open;
    // outside the editor, onKeyDown takes them.
    debuggingKey.current = editor.createContextKey<boolean>("zthDebugging", false);
    for (const [k, action] of Object.entries(DEBUG_KEYS)) {
      const code = monaco.KeyCode[k.replace("Shift+", "") as "F8" | "F10" | "F11"];
      editor.addCommand((k.startsWith("Shift+") ? monaco.KeyMod.Shift : 0) | code, () => actRef.current(action), "zthDebugging");
    }
    if (o.current.enabled) editor.addCommand(monaco.KeyCode.F9, () => toggleRef.current());
    editor.onMouseDown((e) => {
      const t = e.target.type;
      const model = editor.getModel();
      if (!o.current.enabled || !model || !e.target.position) return;
      if (t === monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN || t === monaco.editor.MouseTargetType.GUTTER_LINE_NUMBERS) {
        toggleAtRef.current(model, e.target.position.lineNumber);
      }
    });
    editor.onDidChangeModelContent((e) => {
      if (e.isFlush) redrawRef.current(editor.getModel());
      refreshRef.current();
    });
  };
  const toggleRef = useRef(toggleHere);
  toggleRef.current = toggleHere;
  const toggleAtRef = useRef(toggleAt);
  toggleAtRef.current = toggleAt;
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => debuggingKey.current?.set(session !== null), [session]);

  // the current line (and the selected caller's), in whichever files they are
  const target = shownPlace(session, step, frame);
  useEffect(() => {
    const monaco = monacoRef.current;
    if (!monaco) return;
    const byModel = new Map<Monaco.editor.ITextModel, Monaco.editor.IModelDeltaDecoration[]>();
    drawnMarks.current.clear();
    for (const m of lineMarks(session, step, frame)) {
      const deco = { range: new monaco.Range(m.line, 1, m.line, 1), options: { isWholeLine: true, className: m.cls, glyphMarginClassName: m.glyph, glyphMarginHoverMessage: { value: m.hover } } };
      drawnMarks.current.set(m.file, [...(drawnMarks.current.get(m.file) ?? []), deco]);
      const model = o.current.modelOf(monaco, m.file);
      if (model) byModel.set(model, [...(byModel.get(model) ?? []), deco]);
    }
    for (const model of new Set([...live(markIds.current).keys(), ...byModel.keys()])) {
      const ids = model.deltaDecorations(markIds.current.get(model) ?? [], byModel.get(model) ?? []);
      if (ids.length > 0) markIds.current.set(model, ids);
      else markIds.current.delete(model);
    }
    // a step in another file brings that file into view
    if (target && target.file !== o.current.shownFile) o.current.showFile?.(target.file);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `target` follows from these
  }, [session, step, frame]);

  // once the editor shows the file, scroll the line into view
  useEffect(() => {
    if (target && target.file === opts.shownFile) editorRef.current?.revealLineInCenterIfOutsideViewport(target.line);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `target` follows from these
  }, [session, step, frame, opts.shownFile]);

  // leaving the page takes the breakpoints and marks with it: another page may show a file of the same name in the same model
  useEffect(
    () => () => {
      for (const map of [bpIds.current, markIds.current]) {
        for (const [model, ids] of map) if (!model.isDisposed()) model.deltaDecorations(ids, []);
        map.clear();
      }
    },
    [],
  );

  const onKeyDown = (e: React.KeyboardEvent) => {
    const k = keyName(e);
    if (k === "F9" && opts.enabled) toggleHere();
    else if (session && k in DEBUG_KEYS) act(DEBUG_KEYS[k]!);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  /** The conditional breakpoints, as the runner wants them (at most 8: the runner checks no more). Read from the editor, not from
   *  state: an edit and the recording that follows it happen in the same event. */
  const conditions = () => readBreakpoints().filter((b) => b.condition).slice(0, 8).map((b) => ({ file: b.file, line: b.line, expr: b.condition! }));

  return { attach, breakpoints, clearBreakpoints, editBreakpoint, conditions, session, start, stop, act, step, setStep, frame, setFrame, onKeyDown };
}
