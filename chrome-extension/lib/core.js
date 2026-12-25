(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  }
  root.XViewerCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STORAGE_VERSION = 1;

  const DEFAULT_TABS = [
    {
      id: "tab-net-voice",
      name: "ネット声優検索",
      description:
        "宅録・ネット・同人声優や音声編集の依頼・募集を最新順で拾います。DLsite / FANZA などの成人向け案件も対象に含めます。",
      query:
        "(#宅録声優 OR #ネット声優 OR #同人声優 OR #ボイスコ OR #音声編集依頼 OR #音声編集) -filter:retweets",
      searchMode: "live",
      boostKeywords: [
        "切り出し",
        "ボイスカット",
        "カット",
        "リネーム",
        "ファイリング",
        "依頼",
        "募集",
        "探して",
        "大変",
        "納品",
        "音声編集",
        "収録",
        "台本",
      ],
      excludeKeywords: [],
      scrollCount: 8,
    },
    {
      id: "tab-synth-sale",
      name: "ソフトシンセセール情報",
      description:
        "ソフトシンセや VST の期間限定セール・無料配布を拾います。kontaktina などの配布アカウントも対象です。",
      query:
        "(from:kontaktina) OR ((ソフトシンセ OR VST OR プラグイン OR 音源 OR シンセ) (無料 OR 無償配布 OR 無料配布 OR セール OR 期間限定 OR OFF)) -filter:retweets",
      searchMode: "live",
      boostKeywords: [
        "無料",
        "無償",
        "配布",
        "セール",
        "期間限定",
        "OFF",
        "割引",
        "VST",
        "プラグイン",
        "音源",
        "Kontakt",
        "シンセ",
      ],
      excludeKeywords: [],
      scrollCount: 8,
    },
  ];

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function defaultTabs() {
    return clone(DEFAULT_TABS);
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function makeId(prefix) {
    return (
      prefix +
      "-" +
      Date.now().toString(36) +
      "-" +
      Math.random().toString(36).slice(2, 8)
    );
  }

  function splitKeywords(value) {
    if (Array.isArray(value)) {
      return uniqueStrings(value.map((item) => String(item).trim()).filter(Boolean));
    }
    return uniqueStrings(
      String(value || "")
        .split(/[\n,、，]/)
        .map((item) => item.trim())
        .filter(Boolean)
    );
  }

  function uniqueStrings(list) {
    const seen = new Set();
    const out = [];
    for (const item of list) {
      const key = item.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
    }
    return out;
  }

  function clampScrollCount(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return 8;
    return Math.max(0, Math.min(25, Math.round(n)));
  }

  function normalizeSearchMode(mode) {
    return mode === "top" ? "top" : "live";
  }

  function normalizeHandle(input) {
    let raw = String(input || "").trim();
    if (!raw) return "";
    raw = raw.replace(/^https?:\/\/(www\.)?(x|twitter)\.com\//i, "");
    raw = raw.split(/[/?#]/)[0];
    raw = raw.replace(/^@+/, "");
    raw = raw.replace(/[^A-Za-z0-9_]/g, "");
    if (!raw) return "";
    return "@" + raw.toLowerCase();
  }

  function handleSlug(handle) {
    return normalizeHandle(handle).replace(/^@/, "");
  }

  function parseStatusHref(href) {
    const raw = String(href || "").trim();
    if (!raw) return null;
    const match = raw.match(
      /(?:https?:\/\/(?:www\.)?(?:x|twitter)\.com)?\/([A-Za-z0-9_]+)\/status\/(\d+)/i
    );
    if (!match) return null;
    const handle = normalizeHandle(match[1]);
    const id = match[2];
    if (!handle || !id) return null;
    return { handle, id, url: canonicalPostUrl(handle, id) };
  }

  function canonicalPostUrl(handle, id) {
    const slug = handleSlug(handle);
    const postId = String(id || "").replace(/\D/g, "");
    if (!slug || !postId) return "";
    return "https://x.com/" + slug + "/status/" + postId;
  }

  function parseCount(value) {
    if (typeof value === "number" && Number.isFinite(value)) {
      return Math.max(0, Math.round(value));
    }
    const text = String(value || "")
      .replace(/,/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!text) return 0;
    const jp = text.match(/(\d+(?:\.\d+)?)\s*([万億])/);
    if (jp) {
      const base = Number(jp[1]);
      const mul = jp[2] === "億" ? 100000000 : 10000;
      return Math.max(0, Math.round(base * mul));
    }
    const western = text.match(/(\d+(?:\.\d+)?)\s*([KMB])\b/i);
    if (western) {
      const base = Number(western[1]);
      const unit = western[2].toUpperCase();
      const mul = unit === "B" ? 1e9 : unit === "M" ? 1e6 : 1e3;
      return Math.max(0, Math.round(base * mul));
    }
    const plain = text.match(/(\d+(?:\.\d+)?)/);
    if (!plain) return 0;
    return Math.max(0, Math.round(Number(plain[1])));
  }

  function toIsoTimestamp(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    const ms = Date.parse(raw);
    if (!Number.isFinite(ms)) return "";
    return new Date(ms).toISOString();
  }

  function decodeCssUrls(value) {
    const text = String(value || "");
    const urls = [];
    const re = /url\(\s*(['"]?)(.*?)\1\s*\)/gi;
    let match;
    while ((match = re.exec(text))) {
      const url = String(match[2] || "").trim();
      if (url) urls.push(url);
    }
    return urls;
  }

  function urlsFromSrcset(srcset) {
    return String(srcset || "")
      .split(",")
      .map((part) => part.trim().split(/\s+/)[0])
      .filter(Boolean);
  }

  function computedBackgroundImage(el) {
    if (!el) return "";
    try {
      const view =
        (el.ownerDocument && el.ownerDocument.defaultView) ||
        (typeof window !== "undefined" ? window : null);
      const getter =
        (view && typeof view.getComputedStyle === "function" && view.getComputedStyle) ||
        (typeof getComputedStyle === "function" ? getComputedStyle : null);
      if (!getter) return "";
      const style = getter.call(view || null, el);
      return (style && style.backgroundImage) || "";
    } catch (_error) {
      return "";
    }
  }

  function collectImageUrlsFromElement(el) {
    if (!el) return [];
    const urls = [];
    if (typeof el.getAttribute === "function") {
      urls.push(el.getAttribute("src"));
      urls.push.apply(urls, urlsFromSrcset(el.getAttribute("srcset")));
      urls.push.apply(urls, decodeCssUrls(el.getAttribute("style")));
    }
    urls.push(el.currentSrc, el.src);
    if (el.style && el.style.backgroundImage) {
      urls.push.apply(urls, decodeCssUrls(el.style.backgroundImage));
    }
    urls.push.apply(urls, decodeCssUrls(computedBackgroundImage(el)));
    return urls
      .map((url) => String(url || "").trim())
      .filter((url) => url && !/^data:/i.test(url));
  }

  function collectImageUrlsFromTree(root) {
    const urls = collectImageUrlsFromElement(root);
    if (root && typeof root.querySelectorAll === "function") {
      const nodes = Array.from(root.querySelectorAll("img, div, span, a, video") || []);
      for (const node of nodes) {
        urls.push.apply(urls, collectImageUrlsFromElement(node));
      }
    }
    return urls;
  }

  function firstMatchingUrl(urls, predicate) {
    for (const url of urls || []) {
      if (/^https:\/\//i.test(url) && (!predicate || predicate(url))) return url;
    }
    return "";
  }

  function imgSrc(img) {
    return firstMatchingUrl(collectImageUrlsFromElement(img)) ||
      String(
        (img && typeof img.getAttribute === "function" && img.getAttribute("src")) ||
          (img && (img.currentSrc || img.src)) ||
          ""
      ).trim();
  }

  function isAvatarUrl(url) {
    const value = String(url || "");
    return (
      /pbs\.twimg\.com\/profile_images/i.test(value) ||
      /abs\.twimg\.com\/sticky\/default_profile_images/i.test(value)
    );
  }

  function isMediaImageUrl(url) {
    const value = String(url || "");
    return (
      /pbs\.twimg\.com\/media\//i.test(value) ||
      /pbs\.twimg\.com\/card_img\//i.test(value)
    );
  }

  function isVideoThumbUrl(url) {
    return /pbs\.twimg\.com\/(?:ext_tw_video_thumb|amplify_video_thumb|tweet_video_thumb)\//i.test(
      String(url || "")
    );
  }

  function isEmojiOrSvgUrl(url) {
    const value = String(url || "");
    return (
      /\.svg(\?|$)/i.test(value) ||
      /emoji/i.test(value) ||
      /abs-0\.twimg\.com\/emoji/i.test(value)
    );
  }

  function isInsideQuotedTweet(el, article) {
    if (!el || typeof el.closest !== "function") return false;
    const quote = el.closest('[data-testid="quoteTweet"]');
    return Boolean(quote && quote !== article);
  }

  function mediaDedupeKey(url) {
    return String(url || "")
      .trim()
      .replace(/([?&])name=[^&]*/i, "$1")
      .replace(/[?&]$/, "");
  }

  function playableVideoUrl(url) {
    const raw = String(url || "").trim();
    if (!raw || /^blob:/i.test(raw)) return "";
    if (!/^https:\/\//i.test(raw)) return "";
    return raw;
  }

  function extractAvatarUrl(article) {
    if (!article || typeof article.querySelector !== "function") return "";
    const avatarRoot = article.querySelector('[data-testid="Tweet-User-Avatar"]');
    const fromRoot = firstMatchingUrl(collectImageUrlsFromTree(avatarRoot), isAvatarUrl);
    if (fromRoot) return fromRoot;

    const fallbackNodes = [];
    if (typeof article.querySelectorAll === "function") {
      fallbackNodes.push.apply(
        fallbackNodes,
        Array.from(
          article.querySelectorAll(
            'img[src*="pbs.twimg.com/profile_images"], img[src*="default_profile_images"], [style*="pbs.twimg.com/profile_images"], [style*="default_profile_images"]'
          ) || []
        )
      );
    }
    for (const node of fallbackNodes) {
      if (isInsideQuotedTweet(node, article)) continue;
      const url = firstMatchingUrl(collectImageUrlsFromElement(node), isAvatarUrl);
      if (url) return url;
    }

    const anyAvatar = firstMatchingUrl(
      collectImageUrlsFromTree(article),
      isAvatarUrl
    );
    return anyAvatar;
  }

  function pushImageItem(items, seen, url, alt) {
    if (!url || isAvatarUrl(url) || isEmojiOrSvgUrl(url) || isVideoThumbUrl(url)) {
      return;
    }
    const key = mediaDedupeKey(url);
    if (seen.has(key) || seen.has(url)) return;
    seen.add(key);
    seen.add(url);
    items.push({
      type: "image",
      url,
      alt: String(alt || "").trim(),
    });
  }

  function extractImageMedia(article) {
    if (!article || typeof article.querySelectorAll !== "function") return [];
    const seen = new Set();
    const items = [];

    const photoRoots = Array.from(
      article.querySelectorAll('[data-testid="tweetPhoto"]') || []
    );
    for (const root of photoRoots) {
      if (isInsideQuotedTweet(root, article)) continue;
      const urls = collectImageUrlsFromTree(root).filter(
        (url) => isMediaImageUrl(url) || /^https:\/\//i.test(url)
      );
      const img =
        typeof root.querySelector === "function" ? root.querySelector("img") : null;
      const alt =
        (img && typeof img.getAttribute === "function" && img.getAttribute("alt")) ||
        (img && img.alt) ||
        "";
      for (const url of urls) {
        if (isMediaImageUrl(url) || (!isAvatarUrl(url) && !isVideoThumbUrl(url))) {
          pushImageItem(items, seen, url, alt);
        }
      }
    }

    const fallbackNodes = Array.from(
      article.querySelectorAll(
        'img[src*="pbs.twimg.com/media/"], [style*="pbs.twimg.com/media/"]'
      ) || []
    );
    for (const node of fallbackNodes) {
      if (isInsideQuotedTweet(node, article)) continue;
      const url = firstMatchingUrl(collectImageUrlsFromElement(node), isMediaImageUrl);
      const alt =
        (typeof node.getAttribute === "function" && node.getAttribute("alt")) ||
        node.alt ||
        "";
      pushImageItem(items, seen, url, alt);
    }

    const cardRoots = [];
    for (const selector of [
      '[data-testid="card.wrapper"]',
      '[data-testid="card.layoutLarge.media"]',
      '[data-testid="card.layoutSmall.media"]',
    ]) {
      cardRoots.push.apply(
        cardRoots,
        Array.from(article.querySelectorAll(selector) || [])
      );
    }
    for (const root of cardRoots) {
      if (isInsideQuotedTweet(root, article)) continue;
      const urls = collectImageUrlsFromTree(root).filter(isMediaImageUrl);
      for (const url of urls) pushImageItem(items, seen, url, "");
    }

    return items;
  }

  function videoSourceUrl(video) {
    if (!video) return "";
    const direct = playableVideoUrl(
      (typeof video.getAttribute === "function" &&
        (video.getAttribute("src") || video.getAttribute("currentSrc"))) ||
        video.currentSrc ||
        video.src ||
        ""
    );
    if (direct) return direct;
    if (typeof video.querySelector === "function") {
      const source = video.querySelector("source[src]");
      if (source) {
        return playableVideoUrl(
          source.getAttribute("src") || source.src || ""
        );
      }
    }
    if (typeof video.querySelectorAll === "function") {
      const sources = Array.from(video.querySelectorAll("source") || []);
      for (const source of sources) {
        const url = playableVideoUrl(
          (typeof source.getAttribute === "function" && source.getAttribute("src")) ||
            source.src ||
            ""
        );
        if (url) return url;
      }
    }
    return "";
  }

  function videoPosterUrl(container, video) {
    const poster =
      (video &&
        ((typeof video.getAttribute === "function" && video.getAttribute("poster")) ||
          video.poster)) ||
      "";
    if (poster) return String(poster).trim();
    const urls = collectImageUrlsFromTree(container).concat(
      collectImageUrlsFromElement(video)
    );
    const thumb = firstMatchingUrl(urls, isVideoThumbUrl);
    if (thumb) return thumb;
    const preview = firstMatchingUrl(
      urls,
      (url) => !isAvatarUrl(url) && !isEmojiOrSvgUrl(url)
    );
    return preview;
  }

  function isGifContainer(container, video) {
    const labels = [
      container && typeof container.getAttribute === "function"
        ? container.getAttribute("aria-label")
        : "",
      video && typeof video.getAttribute === "function"
        ? video.getAttribute("aria-label")
        : "",
      container && container.textContent,
    ]
      .join(" ")
      .toLowerCase();
    return /\bgif\b/.test(labels);
  }

  function extractVideoMedia(article) {
    if (!article || typeof article.querySelectorAll !== "function") return [];
    const containers = [];
    const seenContainers = new Set();
    for (const selector of [
      '[data-testid="videoPlayer"]',
      '[data-testid="videoComponent"]',
    ]) {
      for (const node of Array.from(article.querySelectorAll(selector) || [])) {
        if (seenContainers.has(node)) continue;
        seenContainers.add(node);
        containers.push(node);
      }
    }
    const videos = Array.from(article.querySelectorAll("video") || []);
    for (const video of videos) {
      const parent =
        (typeof video.closest === "function" &&
          (video.closest('[data-testid="videoPlayer"]') ||
            video.closest('[data-testid="videoComponent"]'))) ||
        video;
      if (seenContainers.has(parent)) continue;
      seenContainers.add(parent);
      containers.push(parent);
    }

    const items = [];
    const seen = new Set();
    for (const container of containers) {
      const video =
        container && typeof container.querySelector === "function"
          ? container.querySelector("video") ||
            (String(container.tagName || "").toUpperCase() === "VIDEO"
              ? container
              : null)
          : String(container && container.tagName || "").toUpperCase() === "VIDEO"
            ? container
            : null;
      const posterUrl = videoPosterUrl(container, video);
      const videoUrl = videoSourceUrl(video);
      const type = isGifContainer(container, video) ? "gif" : "video";
      const key = [type, posterUrl, videoUrl].join("|");
      if (seen.has(key)) continue;
      if (!posterUrl && !videoUrl && !video) continue;
      seen.add(key);
      items.push({ type, posterUrl, videoUrl });
    }
    return items;
  }

  function extractMedia(article) {
    return extractImageMedia(article).concat(extractVideoMedia(article));
  }

  function normalizeMediaItem(item) {
    if (!item || typeof item !== "object") return null;
    if (item.type === "image") {
      const url = String(item.url || "").trim();
      if (!url) return null;
      return { type: "image", url, alt: String(item.alt || "").trim() };
    }
    if (item.type === "video" || item.type === "gif") {
      return {
        type: item.type,
        posterUrl: String(item.posterUrl || "").trim(),
        videoUrl: playableVideoUrl(item.videoUrl),
      };
    }
    return null;
  }

  function normalizePost(post) {
    const src = post || {};
    const media = Array.isArray(src.media)
      ? src.media.map(normalizeMediaItem).filter(Boolean)
      : [];
    return Object.assign({}, src, {
      avatarUrl: String(src.avatarUrl || "").trim(),
      media,
      hasMedia: Boolean(src.hasMedia || media.length),
      authorName: stripAuthorTimeSuffix(src.authorName, src.displayTime),
    });
  }

  function mediaRichness(media) {
    return (media || []).reduce((score, item) => {
      if (!item) return score;
      if (item.type === "image" && item.url) return score + 2;
      if (item.type === "video" || item.type === "gif") {
        return score + (item.posterUrl ? 1 : 0) + (item.videoUrl ? 2 : 1);
      }
      return score;
    }, 0);
  }

  function mergePost(existing, incoming) {
    const current = normalizePost(existing || {});
    const next = normalizePost(incoming || {});
    const media =
      mediaRichness(next.media) > mediaRichness(current.media)
        ? next.media
        : current.media;
    return Object.assign({}, current, next, {
      avatarUrl: next.avatarUrl || current.avatarUrl,
      media,
      hasMedia: Boolean(current.hasMedia || next.hasMedia || media.length),
      text: next.text || current.text,
      authorName: next.authorName || current.authorName,
    });
  }

  function stripAuthorTimeSuffix(name, displayTime) {
    let text = String(name || "").replace(/\s+/g, " ").trim();
    const time = String(displayTime || "").trim();
    if (time) {
      const escaped = time.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      text = text.replace(new RegExp("\\s*[·・•]?\\s*" + escaped + "\\s*$"), "");
    }
    text = text
      .replace(/\s*[·・•]\s*\d+\s*(秒|分|時間|日|週間|か月|ヶ月|年)\s*$/u, "")
      .replace(/\s*[·・•]\s*\d+\s*[smhdwy]\s*$/i, "")
      .replace(/\s*[·・•]\s*$/u, "")
      .trim();
    return text;
  }

  function userNameTextWithoutTime(userName, displayTime) {
    if (!userName) return "";
    let text = String(userName.textContent || "");
    if (typeof userName.querySelectorAll === "function") {
      const times = Array.from(userName.querySelectorAll("time") || []);
      for (const timeEl of times) {
        const timeText = String(timeEl.textContent || "").trim();
        if (timeText) text = text.split(timeText).join(" ");
      }
    }
    if (displayTime) text = text.split(displayTime).join(" ");
    return text;
  }

  function extractAuthorName(userNameText, handle, displayTime) {
    const text = String(userNameText || "").replace(/\s+/g, " ").trim();
    if (!text) return handleSlug(handle);
    const withoutHandle = stripAuthorTimeSuffix(
      text
        .replace(new RegExp(handle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), "")
        .replace(/@\w+/g, "")
        .replace(/\s+/g, " ")
        .trim(),
      displayTime
    );
    return withoutHandle || handleSlug(handle);
  }

  function parseTweetSnapshot(snapshot) {
    const snap = snapshot || {};
    const hrefs = [snap.timeHref].concat(snap.statusHrefs || []).filter(Boolean);
    let parsed = null;
    for (const href of hrefs) {
      parsed = parseStatusHref(href);
      if (parsed) break;
    }
    if (!parsed) return null;
    const authorHandle = parsed.handle;
    return {
      id: parsed.id,
      url: parsed.url,
      authorName: extractAuthorName(
        snap.userNameText,
        authorHandle,
        snap.displayTime
      ),
      authorHandle,
      text: String(snap.tweetText || "").trim(),
      timestamp: toIsoTimestamp(snap.datetime),
      displayTime: String(snap.displayTime || "").trim(),
      likes: parseCount(snap.likeLabel),
      reposts: parseCount(snap.retweetLabel),
      replies: parseCount(snap.replyLabel),
      hasMedia: Boolean(snap.hasMedia || (snap.media && snap.media.length)),
      avatarUrl: String(snap.avatarUrl || "").trim(),
      media: Array.isArray(snap.media)
        ? snap.media.map(normalizeMediaItem).filter(Boolean)
        : [],
    };
  }

  function snapshotFromArticle(article) {
    if (!article || typeof article.querySelector !== "function") return null;
    const timeEl = article.querySelector("time[datetime]");
    let timeLink = null;
    if (timeEl && typeof timeEl.closest === "function") {
      timeLink = timeEl.closest("a");
    }
    const statusAnchors = Array.from(
      article.querySelectorAll('a[href*="/status/"]') || []
    );
    const userName = article.querySelector('[data-testid="User-Name"]');
    const tweetText = article.querySelector('[data-testid="tweetText"]');
    const likeBtn =
      article.querySelector('[data-testid="like"]') ||
      article.querySelector('[data-testid="unlike"]');
    const retweetBtn =
      article.querySelector('[data-testid="retweet"]') ||
      article.querySelector('[data-testid="unretweet"]');
    const replyBtn = article.querySelector('[data-testid="reply"]');
    const labelOf = (el) =>
      el
        ? el.getAttribute("aria-label") || el.textContent || ""
        : "";
    const media = extractMedia(article);
    return {
      timeHref: timeLink ? timeLink.getAttribute("href") : null,
      statusHrefs: statusAnchors.map((a) => a.getAttribute("href")),
      datetime: timeEl ? timeEl.getAttribute("datetime") : "",
      displayTime: timeEl ? String(timeEl.textContent || "").trim() : "",
      userNameText: userNameTextWithoutTime(
        userName,
        timeEl ? String(timeEl.textContent || "").trim() : ""
      ),
      tweetText: tweetText
        ? tweetText.textContent || ""
        : String(article.textContent || ""),
      likeLabel: labelOf(likeBtn),
      retweetLabel: labelOf(retweetBtn),
      replyLabel: labelOf(replyBtn),
      avatarUrl: extractAvatarUrl(article),
      media,
      hasMedia: Boolean(
        media.length ||
          article.querySelector('[data-testid="tweetPhoto"]') ||
          article.querySelector('[data-testid="videoPlayer"]') ||
          article.querySelector('[data-testid="videoComponent"]') ||
          article.querySelector("video")
      ),
    };
  }

  function parseTweetArticle(article) {
    const snapshot = snapshotFromArticle(article);
    return snapshot ? parseTweetSnapshot(snapshot) : null;
  }

  function normalizeTab(input, fallbackId) {
    const src = input || {};
    return {
      id: String(src.id || fallbackId || makeId("tab")),
      name: String(src.name || "新しいタブ").trim() || "新しいタブ",
      description: String(src.description || "").trim(),
      query: String(src.query || "").trim(),
      searchMode: normalizeSearchMode(src.searchMode),
      boostKeywords: splitKeywords(src.boostKeywords),
      excludeKeywords: splitKeywords(src.excludeKeywords),
      scrollCount: clampScrollCount(
        src.scrollCount == null ? 8 : src.scrollCount
      ),
    };
  }

  function createTab(partial) {
    return normalizeTab(
      Object.assign(
        {
          name: "新しいタブ",
          description: "",
          query: "",
          searchMode: "live",
          boostKeywords: [],
          excludeKeywords: [],
          scrollCount: 8,
        },
        partial || {},
        { id: (partial && partial.id) || makeId("tab") }
      )
    );
  }

  function updateTab(tabs, tabId, patch) {
    return (tabs || []).map((tab) =>
      tab.id === tabId ? normalizeTab(Object.assign({}, tab, patch, { id: tab.id })) : tab
    );
  }

  function deleteTab(tabs, tabId) {
    const next = (tabs || []).filter((tab) => tab.id !== tabId);
    return next.length ? next : defaultTabs();
  }

  function resetDefaultTabs() {
    return defaultTabs();
  }

  function findTab(tabs, tabId) {
    return (tabs || []).find((tab) => tab.id === tabId) || null;
  }

  function matchedBoostKeywords(post, boostKeywords) {
    const haystack = [
      post && post.text,
      post && post.authorName,
      post && post.authorHandle,
    ]
      .join(" ")
      .toLowerCase();
    return splitKeywords(boostKeywords).filter((kw) =>
      haystack.includes(kw.toLowerCase())
    );
  }

  function hasExcludeKeyword(post, excludeKeywords) {
    const haystack = String((post && post.text) || "").toLowerCase();
    return splitKeywords(excludeKeywords).some((kw) =>
      haystack.includes(kw.toLowerCase())
    );
  }

  function scorePost(post, boostKeywords, nowMs) {
    const matched = matchedBoostKeywords(post, boostKeywords);
    let score = matched.length * 12;
    const likes = Number(post && post.likes) || 0;
    const reposts = Number(post && post.reposts) || 0;
    const replies = Number(post && post.replies) || 0;
    score += Math.min(18, Math.log10(likes + 1) * 6);
    score += Math.min(12, Math.log10(reposts + 1) * 5);
    score += Math.min(8, Math.log10(replies + 1) * 3);
    if (post && post.hasMedia) score += 1.5;
    const ts = post && post.timestamp ? Date.parse(post.timestamp) : NaN;
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    if (Number.isFinite(ts)) {
      const ageHours = (now - ts) / 36e5;
      if (ageHours >= 0 && ageHours < 6) score += 8;
      else if (ageHours < 24) score += 4;
      else if (ageHours < 72) score += 2;
    }
    return {
      score: Math.round(score * 10) / 10,
      matchedBoostKeywords: matched,
    };
  }

  function blockedHandleSet(blockedUsers) {
    const set = new Set();
    for (const entry of blockedUsers || []) {
      const handle = normalizeHandle(entry && (entry.handle || entry));
      if (handle) set.add(handle);
    }
    return set;
  }

  function isBlockedHandle(handle, blockedUsers) {
    const normalized = normalizeHandle(handle);
    if (!normalized) return false;
    return blockedHandleSet(blockedUsers).has(normalized);
  }

  function normalizeBlockedUser(entry) {
    const handle = normalizeHandle(entry && (entry.handle || entry));
    if (!handle) return null;
    return {
      handle,
      blockedAt: toIsoTimestamp(entry && entry.blockedAt) || nowIso(),
      note: String((entry && entry.note) || "").trim(),
    };
  }

  function blockUser(blockedUsers, handle, note) {
    const normalized = normalizeBlockedUser({
      handle,
      blockedAt: nowIso(),
      note,
    });
    if (!normalized) return clone(blockedUsers || []);
    const next = (blockedUsers || [])
      .map(normalizeBlockedUser)
      .filter(Boolean)
      .filter((entry) => entry.handle !== normalized.handle);
    next.unshift(normalized);
    return next;
  }

  function unblockUser(blockedUsers, handle) {
    const normalized = normalizeHandle(handle);
    return (blockedUsers || [])
      .map(normalizeBlockedUser)
      .filter(Boolean)
      .filter((entry) => entry.handle !== normalized);
  }

  function unblockAllUsers() {
    return [];
  }

  function postMatchesQuery(post, query) {
    const q = String(query || "").trim().toLowerCase();
    if (!q) return true;
    const haystack = [
      post && post.text,
      post && post.authorName,
      post && post.authorHandle,
      post && post.url,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  }

  function isHandled(postId, handledPostIds) {
    if (!handledPostIds) return false;
    if (Array.isArray(handledPostIds)) return handledPostIds.includes(String(postId));
    return Boolean(handledPostIds[String(postId)]);
  }

  function setHandled(handledPostIds, postId, handled) {
    const next = Object.assign({}, handledPostIds || {});
    const id = String(postId);
    if (handled) next[id] = true;
    else delete next[id];
    return next;
  }

  function normalizeIdMap(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return {};
    const next = {};
    for (const [key, flag] of Object.entries(value)) {
      if (flag) next[String(key)] = true;
    }
    return next;
  }

  function isLiked(postId, likedPostIds) {
    if (!likedPostIds) return false;
    if (Array.isArray(likedPostIds)) return likedPostIds.includes(String(postId));
    return Boolean(likedPostIds[String(postId)]);
  }

  function setLiked(likedPostIds, postId, liked) {
    const next = Object.assign({}, likedPostIds || {});
    const id = String(postId);
    if (liked) next[id] = true;
    else delete next[id];
    return next;
  }

  function articleHasPostId(article, postId) {
    const id = String(postId || "").replace(/\D/g, "");
    if (!article || !id || typeof article.querySelectorAll !== "function") {
      return false;
    }
    const anchors = Array.from(article.querySelectorAll('a[href*="/status/"]') || []);
    for (const anchor of anchors) {
      const parsed = parseStatusHref(
        typeof anchor.getAttribute === "function" ? anchor.getAttribute("href") : ""
      );
      if (parsed && parsed.id === id) return true;
    }
    const parsedArticle = parseTweetArticle(article);
    return Boolean(parsedArticle && parsedArticle.id === id);
  }

  function isStatusUrl(url) {
    return Boolean(parseStatusHref(url));
  }

  function decoratePosts(posts, tab, blockedUsers, handledPostIds, nowMs, likedPostIds) {
    const blocked = blockedHandleSet(blockedUsers);
    return (posts || [])
      .map((post) => {
        const scored = scorePost(post, tab && tab.boostKeywords, nowMs);
        return Object.assign({}, post, {
          score: scored.score,
          matchedBoostKeywords: scored.matchedBoostKeywords,
          handled: isHandled(post.id, handledPostIds),
          liked: isLiked(post.id, likedPostIds),
          blocked: blocked.has(normalizeHandle(post.authorHandle)),
          excluded: hasExcludeKeyword(post, tab && tab.excludeKeywords),
        });
      });
  }

  function filterPosts(posts, options) {
    const opts = options || {};
    const tab = opts.tab || {};
    const decorated = decoratePosts(
      posts,
      tab,
      opts.blockedUsers,
      opts.handledPostIds,
      opts.nowMs,
      opts.likedPostIds
    );
    const status = opts.statusFilter || "all";
    const filtered = decorated.filter((post) => {
      if (post.blocked) return false;
      if (post.excluded) return false;
      if (!postMatchesQuery(post, opts.searchText)) return false;
      if (status === "pending" && post.handled) return false;
      if (status === "handled" && !post.handled) return false;
      return true;
    });
    const sortMode = opts.sortMode === "newest" ? "newest" : "score";
    filtered.sort((a, b) => {
      if (sortMode === "newest") {
        return String(b.timestamp || "").localeCompare(String(a.timestamp || ""));
      }
      if (b.score !== a.score) return b.score - a.score;
      return String(b.timestamp || "").localeCompare(String(a.timestamp || ""));
    });
    return filtered;
  }

  function dedupePosts(posts) {
    const map = new Map();
    for (const post of posts || []) {
      if (!post || !post.url) continue;
      map.set(post.url, normalizePost(post));
    }
    return Array.from(map.values());
  }

  function migrateStoredTabs(tabs) {
    return (tabs || []).map((tab) => {
      const normalized = normalizeTab(tab);
      const isDefaultTab =
        normalized.id === "tab-net-voice" || normalized.id === "tab-synth-sale";
      if (isDefaultTab && Number(tab && tab.scrollCount) === 3) {
        normalized.scrollCount = 8;
      }
      return normalized;
    });
  }

  function buildSearchUrl(query, searchMode) {
    const q = encodeURIComponent(String(query || "").trim());
    const f = normalizeSearchMode(searchMode);
    return "https://x.com/search?q=" + q + "&src=typed_query&f=" + f;
  }

  function isLoginUrl(url) {
    const href = String(url || "");
    if (
      /https?:\/\/(?:www\.)?(?:x|twitter)\.com\/(?:i\/flow\/login|i\/flow\/signup|i\/jf\/onboarding|login|logout)/i.test(
        href
      )
    ) {
      return true;
    }
    return /[?&]mode=login\b/i.test(href);
  }

  function exportBackup(state) {
    const src = state || {};
    return {
      version: STORAGE_VERSION,
      exportedAt: nowIso(),
      tabs: (src.tabs || defaultTabs()).map((tab) => normalizeTab(tab)),
      activeTabId: src.activeTabId || (src.tabs && src.tabs[0] && src.tabs[0].id) || DEFAULT_TABS[0].id,
      blockedUsers: (src.blockedUsers || []).map(normalizeBlockedUser).filter(Boolean),
      handledPostIds: normalizeIdMap(src.handledPostIds),
      likedPostIds: normalizeIdMap(src.likedPostIds),
    };
  }

  function importBackup(payload) {
    const data = typeof payload === "string" ? JSON.parse(payload) : payload;
    if (!data || typeof data !== "object") {
      throw new Error("バックアップJSONの形式が正しくありません。");
    }
    const tabs = Array.isArray(data.tabs) && data.tabs.length
      ? data.tabs.map((tab) => normalizeTab(tab))
      : defaultTabs();
    const activeTabId = tabs.some((tab) => tab.id === data.activeTabId)
      ? data.activeTabId
      : tabs[0].id;
    return {
      tabs,
      activeTabId,
      blockedUsers: Array.isArray(data.blockedUsers)
        ? data.blockedUsers.map(normalizeBlockedUser).filter(Boolean)
        : [],
      handledPostIds: normalizeIdMap(data.handledPostIds),
      likedPostIds: normalizeIdMap(data.likedPostIds),
    };
  }

  function emptyState() {
    const tabs = defaultTabs();
    return {
      tabs,
      activeTabId: tabs[0].id,
      blockedUsers: [],
      handledPostIds: {},
      likedPostIds: {},
      resultsByTab: {},
    };
  }

  return {
    STORAGE_VERSION,
    DEFAULT_TABS,
    defaultTabs,
    splitKeywords,
    normalizeHandle,
    handleSlug,
    parseStatusHref,
    canonicalPostUrl,
    parseCount,
    parseTweetSnapshot,
    snapshotFromArticle,
    parseTweetArticle,
    extractAvatarUrl,
    extractMedia,
    playableVideoUrl,
    normalizeMediaItem,
    normalizePost,
    mergePost,
    migrateStoredTabs,
    normalizeTab,
    createTab,
    updateTab,
    deleteTab,
    resetDefaultTabs,
    findTab,
    matchedBoostKeywords,
    hasExcludeKeyword,
    scorePost,
    isBlockedHandle,
    normalizeBlockedUser,
    blockUser,
    unblockUser,
    unblockAllUsers,
    postMatchesQuery,
    isHandled,
    setHandled,
    normalizeIdMap,
    isLiked,
    setLiked,
    articleHasPostId,
    isStatusUrl,
    decoratePosts,
    filterPosts,
    dedupePosts,
    buildSearchUrl,
    isLoginUrl,
    exportBackup,
    importBackup,
    emptyState,
    clampScrollCount,
    normalizeSearchMode,
  };
});
