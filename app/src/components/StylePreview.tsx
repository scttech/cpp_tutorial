import { useEffect, useState } from "react";
import { formatSource } from "../format/format";
import { SAMPLE } from "../format/styles";
import type { StyleId } from "../format/styles";

/** The sample program as the chosen style lays it out. The formatter (~2.7 MB) is fetched when this first shows. */
export function StylePreview({ style }: { style: StyleId }) {
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    formatSource(SAMPLE, "main.cpp", style).then(
      (t) => !cancelled && setText(t),
      () => !cancelled && setFailed(true),
    );
    return () => {
      cancelled = true;
    };
  }, [style]);
  return (
    <pre className="style-preview" tabIndex={0} role="region" aria-label="Preview of the chosen code style" aria-busy={text === null && !failed}>
      <code>{failed ? "The formatter could not be loaded, so there is no preview. Formatting needs it too." : (text ?? "Loading the formatter…")}</code>
    </pre>
  );
}
