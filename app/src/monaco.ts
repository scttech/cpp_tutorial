// Bundle Monaco locally (no CDN). Language definitions load lazily, so only C++ is fetched.
// Only the generic editor worker is wired up: we use no JSON/CSS/TS language services.
import { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import EditorWorker from "monaco-editor/editor/editor.worker.js?worker";
import { formatLines, formatSource } from "./format/format";
import { getPrefs } from "./prefs/prefs";

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });

// Format Document (Shift+Alt+F, the right-click menu, the command palette) and Format Selection, for every C++ editor:
// the lessons and the playground. The style is the learner's choice in Settings, read each time so a change applies at once.
const modelFile = (m: monaco.editor.ITextModel): string => m.uri.path.replace(/^\//, "") || "main.cpp";

monaco.languages.registerDocumentFormattingEditProvider("cpp", {
  displayName: "clang-format",
  async provideDocumentFormattingEdits(model) {
    const before = model.getValue();
    const after = await formatSource(before, modelFile(model), getPrefs().style);
    return after === before ? [] : [{ range: model.getFullModelRange(), text: after }];
  },
});

monaco.languages.registerDocumentRangeFormattingEditProvider("cpp", {
  displayName: "clang-format",
  async provideDocumentRangeFormattingEdits(model, range) {
    const before = model.getValue();
    const after = await formatLines(before, range.startLineNumber, range.endLineNumber, modelFile(model), getPrefs().style);
    return after === before ? [] : [{ range: model.getFullModelRange(), text: after }];
  },
});
