"""Live debugging: the program runs under gdb and the browser steps it, one command at a time. Run by zth-run.py (mode "live"):
    gdb -batch -nx -x /opt/zth/zth-live.py      with ZTH_TRACE_CONFIG=<path of a JSON config>
config = the tracer's ("program", "files", "stdout", "stderr", "watches", "memory", ...) plus
         {"events": fd to write events to, "commands": fd to read commands from, "fifo": path of the program's stdin,
          "maxOutputBytes": n, "breakpoints": [{"id", "file", "line", "condition"?}], "input"?: text for the program's stdin}

Commands (one JSON object per line, on `commands`):
  {"t": "step" | "next" | "finish" | "continue"}                  run, then stop (a breakpoint, the end of the step, a signal)
  {"t": "pause"}                                                  stop a running program (Ctrl-C)
  {"t": "break", "id": n, "file": "main.cpp", "line": n, "condition"?: expr}    {"t": "unbreak", "id": n}
  {"t": "watches", "list": [expr, ...]}                           the expressions shown at every stop
  {"t": "console", "id": n, "text": "print x"}                    one command of the allow-list below
  {"t": "stdin", "d": text}   {"t": "eof"}                        the program's input
  {"t": "stop"}                                                   end the session
Events (one line "@@LIVE <json>" each, on `events`):
  {"e": "started"}                                                the program is loaded and waiting at main
  {"e": "running"}                                                a command is running the program
  {"e": "stopped", "reason": "start" | "step" | "breakpoint" | "watchpoint" | "paused" | "signal" | "refresh",
   "signal"?: name, "note"?: gdb's own words (a watchpoint's old and new value), "trace": {steps: [one step], frames, globals, values,
   watches, watchSets, memory} | null}                            the same shapes the recorded debugger uses, for this one stop
  {"e": "output", "s": "out" | "err", "d": text}                  what the program printed
  {"e": "breakpoint", "id": n, "file", "line"} | {"e": "breakpoint", "id": n, "error": text}
  {"e": "console", "id": n, "ok": bool, "text": text}
  {"e": "exited", "exitCode"?: n, "signal"?: name}
  {"e": "error", "message": text}                                 a command that could not be carried out
  {"e": "limit", "what": "output"}                                the program was stopped for printing too much
The console accepts only the commands CONSOLE below describes: nothing that runs a shell or Python, changes the program or
loads a file. runner-service/src/liveConsole.ts has the same grammar (it has the first word, this file the last).
"""
import gdb
import codecs
import importlib.util
import json
import os
import queue
import re
import signal
import sys
import threading

CFG = json.load(open(os.environ["ZTH_TRACE_CONFIG"], encoding="utf-8"))
_spec = importlib.util.spec_from_file_location("zth_trace", "/opt/zth/zth-trace.py")
T = importlib.util.module_from_spec(_spec)
sys.modules["zth_trace"] = T
_spec.loader.exec_module(T)

EVENTS = os.fdopen(CFG["events"], "w", buffering=1, encoding="utf-8", errors="replace")
COMMANDS = CFG["commands"]
for _fd in (CFG["events"], CFG["commands"]):
    os.set_inheritable(_fd, False)  # the program (a child of gdb) must not be able to write events or read commands
emit_lock = threading.Lock()
cmdq = queue.Queue(maxsize=64)
live = {"running": False, "pausing": False, "stopping": False, "fifo": None, "outBytes": 0, "limited": False, "consoleWatches": set()}
breakpoints = {}  # the browser's id -> gdb.Breakpoint
MAX_CONSOLE = 8000
MAX_INPUT = 64 * 1024
RESUME = {"step": "step", "next": "next", "finish": "finish", "continue": "continue"}


def emit(obj):
    line = "@@LIVE " + json.dumps(obj, separators=(",", ":"), ensure_ascii=False) + "\n"
    with emit_lock:
        try:
            EVENTS.write(line)
            EVENTS.flush()
        except (OSError, ValueError):
            os._exit(0)  # nobody is listening any more


