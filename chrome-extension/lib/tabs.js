(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.XViewerTabs = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const FETCH_TIMEOUT_MS = 180000;
  const LIKE_TIMEOUT_MS = 60000;
  const TAB_LOAD_TIMEOUT_MS = 60000;
  const TIMELINE_TIMEOUT_MS = 45000;
  const CONTENT_READY_TIMEOUT_MS = 20000;

  function core() {
    return globalThis.XViewerCore;
  }

  async function fetchPosts(message) {
    const XViewerCore = core();
    const query = String((message && message.query) || "").trim();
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
      const result = await sendTabMessage(
        tabId,
        {
          type: "EXTRACT_POSTS",
          scrollCount,
          timeoutMs: TIMELINE_TIMEOUT_MS,
        },
        FETCH_TIMEOUT_MS
      );

      const after = await chrome.tabs.get(tabId).catch(() => null);
      if (
        (after && XViewerCore.isLoginUrl(after.url)) ||
        (result && result.error === "not_signed_in")
      ) {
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
      await closeTab(tabId);
    }
  }

  async function likePost(message) {
    const XViewerCore = core();
    const postId = String((message && message.postId) || "").replace(/\D/g, "");
    const url = String((message && message.url) || "").trim();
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
        return notSignedInLikeResult();
      }

      await ensureContentScript(tabId);
      const result = await sendTabMessage(
        tabId,
        {
          type: "PERFORM_LIKE",
          postId,
          url,
          timeoutMs: TIMELINE_TIMEOUT_MS,
        },
        LIKE_TIMEOUT_MS
      );

      const after = await chrome.tabs.get(tabId).catch(() => null);
      if (
        (after && XViewerCore.isLoginUrl(after.url)) ||
        (result && result.error === "not_signed_in")
      ) {
        return notSignedInLikeResult();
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
      await closeTab(tabId);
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

  function notSignedInLikeResult() {
    return {
      ok: false,
      error: "not_signed_in",
      message:
        "Xにログインしていません。Chromeで https://x.com にログインしてから、もう一度いいねしてください。",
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
    const readyAfterInject = await pingContentScript(tabId, 8000);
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

  async function closeTab(tabId) {
    if (tabId == null) return;
    try {
      await chrome.tabs.remove(tabId);
    } catch (_error) {
      // Tab may already be closed.
    }
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  return {
    FETCH_TIMEOUT_MS,
    LIKE_TIMEOUT_MS,
    TAB_LOAD_TIMEOUT_MS,
    TIMELINE_TIMEOUT_MS,
    fetchPosts,
    likePost,
  };
});
