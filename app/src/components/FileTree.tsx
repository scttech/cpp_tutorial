import { useEffect, useMemo, useRef, useState } from "react";
import { tabId } from "./Tabs";
import { ancestorsOf, buildTree, visibleItems } from "./fileTreeModel";

interface Props {
  /** Every lesson file, in lesson order. */
  files: string[];
  readonlyFiles: string[];
  /** Files with compile errors in them (marked in the tree). */
  errorFiles: ReadonlySet<string>;
  active: string;
  onOpen(file: string): void;
}

const dirId = (path: string) => `files-dir-${path}`;

/**
 * The lesson's files as a folder tree (WAI-ARIA tree pattern). One tab stop; Up/Down move, Right opens a
 * folder or steps into it, Left closes it or steps out to the parent, Home/End jump, Enter/Space or a click
 * opens a file in the editor (or toggles a folder). A file row's id is the same as the file's tab id, so the
 * editor panel stays labelled by whichever file is open.
 */
export function FileTree({ files, readonlyFiles, errorFiles, active, onOpen }: Props) {
  const tree = useMemo(() => buildTree(files), [files]);
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const [focused, setFocused] = useState(active);
  const rows = useRef<Record<string, HTMLLIElement | null>>({});

  // The open file is always reachable: open the folders it is in whenever it changes.
  useEffect(() => {
    setFocused(active);
    setCollapsed((c) => {
      const up = ancestorsOf(active).filter((d) => c.has(d));
      if (up.length === 0) return c;
      const next = new Set(c);
      for (const d of up) next.delete(d);
      return next;
    });
  }, [active]);

  const items = visibleItems(tree, collapsed);
  // If the focused row has just been hidden (its folder closed), focus falls back to that folder.
  const current = items.find((i) => i.node.path === focused) ?? items.find((i) => i.node.path === active) ?? items[0];

  const toggle = (path: string, open?: boolean) =>
    setCollapsed((c) => {
      const isOpen = !c.has(path);
      if (open === isOpen) return c;
      const next = new Set(c);
      if (isOpen) next.add(path);
      else next.delete(path);
      return next;
    });

  const focusRow = (path: string) => {
    setFocused(path);
    rows.current[path]?.focus();
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (!current) return;
    const i = items.indexOf(current);
    const node = current.node;
    const isDir = node.kind === "dir";
    const isOpen = isDir && !collapsed.has(node.path);
    switch (e.key) {
      case "ArrowDown":
        if (i + 1 < items.length) focusRow(items[i + 1]!.node.path);
        break;
      case "ArrowUp":
        if (i > 0) focusRow(items[i - 1]!.node.path);
        break;
      case "Home":
        focusRow(items[0]!.node.path);
        break;
      case "End":
        focusRow(items[items.length - 1]!.node.path);
        break;
      case "ArrowRight":
        if (isDir && !isOpen) toggle(node.path, true);
        else if (isOpen && node.children.length > 0) focusRow(node.children[0]!.path);
        break;
      case "ArrowLeft":
        if (isOpen) toggle(node.path, false);
        else if (current.parent) focusRow(current.parent);
        break;
      case "Enter":
      case " ":
        if (isDir) toggle(node.path);
        else onOpen(node.path);
        break;
      default:
        return;
    }
    e.preventDefault();
  };

  return (
    <ul className="file-tree" role="tree" aria-label="Source files" onKeyDown={onKey}>
      {items.map((item) => {
        const { node } = item;
        const isDir = node.kind === "dir";
        const ro = !isDir && readonlyFiles.includes(node.path);
        const bad = !isDir && errorFiles.has(node.path);
        return (
          <li
            key={node.path}
            ref={(el) => {
              rows.current[node.path] = el;
            }}
            id={isDir ? dirId(node.path) : tabId("files", node.path)}
            role="treeitem"
            aria-level={item.level}
            aria-posinset={item.pos}
            aria-setsize={item.size}
            aria-expanded={isDir ? !collapsed.has(node.path) : undefined}
            aria-selected={isDir ? undefined : node.path === active}
            aria-controls={isDir ? undefined : "files-panel"}
            tabIndex={current?.node.path === node.path ? 0 : -1}
            title={node.path}
            className={`ft-row${isDir ? " ft-dir" : ""}${node.path === active ? " on" : ""}`}
            style={{ paddingLeft: `${0.5 + (item.level - 1) * 0.9}rem` }}
            onClick={() => {
              setFocused(node.path);
              if (isDir) toggle(node.path);
              else onOpen(node.path);
            }}
          >
            <span className="ft-icon" aria-hidden="true">
              {isDir ? (collapsed.has(node.path) ? "▸" : "▾") : ""}
            </span>
            {node.name}
            {ro && <span className="ro"> (read-only)</span>}
            {bad && (
              <span className="ft-bad">
                <span aria-hidden="true"> ●</span>
                <span className="sr">, has errors</span>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
