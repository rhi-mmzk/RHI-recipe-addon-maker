/* よく使うバニラのアイテムタグ（レシピ材料に {"tag": "..."} として使える） */
window.VANILLA_TAGS = [
  ["minecraft:planks", "Planks", "板材（全種）"],
  ["minecraft:logs", "Logs", "原木（全種）"],
  ["minecraft:logs_that_burn", "Logs that burn", "燃える原木"],
  ["minecraft:wooden_slabs", "Wooden slabs", "木のハーフブロック"],
  ["minecraft:wool", "Wool", "羊毛（全色）"],
  ["minecraft:coals", "Coals", "石炭・木炭"],
  ["minecraft:sand", "Sand", "砂（全種）"],
  ["minecraft:stone_crafting_materials", "Stone crafting materials", "石系クラフト素材"],
  ["minecraft:stone_tool_materials", "Stone tool materials", "石の道具素材"],
  ["minecraft:soul_fire_base_blocks", "Soul fire base blocks", "ソウルファイアの土台"],
  ["minecraft:is_food", "Food", "食料"],
  ["minecraft:is_meat", "Meat", "肉"],
  ["minecraft:is_fish", "Fish", "魚"],
  ["minecraft:is_cooked", "Cooked food", "調理済み食料"],
  ["minecraft:is_sword", "Swords", "剣"],
  ["minecraft:is_pickaxe", "Pickaxes", "ツルハシ"],
  ["minecraft:is_axe", "Axes", "斧"],
  ["minecraft:is_shovel", "Shovels", "シャベル"],
  ["minecraft:is_hoe", "Hoes", "クワ"],
  ["minecraft:is_armor", "Armor", "防具"],
  ["minecraft:boats", "Boats", "ボート"],
  ["minecraft:arrow", "Arrows", "矢"],
  ["minecraft:banner", "Banners", "旗"],
  ["minecraft:decorated_pot_sherds", "Pottery sherds", "陶器の破片"],
  ["minecraft:trim_templates", "Trim templates", "装飾鍛冶型"],
  ["minecraft:trim_materials", "Trim materials", "装飾素材"],
  ["minecraft:transform_templates", "Transform templates", "変換鍛冶型"],
  ["minecraft:transform_materials", "Transform materials", "変換素材"],
  ["minecraft:transformable_items", "Transformable items", "変換可能アイテム"],
  ["minecraft:music_disc", "Music discs", "レコード"],
  ["minecraft:spawn_egg", "Spawn eggs", "スポーンエッグ"]
];

/* 醸造レシピ用のポーション識別子（文字列形式でのみ使用可） */
window.POTION_TYPES = [
  ["water", "水入り瓶"], ["awkward", "奇妙なポーション"], ["mundane", "ありふれたポーション"], ["thick", "濃厚なポーション"],
  ["healing", "治癒"], ["strong_healing", "治癒 II"], ["regeneration", "再生"], ["long_regeneration", "再生（延長）"],
  ["strong_regeneration", "再生 II"], ["swiftness", "移動速度上昇"], ["long_swiftness", "移動速度上昇（延長）"],
  ["strong_swiftness", "移動速度上昇 II"], ["strength", "攻撃力上昇"], ["long_strength", "攻撃力上昇（延長）"],
  ["strong_strength", "攻撃力上昇 II"], ["harming", "負傷"], ["strong_harming", "負傷 II"], ["poison", "毒"],
  ["long_poison", "毒（延長）"], ["strong_poison", "毒 II"], ["slowness", "移動速度低下"], ["long_slowness", "移動速度低下（延長）"],
  ["strong_slowness", "移動速度低下 IV"], ["weakness", "弱化"], ["long_weakness", "弱化（延長）"],
  ["water_breathing", "水中呼吸"], ["long_water_breathing", "水中呼吸（延長）"], ["fire_resistance", "耐火"],
  ["long_fire_resistance", "耐火（延長）"], ["nightvision", "暗視"], ["long_nightvision", "暗視（延長）"],
  ["invisibility", "透明化"], ["long_invisibility", "透明化（延長）"], ["leaping", "跳躍力上昇"],
  ["long_leaping", "跳躍力上昇（延長）"], ["strong_leaping", "跳躍力上昇 II"], ["slow_falling", "落下速度低下"],
  ["long_slow_falling", "落下速度低下（延長）"], ["turtle_master", "タートルマスター"],
  ["long_turtle_master", "タートルマスター（延長）"], ["strong_turtle_master", "タートルマスター II"],
  ["wither", "衰弱"], ["infested", "虫食い"], ["oozing", "滲出"], ["weaving", "機織"], ["wind_charged", "蓄風"]
];

/* バニラの作業台系タグ */
window.STATION_TAGS = {
  crafting: [["crafting_table", "作業台 / インベントリ"], ["stonecutter", "石切台"]],
  furnace: [["furnace", "かまど"], ["blast_furnace", "溶鉱炉"], ["smoker", "燻製器"], ["campfire", "焚き火"], ["soul_campfire", "魂の焚き火"]],
  brewing: [["brewing_stand", "醸造台"]],
  smithing: [["smithing_table", "鍛冶台"]]
};
