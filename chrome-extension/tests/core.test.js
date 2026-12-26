"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const core = require("../lib/core.js");

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log("ok  " + name);
  } catch (error) {
    failed += 1;
    console.error("not ok  " + name);
    console.error("    " + (error && error.stack ? error.stack : error));
  }
}

function createMockArticle(snapshot) {
  const nodes = {
    time: snapshot.datetime
      ? {
          getAttribute(name) {
            if (name === "datetime") return snapshot.datetime;
            return null;
          },
          textContent: snapshot.displayTime || "",
          closest(selector) {
            if (selector === "a") {
              return {
                getAttribute(attr) {
                  return attr === "href" ? snapshot.timeHref : null;
                },
              };
            }
            return null;
          },
        }
      : null,
    userName: {
      textContent: snapshot.userNameText || "",
    },
    tweetText: {
      textContent: snapshot.tweetText || "",
    },
    like: {
      getAttribute(name) {
        return name === "aria-label" ? snapshot.likeLabel || "" : null;
      },
      textContent: "",
    },
    retweet: {
      getAttribute(name) {
        return name === "aria-label" ? snapshot.retweetLabel || "" : null;
      },
      textContent: "",
    },
    reply: {
      getAttribute(name) {
        return name === "aria-label" ? snapshot.replyLabel || "" : null;
      },
      textContent: "",
    },
  };

  return {
    textContent: snapshot.tweetText || "",
    querySelector(selector) {
      if (selector === "time[datetime]") return nodes.time;
      if (selector === '[data-testid="User-Name"]') return nodes.userName;
      if (selector === '[data-testid="tweetText"]') return nodes.tweetText;
      if (selector === '[data-testid="like"]') return nodes.like;
      if (selector === '[data-testid="unlike"]') return null;
      if (selector === '[data-testid="retweet"]') return nodes.retweet;
      if (selector === '[data-testid="unretweet"]') return null;
      if (selector === '[data-testid="reply"]') return nodes.reply;
      if (selector === '[data-testid="tweetPhoto"]') {
        return snapshot.hasMedia ? { ok: true } : null;
      }
      if (selector === '[data-testid="videoPlayer"]') return null;
      if (selector === '[data-testid="videoComponent"]') return null;
      if (selector === '[data-testid="Tweet-User-Avatar"]') return null;
      if (selector === '[data-testid="Tweet-User-Avatar"] img') return null;
      if (selector === 'img[src*="pbs.twimg.com/profile_images"]') return null;
      if (selector === '[data-testid="card.wrapper"]') return null;
      if (selector === "video") return null;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === 'a[href*="/status/"]') {
        return (snapshot.statusHrefs || []).map((href) => ({
          getAttribute(name) {
            return name === "href" ? href : null;
          },
        }));
      }
      if (selector === '[data-testid="tweetPhoto"]') return [];
      if (selector === '[data-testid="tweetPhoto"] img') return [];
      if (selector === '[data-testid="card.wrapper"]') return [];
      if (selector === '[data-testid="card.layoutLarge.media"]') return [];
      if (selector === '[data-testid="card.layoutSmall.media"]') return [];
      return [];
    },
  };
}

test("default tabs keep adult voice-acting sources searchable", () => {
  const tabs = core.defaultTabs();
  assert.strictEqual(tabs.length, 2);
  assert.strictEqual(tabs[0].name, "ネット声優検索");
  assert.strictEqual(
    tabs[0].query,
    "(#宅録声優 OR #ネット声優 OR #同人声優 OR #ボイスコ OR #音声編集依頼 OR #音声編集) -filter:retweets"
  );
  assert.ok(!/-DLsite/i.test(tabs[0].query));
  assert.ok(!/-FANZA/i.test(tabs[0].query));
  assert.deepStrictEqual(tabs[0].excludeKeywords, []);
  assert.ok(tabs[0].boostKeywords.includes("切り出し"));
  assert.strictEqual(tabs[0].scrollCount, 8);
  assert.strictEqual(tabs[1].scrollCount, 8);
  assert.strictEqual(tabs[1].name, "ソフトシンセセール情報");
  assert.ok(tabs[1].query.includes("from:kontaktina"));
  assert.strictEqual(tabs[1].searchMode, "live");
});

