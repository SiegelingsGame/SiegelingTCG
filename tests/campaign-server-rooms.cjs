// The `rooms` of a run exactly as CampaignPlaces.roomsView sends them: the three Sanctuary rooms, the five caves and the twelve
// hamlets always, plus the four doors of the town Bob is in. Checks and screenshots use this, so a page is never laid out with
// fewer places than a player sees.
const fixed = [['provisions', 'sanctuary', 'Sunleaf Provisions', 'Mira', [['vital-seed', 12], ['swift-feather', 16]]], ['forge', 'sanctuary', 'Ember & Anvil', 'Smith Rowan', [['oak-charm', 10], ['ironbark-plate', 30]]],
  ['lodge', 'sanctuary', 'Scout Lodge', 'Scout Iona', []], ['hollow-gaze', 'wildlands', 'Hollow Gaze Cave', '', []], ['cinder-maw', 'wildlands', 'Cinder Maw', '', []], ['frozen-gullet', 'wildlands', 'Frozen Gullet', '', []],
  ['mossroot', 'wildlands', 'Mossroot Cavern', '', []], ['whisper-hollow', 'wildlands', 'Whisper Hollow', '', []],
  ...[['dewmoor', 'Dewmoor'], ['fernhollow', 'Fernhollow'], ['crossgate', 'Crossgate Stop'], ['windrow', 'Windrow'], ['pinecrest', 'Pinecrest'], ['ashgrove', 'Ashgrove'], ['tinker', 'Tinker Wagons'], ['harrow', 'Harrow Rest'],
    ['mossbank', 'Mossbank'], ['galemoor', 'Galemoor'], ['cinderrest', 'Cinder Rest'], ['frostpine', 'Frostpine']].map(([id, name]) => [id, 'wildlands', name, 'Host', [['vital-seed', 12], ['oak-charm', 10]]])];
const row = ([id, area, name, keeper, stock, kind = '']) => ({ id, area, name, keeper, kind, stock: stock.map(([itemId, price]) => ({ itemId, price })) });
module.exports = area => [...fixed, ...(area === 'wildlands' ? [] : [[area + '-broker', area, 'Siegeling Broker', 'Nell', [], 'broker'], [area + '-trader', area, 'Roadside Trader', 'Barto', [], 'trader'], [area + '-home', area, 'Wren’s House', 'Wren', [], 'home'],
  ...(area === 'sanctuary' ? [] : [[area + '-shop', area, 'Realm Shop', 'Enna', [['vital-seed', 12], ['swift-feather', 16], ['gale-spur', 30]], 'shop']])])].map(row);
