import { Suspense, lazy, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { closePlayground, getPlayground, openPlayground, updatePlayground, usePlayground, WIDTH } from "../state/playground";

// Monaco is large: the playground's editor loads only when it is first opened.
const Playground = lazy(() => import("./Playground"));
export const PlaygroundPage = () => (
  <main className="pg-page">
    <Suspense fallback={<p className="muted">Loading the editor…</p>}>
      <Playground mode="page" />
    </Suspense>
  </main>
);

const CodeIcon = () => (
  <svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
    <path d="M5.5 4L2 8l3.5 4M10.5 4L14 8l-3.5 4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** The floating Playground button (bottom right, every page) and the drawer it opens. Not shown on the full playground page. */
export function PlaygroundHost() {
  const s = usePlayground();
  const onPage = useLocation().pathname.startsWith("/playground");
  const fab = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(s.open);

  // closing gives the focus back to the button that opened it
  useEffect(() => {
    if (wasOpen.current && !s.open) fab.current?.focus();
    wasOpen.current = s.open;
  }, [s.open]);

  // the drawer leaves room on the right, so the page underneath stays usable
  useEffect(() => {
    const root = document.documentElement;
    if (s.open && !onPage) root.style.setProperty("--pg-width", `${s.width}px`);
    else root.style.removeProperty("--pg-width");
    root.classList.toggle("pg-open", s.open && !onPage);
  }, [s.open, s.width, onPage]);

  if (onPage) return null;

  const startResize = (e: React.PointerEvent) => {
    e.preventDefault();
    const move = (ev: PointerEvent) => updatePlayground({ width: window.innerWidth - ev.clientX });
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const keyResize = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 120 : 40;
    if (e.key === "ArrowLeft") updatePlayground({ width: getPlayground().width + step });
    else if (e.key === "ArrowRight") updatePlayground({ width: getPlayground().width - step });
    else return;
    e.preventDefault();
  };

  return (
    <>
      {!s.open && (
        <button ref={fab} className="pg-fab" type="button" onClick={() => openPlayground()} title="Open the playground: write and run any C++ (Ctrl+Enter runs it)">
          <CodeIcon /> Playground
        </button>
      )}
      {s.open && (
        <aside
          className="pg-drawer"
          aria-label="Playground"
          style={{ width: `min(${s.width}px, 100vw)` }}
          onKeyDown={(e) => {
            // Escape closes the drawer, except inside the editor (Monaco uses it for its own popups)
            if (e.key === "Escape" && !(e.target as HTMLElement).closest(".monaco-editor")) closePlayground();
          }}
        >
          <div
            className="pg-resize"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize the playground (left and right arrows)"
            aria-valuemin={WIDTH.min}
            aria-valuemax={WIDTH.max}
            aria-valuenow={s.width}
            tabIndex={0}
            onPointerDown={startResize}
            onKeyDown={keyResize}
          />
          <Suspense fallback={<p className="muted pg-loading">Loading the editor…</p>}>
            <Playground mode="drawer" />
          </Suspense>
        </aside>
      )}
    </>
  );
}
