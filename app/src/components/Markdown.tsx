import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { isValidElement } from "react";
import type { ReactNode } from "react";
import { CodeBlock } from "./CopyButton";

/** Is a fenced block C++ (labelled cpp/c++/c, or unlabelled and looking like code)? Output and other languages get no playground button. */
function looksLikeCpp(children: ReactNode): boolean {
  const code = isValidElement<{ className?: string; children?: ReactNode }>(children) ? children : null;
  const lang = /language-([\w+-]+)/.exec(code?.props.className ?? "")?.[1];
  if (lang) return ["cpp", "c++", "c", "cc", "hpp", "h"].includes(lang);
  const text = typeof code?.props.children === "string" ? code.props.children : "";
  return /#include|;\s*$|\{\s*$|\bint\s+main\b/m.test(text);
}

export function Markdown({ children }: { children: string }) {
  return (
    <div className="md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          // a code block that scrolls sideways must be reachable from the keyboard
          pre: ({ node: _node, ...props }) => <CodeBlock tabIndex={0} runnable={looksLikeCpp(props.children)} {...props} />,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
