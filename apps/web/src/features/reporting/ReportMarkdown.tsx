import { Lexer, type MarkedToken, type Token } from "marked";
import { Fragment, type ReactNode } from "react";
import styles from "./reporting.module.css";

const options = { gfm: true, breaks: true };

function pipeCells(line: string) {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/(?<!\\)\|$/, "")
    .split(/(?<!\\)\|/);
}

function tableRows(text: string) {
  return text
    .trimEnd()
    .split("\n")
    .map((line) => ({ line, cells: pipeCells(line) }));
}

function renderRows(text: string) {
  return tableRows(text).map(({ line, cells }, index) => {
    if (cells.every((cell) => /^\s*:?-{2,}:?\s*$/.test(cell))) return null;
    const readable =
      cells.length > 1
        ? cells
            .map((cell) => cell.trim())
            .filter(Boolean)
            .join(" · ")
        : line;
    return <p key={index}>{render(Lexer.lexInline(readable, options))}</p>;
  });
}

function render(tokens: Token[]): ReactNode {
  return tokens.map((item, index) => {
    // The lexer runs without custom token extensions.
    const token = item as MarkedToken;
    return <Fragment key={index}>{renderToken(token)}</Fragment>;
  });
}

function renderToken(token: MarkedToken): ReactNode {
  switch (token.type) {
    case "strong":
      return <strong>{render(token.tokens)}</strong>;
    case "em":
      return <em>{render(token.tokens)}</em>;
    case "del":
      return <s>{render(token.tokens)}</s>;
    case "blockquote":
      return <blockquote>{render(token.tokens)}</blockquote>;
    case "code":
      return (
        <pre>
          <code>{token.text}</code>
        </pre>
      );
    case "codespan":
      return <code>{token.text}</code>;
    case "br":
      return <br />;
    case "hr":
      return <hr />;
    case "heading":
      return <h3>{render(token.tokens)}</h3>;
    case "link":
      return render(token.tokens);
    case "list": {
      const Tag = token.ordered ? "ol" : "ul";
      return (
        <Tag start={typeof token.start === "number" ? token.start : undefined}>
          {token.items.map((item, index) => (
            <li key={index}>{render(item.tokens)}</li>
          ))}
        </Tag>
      );
    }
    case "table": {
      // GFM accepts ragged rows by truncating or padding. Preserve the values as written.
      if (tableRows(token.raw).some(({ cells }) => cells.length !== token.header.length)) {
        return renderRows(token.raw);
      }
      return (
        <div className={styles.chatTable} role="region" aria-label="Bảng trong câu trả lời" tabIndex={0}>
          <table aria-label="Bảng trong câu trả lời">
            <thead>
              <tr>
                {token.header.map((cell, index) => (
                  <th key={index} scope="col">
                    {render(cell.tokens)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {token.rows.map((row, index) => (
                <tr key={index}>
                  {row.map((cell, column) => (
                    <td key={column}>{render(cell.tokens)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
    case "paragraph": {
      const rows = tableRows(token.raw);
      return rows.filter(({ cells }) => cells.length > 1).length >= 2 ? (
        renderRows(token.raw)
      ) : (
        <p>{render(token.tokens)}</p>
      );
    }
    case "text":
      return token.tokens ? render(token.tokens) : token.text;
    case "escape":
      return token.text;
    default:
      return null;
  }
}

export function ReportMarkdown({ content }: { content: string }) {
  return <div className={styles.chatMarkdown}>{render(Lexer.lex(content, options))}</div>;
}
