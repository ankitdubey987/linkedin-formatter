/* global module */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.LinkedInFormatter = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const DEFAULT_SETTINGS = {
    enabled: true,
    codeBlockStyle: "boxed", // "boxed" | "leftbar" | "minimal"
    inlineCodeStyle: "mono", // "mono" | "plain"
    showCodeLanguage: true,
    preserveIndentation: true,
  };

  // Unicode Mathematical Alphanumeric Symbols mapping helpers
  const STYLE_RANGES = {
    bold: { upper: 0x1d5d4, lower: 0x1d5ee, digit: 0x1d7ec }, // Sans-Serif Bold
    italic: { upper: 0x1d608, lower: 0x1d622, digit: null }, // Sans-Serif Italic
    boldItalic: { upper: 0x1d63c, lower: 0x1d656, digit: 0x1d7ec }, // Sans-Serif Bold Italic
    mono: { upper: 0x1d670, lower: 0x1d68a, digit: 0x1d7f6 }, // Monospace
  };

  function toStyledUnicode(text, style) {
    const range = STYLE_RANGES[style];
    if (!range || !text) return text;
    let out = "";
    for (const ch of text) {
      const code = ch.codePointAt(0);
      if (code >= 65 && code <= 90) {
        out += String.fromCodePoint(range.upper + (code - 65));
      } else if (code >= 97 && code <= 122) {
        out += String.fromCodePoint(range.lower + (code - 97));
      } else if (range.digit !== null && code >= 48 && code <= 57) {
        out += String.fromCodePoint(range.digit + (code - 48));
      } else {
        out += ch;
      }
    }
    return out;
  }

  function toStrikethrough(text) {
    if (!text) return text;
    let out = "";
    for (const ch of text) {
      out += ch === " " ? " " : ch + "\u0336";
    }
    return out;
  }

  function preserveLeadingSpaces(line) {
    // Use Braille Pattern Blank (\u2800) for leading indentation.
    // Match regular spaces, tabs, NBSP (\u00A0), and Unicode spaces emitted by syntax highlighters
    // (Shiki/Monaco/VS Code/Antigravity). \u2800 is a symbol, so LinkedIn/Quill never collapses it.
    return line.replace(/^[ \t\u00A0\u2000-\u200A\u202F\u205F\u3000]+/, (ws) =>
      ws.replace(/\t/g, "    ").replace(/./g, "\u2800")
    );
  }

  function normalizeCodeLines(rawCode) {
    let cleaned = rawCode
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .replace(/^\n+/, "")
      .replace(/\n+$/, "");
    let lines = cleaned.length ? cleaned.split("\n") : [""];

    // Some rendered Markdown views (e.g., Antigravity / VS Code HTML copy) insert
    // an empty line between every single code line. Detect that pattern and collapse it.
    const nonEmptyCount = lines.filter((l) => l.trim().length > 0).length;
    const emptyCount = lines.length - nonEmptyCount;
    if (nonEmptyCount >= 2 && emptyCount >= nonEmptyCount - 1) {
      lines = lines.filter((l) => l.trim().length > 0);
    }

    return lines;
  }

  function formatCodeBlock(rawCode, lang, settings) {
    const opts = Object.assign({}, DEFAULT_SETTINGS, settings);
    const lines = normalizeCodeLines(rawCode);

    const styledLines = lines.map((line) => {
      const withIndent = opts.preserveIndentation
        ? preserveLeadingSpaces(line)
        : line;
      return toStyledUnicode(withIndent, "mono");
    });

    const cleanLang = (lang || "").trim();

    if (opts.codeBlockStyle === "minimal") {
      return styledLines.join("\n");
    }

    if (opts.codeBlockStyle === "leftbar") {
      const result = [];
      if (opts.showCodeLanguage && cleanLang) {
        result.push("│ " + toStyledUnicode(cleanLang, "mono"));
      }
      for (const l of styledLines) {
        result.push(l.length ? "│ " + l : "│");
      }
      return result.join("\n");
    }

    // Default: "boxed" — mimics a rendered Markdown code block in plain text
    const maxLen = lines.reduce((m, l) => Math.max(m, l.replace(/\t/g, "    ").length), 18);
    const width = Math.min(Math.max(maxLen + 2, 24), 40);
    const topLabel =
      opts.showCodeLanguage && cleanLang ? ` ${cleanLang} ` : "";
    const topDashCount = Math.max(width - topLabel.length - 1, 4);
    const top = `╭─${topLabel}${"─".repeat(topDashCount)}`;
    const bottom = `╰${"─".repeat(width + 1)}`;

    const body = styledLines.map((l) => (l.length ? `│ ${l}` : "│"));
    return [top, ...body, bottom].join("\n");
  }

  function normalizeUrlForCompare(url) {
    return (url || "")
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .replace(/\/+$/, "");
  }

  function formatHyperlink(label, url) {
    const cleanUrl = (url || "").trim();
    const cleanLabel = (label || "").trim();
    if (!cleanLabel) return cleanUrl;
    if (normalizeUrlForCompare(cleanLabel) === normalizeUrlForCompare(cleanUrl)) {
      return cleanUrl;
    }
    // Avoid wrapping URLs in parentheses because LinkedIn's auto-linker can include trailing ')'.
    if (/^mailto:/i.test(cleanUrl)) {
      const email = cleanUrl.replace(/^mailto:/i, "");
      return cleanLabel.toLowerCase() === email.toLowerCase()
        ? email
        : `${cleanLabel}: ${email}`;
    }
    return `${cleanLabel}: ${cleanUrl}`;
  }

  // Convert inline markdown inside a non-code line
  function formatInlineMarkdown(line, settings, forceStyle) {
    const opts = Object.assign({}, DEFAULT_SETTINGS, settings);
    const placeholders = [];
    const stash = (value) => {
      const token = `\uE000${placeholders.length}\uE001`;
      placeholders.push(value);
      return token;
    };
    const applyStyle = (txt, style) => {
      const targetStyle = forceStyle || style;
      // Preserve stashed placeholders (\uE000<digits>\uE001) verbatim so indices are never turned into bold digits.
      return txt
        .split(/(\uE000\d+\uE001)/)
        .map((part) =>
          /^\uE000\d+\uE001$/.test(part) ? part : toStyledUnicode(part, targetStyle)
        )
        .join("");
    };

    // Handle nested emphasis (e.g. **bold with *italic* inside** or *italic with **bold** inside*)
    // by promoting the overlapping span to Sans-Serif Bold Italic Unicode.
    const applyNestedStyle = (txt, outerStyle) => {
      if (forceStyle) {
        return applyStyle(
          txt
            .replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, "$2")
            .replace(/(^|[\s([{"'])\*(?=\S)([^*\n]+?)(?<=\S)\*(?=$|[\s.,;:!?)\]}"'])/g, "$1$2")
            .replace(/(^|[\s([{"'])_(?=\S)([^_\n]+?)(?<=\S)_(?=$|[\s.,;:!?)\]}"'])/g, "$1$2"),
          forceStyle
        );
      }

      let inner = txt;
      if (outerStyle === "bold") {
        inner = inner.replace(
          /(^|[\s([{"'])\*(?=\S)([^*\n]+?)(?<=\S)\*(?=$|[\s.,;:!?)\]}"'])/g,
          (_, pre, sub) => pre + stash(applyStyle(sub, "boldItalic"))
        );
        inner = inner.replace(
          /(^|[\s([{"'])_(?=\S)([^_\n]+?)(?<=\S)_(?=$|[\s.,;:!?)\]}"'])/g,
          (_, pre, sub) => pre + stash(applyStyle(sub, "boldItalic"))
        );
      } else if (outerStyle === "italic") {
        inner = inner.replace(
          /(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g,
          (_, __, sub) => stash(applyStyle(sub, "boldItalic"))
        );
      }
      return applyStyle(inner, outerStyle);
    };

    // 1. Inline code: ``code`` or `code`
    let s = line.replace(/`([^`\n]+)`/g, (_, code) => {
      const rendered =
        opts.inlineCodeStyle === "mono" ? toStyledUnicode(code, "mono") : code;
      return stash(rendered);
    });

    // 2. Markdown links: [label](url) — keep the URL plain ASCII so LinkedIn auto-links it.
    // Supports balanced parentheses in URLs (e.g., Wikipedia links) and inline formatting inside labels.
    s = s.replace(
      /\[([^\]]+)\]\(((?:https?:\/\/|mailto:)(?:[^\s()]|\([^\s()]*\))+)\)/gi,
      (_, label, url) => {
        const cleanLabel = label.trim();
        const isSameUrl =
          normalizeUrlForCompare(cleanLabel) === normalizeUrlForCompare(url);
        if (isSameUrl) {
          return stash(formatHyperlink(cleanLabel, url));
        }
        // Format inline bold/italic inside the link label (e.g. [**Sutra**](url))
        const formattedLabel = cleanLabel
          .replace(/(\*\*\*|___)(?=\S)(.+?)(?<=\S)\1/g, (__, ___, t) => applyStyle(t, "boldItalic"))
          .replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, (__, ___, t) => applyStyle(t, "bold"))
          .replace(/(^|[\s([{"'])\*(?=\S)([^*\n]+?)(?<=\S)\*(?=$|[\s.,;:!?)\]}"'])/g, (__, pre, t) => pre + applyStyle(t, "italic"));
        const styledLabel = forceStyle
          ? toStyledUnicode(formattedLabel, forceStyle)
          : formattedLabel;
        return stash(formatHyperlink(styledLabel, url));
      }
    );

    // 3. Protect bare URLs so bold/italic/heading transforms never turn https:// into Unicode math chars.
    // Exclude markdown emphasis chars (*, _, `) from trailing URL capture so **Repo: https://...** splits cleanly.
    s = s.replace(/(https?:\/\/[^\s<>()*`]+[^\s<>()*`.,;:!?'"_])/gi, (url) => stash(url));

    // 4. Strikethrough: ~~text~~
    s = s.replace(/~~(?=\S)([^~\n]+?)(?<=\S)~~/g, (_, txt) =>
      stash(toStrikethrough(txt))
    );

    // 5. Bold + italic: ***text*** or ___text___
    s = s.replace(/(\*\*\*|___)(?=\S)(.+?)(?<=\S)\1/g, (_, __, txt) =>
      applyStyle(txt, "boldItalic")
    );

    // 6. Bold: **text** or __text__ (supports nested *italic*)
    s = s.replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, (_, __, txt) =>
      applyNestedStyle(txt, "bold")
    );

    // 7. Italic: *text* or _text_ (avoid matching snake_case identifiers; supports nested **bold**)
    s = s.replace(/(^|[\s([{"'])\*(?=\S)([^*\n]+?)(?<=\S)\*(?=$|[\s.,;:!?)\]}"'])/g, (_, pre, txt) =>
      pre + applyNestedStyle(txt, "italic")
    );
    s = s.replace(/(^|[\s([{"'])_(?=\S)([^_\n]+?)(?<=\S)_(?=$|[\s.,;:!?)\]}"'])/g, (_, pre, txt) =>
      pre + applyNestedStyle(txt, "italic")
    );

    // 7. Apply heading/forced style only to remaining plain text (never touching stashed URLs/code).
    if (forceStyle) {
      s = s
        .split(/(\uE000\d+\uE001)/)
        .map((part) => (/^\uE000\d+\uE001$/.test(part) ? part : toStyledUnicode(part, forceStyle)))
        .join("");
    }

    // 8. Restore stashed inline code and links
    s = s.replace(/\uE000(\d+)\uE001/g, (_, idx) => placeholders[Number(idx)]);
    return s;
  }

  function formatMarkdown(input, settings) {
    const opts = Object.assign({}, DEFAULT_SETTINGS, settings);
    if (!input) return "";

    const normalized = input.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    const lines = normalized.split("\n");
    const blocks = [];

    let inCode = false;
    let codeFenceChar = "";
    let codeFenceLen = 0;
    let codeLang = "";
    let codeLines = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const fenceMatch = line.match(/^\s*(`{3,}|~{3,})([A-Za-z0-9_+#.-]*)\s*$/);

      if (fenceMatch) {
        const marker = fenceMatch[1];
        const info = fenceMatch[2] || "";
        if (!inCode) {
          inCode = true;
          codeFenceChar = marker[0];
          codeFenceLen = marker.length;
          codeLang = info;
          codeLines = [];
          continue;
        } else if (marker[0] === codeFenceChar && marker.length >= codeFenceLen && !info) {
          blocks.push({
            type: "code",
            text: formatCodeBlock(codeLines.join("\n"), codeLang, opts),
          });
          inCode = false;
          codeFenceChar = "";
          codeFenceLen = 0;
          codeLang = "";
          codeLines = [];
          continue;
        }
      }

      if (inCode) {
        codeLines.push(line);
        continue;
      }

      if (line.trim() === "") {
        blocks.push({ type: "blank", text: "" });
        continue;
      }

      // Headings
      const headingMatch = line.match(/^#{1,6}\s+(.+)$/);
      if (headingMatch) {
        blocks.push({
          type: "heading",
          text: formatInlineMarkdown(headingMatch[1].trim(), opts, "bold"),
        });
        continue;
      }

      // Blockquote
      const quoteMatch = line.match(/^>\s?(.*)$/);
      if (quoteMatch) {
        blocks.push({
          type: "quote",
          text: "│ " + formatInlineMarkdown(quoteMatch[1], opts),
        });
        continue;
      }

      // Horizontal rule
      if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
        blocks.push({ type: "hr", text: "────────────" });
        continue;
      }

      // Unordered list item
      const ulMatch = line.match(/^(\s*)[-*+]\s+(.+)$/);
      if (ulMatch) {
        const indent = ulMatch[1].length >= 2 ? "  " : "";
        blocks.push({
          type: "list",
          text: `${indent}• ${formatInlineMarkdown(ulMatch[2], opts)}`,
        });
        continue;
      }

      // Ordered list item
      const olMatch = line.match(/^(\s*)(\d+)\.\s+(.+)$/);
      if (olMatch) {
        const indent = olMatch[1].length >= 2 ? "  " : "";
        blocks.push({
          type: "list",
          text: `${indent}${olMatch[2]}. ${formatInlineMarkdown(olMatch[3], opts)}`,
        });
        continue;
      }

      // Regular paragraph line
      blocks.push({ type: "text", text: formatInlineMarkdown(line, opts) });
    }

    // Flush unclosed code fence gracefully
    if (inCode) {
      blocks.push({
        type: "code",
        text: formatCodeBlock(codeLines.join("\n"), codeLang, opts),
      });
    }

    // Collapse duplicate blank lines & tighten spacing between list items
    const out = [];
    for (let i = 0; i < blocks.length; i++) {
      const cur = blocks[i];
      if (cur.type === "blank") {
        if (out.length === 0) continue;
        if (out[out.length - 1].type === "blank") continue;
        out.push(cur);
      } else {
        out.push(cur);
      }
    }
    while (out.length && out[out.length - 1].type === "blank") {
      out.pop();
    }

    return out.map((b) => b.text).join("\n");
  }

  // Convert rich HTML (e.g., copied from Antigravity / Notion / VS Code / Docs) to Markdown first
  function htmlToMarkdown(htmlString) {
    if (!htmlString || typeof DOMParser === "undefined") return "";
    const doc = new DOMParser().parseFromString(htmlString, "text/html");

    function extractLang(codeEl, preEl) {
      const candidates = [
        codeEl && codeEl.className,
        preEl && preEl.className,
        codeEl && codeEl.getAttribute && codeEl.getAttribute("data-lang"),
        preEl && preEl.getAttribute && preEl.getAttribute("data-lang"),
      ]
        .filter(Boolean)
        .join(" ");
      const m = candidates.match(/(?:language-|lang-)([A-Za-z0-9_+#.-]+)/i);
      return m ? m[1] : "";
    }

    function extractPreText(el) {
      let out = "";
      for (const child of el.childNodes) {
        if (child.nodeType === 3) {
          out += child.nodeValue || "";
        } else if (child.nodeType === 1) {
          const t = child.tagName.toLowerCase();
          if (t === "br") {
            out += "\n";
          } else if (t === "div" || t === "p" || t === "li") {
            if (out && !out.endsWith("\n")) out += "\n";
            out += extractPreText(child);
            if (!out.endsWith("\n")) out += "\n";
          } else {
            out += extractPreText(child);
          }
        }
      }
      return out;
    }

    function walkList(listEl, ctx, depth) {
      const tag = listEl.tagName.toLowerCase();
      const items = [];
      let idx = 1;
      const pad = "  ".repeat(depth);
      for (const child of listEl.children) {
        if (!child.tagName || child.tagName.toLowerCase() !== "li") continue;
        const inlineParts = [];
        const nestedLists = [];
        for (const sub of child.childNodes) {
          if (
            sub.nodeType === 1 &&
            (sub.tagName.toLowerCase() === "ul" || sub.tagName.toLowerCase() === "ol")
          ) {
            nestedLists.push(sub);
          } else {
            inlineParts.push(walk(sub, ctx));
          }
        }
        const text = inlineParts.join("").trim().replace(/\n+/g, " ");
        if (text) {
          items.push(tag === "ol" ? `${pad}${idx++}. ${text}` : `${pad}- ${text}`);
        }
        for (const nested of nestedLists) {
          const nestedMd = walkList(nested, ctx, depth + 1);
          if (nestedMd) items.push(nestedMd);
        }
      }
      return items.join("\n");
    }

    function walk(node, ctx) {
      if (node.nodeType === 3) {
        // Text node
        if (ctx.inPre) return node.nodeValue || "";
        return (node.nodeValue || "").replace(/\s+/g, " ");
      }
      if (node.nodeType !== 1) return "";

      const tag = node.tagName.toLowerCase();

      if (tag === "script" || tag === "style" || tag === "noscript") {
        return "";
      }

      if (tag === "br") {
        return "\n";
      }

      if (tag === "pre") {
        const codeChild = node.querySelector("code");
        const lang = extractLang(codeChild, node);
        const raw = extractPreText(codeChild || node);
        return `\n\n\`\`\`${lang}\n${raw.replace(/\n+$/, "")}\n\`\`\`\n\n`;
      }

      if (tag === "code") {
        const text = node.textContent || "";
        if (ctx.inPre) return text;
        if (text.includes("\n")) {
          return `\n\n\`\`\`\n${text.replace(/\n+$/, "")}\n\`\`\`\n\n`;
        }
        return "`" + text + "`";
      }

      // Some editors style inline code with <span style="font-family: ...monospace...">
      if (tag === "span" && !ctx.inPre) {
        const styleAttr = (node.getAttribute && node.getAttribute("style")) || "";
        const classAttr = (node.getAttribute && node.getAttribute("class")) || "";
        const looksLikeInlineCode =
          /font-family[^;]*(mono|menlo|consolas|courier|sf mono|fira code|jetbrains)/i.test(styleAttr) ||
          /\b(inline-code|code-inline)\b/i.test(classAttr);
        if (looksLikeInlineCode) {
          const text = (node.textContent || "").trim();
          if (text && !text.includes("\n")) {
            return "`" + text + "`";
          }
        }
      }

      if (tag === "hr") {
        return "\n\n---\n\n";
      }

      if (tag === "a") {
        const href = node.getAttribute("href") || "";
        const label = walkChildren(node, ctx).trim();
        if (!href || !/^(https?:\/\/|mailto:)/i.test(href)) return label;
        if (!label) return href;
        if (normalizeUrlForCompare(label) === normalizeUrlForCompare(href)) return href;
        return `[${label}](${href})`;
      }

      if (tag === "strong" || tag === "b") {
        const inner = walkChildren(node, ctx);
        return inner.trim() ? `**${inner}**` : inner;
      }

      if (tag === "em" || tag === "i") {
        const inner = walkChildren(node, ctx);
        return inner.trim() ? `*${inner}*` : inner;
      }

      if (/^h[1-6]$/.test(tag)) {
        const level = Number(tag[1]);
        const inner = walkChildren(node, ctx).trim();
        return inner ? `\n\n${"#".repeat(level)} ${inner}\n\n` : "";
      }

      if (tag === "blockquote") {
        const inner = walkChildren(node, ctx).trim();
        if (!inner) return "";
        const quoted = inner
          .split("\n")
          .map((l) => `> ${l}`)
          .join("\n");
        return `\n\n${quoted}\n\n`;
      }

      if (tag === "s" || tag === "del" || tag === "strike") {
        const inner = walkChildren(node, ctx);
        return inner.trim() ? `~~${inner}~~` : inner;
      }

      if (tag === "ul" || tag === "ol") {
        const listMd = walkList(node, ctx, 0);
        return listMd ? `\n\n${listMd}\n\n` : "";
      }

      if (tag === "p" || tag === "div" || tag === "section" || tag === "article") {
        const inner = walkChildren(node, ctx).trim();
        return inner ? `\n\n${inner}\n\n` : "";
      }

      return walkChildren(node, ctx);
    }

    function walkChildren(el, ctx) {
      let out = "";
      for (const child of el.childNodes) {
        out += walk(child, ctx);
      }
      return out;
    }

    return walk(doc.body, { inPre: false })
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  function hasMarkdownSignals(text) {
    if (!text) return false;
    return (
      /(?:`{3,}|~{3,})[\s\S]*?(?:`{3,}|~{3,})/.test(text) ||
      /\*\*[^*\n]+\*\*/.test(text) ||
      /~~[^~\n]+~~/.test(text) ||
      /`[^`\n]+`/.test(text) ||
      /^#{1,6}\s+/m.test(text) ||
      /^\s*[-*+]\s+/m.test(text) ||
      /\[[^\]]+\]\((?:https?:\/\/|mailto:)[^\s)]+\)/i.test(text) ||
      /^>\s+/m.test(text)
    );
  }

  function hasHtmlFormatting(html) {
    if (!html) return false;
    return /<(strong|b|em|i|s|del|strike|code|pre|ul|ol|li|h[1-6]|blockquote|a)\b/i.test(html);
  }

  // Restore leading indentation for code lines if HTML extraction stripped it
  // (e.g., when a webview renders code indentation via CSS instead of whitespace in HTML).
  function restoreIndentationFromPlainText(formatted, plainText) {
    if (!plainText || !formatted) return formatted;
    const indentByLine = new Map();
    for (const rawLine of plainText.replace(/\r\n/g, "\n").split("\n")) {
      const m = rawLine.match(/^([ \t]+)(\S.*)$/);
      if (m) {
        const key = m[2].trim();
        const spaces = m[1].replace(/\t/g, "    ").length;
        if (key && spaces > 0 && !indentByLine.has(key)) {
          indentByLine.set(key, "\u2800".repeat(spaces));
        }
      }
    }
    if (indentByLine.size === 0) return formatted;

    return formatted
      .split("\n")
      .map((line) => {
        const barMatch = line.match(/^(│\s?)([^\u2800].*)$/);
        const prefix = barMatch ? barMatch[1] : "";
        const content = barMatch ? barMatch[2] : line;
        if (!content || content.startsWith("\u2800")) return line;
        // Reverse monospace lookup only for matching plain-text key
        const ascii = Array.from(content)
          .map((ch) => {
            const cp = ch.codePointAt(0);
            if (cp >= 0x1d670 && cp <= 0x1d689) return String.fromCharCode(65 + (cp - 0x1d670));
            if (cp >= 0x1d68a && cp <= 0x1d6a3) return String.fromCharCode(97 + (cp - 0x1d68a));
            if (cp >= 0x1d7f6 && cp <= 0x1d7ff) return String.fromCharCode(48 + (cp - 0x1d7f6));
            return ch;
          })
          .join("")
          .trim();
        // Only apply to lines that actually contain monospace characters (avoids touching prose)
        if (!barMatch && ascii === content.trim()) return line;
        const indent = indentByLine.get(ascii);
        return indent ? prefix + indent + content : line;
      })
      .join("\n");
  }

  function formatFromClipboard(plainText, htmlText, settings) {
    const opts = Object.assign({}, DEFAULT_SETTINGS, settings);

    // Prefer HTML when the source app copied rich formatted markup (e.g. Antigravity rendered view)
    if (htmlText && hasHtmlFormatting(htmlText)) {
      const md = htmlToMarkdown(htmlText);
      if (md) {
        let formatted = formatMarkdown(md, opts);
        if (opts.preserveIndentation) {
          formatted = restoreIndentationFromPlainText(formatted, plainText);
        }
        return {
          formatted,
          source: "html",
          markdown: md,
        };
      }
    }

    // Otherwise format raw Markdown if detected
    if (plainText && hasMarkdownSignals(plainText)) {
      return {
        formatted: formatMarkdown(plainText, opts),
        source: "markdown",
        markdown: plainText,
      };
    }

    // Still collapse excessive blank lines (e.g. triple newlines from plain copy)
    if (plainText && /\n{3,}/.test(plainText)) {
      return {
        formatted: plainText.replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim(),
        source: "whitespace",
        markdown: plainText,
      };
    }

    return null;
  }

  return {
    DEFAULT_SETTINGS,
    toStyledUnicode,
    formatCodeBlock,
    formatInlineMarkdown,
    formatMarkdown,
    htmlToMarkdown,
    hasMarkdownSignals,
    hasHtmlFormatting,
    formatFromClipboard,
  };
});