# ---- the console ---------------------------------------------------------------------------------------------------------
# What a learner may type to gdb. Each form is rebuilt from its parts and run, never the text that was typed.
FMT = r"(?:/(?P<fmt>[xduotacfsz]))?"
PRINT = re.compile(r"^(?P<verb>print|p|inspect)" + FMT + r"\s+(?P<expr>.+)$")
TYPE = re.compile(r"^(?P<verb>ptype|whatis)\s+(?P<expr>.+)$")
EXAMINE = re.compile(r"^x(?:/(?P<n>\d{1,3})?(?P<f>[xduotacfszi])?(?P<u>[bhwg])?)?\s+(?P<expr>.+)$")
STACK = re.compile(r"^(?P<verb>bt|backtrace|where)(?:\s+(?P<n>\d{1,3}))?$")
MOVE = re.compile(r"^(?P<verb>up|down)(?:\s+(?P<n>\d{1,2}))?$")
INFO = re.compile(r"^info\s+(?P<what>locals|args)$")
WATCH = re.compile(r"^watch\s+(?P<expr>.+)$")
DELETE = re.compile(r"^delete\s+(?P<n>\d{1,6})$")
ALLOWED = ("print EXPR, print/x EXPR, ptype EXPR, whatis EXPR, x/4dw EXPR, bt, up, down, info locals, info args, watch EXPR, delete N")


def console_command(text):
    """The gdb command to run for a console line, or raises ValueError(why not)."""
    text = str(text).strip()
    if any(ord(c) < 32 or ord(c) > 126 for c in text):  # before blanks are collapsed: a newline is not a space
        raise ValueError("type one command in plain keyboard characters")
    text = " ".join(text.split())
    if not text or len(text) > 240:
        raise ValueError("type one command in plain keyboard characters")
    for pat in (PRINT, TYPE, EXAMINE, WATCH):
        m = pat.match(text)
        if m:
            expr = m.group("expr").strip()
            problem = T.watch_problem(expr)
            if problem or expr.startswith("-"):
                raise ValueError(problem or "an expression cannot start with -")
            d = m.groupdict()
            if pat is PRINT:
                return f"print -- {'/' + d['fmt'] + ' ' if d['fmt'] else ''}{expr}"  # options, then --, then the format
            if pat is TYPE:
                return f"{d['verb']} {expr}"
            if pat is EXAMINE:
                spec = (d.get("n") or "") + (d.get("f") or "") + (d.get("u") or "")
                if d.get("n") and int(d["n"]) > 256:
                    raise ValueError("x shows at most 256 units")
                return f"x{'/' + spec if spec else ''} {expr}"
            return f"watch {expr}"
    m = STACK.match(text)
    if m:
        return "backtrace" + (f" {m.group('n')}" if m.group("n") else "")
    m = MOVE.match(text)
    if m:
        return m.group("verb") + (f" {m.group('n')}" if m.group("n") else "")
    m = INFO.match(text)
    if m:
        return "info " + m.group("what")
    m = DELETE.match(text)
    if m:
        if int(m.group("n")) not in live["consoleWatches"]:
            raise ValueError("delete only removes a watch made here in the console")
        return "delete " + m.group("n")
    raise ValueError("the console accepts: " + ALLOWED)


def run_console(msg):
    cid = msg.get("id")
    try:
        command = console_command(msg.get("text", ""))
    except ValueError as e:
        emit({"e": "console", "id": cid, "ok": False, "text": str(e)})
        return
    try:
        out = gdb.execute(command, to_string=True)
        if command.startswith("watch "):
            m = re.search(r"atchpoint (\d+): (.*)", out)
            if m:
                live["consoleWatches"].add(int(m.group(1)))
                watching[int(m.group(1))] = value_text(m.group(2).strip())
        emit({"e": "console", "id": cid, "ok": True, "text": out[:MAX_CONSOLE]})
    except gdb.error as e:
        emit({"e": "console", "id": cid, "ok": False, "text": str(e)[:MAX_CONSOLE]})


# ---- the program's output and input -----------------------------------------------------------------------------------------

