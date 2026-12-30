// The `rooms` of a run exactly as CampaignPlaces.roomsView sends them: the three Sanctuary rooms, the ten caves, the eight hovels and the twelve
// hamlets always, plus the four doors of the town Bob is in. Checks and screenshots use this, so a page is never laid out with
// fewer places than a player sees.
const fixed = [['provisions', 'sanctuary', 'Sunleaf Provisions', 'Mira', [['vital-seed', 12], ['swift-feather', 16]]], ['forge', 'sanctuary', 'Ember & Anvil', 'Smith Rowan', [['oak-charm', 10], ['ironbark-plate', 30]]],
  ['lodge', 'sanctuary', 'Scout Lodge', 'Scout Iona', []], ['hollow-gaze', 'wildlands', 'Hollow Gaze Cave', '', []], ['cinder-maw', 'wildlands', 'Cinder Maw', '', []], ['frozen-gullet', 'wildlands', 'Frozen Gullet', '', []],
  ['mossroot', 'wildlands', 'Mossroot Cavern', '', []], ['whisper-hollow', 'wildlands', 'Whisper Hollow', '', []],
  ...[['tidewell', 'Tidewell Grotto'], ['ironvein', 'Ironvein Dig'], ['thunderburrow', 'Thunder Burrow'], ['mirefall', 'Mirefall Sink'], ['dawnlit', 'Dawnlit Hollow'], ['charcoal-hovel', 'Charcoal Burner’s Hovel'], ['trapper-hovel', 'Trapper’s Hovel'], ['goatherd-hovel', 'Goatherd’s Hovel'], ['woodcutter-hovel', 'Woodcutter’s Hovel'], ['forager-hovel', 'Forager’s Hovel'], ['kitemaker-hovel', 'Kitemaker’s Hovel'], ['ferryman-hovel', 'Ferryman’s Hovel'], ['potter-hovel', 'Potter’s Hovel']].map(([id, name]) => [id, 'wildlands', name, '', []]),
  ...[['dewmoor', 'Dewmoor'], ['fernhollow', 'Fernhollow'], ['crossgate', 'Crossgate Stop'], ['windrow', 'Windrow'], ['pinecrest', 'Pinecrest'], ['ashgrove', 'Ashgrove'], ['tinker', 'Tinker Wagons'], ['harrow', 'Harrow Rest'],
    ['mossbank', 'Mossbank'], ['galemoor', 'Galemoor'], ['cinderrest', 'Cinder Rest'], ['frostpine', 'Frostpine']].map(([id, name]) => [id, 'wildlands', name, 'Host', [['vital-seed', 12], ['oak-charm', 10]]])];
const row = ([id, area, name, keeper, stock, kind = '']) => ({ id, area, name, keeper, kind, stock: stock.map(([itemId, price]) => ({ itemId, price })) });
// CampaignPlaces.CITIES, name for name: shop, merchant, broker, trader, resident, specialty. campaign-local-map-check.cjs compares them.
const cities = {
  sanctuary: [null, null, 'Nell', 'Barto', 'Wren', 0],
  fire: ['Coalbright Supply', 'Enna', 'Flint', 'Brass', 'Tavi', 1],
  ice: ['Snowcap Stores', 'Olle', 'Lyra', 'Noll', 'Edda', 0],
  earth: ['Underleaf Goods', 'Sorrel', 'Cobb', 'Reed', 'Alba', 0],
  wind: ['Kite & Cord', 'Kit', 'Perrin', 'Gust', 'Sella', 2],
  water: ['Shell Quay Supply', 'Coral', 'Maris', 'Finch', 'Ludo', 1],
  metal: ['Rivet Row Goods', 'Bron', 'Vera', 'Clink', 'Dell', 0],
  electric: ['Copper Coil Supply', 'Cora', 'Volt', 'Sparks', 'Remy', 2],
  poison: ['Reedwick Remedies', 'Sage', 'Rue', 'Mallow', 'Nim', 1],
  shadow: ['Veilwood Stores', 'Dusk', 'Onyx', 'Vesper', 'Orla', 2],
  undead: ['Lantern Goods', 'Moth', 'Hush', 'Pale', 'Elsie', 0],
  psychic: ['The Dream Cabinet', 'Lark', 'Lyric', 'Muse', 'Oren', 2],
  light: ['Sunrise Supply', 'Auri', 'Halo', 'Sol', 'Dara', 1]
};
const temples = { fire: 'Cinder Temple', ice: 'Glacier Temple', wind: 'Skyspire Temple', earth: 'Rootheart Temple', water: 'Conch Vault', electric: 'Thunder Relay Tower', metal: 'Iron Foundry Depths', poison: 'Glassroot Conservatory', light: 'Temple of the First Lantern', shadow: 'The Unlit Archive', psychic: 'The Folded Observatory', undead: 'Crypt of the Last Watch' };
const wares = [['oak-charm', 10], ['vital-seed', 12], ['swift-feather', 16], ['ironbark-plate', 30], ['heart-ember', 30], ['gale-spur', 30]];
function town(area) {
  const c = cities[area];
  if (!c) return [];
  const [shop, merchant, broker, trader, resident, n] = c, rows = [[area + '-broker', area, 'Siegeling Broker', broker, [], 'broker'], [area + '-trader', area, 'Roadside Trader', trader, [], 'trader'], [area + '-home', area, resident + '’s House', resident, [], 'home']];
  return shop ? [...rows, [area + '-shop', area, shop, merchant, [wares[n], wares[(n + 1) % 3], wares[n + 3]], 'shop'], [area + '-temple', area, temples[area], '', [], 'temple']] : rows;   // Sanctuary has Sunleaf Provisions
}
module.exports = area => [...fixed, ...town(area)].map(row);
module.exports.cities = cities;
