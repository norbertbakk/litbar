// Syntax detection: which formatting is the cursor or selection inside?

interface Block {
  tags: string[];
  start: number;
  inline: boolean;
  continues?: boolean;
  lonePair?: false | string[];
}

interface Span {
  name: string;
  from: number;
  to: number;
}

interface Mark {
  char: string;
  at: number;
  length: number;
  size: number;
  opens: boolean;
  closes: boolean;
}

let lastScan: { text: string | null; lines: string[]; blocks: Block[] } = { text: null, lines: [], blocks: [] };

// For a selection, a format counts only if it covers all of the selected text.
export function activeSyntax(text: string, from: number, to: number): Set<string> {
  if (text !== lastScan.text) {
    const lines = text.split("\n");
    lastScan = { text, lines, blocks: scanBlocks(lines) };
  }
  const { lines, blocks } = lastScan;

  let result: Set<string> | null = null;
  let lineStart = 0;
  for (let i = 0; i < lines.length && (lineStart <= to || !result); i++) {
    const line = lines[i];
    const lineEnd = lineStart + line.length;
    const touched = from <= lineEnd && (to > lineStart || from >= lineStart);
    const skipBlank = from !== to && !line.trim();
    if (touched && !skipBlank) {
      const block = blocks[i];
      if (block.lonePair && from === to) {
        const pair = emptyPair(line.slice(0, from - lineStart), line.slice(from - lineStart));
        if (pair.length) return new Set([...block.lonePair, ...pair]);
      }
      const found = new Set<string>(block.tags);
      if (block.inline) {
        const start = Math.max(from - lineStart, 0);
        const end = Math.min(to - lineStart, line.length);
        for (const name of inlineSyntax(line, block.start, start, end)) found.add(name);
      }
      result = result ? new Set<string>([...result].filter((name: string) => found.has(name))) : found;
      if (!result.size) break;
    }
    lineStart = lineEnd + 1;
  }
  return result ?? new Set();
}

// Describes each line: its block-level syntax, where its own text starts, and
// whether inline formatting works there (it doesn't in code, maths or comments).
// continues marks lines that belong to a table, code block or properties above.
export function scanBlocks(lines: string[]): Block[] {
  const blocks: Block[] = [];
  let i = 0;
  if (lines[0] === "---") {
    const end = lines.findIndex((line, n) => n > 0 && /^(---|\.\.\.)\s*$/.test(line));
    for (; i <= end; i++) blocks.push({ tags: [], start: 0, inline: false, continues: i > 0 }); // properties
  }

  let fence: { depth: number; closes: RegExp; tags: string[] } | null = null; // open code block
  let hidden: string | null = null; // open "%%" comment or "$$" maths block
  let lists: { indent: number; tags: string[] }[] = []; // list items the line is nested in
  let callout: string[] = [];
  let lastDepth = 0;
  let inTable = false;
  let inIndentedCode = false;
  let afterBlank = true;

  for (; i < lines.length; i++) {
    const quote = quotePrefix(lines[i], fence ? fence.depth : Infinity);
    const body = lines[i].slice(quote.length);
    const depth = quote.split(">").length - 1;
    if (fence && depth < fence.depth) fence = null;

    if (depth !== lastDepth) {
      if (!fence) lists = [];
      afterBlank = true;
      inTable = false;
    }
    if (!depth) callout = [];
    else if (depth > lastDepth) {
      const type = body.match(/^\s*\[!([^\]]+)\](-?)/);
      if (type) callout = type[1].toLowerCase() === "bug" && type[2] ? ["callout", "log"] : ["callout"];
    }
    lastDepth = depth;
    const outer = depth ? ["quote", ...callout] : [];

    if (fence) {
      blocks.push({ tags: [...outer, ...fence.tags], start: 0, inline: false, continues: true });
      if (fence.closes.test(body)) fence = null;
      continue;
    }
    if (hidden) {
      blocks.push({ tags: hidden === "%%" ? [...outer, "comment"] : outer, start: 0, inline: false });
      if (body.includes(hidden)) hidden = null;
      continue;
    }
    if (!body.trim()) {
      blocks.push({ tags: outer, start: quote.length, inline: true });
      afterBlank = true;
      inTable = false;
      continue;
    }

    const indent = widthOf(body.match(/^\s*/)![0]);
    inIndentedCode = indent >= 4 && !lists.length && (afterBlank || inIndentedCode);
    afterBlank = false;
    if (inIndentedCode) {
      blocks.push({ tags: [...outer, "code-block"], start: 0, inline: false });
      continue;
    }
    if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(body)) {
      lists = [];
      blocks.push({ tags: [...outer, "divider"], start: 0, inline: false, lonePair: isLonePair(body) && outer });
      continue;
    }

    const marker = body.match(/^\s*([-*+]|\d+[.)])\s+(\[.\]\s)?/);
    if (marker) {
      lists = lists.filter((item) => item.indent < indent);
      const tags: string[] = [];
      if (/\d/.test(marker[1])) tags.push("numbered");
      else if (!marker[2]) tags.push("bullet");
      if (marker[2]) tags.push("checklist");
      lists.push({ indent, tags });
    } else {
      lists = lists.filter((item) => item.indent + 2 <= indent);
    }
    const tags = [...outer, ...(lists.at(-1)?.tags ?? [])];
    let start = quote.length + (marker?.[0].length ?? 0);
    const rest = lines[i].slice(start);

    const opening = rest.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (opening && !(opening[1][0] === "`" && opening[2].includes("`"))) {
      const [, ticks, info] = opening;
      fence = {
        depth,
        closes: new RegExp(`^\\s*${ticks[0]}{${ticks.length},}\\s*$`),
        tags: [...tags, codeKind(info, lines[i + 1])],
      };
      blocks.push({ tags: fence.tags, start: 0, inline: false, lonePair: isLonePair(rest) && tags });
      continue;
    }

    const heading = rest.match(/^\s{0,3}(#{1,6})\s+/);
    if (heading) {
      tags.push("heading", `heading-${heading[1].length}`);
      start += heading[0].length;
    }
    if (/^\s*\[\^[^\]]+\]:/.test(rest)) tags.push("footnote");

    const isDelimiterRow = body.includes("|") && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(body);
    if (isDelimiterRow && !inTable && lines[i - 1]?.includes("|")) {
      inTable = true;
      blocks[i - 1].tags.push("table");
    }
    if (inTable) tags.push("table");

    blocks.push({ tags, start, inline: true, continues: inTable });

    const visible = rest.replace(/(`+)[^`]*\1/g, "");
    hidden = ["%%", "$$"].find((mark) => visible.split(mark).length % 2 === 0) ?? null;
  }
  return blocks;
}

