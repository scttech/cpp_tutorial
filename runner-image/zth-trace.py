"""Records a step-by-step trace of a program for the debugger (Playground and lessons). Run by zth-run.py (mode "debug") as
    gdb -batch -nx -x /opt/zth/zth-trace.py      with ZTH_TRACE_CONFIG=<path of a JSON config>
config = {"program": "/work/a.out", "files": ["main.cpp", ...], "stdin": path, "stdout": path, "stderr": path,
          "out": path of the trace, "wallS": seconds, "maxSteps": n, "maxBytes": n, "env"?: {name: value},
          "watches"?: [expression, ...], "conditions"?: [{"file": "main.cpp", "line": n, "expr": expression}, ...],
          "memory"?: true}

Only the files listed are the learner's code: anything else (a lesson's hidden tests in /work, the standard library, a test
framework) is run through, not recorded. "env" is set in the program's environment (ZTH_ONLY: debug one test).

The program runs once; every time it reaches a new line of the learner's own code, the call stack (the learner's frames
only), each frame's variables and the amount of output so far are recorded. Frames, global sets and values are each stored once and shared
between the steps that have them. The browser then steps through the
recording, forwards and backwards. Standard-library code is stepped over, but a breakpoint at every function in the
learner's files still stops inside callbacks (a comparator passed to std::sort, a lambda given to std::for_each).

trace = {
  "steps":  [{"s": [frame ids, newest first], "g": globals id or -1, "o": stdout bytes so far, "e": stderr bytes so far,
              "w": id of the watch values (only when there are watches),
              "c": [indexes of the conditions that hold here (only when a condition is checked at this line and one holds)]}],
  "frames": [{"fn": name, "file": "main.cpp", "line": n, "vars": [var, ...] or null}],  # null: too deep to record
  "globals": [[var, ...]],
  "values": [node, ...],
  "watches": [expression, ...],      # as asked for
  "watchSets": [[[type, id in values], ...]],   # per step, one entry per watch; a value that could not be evaluated has "x": true
  "conditions": [{"file", "line", "expr"}, ...],  # the conditional breakpoints as asked for; step "c" indexes into this
  "conditionErrors": [message or null, ...],      # per condition: why it could not be evaluated (the breakpoint then stops every time)
  "end": {"reason": "exited" | "signal" | "steps" | "size" | "time" | "error", "exitCode"?: n, "signal"?: "SIGSEGV", "message"?: str}
}
var = [name, type, id in values]; node = {"v": text, "c"?: [[name, node], ...], "more"?: number of children not shown, "x"?: true (an error message),
        and with "memory": "a": address "0x...", "z": size in bytes, "r": "stack" | "heap" | "global" | "lib", "b": the bytes as hex (up to 64)}
"""
import gdb  # gdb.error (and gdb.MemoryError, a gdb.error) are RuntimeErrors
import json
import os
import re
import signal
import threading
import time

CFG = json.load(open(os.environ["ZTH_TRACE_CONFIG"], encoding="utf-8"))
USER_DIR = "/work/"
USER_FILES = frozenset(CFG["files"])
MAX_CHILDREN = 50   # elements shown per container / array
MAX_DEPTH = 3       # levels of nesting shown under a variable
MAX_TEXT = 300      # characters of one value's text
MAX_FRAMES = 64     # user frames recorded per step (deep recursion shows the newest ones)
MAX_WATCHES = 8
MEMORY = bool(CFG.get("memory"))  # also record where each value lives (address, size, region) and its bytes, for the memory view
MEM_DEPTH = 2       # levels of a value that get an address
MEM_BYTES = 64      # the bytes of a value are recorded up to this size
VAR_FRAMES = 16     # of those, the newest whose variables are recorded

