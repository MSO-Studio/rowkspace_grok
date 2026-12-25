"use strict";

const { describe, test } = require("node:test");
const assert = require("node:assert/strict");
const core = require("./core.js");

function attrNode(attrs, extra) {
  return Object.assign(
    {
      getAttribute(name) {
        return Object.prototype.hasOwnProperty.call(attrs, name) ? attrs[name] : null;
      },
    },
    extra || {}
  );
}

function createRichArticle(spec) {
  const avatarImg = spec.avatarUrl
    ? attrNode({ src: spec.avatarUrl, alt: "" })
    : null;
  const avatarBg = spec.avatarBackgroundUrl
    ? attrNode(
        { style: 'background-image: url("' + spec.avatarBackgroundUrl + '")' },
        {
          style: {
            backgroundImage: 'url("' + spec.avatarBackgroundUrl + '")',
          },
        }
      )
    : null;
  const avatarRoot =
    avatarImg || avatarBg
      ? {
          querySelector(selector) {
            if (selector === "img") return avatarImg;
            return null;
          },
          querySelectorAll(selector) {
            if (selector === "img, div, span, a, video") {
              return [avatarImg, avatarBg].filter(Boolean);
            }
            if (selector === "img") return avatarImg ? [avatarImg] : [];
            return [];
          },
        }
      : null;
  const photoImgs = (spec.photos || []).map((photo) =>
    attrNode({ src: photo.url, alt: photo.alt || "" })
  );
  const photoRoots = (spec.photos || []).map((photo, index) => {
    const img = photo.url ? photoImgs[index] : null;
    const bg = photo.backgroundUrl
      ? attrNode(
          {
            style: 'background-image: url("' + photo.backgroundUrl + '")',
          },
          {
            style: {
              backgroundImage: 'url("' + photo.backgroundUrl + '")',
            },
          }
        )
      : null;
    return {
      querySelector(selector) {
        if (selector === "img") return img;
        return null;
      },
      querySelectorAll(selector) {
        if (selector === "img, div, span, a, video") {
          return [img, bg].filter(Boolean);
        }
        if (selector === "img") return img ? [img] : [];
        return [];
      },
    };
  });
  const cardRoot = spec.cardImageUrl
    ? {
        querySelector() {
          return null;
        },
        querySelectorAll(selector) {
          if (selector === "img, div, span, a, video") {
            return [
              attrNode(
                {
                  style: 'background-image: url("' + spec.cardImageUrl + '")',
                },
                {
                  style: {
                    backgroundImage: 'url("' + spec.cardImageUrl + '")',
                  },
                }
              ),
            ];
          }
          return [];
        },
      }
    : null;
  const videoEl = spec.video
    ? attrNode(
        {
          src: spec.video.src || "",
          poster: spec.video.poster || "",
          "aria-label": spec.video.ariaLabel || "",
        },
        {
          tagName: "VIDEO",
          src: spec.video.src || "",
          poster: spec.video.poster || "",
          querySelector(selector) {
            if (selector === "source[src]" && spec.video.sourceSrc) {
              return attrNode({ src: spec.video.sourceSrc });
            }
            return null;
          },
          querySelectorAll(selector) {
            if (selector === "source" && spec.video.sourceSrc) {
              return [attrNode({ src: spec.video.sourceSrc })];
            }
            return [];
          },
          closest(selector) {
            if (
              selector === '[data-testid="videoPlayer"]' ||
              selector === '[data-testid="videoComponent"]'
            ) {
              return videoContainer;
            }
            return null;
          },
        }
      )
    : null;

  const previewImg = spec.video && spec.video.previewUrl
    ? attrNode({ src: spec.video.previewUrl })
    : null;

  const videoContainer = spec.video
    ? attrNode(
        { "aria-label": spec.video.containerLabel || "" },
        {
          querySelector(selector) {
            if (selector === "video") return videoEl;
            if (selector === "img[src]" || selector === "img") return previewImg;
            return null;
          },
          querySelectorAll(selector) {
            if (selector === "img, div, span, a, video") {
              return [videoEl, previewImg].filter(Boolean);
            }
            if (selector === "video") return videoEl ? [videoEl] : [];
            if (selector === "img") return previewImg ? [previewImg] : [];
            return [];
          },
          textContent: spec.video.containerLabel || "",
        }
      )
    : null;

  const timeEl = attrNode(
    { datetime: spec.datetime || "2026-12-25T00:00:00.000Z" },
    {
      textContent: spec.displayTime || "1時間",
      closest(selector) {
        if (selector === "a") {
          return attrNode({ href: spec.timeHref });
        }
        return null;
      },
    }
  );

  return {
    textContent: spec.tweetText || "",
    querySelector(selector) {
      if (selector === "time[datetime]") return timeEl;
      if (selector === '[data-testid="User-Name"]') {
        return { textContent: spec.userNameText || "" };
      }
      if (selector === '[data-testid="tweetText"]') {
        return { textContent: spec.tweetText || "" };
      }
      if (selector === '[data-testid="like"]') {
        return attrNode({ "aria-label": spec.likeLabel || "0" });
      }
      if (selector === '[data-testid="unlike"]') return null;
      if (selector === '[data-testid="retweet"]') {
        return attrNode({ "aria-label": spec.retweetLabel || "0" });
      }
      if (selector === '[data-testid="unretweet"]') return null;
      if (selector === '[data-testid="reply"]') {
        return attrNode({ "aria-label": spec.replyLabel || "0" });
      }
      if (selector === '[data-testid="Tweet-User-Avatar"]') return avatarRoot;
      if (selector === '[data-testid="Tweet-User-Avatar"] img') return avatarImg;
      if (selector === 'img[src*="pbs.twimg.com/profile_images"]') return avatarImg;
      if (selector === '[data-testid="tweetPhoto"]') {
        return photoRoots.length ? photoRoots[0] : null;
      }
      if (selector === '[data-testid="card.wrapper"]') return cardRoot;
      if (selector === '[data-testid="videoPlayer"]') return videoContainer;
      if (selector === '[data-testid="videoComponent"]') return null;
      if (selector === "video") return videoEl;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === 'a[href*="/status/"]') {
        return [attrNode({ href: spec.timeHref })];
      }
      if (selector === '[data-testid="tweetPhoto"]') return photoRoots;
      if (selector === '[data-testid="tweetPhoto"] img') return photoImgs;
      if (selector === '[data-testid="card.wrapper"]') {
        return cardRoot ? [cardRoot] : [];
      }
      if (selector === '[data-testid="card.layoutLarge.media"]') return [];
      if (selector === '[data-testid="card.layoutSmall.media"]') return [];
      if (
        selector ===
        'img[src*="pbs.twimg.com/media/"], [style*="pbs.twimg.com/media/"]'
      ) {
        return photoImgs;
      }
      if (
        selector ===
        'img[src*="pbs.twimg.com/profile_images"], img[src*="default_profile_images"], [style*="pbs.twimg.com/profile_images"], [style*="default_profile_images"]'
      ) {
        return avatarImg ? [avatarImg] : [];
      }
      if (selector === '[data-testid="videoPlayer"]') {
        return videoContainer ? [videoContainer] : [];
      }
      if (selector === '[data-testid="videoComponent"]') return [];
      if (selector === "video") return videoEl ? [videoEl] : [];
      return [];
    },
  };
}

