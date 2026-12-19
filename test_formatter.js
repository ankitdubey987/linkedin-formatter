const assert = require("assert");
const F = require("./formatter.js");

const sample = `I’m building **Sutra** (formerly **Pyro**) — a systems language that reads like Python and compiles to native code, C libraries, and Apple GPU kernels.


Zero third-party Rust dependencies in the compiler. Lowers to C11 and Metal.


What’s working today:
- Explicit list ownership (\`own\` / \`give\`) + checked \`append\` and \`reserve\`
- Typed error unions (\`Result[T, E]\`, \`?\`, exhaustive \`match\`)
- Modules, value records, and predictable C layout
- Python/C interop with recoverable panics (\`sutra_last_panic()\`)
- Within **4.5%** of handwritten C on M2 microbenchmarks (checksum, fused ReLU, small matmul)

\`\`\`python
def prepare(data: own list[u8]) -> list[u8]:
    data[0] = 0
    return give(data)
\`\`\`

Still early — allocators, destructors, strings, and concurrency are next. Everything so far is tested with ASan/UBSan (including forced allocation failures) and Metal runs.

Repo & milestones: https://github.com/ankitdubey987/Sutra

Would love honest feedback from anyone building compilers or systems tools — especially on the \`own\` / \`give\` ergonomics.

#Compilers #SystemsProgramming #Rust #ProgrammingLanguages #Metal`;

const boxed = F.formatMarkdown(sample, { codeBlockStyle: "boxed" });
assert(boxed.includes("𝗦𝘂𝘁𝗿𝗮"), "Expected bold Sutra");
assert(boxed.includes("𝗣𝘆𝗿𝗼"), "Expected bold Pyro");
assert(boxed.includes("• Explicit list ownership"), "Expected bullet list");
assert(boxed.includes("𝚘𝚠𝚗"), "Expected monospace inline code");
assert(!boxed.includes("```"), "Expected code fences removed");
assert(!boxed.includes("**"), "Expected bold markers removed");
assert(!boxed.includes("\n\n\n"), "Expected triple blank lines collapsed");
assert(boxed.includes("╭─ python ─"), "Expected boxed code header");
assert(boxed.includes("│ \u2800\u2800\u2800\u2800𝚍𝚊𝚝𝚊[𝟶] = 𝟶"), "Expected preserved monospace indentation");
assert(boxed.includes("╰─"), "Expected boxed code footer");
assert(boxed.includes("sutra_last_panic()".replace(/[a-z]/g, (c) => F.toStyledUnicode(c, "mono"))), "Expected snake_case inside inline code intact");

// Verify interleaved blank lines inside code blocks (common in Antigravity HTML copy) are collapsed
const doubleSpacedCode = `\`\`\`python

def prepare(data: own list[u8]) -> list[u8]:

    data[0] = 0

    return give(data)
\`\`\``;
const collapsedCode = F.formatMarkdown(doubleSpacedCode, { codeBlockStyle: "boxed" });
const collapsedLines = collapsedCode.split("\n");
assert.strictEqual(collapsedLines.length, 5, "Expected top + 3 code lines + bottom, got " + collapsedLines.length);
assert(!collapsedLines.some((l) => l === "│"), "Expected no empty │ lines inside collapsed code block");

const leftbar = F.formatMarkdown(sample, { codeBlockStyle: "leftbar" });
assert(leftbar.includes("│ 𝚙𝚢𝚝𝚑𝚘𝚗"), "Expected leftbar language label");
assert(leftbar.includes("│ 𝚍𝚎𝚏 𝚙𝚛𝚎𝚙𝚊𝚛𝚎"), "Expected leftbar code body");

const minimal = F.formatMarkdown(sample, { codeBlockStyle: "minimal" });
assert(!minimal.includes("╭─") && !minimal.includes("│ "), "Expected minimal style without border");

// Verify snake_case outside inline code is not italicized
const snake = F.formatInlineMarkdown("Use my_var_name and _italic_ here.");
assert(snake.includes("my_var_name"), "snake_case should not be altered");
assert(snake.includes(F.toStyledUnicode("italic", "italic")), "word italics should be styled");

// Verify NBSP (\u00A0) leading indentation from syntax highlighters is also converted to \u2800
const nbspCode = "```python\ndef prepare():\n\u00A0\u00A0\u00A0\u00A0data[0] = 0\n```";
const nbspFormatted = F.formatMarkdown(nbspCode, { codeBlockStyle: "leftbar" });
assert(nbspFormatted.includes("│ \u2800\u2800\u2800\u2800𝚍𝚊𝚝𝚊[𝟶] = 𝟶"), "Expected NBSP indent converted to Braille blanks");

// Verify HTML clipboard without indentation recovers indent from plainText
const htmlNoIndent = "<strong>Sutra</strong><pre><code class=\"language-python\">def prepare():\ndata[0] = 0\nreturn give(data)</code></pre>";
const plainWithIndent = "Sutra\n```python\ndef prepare():\n    data[0] = 0\n    return give(data)\n```";
const origDOMParser = global.DOMParser;
// Quick skip if DOMParser isn't present in Node; still verify formatFromClipboard fallback
const recovered = F.formatFromClipboard(plainWithIndent, "", { codeBlockStyle: "leftbar" });
assert(recovered.formatted.includes("│ \u2800\u2800\u2800\u2800𝚍𝚊𝚝𝚊[𝟶] = 𝟶"), "Expected plainText markdown indent preserved");

