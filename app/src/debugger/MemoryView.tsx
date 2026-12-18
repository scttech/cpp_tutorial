import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { shortAddress } from "./memory";
import type { Cell, MemoryModel } from "./memory";

// The memory view: the stack (a group per call), the globals and the heap, each value with its address and its bytes, and an arrow
// from every pointer to what it points at. The arrows are drawn over the right-hand edge from where the rows ended up; they are
// decoration, so the same information is in the text of each pointer's row ("points to *p") and its button.

const MAX_BYTES_SHOWN = 16;
const LANE = 9;

interface Path {
  key: string;
  d: string;
  hot: boolean;
}

export function MemoryView({ model }: Readonly<{ model: MemoryModel }>) {
  const box = useRef<HTMLDivElement>(null);
  const rows = useRef(new Map<string, HTMLElement>());
  const [paths, setPaths] = useState<Path[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hot, setHot] = useState<string | null>(null);
  const names = new Map(model.groups.flatMap((g) => g.cells).map((c) => [c.id, c.name]));

  const measure = useCallback(() => {
    const el = box.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    const w = el.clientWidth;
    const y = (id: string) => {
      const r = rows.current.get(id)?.getBoundingClientRect();
      return r ? r.top - top + r.height / 2 : null;
    };
    const out: Path[] = [];
    model.arrows.forEach((a, i) => {
      if (a.to === null) return;
      const y1 = y(a.from);
      const y2 = y(a.to);
      if (y1 === null || y2 === null) return;
      const x0 = w - 52;
      const bulge = x0 + 16 + (i % 4) * LANE;
      out.push({ key: `${a.from}>${a.to}`, d: `M ${x0} ${y1} C ${bulge} ${y1}, ${bulge} ${y2}, ${x0 + 2} ${y2}`, hot: hot === a.from || hot === a.to });
    });
    setPaths(out);
    setSize({ w, h: el.scrollHeight });
  }, [model, hot]);

  useLayoutEffect(() => {
    measure();
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [measure]);

  const bind = (id: string) => (el: HTMLElement | null) => {
    if (el) rows.current.set(id, el);
    else rows.current.delete(id);
  };
  const target = (id: string): string | null => model.arrows.find((a) => a.from === id)?.to ?? null;
  const shown = model.groups.filter((g) => g.cells.length > 0);

  return (
    <div className="mem" ref={box} data-testid="memory">
      {shown.length === 0 && <p className="muted small">Nothing in memory yet: no variable has been declared at this step.</p>}
      {shown.length > 0 && (
      <p className="muted small mem-note">
        Each row is one value: where it lives (the end of its address), its size, and its bytes in memory order. This computer stores a number's
        lowest byte first, so the int 258 (0x102) is <code>02 01 00 00</code>. An arrow runs from a pointer to the value it holds the address of.
      </p>
      )}
      <svg className="mem-arrows" width={size.w} height={size.h} aria-hidden="true">
        <defs>
          <marker id="mem-head" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
            <path d="M0,0 L8,4 L0,8 z" fill="currentColor" />
          </marker>
        </defs>
        {paths.map((p) => (
          <path key={p.key} d={p.d} className={p.hot ? "hot" : undefined} markerEnd="url(#mem-head)" />
        ))}
      </svg>
      {shown.map((g) => (
        <section key={g.key} className={`mem-group ${g.key.replace(/\d+$/, "")}`} aria-label={g.title}>
          <h4 className="mem-title">{g.title}</h4>
          <ul className="mem-cells">
            {g.cells.map((c) => (
              <Row key={c.id} cell={c} bind={bind(c.id)} to={target(c.id) ? (names.get(target(c.id)!) ?? null) : null} hot={hot === c.id || (hot !== null && target(hot) === c.id)} onHot={(on) => setHot(on ? c.id : null)} model={model} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

interface RowProps {
  cell: Cell;
  bind: (el: HTMLElement | null) => void;
  /** The name of the cell a pointer leads to. */
  to: string | null;
  hot: boolean;
  onHot: (on: boolean) => void;
  model: MemoryModel;
}

function Row({ cell: c, bind, to, hot, onHot, model }: Readonly<RowProps>) {
  const bytes = c.bytes?.match(/../g) ?? [];
  const arrow = model.arrows.find((a) => a.from === c.id);
  const pointer = c.points !== undefined;
  let where = "";
  if (pointer) {
    if (c.points === 0n) where = "points to nothing (null)";
    else if (arrow?.to) where = `points to ${to ?? "?"}${arrow.offset > 0 ? ` (${arrow.offset} bytes in)` : ""}`;
    else where = `points to 0x${c.points!.toString(16)}, which is not shown`;
  }
  return (
    <li ref={bind} className={`mem-row${c.changed ? " changed" : ""}${hot ? " hot" : ""}`} onMouseEnter={() => onHot(true)} onMouseLeave={() => onHot(false)}>
      <span className="mem-addr" title={`0x${c.addr.toString(16)}`}>
        {shortAddress(c.addr)}
      </span>
      <span className="mem-name">
        <span className="name">{c.name}</span>
        {c.type && <span className="type"> {c.type}</span>}
        <span className="muted"> · {c.size} {c.size === 1 ? "byte" : "bytes"}</span>
      </span>
      <span className="mem-bytes" aria-label={c.bytes ? `bytes ${bytes.join(" ")}` : "bytes not recorded"}>
        {bytes.slice(0, MAX_BYTES_SHOWN).map((b, i) => (
          <span key={i} className="mem-byte">
            {b}
          </span>
        ))}
        {bytes.length > MAX_BYTES_SHOWN && <span className="muted"> … +{bytes.length - MAX_BYTES_SHOWN}</span>}
        {!c.bytes && <span className="muted small">too big to show</span>}
      </span>
      <span className="mem-val">
        {pointer ? (
          <button className="link mem-ptr" type="button" onFocus={() => onHot(true)} onBlur={() => onHot(false)} onClick={() => onHot(!hot)} aria-pressed={hot} aria-label={`${c.name} ${where}`}>
            → {to ?? (c.points === 0n ? "null" : `0x${c.points!.toString(16)}`)}
          </button>
        ) : (
          c.text
        )}
      </span>
    </li>
  );
}