tails = {"out": [CFG["stdout"], 0, codecs.getincrementaldecoder("utf-8")("replace")],
         "err": [CFG["stderr"], 0, codecs.getincrementaldecoder("utf-8")("replace")]}
drain_lock = threading.Lock()


def drain():
    """Send what the program has written since the last time. Called by a thread, and before every stop so that the output
    arrives before the stop that follows it. The limit is on what the program has WRITTEN: one that prints faster than this
    can forward would otherwise be far ahead of the check."""
    with drain_lock:
        written = sum(T.file_size(t[0]) for t in tails.values())
        if written > CFG["maxOutputBytes"] and not live["limited"]:
            live["limited"] = True
            emit({"e": "limit", "what": "output"})
            kill_program()
            try:
                cmdq.put_nowait({"t": "limit"})  # a program that is stopped (not running) is not waiting for anything that would notice
            except queue.Full:
                pass
        for s, tail in tails.items():
            path, pos, dec = tail
            room = CFG["maxOutputBytes"] - live["outBytes"]
            if room <= 0:
                continue
            try:
                with open(path, "rb") as f:
                    f.seek(pos)
                    data = f.read(min(65536, room))
            except OSError:
                continue
            if not data:
                continue
            tail[1] = pos + len(data)
            live["outBytes"] += len(data)
            text = dec.decode(data)
            if text:
                emit({"e": "output", "s": s, "d": text})


def tail_loop():
    import time
    while not live["stopping"]:
        drain()
        time.sleep(0.05)


def kill_program():
    pid = T.state.get("pid")
    if pid:
        try:
            os.kill(pid, signal.SIGKILL)
        except OSError:
            pass


def write_stdin(text):
    fd = live["fifo"]
    if fd is None:
        return
    data = text.encode("utf-8")
    live["inBytes"] = live.get("inBytes", 0) + len(data)
    if live["inBytes"] > MAX_INPUT:
        emit({"e": "error", "message": "that is more input than the program can be given"})
        return
    try:
        os.write(fd, data)
    except BlockingIOError:
        emit({"e": "error", "message": "the program is not reading its input; wait for it, then type again"})
    except OSError:
        pass


def close_stdin():
    fd, live["fifo"] = live["fifo"], None
    if fd is not None:
        os.close(fd)  # the program now reads the end of its input


# ---- commands from the browser ----------------------------------------------------------------------------------------------

def interrupt():
    live["pausing"] = True
    try:
        gdb.interrupt()
    except Exception:
        pass
    pid = T.state.get("pid")
    if pid:
        try:
            os.kill(pid, signal.SIGINT)  # a program blocked in a system call (a read) is stopped by the signal
        except OSError:
            pass


def reader():
    buf = b""
    while True:
        try:
            chunk = os.read(COMMANDS, 65536)
        except OSError:
            chunk = b""
        if not chunk:  # the runner went away: nothing is left to serve
            live["stopping"] = True
            kill_program()
            cmdq.put({"t": "stop"})
            return
        buf += chunk
        while b"\n" in buf:
            line, buf = buf.split(b"\n", 1)
            try:
                msg = json.loads(line)
                if not isinstance(msg, dict):
                    raise ValueError
            except ValueError:
                emit({"e": "error", "message": "unreadable command"})
                continue
            handle(msg)
        if len(buf) > 1 << 20:
            buf = b""


def handle(msg):
    t = msg.get("t")
    if t == "stdin" and isinstance(msg.get("d"), str):
        write_stdin(msg["d"])
    elif t == "eof":
        close_stdin()
    elif t == "pause":
        if live["running"]:
            interrupt()
    elif t == "stop":
        live["stopping"] = True
        kill_program()
        cmdq.put(msg)
    elif live["running"]:
        emit({"e": "error", "message": "the program is running: pause it first", "paused": False})
    else:
        try:
            cmdq.put_nowait(msg)
        except queue.Full:
            emit({"e": "error", "message": "too many commands waiting", "paused": True})


# ---- stops ------------------------------------------------------------------------------------------------------------------

