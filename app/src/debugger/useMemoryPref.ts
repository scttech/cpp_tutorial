import { useState } from "react";

// Whether the memory view is on. Kept between visits; a recording is made with addresses and bytes only while it is on (they make
// the recording bigger), so switching it on while debugging records the run again.

const KEY = "zth.debugger.memory";

export function useMemoryPref(): { on: boolean; set(on: boolean): void } {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(KEY) === "1";
    } catch {
      return false;
    }
  });
  return {
    on,
    set(next) {
      setOn(next);
      try {
        localStorage.setItem(KEY, next ? "1" : "0");
      } catch {
        /* storage unavailable: it lasts until the page is closed */
      }
    },
  };
}
