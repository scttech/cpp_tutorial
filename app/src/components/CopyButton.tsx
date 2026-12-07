import { useEffect, useRef, useState } from "react";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { openPlayground } from "../state/playground";

/** Put text on the clipboard. Falls back to a hidden text area where the Clipboard API is missing or blocked. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to the older way */
  }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

const CopyIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <rect x="5" y="5" width="9" height="9" rx="1.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
    <path d="M11 5V3.5A1.5 1.5 0 0 0 9.5 2h-6A1.5 1.5 0 0 0 2 3.5v6A1.5 1.5 0 0 0 3.5 11H5" fill="none" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);
const CheckIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** A small copy button. `text` is read when it is pressed, so it can follow an editable snippet. */
export function CopyButton({ text, label = "Copy code", className = "" }: { text: () => string; label?: string; className?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const t = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(t);
  }, [state]);
  return (
    <>
      <button
        type="button"
        className={`copy-btn ${state === "copied" ? "copied" : ""} ${className}`.trim()}
        aria-label={label}
        title={state === "copied" ? "Copied" : state === "failed" ? "Could not copy" : label}
        onClick={() => void copyText(text()).then((ok) => setState(ok ? "copied" : "failed"))}
      >
        {state === "copied" ? <CheckIcon /> : <CopyIcon />}
      </button>
      <span className="sr" role="status">
        {state === "copied" ? "Copied to the clipboard." : state === "failed" ? "Could not copy." : ""}
      </span>
    </>
  );
}

const PlayIcon = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <path d="M5 3.5v9l7.5-4.5z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
  </svg>
);

/** Loads the code into the playground and opens it (asking before replacing a program you were working on). */
export function PlayButton({ text, label = "Open in playground" }: { text: () => string; label?: string }) {
  return (
    <button type="button" className="copy-btn" aria-label={label} title={label} onClick={() => openPlayground(text())}>
      <PlayIcon />
    </button>
  );
}

/** A <pre> with copy (and, for C++, open-in-playground) buttons in its corner. They use the text shown, without the buttons. */
export function CodeBlock({ children, className, runnable = false, ...rest }: ComponentPropsWithoutRef<"pre"> & { children?: ReactNode; runnable?: boolean }) {
  const ref = useRef<HTMLPreElement>(null);
  const text = () => ref.current?.textContent ?? "";
  return (
    <div className={`code-wrap${runnable ? " two" : ""}`}>
      <pre ref={ref} className={className} {...rest}>
        {children}
      </pre>
      <span className="code-actions">
        {runnable && <PlayButton text={text} />}
        <CopyButton text={text} />
      </span>
    </div>
  );
}