started = time.monotonic()
# ---- watch expressions -------------------------------------------------------------------------------------------------
# An expression the learner typed, evaluated by gdb in the newest frame of their code at every step. gdb would also assign
# (x = 5, i++) or reach its own variables ($rip) and strings in the program's memory ("abc"), which would change the run being
# watched, so those are refused here (runner-service/src/watch.ts and app/src/debugger/watch.ts apply the same rule).
# Function calls are allowed (v.size(), at(3)): the learner's own code runs when the expression does.

def watch_problem(expr):
    """Why gdb must not be given this expression, or None."""
    if not isinstance(expr, str) or not expr.strip() or len(expr) > 200:
        return "empty or too long"
    if any(ord(c) < 32 or ord(c) > 126 for c in expr):
        return "plain text only"
    if any(c in expr for c in '$`;"'):
        return "this character is not allowed in a watch"
    if "++" in expr or "--" in expr or re.search(r"(<<|>>|[-+*/%&|^])=", expr):
        return "a watch only looks; it cannot change the program"
    if "=" in re.sub(r"==|!=|<=|>=", "  ", expr):
        return "a watch only looks; it cannot change the program"
    return None


WATCHES = [w.strip() for w in CFG.get("watches", [])[:MAX_WATCHES] if watch_problem(w) is None]
# Conditional breakpoints: the expression is evaluated when the program arrives at that file and line, and the step records
# which conditions hold. The browser decides where Continue stops, so the same recording serves any breakpoints on those lines.
CONDITIONS = [c for c in CFG.get("conditions", [])[:MAX_WATCHES]
              if isinstance(c, dict) and c.get("file") in USER_FILES and isinstance(c.get("line"), int) and c["line"] > 0
              and isinstance(c.get("expr"), str) and watch_problem(c["expr"]) is None]
CONDITIONS = [{"file": c["file"], "line": c["line"], "expr": c["expr"].strip()} for c in CONDITIONS]
condition_errors = [None] * len(CONDITIONS)


state = {"signal": None, "exitCode": None, "exited": False, "timeUp": False}


def cmd(c):
    return gdb.execute(c, to_string=True)


# ---- readable names and values -----------------------------------------------------------------------------------------

DROP_ARG = re.compile(r"^std::(allocator|char_traits|less|hash|equal_to|default_delete)<")


def split_top(s):
    """Split template arguments at the top-level commas."""
    parts, depth, start = [], 0, 0
    for i, ch in enumerate(s):
        if ch in "<([":
            depth += 1
        elif ch in ">)]":
            depth -= 1
        elif ch == "," and depth == 0:
            parts.append(s[start:i])
            start = i + 1
    parts.append(s[start:])
    return parts


def rewrite(s):
    i = s.find("<")
    if i < 0:
        return s
    depth, j = 0, len(s) - 1
    for j in range(i, len(s)):
        if s[j] == "<":
            depth += 1
        elif s[j] == ">":
            depth -= 1
            if depth == 0:
                break
    head, inner, tail = s[:i].strip(), s[i + 1:j], s[j + 1:]
    args = [rewrite(a.strip()) for a in split_top(inner)]
    args = [a for a in args if not DROP_ARG.match(a)]
    if head == "std::basic_string" and args == ["char"]:
        out = "std::string"
    elif head == "std::basic_string_view" and args == ["char"]:
        out = "std::string_view"
    elif head.removeprefix("const ") == "__gnu_cxx::__normal_iterator" and len(args) == 2:  # a vector's or a string's iterator
        out = head[:-len("__gnu_cxx::__normal_iterator")] + args[1] + ("::const_iterator" if "const" in args[0] else "::iterator")
    else:
        out = f"{head}<{', '.join(args)}>"
    return out + rewrite(tail)


_type_names = {}


def type_name(t):
    """The type as a learner would write it: std::map<std::string, int>, not the fully spelled-out template."""
    try:
        plain = str(t)
    except gdb.error:
        return "?"
    if "<" not in plain:
        return plain  # keeps size_t, std::string and the learner's own aliases
    if plain not in _type_names:
        s = str(t.strip_typedefs()).replace("std::__cxx11::", "std::").replace("std::__1::", "std::")
        _type_names[plain] = re.sub(r" +>", ">", rewrite(s))
    return _type_names[plain]


