/* global chrome, LinkedInFormatter */
(function () {
  "use strict";

  const F = globalThis.LinkedInFormatter;
  const enabledEl = document.getElementById("enabled");
  const codeBlockStyleEl = document.getElementById("codeBlockStyle");
  const inlineCodeStyleEl = document.getElementById("inlineCodeStyle");
  const showCodeLanguageEl = document.getElementById("showCodeLanguage");
  const inputEl = document.getElementById("input");
  const outputEl = document.getElementById("output");
  const copyBtn = document.getElementById("copyBtn");
  const clearBtn = document.getElementById("clearBtn");
  const statusEl = document.getElementById("status");

  let settings = Object.assign({}, F.DEFAULT_SETTINGS);

  function updatePreview() {
    const raw = inputEl.value;
    if (!raw.trim()) {
      outputEl.value = "";
      return;
    }
    outputEl.value = F.formatMarkdown(raw, settings);
  }

  function applySettingsToUI() {
    enabledEl.checked = Boolean(settings.enabled);
    codeBlockStyleEl.value = settings.codeBlockStyle;
    inlineCodeStyleEl.value = settings.inlineCodeStyle;
    showCodeLanguageEl.checked = Boolean(settings.showCodeLanguage);
    updatePreview();
  }

  function saveSettings() {
    settings = {
      enabled: enabledEl.checked,
      codeBlockStyle: codeBlockStyleEl.value,
      inlineCodeStyle: inlineCodeStyleEl.value,
      showCodeLanguage: showCodeLanguageEl.checked,
      preserveIndentation: true,
    };
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.sync) {
      chrome.storage.sync.set(settings);
    }
    updatePreview();
  }

  function flashStatus(msg) {
    statusEl.textContent = msg;
    setTimeout(() => {
      if (statusEl.textContent === msg) statusEl.textContent = "";
    }, 1800);
  }

  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.sync) {
    chrome.storage.sync.get(F.DEFAULT_SETTINGS, (stored) => {
      settings = Object.assign({}, F.DEFAULT_SETTINGS, stored);
      applySettingsToUI();
    });
  } else {
    applySettingsToUI();
  }

  enabledEl.addEventListener("change", saveSettings);
  codeBlockStyleEl.addEventListener("change", saveSettings);
  inlineCodeStyleEl.addEventListener("change", saveSettings);
  showCodeLanguageEl.addEventListener("change", saveSettings);

  inputEl.addEventListener("input", updatePreview);

  // Also capture rich HTML if the user pastes directly into the popup converter box
  inputEl.addEventListener("paste", (event) => {
    if (!event.clipboardData) return;
    const html = event.clipboardData.getData("text/html") || "";
    const plain = event.clipboardData.getData("text/plain") || "";
    if (html && F.hasHtmlFormatting(html)) {
      const result = F.formatFromClipboard(plain, html, settings);
      if (result) {
        event.preventDefault();
        inputEl.value = result.markdown || plain;
        outputEl.value = result.formatted;
        flashStatus("Converted from rich text");
        return;
      }
    }
    if (plain) {
      setTimeout(updatePreview, 0);
    }
  });

  clearBtn.addEventListener("click", () => {
    inputEl.value = "";
    outputEl.value = "";
    statusEl.textContent = "";
  });

  copyBtn.addEventListener("click", async () => {
    const text = outputEl.value;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      flashStatus("Copied!");
    } catch {
      outputEl.select();
      document.execCommand("copy");
      flashStatus("Copied!");
    }
  });
})();
