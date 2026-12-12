/* Minimal JSON tokenizer for the editor overlay. Deliberately dependency-free:
   the panel only ever shows pretty-printed JSON from `jsonStringify`, so a
   single-pass alternation is enough and never backtracks catastrophically. */

export type JsonTokenKind = "key" | "string" | "number" | "boolean" | "null" | "punct" | "plain";

export interface JsonToken {
  text: string;
  kind: JsonTokenKind;
}

const PATTERN =
  /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|(true|false)|(null)|([{}[\],:])/g;

export function jsonTokens(source: string): JsonToken[] {
  if (!source) return [];
  const tokens: JsonToken[] = [];
  let last = 0;

  for (const match of source.matchAll(PATTERN)) {
    const index = match.index ?? 0;
    if (index > last) tokens.push({ text: source.slice(last, index), kind: "plain" });

    const [whole, str, colon, num, bool, nul, punct] = match;
    if (str !== undefined) {
      tokens.push({ text: str, kind: colon ? "key" : "string" });
      if (colon) tokens.push({ text: colon, kind: "punct" });
    } else if (num !== undefined) {
      tokens.push({ text: num, kind: "number" });
    } else if (bool !== undefined) {
      tokens.push({ text: bool, kind: "boolean" });
    } else if (nul !== undefined) {
      tokens.push({ text: nul, kind: "null" });
    } else if (punct !== undefined) {
      tokens.push({ text: punct, kind: "punct" });
    }

    last = index + whole.length;
  }

  if (last < source.length) tokens.push({ text: source.slice(last), kind: "plain" });
  return tokens;
}

/** Colour class per token, mapped onto the panel's existing syntax palette. */
export function jsonTokenClass(kind: JsonTokenKind): string {
  switch (kind) {
    case "key":
      return "text-syntax-key";
    case "string":
      return "text-syntax-string";
    case "number":
      return "text-syntax-number num";
    case "boolean":
      return "text-syntax-boolean";
    case "null":
      return "text-muted";
    case "punct":
      return "text-muted/60";
    default:
      return "text-on-surface";
  }
}