LAMBDA = re.compile(r"([\w:~]+)::\$_\d+::operator\(\)")  # clang names a lambda main::$_0::operator()


MAX_FN = 60
OPERATOR = re.compile(r"^([\w:]*\boperator(?:\(\)|\[\]|[^\w(][^(]*|\s+[\w:]+))\(")
_fn_names = {}


def params_at(name):
    """Where the parameter list starts: the first "(" outside the template arguments (which may hold "(anonymous namespace)")."""
    depth = 0
    for i, ch in enumerate(name):
        if ch == "<":
            depth += 1
        elif ch == ">":
            depth -= 1
        elif ch == "(" and depth == 0 and i > 0:
            return i
    return -1


def fn_name(name):
    """A function as the learner wrote it: max_by<std::vector<int>&, lambda, std::less<void>>, or max_by<…> when that is
    still long (the stack shows the line, which says the rest)."""
    if not name:
        return "??"
    if name not in _fn_names:
        short = LAMBDA.sub(r"lambda in \1", name)
        op = OPERATOR.match(short)
        if op:  # operator<, operator(), operator<<: the brackets are the name, not template arguments
            short = op.group(1)
        else:
            paren = params_at(short)
            short = short_template(short[:paren] if paren > 0 else short)
        _fn_names[name] = short
    return _fn_names[name]


LOCAL_SCOPE = re.compile(r"\w+\(\)::")  # zth_fn_12()::$_0: a lambda type local to a function
LAMBDA_TYPE = re.compile(r"\$_\d+")


def short_template(name):
    if "<" not in name:
        return name
    name = name.replace("std::__cxx11::", "std::").replace("(anonymous namespace)::", "")
    try:
        name = rewrite(name).replace(" >", ">")
    except (IndexError, ValueError):
        pass
    name = LAMBDA_TYPE.sub("lambda", LOCAL_SCOPE.sub("", name))
    if len(name) > MAX_FN:
        name = name[:name.index("<")] + "<…>" + name[name.rindex(">") + 1:]
    return name


def clip(s):
    s = s if isinstance(s, str) else str(s)
    return s if len(s) <= MAX_TEXT else s[:MAX_TEXT] + "…"


def fmt(v, elements=MAX_CHILDREN):
    try:
        return clip(v.format_string(max_elements=elements, max_depth=1, repeat_threshold=elements, symbols=False))
    except (RuntimeError, UnicodeDecodeError) as e:
        return f"<{e}>"


def leaf(text):
    return {"v": clip(text)}


def printer_kids(vis, hint):
    """The children a pretty-printer gives (one more than shown, to know there are more); a map's come as key, value, ..."""
    kids = []
    it = iter(vis.children())
    if hint == "map":
        for (_, key), (_, val) in zip(it, it):
            kids.append([f"[{fmt(key) if isinstance(key, gdb.Value) else key}]", val])
            if len(kids) > MAX_CHILDREN:
                break
    else:
        for name, val in it:
            kids.append([name, val])
            if len(kids) > MAX_CHILDREN:
                break
    return kids


def plain_kids(v, t, code):
    """Struct fields, array elements, the target of a pointer."""
    if code in (gdb.TYPE_CODE_STRUCT, gdb.TYPE_CODE_UNION):
        # skip the vtable pointer (artificial) and static members (no bitpos)
        return [[f.name or "<anonymous>", v[f]] for f in t.fields() if not f.artificial and hasattr(f, "bitpos")]
    if code == gdb.TYPE_CODE_ARRAY:
        lo, hi = t.range()
        return [[f"[{i}]", v[i]] for i in range(lo, min(hi, lo + MAX_CHILDREN) + 1)]
    if code == gdb.TYPE_CODE_PTR:
        target = t.target().strip_typedefs()
        if int(v) != 0 and target.code not in (gdb.TYPE_CODE_VOID, gdb.TYPE_CODE_FUNC) and target.sizeof != 1:
            d = v.dereference()
            d.fetch_lazy()  # unreadable memory raises here, not later
            return [["*", d]]
    return []


