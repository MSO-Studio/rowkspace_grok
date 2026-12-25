/* global XViewerCore */
(function () {
  "use strict";

  if (globalThis.__xViewerContentReady) return;
  globalThis.__xViewerContentReady = true;

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message !== "object") return undefined;

    if (message.type === "PING") {
      sendResponse({ ok: true, href: location.href });
      return false;
    }

    if (message.type === "EXTRACT_POSTS") {
      extractPosts(message)
        .then(sendResponse)
        .catch((error) => {
          sendResponse({
            ok: false,
            error: "extract_failed",
            message: error && error.message ? error.message : String(error),
            posts: [],
          });
        });
      return true;
    }

    return undefined;
  });

  async function extractPosts(message) {
    const timeoutMs = Number(message.timeoutMs) || 25000;
    const scrollCount = XViewerCore.clampScrollCount(message.scrollCount);
    const waited = await waitForTimeline(timeoutMs);
    if (!waited.ok) {
      return {
        ok: false,
        error: waited.reason,
        message:
          waited.reason === "not_signed_in"
            ? "Xにログインしていません。"
            : "Xの投稿一覧を検出できませんでした。",
        posts: [],
      };
    }

    const collected = new Map();
    collectInto(collected);

    for (let i = 0; i < scrollCount; i++) {
      await gentleScroll();
      collectInto(collected);
    }

    return {
      ok: true,
      posts: Array.from(collected.values()),
      href: location.href,
    };
  }

  async function waitForTimeline(timeoutMs) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      if (detectLoginWall()) {
        return { ok: false, reason: "not_signed_in" };
      }
      if (document.querySelector('article[data-testid="tweet"]')) {
        return { ok: true };
      }
      await sleep(350);
    }
    if (detectLoginWall()) {
      return { ok: false, reason: "not_signed_in" };
    }
    if (document.querySelector('article[data-testid="tweet"]')) {
      return { ok: true };
    }
    return { ok: false, reason: "timeout" };
  }

  function detectLoginWall() {
    if (XViewerCore.isLoginUrl(location.href)) return true;
    const tweets = document.querySelectorAll('article[data-testid="tweet"]');
    if (tweets.length > 0) return false;

    const loginButton =
      document.querySelector('[data-testid="loginButton"]') ||
      document.querySelector('a[href="/login"]') ||
      document.querySelector('a[href="/i/flow/login"]');
    const usernameField =
      document.querySelector('input[autocomplete="username"]') ||
      document.querySelector('input[name="text"]');
    const bodyText = (document.body && document.body.innerText) || "";
    const loginCopy =
      /Sign in to X|Log in to X|See what's happening|Email or username|Continue with phone|ログイン|電話番号、メールアドレス、またはユーザー名|アカウントを作成|いまどうしてる/.test(
        bodyText
      );

    if (loginButton || usernameField || loginCopy) return true;
    return false;
  }

  function collectInto(map) {
    const articles = document.querySelectorAll('article[data-testid="tweet"]');
    for (const article of articles) {
      const post = XViewerCore.parseTweetArticle(article);
      if (post && post.url && !map.has(post.url)) {
        map.set(post.url, post);
      }
    }
  }

  async function gentleScroll() {
    const distance = Math.max(480, Math.floor(window.innerHeight * 0.9));
    window.scrollBy({ top: distance, behavior: "smooth" });
    await sleep(1100);
    window.scrollBy({ top: Math.floor(distance * 0.15), behavior: "smooth" });
    await sleep(500);
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
})();
