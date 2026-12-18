import type { DebugTrace, DebugValue } from "../runner/types";
import { view } from "./trace";
import type { FrameView } from "./trace";

// The memory view: the variables of the stack, the globals and what the pointers lead to on the heap, laid out by where they
// live, with their bytes. It is built from a recording made with the memory option (every value then has an address, a size, a
// region and its bytes), so it follows the stepping forwards and backwards like the rest of the debugger.

export type Region = "stack" | "heap" | "global" | "lib";

export interface Cell {
  /** Unique within the view: the region, address and name. */
  id: string;
  addr: bigint;
  size: number;
  region: Region;
  name: string;
  /** The type as written, for a variable; "" for what a pointer leads to. */
  type: string;
  /** The value as the debugger prints it. */
  text: string;
  /** Hex, in memory order (the lowest address first), when the value is small enough to have been recorded. */
  bytes?: string;
  /** Where this cell is a pointer, the address it holds (0 for a null pointer). */
  points?: bigint;
  /** Its bytes or its value differ from the previous step, or it was not there. */
  changed: boolean;
}

export interface Group {
  key: string;
  title: string;
  cells: Cell[];
}

export interface Arrow {
  from: string;
  /** The cell the pointer leads to, or null when it leads nowhere in the picture (null, freed, outside what is shown). */
  to: string | null;
  /** Where in that cell it points, in bytes, when that is not the start. */
  offset: number;
  /** The address it holds, for a pointer that leads nowhere in the picture. */
  address: bigint | null;
}

export interface MemoryModel {
  groups: Group[];
  arrows: Arrow[];
}

const MAX_FRAMES = 6;
const MAX_HEAP = 40;

const hex = (n: bigint) => `0x${n.toString(16)}`;
export const shortAddress = (a: bigint) => `…${a.toString(16).slice(-5).padStart(5, "0")}`;

function parseAddr(s: string | undefined): bigint | null {
  return s && /^0x[0-9a-f]+$/.test(s) ? BigInt(s) : null;
}

/** The address a pointer holds: from its bytes when it was recorded (8 bytes, little-endian), else from the text it prints. */
function pointerValue(node: DebugValue, type: string): bigint | undefined {
  if (!type.includes("*")) return undefined;
  if (node.b && node.b.length === 16) return BigInt(`0x${node.b.match(/../g)!.reverse().join("")}`);
  const m = /^(0x[0-9a-f]+)/.exec(node.v);
  return m ? BigInt(m[1]!) : node.v.startsWith("0x0") ? 0n : undefined;
}

const childName = (parent: string, child: string) => (child === "*" ? `*${parent}` : child.startsWith("[") ? `${parent}${child}` : `${parent}.${child}`);

interface Raw {
  cell: Omit<Cell, "changed">;
  node: DebugValue;
  type: string;
}

/** The model at step i, without the "changed" marks (see memoryAt). */
function raw(t: DebugTrace, i: number, frame: number): { groups: { key: string; title: string; cells: Raw[] }[]; arrows: Arrow[] } {
  const v = view(t, i, { stdout: "", stderr: "" });
  const stack = v.stack;
  const frames: { f: FrameView; k: number }[] = stack.slice(0, MAX_FRAMES).map((f, k) => ({ f, k }));
  const make = (name: string, type: string, node: DebugValue, region: Region | undefined): Raw | null => {
    const addr = parseAddr(node.a);
    if (addr === null || node.z === undefined) return null;
    const r = node.r ?? region ?? "stack";
    return { cell: { id: `${r}:${node.a}:${name}`, addr, size: node.z, region: r, name, type, text: node.v, ...(node.b ? { bytes: node.b } : {}) }, node, type };
  };
  const groups: { key: string; title: string; cells: Raw[] }[] = [];
  // the stack: one group per recorded call, the selected one first (it is the one whose variables the learner is looking at)
  const order = [...frames].sort((a, b) => (a.k === frame ? -1 : b.k === frame ? 1 : a.k - b.k));
  for (const { f, k } of order) {
    const cells = (f.vars ?? []).map((x) => make(x.name, x.type, x.value, "stack")).filter((c): c is Raw => c !== null);
    groups.push({ key: `stack${k}`, title: `${f.fn}${k === frame ? " (selected)" : ""}`, cells: cells.sort((a, b) => (a.cell.addr < b.cell.addr ? -1 : 1)) });
  }
  const globals = v.globals.map((x) => make(x.name, x.type, x.value, "global")).filter((c): c is Raw => c !== null);
  // the heap: what pointers lead to (and the elements of containers), found by walking the values
  const heap = new Map<string, Raw>();
  const walk = (name: string, node: DebugValue, depth: number) => {
    for (const [cname, child] of node.c ?? []) {
      const n = childName(name, cname);
      const r = child.r === "heap" ? make(n, "", child, "heap") : null;
      if (r && !heap.has(child.a!) && heap.size < MAX_HEAP) heap.set(child.a!, r);
      if (depth < 3) walk(n, child, depth + 1);
    }
  };
  for (const g of groups) for (const c of g.cells) walk(c.cell.name, c.node, 0);
  for (const c of globals) walk(c.cell.name, c.node, 0);
  const heapCells = [...heap.values()].sort((a, b) => (a.cell.addr < b.cell.addr ? -1 : 1));
  if (globals.length > 0) groups.push({ key: "globals", title: "Globals", cells: globals });
  if (heapCells.length > 0) groups.push({ key: "heap", title: "Heap", cells: heapCells });

  // which cell holds an address
  const all = groups.flatMap((g) => g.cells);
  const holder = (a: bigint) => all.find((c) => c.cell.addr <= a && a < c.cell.addr + BigInt(Math.max(c.cell.size, 1)));
  const arrows: Arrow[] = [];
  const pointers: Raw[] = [...all];
  for (const c of pointers) {
    const target = pointerValue(c.node, c.type || (c.node.c?.[0]?.[0] === "*" ? "*" : ""));
    if (target === undefined) continue;
    c.cell.points = target;
    if (target === 0n) {
      arrows.push({ from: c.cell.id, to: null, offset: 0, address: 0n });
      continue;
    }
    const h = holder(target);
    arrows.push(h ? { from: c.cell.id, to: h.cell.id, offset: Number(target - h.cell.addr), address: target } : { from: c.cell.id, to: null, offset: 0, address: target });
  }
  return { groups, arrows: arrows.filter((a) => a.to !== a.from) };
}

/** What the memory view shows at step i: the groups of cells and the arrows between them. A cell is marked changed when its bytes
 *  (or its text, where the bytes were not recorded) differ from the same place at the previous step, or it was not there. */
export function memoryAt(t: DebugTrace, i: number, frame = 0): MemoryModel {
  const now = raw(t, i, frame);
  const before = i > 0 ? raw(t, i - 1, frame) : null;
  const previous = new Map<string, string>();
  for (const g of before?.groups ?? []) for (const c of g.cells) previous.set(c.cell.id, c.cell.bytes ?? c.cell.text);
  // a recorded variable at the same address and name keeps its identity from step to step; the group (call) does not matter
  const changed = (c: Raw) => before !== null && previous.get(c.cell.id) !== (c.cell.bytes ?? c.cell.text);
  return {
    groups: now.groups.map((g) => ({ key: g.key, title: g.title, cells: g.cells.map((c) => ({ ...c.cell, changed: changed(c) })) })),
    arrows: now.arrows,
  };
}

export { hex };
