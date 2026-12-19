/* global chrome, LinkedInFormatter */
(function () {
  "use strict";

  const F = globalThis.LinkedInFormatter;
  if (!F) return;

  let settings = Object.assign({}, F.DEFAULT_SETTINGS);

  function loadSettings() {
    if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.sync) {
      chrome.storage.sync.get(F.DEFAULT_SETTINGS, (stored) => {
        settings = Object.assign({}, F.DEFAULT_SETTINGS, stored);
      });
    }
  }

  loadSettings();

  if (typeof chrome !== "undefined" && chrome.storage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "sync") return;
      for (const [key, change] of Object.entries(changes)) {
        settings[key] = change.newValue;
      }
    });
  }

  function findEditableTarget(node) {
    let el = node && node.nodeType === 1 ? node : node && node.parentElement;
    while (el) {
      if (el.isContentEditable) return el;
      const tag = el.tagName ? el.tagName.toLowerCase() : "";
      if (tag === "textarea") return el;
      el = el.parentElement;
    }
    return null;
  }

  function showToast(message) {
    const existing = document.getElementById("li-md-fmt-toast");
    if (existing) existing.remove();

    const toast = document.createElement("div");
    toast.id = "li-md-fmt-toast";
    toast.textContent = message;
    Object.assign(toast.style, {
      position: "fixed",
      bottom: "24px",
      right: "24px",
      zIndex: "2147483647",
      background: "#0a66c2",
      color: "#ffffff",
      padding: "10px 16px",
      borderRadius: "10px",
      fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
      fontSize: "13px",
      fontWeight: "600",
      boxShadow: "0 10px 28px rgba(0, 0, 0, 0.28)",
      opacity: "0",
      transform: "translateY(8px)",
      transition: "opacity 160ms ease, transform 160ms ease",
      pointerEvents: "none",
    });

    document.body.appendChild(toast);
    requestAnimationFrame(() => {
      toast.style.opacity = "1";
      toast.style.transform = "translateY(0)";
    });

    setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(8px)";
      setTimeout(() => toast.remove(), 220);
    }, 2100);
  }

  function insertPlainText(target, text) {
    if (target.tagName && target.tagName.toLowerCase() === "textarea") {
      const start = target.selectionStart ?? target.value.length;
      const end = target.selectionEnd ?? target.value.length;
      target.setRangeText(text, start, end, "end");
      target.dispatchEvent(new Event("input", { bubbles: true }));
      return;
    }

    target.focus();
    const ok = document.execCommand && document.execCommand("insertText", false, text);
    if (ok) return;

    // Fallback for editors where execCommand returns false
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    range.deleteContents();
    const node = document.createTextNode(text);
    range.insertNode(node);
    range.setStartAfter(node);
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
    target.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
  }

  document.addEventListener(
    "paste",
    (event) => {
      if (!settings.enabled) return;
      if (!event.clipboardData) return;

      const editable = findEditableTarget(event.target);
      if (!editable) return;

      const plain = event.clipboardData.getData("text/plain") || "";
      const html = event.clipboardData.getData("text/html") || "";
      const result = F.formatFromClipboard(plain, html, settings);

      if (!result || result.formatted === plain) return;

      event.preventDefault();
      event.stopPropagation();

      insertPlainText(editable, result.formatted);
      const label =
        result.source === "html"
          ? "Formatted rich text for LinkedIn"
          : result.source === "markdown"
            ? "Formatted Markdown for LinkedIn"
            : "Cleaned spacing for LinkedIn";
      showToast(label);
    },
    true
  );
})();
