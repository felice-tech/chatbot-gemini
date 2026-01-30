(function () {
  const form = document.getElementById("chat-form");
  const input = document.getElementById("user-input");
  const chatBox = document.getElementById("chat-box");
  const submitBtn = form.querySelector('button[type="submit"]');

  const REQUEST_TIMEOUT = 30000;

  // local conversation history
  const conversation = [];

  // Styles have been moved to public/style.css

  function scrollChatToBottom() {
    chatBox.scrollTop = chatBox.scrollHeight;
  }

  function createMessageEl({ role, text, temporary = false, error = false }) {
    const wrapper = document.createElement("div");
    wrapper.className = "message " + (role === "user" ? "user" : "model");
    if (temporary) wrapper.setAttribute("data-temporary", "true");
    if (error) wrapper.setAttribute("data-error", "true");

    const content = document.createElement("div");
    content.className = "message-content";
    content.textContent = text;

    wrapper.appendChild(content);
    chatBox.appendChild(wrapper);
    scrollChatToBottom();
    return wrapper;
  }

  function setControlsDisabled(disabled = true) {
    input.disabled = disabled;
    submitBtn.disabled = disabled;
  }

  function resultToString(res) {
    if (res == null) return "";
    if (typeof res === "string") return res;
    try {
      return JSON.stringify(res);
    } catch {
      return String(res);
    }
  }

  function createTimedAbort(ms) {
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), ms);
    return { controller, cancel: () => clearTimeout(id) };
  }

  async function sendConversation(conv, signal) {
    const res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversation: conv }),
      signal,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      const msg = text || `Server responded with status ${res.status}`;
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return res.json().catch(() => ({}));
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const raw = input.value || "";
    const text = raw.trim();
    if (!text) return;

    const userMsg = { role: "user", text };
    conversation.push(userMsg);
    createMessageEl(userMsg);

    input.value = "";
    input.focus();

    const thinkingEl = createMessageEl({
      role: "model",
      text: "Thinking...",
      temporary: true,
    });
    setControlsDisabled(true);

    const { controller, cancel } = createTimedAbort(REQUEST_TIMEOUT);
    try {
      const data = await sendConversation(conversation, controller.signal);
      const rawResult = data && ("result" in data ? data.result : null);
      const resultText = resultToString(rawResult).trim();

      if (!resultText) {
        thinkingEl.querySelector(".message-content").textContent =
          "Sorry, no response received.";
        thinkingEl.setAttribute("data-temporary", "false");
        thinkingEl.setAttribute("data-error", "true");
      } else {
        thinkingEl.querySelector(".message-content").textContent = resultText;
        thinkingEl.setAttribute("data-temporary", "false");
        conversation.push({ role: "model", text: resultText });
      }
    } catch (err) {
      const isAbort =
        err.name === "AbortError" ||
        String(err.message).toLowerCase().includes("aborted");
      const display = isAbort
        ? "Request timed out. Failed to get response from server."
        : "Failed to get response from server.";
      thinkingEl.querySelector(".message-content").textContent = display;
      thinkingEl.setAttribute("data-temporary", "false");
      thinkingEl.setAttribute("data-error", "true");
      console.error("Chat request error:", err);
    } finally {
      cancel();
      setControlsDisabled(false);
      input.focus();
      scrollChatToBottom();
    }
  });

  // focus for UX
  input.focus();

  // expose conversation for debugging on localhost
  if (window.location.hostname === "localhost")
    window.__chatConversation = conversation;
})();