last = {"kind": "step", "signal": None, "note": None}
watching = {}  # gdb's number of a watchpoint made in the console -> the value it last had
WATCH_TYPES = {gdb.BP_WATCHPOINT, gdb.BP_HARDWARE_WATCHPOINT, gdb.BP_READ_WATCHPOINT, gdb.BP_ACCESS_WATCHPOINT}


def value_text(expr):
    try:
        return str(gdb.parse_and_eval(expr))
    except (gdb.error, RuntimeError):
        return None


def watch_note(bps):
    """gdb prints "Old value / New value" itself, but on its own stdout, which is not the events'. The console keeps what each
    watchpoint last saw and this says what changed."""
    lines = []
    for b in bps:
        if b.type not in WATCH_TYPES or b.number not in watching:
            continue
        new = value_text(b.expression)
        lines.append(f"Watchpoint {b.number}: {b.expression}\n\nOld value = {watching[b.number]}\nNew value = {new}")
        watching[b.number] = new
    return "\n".join(lines) or None


def on_stop(ev):
    last["note"] = None
    if isinstance(ev, gdb.SignalEvent):
        last["kind"], last["signal"] = "signal", ev.stop_signal
        if ev.stop_signal != "SIGINT":
            live["lastSignal"] = ev.stop_signal
    elif isinstance(ev, gdb.BreakpointEvent):
        watch = [b for b in ev.breakpoints if b.type in WATCH_TYPES]
        last["kind"], last["signal"] = ("watchpoint" if watch else "breakpoint"), None
        if watch:
            last["note"] = watch_note(watch)
    else:
        last["kind"], last["signal"] = "step", None


def snapshot():
    """The current stop as a one-step recording (the tracer's own code and shapes)."""
    for tab in (T.steps, T.frames_tab, T.values_tab, T.globals_tab, T.watch_tab):
        tab.clear()
    for ids in (T.frame_ids, T.value_ids, T.global_ids, T.watch_ids):
        ids.clear()
    T.size[0] = 0
    T.regions_at[0] = -1  # the program's memory map is read again at this stop
    try:
        if not T.record(anywhere=True):
            return None
    except (gdb.error, RuntimeError):
        return None
    return {"steps": list(T.steps), "frames": T.frames_tab, "globals": T.globals_tab, "values": T.values_tab,
            "watches": T.WATCHES, "watchSets": T.watch_tab, "memory": T.MEMORY}


def stopped(reason, note=None, **extra):
    drain()
    ev = {"e": "stopped", "reason": reason, "trace": snapshot(), **extra}
    if note:
        ev["note"] = note[:2000]
    emit(ev)


TERMINATED = re.compile(r"terminated with signal (\w+)")


def resume(verb):
    live["running"], live["pausing"] = True, False
    T.state["signal"] = None
    last["kind"], last["signal"], last["note"] = "step", None, None
    emit({"e": "running"})
    try:
        out = gdb.execute(RESUME[verb], to_string=True)
    except gdb.error as e:
        live["running"] = False
        if T.state["exited"]:
            return finished("")
        emit({"e": "error", "message": str(e)[:300], "paused": True})
        return True
    live["running"] = False
    if T.state["exited"] or live["stopping"]:
        return finished(out)
    reason = last["kind"]
    if reason == "signal" and last["signal"] == "SIGINT":
        reason = "paused"
    extra = {"signal": last["signal"]} if reason == "signal" else {}
    stopped(reason, last["note"] if reason == "watchpoint" else None, **extra)
    return True


def finished(out):
    drain()
    ev = {"e": "exited"}
    code = T.state.get("exitCode")
    m = TERMINATED.search(out or "")
    if live["limited"]:
        ev["signal"] = "SIGKILL"  # stopped for printing too much
    elif m:
        ev["signal"] = m.group(1)
    elif code is not None:
        ev["exitCode"] = code
    elif live.get("lastSignal"):
        ev["signal"] = live["lastSignal"]  # it was stopped by a signal and then let go: that signal ended it
    else:
        ev["exitCode"] = 0
    emit(ev)
    return False


