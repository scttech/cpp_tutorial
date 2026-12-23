// Formatting with clang-format compiled to WebAssembly: the same program the Docker runner has, so the browser build
// and the Docker build agree. The ~2.7 MB module is fetched the first time something is formatted, never before.
import type { StyleId } from "./styles";
import { styleOf } from "./styles";

interface Formatter {
  format(source: string, filename: string, style: string): string;
  format_line_range(source: string, first: number, last: number, filename: string, style: string): string;
}

let loader: () => Promise<Formatter> = async () => {
  const mod = await import("@wasm-fmt/clang-format/vite");
  await mod.default();
  return mod as unknown as Formatter;
};
let loaded: Promise<Formatter> | null = null;

/** Swap in another way of loading the formatter (the tests load the Node build). */
export function setFormatterLoader(l: () => Promise<Formatter>): void {
  loader = l;
  loaded = null;
}

const formatter = (): Promise<Formatter> => {
  loaded ??= loader().catch((e: unknown) => {
    loaded = null; // a failed download is tried again next time
    throw e;
  });
  return loaded;
};

/** The whole file, formatted. Code clang-format cannot make sense of comes back as it was (it never throws on bad syntax). */
export async function formatSource(source: string, filename: string, style: StyleId): Promise<string> {
  const f = await formatter();
  return f.format(source, filename, styleOf(style).config);
}

/** Only lines first..last (1-based, inclusive); the rest of the file comes back untouched. */
export async function formatLines(source: string, first: number, last: number, filename: string, style: StyleId): Promise<string> {
  const f = await formatter();
  return f.format_line_range(source, first, last, filename, styleOf(style).config);
}