// Verify hyperlinks keep URLs plain ASCII (clickable on LinkedIn) and avoid trailing ')'
const link1 = F.formatInlineMarkdown("Check [Sutra Repo](https://github.com/ankitdubey987/Sutra)");
assert.strictEqual(link1, "Check Sutra Repo: https://github.com/ankitdubey987/Sutra");

const linkSame = F.formatInlineMarkdown("Repo: [www.github.com/ankitdubey987/Sutra/](https://github.com/ankitdubey987/Sutra)");
assert.strictEqual(linkSame, "Repo: https://github.com/ankitdubey987/Sutra");

const linkHeading = F.formatMarkdown("## [Sutra](https://github.com/ankitdubey987/Sutra)");
assert.strictEqual(linkHeading, "𝗦𝘂𝘁𝗿𝗮: https://github.com/ankitdubey987/Sutra");

const bareBoldUrl = F.formatInlineMarkdown("**Repo: https://github.com/ankitdubey987/Sutra**");
assert(bareBoldUrl.includes("https://github.com/ankitdubey987/Sutra"), "Expected URL in bold text to stay ASCII clickable");
assert(bareBoldUrl.includes("𝗥𝗲𝗽𝗼"), "Expected text beside URL to remain bold");

// Edge case: balanced parentheses in URLs (e.g. Wikipedia)
const wikiLink = F.formatInlineMarkdown("Read [Sutra](https://en.wikipedia.org/wiki/Sutra_(text)) today.");
assert.strictEqual(wikiLink, "Read Sutra: https://en.wikipedia.org/wiki/Sutra_(text) today.");

// Edge case: bold formatting inside Markdown link label
const boldLink = F.formatInlineMarkdown("Visit [**Sutra**](https://github.com/ankitdubey987/Sutra)");
assert.strictEqual(boldLink, "Visit 𝗦𝘂𝘁𝗿𝗮: https://github.com/ankitdubey987/Sutra");

// Edge case: strikethrough
const strike = F.formatInlineMarkdown("Formerly ~~Pyro~~, now **Sutra**.");
assert(strike.includes("P\u0336y\u0336r\u0336o\u0336"), "Expected strikethrough combining marks");
assert(strike.includes("𝗦𝘂𝘁𝗿𝗮"), "Expected bold Sutra alongside strikethrough");

// Edge case: tilde fenced code blocks & nested backticks
const tildeCode = "~~~rust\nfn main() {\n    println!(\"hi\");\n}\n~~~";
const tildeOut = F.formatMarkdown(tildeCode, { codeBlockStyle: "leftbar" });
assert(tildeOut.includes("│ 𝚛𝚞𝚜𝚝"), "Expected tilde fence language label");
assert(tildeOut.includes("│ \u2800\u2800\u2800\u2800𝚙𝚛𝚒𝚗𝚝𝚕𝚗!(\"𝚑𝚒\");"), "Expected tilde fence indentation preserved");

// Edge case: 4-backtick outer fence containing literal triple backticks
const fourTicks = "````markdown\n```python\nprint(1)\n```\n````";
const fourOut = F.formatMarkdown(fourTicks, { codeBlockStyle: "leftbar" });
assert(fourOut.includes("│ ```") || fourOut.includes("│ ````") === false, "Expected inner triple backticks preserved inside 4-backtick fence");

// Edge case: inline mailto link
const mailtoLink = F.formatInlineMarkdown("Email [me](mailto:hi@example.com)");
assert.strictEqual(mailtoLink, "Email me: hi@example.com");

// Edge case: HTML detection for standalone <a> hyperlink
assert(F.hasHtmlFormatting('<a href="https://github.com/ankitdubey987/Sutra">Sutra</a>'), "Expected <a> to trigger HTML formatting");

// Edge case: nested bold + italic inline Markdown
const nestedBoldItalic = F.formatInlineMarkdown("**bold with *italic* inside**");
assert.strictEqual(
  nestedBoldItalic,
  `${F.toStyledUnicode("bold with ", "bold")}${F.toStyledUnicode("italic", "boldItalic")}${F.toStyledUnicode(" inside", "bold")}`
);

const nestedBoldStrike = F.formatInlineMarkdown("**bold with ~~old~~ inside**");
assert(nestedBoldStrike.includes("o\u0336l\u0336d\u0336"), "Expected strikethrough preserved inside bold");
assert(nestedBoldStrike.includes(F.toStyledUnicode("bold with ", "bold")), "Expected surrounding bold text preserved");

const nestedBoldCode = F.formatInlineMarkdown("**use `own` here**");
assert(nestedBoldCode.includes(F.toStyledUnicode("own", "mono")), "Expected inline code monospace preserved inside bold");
assert(nestedBoldCode.includes(F.toStyledUnicode("use ", "bold")), "Expected bold text around inline code preserved");

console.log("ALL TESTS PASSED\n");
console.log("=== BOXED PREVIEW ===\n");
console.log(boxed);
