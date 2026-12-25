/* global XViewerCore */
importScripts("lib/core.js");

const VIEWER_PATH = "viewer.html";
const FETCH_TIMEOUT_MS = 120000;
const LIKE_TIMEOUT_MS = 45000;
const TAB_LOAD_TIMEOUT_MS = 30000;
const CONTENT_READY_TIMEOUT_MS = 15000;

chrome.action.onClicked.addListener(() => {
  openOrFocusViewer().catch((error) => {
    console.error("viewer open failed", error);
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || typeof message !== "object") return undefined;

  if (message.type === "FETCH_POSTS") {
    fetchPosts(message)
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
    likePost(message)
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

async function fetchPosts(message) {
  const query = String(message.query || "").trim();
  if (!query) {
    return {
      ok: false,
      error: "empty_query",
      message: "検索クエリが空です。タブ編集でクエリを入力してください。",
    };
  }

  const searchMode = XViewerCore.normalizeSearchMode(message.searchMode);
  const scrollCount = XViewerCore.clampScrollCount(message.scrollCount);
  const searchUrl = XViewerCore.buildSearchUrl(query, searchMode);
  let tabId = null;

  try {
    const tab = await chrome.tabs.create({ url: searchUrl, active: false });
    tabId = tab.id;

    await waitForTabReady(tabId, TAB_LOAD_TIMEOUT_MS);
    await sleep(900);
    const loaded = await chrome.tabs.get(tabId);
    if (XViewerCore.isLoginUrl(loaded.url)) {
      return notSignedInResult();
    }

    await ensureContentScript(tabId);
    const result = await sendExtractMessage(tabId, {
      type: "EXTRACT_POSTS",
      scrollCount,
      timeoutMs: 25000,
    });

    const after = await chrome.tabs.get(tabId).catch(() => null);
    if ((after && XViewerCore.isLoginUrl(after.url)) || result.error === "not_signed_in") {
      return notSignedInResult();
    }

    if (!result || !result.ok) {
      const reason = (result && result.error) || "extract_failed";
      if (reason === "timeout") {
        return {
          ok: false,
          error: "timeout",
          message:
            "Xのタイムライン読み込みがタイムアウトしました。ログイン状態とネットワークを確認し、必要なら「X検索を直接開く」で結果を確認してください。",
        };
      }
      return {
        ok: false,
        error: reason,
        message:
          (result && result.message) ||
          "投稿を抽出できませんでした。Xの画面構成が変わっている可能性があります。",
      };
    }

    const posts = XViewerCore.dedupePosts(result.posts || []);
    return {
      ok: true,
      posts,
      fetchedAt: new Date().toISOString(),
      searchUrl,
      count: posts.length,
    };
  } catch (error) {
    const text = error && error.message ? error.message : String(error);
    if (/timeout/i.test(text)) {
      return {
        ok: false,
        error: "timeout",
        message:
          "バックグラウンド取得がタイムアウトしました。しばらくしてから再度お試しください。",
      };
    }
    return {
      ok: false,
      error: "fetch_failed",
      message: "投稿の取得に失敗しました: " + text,
    };
  } finally {
    if (tabId != null) {
      try {
        await chrome.tabs.remove(tabId);
      } catch (_error) {
        // Tab may already be closed.
      }
    }
  }
}

async function likePost(message) {
  const postId = String(message.postId || "").replace(/\D/g, "");
  const url = String(message.url || "").trim();
  if (!postId || !XViewerCore.isStatusUrl(url)) {
    return {
      ok: false,
      error: "invalid_url",
      message: "いいね対象の投稿URLが正しくありません。",
    };
  }

  let tabId = null;
  try {
    const tab = await chrome.tabs.create({ url, active: false });
    tabId = tab.id;
    await waitForTabReady(tabId, TAB_LOAD_TIMEOUT_MS);
    await sleep(700);
    const loaded = await chrome.tabs.get(tabId);
    if (XViewerCore.isLoginUrl(loaded.url)) {
      return {
        ok: false,
        error: "not_signed_in",
        message:
          "Xにログインしていません。Chromeで https://x.com にログインしてから、もう一度いいねしてください。",
      };
    }

    await ensureContentScript(tabId);
    const result = await sendTabMessage(
      tabId,
      {
        type: "PERFORM_LIKE",
        postId,
        url,
        timeoutMs: 20000,
      },
      LIKE_TIMEOUT_MS
    );

    const after = await chrome.tabs.get(tabId).catch(() => null);
    if ((after && XViewerCore.isLoginUrl(after.url)) || (result && result.error === "not_signed_in")) {
      return {
        ok: false,
        error: "not_signed_in",
        message:
          "Xにログインしていません。Chromeで https://x.com にログインしてから、もう一度いいねしてください。",
      };
    }

    if (!result || !result.ok) {
      return {
        ok: false,
        error: (result && result.error) || "like_failed",
        message:
          (result && result.message) ||
          "いいねを完了できませんでした。しばらくしてから再度お試しください。",
      };
    }

    return {
      ok: true,
      liked: true,
      alreadyLiked: Boolean(result.alreadyLiked),
    };
  } catch (error) {
    const text = error && error.message ? error.message : String(error);
    if (/timeout/i.test(text)) {
      return {
        ok: false,
        error: "timeout",
        message: "いいね操作がタイムアウトしました。しばらくしてから再度お試しください。",
      };
    }
    return {
      ok: false,
      error: "like_failed",
      message: "いいねに失敗しました: " + text,
    };
  } finally {
    if (tabId != null) {
      try {
        await chrome.tabs.remove(tabId);
      } catch (_error) {
        // Tab may already be closed.
      }
    }
  }
}

function notSignedInResult() {
  return {
    ok: false,
    error: "not_signed_in",
    message:
      "Xにログインしていません。Chromeで https://x.com にログインしてから、もう一度「最新を取得」を押してください。",
  };
}

function waitForTabReady(tabId, timeoutMs) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    let finished = false;

    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("timeout: tab load"));
    }, timeoutMs);

    function cleanup() {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      chrome.tabs.onUpdated.removeListener(onUpdated);
    }

    function onUpdated(updatedTabId, info) {
      if (updatedTabId !== tabId) return;
      if (info.status === "complete") {
        cleanup();
        resolve();
      }
    }

    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs
      .get(tabId)
      .then((tab) => {
        if (tab.status === "complete") {
          cleanup();
          resolve();
        } else if (Date.now() - started > timeoutMs) {
          cleanup();
          reject(new Error("timeout: tab load"));
        }
      })
      .catch((error) => {
        cleanup();
        reject(error);
      });
  });
}

async function ensureContentScript(tabId) {
  const ready = await pingContentScript(tabId, CONTENT_READY_TIMEOUT_MS);
  if (ready) return;
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["lib/core.js", "content.js"],
  });
  const readyAfterInject = await pingContentScript(tabId, 5000);
  if (!readyAfterInject) {
    throw new Error("content script did not respond");
  }
}

async function pingContentScript(tabId, timeoutMs) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const response = await chrome.tabs.sendMessage(tabId, { type: "PING" });
      if (response && response.ok) return true;
    } catch (_error) {
      // Content script may not be injected yet.
    }
    await sleep(250);
  }
  return false;
}

function sendExtractMessage(tabId, payload) {
  return sendTabMessage(tabId, payload, FETCH_TIMEOUT_MS);
}

function sendTabMessage(tabId, payload, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("timeout: tab message"));
    }, timeoutMs);

    chrome.tabs.sendMessage(tabId, payload, (response) => {
      clearTimeout(timer);
      const lastError = chrome.runtime.lastError;
      if (lastError) {
        reject(new Error(lastError.message));
        return;
      }
      resolve(response || { ok: false, error: "empty_response" });
    });
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