regions = []        # (low, high, kind) of the program's memory, from /proc/<pid>/maps
regions_at = [-1]   # the step at which it was read: once per step is enough


def read_regions():
    pid = state.get("pid")
    out = []
    if not pid:
        return out
    program = os.path.realpath(CFG["program"])
    try:
        with open(f"/proc/{pid}/maps", encoding="utf-8") as f:
            for ln in f:
                parts = ln.split(None, 5)
                if len(parts) < 5:
                    continue
                lo, hi = (int(x, 16) for x in parts[0].split("-"))
                path = parts[5].strip() if len(parts) > 5 else ""
                if path == "[stack]":
                    kind = "stack"
                elif path in ("[heap]", ""):
                    kind = "heap"  # the brk heap, and the anonymous mappings malloc uses for big blocks
                elif path == program:
                    kind = "global"
                elif path.startswith("["):
                    continue
                else:
                    kind = "lib"
                out.append((lo, hi, kind))
    except (OSError, ValueError):
        pass
    return out


def region_of(addr):
    """stack, heap, global (the program's own data) or lib, for an address; None when it is nowhere known."""
    global regions
    for attempt in (0, 1):
        for lo, hi, kind in regions:
            if lo <= addr < hi:
                return kind
        if attempt == 0:
            if regions_at[0] == len(steps):
                return None  # the maps were read at this very step
            regions = read_regions()
            regions_at[0] = len(steps)
    return None


def annotate(out, v, depth):
    """Where the value lives: its address, size, region and bytes (only with the memory view on, and for the top levels)."""
    if not MEMORY or depth > MEM_DEPTH:
        return
    try:
        addr = v.address
        if addr is None:
            return
        a = int(addr)
        n = int(v.type.sizeof)
    except (RuntimeError, ValueError, OverflowError, TypeError):
        return
    out["a"] = hex(a)
    out["z"] = n
    kind = region_of(a)
    if kind:
        out["r"] = kind
    if 0 < n <= MEM_BYTES:
        try:
            out["b"] = bytes(gdb.selected_inferior().read_memory(a, n)).hex()
        except (RuntimeError, gdb.MemoryError, ValueError):
            pass


def node(v, depth=0):
    """A value with its children (container elements, struct fields, the target of a pointer), to MAX_DEPTH levels."""
    if not isinstance(v, gdb.Value):
        return leaf(v)
    try:
        t = v.type.strip_typedefs()
        code = t.code
        if code in (gdb.TYPE_CODE_REF, gdb.TYPE_CODE_RVALUE_REF):
            return node(v.referenced_value(), depth)
    except gdb.error as e:
        return leaf(f"<{e}>")
    try:
        vis = gdb.default_visualizer(v)
    except Exception:  # a pretty-printer that fails on garbage memory
        vis = None
    hint = vis.display_hint() if vis is not None and hasattr(vis, "display_hint") else None
    summary = None
    if vis is not None and hint != "string" and hasattr(vis, "to_string"):
        try:
            summary = vis.to_string()
        except RuntimeError:
            summary = None
    # The text: the printer's own summary ("std::vector of length 3"), else gdb's (a short preview for aggregates).
    aggregate = code in (gdb.TYPE_CODE_STRUCT, gdb.TYPE_CODE_UNION, gdb.TYPE_CODE_ARRAY)
    out = {"v": clip(summary) if isinstance(summary, str) else fmt(v, 8 if aggregate and vis is None else MAX_CHILDREN)}
    annotate(out, v, depth)
    if out["v"].startswith("<error reading variable") and "iterator" in str(t):
        out["v"] = "(points at nothing that can be read: end(), or an iterator that is no longer valid)"
    if depth >= MAX_DEPTH:
        return out
    try:
        if vis is not None:
            kids = printer_kids(vis, hint) if hint != "string" and hasattr(vis, "children") else []
        else:
            kids = plain_kids(v, t, code)
    except RuntimeError as e:
        kids = [["!", f"<{e}>"]]
    if not kids:
        return out
    out["c"] = [[str(name), node(val, depth + 1)] for name, val in kids[:MAX_CHILDREN]]
    total = None
    if code == gdb.TYPE_CODE_ARRAY and vis is None:
        lo, hi = t.range()
        total = hi - lo + 1
    elif len(kids) > MAX_CHILDREN:
        m = re.search(r"(?:length|with) (\d+)", out["v"])
        total = int(m.group(1)) if m else MAX_CHILDREN + 1
    if total is not None and total > MAX_CHILDREN:
        out["more"] = total - MAX_CHILDREN
    return out


