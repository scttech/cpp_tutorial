import { useSyncExternalStore } from "react";

// The playground: one scratch program you can edit and run from anywhere in the app. It is saved in this browser as you type
// (apart from the progress: nothing here is graded or counted), and shared between the side drawer and the full page.

export type Standard = "c++17" | "c++20" | "c++23";
export type Checks = "none" | "address" | "thread";

export interface PlaygroundState {
  code: string;
  stdin: string;
  std: Standard;
  checks: Checks;
  /** The drawer is open. */
  open: boolean;
  /** Drawer width in pixels. */
  width: number;
}

export const PLAYGROUND_KEY = "zth.playground.v1";
export const TEMPLATE = `#include <iostream>

int main() {
    std::cout << "Hello from the playground\\n";
}
`;
export const MAX_CODE = 200_000;
export const WIDTH = { min: 360, max: 1600, initial: 720 } as const;

const DEFAULT: PlaygroundState = { code: TEMPLATE, stdin: "", std: "c++20", checks: "none", open: false, width: WIDTH.initial };

export function sanitizePlayground(raw: unknown): PlaygroundState {
  const o = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  const width = typeof o.width === "number" && Number.isFinite(o.width) ? Math.round(Math.min(WIDTH.max, Math.max(WIDTH.min, o.width))) : DEFAULT.width;
  return {
    code: typeof o.code === "string" ? o.code.slice(0, MAX_CODE) : DEFAULT.code,
    stdin: typeof o.stdin === "string" ? o.stdin.slice(0, 20_000) : "",
    std: o.std === "c++17" || o.std === "c++20" || o.std === "c++23" ? o.std : DEFAULT.std,
    checks: o.checks === "address" || o.checks === "thread" ? o.checks : "none",
    open: o.open === true,
    width,
  };
}

/** The compiler flags for a run. Sanitizers only where the runner has them; threads always link on the server runner. */
export function playgroundFlags(s: Pick<PlaygroundState, "std" | "checks">, hasSanitizers: boolean, server: boolean): string[] {
  const flags = [`-std=${s.std}`, "-Wall", "-Wextra"];
  if (server) flags.push("-pthread");
  if (hasSanitizers && s.checks === "address") flags.push("-fsanitize=address,undefined");
  if (hasSanitizers && s.checks === "thread") flags.push("-fsanitize=thread");
  return flags;
}

/** A snippet without a main() cannot be run as it is (lesson code blocks are often fragments). */
export const hasMain = (code: string): boolean => /\bmain\s*\(/.test(code.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, ""));

function load(): PlaygroundState {
  try {
    const text = localStorage.getItem(PLAYGROUND_KEY);
    return sanitizePlayground(text ? JSON.parse(text) : null);
  } catch {
    return { ...DEFAULT };
  }
}

let current: PlaygroundState = load();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
let saveTimer: ReturnType<typeof setTimeout> | undefined;

function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      localStorage.setItem(PLAYGROUND_KEY, JSON.stringify(current));
    } catch {
      /* storage unavailable: it lasts for this visit */
    }
  }, 250);
}

export const getPlayground = (): PlaygroundState => current;

export function updatePlayground(patch: Partial<PlaygroundState>): void {
  current = sanitizePlayground({ ...current, ...patch });
  persist();
  emit();
}

/**
 * Open the drawer, optionally loading `code` into it. Asks before replacing a program that differs from the template and from `code`.
 * Returns false when the learner chose to keep what was there.
 */
export function openPlayground(code?: string, ask: (q: string) => boolean = (q) => confirm(q)): boolean {
  if (code !== undefined && code !== current.code) {
    const untouched = current.code.trim() === "" || current.code === TEMPLATE;
    if (!untouched && !ask("Replace the program in the playground with this code? (Your current playground program will be lost.)")) {
      updatePlayground({ open: true });
      return false;
    }
    updatePlayground({ code, open: true });
    return true;
  }
  updatePlayground({ open: true });
  return true;
}

export const closePlayground = () => updatePlayground({ open: false });

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const usePlayground = (): PlaygroundState => useSyncExternalStore(subscribe, getPlayground, getPlayground);

// Another tab changed the playground (the full page in its own tab, say): follow it, but keep this tab's drawer state.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key !== PLAYGROUND_KEY || !e.newValue) return;
    try {
      const other = sanitizePlayground(JSON.parse(e.newValue));
      current = { ...other, open: current.open, width: current.width };
      emit();
    } catch {
      /* ignore a bad value */
    }
  });
}
