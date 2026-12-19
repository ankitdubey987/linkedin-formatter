# LinkedIn Markdown Formatter (Chrome Extension)

A lightweight **Manifest V3** Chrome extension that turns Markdown and rich-text clipboard pastes (e.g., from Antigravity, Notion, Docs, or VS Code) into **LinkedIn-ready Unicode text** — preserving bold, italic, bullets, links, inline code, and framed code blocks.

## What it does

- **Auto-formats on paste** inside any LinkedIn composer (`linkedin.com`) with a one-click on/off toggle
- **Handles both raw Markdown and rich HTML** copied from rendered Markdown views
- **Converts inline styles to actual Unicode text** (survives LinkedIn stripping HTML/Markdown):
  - `**bold**` / `<strong>` → `𝗯𝗼𝗹𝗱`
  - `*italic*` / `<em>` → `𝘪𝘵𝘢𝘭𝘪𝘤`
  - `` `inline code` `` / `<code>` → `𝚌𝚘𝚍𝚎`
  - `- item` / `<ul><li>` → `• item`
  - `# Heading` → Bold heading
  - `[label](https://...)` → `label (https://...)`
  - Collapses triple blank lines into clean spacing
- **Preserves code blocks** with monospace Unicode, non-breaking indentation (so LinkedIn doesn't collapse spaces), and three selectable styles:
  - **Boxed card** (`╭─ python ───` / `│` / `╰──────────`)
  - **Left bar** (`│`)
  - **Minimal monospace**
- **Built-in popup converter** to preview any Markdown or rich text and copy it with one click

## Install in Chrome (1 minute)

1. Open `chrome://extensions`
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked**
4. Select this folder: `/Users/admin/Documents/Projects/linkedin-formatter`
5. Reload your LinkedIn tab and paste into the post dialog

## Local test

```sh
node test_formatter.js
```

## Files

- `manifest.json` — Chrome MV3 configuration
- `formatter.js` — Shared Markdown/HTML → LinkedIn Unicode converter
- `content.js` — Paste listener for `linkedin.com` with subtle toast feedback
- `popup.html`, `popup.css`, `popup.js` — Settings and live converter UI
- `icons/` — Extension icons (`16`, `48`, `128`)
- `test_formatter.js` — Automated checks using the Sutra post example