def set_breakpoint(msg):
    bid = msg.get("id")
    file, line, cond = msg.get("file"), msg.get("line"), msg.get("condition")
    if file not in T.USER_FILES or not isinstance(line, int) or isinstance(line, bool) or line < 1 or not isinstance(bid, int):
        emit({"e": "breakpoint", "id": bid, "error": "that is not a line of your code"})
        return
    if cond is not None and (not isinstance(cond, str) or T.watch_problem(cond)):
        emit({"e": "breakpoint", "id": bid, "error": "that condition cannot be used: " + str(T.watch_problem(cond) if isinstance(cond, str) else "text expected")})
        return
    if bid in breakpoints:
        breakpoints.pop(bid).delete()
    try:
        bp = gdb.Breakpoint(f"{file}:{line}")
        if cond:
            bp.condition = cond.strip()
    except (gdb.error, RuntimeError) as e:
        emit({"e": "breakpoint", "id": bid, "error": str(e).splitlines()[0][:200] if str(e) else "no code on that line"})
        return
    breakpoints[bid] = bp
    actual = line
    try:
        actual = bp.locations[0].source[1]  # gdb moves a breakpoint on a line without code to the next line that has some
    except (AttributeError, IndexError, TypeError, RuntimeError):
        pass
    emit({"e": "breakpoint", "id": bid, "file": file, "line": actual})


def do_command(msg):
    """Runs one command while the program is stopped. Returns False when the session is over."""
    t = msg.get("t")
    if t == "stop":
        return False
    if t == "limit":
        return finished("")
    if t in RESUME:
        return resume(t)
    if t == "break":
        set_breakpoint(msg)
    elif t == "unbreak":
        bp = breakpoints.pop(msg.get("id"), None)
        if bp is not None:
            bp.delete()
    elif t == "watches":
        items = msg.get("list")
        if isinstance(items, list):
            T.WATCHES[:] = [w.strip() for w in items[:T.MAX_WATCHES] if isinstance(w, str) and T.watch_problem(w) is None]
            stopped("refresh")
    elif t == "console":
        run_console(msg)
    else:
        emit({"e": "error", "message": "unknown command", "paused": True})
    return True


def main():
    devnull = os.open(os.devnull, os.O_WRONLY)
    os.dup2(devnull, 1)  # gdb echoes every stop on its own stdout; the events have their own descriptor
    os.close(devnull)
    T.setup(breaks=False)
    gdb.events.stop.connect(on_stop)
    T.cmd("set breakpoint pending off")
    os.mkfifo(CFG["fifo"], 0o600)
    live["fifo"] = os.open(CFG["fifo"], os.O_RDWR | os.O_NONBLOCK)  # opened by us first, so the program's open does not wait
    if CFG.get("input"):
        write_stdin(CFG["input"])
    try:
        T.cmd("tbreak main")
    except gdb.error:
        pass
    for b in CFG.get("breakpoints", []):
        set_breakpoint({"t": "break", **b})
    threading.Thread(target=reader, daemon=True).start()
    threading.Thread(target=tail_loop, daemon=True).start()
    T.cmd(f"run < {CFG['fifo']} > {CFG['stdout']} 2> {CFG['stderr']}")
    T.state["pid"] = gdb.selected_inferior().pid
    try:
        T.cmd("set scheduler-locking step")
    except gdb.error:
        pass
    if T.state["exited"]:
        finished("")
        return
    emit({"e": "started"})
    stopped("start")
    while True:
        msg = cmdq.get()
        if live["stopping"] or not do_command(msg):
            break
    live["stopping"] = True
    kill_program()


try:
    main()
except gdb.error as e:
    emit({"e": "error", "message": "gdb: " + str(e)[:300], "fatal": True})
except Exception as e:  # a fault in this script must reach the browser, not vanish
    emit({"e": "error", "message": f"{type(e).__name__}: {e}"[:300], "fatal": True})
finally:
    live["stopping"] = True
    kill_program()