def entry(name, type_text, value_node):
    return [name, type_text, intern(value_node, values_tab, value_ids)]


def var(sym, frame):
    try:
        val = sym.value(frame) if frame is not None else sym.value()
        return entry(sym.print_name, type_name(sym.type), node(val))
    except RuntimeError as e:
        return entry(sym.print_name, type_name(sym.type), leaf(f"<{e}>"))


# ---- the recording -----------------------------------------------------------------------------------------------------

frames_tab, frame_ids = [], {}
values_tab, value_ids = [], {}
globals_tab, global_ids = [], {}
watch_tab, watch_ids = [], {}
steps = []
size = [0]
visited = []  # per user frame (outermost first): (function, set of lines already recorded there)


def intern(obj, tab, ids):
    key = json.dumps(obj, separators=(",", ":"), ensure_ascii=False)
    found = ids.get(key)
    if found is None:
        found = ids[key] = len(tab)
        tab.append(obj)
        size[0] += len(key)
    return found


# Code the compiler or a test framework's macros generate at the learner's lines: the initialisers of static objects (TEST
# and TEST_CASE register themselves that way), GoogleTest's registration helpers, and the constructor and destructor of the
# class TEST(Suite, Name) declares (Suite_Name_Test; a fixture's own constructor is the learner's). Not code anyone wrote.
GENERATED = re.compile(r"^(__cxx_global_var_init|_GLOBAL__sub_I_|gtest_)|::AddToRegistry\b|\b(\w+_Test)::~?\2(\(|$)")


def user_file(frame):
    sal = frame.find_sal()
    if sal.symtab is None:
        return None, sal
    name = user_name(sal.symtab)
    if name is not None and GENERATED.search(frame.name() or ""):
        return None, sal
    return name, sal


def user_name(symtab):
    """The learner's file name for a symbol table, or None for anything that is not one of their files."""
    return user_path(symtab.fullname())


def captures(sym, frame):
    """A lambda's `this` is its closure object: show the captured variables instead of an address."""
    try:
        closure = sym.value(frame).dereference()
        fields = closure.type.strip_typedefs().fields()
        return [entry(f.name.lstrip("_") or "?", type_name(f.type), node(closure[f])) for f in fields if f.name]
    except RuntimeError as e:
        return [entry("this", type_name(sym.type), leaf(f"<{e}>"))]


