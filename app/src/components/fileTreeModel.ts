/** Pure helpers for the lesson file tree (kept apart from the component so they can be unit tested). */

export interface TreeNode {
  /** Full path: "src/budget.cpp" for a file, "src" for a folder. */
  path: string;
  /** Last path segment, as shown. */
  name: string;
  kind: "file" | "dir";
  children: TreeNode[];
}

/**
 * Builds the folder tree for a lesson's files. Folders come before files at each level and are sorted
 * by name; files keep the order they were given in (the lesson's order: editable first, then read-only).
 */
export function buildTree(files: readonly string[]): TreeNode[] {
  const root: TreeNode = { path: "", name: "", kind: "dir", children: [] };
  const dirs = new Map<string, TreeNode>([["", root]]);
  const dirOf = (path: string): TreeNode => {
    const found = dirs.get(path);
    if (found) return found;
    const cut = path.lastIndexOf("/");
    const parent = dirOf(cut < 0 ? "" : path.slice(0, cut));
    const node: TreeNode = { path, name: path.slice(cut + 1), kind: "dir", children: [] };
    parent.children.push(node);
    dirs.set(path, node);
    return node;
  };
  for (const f of files) {
    const cut = f.lastIndexOf("/");
    dirOf(cut < 0 ? "" : f.slice(0, cut)).children.push({ path: f, name: f.slice(cut + 1), kind: "file", children: [] });
  }
  const order = (nodes: TreeNode[]): TreeNode[] => {
    const folders = nodes.filter((n) => n.kind === "dir").sort((a, b) => a.name.localeCompare(b.name));
    for (const d of folders) d.children = order(d.children);
    return [...folders, ...nodes.filter((n) => n.kind === "file")];
  };
  return order(root.children);
}

export interface VisibleItem {
  node: TreeNode;
  level: number;
  /** Path of the folder holding it ("" at the top level). */
  parent: string;
  /** 1-based position among its siblings, and how many siblings there are (aria-posinset / aria-setsize). */
  pos: number;
  size: number;
}

/** The rows a reader can see, top to bottom, with the contents of collapsed folders left out. */
export function visibleItems(tree: readonly TreeNode[], collapsed: ReadonlySet<string>): VisibleItem[] {
  const out: VisibleItem[] = [];
  const walk = (nodes: readonly TreeNode[], level: number, parent: string) => {
    nodes.forEach((node, i) => {
      out.push({ node, level, parent, pos: i + 1, size: nodes.length });
      if (node.kind === "dir" && !collapsed.has(node.path)) walk(node.children, level + 1, node.path);
    });
  };
  walk(tree, 1, "");
  return out;
}

/** The folders that contain a file ("a/b/c.cpp" -> ["a", "a/b"]). */
export function ancestorsOf(file: string): string[] {
  const parts = file.split("/").slice(0, -1);
  return parts.map((_, i) => parts.slice(0, i + 1).join("/"));
}

/** Whether a lesson's files are better shown as a tree than as a row of tabs. */
export const wantsTree = (files: readonly string[]): boolean => files.length > 6 || files.some((f) => f.includes("/"));

/** The Monaco language for a lesson file. Everything that is not C++ is shown as plain text or Markdown. */
const CPP_EXTENSIONS = new Set(["cpp", "cc", "cxx", "c", "h", "hpp", "hh", "hxx", "ipp", "inl", "tpp"]);

export function languageOf(file: string): string {
  const base = file.slice(file.lastIndexOf("/") + 1);
  const dot = base.lastIndexOf(".");
  const ext = dot < 0 ? "" : base.slice(dot + 1).toLowerCase();
  if (CPP_EXTENSIONS.has(ext)) return "cpp";
  if (ext === "md") return "markdown";
  return "plaintext";
}
