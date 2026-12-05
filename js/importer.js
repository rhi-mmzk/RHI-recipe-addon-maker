/* 他のアドオン（.mcaddon / .mcpack / .zip / フォルダ）からカスタムアイテム等を読み込む */
(function () {
  "use strict";
  const RM = (window.RM = window.RM || {});

  /* コメント・末尾カンマ付きの Bedrock JSON を読む */
  RM.parseLooseJson = function (text) {
    text = String(text).replace(/^﻿/, "");
    try { return JSON.parse(text); } catch (e) { /* fallthrough */ }
    let out = "", i = 0, inStr = false;
    while (i < text.length) {
      const c = text[i], n = text[i + 1];
      if (inStr) {
        out += c;
        if (c === "\\") { out += n || ""; i += 2; continue; }
        if (c === '"') inStr = false;
        i++;
        continue;
      }
      if (c === '"') { inStr = true; out += c; i++; continue; }
      if (c === "/" && n === "/") { while (i < text.length && text[i] !== "\n") i++; continue; }
      if (c === "/" && n === "*") { i += 2; while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++; i += 2; continue; }
      out += c;
      i++;
    }
    out = out.replace(/,(\s*[}\]])/g, "$1");
    return JSON.parse(out);
  };

  /* ---------- 仮想ファイルシステム ---------- */
  // entries: Map<path, { text(): Promise<string>, blob(): Promise<Blob> }>
  async function addZip(entries, data, prefix, depth) {
    const zip = await JSZip.loadAsync(data);
    const jobs = [];
    zip.forEach((path, f) => {
      if (f.dir) return;
      const full = prefix + path;
      if (/\.(mcpack|mcaddon|zip)$/i.test(path) && depth < 3) {
        jobs.push(f.async("arraybuffer").then((buf) => addZip(entries, buf, full.replace(/\.(mcpack|mcaddon|zip)$/i, "") + "/", depth + 1)));
      } else {
        entries.set(full, { text: () => f.async("string"), blob: () => f.async("blob") });
      }
    });
    await Promise.all(jobs);
  }

  RM.collectEntries = async function (fileList) {
    const entries = new Map();
    for (const file of fileList) {
      const rel = file.webkitRelativePath || file.name;
      if (/\.(mcpack|mcaddon|zip)$/i.test(file.name)) {
        await addZip(entries, await file.arrayBuffer(), rel.replace(/\.(mcpack|mcaddon|zip)$/i, "") + "/", 0);
      } else {
        entries.set(rel, { text: () => file.text(), blob: async () => file });
      }
    }
    return entries;
  };

  const dirname = (p) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/") + 1) : "");

  function parseLang(text) {
    const o = {};
    for (const line of String(text).split(/\r?\n/)) {
      const m = line.match(/^([^#=\s][^=]*)=(.*)$/);
      if (m) o[m[1].trim()] = m[2].split("\t#")[0].replace(/\s+##.*$/, "").trim();
    }
    return o;
  }

  async function iconDataUrl(blob) {
    try {
      const bmp = await createImageBitmap(blob);
      const size = 32;
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const ctx = c.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      // アニメーション用の縦長テクスチャは先頭フレームだけ使う
      const sw = bmp.width, sh = Math.min(bmp.height, bmp.width);
      ctx.drawImage(bmp, 0, 0, sw, sh, 0, 0, size, size);
      return c.toDataURL("image/png");
    } catch (e) {
      return null;
    }
  }

  function texPath(v) {
    // item_texture / terrain_texture の textures 値から最初のパスを取り出す
    if (!v) return null;
    if (typeof v === "string") return v;
    if (Array.isArray(v)) return texPath(v[0]);
    if (v.path) return v.path;
    if (v.variations) return texPath(v.variations);
    return null;
  }

  /* ---------- メイン ---------- */
  RM.analyzeEntries = async function (entries) {
    const paths = [...entries.keys()];
    const manifests = paths.filter((p) => /(^|\/)manifest\.json$/i.test(p));
    const packs = [];
    for (const mp of manifests) {
      let m;
      try { m = RM.parseLooseJson(await entries.get(mp).text()); } catch (e) { continue; }
      if (!m || !m.header) continue;
      const types = (m.modules || []).map((x) => x.type);
      const kind = types.includes("resources") ? "rp" : types.some((t) => t === "data" || t === "script" || t === "javascript") ? "bp" : "other";
      packs.push({ root: dirname(mp), manifest: m, kind });
    }
    // manifest が無い場合は全体を1つのパックとして扱う
    if (!packs.length) {
      const hasItems = paths.some((p) => /(^|\/)(items|blocks|entities)\//.test(p));
      packs.push({ root: "", manifest: null, kind: hasItems ? "bp" : "rp" });
    }

    const under = (root, sub) => paths.filter((p) => p.startsWith(root) && p.slice(root.length).toLowerCase().startsWith(sub));
    const bps = packs.filter((p) => p.kind === "bp");
    const rps = packs.filter((p) => p.kind === "rp");

    // RP: テクスチャ・言語ファイル
    const itemTex = {}, terrainTex = {}, blocksJson = {}, langJa = {}, langEn = {};
    const pngByPath = {};
    for (const rp of rps.length ? rps : packs) {
      for (const p of under(rp.root, "")) {
        const rel = p.slice(rp.root.length);
        const low = rel.toLowerCase();
        if (low === "textures/item_texture.json") try { Object.assign(itemTex, RM.parseLooseJson(await entries.get(p).text()).texture_data || {}); } catch (e) {}
        else if (low === "textures/terrain_texture.json") try { Object.assign(terrainTex, RM.parseLooseJson(await entries.get(p).text()).texture_data || {}); } catch (e) {}
        else if (low === "blocks.json") try { Object.assign(blocksJson, RM.parseLooseJson(await entries.get(p).text())); } catch (e) {}
        else if (low === "texts/ja_jp.lang") Object.assign(langJa, parseLang(await entries.get(p).text()));
        else if (low === "texts/en_us.lang") Object.assign(langEn, parseLang(await entries.get(p).text()));
        else if (/\.png$/i.test(low)) pngByPath[low.replace(/\.png$/i, "")] = p;
      }
    }
    // BP にも texts がある場合
    for (const bp of bps) {
      for (const p of under(bp.root, "texts/")) {
        const low = p.slice(bp.root.length).toLowerCase();
        if (low === "texts/ja_jp.lang") Object.assign(langJa, parseLang(await entries.get(p).text()));
        if (low === "texts/en_us.lang") Object.assign(langEn, parseLang(await entries.get(p).text()));
      }
    }
    const L = (k) => langJa[k] || langEn[k] || "";

    async function loadIcon(short, table) {
      const ent = table[short];
      const tp = ent && texPath(ent.textures);
      if (!tp) return null;
      const p = pngByPath[tp.toLowerCase()];
      if (!p) return null;
      return iconDataUrl(await entries.get(p).blob());
    }

    const items = [];
    const craftingTags = [];
    const itemTags = new Set();
    const recipes = [];
    const nameOf = (id, dn, kind) => {
      if (dn) {
        const v = typeof dn === "string" ? dn : dn.value;
        if (v) return L(v) || v;
      }
      return L(`item.${id}.name`) || L(`item.${id}`) || L(`tile.${id}.name`) || (kind === "egg" ? L(`item.spawn_egg.entity.${id.replace(/_spawn_egg$/, "")}.name`) : "") || "";
    };

    for (const bp of bps) {
      for (const p of under(bp.root, "items/").filter((x) => /\.json$/i.test(x))) {
        try {
          const j = RM.parseLooseJson(await entries.get(p).text());
          const it = j["minecraft:item"];
          if (!it || !it.description) continue;
          const id = it.description.identifier;
          const comp = it.components || {};
          const iconC = comp["minecraft:icon"];
          let short = null;
          if (typeof iconC === "string") short = iconC;
          else if (iconC) short = iconC.texture || (iconC.textures && (iconC.textures.default || Object.values(iconC.textures)[0]));
          let stack = 64;
          const ms = comp["minecraft:max_stack_size"];
          if (typeof ms === "number") stack = ms;
          else if (ms && typeof ms.value === "number") stack = ms.value;
          if (comp["minecraft:durability"] || comp["minecraft:wearable"]) stack = Math.min(stack, ms ? stack : 1);
          const tags = [];
          if (comp["minecraft:tags"] && Array.isArray(comp["minecraft:tags"].tags)) tags.push(...comp["minecraft:tags"].tags);
          Object.keys(comp).filter((k) => k.startsWith("tag:")).forEach((k) => tags.push(k.slice(4)));
          tags.forEach((t) => itemTags.add(t));
          items.push({ id, name: nameOf(id, comp["minecraft:display_name"], "item"), stack, kind: "item", icon: short ? await loadIcon(short, itemTex) : null, tags });
        } catch (e) { console.warn("item parse failed", p, e); }
      }
      for (const p of under(bp.root, "blocks/").filter((x) => /\.json$/i.test(x))) {
        try {
          const j = RM.parseLooseJson(await entries.get(p).text());
          const bl = j["minecraft:block"];
          if (!bl || !bl.description) continue;
          const id = bl.description.identifier;
          const comps = [bl.components || {}, ...((bl.permutations || []).map((x) => x.components || {}))];
          for (const c of comps) {
            const ct = c["minecraft:crafting_table"];
            if (ct && Array.isArray(ct.crafting_tags)) {
              for (const t of ct.crafting_tags) if (!craftingTags.find((x) => x.tag === t)) craftingTags.push({ tag: t, blockId: id, tableName: ct.table_name || "" });
            }
          }
          const base = bl.components || {};
          let short = null;
          const mi = base["minecraft:material_instances"];
          if (mi) {
            const m = mi["*"] || mi.up || Object.values(mi)[0];
            if (m && typeof m === "object") short = m.texture;
          }
          if (!short && blocksJson[id]) {
            const t = blocksJson[id].textures;
            short = typeof t === "string" ? t : t && (t.side || t.up || t.north || Object.values(t)[0]);
          }
          const name = nameOf(id, base["minecraft:display_name"], "block") || L(`tile.${id}.name`);
          items.push({ id, name, stack: 64, kind: "block", icon: short ? await loadIcon(short, terrainTex) : null, tags: [] });
        } catch (e) { console.warn("block parse failed", p, e); }
      }
      for (const p of under(bp.root, "entities/").filter((x) => /\.json$/i.test(x))) {
        try {
          const j = RM.parseLooseJson(await entries.get(p).text());
          const en = j["minecraft:entity"];
          if (!en || !en.description || !en.description.is_spawnable) continue;
          const id = en.description.identifier + "_spawn_egg";
          items.push({ id, name: nameOf(id, null, "egg") || "スポーンエッグ", stack: 64, kind: "egg", icon: null, tags: [] });
        } catch (e) {}
      }
      for (const p of under(bp.root, "recipes/").filter((x) => /\.json$/i.test(x))) {
        try { recipes.push(RM.parseLooseJson(await entries.get(p).text())); } catch (e) {}
      }
    }

    const bp = bps.find((b) => b.manifest) || null;
    const rp = rps.find((r) => r.manifest) || null;
    const head = (bp || rp || {}).manifest;
    const rawName = head && head.header ? head.header.name : "読み込んだアドオン";
    const resolvedName = (rawName && (L(rawName) || rawName)) || "アドオン";
    return {
      id: RM.uuid(),
      name: resolvedName.replace(/§./g, ""),
      bpUuid: bp ? bp.manifest.header.uuid : null,
      bpVersion: bp ? bp.manifest.header.version : null,
      depend: false,
      items,
      craftingTags,
      itemTags: [...itemTags],
      recipes,
      namespaces: [...new Set(items.map((i) => i.id.split(":")[0]))]
    };
  };

  /* ---------- 既存レシピ JSON → 編集モデル ---------- */
  function parseIng(d) {
    if (!d) return null;
    if (typeof d === "string") {
      const parts = d.split(":");
      if (d.startsWith("minecraft:potion_type:")) return { item: d };
      if (parts.length === 3 && /^\d+$/.test(parts[2])) return { item: parts[0] + ":" + parts[1], data: Number(parts[2]) };
      if (parts.length === 1) return { item: "minecraft:" + d };
      return { item: d };
    }
    if (Array.isArray(d)) return parseIng(d[0]);
    if (d.tag) return { tag: d.tag };
    if (d.item) {
      const o = parseIng(d.item);
      if (d.data !== undefined && typeof d.data === "number") o.data = d.data;
      return o;
    }
    return null;
  }
  const countOf = (d) => (d && typeof d === "object" && !Array.isArray(d) && d.count) || (Array.isArray(d) && d[0] && d[0].count) || 1;

  RM.recipeFromJson = function (json, nsHint) {
    const typeKey = Object.keys(json).find((k) => k.startsWith("minecraft:recipe_"));
    if (!typeKey) return null;
    const b = json[typeKey];
    const ident = (b.description && b.description.identifier) || "imported:recipe";
    const tags = b.tags || [];
    let type = {
      "minecraft:recipe_shaped": "shaped",
      "minecraft:recipe_shapeless": "shapeless",
      "minecraft:recipe_furnace": "furnace",
      "minecraft:recipe_smithing_transform": "smithing_transform",
      "minecraft:recipe_brewing_mix": "brewing_mix",
      "minecraft:recipe_brewing_container": "brewing_container"
    }[typeKey];
    if (!type) return null;
    if (type === "shapeless" && tags.length === 1 && tags[0] === "stonecutter" && (b.ingredients || []).length === 1) type = "stonecutter";
    const r = RM.newRecipe(type, nsHint, 1);
    r.name = ident.includes(":") ? ident.split(":").slice(1).join(":") : ident;
    r.tags = tags.slice();
    if (b.group) r.group = b.group;
    if (b.priority !== undefined) r.priority = String(b.priority);
    if (b.assume_symmetry === false) r.assumeSymmetry = false;
    if (Array.isArray(b.unlock)) {
      const ctx = b.unlock.find((u) => u.context);
      if (ctx && b.unlock.length === 1) r.unlock = { mode: "context", context: ctx.context, items: [] };
      else r.unlock = { mode: "custom", items: b.unlock.filter((u) => u.item).map(parseIng), context: "AlwaysUnlocked" };
    } else if (b.unlock && b.unlock.context) {
      r.unlock = { mode: "context", context: b.unlock.context, items: [] };
    } else if (!b.unlock && (type === "shaped" || type === "shapeless" || type === "stonecutter")) {
      r.unlock = { mode: "none", items: [], context: "AlwaysUnlocked" };
    }
    if (type === "shaped") {
      const pat = b.pattern || [];
      r.fixedPosition = pat.length === 3 && pat.every((row) => row.length === 3);
      pat.forEach((row, y) => {
        [...row].forEach((ch, x) => {
          if (y < 3 && x < 3 && ch !== " " && b.key && b.key[ch]) r.grid[y * 3 + x] = parseIng(b.key[ch]);
        });
      });
      const res = Array.isArray(b.result) ? b.result : [b.result];
      r.result = parseIng(res[0]);
      r.resultCount = countOf(res[0]);
      r.extraResults = res.slice(1).map((e) => Object.assign(parseIng(e) || {}, { count: countOf(e) }));
    } else if (type === "shapeless" || type === "stonecutter") {
      const list = [];
      for (const d of b.ingredients || []) {
        const ing = parseIng(d);
        const n = typeof d === "object" && d.count ? d.count : 1;
        for (let i = 0; i < n; i++) list.push(Object.assign({}, ing));
      }
      if (type === "stonecutter") r.input = list[0] || null;
      else list.slice(0, 9).forEach((ing, i) => (r.ingredients[i] = ing));
      r.result = parseIng(b.result);
      r.resultCount = countOf(b.result);
    } else if (type === "furnace") {
      r.input = parseIng(b.input);
      r.result = parseIng(b.output);
      r.resultCount = countOf(b.output);
    } else if (type === "smithing_transform") {
      r.template = parseIng(b.template);
      r.base = parseIng(b.base);
      r.addition = parseIng(b.addition);
      r.result = parseIng(b.result);
    } else {
      r.input = parseIng(b.input);
      r.reagent = parseIng(b.reagent);
      r.result = parseIng(b.output);
    }
    return { recipe: r, namespace: ident.includes(":") ? ident.split(":")[0] : null };
  };
})();