test("normalize handles from urls and mixed case", () => {
  assert.strictEqual(core.normalizeHandle("@Kontaktina"), "@kontaktina");
  assert.strictEqual(core.normalizeHandle("https://x.com/Some_User/status/1"), "@some_user");
  assert.strictEqual(core.canonicalPostUrl("@Foo", "12345"), "https://x.com/foo/status/12345");
});

test("parse tweet snapshot into canonical post fields", () => {
  const post = core.parseTweetSnapshot({
    timeHref: "/VoiceActorJP/status/111222333",
    statusHrefs: ["/VoiceActorJP/status/111222333"],
    datetime: "2026-12-24T10:11:12.000Z",
    displayTime: "2時間",
    userNameText: "宅録花子 @VoiceActorJP",
    tweetText: "音声編集の依頼を探しています。切り出しも対応可",
    likeLabel: "1.2万 件のいいね",
    retweetLabel: "34 件のリポスト",
    replyLabel: "5 件の返信",
    hasMedia: true,
  });
  assert.strictEqual(post.id, "111222333");
  assert.strictEqual(post.url, "https://x.com/voiceactorjp/status/111222333");
  assert.strictEqual(post.authorHandle, "@voiceactorjp");
  assert.strictEqual(post.authorName, "宅録花子");
  assert.strictEqual(post.likes, 12000);
  assert.strictEqual(post.reposts, 34);
  assert.strictEqual(post.replies, 5);
  assert.strictEqual(post.hasMedia, true);
  assert.strictEqual(post.timestamp, "2026-12-24T10:11:12.000Z");
});

test("parse tweet article via DOM snapshot helpers", () => {
  const article = createMockArticle({
    timeHref: "https://twitter.com/kontaktina/status/999",
    statusHrefs: ["https://twitter.com/kontaktina/status/999"],
    datetime: "2026-12-25T00:00:00.000Z",
    displayTime: "1時間",
    userNameText: "Kontaktina @kontaktina",
    tweetText: "Kontakt 無料配布セール 期間限定 OFF",
    likeLabel: "88 Likes. Like",
    retweetLabel: "12 reposts. Repost",
    replyLabel: "3 Replies. Reply",
    hasMedia: false,
  });
  const post = core.parseTweetArticle(article);
  assert.strictEqual(post.url, "https://x.com/kontaktina/status/999");
  assert.strictEqual(post.authorHandle, "@kontaktina");
  assert.strictEqual(post.likes, 88);
  assert.strictEqual(post.hasMedia, false);
});

test("score posts by boost keywords and recency", () => {
  const now = Date.parse("2026-12-25T12:00:00.000Z");
  const hot = core.scorePost(
    {
      text: "音声編集の依頼です。切り出しと納品をお願いします",
      authorName: "依頼主",
      authorHandle: "@client",
      likes: 10,
      reposts: 2,
      replies: 1,
      hasMedia: false,
      timestamp: "2026-12-25T10:00:00.000Z",
    },
    ["切り出し", "依頼", "納品", "セール"],
    now
  );
  const cold = core.scorePost(
    {
      text: "今日の雑談です",
      authorName: "誰か",
      authorHandle: "@someone",
      likes: 0,
      reposts: 0,
      replies: 0,
      hasMedia: false,
      timestamp: "2026-12-20T10:00:00.000Z",
    },
    ["切り出し", "依頼", "納品", "セール"],
    now
  );
  assert.ok(hot.matchedBoostKeywords.includes("切り出し"));
  assert.ok(hot.matchedBoostKeywords.includes("依頼"));
  assert.ok(hot.score > cold.score);
});

