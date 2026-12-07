/**
 * Small, dependency-free HTML helpers. We never build a DOM: pages are untrusted and only
 * need light-weight text extraction, so a handful of tolerant regexes is enough and keeps
 * the Lambda bundle small.
 *
 * Every pattern here must stay linear on hostile input (pages are up to 3 MB): tag bodies
 * use `[^<>]*` rather than `[^>]*`, and "open ... close" spans are found with forward
 * scans instead of lazy `[\s\S]*?` matches, which go quadratic on thousands of unclosed
 * tags and would burn the whole Lambda timeout on a single import.
 */

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  laquo: "«",
  raquo: "»",
  bull: "•",
  middot: "·",
  deg: "°",
  times: "×",
  frac12: "½",
  frac14: "¼",
  frac34: "¾",
  frac13: "⅓",
  frac23: "⅔",
  copy: "©",
  reg: "®",
  trade: "™",
  aacute: "á",
  agrave: "à",
  acirc: "â",
  auml: "ä",
  aring: "å",
  ccedil: "ç",
  eacute: "é",
  egrave: "è",
  ecirc: "ê",
  euml: "ë",
  iacute: "í",
  igrave: "ì",
  icirc: "î",
  iuml: "ï",
  ntilde: "ñ",
  oacute: "ó",
  ograve: "ò",
  ocirc: "ô",
  ouml: "ö",
  oslash: "ø",
  uacute: "ú",
  ugrave: "ù",
  ucirc: "û",
  uuml: "ü",
  szlig: "ß",
  Eacute: "É",
};

/** Decodes numeric and common named HTML entities; unknown entities are left untouched. */
export function decodeEntities(input: string): string {
  return input.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (match, body: string) => {
    if (body[0] === "#") {
      const code =
        body[1] === "x" || body[1] === "X"
          ? parseInt(body.slice(2), 16)
          : parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return match;
      if (code >= 0xd800 && code <= 0xdfff) return match;
      return String.fromCodePoint(code);
    }
    return NAMED_ENTITIES[body] ?? NAMED_ENTITIES[body.toLowerCase()] ?? match;
  });
}

const TAG = /<[^<>]*>/g;

/** Turns a fragment that may contain tags/entities into a single line of plain text. */
export function cleanText(input: string): string {
  // Decode twice: JSON-LD often carries double-encoded entities (&amp;amp;) and encoded tags.
  const once = decodeEntities(input.replace(TAG, " "));
  return decodeEntities(once.replace(TAG, " "))
    .replace(/\s+/g, " ")
    .replace(/ ([.,;:!?)])/g, "$1") // "<b>easy</b>." -> "easy ." -> "easy."
    .trim();
}

/** The page <title>, cleaned. */
export function extractTitle(html: string): string | undefined {
  const span = firstSpan(html, "title");
  const title = span ? cleanText(span.slice(0, 2000)) : "";
  return title || undefined;
}

/** Content of a <meta property|name="..."> tag (attribute order independent). */
export function extractMeta(html: string, key: string): string | undefined {
  const tags = html.match(/<meta\b[^<>]*>/gi) ?? [];
  for (const tag of tags) {
    const name = /\b(?:property|name)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (name?.toLowerCase() !== key.toLowerCase()) continue;
    const content = /\bcontent\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1];
    if (content) return decodeEntities(content).trim() || undefined;
  }
  return undefined;
}

const DROP_ELEMENTS = [
  "script",
  "style",
  "noscript",
  "template",
  "svg",
  "iframe",
  "nav",
  "header",
  "footer",
  "aside",
  "form",
  "button",
  "select",
  "dialog",
];

const openTag = (tag: string) => new RegExp(`<${tag}\\b[^<>]*>`, "gi");
const closeTag = (tag: string) => new RegExp(`<\\/${tag}\\s*>`, "gi");

