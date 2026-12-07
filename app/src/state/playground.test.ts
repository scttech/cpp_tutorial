import { describe, expect, it } from "vitest";
import { getPlayground, hasMain, MAX_CODE, openPlayground, playgroundFlags, sanitizePlayground, TEMPLATE, updatePlayground, WIDTH } from "./playground";

describe("sanitizePlayground", () => {
  it("falls back to the template and defaults", () => {
    expect(sanitizePlayground(null)).toEqual({ code: TEMPLATE, stdin: "", std: "c++20", checks: "none", open: false, width: WIDTH.initial });
    expect(sanitizePlayground({ std: "c++98", checks: "memory", width: "wide", code: 5 })).toMatchObject({ code: TEMPLATE, std: "c++20", checks: "none", width: WIDTH.initial });
  });
  it("keeps good values, clamps the width and caps the code", () => {
    expect(sanitizePlayground({ code: "int main(){}", std: "c++23", checks: "thread", open: true, width: 99_999 })).toMatchObject({ code: "int main(){}", std: "c++23", checks: "thread", open: true, width: WIDTH.max });
    expect(sanitizePlayground({ width: 10 }).width).toBe(WIDTH.min);
    expect(sanitizePlayground({ code: "x".repeat(MAX_CODE + 10) }).code).toHaveLength(MAX_CODE);
  });
});

describe("playgroundFlags", () => {
  it("the standard and warnings; threads link on the server", () => {
    expect(playgroundFlags({ std: "c++17", checks: "none" }, true, true)).toEqual(["-std=c++17", "-Wall", "-Wextra", "-pthread"]);
    expect(playgroundFlags({ std: "c++20", checks: "none" }, false, false)).toEqual(["-std=c++20", "-Wall", "-Wextra"]);
  });
  it("sanitizers only where the runner has them", () => {
    expect(playgroundFlags({ std: "c++20", checks: "address" }, true, true)).toContain("-fsanitize=address,undefined");
    expect(playgroundFlags({ std: "c++20", checks: "thread" }, true, true)).toContain("-fsanitize=thread");
    expect(playgroundFlags({ std: "c++20", checks: "address" }, false, false).some((f) => f.startsWith("-fsanitize"))).toBe(false);
  });
});

describe("hasMain", () => {
  it("finds main, but not in a comment", () => {
    expect(hasMain(TEMPLATE)).toBe(true);
    expect(hasMain("int main(int argc, char** argv) {}")).toBe(true);
    expect(hasMain("int raw[4]; // like main() would")).toBe(false);
    expect(hasMain("/* main( */ int x;")).toBe(false);
  });
});

describe("openPlayground", () => {
  it("loads code straight away over the template, and asks before replacing a program of yours", () => {
    updatePlayground({ code: TEMPLATE, open: false });
    let asked = 0;
    const no = () => {
      asked++;
      return false;
    };
    expect(openPlayground("int main() { return 1; }", no)).toBe(true);
    expect(asked).toBe(0);
    expect(getPlayground()).toMatchObject({ code: "int main() { return 1; }", open: true });

    expect(openPlayground("int main() { return 2; }", no)).toBe(false);
    expect(asked).toBe(1);
    expect(getPlayground().code).toBe("int main() { return 1; }"); // kept, but the drawer is open
    expect(getPlayground().open).toBe(true);

    expect(openPlayground("int main() { return 2; }", () => true)).toBe(true);
    expect(getPlayground().code).toBe("int main() { return 2; }");
  });
  it("opening without code keeps the program", () => {
    updatePlayground({ code: "int main() {}", open: false });
    openPlayground(undefined, () => false);
    expect(getPlayground()).toMatchObject({ code: "int main() {}", open: true });
  });
});