test("exclude keywords hide matching posts", () => {
  const tab = core.normalizeTab({
    id: "t1",
    name: "test",
    query: "foo",
    excludeKeywords: ["スパム", "相互フォロー"],
  });
  const posts = [
    { id: "1", url: "https://x.com/a/status/1", authorHandle: "@a", text: "普通の募集", timestamp: "2026-12-25T00:00:00.000Z" },
    { id: "2", url: "https://x.com/b/status/2", authorHandle: "@b", text: "これはスパムです", timestamp: "2026-12-25T00:00:00.000Z" },
  ];
  const visible = core.filterPosts(posts, { tab, blockedUsers: [], handledPostIds: {} });
  assert.strictEqual(visible.length, 1);
  assert.strictEqual(visible[0].id, "1");
});

test("block and unblock users locally", () => {
  let blocked = [];
  blocked = core.blockUser(blocked, "@SpamUser", "宣伝が多い");
  blocked = core.blockUser(blocked, "https://x.com/spamuser");
  assert.strictEqual(blocked.length, 1);
  assert.strictEqual(blocked[0].handle, "@spamuser");
  assert.strictEqual(blocked[0].note, "");
  assert.ok(core.isBlockedHandle("@SpamUser", blocked));

  const posts = [
    { id: "1", url: "https://x.com/spamuser/status/1", authorHandle: "@spamuser", text: "hello", timestamp: "2026-12-25T00:00:00.000Z" },
    { id: "2", url: "https://x.com/ok/status/2", authorHandle: "@ok", text: "hello", timestamp: "2026-12-25T00:00:00.000Z" },
  ];
  const visible = core.filterPosts(posts, {
    tab: core.normalizeTab({ id: "t", name: "t", query: "x" }),
    blockedUsers: blocked,
    handledPostIds: {},
  });
  assert.strictEqual(visible.length, 1);
  assert.strictEqual(visible[0].authorHandle, "@ok");

  blocked = core.unblockUser(blocked, "@spamuser");
  assert.strictEqual(blocked.length, 0);
  blocked = core.blockUser(blocked, "@a");
  blocked = core.blockUser(blocked, "@b");
  blocked = core.unblockAllUsers();
  assert.deepStrictEqual(blocked, []);
});

test("tab CRUD and reset defaults", () => {
  let tabs = core.defaultTabs();
  const created = core.createTab({ name: "追加タブ", query: "VST 無料" });
  tabs = tabs.concat([created]);
  assert.strictEqual(tabs.length, 3);
  tabs = core.updateTab(tabs, created.id, {
    name: "更新タブ",
    boostKeywords: "無料, セール",
    excludeKeywords: "転売",
    searchMode: "top",
    scrollCount: 5,
  });
  const updated = core.findTab(tabs, created.id);
  assert.strictEqual(updated.name, "更新タブ");
  assert.deepStrictEqual(updated.boostKeywords, ["無料", "セール"]);
  assert.deepStrictEqual(updated.excludeKeywords, ["転売"]);
  assert.strictEqual(updated.searchMode, "top");
  assert.strictEqual(updated.scrollCount, 5);
  tabs = core.deleteTab(tabs, created.id);
  assert.strictEqual(tabs.length, 2);
  tabs = core.deleteTab(tabs, tabs[0].id);
  tabs = core.deleteTab(tabs, tabs[0].id);
  assert.strictEqual(tabs.length, 2);
  assert.strictEqual(core.resetDefaultTabs()[0].id, "tab-net-voice");
});