function quotePrefix(line: string, maxDepth: number) {
  let end = 0;
  for (let depth = 0; depth < maxDepth; depth++) {
    const next = line.slice(end).match(/^\s*>\s?/);
    if (!next) break;
    end += next[0].length;
  }
  return line.slice(0, end);
}

function widthOf(space: string) {
  return space.replace(/\t/g, "    ").length;
}

function codeKind(info: string, firstLine = "") {
  const language = info.trim().split(/[\s{]/)[0].toLowerCase();
  if (language === "diff") return "diff";
  if (language === "mermaid") {
    const type = firstLine.replace(/^[\s>]+/, "").match(/^\w+/)?.[0];
    const kinds: Record<string, string> = { flowchart: "flowchart", graph: "flowchart", sequenceDiagram: "sequence", timeline: "timeline" };
    if (type && Object.hasOwn(kinds, type)) return kinds[type];
  }
  return "code-block";
}

// Inline formats around start..end, given as positions in the line.
function inlineSyntax(line: string, textStart: number, start: number, end: number) {
  const spans = inlineSpans(line, textStart);
  if (start === end) {
    const names = spans.filter((span) => span.from < start && start < span.to).map((span) => span.name);
    return names.length ? names : emptyPair(line.slice(textStart, start), line.slice(start));
  }
  // Ignore list markers and spaces at the edges of the selection.
  start = Math.max(start, textStart);
  while (start < end && /\s/.test(line[start])) start++;
  while (end > start && /\s/.test(line[end - 1])) end--;
  if (start >= end) return [];
  return spans.filter((span) => span.from <= start && end <= span.to).map((span) => span.name);
}

// Pressing Bold with nothing selected gives **|**, which isn't bold text yet.
function emptyPair(before: string, after: string): string[] {
  const mark = before.match(/(\*+|_+|~~|==|`)$/)?.[0];
  if (!mark || !after.startsWith(mark) || after[mark.length] === mark[0]) return [];
  if (mark === "~~") return ["strikethrough"];
  if (mark === "==") return ["highlight"];
  if (mark === "`") return ["inline-code"];
  return [["italic"], ["bold"], ["bold", "italic"]][mark.length - 1] ?? [];
}

// Alone on a line, those same marks look like a divider or a code block.
const isLonePair = (text: string) => /^\s*(\*{4}|\*{6}|_{4}|_{6}|~{4})\s*$/.test(text);

const INLINE_PATTERNS: { name: string | null; pattern: RegExp }[] = [
  { name: "inline-code", pattern: /(?<!`)(`+)(?!`).*?(?<!`)\1(?!`)/y },
  { name: "comment", pattern: /%%.*?(?:%%|$)/y },
  { name: null, pattern: /\$\$.*?\$\$|\$(?! )[^$]*?[^\s$]\$(?!\d)/y }, // maths
  { name: "embed", pattern: /!\[\[[^\]]*\]\]/y },
  { name: "note-link", pattern: /\[\[[^\]]*\]\]/y },
  { name: "footnote", pattern: /\[\^[^\]\s]+\]|\^\[[^\]]*\]/y },
  { name: "embed", pattern: /!\[(?:[^[\]\\]|\\.)*\]\([^()]*(?:\([^()]*\)[^()]*)*\)/y },
  { name: "link", pattern: /<https?:[^>\s]*>/y },
  { name: "link", pattern: /https?:\/\/[^\s<>\]*]*[^\s<>\]*_~=.,;:!?)]/y },
];
const TEXT_LINK = /\[((?:[^[\]\\]|\\.)*)\]\([^()]*(?:\([^()]*\)[^()]*)*\)/y;

function inlineSpans(line: string, textStart: number): Span[] {
  const spans: Span[] = [];
  const marks: Mark[] = []; // runs of * _ ~~ == that may open or close a format
  let link: { urlStart: number; to: number } | null = null;

  const matchAt = (pattern: RegExp, at: number) => {
    pattern.lastIndex = at;
    return pattern.exec(line);
  };

  let i = textStart;
  scan: while (i < line.length) {
    if (link && i === link.urlStart) { // skip the (address) part
      i = link.to;
      link = null;
      continue;
    }
    if (line[i] === "\\") {
      i += 2;
      continue;
    }
    for (const { name, pattern } of INLINE_PATTERNS) {
      const match = matchAt(pattern, i);
      if (!match) continue;
      if (name) spans.push({ name, from: i, to: i + match[0].length });
      i += match[0].length;
      continue scan;
    }
    const textLink = matchAt(TEXT_LINK, i);
    if (textLink) {
      link = { urlStart: i + textLink[1].length + 1, to: i + textLink[0].length };
      spans.push({ name: "link", from: i, to: link.to });
      i++;
      continue;
    }
    if (line.startsWith("<kbd>", i)) {
      const close = line.indexOf("</kbd>", i);
      if (close > 0) spans.push({ name: "kbd", from: i, to: close + "</kbd>".length });
      i += "<kbd>".length;
      continue;
    }
    const run = matchAt(/`+|\*+|_+|~+|=+/y, i)?.[0];
    if (!run) {
      i++;
      continue;
    }
    const isPair = run === "~~" || run === "==";
    if (isPair || run[0] === "*" || run[0] === "_") {
      marks.push(describeMark(line, i, run));
    }
    i += run.length;
  }
  return [...spans, ...pairMarks(marks)];
}

// CommonMark's rules for whether a run of marks can open or close a format.
function describeMark(line: string, at: number, run: string): Mark {
  const before = line[at - 1] ?? " ";
  const after = line[at + run.length] ?? " ";
  const isSpace = (char: string) => /\s/.test(char);
  const isPunctuation = (char: string) => /[\p{P}\p{S}]/u.test(char);
  const left = !isSpace(after) && (!isPunctuation(after) || isSpace(before) || isPunctuation(before));
  const right = !isSpace(before) && (!isPunctuation(before) || isSpace(after) || isPunctuation(after));
  const strict = run[0] === "_"; // snake_case isn't italic
  return {
    char: run[0],
    at,
    length: run.length,
    size: run.length,
    opens: left && (!strict || !right || isPunctuation(before)),
    closes: right && (!strict || !left || isPunctuation(after)),
  };
}

function pairMarks(marks: Mark[]): Span[] {
  const spans: Span[] = [];
  for (let c = 0; c < marks.length; c++) {
    const closer = marks[c];
    while (closer.closes && closer.length) {
      let o = c - 1;
      while (o >= 0 && !canPair(marks[o], closer)) o--;
      if (o < 0) break;

      const opener = marks[o];
      const used = opener.length >= 2 && closer.length >= 2 ? 2 : 1;
      const name = { "~": "strikethrough", "=": "highlight" }[closer.char] ?? (used === 2 ? "bold" : "italic");
      spans.push({ name, from: opener.at + opener.length - used, to: closer.at + used });

      opener.length -= used;
      closer.length -= used;
      closer.at += used;
      for (let between = o + 1; between < c; between++) marks[between].length = 0;
    }
  }
  return spans;
}

function canPair(opener: Mark, closer: Mark) {
  if (!opener.opens || !opener.length || opener.char !== closer.char) return false;
  // CommonMark's "rule of three", which keeps mixed runs like *a**b* correct.
  const ambiguous = opener.closes || closer.opens;
  const sum = opener.size + closer.size;
  return !(ambiguous && sum % 3 === 0 && !(opener.size % 3 === 0 && closer.size % 3 === 0));
}
