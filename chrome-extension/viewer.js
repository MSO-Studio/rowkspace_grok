/* global XViewerCore */
(function () {
  "use strict";

  const core = XViewerCore;
  const hasChromeStorage = Boolean(
    globalThis.chrome && chrome.storage && chrome.storage.local
  );

  const els = {
    tabList: document.getElementById("tab-list"),
    addTab: document.getElementById("btn-add-tab"),
    editTab: document.getElementById("btn-edit-tab"),
    fetchBtn: document.getElementById("btn-fetch"),
    openSearch: document.getElementById("link-open-search"),
    fetchStatus: document.getElementById("fetch-status"),
    sortMode: document.getElementById("sort-mode"),
    statusFilter: document.getElementById("status-filter"),
    resultSearch: document.getElementById("result-search"),
    tabDescription: document.getElementById("tab-description"),
    banner: document.getElementById("banner"),
    postList: document.getElementById("post-list"),
    postsView: document.getElementById("posts-view"),
    blockView: document.getElementById("block-view"),
    blockManagerBtn: document.getElementById("btn-block-manager"),
    closeBlocks: document.getElementById("btn-close-blocks"),
    blockForm: document.getElementById("block-form"),
    blockHandle: document.getElementById("block-handle"),
    blockNote: document.getElementById("block-note"),
    blockList: document.getElementById("block-list"),
    blockCountLabel: document.getElementById("block-count-label"),
    unblockAll: document.getElementById("btn-unblock-all"),
    editDrawer: document.getElementById("edit-drawer"),
    closeEdit: document.getElementById("btn-close-edit"),
    editForm: document.getElementById("edit-form"),
    editName: document.getElementById("edit-name"),
    editDescription: document.getElementById("edit-description"),
    editQuery: document.getElementById("edit-query"),
    editSearchMode: document.getElementById("edit-search-mode"),
    editBoost: document.getElementById("edit-boost"),
    editExclude: document.getElementById("edit-exclude"),
    editScroll: document.getElementById("edit-scroll"),
    deleteTab: document.getElementById("btn-delete-tab"),
    resetTabs: document.getElementById("btn-reset-tabs"),
    exportBtn: document.getElementById("btn-export"),
    importFile: document.getElementById("import-file"),
    toast: document.getElementById("toast"),
    lightbox: document.getElementById("lightbox"),
    lightboxImage: document.getElementById("lightbox-image"),
    lightboxClose: document.getElementById("lightbox-close"),
    lightboxOpenPost: document.getElementById("lightbox-open-post"),
  };

  const state = core.emptyState();
  let viewMode = "posts";
  let sortMode = "score";
  let statusFilter = "all";
  let searchText = "";
  let fetching = false;
  let toastTimer = null;
  let lastBlockedHandle = "";
  const likingPostIds = new Set();

  init().catch((error) => {
    showBanner("初期化に失敗しました: " + error.message, true);
  });

  async function init() {
    await loadState();
    bindEvents();
    render();
  }

  function bindEvents() {
    els.addTab.addEventListener("click", onAddTab);
    els.editTab.addEventListener("click", openEditDrawer);
    els.closeEdit.addEventListener("click", closeEditDrawer);
    els.editForm.addEventListener("submit", onSaveTab);
    els.deleteTab.addEventListener("click", onDeleteTab);
    els.resetTabs.addEventListener("click", onResetTabs);
    els.fetchBtn.addEventListener("click", onFetch);
    els.sortMode.addEventListener("change", () => {
      sortMode = els.sortMode.value;
      renderPosts();
    });
    els.statusFilter.addEventListener("change", () => {
      statusFilter = els.statusFilter.value;
      renderPosts();
    });
    els.resultSearch.addEventListener("input", () => {
      searchText = els.resultSearch.value;
      renderPosts();
    });
    els.blockManagerBtn.addEventListener("click", () => {
      viewMode = viewMode === "blocks" ? "posts" : "blocks";
      render();
    });
    els.closeBlocks.addEventListener("click", () => {
      viewMode = "posts";
      render();
    });
    els.blockForm.addEventListener("submit", onManualBlock);
    els.unblockAll.addEventListener("click", onUnblockAll);
    els.exportBtn.addEventListener("click", onExport);
    els.importFile.addEventListener("change", onImport);
    els.editDrawer.addEventListener("click", (event) => {
      if (event.target === els.editDrawer) closeEditDrawer();
    });
    els.lightboxClose.addEventListener("click", closeLightbox);
    els.lightbox.addEventListener("click", (event) => {
      if (event.target === els.lightbox) closeLightbox();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") closeLightbox();
    });
  }

  async function loadState() {
    const stored = await storageGet([
      "tabs",
      "activeTabId",
      "blockedUsers",
      "handledPostIds",
      "likedPostIds",
      "resultsByTab",
    ]);
    const fallback = core.emptyState();
    state.tabs =
      Array.isArray(stored.tabs) && stored.tabs.length
        ? core.migrateStoredTabs(stored.tabs)
        : fallback.tabs;
    state.activeTabId = state.tabs.some((tab) => tab.id === stored.activeTabId)
      ? stored.activeTabId
      : state.tabs[0].id;
    state.blockedUsers = Array.isArray(stored.blockedUsers)
      ? stored.blockedUsers.map(core.normalizeBlockedUser).filter(Boolean)
      : [];
    state.handledPostIds = core.normalizeIdMap(stored.handledPostIds);
    state.likedPostIds = core.normalizeIdMap(stored.likedPostIds);
    state.resultsByTab = normalizeResultsByTab(stored.resultsByTab);
    if (!Array.isArray(stored.tabs) || !stored.tabs.length) {
      await persist();
    } else {
      await persist();
    }
  }

  async function persist() {
    await storageSet({
      tabs: state.tabs,
      activeTabId: state.activeTabId,
      blockedUsers: state.blockedUsers,
      handledPostIds: state.handledPostIds,
      likedPostIds: state.likedPostIds,
      resultsByTab: state.resultsByTab,
    });
  }

  function activeTab() {
    return core.findTab(state.tabs, state.activeTabId) || state.tabs[0];
  }

  function normalizeResultsByTab(resultsByTab) {
    const src = resultsByTab && typeof resultsByTab === "object" ? resultsByTab : {};
    const out = {};
    for (const [tabId, bucket] of Object.entries(src)) {
      const posts = bucket && Array.isArray(bucket.posts) ? bucket.posts : [];
      out[tabId] = Object.assign({}, bucket, {
        posts: posts.map((post) => core.normalizePost(post)),
      });
    }
    return out;
  }

  function currentResults() {
    const bucket = state.resultsByTab[state.activeTabId];
    return bucket && Array.isArray(bucket.posts) ? bucket.posts : [];
  }

  function render() {
    els.blockManagerBtn.textContent =
      "ブロック管理 (" + state.blockedUsers.length + ")";
    if (viewMode === "blocks") {
      els.postsView.classList.add("hidden");
      els.blockView.classList.remove("hidden");
      renderBlocks();
      return;
    }
    els.blockView.classList.add("hidden");
    els.postsView.classList.remove("hidden");
    renderTabs();
    renderToolbar();
    renderPosts();
  }

  function renderTabs() {
    els.tabList.innerHTML = "";
    for (const tab of state.tabs) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "tab" + (tab.id === state.activeTabId ? " active" : "");
      button.textContent = tab.name;
      button.addEventListener("click", async () => {
        state.activeTabId = tab.id;
        await persist();
        render();
      });
      els.tabList.appendChild(button);
    }
  }

  function renderToolbar() {
    const tab = activeTab();
    els.tabDescription.textContent = tab.description || "";
    els.openSearch.href = core.buildSearchUrl(tab.query, tab.searchMode);
    const bucket = state.resultsByTab[tab.id];
    if (fetching) {
      els.fetchStatus.textContent = "取得中… バックグラウンドでX検索を開いています";
    } else if (bucket && bucket.fetchedAt) {
      els.fetchStatus.textContent =
        bucket.posts.length +
        " 件取得 / " +
        formatLocalTime(bucket.fetchedAt) +
        " / " +
        (tab.searchMode === "top" ? "話題" : "最新");
    } else {
      els.fetchStatus.textContent = "未取得";
    }
    els.fetchBtn.disabled = fetching;
  }

  function renderPosts() {
    const tab = activeTab();
    const posts = core.filterPosts(currentResults(), {
      tab,
      blockedUsers: state.blockedUsers,
      handledPostIds: state.handledPostIds,
      likedPostIds: state.likedPostIds,
      searchText,
      statusFilter,
      sortMode,
    });

    els.postList.innerHTML = "";
    if (!currentResults().length) {
      els.postList.appendChild(
        emptyCard("まだ投稿がありません。「最新を取得」でこのタブの検索結果を読み込みます。")
      );
      return;
    }
    if (!posts.length) {
      els.postList.appendChild(
        emptyCard("条件に合う投稿がありません。除外・ブロック・検索条件を確認してください。")
      );
      return;
    }
    for (const post of posts) {
      els.postList.appendChild(renderPostCard(post));
    }
  }

  function renderPostCard(post) {
    const card = document.createElement("article");
    card.className = "card post-card" + (post.handled ? " handled" : "");

    const head = document.createElement("div");
    head.className = "card-head";
    const identity = document.createElement("div");
    identity.className = "identity";
    identity.appendChild(renderAvatar(post));
    const author = document.createElement("div");
    author.className = "author";
    author.innerHTML =
      "<strong></strong><span class='handle'></span><span class='time'></span>";
    author.querySelector("strong").textContent = post.authorName || post.authorHandle;
    author.querySelector(".handle").textContent = post.authorHandle;
    author.querySelector(".time").textContent =
      post.displayTime || formatLocalTime(post.timestamp);
    identity.appendChild(author);
    const score = document.createElement("span");
    score.className = "score-pill";
    score.textContent = "スコア " + post.score;
    head.appendChild(identity);
    head.appendChild(score);

    const text = document.createElement("p");
    text.className = "post-text";
    text.textContent = post.text || "(本文なし)";

    const mediaBlock = renderMedia(post);

    const badges = document.createElement("div");
    badges.className = "badges post-meta";
    for (const kw of post.matchedBoostKeywords || []) {
      const badge = document.createElement("span");
      badge.className = "badge";
      badge.textContent = kw;
      badges.appendChild(badge);
    }
    if (post.hasMedia) {
      const media = document.createElement("span");
      media.className = "media-pill";
      media.textContent = "メディアあり";
      badges.appendChild(media);
    }
    if (post.handled) {
      const handled = document.createElement("span");
      handled.className = "handled-pill";
      handled.textContent = "対応済み";
      badges.appendChild(handled);
    }

    const metrics = document.createElement("div");
    metrics.className = "metrics";
    metrics.textContent =
      "返信 " +
      post.replies +
      " ・ リポスト " +
      post.reposts +
      " ・ いいね " +
      post.likes;

    const actions = document.createElement("div");
    actions.className = "post-actions";
    actions.appendChild(actionButton("URLを開く", () => openPost(post.url)));
    actions.appendChild(actionButton("URLコピー", () => copyPostUrl(post.url)));
    actions.appendChild(
      actionButton("ユーザーをブロック", () => blockFromPost(post.authorHandle))
    );
    const liking = likingPostIds.has(String(post.id));
    const likeBtn = actionButton(
      liking ? "いいね中..." : post.liked ? "♥ いいね済み" : "♡ いいね",
      () => likePost(post)
    );
    likeBtn.classList.add("like-btn");
    if (post.liked) likeBtn.classList.add("liked");
    likeBtn.disabled = liking || post.liked;
    actions.appendChild(likeBtn);
    const handledBtn = actionButton(post.handled ? "未対応に戻す" : "対応済み", () =>
      toggleHandled(post.id)
    );
    actions.appendChild(handledBtn);

    card.appendChild(head);
    card.appendChild(text);
    if (mediaBlock) card.appendChild(mediaBlock);
    card.appendChild(badges);
    card.appendChild(metrics);
    card.appendChild(actions);
    return card;
  }

  function renderAvatar(post) {
    const wrap = document.createElement("div");
    wrap.className = "avatar";
    const monogram = document.createElement("span");
    monogram.className = "avatar-fallback";
    monogram.textContent = monogramLetter(post);
    wrap.appendChild(monogram);
    if (post.avatarUrl) {
      const img = document.createElement("img");
      img.src = post.avatarUrl;
      img.alt = "";
      img.width = 40;
      img.height = 40;
      img.referrerPolicy = "no-referrer";
      img.addEventListener("error", () => {
        img.remove();
        wrap.classList.add("is-fallback");
      });
      img.addEventListener("load", () => {
        wrap.classList.add("has-image");
      });
      wrap.appendChild(img);
    } else {
      wrap.classList.add("is-fallback");
    }
    return wrap;
  }

  function monogramLetter(post) {
    const source = String(post.authorName || post.authorHandle || "?").replace(/^@/, "");
    return source.charAt(0).toUpperCase() || "?";
  }

  function renderMedia(post) {
    const media = Array.isArray(post.media) ? post.media : [];
    if (!media.length) return null;
    const wrap = document.createElement("div");
    wrap.className = "media-block";
    const images = media.filter((item) => item.type === "image");
    const videos = media.filter((item) => item.type === "video" || item.type === "gif");
    if (images.length) {
      const grid = document.createElement("div");
      grid.className = "media-grid count-" + Math.min(images.length, 4);
      for (const item of images.slice(0, 4)) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "media-thumb";
        const img = document.createElement("img");
        img.src = item.url;
        img.alt = item.alt || "添付画像";
        img.referrerPolicy = "no-referrer";
        button.appendChild(img);
        button.addEventListener("click", () => openLightbox(item.url, post.url, item.alt));
        grid.appendChild(button);
      }
      wrap.appendChild(grid);
    }
    for (const item of videos) {
      wrap.appendChild(renderVideoItem(item, post.url));
    }
    return wrap;
  }

  function renderVideoItem(item, postUrl) {
    const box = document.createElement("div");
    box.className = "media-video";
    const playable = core.playableVideoUrl(item.videoUrl);
    if (playable) {
      const video = document.createElement("video");
      video.controls = true;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "metadata";
      video.referrerPolicy = "no-referrer";
      if (item.posterUrl) video.poster = item.posterUrl;
      video.src = playable;
      box.appendChild(video);
      return box;
    }

    const link = document.createElement("a");
    link.className = "video-fallback";
    link.href = postUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    if (item.posterUrl) {
      const img = document.createElement("img");
      img.src = item.posterUrl;
      img.alt = item.type === "gif" ? "GIFプレビュー" : "動画プレビュー";
      img.referrerPolicy = "no-referrer";
      link.appendChild(img);
    } else {
      const empty = document.createElement("div");
      empty.className = "video-fallback-empty";
      link.appendChild(empty);
    }
    const badge = document.createElement("span");
    badge.className = "play-badge";
    badge.textContent = item.type === "gif" ? "▶ GIF / Xで再生" : "▶ 動画 / Xで再生";
    link.appendChild(badge);
    box.appendChild(link);
    return box;
  }

  function openLightbox(imageUrl, postUrl, alt) {
    els.lightboxImage.src = imageUrl;
    els.lightboxImage.alt = alt || "添付画像";
    els.lightboxOpenPost.href = postUrl || "#";
    els.lightbox.classList.remove("hidden");
    els.lightbox.setAttribute("aria-hidden", "false");
  }

  function closeLightbox() {
    if (!els.lightbox || els.lightbox.classList.contains("hidden")) return;
    els.lightbox.classList.add("hidden");
    els.lightbox.setAttribute("aria-hidden", "true");
    els.lightboxImage.removeAttribute("src");
  }

  function renderBlocks() {
    els.blockCountLabel.textContent = state.blockedUsers.length + " 件";
    els.blockList.innerHTML = "";
    if (!state.blockedUsers.length) {
      els.blockList.appendChild(
        emptyCard("ブロック中のユーザーはいません。投稿カードか、上のフォームから追加できます。")
      );
      return;
    }
    for (const entry of state.blockedUsers) {
      const item = document.createElement("article");
      item.className = "card block-item";
      const info = document.createElement("div");
      const handle = document.createElement("strong");
      handle.textContent = entry.handle;
      const meta = document.createElement("div");
      meta.className = "muted";
      meta.textContent =
        "ブロック日時: " +
        formatLocalTime(entry.blockedAt) +
        (entry.note ? " / メモ: " + entry.note : "");
      info.appendChild(handle);
      info.appendChild(meta);
      const unblock = actionButton("ブロック解除", () => unblockHandle(entry.handle));
      item.appendChild(info);
      item.appendChild(unblock);
      els.blockList.appendChild(item);
    }
  }

  function emptyCard(message) {
    const card = document.createElement("div");
    card.className = "card empty";
    card.textContent = message;
    return card;
  }

  function actionButton(label, onClick) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn";
    button.textContent = label;
    button.addEventListener("click", onClick);
    return button;
  }

  async function onAddTab() {
    const tab = core.createTab({ name: "新しいタブ" });
    state.tabs = state.tabs.concat([tab]);
    state.activeTabId = tab.id;
    await persist();
    render();
    openEditDrawer();
  }

  function openEditDrawer() {
    const tab = activeTab();
    els.editName.value = tab.name;
    els.editDescription.value = tab.description;
    els.editQuery.value = tab.query;
    els.editSearchMode.value = tab.searchMode;
    els.editBoost.value = (tab.boostKeywords || []).join(", ");
    els.editExclude.value = (tab.excludeKeywords || []).join(", ");
    els.editScroll.value = String(tab.scrollCount);
    els.editDrawer.classList.remove("hidden");
    els.editDrawer.setAttribute("aria-hidden", "false");
  }

  function closeEditDrawer() {
    els.editDrawer.classList.add("hidden");
    els.editDrawer.setAttribute("aria-hidden", "true");
  }

  async function onSaveTab(event) {
    event.preventDefault();
    state.tabs = core.updateTab(state.tabs, state.activeTabId, {
      name: els.editName.value,
      description: els.editDescription.value,
      query: els.editQuery.value,
      searchMode: els.editSearchMode.value,
      boostKeywords: els.editBoost.value,
      excludeKeywords: els.editExclude.value,
      scrollCount: els.editScroll.value,
    });
    await persist();
    closeEditDrawer();
    render();
    showToast("タブ設定を保存しました");
  }

  async function onDeleteTab() {
    const tab = activeTab();
    if (!confirm("タブ「" + tab.name + "」を削除しますか？")) return;
    state.tabs = core.deleteTab(state.tabs, tab.id);
    if (!state.tabs.some((item) => item.id === state.activeTabId)) {
      state.activeTabId = state.tabs[0].id;
    }
    await persist();
    closeEditDrawer();
    render();
  }

  async function onResetTabs() {
    if (!confirm("目的タブを初期状態の2件に戻しますか？")) return;
    state.tabs = core.resetDefaultTabs();
    state.activeTabId = state.tabs[0].id;
    await persist();
    closeEditDrawer();
    render();
    showToast("初期タブに戻しました");
  }

  async function onFetch() {
    const tab = activeTab();
    if (!tab.query) {
      showBanner("検索クエリが空です。タブを編集してクエリを入力してください。", true);
      return;
    }
    if (!globalThis.chrome || !chrome.runtime || !chrome.runtime.sendMessage) {
      showBanner(
        "この画面はChrome拡張機能として開いてください。chrome://extensions から読み込んだあと、ツールバーのアイコンをクリックします。",
        true
      );
      return;
    }

    fetching = true;
    hideBanner();
    renderToolbar();
    try {
      const result = await chrome.runtime.sendMessage({
        type: "FETCH_POSTS",
        query: tab.query,
        searchMode: tab.searchMode,
        scrollCount: tab.scrollCount,
      });
      if (!result || !result.ok) {
        showBanner(
          (result && result.message) || "投稿の取得に失敗しました。",
          true
        );
        return;
      }
      state.resultsByTab[tab.id] = {
        fetchedAt: result.fetchedAt,
        posts: core.dedupePosts(result.posts || []).map((post) => core.normalizePost(post)),
        searchUrl: result.searchUrl,
      };
      await persist();
      showToast(result.posts.length + " 件の投稿を取得しました");
    } catch (error) {
      showBanner("投稿の取得に失敗しました: " + error.message, true);
    } finally {
      fetching = false;
      render();
    }
  }

  function openPost(url) {
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function copyPostUrl(url) {
    try {
      await navigator.clipboard.writeText(url);
      showToast("URLをコピーしました");
    } catch (_error) {
      const area = document.createElement("textarea");
      area.value = url;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
      showToast("URLをコピーしました");
    }
  }

  async function blockFromPost(handle) {
    const normalized = core.normalizeHandle(handle);
    if (!normalized) return;
    state.blockedUsers = core.blockUser(state.blockedUsers, normalized);
    lastBlockedHandle = normalized;
    await persist();
    render();
    showToast(normalized + " をブロックしました", "元に戻す", undoLastBlock);
  }

  async function undoLastBlock() {
    if (!lastBlockedHandle) return;
    state.blockedUsers = core.unblockUser(state.blockedUsers, lastBlockedHandle);
    lastBlockedHandle = "";
    await persist();
    render();
    showToast("ブロックを取り消しました");
  }

  async function likePost(post) {
    const postId = String(post.id);
    if (likingPostIds.has(postId) || core.isLiked(postId, state.likedPostIds)) {
      return;
    }
    if (!globalThis.chrome || !chrome.runtime || !chrome.runtime.sendMessage) {
      showBanner(
        "この画面はChrome拡張機能として開いてください。chrome://extensions から読み込んだあと、ツールバーのアイコンをクリックします。",
        true
      );
      return;
    }

    likingPostIds.add(postId);
    hideBanner();
    renderPosts();
    try {
      const result = await chrome.runtime.sendMessage({
        type: "LIKE_POST",
        postId,
        url: post.url,
      });
      if (!result || !result.ok) {
        showBanner(
          (result && result.message) || "いいねに失敗しました。",
          true
        );
        return;
      }
      state.likedPostIds = core.setLiked(state.likedPostIds, postId, true);
      if (!result.alreadyLiked) {
        incrementStoredLikes(postId);
      }
      await persist();
      showBanner(result.alreadyLiked ? "すでにいいね済みです" : "いいねしました", false);
      showToast(result.alreadyLiked ? "すでにいいね済みです" : "いいねしました");
    } catch (error) {
      showBanner("いいねに失敗しました: " + error.message, true);
    } finally {
      likingPostIds.delete(postId);
      render();
    }
  }

  function incrementStoredLikes(postId) {
    for (const bucket of Object.values(state.resultsByTab || {})) {
      if (!bucket || !Array.isArray(bucket.posts)) continue;
      for (const item of bucket.posts) {
        if (String(item.id) === String(postId)) {
          item.likes = (Number(item.likes) || 0) + 1;
        }
      }
    }
  }

  async function toggleHandled(postId) {
    const next = !core.isHandled(postId, state.handledPostIds);
    state.handledPostIds = core.setHandled(state.handledPostIds, postId, next);
    await persist();
    renderPosts();
  }

  async function onManualBlock(event) {
    event.preventDefault();
    const handle = core.normalizeHandle(els.blockHandle.value);
    if (!handle) {
      showToast("有効な @handle を入力してください");
      return;
    }
    state.blockedUsers = core.blockUser(
      state.blockedUsers,
      handle,
      els.blockNote.value
    );
    els.blockHandle.value = "";
    els.blockNote.value = "";
    await persist();
    render();
    showToast(handle + " をブロックしました");
  }

  async function unblockHandle(handle) {
    state.blockedUsers = core.unblockUser(state.blockedUsers, handle);
    await persist();
    render();
    showToast(core.normalizeHandle(handle) + " のブロックを解除しました");
  }

  async function onUnblockAll() {
    if (!state.blockedUsers.length) return;
    if (!confirm("ブロック中のユーザーをすべて解除しますか？")) return;
    state.blockedUsers = core.unblockAllUsers();
    await persist();
    render();
    showToast("すべてのブロックを解除しました");
  }

  function onExport() {
    const payload = core.exportBackup(state);
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "x-viewer-backup.json";
    a.click();
    URL.revokeObjectURL(url);
    showToast("JSONを書き出しました");
  }

  async function onImport(event) {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const imported = core.importBackup(text);
      state.tabs = imported.tabs;
      state.activeTabId = imported.activeTabId;
      state.blockedUsers = imported.blockedUsers;
      state.handledPostIds = imported.handledPostIds;
      state.likedPostIds = imported.likedPostIds || {};
      await persist();
      render();
      showToast("JSONを読み込みました");
    } catch (error) {
      showBanner("JSONの読み込みに失敗しました: " + error.message, true);
    }
  }

  function showBanner(message, isError) {
    els.banner.textContent = message;
    els.banner.classList.remove("hidden");
    els.banner.classList.toggle("error", Boolean(isError));
  }

  function hideBanner() {
    els.banner.classList.add("hidden");
    els.banner.textContent = "";
  }

  function showToast(message, actionLabel, actionFn) {
    els.toast.innerHTML = "";
    const text = document.createElement("span");
    text.textContent = message;
    els.toast.appendChild(text);
    if (actionLabel && actionFn) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = actionLabel;
      button.addEventListener("click", () => {
        hideToast();
        actionFn();
      });
      els.toast.appendChild(button);
    }
    els.toast.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, 4200);
  }

  function hideToast() {
    els.toast.classList.add("hidden");
  }

  function formatLocalTime(value) {
    const ms = Date.parse(value);
    if (!Number.isFinite(ms)) return value || "";
    return new Date(ms).toLocaleString("ja-JP");
  }

  function storageGet(keys) {
    if (hasChromeStorage) {
      return chrome.storage.local.get(keys);
    }
    const out = {};
    for (const key of keys) {
      const raw = localStorage.getItem("xviewer:" + key);
      out[key] = raw ? JSON.parse(raw) : undefined;
    }
    return Promise.resolve(out);
  }

  function storageSet(values) {
    if (hasChromeStorage) {
      return chrome.storage.local.set(values);
    }
    for (const [key, value] of Object.entries(values)) {
      localStorage.setItem("xviewer:" + key, JSON.stringify(value));
    }
    return Promise.resolve();
  }
})();