def frame_vars(frame, line, seen_lines, is_lambda):
    """Arguments and the locals in scope. A local appears once its declaration has run: declared on an earlier line, or on
    this line when the line has run before (a for-loop's counter on the second pass)."""
    try:
        block = frame.block()
    except RuntimeError:
        return []
    levels, names = [], set()  # innermost block first
    while block is not None and not block.is_global and not block.is_static:
        level = []
        for sym in block:
            if not (sym.is_variable or sym.is_argument) or sym.print_name in names:
                continue  # an inner variable hides an outer one of the same name
            if not sym.is_argument and not (sym.line < line or (sym.line == line and line in seen_lines)):
                continue
            names.add(sym.print_name)
            if is_lambda and sym.print_name == "this":
                level.extend((True, cap) for cap in captures(sym, frame))
                continue
            level.append((sym.is_argument, var(sym, frame)))
        levels.append(level)
        if block.function is not None:
            break
        block = block.superblock
    ordered = [item for level in reversed(levels) for item in level]  # outer blocks first, each in declaration order
    return [v for is_arg, v in ordered if is_arg] + [v for is_arg, v in ordered if not is_arg]


def global_vars(frame):
    out = []
    try:
        blk = frame.block()
    except RuntimeError:
        return out
    seen = set()
    for b in (blk.static_block, blk.global_block):
        if b is None:
            continue
        for sym in b:
            if not sym.is_variable or sym.print_name in seen or sym.symtab is None:
                continue
            if user_name(sym.symtab) is None:
                continue
            seen.add(sym.print_name)
            out.append(var(sym, None))
    return sorted(out, key=lambda v: v[0])


last_stack = []  # the previous stop's user frames, newest first


def on_last_stack(f):
    """Where f is among the newest few frames of the previous stop, or None. Only a few frames are pushed or popped
    between two stops, so looking further would only cost time."""
    for j in range(min(len(last_stack), 8)):
        try:
            if last_stack[j][0] == f:
                return j
        except RuntimeError:
            return None
    return None


def user_frames():
    """The learner's frames, newest first, as (frame, file, line, function). The frames older than one that was already on
    the stack at the previous stop are suspended in a call, so they are taken from there instead of unwinding the whole
    stack again (deep recursion would otherwise cost time proportional to its depth at every step)."""
    global last_stack
    out = []
    f = gdb.newest_frame()
    while f is not None:
        name, sal = user_file(f)
        if name is not None:
            out.append((f, name, sal.line, fn_name(f.name())))
            j = on_last_stack(f)
            if j is not None:
                out.extend(last_stack[j + 1:])
                break
        f = f.older()
    last_stack = out
    return out


def watch_values(frame):
    """The watch expressions evaluated in this frame: [[type, id in values], ...] in the order asked for."""
    out = []
    try:
        frame.select()
    except RuntimeError:
        pass
    for expr in WATCHES:
        try:
            val = gdb.parse_and_eval(expr)
            out.append([type_name(val.type), intern(node(val), values_tab, value_ids)])
        except (RuntimeError, ValueError, TypeError) as e:  # gdb.error is a RuntimeError
            msg = str(e).strip().splitlines()[0] if str(e).strip() else "cannot be evaluated here"
            out.append(["", intern({**leaf(clip(msg)), "x": True}, values_tab, value_ids)])
    try:
        gdb.newest_frame().select()  # `finish` and the stepping commands count from the selected frame
    except RuntimeError:
        pass
    return out


def holding_conditions(frame, file, line):
    """The indexes of the conditional breakpoints at this file and line whose condition holds (one that cannot be evaluated
    counts as holding, so the learner is stopped there and told why)."""
    out = []
    selected = False
    for i, c in enumerate(CONDITIONS):
        if c["file"] != file or c["line"] != line:
            continue
        if not selected:
            selected = True
            try:
                frame.select()
            except RuntimeError:
                pass
        try:
            if bool(gdb.parse_and_eval(c["expr"])):
                out.append(i)
        except (RuntimeError, ValueError, TypeError) as e:
            msg = str(e).strip().splitlines()[0] if str(e).strip() else "cannot be evaluated here"
            condition_errors[i] = condition_errors[i] or clip(msg)
            out.append(i)
    if selected:
        try:
            gdb.newest_frame().select()
        except RuntimeError:
            pass
    return out