/** Content of the first <tag>, up to the first matching close tag (linear scan). */
function firstSpan(html: string, tag: string): string | undefined {
  const open = openTag(tag).exec(html);
  if (!open) return undefined;
  const close = closeTag(tag);
  close.lastIndex = open.index + open[0].length;
  const end = close.exec(html);
  return end ? html.slice(open.index + open[0].length, end.index) : undefined;
}

/** From the first <tag> to the LAST </tag>, so nested elements of the same name stay inside. */
function innerOf(html: string, tag: string): string | undefined {
  const open = openTag(tag).exec(html);
  if (!open) return undefined;
  const start = open.index + open[0].length;
  const close = closeTag(tag);
  close.lastIndex = start;
  let end = -1;
  for (let m = close.exec(html); m; m = close.exec(html)) end = m.index;
  return end >= 0 ? html.slice(start, end) : undefined;
}

/**
 * Removes every `open ... close` span (and, once no close remains, any stray open tags).
 * Equivalent to replacing a lazy `open[\s\S]*?close` regex, but in a single forward pass.
 */
function removeSpans(doc: string, open: RegExp, close: RegExp, strayOpen?: RegExp): string {
  let out = "";
  let pos = 0;
  for (;;) {
    open.lastIndex = pos;
    const o = open.exec(doc);
    if (!o) break;
    close.lastIndex = o.index + o[0].length;
    const c = close.exec(doc);
    if (!c) break;
    out += doc.slice(pos, o.index) + " ";
    pos = c.index + c[0].length;
  }
  const rest = doc.slice(pos);
  return out + (strayOpen ? rest.replace(strayOpen, " ") : rest);
}

/**
 * Reduces a page to its main readable text, one block per line. Chrome (nav, header, footer,
 * forms, scripts...) is dropped, and <main>/<article> is preferred when it holds real content,
 * so the LLM sees the recipe rather than menus and comment sections.
 */
export function extractReadableText(html: string, maxChars: number): string {
  let doc = removeSpans(html, /<!--/g, /-->/g);
  for (const tag of DROP_ELEMENTS) {
    doc = removeSpans(doc, new RegExp(`<${tag}\\b`, "gi"), closeTag(tag), openTag(tag));
  }

  const toText = (fragment: string): string =>
    fragment
      .replace(/<li\b[^<>]*>/gi, "\n- ")
      .replace(/<(?:br|hr)\b[^<>]*>/gi, "\n")
      .replace(
        /<\/?(?:p|div|section|h[1-6]|ul|ol|tr|table|blockquote|figure|figcaption|dt|dd)\b[^<>]*>/gi,
        "\n"
      )
      .replace(TAG, " ")
      .split("\n")
      .map((line) => decodeEntities(line).replace(/\s+/g, " ").trim())
      .filter((line) => line && line !== "-")
      .join("\n");

  const body = innerOf(doc, "body") ?? doc;
  let text = toText(body);
  for (const tag of ["main", "article"]) {
    const inner = innerOf(body, tag);
    if (inner === undefined) continue;
    const candidate = toText(inner);
    // Some themes wrap only a teaser in <article>; fall back to the whole body if so.
    if (candidate.length >= 500) {
      text = candidate;
      break;
    }
  }
  return text.length > maxChars ? text.slice(0, maxChars) : text;
}

/** Raw contents of every <script type="application/ld+json"> block. */
export function extractJsonLdBlocks(html: string): string[] {
  const open = openTag("script");
  const close = closeTag("script");
  const isJsonLd = /\btype\s*=\s*["']?application\/ld\+json\b/i;
  const blocks: string[] = [];
  for (let o = open.exec(html); o; o = open.exec(html)) {
    close.lastIndex = open.lastIndex;
    const c = close.exec(html);
    if (!c) break;
    if (isJsonLd.test(o[0])) blocks.push(html.slice(open.lastIndex, c.index));
    open.lastIndex = close.lastIndex;
  }
  return blocks;
}
