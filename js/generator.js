/* レシピモデル → Bedrock JSON の変換、検証、パック出力 */
(function () {
  "use strict";

  const RM = (window.RM = window.RM || {});

  RM.RECIPE_TYPES = {
    shaped: { label: "定形クラフト", short: "定形", key: "minecraft:recipe_shaped", station: "crafting" },
    shapeless: { label: "不定形クラフト", short: "不定形", key: "minecraft:recipe_shapeless", station: "crafting" },
    stonecutter: { label: "石切台", short: "石切", key: "minecraft:recipe_shapeless", station: null },
    furnace: { label: "かまど・焚き火", short: "精錬", key: "minecraft:recipe_furnace", station: "furnace" },
    smithing_transform: { label: "鍛冶台（変換）", short: "鍛冶", key: "minecraft:recipe_smithing_transform", station: null },
    brewing_mix: { label: "醸造（ミックス）", short: "醸造", key: "minecraft:recipe_brewing_mix", station: null },
    brewing_container: { label: "醸造（容器）", short: "醸造容器", key: "minecraft:recipe_brewing_container", station: null }
  };

  RM.uuid = function () {
    if (window.crypto && crypto.randomUUID) {
      try { return crypto.randomUUID(); } catch (e) { /* 非セキュアコンテキスト */ }
    }
    const b = new Uint8Array(16);
    crypto.getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  };

  RM.newRecipe = function (type, ns, n) {
    const r = {
      uid: RM.uuid(),
      type: type,
      name: `recipe_${n || 1}`,
      tags: defaultTags(type),
      grid: Array(9).fill(null),
      ingredients: Array(9).fill(null),
      input: null, reagent: null, template: null, base: null, addition: null,
      result: null,
      resultCount: 1,
      extraResults: [],
      unlock: { mode: "auto", items: [], context: "AlwaysUnlocked" },
      priority: "",
      group: "",
      assumeSymmetry: true,
      fixedPosition: false
    };
    return r;
  };

  function defaultTags(type) {
    switch (type) {
      case "shaped": case "shapeless": return ["crafting_table"];
      case "stonecutter": return ["stonecutter"];
      case "furnace": return ["furnace"];
      case "smithing_transform": return ["smithing_table"];
      default: return ["brewing_stand"];
    }
  }
  RM.defaultTags = defaultTags;

  /* ---------- 材料記述子 ---------- */
  // ingredient: { item: "ns:id", data?: number } | { tag: "ns:tag" }
  function descriptor(ing, opts) {
    opts = opts || {};
    if (!ing) return null;
    if (ing.tag) return { tag: ing.tag };
    const hasData = ing.data !== undefined && ing.data !== null && ing.data !== "";
    const count = opts.count && opts.count > 1 ? opts.count : 0;
    if (!hasData && !count && !opts.forceObject) return ing.item;
    const o = { item: ing.item };
    if (hasData) o.data = Number(ing.data);
    if (count) o.count = count;
    return o;
  }
  function stringDescriptor(ing) {
    // 醸造・鍛冶は文字列形式（データ値は :n 接尾辞）
    if (!ing) return null;
    if (ing.tag) return ing.tag;
    const hasData = ing.data !== undefined && ing.data !== null && ing.data !== "";
    return hasData ? `${ing.item}:${ing.data}` : ing.item;
  }

  function sameIng(a, b) {
    if (!a || !b) return false;
    return (a.tag || "") === (b.tag || "") && (a.item || "") === (b.item || "") && String(a.data ?? "") === String(b.data ?? "");
  }

  /* ---------- 定形パターン ---------- */
  function buildPattern(r) {
    let rows = [0, 1, 2].map((y) => [0, 1, 2].map((x) => r.grid[y * 3 + x]));
    if (!r.fixedPosition) {
      // 空行・空列を詰めて、グリッド内のどこにでも置けるようにする
      const rowEmpty = (row) => row.every((c) => !c);
      while (rows.length && rowEmpty(rows[0])) rows.shift();
      while (rows.length && rowEmpty(rows[rows.length - 1])) rows.pop();
      const colEmpty = (i) => rows.every((row) => !row[i]);
      let w = 3, start = 0;
      while (start < w && colEmpty(start)) start++;
      while (w > start && colEmpty(w - 1)) w--;
      rows = rows.map((row) => row.slice(start, w));
    }
    const keys = [];
    const keyMap = {};
    const used = new Set();
    const pick = (ing) => {
      const base = (ing.tag || ing.item || "").split(":").pop().replace(/^(is_)/, "");
      const cands = [];
      for (const ch of base.toUpperCase()) if (/[A-Z]/.test(ch)) cands.push(ch);
      for (const ch of base.toLowerCase()) if (/[a-z]/.test(ch)) cands.push(ch);
      cands.push(..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz#");
      return cands.find((c) => !used.has(c));
    };
    const pattern = rows.map((row) =>
      row.map((ing) => {
        if (!ing) return " ";
        let k = keys.find((e) => sameIng(e.ing, ing));
        if (!k) {
          const c = pick(ing);
          used.add(c);
          k = { ch: c, ing };
          keys.push(k);
          keyMap[c] = descriptor(ing);
        }
        return k.ch;
      }).join("")
    );
    return { pattern, key: keyMap };
  }

  function resultDescriptor(r) {
    if (!r.result) return null;
    return descriptor(r.result, { count: Number(r.resultCount) || 1 });
  }

  function listIngredients(r) {
    switch (r.type) {
      case "shaped": return r.grid.filter(Boolean);
      case "shapeless": return r.ingredients.filter(Boolean);
      case "stonecutter": case "furnace": return [r.input].filter(Boolean);
      case "smithing_transform": return [r.template, r.base, r.addition].filter(Boolean);
      default: return [r.input, r.reagent].filter(Boolean);
    }
  }
  RM.listIngredients = listIngredients;

  RM.verCmp = function (a, b) {
    const x = String(a || "0").split(".").map(Number), y = String(b || "0").split(".").map(Number);
    for (let i = 0; i < 3; i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0 ? -1 : 1; }
    return 0;
  };

  function buildUnlock(r, fv) {
    // unlock は 1.20.10 以降の形式でのみ書く（古い形式では不明キーとしてエラーになることがある）
    if (RM.verCmp(fv, "1.20.10") < 0) return undefined;
    const u = r.unlock || { mode: "auto" };
    if (u.mode === "none") return undefined;
    if (u.mode === "context") return [{ context: u.context || "AlwaysUnlocked" }];
    let items;
    if (u.mode === "custom") items = (u.items || []).filter(Boolean);
    else items = listIngredients(r).filter((i) => i.item);
    const seen = new Set();
    const out = [];
    for (const it of items) {
      if (!it.item) continue;
      const k = it.item + ":" + (it.data ?? "");
      if (seen.has(k)) continue;
      seen.add(k);
      const o = { item: it.item };
      if (it.data !== undefined && it.data !== null && it.data !== "") o.data = Number(it.data);
      out.push(o);
    }
    if (!out.length) return [{ context: "AlwaysUnlocked" }];
    return out;
  }

  RM.recipeIdentifier = function (r, ns) {
    return `${ns}:${r.name}`;
  };

  RM.recipeToJson = function (r, project) {
    const ns = project.pack.namespace;
    const fv = project.pack.formatVersion || "1.20.80";
    const t = RM.RECIPE_TYPES[r.type];
    const body = { description: { identifier: RM.recipeIdentifier(r, ns) } };
    const tags = (r.tags || []).filter(Boolean);
    body.tags = tags.length ? tags : defaultTags(r.type);

    const prio = r.priority === "" || r.priority === null || r.priority === undefined ? null : Number(r.priority);

    if (r.type === "shaped") {
      if (r.group) body.group = r.group;
      const { pattern, key } = buildPattern(r);
      body.pattern = pattern;
      body.key = key;
      const res = resultDescriptor(r);
      const extras = (r.extraResults || []).filter((e) => e && e.item).map((e) => descriptor(e, { count: Number(e.count) || 1 }));
      body.result = extras.length ? [res, ...extras] : res;
      if (r.assumeSymmetry === false && RM.verCmp(fv, "1.20.80") >= 0) body.assume_symmetry = false;
      const ul = buildUnlock(r, fv);
      if (ul) body.unlock = ul;
      if (prio !== null && !isNaN(prio)) body.priority = prio;
    } else if (r.type === "shapeless" || r.type === "stonecutter") {
      if (r.group) body.group = r.group;
      const src = r.type === "stonecutter" ? [r.input] : r.ingredients;
      // 同じ材料はまとめて count にする
      const merged = [];
      for (const ing of src.filter(Boolean)) {
        const m = merged.find((e) => sameIng(e.ing, ing));
        if (m) m.n++;
        else merged.push({ ing, n: 1 });
      }
      body.ingredients = merged.map((m) => (m.ing.tag ? { tag: m.ing.tag, ...(m.n > 1 ? { count: m.n } : {}) } : descriptor(m.ing, { count: m.n })));
      body.result = resultDescriptor(r);
      const ul = buildUnlock(r, fv);
      if (ul) body.unlock = ul;
      if (prio !== null && !isNaN(prio)) body.priority = prio;
    } else if (r.type === "furnace") {
      body.input = descriptor(r.input);
      body.output = resultDescriptor(r);
    } else if (r.type === "smithing_transform") {
      body.template = stringDescriptor(r.template);
      body.base = stringDescriptor(r.base);
      body.addition = stringDescriptor(r.addition);
      body.result = stringDescriptor(r.result);
    } else {
      body.input = stringDescriptor(r.input);
      body.reagent = stringDescriptor(r.reagent);
      body.output = stringDescriptor(r.result);
    }
    return { format_version: fv, [t.key]: body };
  };

  /* ---------- 検証 ---------- */
  // lookup(id) -> { stack, source } | null
  RM.validateRecipe = function (r, project, lookup) {
    const errs = [];
    const warns = [];
    const ns = project.pack.namespace;
    if (!/^[a-z0-9_.\-/]+$/.test(r.name || "")) errs.push("レシピ名は半角英小文字・数字・_ のみ使えます");
    if (!r.result) errs.push("完成品が設定されていません");
    const ings = listIngredients(r);
    if (!ings.length) errs.push("材料が設定されていません");
    if (r.type === "smithing_transform" && ings.length < 3) errs.push("鍛冶型・ベース・追加素材の3つが必要です");
    if ((r.type === "brewing_mix" || r.type === "brewing_container") && ings.length < 2) errs.push("入力と材料（reagent）の両方が必要です");
    if (r.type === "brewing_container") {
      const ok = (i) => i && i.item && /^minecraft:(potion|splash_potion|lingering_potion|potion_type:.+)$/.test(i.item);
      if (r.input && !ok(r.input)) errs.push("醸造（容器）の入力はポーション系アイテムのみ使えます");
    }
    if (!(r.tags || []).filter(Boolean).length) warns.push("作業場所のタグが空です（デフォルトを使用します）");
    if (r.type === "shaped" && r.grid.every((c) => !c)) errs.push("グリッドが空です");

    const check = (ing, where) => {
      if (!ing || ing.tag) return;
      if (!/^[a-z0-9_.\-]+:[a-z0-9_.\-/:]+$/.test(ing.item)) {
        errs.push(`${where}: 「${ing.item}」は ID の形式（namespace:name）になっていません`);
        return;
      }
      if (ing.item.startsWith("minecraft:potion_type:")) return;
      const info = lookup(ing.item);
      if (!info) warns.push(`${where}: 「${ing.item}」はバニラにも読み込んだアドオンにも見つかりません`);
    };
    ings.forEach((i) => check(i, "材料"));
    if (r.result) {
      check(r.result, "完成品");
      const info = lookup(r.result.item);
      const c = Number(r.resultCount) || 1;
      if (info && info.stack && c > info.stack) errs.push(`完成品の個数 ${c} は最大スタック数 ${info.stack} を超えています`);
      if (c > 64) errs.push("完成品の個数は 64 以下にしてください");
    }
    (r.extraResults || []).forEach((e) => e && check(e, "追加の完成品"));
    const dupes = project.recipes.filter((x) => x !== r && x.name === r.name);
    if (dupes.length) errs.push(`レシピ名「${r.name}」が重複しています`);
    if (r.unlock && r.unlock.mode === "custom" && !(r.unlock.items || []).length) warns.push("解放条件のアイテムが空なので常に解放になります");
    return { errs, warns };
  };

  /* ---------- manifest / パック ---------- */
  RM.verArr = function (s, fallback) {
    const a = String(s || "").split(".").map((x) => parseInt(x, 10));
    if (a.length !== 3 || a.some((x) => isNaN(x) || x < 0)) return fallback;
    return a;
  };

  RM.buildManifest = function (project) {
    const p = project.pack;
    const version = RM.verArr(p.version, [1, 0, 0]);
    const m = {
      format_version: 2,
      header: {
        name: p.name || "Recipe Pack",
        description: p.description || "",
        uuid: p.uuidHeader,
        version: version,
        min_engine_version: RM.verArr(p.minEngine, [1, 21, 0])
      },
      modules: [{ type: "data", uuid: p.uuidModule, version: version }]
    };
    const deps = (project.addons || []).filter((a) => a.depend && a.bpUuid).map((a) => ({ uuid: a.bpUuid, version: a.bpVersion || [1, 0, 0] }));
    if (deps.length) m.dependencies = deps;
    if (p.author) m.metadata = { authors: [p.author] };
    return m;
  };

  RM.fileNameFor = function (r) {
    return (r.name || "recipe").replace(/[^a-z0-9_.\-/]/g, "_") + ".json";
  };

  RM.buildZip = async function (project, iconBlob) {
    const zip = new JSZip();
    const folder = safeFolder(project.pack.name);
    const root = zip.folder(folder);
    root.file("manifest.json", JSON.stringify(RM.buildManifest(project), null, 2));
    for (const r of project.recipes) {
      root.file("recipes/" + RM.fileNameFor(r), JSON.stringify(RM.recipeToJson(r, project), null, 2));
    }
    if (iconBlob) root.file("pack_icon.png", iconBlob);
    return { zip, folder };
  };

  function safeFolder(name) {
    const s = String(name || "recipe_pack").replace(/[\\/:*?"<>|#&'()]/g, "").trim().replace(/\s+/g, "_");
    return s || "recipe_pack";
  }
  RM.safeFolder = safeFolder;
})();