def record(anywhere=False):
    """Record the current stop if it is in the learner's code. Returns False when the newest frame is library code (unless
    anywhere: a crash inside the library is shown at the learner's line that called it)."""
    frames = user_frames()
    if not frames or (not anywhere and user_file(gdb.newest_frame())[0] is None):
        return False
    stack = list(reversed(frames))  # outermost first
    # The frames that are the same function at the same depth as last time keep the lines they have run.
    for i, (_, _, _, fn) in enumerate(stack):
        if i >= len(visited) or visited[i][0] != fn:
            del visited[i:]
            visited.append((fn, set()))
    del visited[len(stack):]
    ids = []
    for i, (f, file, line, fn) in enumerate(stack):
        if len(stack) - i > MAX_FRAMES:
            continue
        with_vars = len(stack) - i <= VAR_FRAMES
        rec = {"fn": fn, "file": file, "line": line,
               "vars": frame_vars(f, line, visited[i][1], fn.startswith("lambda in ")) if with_vars else None}
        ids.append(intern(rec, frames_tab, frame_ids))
    for i, (_, _, line, _) in enumerate(stack):
        visited[i][1].add(line)
    g = global_vars(frames[0][0])
    step = {
        "s": ids[::-1],
        "d": len(stack),  # the real depth, also when only the newest MAX_FRAMES frames are kept
        "g": intern(g, globals_tab, global_ids) if g else -1,
        "o": file_size(CFG["stdout"]),
        "e": file_size(CFG["stderr"]),
    }
    if WATCHES:
        step["w"] = intern(watch_values(frames[0][0]), watch_tab, watch_ids)
    if CONDITIONS:
        held = holding_conditions(frames[0][0], frames[0][1], frames[0][2])
        if held:
            step["c"] = held
    if anywhere and steps and steps[-1] == step:
        return True  # the crash or the time limit hit on the line just recorded
    steps.append(step)
    size[0] += 50
    return True


def file_size(p):
    try:
        return os.path.getsize(p)
    except OSError:
        return 0


def on_stop(ev):
    if isinstance(ev, gdb.SignalEvent):
        state["signal"] = ev.stop_signal


def on_exit(ev):
    state["exited"] = True
    state["exitCode"] = getattr(ev, "exit_code", None)


def alarm():
    """Runs on the timer thread. gdb.interrupt() stops a program that gdb is stepping; a program blocked in a system call
    (sleep_for, a read) while gdb waits for it to come back is stopped by sending it SIGINT directly."""
    state["timeUp"] = True
    try:
        gdb.interrupt()
    except Exception:
        pass
    if state.get("pid"):
        try:
            os.kill(state["pid"], signal.SIGINT)
        except OSError:
            pass


def write_trace(reason, **extra):
    end = {"reason": reason, **extra}
    if state["exited"]:
        end["exitCode"] = state["exitCode"] if state["exitCode"] is not None else 0
    else:
        try:
            cmd("kill")
        except gdb.error:
            pass
    trace = {"steps": steps, "frames": frames_tab, "globals": globals_tab, "values": values_tab, "watches": WATCHES, "watchSets": watch_tab,
             "conditions": CONDITIONS, "conditionErrors": condition_errors, "memory": MEMORY, "end": end}
    with open(CFG["out"], "w", encoding="utf-8") as f:
        json.dump(trace, f, separators=(",", ":"), ensure_ascii=False)


def end_reason():
    """Why the recording must stop now, or None to go on."""
    if state["exited"]:
        return "exited", {}
    if state["timeUp"]:
        return "time", {}
    if state["signal"] and state["signal"] not in ("SIGTRAP", "SIGINT"):
        return "signal", {"signal": state["signal"]}
    if len(steps) >= CFG["maxSteps"]:
        return "steps", {}
    if size[0] >= CFG["maxBytes"]:
        return "size", {}
    return None


