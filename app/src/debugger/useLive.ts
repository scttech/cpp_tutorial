import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { runner } from "../runner";
import { initialLive, liveReducer } from "./live";
import type { LiveCommand, LiveEvent, LiveStart } from "./live";

/** Whether this runner offers live debugging (Docker runner with the feature on); false until the service has said so. */
export function useLiveAvailable(): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let alive = true;
    void runner.liveAvailable?.().then((v) => alive && setOk(v));
    return () => {
      alive = false;
    };
  }, []);
  return ok && runner.liveUrl !== undefined;
}

/** One live session at a time: the connection to the runner and what it has said. */
export function useLive() {
  const [state, dispatch] = useReducer(liveReducer, initialLive);
  const ws = useRef<WebSocket | null>(null);
  // The runner closes a session's socket only once its container is gone. Starting again before that would be refused (one
  // session per learner), so start() waits for the old one to finish closing.
  const closing = useRef<Promise<void>>(Promise.resolve());

  const detach = useCallback(() => {
    const old = ws.current;
    ws.current = null;
    if (!old) return;
    old.onmessage = null;
    old.onerror = null;
    closing.current = new Promise<void>((resolve) => {
      const t = setTimeout(resolve, 5000);
      old.onclose = () => {
        clearTimeout(t);
        resolve();
      };
      if (old.readyState === WebSocket.OPEN) {
        try {
          old.send(JSON.stringify({ t: "stop" })); // the runner removes the container, then closes the socket
        } catch {
          old.close();
        }
      } else if (old.readyState === WebSocket.CONNECTING) {
        old.onopen = () => old.close();
      } else resolve();
    });
  }, []);

  const start = useCallback(
    async (req: LiveStart) => {
      detach();
      dispatch({ kind: "starting" });
      await closing.current;
      const url = runner.liveUrl;
      if (!url) return;
      let socket: WebSocket;
      try {
        socket = new WebSocket(url);
      } catch {
        dispatch({ kind: "event", ev: { e: "error", message: "Cannot reach the runner for live debugging." } });
        dispatch({ kind: "lost" });
        return;
      }
      ws.current = socket;
      socket.onopen = () => socket.send(JSON.stringify(req));
      socket.onmessage = (m) => {
        if (ws.current !== socket || typeof m.data !== "string") return;
        try {
          dispatch({ kind: "event", ev: JSON.parse(m.data) as LiveEvent });
        } catch {
          // not one of ours: ignore
        }
      };
      const gone = () => {
        if (ws.current === socket) {
          ws.current = null;
          dispatch({ kind: "lost" });
        }
      };
      socket.onerror = gone;
      socket.onclose = gone;
    },
    [detach],
  );

  const send = useCallback((cmd: LiveCommand) => {
    const s = ws.current;
    if (s?.readyState === WebSocket.OPEN) s.send(JSON.stringify(cmd));
  }, []);

  /** End the session (the runner removes its container) and forget it. */
  const stop = useCallback(() => {
    detach();
    dispatch({ kind: "reset" });
  }, [detach]);

  const asked = useCallback((id: number, text: string) => dispatch({ kind: "asked", id, text }), []);

  // leaving the page ends the session
  useEffect(() => detach, [detach]);

  return { state, start, send, stop, asked };
}