test("status filter, search, and handled toggle", () => {
  const tab = core.defaultTabs()[0];
  const posts = [
    { id: "1", url: "https://x.com/a/status/1", authorHandle: "@a", authorName: "A", text: "切り出し依頼", timestamp: "2026-12-25T03:00:00.000Z", likes: 1, reposts: 0, replies: 0 },
    { id: "2", url: "https://x.com/b/status/2", authorHandle: "@b", authorName: "B", text: "雑談", timestamp: "2026-12-25T04:00:00.000Z", likes: 1, reposts: 0, replies: 0 },
  ];
  let handled = core.setHandled({}, "1", true);
  const pending = core.filterPosts(posts, {
    tab,
    handledPostIds: handled,
    statusFilter: "pending",
    sortMode: "newest",
  });
  assert.strictEqual(pending.length, 1);
  assert.strictEqual(pending[0].id, "2");
  const searched = core.filterPosts(posts, {
    tab,
    handledPostIds: {},
    searchText: "切り出し",
    sortMode: "score",
  });
  assert.strictEqual(searched.length, 1);
  const defaultSorted = core.filterPosts(posts, {
    tab,
    handledPostIds: {},
  });
  assert.strictEqual(defaultSorted[0].id, "2");
  const scoreSorted = core.filterPosts(posts, {
    tab,
    handledPostIds: {},
    sortMode: "score",
  });
  assert.ok(scoreSorted[0].score >= scoreSorted[1].score);
  handled = core.setHandled(handled, "1", false);
  assert.strictEqual(core.isHandled("1", handled), false);
});

test("export and import backup", () => {
  const backup = core.exportBackup({
    tabs: core.defaultTabs(),
    activeTabId: "tab-synth-sale",
    blockedUsers: [{ handle: "@Foo", blockedAt: "2026-12-25T00:00:00.000Z", note: "ng" }],
    handledPostIds: { "123": true },
  });
  const imported = core.importBackup(JSON.stringify(backup));
  assert.strictEqual(imported.activeTabId, "tab-synth-sale");
  assert.strictEqual(imported.blockedUsers[0].handle, "@foo");
  assert.strictEqual(imported.handledPostIds["123"], true);
});

test("liked post helpers and decoratePosts", () => {
  let liked = core.setLiked({}, "9", true);
  assert.strictEqual(core.isLiked("9", liked), true);
  const decorated = core.decoratePosts(
    [{ id: "9", url: "https://x.com/a/status/9", text: "x", authorHandle: "@a" }],
    core.defaultTabs()[0],
    [],
    {},
    Date.now(),
    liked
  );
  assert.strictEqual(decorated[0].liked, true);
  const imported = core.importBackup({ tabs: core.defaultTabs(), likedPostIds: { "9": true } });
  assert.strictEqual(imported.likedPostIds["9"], true);
});

test("search url and login detection", () => {
  const url = core.buildSearchUrl("#ネット声優", "live");
  assert.ok(url.startsWith("https://x.com/search?q="));
  assert.ok(url.includes("f=live"));
  assert.ok(core.isLoginUrl("https://x.com/i/flow/login"));
  assert.ok(
    core.isLoginUrl(
      "https://x.com/i/jf/onboarding/web?redirect_after_login=%2Fsearch&mode=login"
    )
  );
  assert.ok(!core.isLoginUrl("https://x.com/search?q=test&f=live"));
});

test("manifest is MV3 and opens a full tab viewer", () => {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(__dirname, "..", "manifest.json"), "utf8")
  );
  assert.strictEqual(manifest.manifest_version, 3);
  assert.ok(!manifest.action.default_popup);
  assert.ok(!manifest.side_panel);
  assert.strictEqual(manifest.background.service_worker, "background.js");
  for (const size of [16, 48, 128]) {
    const iconPath = path.join(__dirname, "..", "icons", "icon" + size + ".png");
    const buf = fs.readFileSync(iconPath);
    assert.deepStrictEqual(Array.from(buf.slice(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
    assert.strictEqual(buf.readUInt32BE(16), size);
    assert.strictEqual(buf.readUInt32BE(20), size);
  }
});

if (failed) {
  console.error("\n" + failed + " failed, " + passed + " passed");
  process.exit(1);
}
console.log("\n" + passed + " passed");
