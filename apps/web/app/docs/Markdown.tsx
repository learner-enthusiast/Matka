import type { ReactNode } from "react";
import Link from "next/link";
import { cn } from "cn";
import { marked, type Token, type Tokens } from "marked";
import { InfoIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Commands, Prompt, TwoWays } from "../Copy";
import { textLink } from "../look";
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
          className={cn(
            "rounded-sm bg-input px-1.5 py-0.5 font-mono text-[0.875em] break-words text-foreground",
            token.text.length < 26 && "whitespace-nowrap",
          )}
        >
          {token.text}
        </code>
      );
    if (is<Tokens.Link>(token, "link"))
      // Release notes come from elsewhere, so only these addresses are links.
      return /^(https:\/\/|\/(?!\/)|#)/u.test(token.href) ? (
        <Link key={key} href={token.href} prefetch={false} className={textLink}>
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

/** On a phone every row becomes a small list, so nothing scrolls sideways. */
function Table({ token }: { token: Tokens.Table }) {
  const names = token.header.map(({ text }) => text.replaceAll("`", ""));
  return (
    <div className="overflow-hidden rounded-panel border border-border">
      <table role="table" className="w-full text-left leading-6 max-sm:block">
        <thead className="bg-card max-sm:sr-only">
          <tr>
            {token.header.map((cell, key) => (
              <th key={key} scope="col" className="px-5 py-3 font-semibold">
                {inline(cell.tokens)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup" className="max-sm:block">
          {token.rows.map((row, key) => (
            <tr
              key={key}
              role="row"
              className="border-border align-top not-first:border-t max-sm:flex max-sm:flex-col max-sm:gap-1 max-sm:px-4 max-sm:py-4 sm:first:border-t"
            >
              {row.map((cell, column) => (
                <td
                  key={column}
                  role="cell"
                  className="min-w-0 break-words first:font-medium sm:px-5 sm:py-3"
                >
                  {column > 0 && names.length > 2 && (
                    <span className="font-medium text-foreground sm:hidden">
                      {names[column]}:{" "}
                    </span>
                  )}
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

/** One line of text with code or links in it. */
export const Inline = ({ text }: { text: string }) =>
  inline(marked.Lexer.lexInline(text));

const headings = {
  2: "wide mt-10 text-[1.625rem]",
  3: "mt-5 text-heading leading-7 font-bold",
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
      <Alert key={key}>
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
    <div className="flex min-w-0 flex-col gap-4.5 text-[1.0625rem] leading-7 text-muted-foreground [&_h2]:text-foreground [&_h3]:text-foreground [&_th]:text-foreground [&_td:first-child]:text-foreground">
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
