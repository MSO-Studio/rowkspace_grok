/* global XViewerCore, XViewerTabs */
importScripts("lib/core.js", "lib/tabs.js");

const VIEWER_PATH = "viewer.html";
const KEEPALIVE_MS = 15000;

chrome.action.onClicked.addListener(() => {
  openOrFocusViewer().catch((error) => {
    console.error("viewer open failed", error);
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== "object") return undefined;

  if (message.type === "FETCH_POSTS") {
    withKeepalive(() => XViewerTabs.fetchPosts(message))
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          ok: false,
          error: "fetch_failed",
          message:
            "投稿の取得中にエラーが発生しました: " +
            (error && error.message ? error.message : String(error)),
        });
      });
    return true;
  }

  if (message.type === "LIKE_POST") {
    withKeepalive(() => XViewerTabs.likePost(message))
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          ok: false,
          error: "like_failed",
          message:
            "いいねに失敗しました: " +
            (error && error.message ? error.message : String(error)),
        });
      });
    return true;
  }

  if (message.type === "OPEN_VIEWER") {
    openOrFocusViewer()
      .then(() => sendResponse({ ok: true }))
      .catch((error) =>
        sendResponse({ ok: false, message: String(error && error.message) })
      );
    return true;
  }

  return undefined;
});

async function openOrFocusViewer() {
  const url = chrome.runtime.getURL(VIEWER_PATH);
  const existing = await chrome.tabs.query({ url });
  if (existing.length > 0) {
    const tab = existing[0];
    await chrome.tabs.update(tab.id, { active: true });
    if (tab.windowId != null) {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
    return tab;
  }
  return chrome.tabs.create({ url, active: true });
}

async function withKeepalive(task) {
  const timer = setInterval(() => {
    chrome.runtime.getPlatformInfo(() => {});
  }, KEEPALIVE_MS);
  try {
    return await task();
  } finally {
    clearInterval(timer);
  }
}
