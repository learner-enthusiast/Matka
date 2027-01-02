import type { ReactNode } from "react";
import Link from "next/link";
import { marked, type Token, type Tokens } from "marked";
import { InfoIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Commands, Prompt, TwoWays } from "../Copy";
import { idOf } from "./sections";

const is = <T extends Token>(token: Token, type: T["type"]): token is T =>
  token.type === type;

/** Text with links, code and emphasis. HTML is shown as it is written. */
function inline(tokens: readonly Token[] = []): ReactNode {
  return tokens.map((token, key) => {
    if (is<Tokens.Strong>(token, "strong"))
      return (
        <strong key={key} className="font-semibold text-foreground">
          {inline(token.tokens)}
        </strong>
      );
    if (is<Tokens.Em>(token, "em"))
      return <em key={key}>{inline(token.tokens)}</em>;
    if (is<Tokens.Codespan>(token, "codespan"))
      return (
        <code
          key={key}
          className="rounded-sm bg-input px-1.5 py-0.5 font-mono text-[0.875em] text-foreground"
        >
          {token.text}
        </code>
      );
    if (is<Tokens.Link>(token, "link"))
      // Release notes come from elsewhere, so only these addresses are links.
      return /^(https:\/\/|\/(?!\/)|#)/u.test(token.href) ? (
        <Link
          key={key}
          href={token.href}
          prefetch={false}
          className="text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground"
        >
          {inline(token.tokens)}
        </Link>
      ) : (
        token.text
      );
    if (is<Tokens.Text>(token, "text") && token.tokens)
      return <span key={key}>{inline(token.tokens)}</span>;
    return "text" in token ? String(token.text) : token.raw;
  });
}

function Table({ token }: { token: Tokens.Table }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full text-left text-sm leading-6">
        <thead className="bg-card">
          <tr>
            {token.header.map((cell, key) => (
              <th key={key} scope="col" className="px-4 py-2.5 font-medium">
                {inline(cell.tokens)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {token.rows.map((row, key) => (
            <tr key={key} className="border-t border-border align-top">
              {row.map((cell, column) => (
                <td
                  key={column}
                  className={`min-w-32 px-4 py-2.5 ${column ? "text-muted-foreground" : ""}`}
                >
                  {inline(cell.tokens)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const headings = {
  2: "mt-8 scroll-mt-24 font-display text-2xl font-semibold tracking-tight",
  3: "mt-4 scroll-mt-24 font-display text-lg font-semibold tracking-tight",
};

function block(token: Token, key: number): ReactNode {
  if (is<Tokens.Heading>(token, "heading")) {
    const Tag = token.depth < 3 ? "h2" : "h3";
    const id = idOf(token.text);
    return (
      <Tag key={key} id={id} className={headings[Tag === "h2" ? 2 : 3]}>
        <a href={`#${id}`} className="hover:underline underline-offset-4">
          {inline(token.tokens)}
        </a>
      </Tag>
    );
  }
  if (is<Tokens.Paragraph>(token, "paragraph"))
    return <p key={key}>{inline(token.tokens)}</p>;
  if (is<Tokens.List>(token, "list")) {
    const Tag = token.ordered ? "ol" : "ul";
    return (
      <Tag
        key={key}
        className={`flex flex-col gap-2 pl-5 marker:text-foreground ${token.ordered ? "list-decimal" : "list-disc"}`}
      >
        {token.items.map((item, index) => (
          <li key={index} className="pl-1">
            {item.tokens.map((child, at) =>
              is<Tokens.Text>(child, "text") ? (
                <span key={at}>{inline(child.tokens)}</span>
              ) : (
                block(child, at)
              ),
            )}
          </li>
        ))}
      </Tag>
    );
  }
  if (is<Tokens.Table>(token, "table"))
    return <Table key={key} token={token} />;
  if (is<Tokens.Blockquote>(token, "blockquote"))
    return (
      <Alert key={key} className="px-4 py-3">
        <InfoIcon />
        <AlertDescription className="leading-6">
          {token.tokens.map(block)}
        </AlertDescription>
      </Alert>
    );
  if (is<Tokens.Code>(token, "code"))
    return token.lang === "prompt" ? (
      <Prompt key={key} text={token.text} />
    ) : (
      <Commands key={key} text={token.text} />
    );
  return null;
}

/**
 * Markdown as our own components. A `prompt` block followed by an `sh` block
 * becomes one task with two ways to do it.
 */
export function Markdown({ text }: { text: string }) {
  const tokens = marked.lexer(text).filter(({ type }) => type !== "space");
  const code = (token: Token | undefined, prompt: boolean) =>
    token &&
    is<Tokens.Code>(token, "code") &&
    (token.lang === "prompt") === prompt
      ? token.text
      : undefined;
  return (
    <div className="flex flex-col gap-4 text-base leading-7 text-muted-foreground [&_h2]:text-foreground [&_h3]:text-foreground [&_th]:text-foreground [&_td:first-child]:text-foreground">
      {tokens.map((token, key) => {
        const commands = code(tokens[key + 1], false);
        const prompt = code(token, true);
        if (prompt !== undefined && commands !== undefined)
          return <TwoWays key={key} prompt={prompt} commands={commands} />;
        if (code(token, false) && code(tokens[key - 1], true)) return null;
        return block(token, key);
      })}
    </div>
  );
}
