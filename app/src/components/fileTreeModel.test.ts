import { describe, expect, it } from "vitest";
import { ancestorsOf, buildTree, languageOf, visibleItems, wantsTree } from "./fileTreeModel";

const paths = (items: { node: { path: string } }[]) => items.map((i) => i.node.path);

describe("buildTree", () => {
  it("puts folders first, sorted, and keeps the given order of files", () => {
    const tree = buildTree(["main.cpp", "src/z.cpp", "src/a.cpp", "include/tally/budget.hpp", "README.md"]);
    expect(tree.map((n) => n.path)).toEqual(["include", "src", "main.cpp", "README.md"]);
    expect(tree[1]!.children.map((n) => n.name)).toEqual(["z.cpp", "a.cpp"]);
    expect(tree[0]!.children[0]!.path).toBe("include/tally");
    expect(tree[0]!.children[0]!.children[0]).toMatchObject({ path: "include/tally/budget.hpp", name: "budget.hpp", kind: "file" });
  });

  it("is a flat list when there are no folders", () => {
    expect(buildTree(["b.cpp", "a.hpp"]).map((n) => [n.name, n.kind])).toEqual([
      ["b.cpp", "file"],
      ["a.hpp", "file"],
    ]);
  });
});

describe("visibleItems", () => {
  const tree = buildTree(["src/a.cpp", "src/deep/b.cpp", "main.cpp"]);

  it("lists every row with its level, parent and position when nothing is collapsed", () => {
    const items = visibleItems(tree, new Set());
    expect(paths(items)).toEqual(["src", "src/deep", "src/deep/b.cpp", "src/a.cpp", "main.cpp"]);
    expect(items.map((i) => i.level)).toEqual([1, 2, 3, 2, 1]);
    expect(items[2]).toMatchObject({ parent: "src/deep", pos: 1, size: 1 });
    expect(items[3]).toMatchObject({ parent: "src", pos: 2, size: 2 });
    expect(items[4]).toMatchObject({ parent: "", pos: 2, size: 2 });
  });

  it("hides the contents of a collapsed folder, however deep", () => {
    expect(paths(visibleItems(tree, new Set(["src"])))).toEqual(["src", "main.cpp"]);
    expect(paths(visibleItems(tree, new Set(["src/deep"])))).toEqual(["src", "src/deep", "src/a.cpp", "main.cpp"]);
  });
});

describe("helpers", () => {
  it("names the folders above a file", () => {
    expect(ancestorsOf("main.cpp")).toEqual([]);
    expect(ancestorsOf("a/b/c.cpp")).toEqual(["a", "a/b"]);
  });

  it("uses the tree for folders or more than six files, and tabs otherwise", () => {
    expect(wantsTree(["a.cpp", "b.hpp"])).toBe(false);
    expect(wantsTree(["a.cpp", "src/b.cpp"])).toBe(true);
    expect(wantsTree(["1", "2", "3", "4", "5", "6"].map((n) => `${n}.cpp`))).toBe(false);
    expect(wantsTree(["1", "2", "3", "4", "5", "6", "7"].map((n) => `${n}.cpp`))).toBe(true);
  });

  it("highlights only C++ files as C++", () => {
    expect(languageOf("src/ledger.cpp")).toBe("cpp");
    expect(languageOf("include/x.HPP")).toBe("cpp");
    expect(languageOf("README.md")).toBe("markdown");
    expect(languageOf("answers.txt")).toBe("plaintext");
    expect(languageOf("change.diff")).toBe("plaintext");
    expect(languageOf("Makefile")).toBe("plaintext");
    expect(languageOf("v1.2/notes")).toBe("plaintext");
  });
});
