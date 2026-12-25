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
  const photoImgs = (spec.photos || []).map((photo) =>
    attrNode({ src: photo.url, alt: photo.alt || "" })
  );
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
      if (selector === '[data-testid="Tweet-User-Avatar"] img') return avatarImg;
      if (selector === 'img[src*="pbs.twimg.com/profile_images"]') return avatarImg;
      if (selector === '[data-testid="tweetPhoto"]') {
        return photoImgs.length ? { ok: true } : null;
      }
      if (selector === '[data-testid="videoPlayer"]') return videoContainer;
      if (selector === '[data-testid="videoComponent"]') return null;
      if (selector === "video") return videoEl;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === 'a[href*="/status/"]') {
        return [attrNode({ href: spec.timeHref })];
      }
      if (selector === '[data-testid="tweetPhoto"] img') return photoImgs;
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

  test("migrates old default tab scrollCount from 3 to 8", () => {
    const tabs = core.migrateStoredTabs([
      { id: "tab-net-voice", name: "ネット声優検索", query: "q", scrollCount: 3 },
      { id: "custom", name: "custom", query: "q", scrollCount: 3 },
    ]);
    assert.equal(tabs[0].scrollCount, 8);
    assert.equal(tabs[1].scrollCount, 3);
  });
});