def record_last_stop():
    """Where the program was when it crashed or ran out of time (it may be inside the library, or already gone)."""
    try:
        record(anywhere=True)
    except RuntimeError:
        pass


def advance():
    """One step of the learner's code. In library code (or before or after main), run on to the next line of theirs: the
    breakpoints on their functions still stop inside callbacks."""
    if record():
        cmd("step")
        return
    try:
        cmd("finish")
    except gdb.error:
        cmd("continue")  # the outermost frame: nothing to return to


FUNCTION_LINE = re.compile(r"^(\d+):\s")


def function_lines():
    """(file, line) where each function in the learner's files is defined, from `info functions` (which lists them under a
    "File /work/x.hpp:" heading). A breakpoint on that line stops at every instantiation of a template and in every
    lambda; `rbreak file:.` cannot, as it looks each function up by a name that templates and lambdas do not resolve by."""
    found, current = set(), None
    for ln in cmd("info functions").splitlines():
        if ln.startswith("File ") and ln.endswith(":"):
            current = user_path(os.path.normpath(os.path.join(USER_DIR, ln[5:-1])))  # names are as compiled, relative to /work
        elif ln.startswith("Non-debugging symbols"):
            current = None
        elif current is not None and (m := FUNCTION_LINE.match(ln)):
            found.add((current, int(m.group(1))))
    return sorted(found)


def user_path(full):
    name = full[len(USER_DIR):] if full.startswith(USER_DIR) else None
    return name if name in USER_FILES else None


def setup(breaks=True):
    """breaks=False (zth-live.py): no breakpoint at every function; the learner chooses where the program stops."""
    for c in ("set pagination off", "set confirm off", "set width 0", "set print pretty off", "set startup-with-shell on",
              "set print object on", "set print static-members off",
              "set environment LD_PRELOAD /usr/libexec/coreutils/libstdbuf.so",  # unbuffered stdio: output appears at the line that wrote it
              "set environment _STDBUF_O 0", "set environment _STDBUF_E 0"):
        cmd(c)
    for k, v in CFG.get("env", {}).items():
        cmd(f"set environment {k} {v}")  # names and values come from zth-run.py, not from the job
    cmd(f"file {CFG['program']}")
    cmd(r"skip -rfu ^(std|__gnu_cxx|__cxxabiv1|__gnu_debug|__pstl|testing|Catch|doctest|zth)::")
    if breaks:
        for name, line in function_lines():
            try:
                cmd(f"break {name}:{line}")  # names are checked by zth-run.py (no spaces or quotes)
            except gdb.error:
                pass
        try:
            cmd("break main")
        except gdb.error:
            pass
    gdb.events.stop.connect(on_stop)
    gdb.events.exited.connect(on_exit)


def main():
    # gdb echoes every stop ("4\t    ++n;") on its own stdout even when the command's output is captured; a fast loop
    # would flood the runner's output cap (which kills the process). The recording is written to a file instead.
    devnull = os.open(os.devnull, os.O_WRONLY)
    os.dup2(devnull, 1)
    os.close(devnull)
    setup()
    timer = threading.Timer(CFG["wallS"], alarm)
    timer.daemon = True
    timer.start()
    try:
        cmd(f"run < {CFG['stdin']} > {CFG['stdout']} 2> {CFG['stderr']}")
        state["pid"] = gdb.selected_inferior().pid
        try:
            cmd("set scheduler-locking step")  # stepping one thread does not run the others (threads still run on continue)
        except gdb.error:
            pass
        while (end := end_reason()) is None:
            state["signal"] = None
            advance()
    except gdb.error as e:
        end = end_reason() or ("error", {"message": str(e)[:300]})
    finally:
        timer.cancel()
    reason, extra = end
    if reason in ("time", "signal"):
        record_last_stop()
    write_trace(reason, **extra)


if __name__ == "__main__":  # zth-live.py imports this file for its value formatting and does not record a run
    main()
