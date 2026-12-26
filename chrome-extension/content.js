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

    if (message.type === "PERFORM_LIKE") {
      performLike(message)
        .then(sendResponse)
        .catch((error) => {
          sendResponse({
            ok: false,
            error: "like_failed",
            message: error && error.message ? error.message : String(error),
          });
        });
      return true;
    }

    return undefined;
  });

  async function extractPosts(message) {
    const timeoutMs = Number(message.timeoutMs) || 45000;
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

    await sleep(700);

    const collected = new Map();
    collectInto(collected);

    let emptyStreak = 0;
    for (let i = 0; i < scrollCount; i++) {
      const beforeCount = collected.size;
      instantScroll();
      await waitForNewContent(collected);
      if (collected.size > beforeCount) emptyStreak = 0;
      else emptyStreak += 1;
      if (emptyStreak >= 2) break;
    }

    collectInto(collected);

    return {
      ok: true,
      posts: Array.from(collected.values()),
      href: location.href,
    };
  }

  async function performLike(message) {
    const timeoutMs = Number(message.timeoutMs) || 20000;
    const postId = String(message.postId || "").replace(/\D/g, "");
    const waited = await waitForTimeline(timeoutMs);
    if (!waited.ok) {
      return {
        ok: false,
        error: waited.reason,
        message:
          waited.reason === "not_signed_in"
            ? "Xにログインしていません。"
            : "対象の投稿を検出できませんでした。",
      };
    }

    const article = findTweetArticle(postId);
    if (!article) {
      return {
        ok: false,
        error: "tweet_not_found",
        message: "対象の投稿が見つかりませんでした。",
      };
    }

    if (article.querySelector('[data-testid="unlike"]')) {
      return { ok: true, liked: true, alreadyLiked: true };
    }

    const likeBtn = article.querySelector('[data-testid="like"]');
    if (!likeBtn) {
      return {
        ok: false,
        error: "like_button_missing",
        message: "いいねボタンが見つかりませんでした。",
      };
    }

    likeBtn.click();
    const confirmed = await waitForUnlike(article, 4500);
    if (!confirmed) {
      return {
        ok: false,
        error: "like_not_confirmed",
        message: "いいねの反映を確認できませんでした。",
      };
    }
    return { ok: true, liked: true, alreadyLiked: false };
  }

  function findTweetArticle(postId) {
    const articles = Array.from(
      document.querySelectorAll('article[data-testid="tweet"]')
    );
    for (const article of articles) {
      if (XViewerCore.articleHasPostId(article, postId)) return article;
    }
    return articles[0] || null;
  }

  async function waitForUnlike(article, timeoutMs) {
    const started = Date.now();
    while (Date.now() - started < timeoutMs) {
      if (article.querySelector('[data-testid="unlike"]')) return true;
      await sleep(200);
    }
    return Boolean(article.querySelector('[data-testid="unlike"]'));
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
      if (!post || !post.url) continue;
      if (map.has(post.url)) {
        map.set(post.url, XViewerCore.mergePost(map.get(post.url), post));
      } else {
        map.set(post.url, post);
      }
    }
  }

  function instantScroll() {
    const distance = Math.max(900, Math.floor(window.innerHeight * 1.35));
    window.scrollBy(0, distance);
    const root = document.scrollingElement || document.documentElement;
    if (root && root.scrollTop + window.innerHeight >= root.scrollHeight - 8) {
      window.scrollTo(0, root.scrollHeight);
    }
  }

  async function waitForNewContent(collected) {
    const started = Date.now();
    const beforeSize = collected.size;
    const startHeight = document.documentElement
      ? document.documentElement.scrollHeight
      : 0;
    while (Date.now() - started < 2600) {
      collectInto(collected);
      const height = document.documentElement
        ? document.documentElement.scrollHeight
        : 0;
      if (height > startHeight) {
        collectInto(collected);
      }
      if (collected.size > beforeSize) {
        await sleep(450);
        collectInto(collected);
        return;
      }
      await sleep(250);
    }
    collectInto(collected);
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
})();