describe("avatar and media extraction", () => {
  test("extracts avatarUrl from Tweet-User-Avatar", () => {
    const article = createRichArticle({
      timeHref: "/hanako/status/101",
      userNameText: "花子 @hanako",
      tweetText: "収録できます",
      avatarUrl: "https://pbs.twimg.com/profile_images/1/hanako_normal.jpg",
    });
    const post = core.parseTweetArticle(article);
    assert.equal(
      post.avatarUrl,
      "https://pbs.twimg.com/profile_images/1/hanako_normal.jpg"
    );
  });

  test("extracts and deduplicates attached images", () => {
    const article = createRichArticle({
      timeHref: "/studio/status/202",
      userNameText: "Studio @studio",
      tweetText: "台本サンプル",
      photos: [
        {
          url: "https://pbs.twimg.com/media/AAA?format=jpg&name=small",
          alt: "1枚目",
        },
        {
          url: "https://pbs.twimg.com/media/AAA?format=jpg&name=small",
          alt: "重複",
        },
        {
          url: "https://pbs.twimg.com/media/BBB?format=jpg&name=small",
          alt: "2枚目",
        },
        {
          url: "https://pbs.twimg.com/profile_images/9/avatar.jpg",
          alt: "avatar should skip",
        },
        {
          url: "https://abs-0.twimg.com/emoji/v2/svg/1f600.svg",
          alt: "emoji",
        },
      ],
    });
    const post = core.parseTweetArticle(article);
    assert.equal(post.media.length, 2);
    assert.deepEqual(
      post.media.map((item) => item.type),
      ["image", "image"]
    );
    assert.equal(post.media[0].alt, "1枚目");
    assert.equal(post.hasMedia, true);
  });

  test("extracts avatar from background-image when img src is missing", () => {
    const article = createRichArticle({
      timeHref: "/kzmari/status/501",
      userNameText: "kzmari @kzmari · 25秒",
      displayTime: "25秒",
      tweetText: "依頼募集",
      avatarBackgroundUrl:
        "https://pbs.twimg.com/profile_images/22/kzmari_normal.jpg",
    });
    const post = core.parseTweetArticle(article);
    assert.equal(
      post.avatarUrl,
      "https://pbs.twimg.com/profile_images/22/kzmari_normal.jpg"
    );
    assert.equal(post.authorName, "kzmari");
  });

  test("extracts media from background-image and card previews", () => {
    const article = createRichArticle({
      timeHref: "/studio/status/502",
      userNameText: "甘夜かな♡新人同人声優 @amaya · 7時間",
      displayTime: "7時間",
      tweetText: "サンプル画像",
      photos: [
        {
          backgroundUrl: "https://pbs.twimg.com/media/BGONLY?format=jpg&name=small",
        },
      ],
      cardImageUrl: "https://pbs.twimg.com/card_img/123/preview.jpg",
    });
    const post = core.parseTweetArticle(article);
    assert.equal(post.authorName, "甘夜かな♡新人同人声優");
    assert.equal(post.media.length, 2);
    assert.equal(
      post.media[0].url,
      "https://pbs.twimg.com/media/BGONLY?format=jpg&name=small"
    );
    assert.equal(
      post.media[1].url,
      "https://pbs.twimg.com/card_img/123/preview.jpg"
    );
  });

  test("keeps direct https mp4 and drops blob video urls", () => {
    const playable = createRichArticle({
      timeHref: "/clip/status/303",
      userNameText: "Clip @clip",
      tweetText: "動画です",
      video: {
        src: "https://video.twimg.com/ext_tw_video/1/pu/vid/720x720/demo.mp4",
        poster: "https://pbs.twimg.com/media/poster.jpg",
      },
    });
    const playablePost = core.parseTweetArticle(playable);
    assert.equal(playablePost.media[0].type, "video");
    assert.equal(
      playablePost.media[0].videoUrl,
      "https://video.twimg.com/ext_tw_video/1/pu/vid/720x720/demo.mp4"
    );
    assert.equal(
      playablePost.media[0].posterUrl,
      "https://pbs.twimg.com/media/poster.jpg"
    );

    const blobbed = createRichArticle({
      timeHref: "/clip/status/304",
      userNameText: "Clip @clip",
      tweetText: "GIFです",
      video: {
        src: "blob:https://x.com/1234",
        poster: "",
        previewUrl: "https://pbs.twimg.com/tweet_video_thumb/gif.jpg",
        containerLabel: "GIF",
      },
    });
    const blobPost = core.parseTweetArticle(blobbed);
    assert.equal(blobPost.media[0].type, "gif");
    assert.equal(blobPost.media[0].videoUrl, "");
    assert.equal(
      blobPost.media[0].posterUrl,
      "https://pbs.twimg.com/tweet_video_thumb/gif.jpg"
    );
    assert.equal(core.playableVideoUrl("blob:https://x.com/abc"), "");
    assert.equal(
      core.playableVideoUrl("https://video.twimg.com/tweet_video/abc.mp4"),
      "https://video.twimg.com/tweet_video/abc.mp4"
    );
  });
});

