// The code styles a learner can pick in Settings. Each one is a clang-format configuration, so what the editor
// formats to is exactly what the real tool would do. None of them affects a lesson's tests.

export type StyleId = "google" | "llvm" | "mozilla" | "webkit" | "microsoft" | "gnu" | "stroustrup";

export interface CodeStyle {
  id: StyleId;
  label: string;
  /** One line for the Settings page: what makes this style look the way it does. */
  summary: string;
  /** Spaces per indent level (the editor's Tab and auto-indent follow it). */
  indent: number;
  /** The clang-format configuration (JSON text, which clang-format reads as YAML). */
  config: string;
}

const cfg = (o: Record<string, unknown>): string => JSON.stringify(o);

export const STYLES: readonly CodeStyle[] = [
  {
    id: "google",
    label: "Google",
    summary: "2 spaces, opening brace on the same line, 80 columns, pointer hugs the type (int* p).",
    indent: 2,
    config: cfg({ BasedOnStyle: "Google" }),
  },
  {
    id: "llvm",
    label: "LLVM",
    summary: "2 spaces, opening brace on the same line, 80 columns, pointer hugs the name (int *p).",
    indent: 2,
    config: cfg({ BasedOnStyle: "LLVM" }),
  },
  {
    id: "mozilla",
    label: "Mozilla",
    summary: "2 spaces, 80 columns; the brace of a function goes on its own line, other braces stay on the line.",
    indent: 2,
    config: cfg({ BasedOnStyle: "Mozilla" }),
  },
  {
    id: "webkit",
    label: "WebKit",
    summary: "4 spaces, no line-length limit; the brace of a function goes on its own line, other braces stay on the line.",
    indent: 4,
    config: cfg({ BasedOnStyle: "WebKit" }),
  },
  {
    id: "microsoft",
    label: "Microsoft",
    summary: "4 spaces, 120 columns, every opening brace on its own line (Allman), pointer hugs the name (int *p).",
    indent: 4,
    config: cfg({ BasedOnStyle: "Microsoft" }),
  },
  {
    id: "gnu",
    label: "GNU",
    summary: "2 spaces, braces on their own line and indented, a space before every call parenthesis, pointer hugs the name (int *p).",
    indent: 2,
    config: cfg({ BasedOnStyle: "GNU" }),
  },
  {
    id: "stroustrup",
    label: "Stroustrup",
    summary: "4 spaces, 100 columns, braces on the same line except that else and catch start a new line.",
    indent: 4,
    config: cfg({ BasedOnStyle: "LLVM", IndentWidth: 4, ColumnLimit: 100, BreakBeforeBraces: "Stroustrup", PointerAlignment: "Left" }),
  },
];

export const DEFAULT_STYLE: StyleId = "google";
export const STYLE_IDS: readonly StyleId[] = STYLES.map((s) => s.id);

export const styleOf = (id: StyleId): CodeStyle => STYLES.find((s) => s.id === id) ?? STYLES[0]!;

/** A short program that shows what a style changes (braces, spacing, pointers, wrapping), for the Settings preview. */
export const SAMPLE = `#include <iostream>
#include <vector>
namespace demo{
struct Item{int* ptr;std::string name;};
int total(const std::vector<int>& values,int bonus){
int sum=bonus;
for(int v:values){if(v>0){sum+=v;}else{sum-=1;}}
try{return sum;}catch(const std::exception& e){return -1;}
}
}
`;
