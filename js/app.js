/* レシピアドオンメーカー UI */
(function () {
  "use strict";
  const RM = window.RM;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
  const STORE_KEY = "rcm.project.v1";

  /* ---------- 状態 ---------- */
  const state = {
    project: null,
    active: 0,
    slot: null, // { kind, index }
    brush: null,
    paint: false,
    search: "",
    source: "all",
    limit: 300,
    iconBlob: null
  };

  function defaultProject() {
    const p = {
      pack: {
        name: "My Recipes",
        description: "レシピアドオンメーカーで作成",
        namespace: "myrecipes",
        author: "",
        version: "1.0.0",
        minEngine: "1.21.0",
        formatVersion: "1.20.80",
        uuidHeader: RM.uuid(),
        uuidModule: RM.uuid(),
        icon: null
      },
      recipes: [],
      addons: [],
      customItems: []
    };
    const r = RM.newRecipe("shaped", p.pack.namespace, 1);
    r.name = "example_diamond_from_coal";
    r.grid = Array.from({ length: 9 }, () => ({ item: "minecraft:coal_block" }));
    r.result = { item: "minecraft:diamond" };
    p.recipes.push(r);
    return p;
  }

  function load() {
    try {
      const s = localStorage.getItem(STORE_KEY);
      if (s) {
        const p = JSON.parse(s);
        if (p && p.pack && Array.isArray(p.recipes)) return normalize(p);
      }
    } catch (e) { /* ストレージ不可 */ }
    return defaultProject();
  }
  function normalize(p) {
    p.addons = p.addons || [];
    p.customItems = p.customItems || [];
    p.recipes.forEach((r) => {
      const base = RM.newRecipe(r.type || "shaped", p.pack.namespace, 1);
      for (const k of Object.keys(base)) if (r[k] === undefined) r[k] = base[k];
    });
    return p;
  }
  let saveTimer = null;
  function flushSave() {
    if (saveTimer === null) return;
    clearTimeout(saveTimer);
    saveTimer = null;
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state.project)); }
    catch (e) { toast("ブラウザへの自動保存に失敗しました（容量不足の可能性）"); }
  }
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSave, 250);
  }
  window.addEventListener("pagehide", flushSave);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flushSave(); });

  /* ---------- アイテム登録簿 ---------- */
  let registry = new Map();
  let paletteItems = [];
  function rebuildRegistry() {
    registry = new Map();
    for (const [id, en, ja, stack] of window.VANILLA_ITEMS) {
      registry.set("minecraft:" + id, { id: "minecraft:" + id, name: ja || en, en, stack, source: "vanilla", srcName: "バニラ" });
    }
    for (const a of state.project.addons) {
      for (const it of a.items) {
        registry.set(it.id, { id: it.id, name: it.name || it.id.split(":")[1], en: "", stack: it.stack || 64, icon: it.icon, source: a.id, srcName: a.name, kind: it.kind });
      }
    }
    for (const it of state.project.customItems) {
      if (!registry.has(it.id)) registry.set(it.id, { id: it.id, name: it.name || it.id.split(":")[1], en: "", stack: it.stack || 64, source: "manual", srcName: "手入力" });
    }
    const tags = [];
    for (const [id, en, ja] of window.VANILLA_TAGS) tags.push({ tag: id, name: ja, en, source: "tags", srcName: "タグ" });
    for (const a of state.project.addons) for (const t of a.itemTags || []) if (!tags.find((x) => x.tag === t)) tags.push({ tag: t, name: t, en: "", source: "tags", srcName: a.name });
    const potions = window.POTION_TYPES.map(([id, ja]) => ({ id: "minecraft:potion_type:" + id, name: ja, en: id, stack: 1, source: "potion", srcName: "ポーション種" }));
    paletteItems = { items: [...registry.values()], tags, potions };
  }
  const lookup = (id) => registry.get(id) || null;

  /* ---------- 見た目の小物 ---------- */
  function hue(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
    return h % 360;
  }
  function shortLabel(name) {
    const s = String(name || "").replace(/[（(].*?[)）]/g, "").trim();
    if (s.length <= 6) return s;
    // 「ダイヤモンドの斧」→「ダイの斧」のように素材と種類の両方を残す
    const i = s.lastIndexOf("の");
    if (i > 0 && i < s.length - 1) return (s.slice(0, 2) + "の" + s.slice(i + 1)).slice(0, 7);
    if (/^[\x00-\x7f]+$/.test(s)) return s.slice(0, 6);
    return s.slice(0, 3) + s.slice(-3);
  }
  function chipHtml(ing, opts) {
    opts = opts || {};
    if (!ing) return "";
    if (ing.tag) {
      const t = paletteItems.tags.find((x) => x.tag === ing.tag);
      const label = t ? t.name : ing.tag.split(":").pop();
      return `<span class="chip tag" style="background:hsl(${hue(ing.tag)} 35% 38%)">#${esc(shortLabel(label))}</span>`;
    }
    const info = lookup(ing.item) || (ing.item && ing.item.startsWith("minecraft:potion_type:") ? paletteItems.potions.find((p) => p.id === ing.item) : null);
    if (info && info.icon) return `<img src="${info.icon}" alt="">`;
    const label = info ? info.name : ing.item.split(":").pop();
    const sat = info ? 38 : 0;
    return `<span class="chip" style="background:hsl(${hue(ing.item)} ${sat}% 40%)">${esc(shortLabel(label))}</span>`;
  }
  function nameOf(ing) {
    if (!ing) return "";
    if (ing.tag) {
      const t = paletteItems.tags.find((x) => x.tag === ing.tag);
      return (t ? t.name : ing.tag) + "（タグ）";
    }
    const info = lookup(ing.item) || paletteItems.potions.find((p) => p.id === ing.item);
    return info ? info.name : ing.item;
  }
  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  let toastTimer;
  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
  }
  function download(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  /* ---------- スロット操作 ---------- */
  const cur = () => state.project.recipes[state.active] || null;

  function getSlot(r, s) {
    if (!r || !s) return null;
    switch (s.kind) {
      case "grid": return r.grid[s.index];
      case "ing": return r.ingredients[s.index];
      case "extra": return r.extraResults[s.index] || null;
      case "unlock": return null;
      default: return r[s.kind] || null;
    }
  }
  function setSlot(r, s, val) {
    if (!r || !s) return;
    switch (s.kind) {
      case "grid": r.grid[s.index] = val; break;
      case "ing": r.ingredients[s.index] = val; break;
      case "extra":
        if (val) r.extraResults[s.index] = Object.assign({ count: (r.extraResults[s.index] || {}).count || 1 }, val, { tag: undefined });
        else r.extraResults.splice(s.index, 1);
        break;
      case "unlock":
        if (val && val.item && !r.unlock.items.find((u) => u.item === val.item)) r.unlock.items.push({ item: val.item });
        break;
      default:
        r[s.kind] = val;
    }
    if (s.kind === "result" && val && /^recipe_\d+$/.test(r.name) && val.item) {
      const base = val.item.split(":").pop().replace(/[^a-z0-9_]/g, "_");
      let name = base, n = 2;
      while (state.project.recipes.some((x) => x !== r && x.name === name)) name = `${base}_${n++}`;
      r.name = name;
    }
  }
  const tagAllowed = (s) => s && (s.kind === "grid" || s.kind === "ing");

  function pickItem(entry) {
    // entry: { item } | { tag }
    state.brush = entry;
    const r = cur();
    if (!r) return;
    if (!state.slot) {
      state.slot = firstSlot(r);
    }
    if (entry.tag && !tagAllowed(state.slot)) {
      toast("タグは定形・不定形クラフトの材料にだけ使えます");
      renderEditor();
      renderPalette();
      return;
    }
    setSlot(r, state.slot, entry.tag ? { tag: entry.tag } : { item: entry.item });
    // 次の空きスロットへ（グリッド系のみ）
    if (state.slot.kind === "ing") {
      const next = r.ingredients.findIndex((x) => !x);
      if (next >= 0) state.slot = { kind: "ing", index: next };
    }
    commit();
  }
  function firstSlot(r) {
    switch (r.type) {
      case "shaped": return { kind: "grid", index: Math.max(0, r.grid.findIndex((x) => !x)) };
      case "shapeless": return { kind: "ing", index: Math.max(0, r.ingredients.findIndex((x) => !x)) };
      case "smithing_transform": return { kind: "template" };
      default: return { kind: "input" };
    }
  }

  function commit() {
    save();
    renderList();
    renderEditor();
    renderPalette(true);
  }

  /* ---------- レシピ一覧 ---------- */
  function renderList() {
    const ul = $("#recipeList");
    const p = state.project;
    if (!p.recipes.length) {
      ul.innerHTML = `<li class="empty">「＋ 追加」からレシピを作りましょう</li>`;
    } else {
      ul.innerHTML = p.recipes.map((r, i) => {
        const v = RM.validateRecipe(r, p, lookup);
        const cls = v.errs.length ? "err" : v.warns.length ? "warn" : "";
        return `<li data-i="${i}" class="${i === state.active ? "active" : ""}" title="${esc(p.pack.namespace + ":" + r.name)}">
          <span class="dot ${cls}"></span>
          <span class="r-name">${esc(r.result ? nameOf(r.result) : r.name)}<br><span class="muted small">${esc(r.name)}</span></span>
          <span class="r-type">${RM.RECIPE_TYPES[r.type].short}</span></li>`;
      }).join("");
    }
    const errs = p.recipes.filter((r) => RM.validateRecipe(r, p, lookup).errs.length).length;
    $("#packSummary").innerHTML = `<strong>${esc(p.pack.name)}</strong><br>
      ${esc(p.pack.namespace)} · v${esc(p.pack.version)} · ${p.recipes.length} レシピ
      ${errs ? `<br><span style="color:var(--err)">エラーのあるレシピ: ${errs}</span>` : ""}`;
    const n = p.addons.length + (p.customItems.length ? 1 : 0);
    const b = $("#addonBadge");
    b.hidden = !n;
    b.textContent = n;
  }

  function addRecipe(type) {
    const p = state.project;
    const r = RM.newRecipe(type, p.pack.namespace, p.recipes.length + 1);
    let n = p.recipes.length + 1;
    while (p.recipes.some((x) => x.name === `recipe_${n}`)) n++;
    r.name = `recipe_${n}`;
    p.recipes.push(r);
    state.active = p.recipes.length - 1;
    state.slot = firstSlot(r);
    commit();
  }

  /* ---------- エディタ ---------- */
  function slotBtn(kind, index, ing, opts) {
    opts = opts || {};
    const s = state.slot;
    const active = s && s.kind === kind && (index === undefined || s.index === index);
    const title = ing ? `${nameOf(ing)}\n${ing.tag ? "#" + ing.tag : ing.item}${ing.data !== undefined && ing.data !== null && ing.data !== "" ? " (data " + ing.data + ")" : ""}\n右クリックで削除` : "空きスロット";
    const count = opts.count && opts.count > 1 ? `<span class="count">${opts.count}</span>` : "";
    const dm = ing && ing.data !== undefined && ing.data !== null && ing.data !== "" ? `<span class="data-mark">:${esc(ing.data)}</span>` : "";
    return `<button class="slot ${opts.result ? "result" : ""} ${active ? "active" : ""}" data-slot="${kind}" ${index !== undefined ? `data-index="${index}"` : ""} title="${esc(title)}" draggable="${ing ? "true" : "false"}" aria-label="${esc(ing ? nameOf(ing) : "空きスロット")}">${chipHtml(ing)}${count}${dm}</button>`;
  }
  function labeled(label, html) {
    return `<div class="slot-col">${html}<span class="slot-label">${label}</span></div>`;
  }

  function workbenchHtml(r) {
    const res = slotBtn("result", undefined, r.result, { result: true, count: r.resultCount });
    const tools = `<div class="wb-tools">
        <button class="btn btn-small ${state.paint ? "on" : ""}" data-action="toggle-paint" title="ONにすると、スロットをクリックするだけで選択中のアイテムを置けます">🖌 連続配置 ${state.paint ? "ON" : "OFF"}</button>
        <span class="brush">ブラシ: <span class="mini">${state.brush ? chipHtml(state.brush) : "—"}</span></span>
        <button class="btn btn-small" data-action="clear-grid">すべてクリア</button>
      </div>`;
    switch (r.type) {
      case "shaped":
      case "shapeless": {
        const arr = r.type === "shaped" ? r.grid : r.ingredients;
        const kind = r.type === "shaped" ? "grid" : "ing";
        const extras = r.type === "shaped" ? `<div class="wb-row" style="gap:8px">
            ${(r.extraResults || []).map((e, i) => labeled("追加 " + (i + 1), slotBtn("extra", i, e, { count: e.count }))).join("")}
            <button class="btn btn-small" data-action="add-extra" title="クラフト時にインベントリへ追加で渡されるアイテム">＋ 追加の完成品</button>
          </div>` : "";
        return `<div class="workbench">
          <div class="wb-title">${r.type === "shaped" ? "クラフト（定形）" : "クラフト（不定形・置き方自由）"}</div>
          <div class="wb-row">
            <div class="grid3">${arr.map((ing, i) => slotBtn(kind, i, ing)).join("")}</div>
            <span class="arrow"></span>
            ${res}
          </div>
          ${extras}
          ${tools}
        </div>`;
      }
      case "stonecutter":
        return `<div class="workbench"><div class="wb-title">石切台</div>
          <div class="wb-row">${labeled("材料", slotBtn("input", undefined, r.input))}<span class="arrow"></span>${labeled("完成品", res)}</div></div>`;
      case "furnace":
        return `<div class="workbench"><div class="wb-title">精錬</div>
          <div class="wb-row"><div class="slot-col">${slotBtn("input", undefined, r.input)}<span class="flame"></span><span class="slot-label">材料</span></div>
          <span class="arrow"></span>${labeled("完成品", res)}</div>
          <span class="slot-label">燃料・経験値・時間はゲーム側で固定です</span></div>`;
      case "smithing_transform":
        return `<div class="workbench"><div class="wb-title">鍛冶台（アップグレード）</div>
          <div class="wb-row">${labeled("鍛冶型", slotBtn("template", undefined, r.template))}<span class="plus">+</span>
          ${labeled("ベース", slotBtn("base", undefined, r.base))}<span class="plus">+</span>
          ${labeled("追加素材", slotBtn("addition", undefined, r.addition))}<span class="arrow"></span>
          ${labeled("完成品", slotBtn("result", undefined, r.result, { result: true }))}</div>
          <span class="slot-label">鍛冶型は minecraft:transform_templates タグ、追加素材は transform_materials タグが付いたアイテムのみ置けます</span></div>`;
      default:
        return `<div class="workbench"><div class="wb-title">${r.type === "brewing_mix" ? "醸造（ミックス）" : "醸造（容器：ポーション系を引き継ぐ）"}</div>
          <div class="wb-row">${labeled("材料（上）", slotBtn("reagent", undefined, r.reagent))}<span class="plus">+</span>
          ${labeled("入力（瓶）", slotBtn("input", undefined, r.input))}<span class="arrow"></span>
          ${labeled("出力", slotBtn("result", undefined, r.result, { result: true }))}</div>
          <span class="slot-label">右のリストの「ポーション種」から水入り瓶・奇妙なポーション等を選べます</span></div>`;
    }
  }

  function detailHtml(r) {
    const s = state.slot;
    if (!s || s.kind === "unlock") return "";
    const ing = getSlot(r, s);
    const labels = { grid: "グリッド", ing: "材料", result: "完成品", extra: "追加の完成品", input: "入力", reagent: "材料", template: "鍛冶型", base: "ベース", addition: "追加素材" };
    const where = labels[s.kind] + (s.index !== undefined ? ` #${s.index + 1}` : "");
    const supportsData = !["smithing_transform"].includes(r.type) && !(ing && ing.tag);
    const isResultCount = (s.kind === "result" && ["shaped", "shapeless", "stonecutter", "furnace"].includes(r.type)) || s.kind === "extra";
    const countVal = s.kind === "extra" ? (ing && ing.count) || 1 : r.resultCount;
    const idVal = ing ? (ing.tag ? "#" + ing.tag : ing.item) : "";
    return `<div class="detail">
      <div class="detail-title">
        <span class="mini slot" style="--s:40px">${chipHtml(ing)}</span>
        <div><strong>${esc(where)}：${ing ? esc(nameOf(ing)) : "空き"}</strong>
        <span class="muted small">${ing ? "" : "右のリストからアイテムを選ぶか、ID を直接入力してください"}</span></div>
      </div>
      <label class="field grow"><span>ID（# で始めるとタグ）</span>
        <input class="mono" id="slotId" value="${esc(idVal)}" placeholder="例：minecraft:stick / otheraddon:ruby / #minecraft:planks" list="idList"></label>
      ${supportsData ? `<label class="field"><span>データ値（任意）</span><input type="number" id="slotData" min="0" max="32767" value="${ing && ing.data !== undefined && ing.data !== null ? esc(ing.data) : ""}" placeholder="なし"></label>` : ""}
      ${isResultCount ? `<label class="field"><span>個数</span><input type="number" id="slotCount" min="1" max="64" value="${esc(countVal)}"></label>` : ""}
      <button class="btn btn-small" data-action="apply-id">反映</button>
      <button class="btn btn-small btn-danger" data-action="clear-slot" ${ing ? "" : "disabled"}>クリア</button>
    </div>`;
  }

  function stationHtml(r) {
    const p = state.project;
    let opts = [];
    const fixed = r.type === "stonecutter" || r.type === "smithing_transform" || r.type.startsWith("brewing");
    if (fixed) {
      return `<div class="section"><h3>作業場所</h3><div class="chips"><span class="check"><input type="checkbox" checked disabled>${esc(r.tags.join(", "))}</span></div></div>`;
    }
    if (r.type === "furnace") opts = window.STATION_TAGS.furnace.map(([t, l]) => ({ t, l }));
    else {
      opts = window.STATION_TAGS.crafting.filter(([t]) => t === "crafting_table").map(([t, l]) => ({ t, l }));
      for (const a of p.addons) for (const c of a.craftingTags || []) if (!opts.find((o) => o.t === c.tag)) opts.push({ t: c.tag, l: (c.tableName || c.blockId) + `（${a.name}）` });
    }
    const extra = r.tags.filter((t) => !opts.find((o) => o.t === t));
    return `<div class="section"><h3>作業場所（tags）</h3>
      <div class="chips">
        ${opts.map((o) => `<label class="check"><input type="checkbox" data-tag="${esc(o.t)}" ${r.tags.includes(o.t) ? "checked" : ""}>${esc(o.l)} <span class="muted">${esc(o.t)}</span></label>`).join("")}
        ${extra.map((t) => `<span class="pill">${esc(t)}<button data-action="remove-tag" data-tag="${esc(t)}" title="削除">×</button></span>`).join("")}
      </div>
      ${r.type !== "furnace" ? `<div class="row" style="justify-content:flex-start;margin-top:8px">
        <input id="customTag" placeholder="カスタム作業台のタグを入力" style="width:240px">
        <button class="btn btn-small" data-action="add-tag">タグを追加</button></div>
        <p class="hint small">カスタム作業台ブロックを持つアドオンを読み込むと、そのタグがここに自動で出ます。</p>` : ""}
    </div>`;
  }

  function optionsHtml(r) {
    const crafting = ["shaped", "shapeless", "stonecutter"].includes(r.type);
    let html = "";
    if (crafting) {
      const u = r.unlock;
      html += `<div class="section"><h3>レシピブックでの解放条件（unlock）</h3>
        <select id="unlockMode">
          <option value="auto" ${u.mode === "auto" ? "selected" : ""}>材料のどれかを手に入れたら解放（おすすめ）</option>
          <option value="context" ${u.mode === "context" ? "selected" : ""}>条件で解放</option>
          <option value="custom" ${u.mode === "custom" ? "selected" : ""}>指定したアイテムを手に入れたら解放</option>
          <option value="none" ${u.mode === "none" ? "selected" : ""}>unlock を書かない（古い形式）</option>
        </select>
        ${u.mode === "context" ? `<select id="unlockContext" style="margin-left:6px">
          <option value="AlwaysUnlocked" ${u.context === "AlwaysUnlocked" ? "selected" : ""}>最初から解放（AlwaysUnlocked）</option>
          <option value="PlayerInWater" ${u.context === "PlayerInWater" ? "selected" : ""}>水に入ったら（PlayerInWater）</option>
          <option value="PlayerHasManyItems" ${u.context === "PlayerHasManyItems" ? "selected" : ""}>インベントリが埋まってきたら（PlayerHasManyItems）</option>
        </select>` : ""}
        ${u.mode === "custom" ? `<div class="unlock-items">
          ${u.items.map((it, i) => `<span class="pill">${esc(nameOf(it))} <code>${esc(it.item)}</code><button data-action="remove-unlock" data-i="${i}" title="削除">×</button></span>`).join("")}
          <button class="btn btn-small ${state.slot && state.slot.kind === "unlock" ? "on" : ""}" data-action="pick-unlock">${state.slot && state.slot.kind === "unlock" ? "右のリストから選んでください…" : "＋ アイテムを追加"}</button>
        </div>` : ""}
        ${u.mode === "none" ? `<p class="hint small">format_version 1.20.10 以降は unlock が無いとコンテンツログに警告が出る場合があります。</p>` : ""}
      </div>`;
    }
    html += `<details class="section"><summary>詳細オプション</summary><div class="opts" style="margin-top:10px">`;
    if (r.type === "shaped") {
      html += `<label class="opt-line"><input type="checkbox" id="optFixed" ${r.fixedPosition ? "checked" : ""}><span>置く位置を固定する<small>空白も含めて 3×3 そのままで判定します。OFF なら形さえ合えばグリッドのどこでも OK。</small></span></label>
        <label class="opt-line"><input type="checkbox" id="optSym" ${r.assumeSymmetry !== false ? "checked" : ""}><span>左右反転でもクラフトできる<small>assume_symmetry（1.20.80 以降）。OFF にすると左右反転した形を受け付けません。</small></span></label>`;
    }
    if (crafting) {
      html += `<label class="field"><span>priority（小さいほど優先）</span><input type="number" id="optPriority" value="${esc(r.priority)}" placeholder="0"></label>
        <label class="field"><span>group（任意）</span><input id="optGroup" value="${esc(r.group)}"></label>`;
    }
    html += `<div class="field"><span>このレシピの操作</span><div class="row" style="justify-content:flex-start">
        <button class="btn btn-small" data-action="dup-recipe">複製</button>
        <button class="btn btn-small btn-danger" data-action="del-recipe">削除</button></div></div>`;
    html += `</div></details>`;
    return html;
  }

  function highlightJson(s) {
    return esc(s).replace(/(&quot;(?:[^&]|&(?!quot;))*?&quot;)(\s*:)?|\b(-?\d+(?:\.\d+)?)\b|\b(true|false|null)\b/g, (m, str, colon, num, bool) => {
      if (str) return colon ? `<span class="j-key">${str}</span>${colon}` : `<span class="j-str">${str}</span>`;
      if (num) return `<span class="j-num">${num}</span>`;
      return `<span class="j-bool">${bool}</span>`;
    });
  }

  function renderEditor() {
    const el = $("#editor");
    const r = cur();
    if (!r) {
      el.innerHTML = `<div class="editor-inner"><div class="empty" style="padding:60px 20px">
        <p>まだレシピがありません。</p><p class="muted">左上の「＋ 追加」からレシピの種類を選んでください。</p></div></div>`;
      return;
    }
    const p = state.project;
    const v = RM.validateRecipe(r, p, lookup);
    const json = JSON.stringify(RM.recipeToJson(r, p), null, 2);
    const typeOpts = Object.entries(RM.RECIPE_TYPES).map(([k, t]) => `<option value="${k}" ${k === r.type ? "selected" : ""}>${t.label}</option>`).join("");
    el.innerHTML = `<div class="editor-inner">
      <div class="editor-top">
        <label class="field"><span>種類</span><select class="type-select" id="recipeType">${typeOpts}</select></label>
        <label class="field"><span>レシピ ID</span><span class="id-input"><span class="ns">${esc(p.pack.namespace)}:</span><input id="recipeName" value="${esc(r.name)}" spellcheck="false"></span></label>
      </div>
      ${workbenchHtml(r)}
      ${detailHtml(r)}
      ${stationHtml(r)}
      ${optionsHtml(r)}
      <ul class="issues">
        ${v.errs.map((e) => `<li class="e">✖ ${esc(e)}</li>`).join("")}
        ${v.warns.map((e) => `<li class="w">⚠ ${esc(e)}</li>`).join("")}
        ${!v.errs.length && !v.warns.length ? `<li class="ok">✔ 問題は見つかりませんでした</li>` : ""}
      </ul>
      <div class="json-box">
        <div class="json-tools"><span class="path">recipes/${esc(RM.fileNameFor(r))}</span>
          <span><button class="btn btn-small" data-action="copy-json">コピー</button>
          <button class="btn btn-small" data-action="dl-json">この JSON を保存</button></span></div>
        <pre id="jsonOut">${highlightJson(json)}</pre>
      </div>
    </div>
    <datalist id="idList"></datalist>`;
  }

  /* ---------- パレット ---------- */
  function renderSourceSelect() {
    const sel = $("#paletteSource");
    const p = state.project;
    const opts = [["all", "すべて"], ["vanilla", "バニラ"], ["tags", "アイテムタグ"], ["potion", "ポーション種（醸造用）"]];
    for (const a of p.addons) opts.push([a.id, "アドオン: " + a.name]);
    if (p.customItems.length) opts.push(["manual", "手入力したID"]);
    if (!opts.find((o) => o[0] === state.source)) state.source = "all";
    sel.innerHTML = opts.map(([v, l]) => `<option value="${esc(v)}" ${v === state.source ? "selected" : ""}>${esc(l)}</option>`).join("");
  }

  function renderPalette(keepScroll) {
    const ul = $("#palette");
    const scroll = ul.scrollTop;
    const q = state.search.trim().toLowerCase();
    let list;
    const src = state.source;
    if (src === "tags") list = paletteItems.tags.map((t) => ({ ...t, key: "#" + t.tag }));
    else if (src === "potion") list = paletteItems.potions.map((t) => ({ ...t, key: t.id }));
    else {
      list = paletteItems.items.filter((it) => src === "all" || it.source === src).map((t) => ({ ...t, key: t.id }));
      // アドオンのアイテムを先頭に
      if (src === "all") list.sort((a, b) => (a.source === "vanilla") - (b.source === "vanilla"));
    }
    if (q) {
      const terms = q.split(/\s+/);
      list = list.filter((it) => {
        const hay = `${it.name} ${it.en} ${it.id || ""} ${it.tag || ""}`.toLowerCase();
        return terms.every((t) => hay.includes(t));
      });
      // 完全一致・前方一致を優先
      const score = (it) => {
        const n = (it.name || "").toLowerCase(), id = (it.id || it.tag || "").split(":").pop();
        if (n === q || id === q) return 0;
        if (n.startsWith(q) || id.startsWith(q)) return 1;
        return 2;
      };
      list.sort((a, b) => score(a) - score(b));
    }
    $("#paletteCount").textContent = `${list.length} 件`;
    const shown = list.slice(0, state.limit);
    const brushKey = state.brush ? (state.brush.tag ? "#" + state.brush.tag : state.brush.item) : "";
    ul.innerHTML = shown.map((it) => {
      const ing = it.tag ? { tag: it.tag } : { item: it.id };
      const idText = it.tag ? "#" + it.tag : it.id;
      const srcBadge = it.source !== "vanilla" && it.source !== "tags" && it.source !== "potion" ? `<span class="src" title="${esc(it.srcName)}">${esc(it.srcName)}</span>` : "";
      return `<li draggable="true" data-key="${esc(idText)}" class="${idText === brushKey ? "picked" : ""}" title="${esc(it.name)}\n${esc(idText)}">
        <span class="mini">${chipHtml(ing)}</span>
        <span class="p-text"><div class="p-name">${esc(it.name)}${it.en && it.en !== it.name ? ` <span class="muted small">${esc(it.en)}</span>` : ""}</div><div class="p-id">${esc(idText)}</div></span>
        ${srcBadge}</li>`;
    }).join("") + (list.length > shown.length ? `<li class="more" data-action="more">さらに表示（残り ${list.length - shown.length} 件）</li>` : "")
      + (!list.length ? `<li class="more">見つかりません。ID を直接入力するか、アドオンを読み込んでください。</li>` : "");
    if (keepScroll) ul.scrollTop = scroll;
  }

  function entryFromKey(key) {
    return key.startsWith("#") ? { tag: key.slice(1) } : { item: key };
  }

  /* ---------- イベント ---------- */
  function bind() {
    document.addEventListener("click", onClick);
    document.addEventListener("contextmenu", (e) => {
      const s = e.target.closest(".slot[data-slot]");
      if (!s) return;
      e.preventDefault();
      const slot = slotFromEl(s);
      setSlot(cur(), slot, null);
      state.slot = slot.kind === "extra" ? null : slot;
      commit();
    });
    document.addEventListener("keydown", (e) => {
      if ((e.key === "Delete" || e.key === "Backspace") && state.slot && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) {
        e.preventDefault();
        setSlot(cur(), state.slot, null);
        commit();
      }
      if (e.key === "Escape") closeMenus();
    });

    // 入力系
    document.addEventListener("change", onChange);
    document.addEventListener("input", (e) => {
      if (e.target.id === "paletteSearch") {
        state.search = e.target.value;
        state.limit = 300;
        renderPalette();
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && e.target.id === "slotId") { e.preventDefault(); applyId(); }
      if (e.key === "Enter" && e.target.id === "customTag") { e.preventDefault(); addCustomTag(); }
    });
    document.addEventListener("focusin", (e) => {
      if (e.target.id === "slotId") fillDatalist(e.target.value);
    });
    document.addEventListener("input", (e) => {
      if (e.target.id === "slotId") fillDatalist(e.target.value);
    });

    // ドラッグ＆ドロップ
    document.addEventListener("dragstart", (e) => {
      const li = e.target.closest && e.target.closest(".palette li[data-key]");
      const s = e.target.closest && e.target.closest(".slot[data-slot]");
      if (li) e.dataTransfer.setData("text/x-rcm-item", li.dataset.key);
      else if (s) e.dataTransfer.setData("text/x-rcm-slot", JSON.stringify(slotFromEl(s)));
      e.dataTransfer.effectAllowed = "copyMove";
    });
    document.addEventListener("dragover", (e) => {
      const s = e.target.closest && e.target.closest(".slot[data-slot]");
      if (s && (e.dataTransfer.types.includes("text/x-rcm-item") || e.dataTransfer.types.includes("text/x-rcm-slot"))) {
        e.preventDefault();
        s.classList.add("drop-over");
      }
    });
    document.addEventListener("dragleave", (e) => {
      const s = e.target.closest && e.target.closest(".slot");
      if (s) s.classList.remove("drop-over");
    });
    document.addEventListener("drop", (e) => {
      const s = e.target.closest && e.target.closest(".slot[data-slot]");
      if (!s) return;
      e.preventDefault();
      const target = slotFromEl(s);
      const r = cur();
      const key = e.dataTransfer.getData("text/x-rcm-item");
      const from = e.dataTransfer.getData("text/x-rcm-slot");
      if (key) {
        state.slot = target;
        pickItem(entryFromKey(key));
        return;
      }
      if (from) {
        const src = JSON.parse(from);
        const val = getSlot(r, src);
        if (!val || (val.tag && !tagAllowed(target))) return;
        const copy = e.ctrlKey || e.altKey || e.metaKey;
        const prev = getSlot(r, target);
        setSlot(r, target, { ...val, count: undefined });
        if (!copy && !(src.kind === target.kind && src.index === target.index)) {
          if (src.kind === target.kind && (src.kind === "grid" || src.kind === "ing")) setSlot(r, src, prev ? { ...prev } : null);
          else if (src.kind !== "result" && src.kind !== "extra") setSlot(r, src, null);
        }
        state.slot = target;
        commit();
      }
    });

    // パレット検索・ソース
    $("#paletteSource").addEventListener("change", (e) => {
      state.source = e.target.value;
      state.limit = 300;
      renderPalette();
    });

    // アドオン読込
    const dz = $("#dropzone");
    ["dragenter", "dragover"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("over"); }));
    ["dragleave", "drop"].forEach((ev) => dz.addEventListener(ev, () => dz.classList.remove("over")));
    dz.addEventListener("drop", async (e) => {
      e.preventDefault();
      const files = await filesFromDrop(e.dataTransfer);
      importAddon(files);
    });
    $("#addonFiles").addEventListener("change", (e) => { importAddon([...e.target.files]); e.target.value = ""; });
    $("#addonFolder").addEventListener("change", (e) => { importAddon([...e.target.files]); e.target.value = ""; });
    $("#manualForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const id = String(f.get("id")).trim();
      if (!state.project.customItems.find((x) => x.id === id)) state.project.customItems.push({ id, name: String(f.get("name") || "").trim(), stack: Number(f.get("stack")) || 64 });
      e.target.reset();
      afterRegistryChange();
      renderAddonDialog();
      toast(`${id} を追加しました`);
    });

    // パック設定
    $("#packForm").addEventListener("submit", onPackSubmit);
    $("#presetSelect").addEventListener("change", (e) => {
      const f = $("#packForm");
      const v = e.target.value;
      if (v === "compat") { f.elements.minEngine.value = "1.14.0"; f.elements.formatVersion.value = "1.12"; }
      if (v === "latest") { f.elements.minEngine.value = "1.21.0"; f.elements.formatVersion.value = "1.20.80"; }
    });
    $("#iconInput").addEventListener("change", onIconInput);
    $("#projectInput").addEventListener("change", onProjectInput);

    // ページ全体へのアドオンのドロップ
    window.addEventListener("dragover", (e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); });
    window.addEventListener("drop", async (e) => {
      if (!e.dataTransfer.types.includes("Files") || e.target.closest("#dropzone")) return;
      e.preventDefault();
      const files = await filesFromDrop(e.dataTransfer);
      if (!files.length) return;
      if (files.length === 1 && /\.json$/i.test(files[0].name)) return loadProjectFile(files[0]);
      openAddons();
      importAddon(files);
    });
  }

  async function filesFromDrop(dt) {
    const out = [];
    const items = [...(dt.items || [])].map((i) => (i.webkitGetAsEntry ? i.webkitGetAsEntry() : null)).filter(Boolean);
    if (!items.length) return [...dt.files];
    async function walk(entry, path) {
      if (entry.isFile) {
        const f = await new Promise((res, rej) => entry.file(res, rej));
        Object.defineProperty(f, "webkitRelativePath", { value: path + f.name });
        out.push(f);
      } else if (entry.isDirectory) {
        const reader = entry.createReader();
        let batch;
        do {
          batch = await new Promise((res, rej) => reader.readEntries(res, rej));
          for (const e of batch) await walk(e, path + entry.name + "/");
        } while (batch.length);
      }
    }
    for (const e of items) await walk(e, "");
    return out;
  }

  function slotFromEl(el) {
    const s = { kind: el.dataset.slot };
    if (el.dataset.index !== undefined) s.index = Number(el.dataset.index);
    return s;
  }

  function closeMenus() { $$(".menu").forEach((m) => (m.hidden = true)); }

  function onClick(e) {
    const t = e.target;
    if (!t.closest(".menu-wrap")) closeMenus();

    const slotEl = t.closest(".slot[data-slot]");
    if (slotEl) {
      const s = slotFromEl(slotEl);
      const r = cur();
      if (state.paint && state.brush && (s.kind === "grid" || s.kind === "ing")) {
        setSlot(r, s, state.brush.tag ? { tag: state.brush.tag } : { item: state.brush.item });
        state.slot = s;
        commit();
        return;
      }
      state.slot = s;
      renderEditor();
      return;
    }
    const li = t.closest(".palette li[data-key]");
    if (li) { pickItem(entryFromKey(li.dataset.key)); return; }
    const rli = t.closest(".recipe-list li[data-i]");
    if (rli) {
      state.active = Number(rli.dataset.i);
      state.slot = firstSlot(cur());
      renderList();
      renderEditor();
      return;
    }
    const a = t.closest("[data-action]");
    if (!a) return;
    const act = a.dataset.action;
    const r = cur();
    switch (act) {
      case "toggle-add": { const m = $("#addMenu"); const h = m.hidden; closeMenus(); m.hidden = !h; break; }
      case "toggle-menu": { const m = $("#fileMenu"); const h = m.hidden; closeMenus(); m.hidden = !h; break; }
      case "add-type": closeMenus(); addRecipe(a.dataset.type); break;
      case "more": state.limit += 300; renderPalette(true); break;
      case "toggle-paint": state.paint = !state.paint; renderEditor(); break;
      case "clear-grid":
        if (r.type === "shaped") r.grid = Array(9).fill(null);
        else r.ingredients = Array(9).fill(null);
        state.slot = firstSlot(r);
        commit();
        break;
      case "add-extra":
        r.extraResults = r.extraResults.filter(Boolean);
        r.extraResults.push(null);
        state.slot = { kind: "extra", index: r.extraResults.length - 1 };
        renderEditor();
        break;
      case "apply-id": applyId(); break;
      case "clear-slot": setSlot(r, state.slot, null); if (state.slot.kind === "extra") state.slot = null; commit(); break;
      case "add-tag": addCustomTag(); break;
      case "remove-tag": r.tags = r.tags.filter((x) => x !== a.dataset.tag); commit(); break;
      case "pick-unlock": state.slot = state.slot && state.slot.kind === "unlock" ? firstSlot(r) : { kind: "unlock" }; renderEditor(); break;
      case "remove-unlock": r.unlock.items.splice(Number(a.dataset.i), 1); commit(); break;
      case "dup-recipe": {
        const c = JSON.parse(JSON.stringify(r));
        c.uid = RM.uuid();
        let n = 2;
        while (state.project.recipes.some((x) => x.name === `${r.name}_${n}`)) n++;
        c.name = `${r.name}_${n}`;
        state.project.recipes.splice(state.active + 1, 0, c);
        state.active++;
        commit();
        toast("複製しました");
        break;
      }
      case "del-recipe":
        if (!confirm(`レシピ「${r.name}」を削除しますか？`)) return;
        state.project.recipes.splice(state.active, 1);
        state.active = Math.max(0, state.active - 1);
        state.slot = cur() ? firstSlot(cur()) : null;
        commit();
        break;
      case "copy-json": {
        const txt = JSON.stringify(RM.recipeToJson(r, state.project), null, 2);
        (navigator.clipboard ? navigator.clipboard.writeText(txt) : Promise.reject()).then(() => toast("コピーしました"), () => {
          const ta = document.createElement("textarea"); ta.value = txt; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); toast("コピーしました");
        });
        break;
      }
      case "dl-json":
        download(new Blob([JSON.stringify(RM.recipeToJson(r, state.project), null, 2)], { type: "application/json" }), RM.fileNameFor(r).split("/").pop());
        break;
      case "open-pack": openPack(); break;
      case "open-addons": openAddons(); break;
      case "close-addons": $("#addonDialog").close(); break;
      case "regen-uuid":
        if (!confirm("UUID を作り直すと、ゲーム上では別のパックとして扱われます。よろしいですか？")) return;
        state.project.pack.uuidHeader = RM.uuid();
        state.project.pack.uuidModule = RM.uuid();
        $("#uuidHeader").textContent = state.project.pack.uuidHeader;
        $("#uuidModule").textContent = state.project.pack.uuidModule;
        save();
        break;
      case "icon-auto": state.project.pack.icon = null; drawIcon(); save(); break;
      case "export-mcpack": exportPack("mcpack"); break;
      case "export-zip": closeMenus(); exportPack("zip"); break;
      case "save-project": {
        closeMenus();
        download(new Blob([JSON.stringify(state.project, null, 2)], { type: "application/json" }), `${RM.safeFolder(state.project.pack.name)}.rcm.json`);
        break;
      }
      case "load-project": closeMenus(); $("#projectInput").click(); break;
      case "new-project":
        closeMenus();
        if (!confirm("今のプロジェクトを破棄して新しく始めますか？（読み込んだアドオンも消えます）")) return;
        state.project = defaultProject();
        state.project.recipes = [];
        state.active = 0;
        state.slot = null;
        afterRegistryChange();
        break;
      case "remove-addon": {
        const i = state.project.addons.findIndex((x) => x.id === a.dataset.id);
        if (i >= 0 && confirm(`「${state.project.addons[i].name}」を一覧から外しますか？`)) {
          state.project.addons.splice(i, 1);
          afterRegistryChange();
          renderAddonDialog();
        }
        break;
      }
      case "remove-manual":
        state.project.customItems = state.project.customItems.filter((x) => x.id !== a.dataset.id);
        afterRegistryChange();
        renderAddonDialog();
        break;
      case "import-recipes": importRecipesFrom(a.dataset.id); break;
      case "show-addon-items":
        $("#addonDialog").close();
        state.source = a.dataset.id;
        state.search = "";
        $("#paletteSearch").value = "";
        renderSourceSelect();
        renderPalette();
        break;
    }
  }

  function onChange(e) {
    const t = e.target;
    const r = cur();
    if (!r) return;
    switch (t.id) {
      case "recipeType": {
        const nt = t.value;
        const old = r.type;
        // 材料を可能な範囲で引き継ぐ
        const ings = RM.listIngredients(r);
        r.type = nt;
        r.tags = RM.defaultTags(nt);
        if (nt === "shaped" && old !== "shaped") { r.grid = Array(9).fill(null); ings.slice(0, 9).forEach((x, i) => (r.grid[i] = x)); }
        if (nt === "shapeless" && old !== "shapeless") { r.ingredients = Array(9).fill(null); ings.slice(0, 9).forEach((x, i) => (r.ingredients[i] = x)); }
        if (["stonecutter", "furnace", "brewing_mix", "brewing_container"].includes(nt) && !r.input) r.input = (ings[0] && ings[0].item) ? { item: ings[0].item } : null;
        if (!["shaped", "shapeless", "stonecutter", "furnace"].includes(nt)) r.resultCount = 1;
        state.slot = firstSlot(r);
        commit();
        break;
      }
      case "recipeName":
        r.name = t.value.trim().toLowerCase().replace(/\s+/g, "_");
        commit();
        break;
      case "slotData": case "slotCount": applyId(); break;
      case "unlockMode": r.unlock.mode = t.value; if (t.value !== "custom" && state.slot && state.slot.kind === "unlock") state.slot = firstSlot(r); commit(); break;
      case "unlockContext": r.unlock.context = t.value; commit(); break;
      case "optFixed": r.fixedPosition = t.checked; commit(); break;
      case "optSym": r.assumeSymmetry = t.checked; commit(); break;
      case "optPriority": r.priority = t.value; commit(); break;
      case "optGroup": r.group = t.value.trim(); commit(); break;
      default:
        if (t.dataset.tag !== undefined && t.type === "checkbox") {
          const tag = t.dataset.tag;
          if (t.checked && !r.tags.includes(tag)) r.tags.push(tag);
          if (!t.checked) r.tags = r.tags.filter((x) => x !== tag);
          commit();
        }
    }
  }

  function applyId() {
    const r = cur();
    const s = state.slot;
    if (!r || !s) return;
    const idEl = $("#slotId");
    const raw = idEl ? idEl.value.trim() : "";
    const dataEl = $("#slotData");
    const countEl = $("#slotCount");
    if (!raw) { setSlot(r, s, null); commit(); return; }
    let val;
    if (raw.startsWith("#")) {
      if (!tagAllowed(s)) { toast("タグは定形・不定形クラフトの材料にだけ使えます"); return; }
      val = { tag: raw.slice(1) };
    } else {
      const id = raw.includes(":") ? raw : "minecraft:" + raw;
      val = { item: id.toLowerCase() };
      if (dataEl && dataEl.value !== "") val.data = Number(dataEl.value);
    }
    if (s.kind === "extra" && countEl) val.count = Math.max(1, Number(countEl.value) || 1);
    setSlot(r, s, val);
    if (s.kind === "result" && countEl) r.resultCount = Math.max(1, Math.min(64, Number(countEl.value) || 1));
    commit();
  }

  function fillDatalist(q) {
    const dl = $("#idList");
    if (!dl) return;
    q = (q || "").toLowerCase();
    if (q.length < 1) { dl.innerHTML = ""; return; }
    const res = [];
    for (const it of paletteItems.items) {
      if (it.id.includes(q) || (it.name || "").toLowerCase().includes(q)) res.push(it);
      if (res.length > 30) break;
    }
    dl.innerHTML = res.map((it) => `<option value="${esc(it.id)}">${esc(it.name)}</option>`).join("");
  }

  function addCustomTag() {
    const r = cur();
    const el = $("#customTag");
    const v = el && el.value.trim();
    if (!v) return;
    if (!r.tags.includes(v)) r.tags.push(v);
    commit();
  }

  /* ---------- パック設定 ---------- */
  function openPack() {
    const p = state.project.pack;
    const f = $("#packForm");
    for (const k of ["name", "author", "description", "namespace", "version", "minEngine", "formatVersion"]) f.elements[k].value = p[k] || "";
    $("#presetSelect").value = "";
    $("#uuidHeader").textContent = p.uuidHeader;
    $("#uuidModule").textContent = p.uuidModule;
    renderDeps();
    drawIcon();
    $("#packDialog").showModal();
  }
  function renderDeps() {
    const p = state.project;
    const el = $("#depList");
    const list = p.addons.filter((a) => a.bpUuid);
    el.innerHTML = list.length ? list.map((a) => `<label class="opt-line"><input type="checkbox" data-dep="${esc(a.id)}" ${a.depend ? "checked" : ""}><span>${esc(a.name)}<small>${esc(a.bpUuid)} · v${esc((a.bpVersion || []).join ? a.bpVersion.join(".") : a.bpVersion)}</small></span></label>`).join("")
      : `<span class="muted small">ビヘイビアパックの manifest を含むアドオンを読み込むと、ここで依存関係に追加できます。</span>`;
  }
  function onPackSubmit(e) {
    if (e.submitter && e.submitter.value === "cancel") return;
    const f = e.target;
    const p = state.project.pack;
    const oldNs = p.namespace;
    for (const k of ["name", "author", "description", "namespace", "version", "minEngine", "formatVersion"]) p[k] = f.elements[k].value.trim();
    p.namespace = p.namespace.toLowerCase() || "myrecipes";
    $$("[data-dep]", f).forEach((c) => {
      const a = state.project.addons.find((x) => x.id === c.dataset.dep);
      if (a) a.depend = c.checked;
    });
    if (oldNs !== p.namespace) toast(`名前空間を ${p.namespace} に変更しました`);
    save();
    renderList();
    renderEditor();
  }
  function onIconInput(e) {
    const file = e.target.files[0];
    if (!file) return;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      const ctx = c.getContext("2d");
      ctx.imageSmoothingEnabled = img.width >= 256;
      const s = Math.min(img.width, img.height);
      ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 256, 256);
      state.project.pack.icon = c.toDataURL("image/png");
      drawIcon();
      save();
      URL.revokeObjectURL(img.src);
    };
    img.src = URL.createObjectURL(file);
    e.target.value = "";
  }
  function drawIcon(canvas) {
    canvas = canvas || $("#iconPreview");
    const ctx = canvas.getContext("2d");
    const W = canvas.width;
    const p = state.project;
    return new Promise((resolve) => {
      if (p.pack.icon) {
        const img = new Image();
        img.onload = () => { ctx.imageSmoothingEnabled = false; ctx.clearRect(0, 0, W, W); ctx.drawImage(img, 0, 0, W, W); resolve(); };
        img.onerror = () => resolve();
        img.src = p.pack.icon;
        return;
      }
      // 自動生成：作業台風のグリッド
      const u = W / 16;
      ctx.fillStyle = "#5a3a22"; ctx.fillRect(0, 0, W, W);
      ctx.fillStyle = "#3c2615"; ctx.fillRect(0, 0, W, u); ctx.fillRect(0, W - u, W, u); ctx.fillRect(0, 0, u, W); ctx.fillRect(W - u, 0, u, W);
      const first = p.recipes.find((r) => r.type === "shaped") || p.recipes[0];
      const cells = first ? (first.type === "shaped" ? first.grid : RM.listIngredients(first).concat(Array(9).fill(null)).slice(0, 9)) : Array(9).fill(null);
      for (let i = 0; i < 9; i++) {
        const x = u * 1.5 + (i % 3) * u * 4.5, y = u * 1.5 + Math.floor(i / 3) * u * 4.5;
        ctx.fillStyle = "#8b8b8b"; ctx.fillRect(x, y, u * 4, u * 4);
        ctx.fillStyle = "#373737"; ctx.fillRect(x, y, u * 4, u * 0.5); ctx.fillRect(x, y, u * 0.5, u * 4);
        const c = cells[i];
        if (c) {
          ctx.fillStyle = `hsl(${hue(c.tag || c.item)} 45% 48%)`;
          ctx.fillRect(x + u, y + u, u * 2, u * 2);
        }
      }
      resolve();
    });
  }
  async function iconBlob() {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    await drawIcon(c);
    return new Promise((res) => c.toBlob(res, "image/png"));
  }

  /* ---------- アドオン読込 ---------- */
  function openAddons() {
    renderAddonDialog();
    if (!$("#addonDialog").open) $("#addonDialog").showModal();
  }
  function renderAddonDialog() {
    const p = state.project;
    const el = $("#addonList");
    const cards = p.addons.map((a) => {
      const kinds = { item: 0, block: 0, egg: 0 };
      a.items.forEach((i) => (kinds[i.kind] = (kinds[i.kind] || 0) + 1));
      const icons = a.items.slice(0, 24).map((i) => `<span class="mini" title="${esc(i.name || i.id)}">${i.icon ? `<img src="${i.icon}" alt="">` : chipHtml({ item: i.id })}</span>`).join("");
      return `<div class="addon-card">
        <div class="top"><strong>${esc(a.name)}</strong>
          <div class="actions">
            <button class="btn btn-small" data-action="show-addon-items" data-id="${esc(a.id)}">アイテムを表示</button>
            ${a.recipeCount ? `<button class="btn btn-small" data-action="import-recipes" data-id="${esc(a.id)}">レシピ ${a.recipeCount} 件を取り込む</button>` : ""}
            <button class="btn btn-small btn-danger" data-action="remove-addon" data-id="${esc(a.id)}">外す</button>
          </div></div>
        <div class="meta">アイテム ${kinds.item} · ブロック ${kinds.block} · スポーンエッグ ${kinds.egg}
          ${a.craftingTags.length ? ` · 作業台タグ: ${a.craftingTags.map((c) => `<code>${esc(c.tag)}</code>`).join(" ")}` : ""}
          ${a.namespaces.length ? ` · 名前空間: ${a.namespaces.map(esc).join(", ")}` : ""}
          ${a.bpUuid ? "" : " · <span style='color:var(--warn)'>ビヘイビアパックの manifest が見つからないため依存関係には追加できません</span>"}</div>
        <div class="icon-strip">${icons}</div>
      </div>`;
    });
    if (p.customItems.length) {
      cards.push(`<div class="addon-card"><div class="top"><strong>手入力した ID</strong></div>
        <div class="unlock-items">${p.customItems.map((i) => `<span class="pill">${esc(i.name || i.id)} <code>${esc(i.id)}</code><button data-action="remove-manual" data-id="${esc(i.id)}">×</button></span>`).join("")}</div></div>`);
    }
    el.innerHTML = cards.join("") || `<p class="muted small">まだ何も読み込んでいません。</p>`;
  }

  // 取り込んだ生レシピは保存容量節約のためメモリだけに持つ
  const rawRecipes = new Map();

  async function importAddon(files) {
    if (!files || !files.length) return;
    const st = $("#importStatus");
    st.innerHTML = `<p class="muted">読み込み中…（${files.length} ファイル）</p>`;
    try {
      const entries = await RM.collectEntries(files);
      const res = await RM.analyzeEntries(entries);
      if (!res.items.length && !res.craftingTags.length && !res.recipes.length) {
        st.innerHTML = `<p style="color:var(--warn)">カスタムアイテム・ブロックが見つかりませんでした。ビヘイビアパック（items/ や blocks/ フォルダを含むもの）を指定してください。</p>`;
        return;
      }
      // 同じ BP を再読み込みしたら置き換える
      const p = state.project;
      const same = p.addons.findIndex((a) => (res.bpUuid && a.bpUuid === res.bpUuid) || a.name === res.name);
      const keepDepend = same >= 0 ? p.addons[same].depend : true;
      const stored = { id: same >= 0 ? p.addons[same].id : res.id, name: res.name, bpUuid: res.bpUuid, bpVersion: res.bpVersion, depend: res.bpUuid ? keepDepend : false, items: res.items, craftingTags: res.craftingTags, itemTags: res.itemTags, namespaces: res.namespaces, recipeCount: res.recipes.length };
      if (same >= 0) p.addons[same] = stored;
      else p.addons.push(stored);
      rawRecipes.set(stored.id, res.recipes);
      st.innerHTML = `<p style="color:var(--accent-2)">「${esc(res.name)}」から ${res.items.length} 件のアイテム/ブロック${res.craftingTags.length ? `、作業台タグ ${res.craftingTags.length} 件` : ""}を読み込みました。${res.bpUuid ? "依存関係にも追加しました（パック設定で変更できます）。" : ""}</p>`;
      afterRegistryChange();
      renderAddonDialog();
    } catch (err) {
      console.error(err);
      st.innerHTML = `<p style="color:var(--err)">読み込みに失敗しました：${esc(err.message || err)}</p>`;
    }
  }

  function importRecipesFrom(addonId) {
    const list = rawRecipes.get(addonId);
    if (!list) { toast("もう一度アドオンを読み込んでから取り込んでください"); return; }
    let n = 0, ns = null;
    for (const j of list) {
      const conv = RM.recipeFromJson(j, state.project.pack.namespace);
      if (!conv) continue;
      let name = conv.recipe.name, k = 2;
      while (state.project.recipes.some((x) => x.name === name)) name = `${conv.recipe.name}_${k++}`;
      conv.recipe.name = name;
      state.project.recipes.push(conv.recipe);
      ns = ns || conv.namespace;
      n++;
    }
    state.active = state.project.recipes.length - 1;
    state.slot = cur() ? firstSlot(cur()) : null;
    $("#addonDialog").close();
    commit();
    toast(`${n} 件のレシピを取り込みました${ns && ns !== state.project.pack.namespace ? `（元の名前空間は ${ns}）` : ""}`);
  }

  function afterRegistryChange() {
    rebuildRegistry();
    renderSourceSelect();
    save();
    renderList();
    renderEditor();
    renderPalette();
  }

  /* ---------- プロジェクト ---------- */
  function onProjectInput(e) {
    const f = e.target.files[0];
    e.target.value = "";
    if (f) loadProjectFile(f);
  }
  async function loadProjectFile(f) {
    try {
      const j = RM.parseLooseJson(await f.text());
      if (j && j.pack && Array.isArray(j.recipes)) {
        state.project = normalize(j);
        state.active = 0;
        state.slot = cur() ? firstSlot(cur()) : null;
        afterRegistryChange();
        toast("プロジェクトを開きました");
        return;
      }
      // 単体のレシピ JSON
      const conv = RM.recipeFromJson(j, state.project.pack.namespace);
      if (conv) {
        state.project.recipes.push(conv.recipe);
        state.active = state.project.recipes.length - 1;
        state.slot = firstSlot(conv.recipe);
        commit();
        toast("レシピ JSON を取り込みました");
        return;
      }
      toast("対応していない JSON です");
    } catch (err) {
      toast("JSON を読み込めませんでした");
    }
  }

  /* ---------- 書き出し ---------- */
  async function exportPack(kind) {
    const p = state.project;
    if (!p.recipes.length) { toast("レシピがありません"); return; }
    const bad = p.recipes.filter((r) => RM.validateRecipe(r, p, lookup).errs.length);
    if (bad.length && !confirm(`エラーのあるレシピが ${bad.length} 件あります（${bad.slice(0, 3).map((r) => r.name).join(", ")}${bad.length > 3 ? " …" : ""}）。\nこのまま書き出しますか？`)) return;
    try {
      const { zip, folder } = await RM.buildZip(p, await iconBlob());
      let out;
      if (kind === "mcpack") {
        // .mcpack はフォルダを挟まずルートに manifest.json を置く
        const flat = new JSZip();
        const files = [];
        zip.folder(folder).forEach((path, f) => { if (!f.dir) files.push([path, f]); });
        for (const [path, f] of files) flat.file(path, await f.async("uint8array"));
        out = await flat.generateAsync({ type: "blob", compression: "DEFLATE", mimeType: "application/octet-stream" });
        download(out, `${folder}.mcpack`);
      } else {
        out = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
        download(out, `${folder}.zip`);
      }
      toast(kind === "mcpack" ? ".mcpack を書き出しました。ダブルクリックでマイクラに読み込めます" : ".zip を書き出しました");
    } catch (err) {
      console.error(err);
      toast("書き出しに失敗しました：" + (err.message || err));
    }
  }

  /* ---------- 起動 ---------- */
  function renderAddMenu() {
    const desc = {
      shaped: "作業台で形どおりに並べる",
      shapeless: "置き方自由のクラフト",
      stonecutter: "石切台で1つの材料から",
      furnace: "かまど・溶鉱炉・燻製器・焚き火",
      smithing_transform: "鍛冶型＋ベース＋素材でアップグレード",
      brewing_mix: "醸造台でアイテムを別アイテムに",
      brewing_container: "ポーションの種類を引き継いで容器を変える"
    };
    $("#addMenu").innerHTML = Object.entries(RM.RECIPE_TYPES).map(([k, t]) => `<button data-action="add-type" data-type="${k}"><span><b>${t.label}</b><span class="menu-desc">${desc[k]}</span></span></button>`).join("");
  }

  function init() {
    state.project = load();
    state.slot = cur() ? firstSlot(cur()) : null;
    rebuildRegistry();
    renderAddMenu();
    renderSourceSelect();
    renderList();
    renderEditor();
    renderPalette();
    bind();
  }
  window.RM_APP = { state, rebuildRegistry: () => afterRegistryChange() };
  init();
})();