describe("scroll count and stored post compatibility", () => {
  test("clampScrollCount defaults to 8 and caps at 25", () => {
    assert.equal(core.clampScrollCount(undefined), 8);
    assert.equal(core.clampScrollCount("nope"), 8);
    assert.equal(core.clampScrollCount(0), 0);
    assert.equal(core.clampScrollCount(8), 8);
    assert.equal(core.clampScrollCount(25), 25);
    assert.equal(core.clampScrollCount(99), 25);
    assert.equal(core.defaultTabs()[0].scrollCount, 8);
  });

  test("normalizes previously stored posts without avatarUrl or media", () => {
    const post = core.normalizePost({
      id: "1",
      url: "https://x.com/a/status/1",
      authorHandle: "@a",
      text: "old post",
      hasMedia: true,
    });
    assert.equal(post.avatarUrl, "");
    assert.deepEqual(post.media, []);
    assert.equal(post.hasMedia, true);
  });

  test("mergePost keeps richer avatar and media from a later parse", () => {
    const merged = core.mergePost(
      {
        id: "1",
        url: "https://x.com/a/status/1",
        authorHandle: "@a",
        authorName: "A",
        avatarUrl: "",
        media: [],
        hasMedia: false,
      },
      {
        id: "1",
        url: "https://x.com/a/status/1",
        authorHandle: "@a",
        authorName: "A",
        avatarUrl: "https://pbs.twimg.com/profile_images/1/a.jpg",
        media: [
          {
            type: "image",
            url: "https://pbs.twimg.com/media/ZZZ?format=jpg&name=small",
            alt: "画像",
          },
        ],
        hasMedia: true,
      }
    );
    assert.equal(
      merged.avatarUrl,
      "https://pbs.twimg.com/profile_images/1/a.jpg"
    );
    assert.equal(merged.media.length, 1);
    assert.equal(merged.hasMedia, true);
  });

  test("strips concatenated display time from authorName", () => {
    const post = core.parseTweetSnapshot({
      timeHref: "/kzmari/status/1",
      statusHrefs: ["/kzmari/status/1"],
      userNameText: "kzmari·25秒",
      displayTime: "25秒",
      tweetText: "hello",
    });
    assert.equal(post.authorName, "kzmari");
    const named = core.parseTweetSnapshot({
      timeHref: "/amaya/status/2",
      statusHrefs: ["/amaya/status/2"],
      userNameText: "甘夜かな♡新人同人声優·7時間",
      displayTime: "7時間",
      tweetText: "hello",
    });
    assert.equal(named.authorName, "甘夜かな♡新人同人声優");
  });

  test("tracks liked posts and decorates cards", () => {
    let liked = core.setLiked({}, "101", true);
    assert.equal(core.isLiked("101", liked), true);
    const decorated = core.decoratePosts(
      [{ id: "101", url: "https://x.com/a/status/101", text: "hello", authorHandle: "@a" }],
      core.defaultTabs()[0],
      [],
      {},
      Date.now(),
      liked
    );
    assert.equal(decorated[0].liked, true);
    liked = core.setLiked(liked, "101", false);
    assert.equal(core.isLiked("101", liked), false);
  });

  test("normalizes likedPostIds in empty state and backup", () => {
    assert.deepEqual(core.emptyState().likedPostIds, {});
    assert.deepEqual(core.normalizeIdMap(undefined), {});
    const backup = core.exportBackup({
      tabs: core.defaultTabs(),
      likedPostIds: { "55": true, "66": false },
    });
    assert.equal(backup.likedPostIds["55"], true);
    assert.equal(backup.likedPostIds["66"], undefined);
    const imported = core.importBackup({ tabs: core.defaultTabs() });
    assert.deepEqual(imported.likedPostIds, {});
  });

  test("defaults filterPosts sort to newest when sortMode is omitted", () => {
    const tab = core.defaultTabs()[0];
    const posts = [
      {
        id: "old",
        url: "https://x.com/a/status/1",
        authorHandle: "@a",
        text: "切り出し依頼",
        timestamp: "2026-12-25T01:00:00.000Z",
        likes: 80,
        reposts: 10,
        replies: 4,
      },
      {
        id: "new",
        url: "https://x.com/b/status/2",
        authorHandle: "@b",
        text: "雑談",
        timestamp: "2026-12-25T08:00:00.000Z",
        likes: 0,
        reposts: 0,
        replies: 0,
      },
    ];
    const newestDefault = core.filterPosts(posts, { tab, handledPostIds: {} });
    assert.equal(newestDefault[0].id, "new");
    const scoreSorted = core.filterPosts(posts, {
      tab,
      handledPostIds: {},
      sortMode: "score",
    });
    assert.equal(scoreSorted[0].id, "old");
  });

  test("migrates old default tab scrollCount from 3 to 8", () => {
    const tabs = core.migrateStoredTabs([
      { id: "tab-net-voice", name: "ネット声優検索", query: "q", scrollCount: 3 },
      { id: "custom", name: "custom", query: "q", scrollCount: 3 },
    ]);
    assert.equal(tabs[0].scrollCount, 8);
    assert.equal(tabs[1].scrollCount, 3);
  });
});
