/*
 * Siege animated sprite registry, shared by the Siege battle (adventure.js) and
 * the hub's card sheet (home-redesign.js, Siege tab). One copy of the numbers:
 * a sheet re-cut by tools/sprites/slice-*.py changes here only.
 */
(function () {
  'use strict';
  // w/h: the shared cell; fit: how much of the cell's height the idle body
  // fills (the cell also holds raised swords and attack effects), so every
  // sheet renders its body at the same size; base: share of the cell below the
  // feet (petals lying on the ground), sunk below the floor so the feet meet
  // the shadow; frames: strip length per pose. slice-*.py prints all of these.
  // Hosting serves /img as immutable for a year, so a redrawn sheet must ship under
  // a new file name (the -v2- in some dirs below). Reusing the old name leaves
  // returning players with the old strip cut at the new frame size, and the figure
  // slides across its cell.
  var sheets = {
    squirebud: { dir: '/img/sprites/squirebud/squirebud-v2-', w: 642, h: 337, fit: 0.82, base: 0.018, bulk: 0.7,
      frames: { idle: 4, walk: 4, attack: 4, cheer: 4, hurt: 4, fainted: 4 } },
    floraknight: { dir: '/img/sprites/floraknight/floraknight-', w: 526, h: 264, fit: 0.667, base: 0.091, bulk: 0.72,
      frames: { idle: 7, walk: 9, attack: 7, cheer: 4, hurt: 3, fainted: 2 } },
    generoot: { dir: '/img/sprites/generoot/generoot-', w: 518, h: 258, fit: 0.678, base: 0.027, bulk: 0.78,
      frames: { idle: 8, walk: 9, attack: 6, cheer: 4, hurt: 3, fainted: 2 } },
    sundile: { dir: '/img/sprites/sundile/sundile-', w: 552, h: 224, fit: 0.723, base: 0.027, bulk: 0.77,
      frames: { idle: 9, walk: 9, attack: 8, cheer: 4, hurt: 3, fainted: 2 } },
    raydile: { dir: '/img/sprites/raydile/raydile-v2-', w: 258, h: 178, fit: 0.843, base: 0.045, bulk: 0.73,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    solgator: { dir: '/img/sprites/solgator/solgator-v3-', w: 198, h: 182, fit: 0.841, base: 0.044, bulk: 0.79,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    cacty: { dir: '/img/sprites/cacty/cacty-v2-', w: 214, h: 183, fit: 0.836, base: 0.055, bulk: 0.75,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    jackedty: { dir: '/img/sprites/jackedty/jackedty-', w: 352, h: 219, fit: 0.744, base: 0.027, bulk: 0.76,
      frames: { idle: 9, walk: 9, attack: 7, cheer: 4, hurt: 3, fainted: 2 } },
    cactyjackedty: { dir: '/img/sprites/cactyjackedty/cactyjackedty-', w: 374, h: 235, fit: 0.681, base: 0.03, bulk: 0.82,
      frames: { idle: 9, walk: 9, attack: 6, cheer: 4, hurt: 3, fainted: 2 } },
    breezee: { dir: '/img/sprites/breezee/breezee-v2-', w: 182, h: 173, fit: 0.786, base: 0.092, bulk: 0.8,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    gagglestand: { dir: '/img/sprites/gagglestand/gagglestand-v3-', w: 238, h: 187, fit: 0.85, base: 0.059, bulk: 0.61,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    hurricrane: { dir: '/img/sprites/hurricrane/hurricrane-v2-', w: 194, h: 181, fit: 0.867, base: 0.05, bulk: 0.65,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    fawny: { dir: '/img/sprites/fawny/fawny-v2-', w: 266, h: 207, fit: 0.831, base: 0.024, bulk: 0.69,
      frames: { idle: 8, walk: 8, attack: 4, cheer: 4, hurt: 3, fainted: 2 } },
    chilldoe: { dir: '/img/sprites/chilldoe/chilldoe-v2-', w: 202, h: 181, fit: 0.867, base: 0.05, bulk: 0.59,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    frostag: { dir: '/img/sprites/frostag/frostag-', w: 366, h: 240, fit: 0.817, base: 0.025, bulk: 0.62,
      frames: { idle: 8, walk: 8, attack: 7, cheer: 4, hurt: 3, fainted: 2 } },
    draco: { dir: '/img/sprites/draco/draco-', w: 254, h: 153, fit: 0.843, base: 0.059, bulk: 0.82,
      frames: { idle: 8, walk: 8, attack: 6, cheer: 5, hurt: 4, fainted: 4 } },
    dracoil: { dir: '/img/sprites/dracoil/dracoil-', w: 450, h: 159, fit: 0.943, base: 0.025, bulk: 0.83,
      frames: { idle: 7, walk: 7, attack: 7, cheer: 5, hurt: 4, fainted: 4 } },
    emberfox: { dir: '/img/sprites/emberfox/emberfox-', w: 224, h: 153, fit: 0.89, base: 0.071, bulk: 0.73,
      frames: { idle: 8, walk: 8, attack: 6, cheer: 5, hurt: 4, fainted: 4 } },
    firsky: { dir: '/img/sprites/firsky/firsky-v2-', w: 226, h: 159, fit: 0.925, base: 0.06, bulk: 0.7,
      frames: { idle: 8, walk: 8, attack: 7, cheer: 5, hurt: 4, fainted: 7 } },
    pylord: { dir: '/img/sprites/pylord/pylord-v2-', w: 254, h: 212, fit: 0.894, base: 0.053, bulk: 0.73,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 5, hurt: 4, fainted: 4 } },
    hotty: { dir: '/img/sprites/hotty/hotty-v2-', w: 214, h: 181, fit: 0.867, base: 0.039, bulk: 0.64,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    bearby: { dir: '/img/sprites/bearby/bearby-', w: 174, h: 181, fit: 0.867, base: 0.066, bulk: 0.66,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    bearnade: { dir: '/img/sprites/bearnade/bearnade-', w: 220, h: 176, fit: 0.898, base: 0.051, bulk: 0.61,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    bearzooka: { dir: '/img/sprites/bearzooka/bearzooka-', w: 186, h: 186, fit: 0.876, base: 0.027, bulk: 0.66,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    guerilla: { dir: '/img/sprites/guerilla/guerilla-', w: 194, h: 185, fit: 0.822, base: 0.038, bulk: 0.76,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    bonoblade: { dir: '/img/sprites/bonoblade/bonoblade-v2-', w: 192, h: 182, fit: 0.841, base: 0.027, bulk: 0.71,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    sleaf: { dir: '/img/sprites/sleaf/sleaf-', w: 182, h: 190, fit: 0.795, base: 0.084, bulk: 0.62,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    gymstone: { dir: '/img/sprites/gymstone/gymstone-', w: 186, h: 180, fit: 0.878, base: 0.044, bulk: 0.66,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    dracosleaf: { dir: '/img/sprites/dracosleaf/dracosleaf-', w: 200, h: 184, fit: 0.837, base: 0.076, bulk: 0.7,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    applehead: { dir: '/img/sprites/applehead/applehead-', w: 172, h: 181, fit: 0.884, base: 0.044, bulk: 0.69,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    sleafwyrm: { dir: '/img/sprites/sleafwyrm/sleafwyrm-', w: 200, h: 190, fit: 0.832, base: 0.074, bulk: 0.55,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    pylme: { dir: '/img/sprites/pylme/pylme-', w: 194, h: 175, fit: 0.811, base: 0.034, bulk: 0.76,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    mossy: { dir: '/img/sprites/mossy/mossy-', w: 218, h: 180, fit: 0.867, base: 0.039, bulk: 0.63,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    falcool: { dir: '/img/sprites/falcool/falcool-v2-', w: 192, h: 174, fit: 0.845, base: 0.086, bulk: 0.71,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    falcoat: { dir: '/img/sprites/falcoat/falcoat-v2-', w: 234, h: 175, fit: 0.806, base: 0.034, bulk: 0.84,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    peatbeak: { dir: '/img/sprites/peatbeak/peatbeak-v2-', w: 238, h: 182, fit: 0.863, base: 0.049, bulk: 0.67,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    shellshock: { dir: '/img/sprites/shellshock/shellshock-', w: 194, h: 179, fit: 0.804, base: 0.045, bulk: 0.74,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    strikehawk: { dir: '/img/sprites/strikehawk/strikehawk-v2-', w: 252, h: 173, fit: 0.705, base: 0.098, bulk: 0.78,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    skydon: { dir: '/img/sprites/skydon/skydon-v2-', w: 234, h: 188, fit: 0.835, base: 0.08, bulk: 0.66,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    pursephone: { dir: '/img/sprites/pursephone/pursephone-', w: 232, h: 187, fit: 0.856, base: 0.053, bulk: 0.66,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    cloudpuff: { dir: '/img/sprites/cloudpuff/cloudpuff-', w: 194, h: 182, fit: 0.813, base: 0.104, bulk: 0.75,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    cloudwisp: { dir: '/img/sprites/cloudwisp/cloudwisp-', w: 182, h: 192, fit: 0.833, base: 0.109, bulk: 0.59,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    cloudsprite: { dir: '/img/sprites/cloudsprite/cloudsprite-', w: 218, h: 183, fit: 0.858, base: 0.082, bulk: 0.62,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    lofty: { dir: '/img/sprites/lofty/lofty-v2-', w: 232, h: 180, fit: 0.883, base: 0.044, bulk: 0.68,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    aerovane: { dir: '/img/sprites/aerovane/aerovane-', w: 196, h: 183, fit: 0.825, base: 0.049, bulk: 0.7,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    cozycub: { dir: '/img/sprites/cozycub/cozycub-', w: 204, h: 182, fit: 0.725, base: 0.071, bulk: 0.89,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    icewee: { dir: '/img/sprites/icewee/icewee-v2-', w: 214, h: 174, fit: 0.81, base: 0.052, bulk: 0.79,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    frostfly: { dir: '/img/sprites/frostfly/frostfly-', w: 218, h: 179, fit: 0.771, base: 0.095, bulk: 0.74,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    frosty: { dir: '/img/sprites/frosty/frosty-', w: 220, h: 186, fit: 0.871, base: 0.043, bulk: 0.66,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    lumina: { dir: '/img/sprites/lumina/lumina-', w: 232, h: 191, fit: 0.743, base: 0.11, bulk: 0.7,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    glaciemperor: { dir: '/img/sprites/glaciemperor/glaciemperor-', w: 200, h: 175, fit: 0.823, base: 0.057, bulk: 0.81,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    glowbear: { dir: '/img/sprites/glowbear/glowbear-', w: 256, h: 171, fit: 0.807, base: 0.058, bulk: 0.73,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    ragguette: { dir: '/img/sprites/ragguette/ragguette-v2-', w: 238, h: 186, fit: 0.823, base: 0.086, bulk: 0.71,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    spookweed: { dir: '/img/sprites/spookweed/spookweed-', w: 234, h: 167, fit: 0.856, base: 0.102, bulk: 0.83,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    moisty: { dir: '/img/sprites/moisty/moisty-', w: 192, h: 179, fit: 0.855, base: 0.078, bulk: 0.67,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    iternity: { dir: '/img/sprites/iternity/iternity-', w: 202, h: 175, fit: 0.817, base: 0.051, bulk: 0.82,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    penitence: { dir: '/img/sprites/penitence/penitence-', w: 206, h: 200, fit: 0.825, base: 0.12, bulk: 0.75,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    bony: { dir: '/img/sprites/bony/bony-', w: 246, h: 171, fit: 0.901, base: 0.047, bulk: 0.68,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    sheenx: { dir: '/img/sprites/sheenx/sheenx-v2-', w: 248, h: 235, fit: 0.796, base: 0.026, bulk: 0.74,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    cindergil: { dir: '/img/sprites/cindergil/cindergil-', w: 216, h: 182, fit: 0.599, base: 0.17, bulk: 0.88,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    emberfin: { dir: '/img/sprites/emberfin/emberfin-', w: 218, h: 174, fit: 0.649, base: 0.098, bulk: 0.85,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    purseus: { dir: '/img/sprites/purseus/purseus-v2-', w: 220, h: 185, fit: 0.908, base: 0.049, bulk: 0.6,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    pursula: { dir: '/img/sprites/pursula/pursula-', w: 218, h: 182, fit: 0.912, base: 0.049, bulk: 0.65,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    tortankbreaker: { dir: '/img/sprites/tortankbreaker/tortankbreaker-', w: 188, h: 171, fit: 0.889, base: 0.047, bulk: 0.76,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    zappy: { dir: '/img/sprites/zappy/zappy-v3-', w: 274, h: 179, fit: 0.888, base: 0.067, bulk: 0.62,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    steamy: { dir: '/img/sprites/steamy/steamy-', w: 202, h: 164, fit: 0.89, base: 0.049, bulk: 0.69,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    slimy: { dir: '/img/sprites/slimy/slimy-v2-', w: 290, h: 172, fit: 0.878, base: 0.035, bulk: 0.7,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    umbry: { dir: '/img/sprites/umbry/umbry-', w: 238, h: 176, fit: 0.881, base: 0.062, bulk: 0.63,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    cosmicoracle: { dir: '/img/sprites/cosmicoracle/cosmicoracle-v3-', w: 210, h: 194, fit: 0.835, base: 0.077, bulk: 0.79,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    glowy: { dir: '/img/sprites/glowy/glowy-v2-', w: 210, h: 196, fit: 0.816, base: 0.107, bulk: 0.67,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    thinky: { dir: '/img/sprites/thinky/thinky-', w: 236, h: 190, fit: 0.884, base: 0.089, bulk: 0.64,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    prantis: { dir: '/img/sprites/prantis/prantis-', w: 178, h: 197, fit: 0.777, base: 0.132, bulk: 0.61,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    patience: { dir: '/img/sprites/patience/patience-', w: 206, h: 195, fit: 0.826, base: 0.113, bulk: 0.73,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    mors: { dir: '/img/sprites/mors/mors-v2-', w: 266, h: 181, fit: 0.89, base: 0.088, bulk: 0.71,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    livingwood: { dir: '/img/sprites/livingwood/livingwood-v2-', w: 222, h: 181, fit: 0.884, base: 0.066, bulk: 0.62,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    toxsleaf: { dir: '/img/sprites/toxsleaf/toxsleaf-', w: 202, h: 181, fit: 0.829, base: 0.066, bulk: 0.76,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    voiboy: { dir: '/img/sprites/voiboy/voiboy-', w: 212, h: 211, fit: 0.801, base: 0.028, bulk: 0.77,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    gos: { dir: '/img/sprites/gos/gos-', w: 206, h: 175, fit: 0.874, base: 0.04, bulk: 0.74,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    slandcastle: { dir: '/img/sprites/slandcastle/slandcastle-', w: 192, h: 183, fit: 0.792, base: 0.071, bulk: 0.89,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    dreadmeow: { dir: '/img/sprites/dreadmeow/dreadmeow-', w: 208, h: 182, fit: 0.874, base: 0.06, bulk: 0.74,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    echo: { dir: '/img/sprites/echo/echo-', w: 196, h: 188, fit: 0.83, base: 0.053, bulk: 0.65,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    skulldugger: { dir: '/img/sprites/skulldugger/skulldugger-', w: 216, h: 180, fit: 0.761, base: 0.1, bulk: 0.81,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    golork: { dir: '/img/sprites/golork/golork-', w: 196, h: 174, fit: 0.885, base: 0.034, bulk: 0.79,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    slandkingdom: { dir: '/img/sprites/slandkingdom/slandkingdom-v2-', w: 206, h: 178, fit: 0.854, base: 0.039, bulk: 0.84,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    slandy: { dir: '/img/sprites/slandy/slandy-', w: 218, h: 181, fit: 0.801, base: 0.055, bulk: 0.85,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    echolustrious: { dir: '/img/sprites/echolustrious/echolustrious-', w: 206, h: 192, fit: 0.807, base: 0.104, bulk: 0.74,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    echowing: { dir: '/img/sprites/echowing/echowing-', w: 202, h: 182, fit: 0.846, base: 0.126, bulk: 0.68,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    voib: { dir: '/img/sprites/voib/voib-v2-', w: 196, h: 196, fit: 0.643, base: 0.138, bulk: 0.92,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    voidmaw: { dir: '/img/sprites/voidmaw/voidmaw-', w: 214, h: 188, fit: 0.771, base: 0.09, bulk: 0.83,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    siegebot: { dir: '/img/sprites/siegebot/siegebot-', w: 212, h: 182, fit: 0.769, base: 0.033, bulk: 0.78,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    blastro: { dir: '/img/sprites/blastro/blastro-', w: 236, h: 180, fit: 0.867, base: 0.05, bulk: 0.66,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    tortankbulwark: { dir: '/img/sprites/tortankbulwark/tortankbulwark-', w: 196, h: 178, fit: 0.792, base: 0.056, bulk: 0.87,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    drillbo: { dir: '/img/sprites/drillbo/drillbo-', w: 206, h: 187, fit: 0.882, base: 0.075, bulk: 0.67,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    constructo: { dir: '/img/sprites/constructo/constructo-v2-', w: 200, h: 180, fit: 0.8, base: 0.067, bulk: 0.77,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    clangbro: { dir: '/img/sprites/clangbro/clangbro-', w: 228, h: 181, fit: 0.829, base: 0.05, bulk: 0.75,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    luvy: { dir: '/img/sprites/luvy/luvy-', w: 228, h: 175, fit: 0.863, base: 0.046, bulk: 0.75,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    luvysore: { dir: '/img/sprites/luvysore/luvysore-', w: 198, h: 186, fit: 0.855, base: 0.043, bulk: 0.64,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    luvyduvysore: { dir: '/img/sprites/luvyduvysore/luvyduvysore-', w: 218, h: 187, fit: 0.872, base: 0.043, bulk: 0.64,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    mentaroo: { dir: '/img/sprites/mentaroo/mentaroo-v2-', w: 198, h: 191, fit: 0.801, base: 0.11, bulk: 0.5,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    mentarak: { dir: '/img/sprites/mentarak/mentarak-v2-', w: 190, h: 177, fit: 0.751, base: 0.13, bulk: 0.61,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    papapa: { dir: '/img/sprites/papapa/papapa-', w: 244, h: 179, fit: 0.81, base: 0.073, bulk: 0.76,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    blinky: { dir: '/img/sprites/blinky/blinky-v2-', w: 172, h: 176, fit: 0.83, base: 0.034, bulk: 0.66,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    newt: { dir: '/img/sprites/newt/newt-v2-', w: 210, h: 177, fit: 0.791, base: 0.096, bulk: 0.82,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    newton: { dir: '/img/sprites/newton/newton-', w: 194, h: 186, fit: 0.753, base: 0.07, bulk: 0.81,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    zeel: { dir: '/img/sprites/zeel/zeel-v2-', w: 222, h: 192, fit: 0.797, base: 0.089, bulk: 0.78,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    ceeponee: { dir: '/img/sprites/ceeponee/ceeponee-', w: 206, h: 177, fit: 0.797, base: 0.068, bulk: 0.63,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    monkwatt: { dir: '/img/sprites/monkwatt/monkwatt-', w: 202, h: 171, fit: 0.76, base: 0.07, bulk: 0.76,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    staticap: { dir: '/img/sprites/staticap/staticap-', w: 186, h: 176, fit: 0.824, base: 0.068, bulk: 0.71,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    clawkid: { dir: '/img/sprites/clawkid/clawkid-', w: 292, h: 219, fit: 0.635, base: 0.105, bulk: 0.86,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    ceehorcee: { dir: '/img/sprites/ceehorcee/ceehorcee-v2-', w: 200, h: 175, fit: 0.817, base: 0.12, bulk: 0.69,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    simicircuit: { dir: '/img/sprites/simicircuit/simicircuit-', w: 208, h: 174, fit: 0.839, base: 0.08, bulk: 0.67,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    joltram: { dir: '/img/sprites/joltram/joltram-v2-', w: 212, h: 176, fit: 0.835, base: 0.051, bulk: 0.68,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    jawbite: { dir: '/img/sprites/jawbite/jawbite-v2-', w: 264, h: 229, fit: 0.703, base: 0.1, bulk: 0.78,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    hydroxyl: { dir: '/img/sprites/hydroxyl/hydroxyl-', w: 264, h: 247, fit: 0.66, base: 0.093, bulk: 0.74,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    ceesteed: { dir: '/img/sprites/ceesteed/ceesteed-', w: 196, h: 176, fit: 0.886, base: 0.04, bulk: 0.67,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    kilokong: { dir: '/img/sprites/kilokong/kilokong-v2-', w: 192, h: 183, fit: 0.76, base: 0.071, bulk: 0.79,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    bleetstrike: { dir: '/img/sprites/bleetstrike/bleetstrike-', w: 208, h: 187, fit: 0.872, base: 0.075, bulk: 0.53,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    conchious: { dir: '/img/sprites/conchious/conchious-', w: 222, h: 182, fit: 0.841, base: 0.088, bulk: 0.57,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    pylook: { dir: '/img/sprites/pylook/pylook-', w: 196, h: 191, fit: 0.832, base: 0.058, bulk: 0.67,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    pyleer: { dir: '/img/sprites/pyleer/pyleer-v2-', w: 192, h: 198, fit: 0.818, base: 0.071, bulk: 0.73,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    jawby: { dir: '/img/sprites/jawby/jawby-', w: 194, h: 159, fit: 0.698, base: 0.082, bulk: 0.93,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    shellpack: { dir: '/img/sprites/shellpack/shellpack-', w: 188, h: 180, fit: 0.722, base: 0.083, bulk: 0.85,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    spoutyl: { dir: '/img/sprites/spoutyl/spoutyl-', w: 226, h: 187, fit: 0.775, base: 0.086, bulk: 0.74,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    droxyl: { dir: '/img/sprites/droxyl/droxyl-', w: 232, h: 177, fit: 0.859, base: 0.056, bulk: 0.74,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    torqlander: { dir: '/img/sprites/torqlander/torqlander-', w: 206, h: 182, fit: 0.797, base: 0.071, bulk: 0.74,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    icecuewee: { dir: '/img/sprites/icecuewee/icecuewee-v2-', w: 208, h: 179, fit: 0.821, base: 0.039, bulk: 0.75,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    clawqueen: { dir: '/img/sprites/clawqueen/clawqueen-', w: 208, h: 187, fit: 0.84, base: 0.053, bulk: 0.55,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } },
    shellnaut: { dir: '/img/sprites/shellnaut/shellnaut-', w: 208, h: 177, fit: 0.842, base: 0.051, bulk: 0.81,
      frames: { idle: 8, walk: 8, attack: 8, cheer: 8, hurt: 8, fainted: 8 } }
  };
  // displayCardId -> ANIM_SPRITES key, for Siegelings whose sheets have shipped.
  var cards = { squirebud: 'squirebud', floraknight: 'floraknight', generoot: 'generoot',
    sundile: 'sundile', raydile: 'raydile', solgator: 'solgator',
    cacty: 'cacty', jackedty: 'jackedty', cactyjackedty: 'cactyjackedty', 'cactyjacked-ty': 'cactyjackedty',
    breezee: 'breezee', gagglestand: 'gagglestand', hurricrane: 'hurricrane',
    fawny: 'fawny', chilldoe: 'chilldoe', frostag: 'frostag',
    draco: 'draco', dracoil: 'dracoil',
    emberfox: 'emberfox', firsky: 'firsky', pylord: 'pylord',
    hotty: 'hotty', bearby: 'bearby', bearnade: 'bearnade', bearzooka: 'bearzooka',
    guerilla: 'guerilla', bonoblade: 'bonoblade', sleaf: 'sleaf', gymstone: 'gymstone', dracosleaf: 'dracosleaf', applehead: 'applehead', sleafwyrm: 'sleafwyrm', pylme: 'pylme', mossy: 'mossy',
    falcool: 'falcool', falcoat: 'falcoat', peatbeak: 'peatbeak', shellshock: 'shellshock', strikehawk: 'strikehawk', skydon: 'skydon', pursephone: 'pursephone',
    cloudpuff: 'cloudpuff', cloudwisp: 'cloudwisp', cloudsprite: 'cloudsprite', lofty: 'lofty', aerovane: 'aerovane',
    cozycub: 'cozycub', icewee: 'icewee', frostfly: 'frostfly', frosty: 'frosty', lumina: 'lumina', glaciemperor: 'glaciemperor', iternity: 'iternity', penitence: 'penitence', bony: 'bony', sheenx: 'sheenx', cindergil: 'cindergil', emberfin: 'emberfin', purseus: 'purseus', pursula: 'pursula', moisty: 'moisty', glowbear: 'glowbear', ragguette: 'ragguette', spookweed: 'spookweed', 'new-siegling-4': 'tortankbreaker', zappy: 'zappy', steamy: 'steamy', slimy: 'slimy', umbry: 'umbry', cosmicoracle: 'cosmicoracle', glowy: 'glowy', thinky: 'thinky', prantis: 'prantis', patience: 'patience', mors: 'mors', livingwood: 'livingwood', toxsleaf: 'toxsleaf', 'Voiboy': 'voiboy', gos: 'gos', slandcastle: 'slandcastle', dreadmeow: 'dreadmeow', echo: 'echo', 'Skulldugger': 'skulldugger', golork: 'golork', 'sland-king-dom': 'slandkingdom', slandy: 'slandy', echolustrious: 'echolustrious', echowing: 'echowing', 'Voib': 'voib', voidmaw: 'voidmaw', siegebot: 'siegebot', blastro: 'blastro', 'new-siegling-2': 'tortankbulwark', drillbo: 'drillbo', constructo: 'constructo', 'Clangbro': 'clangbro', luvy: 'luvy', luvysore: 'luvysore', luvyduvysore: 'luvyduvysore', mentaroo: 'mentaroo', mentarak: 'mentarak', papapa: 'papapa', blinky: 'blinky', newt: 'newt', newton: 'newton', 'new-siegli': 'zeel',
    ceeponee: 'ceeponee', monkwatt: 'monkwatt', staticap: 'staticap', clawkid: 'clawkid', ceehorcee: 'ceehorcee', simicircuit: 'simicircuit', joltram: 'joltram', jawbite: 'jawbite', hydroxyl: 'hydroxyl', ceesteed: 'ceesteed', kilokong: 'kilokong', bleetstrike: 'bleetstrike', conchious: 'conchious', pylook: 'pylook', pyleer: 'pyleer',
    jawby: 'jawby', shellpack: 'shellpack', spoutyl: 'spoutyl', droxyl: 'droxyl', torqlander: 'torqlander', icecuewee: 'icecuewee', clawqueen: 'clawqueen', shellnaut: 'shellnaut' };
  // Siegelings are sized by rarity, in even steps from a Common (the basic size,
  // 0.72 of Squire Bob's figure) to twice that for Legendary. Mythic is not a
  // card rarity today; it sizes as Legendary should it appear. The table is the
  // catalog rarity per sheet, used when the caller has no live card to read.
  var rarities = { squirebud: 'COMMON', floraknight: 'UNCOMMON', generoot: 'RARE',
    sundile: 'COMMON', raydile: 'UNCOMMON', solgator: 'EPIC',
    cacty: 'COMMON', jackedty: 'UNCOMMON', cactyjackedty: 'RARE',
    breezee: 'COMMON', gagglestand: 'UNCOMMON', hurricrane: 'EPIC',
    fawny: 'COMMON', chilldoe: 'UNCOMMON', frostag: 'RARE',
    draco: 'COMMON', dracoil: 'RARE',
    emberfox: 'COMMON', firsky: 'COMMON', pylord: 'LEGENDARY',
    hotty: 'EPIC', bearby: 'COMMON', bearnade: 'RARE', bearzooka: 'EPIC',
    guerilla: 'RARE', bonoblade: 'UNCOMMON', sleaf: 'COMMON', gymstone: 'LEGENDARY', dracosleaf: 'EPIC', applehead: 'COMMON', sleafwyrm: 'RARE', pylme: 'COMMON', mossy: 'EPIC',
    falcool: 'COMMON', falcoat: 'UNCOMMON', peatbeak: 'RARE', shellshock: 'RARE', strikehawk: 'RARE', skydon: 'RARE', pursephone: 'EPIC',
    cloudpuff: 'COMMON', cloudwisp: 'UNCOMMON', cloudsprite: 'EPIC', lofty: 'EPIC', aerovane: 'LEGENDARY',
    cozycub: 'COMMON', icewee: 'COMMON', frostfly: 'COMMON', frosty: 'EPIC', lumina: 'EPIC', glaciemperor: 'LEGENDARY', iternity: 'LEGENDARY', penitence: 'LEGENDARY', bony: 'EPIC', sheenx: 'EPIC', cindergil: 'RARE', emberfin: 'UNCOMMON', purseus: 'UNCOMMON', pursula: 'COMMON', moisty: 'EPIC', glowbear: 'COMMON', ragguette: 'COMMON', spookweed: 'COMMON', tortankbreaker: 'RARE', zappy: 'EPIC', steamy: 'EPIC', slimy: 'EPIC', umbry: 'EPIC', cosmicoracle: 'LEGENDARY', glowy: 'EPIC', thinky: 'EPIC', prantis: 'EPIC', patience: 'LEGENDARY', mors: 'LEGENDARY', livingwood: 'EPIC', toxsleaf: 'LEGENDARY', voiboy: 'RARE', gos: 'LEGENDARY', slandcastle: 'RARE', dreadmeow: 'UNCOMMON', echo: 'COMMON', skulldugger: 'RARE', golork: 'EPIC', slandkingdom: 'EPIC', slandy: 'COMMON', echolustrious: 'RARE', echowing: 'UNCOMMON', voib: 'UNCOMMON', voidmaw: 'EPIC', siegebot: 'LEGENDARY', blastro: 'UNCOMMON', tortankbulwark: 'RARE', drillbo: 'COMMON', constructo: 'RARE', clangbro: 'EPIC', luvy: 'COMMON', luvysore: 'UNCOMMON', luvyduvysore: 'RARE', mentaroo: 'COMMON', mentarak: 'RARE', papapa: 'COMMON', blinky: 'COMMON', newt: 'COMMON', newton: 'RARE', zeel: 'LEGENDARY',
    ceeponee: 'COMMON', monkwatt: 'COMMON', staticap: 'COMMON', clawkid: 'UNCOMMON', ceehorcee: 'UNCOMMON', simicircuit: 'UNCOMMON', joltram: 'UNCOMMON', jawbite: 'RARE', hydroxyl: 'RARE', ceesteed: 'RARE', kilokong: 'RARE', bleetstrike: 'EPIC', conchious: 'LEGENDARY', pylook: 'COMMON', pyleer: 'RARE',
    jawby: 'COMMON', shellpack: 'COMMON', spoutyl: 'COMMON', droxyl: 'UNCOMMON', torqlander: 'UNCOMMON', icecuewee: 'UNCOMMON', clawqueen: 'RARE', shellnaut: 'RARE' };
  var COMMON_VS_SQUIRE = 0.72;
  var RARITY_SCALE = { COMMON: 1, UNCOMMON: 1.25, RARE: 1.5, EPIC: 1.75, LEGENDARY: 2, MYTHIC: 2 };
  // ---- Overlay cutouts: the fallback figure for a Siegeling with no sheet ----
  // A card's OVERLAY art is its creature on a transparent ground (REPLACE and
  // FULL_CARD art are rectangles that would read as a framed picture).
  var STORAGE_PREFIX = 'https://firebasestorage.googleapis.com/';
  function overlayUrl(card) {
    if (!card) return '';
    var c = card.card || {};
    var mode = String(card.cardArtMode || card.artMode || c.cardArtMode || '').toUpperCase();
    var url = String(card.cardArtUrl || c.cardArtUrl || card.artUrl || '').trim();
    return mode === 'OVERLAY' ? url : '';
  }
  // Storage sends no CORS header, so pixels (and WebGL textures) come through our
  // own art mirror, which also serves a resized copy.
  function cutoutSrc(url, width) {
    return url.indexOf(STORAGE_PREFIX) === 0
      ? '/api/cards/art-mirror?w=' + (width || 480) + '&url=' + encodeURIComponent(url) : url;
  }
  // The creature's alpha bounds as fractions of the image, so a cutout can be
  // sized by its body rather than the file's padding (the hub does the same).
  // Unreadable images fall back to the whole frame.
  var bounds = {};
  function measureCutout(url, width, cb) {
    var key = (width || 480) + '|' + url;
    var hit = bounds[key];
    if (hit && hit.done) { cb(hit.value); return; }
    if (hit) { hit.waiters.push(cb); return; }
    hit = bounds[key] = { done: false, waiters: [cb], value: null };
    function finish(v) {
      hit.done = true; hit.value = v;
      hit.waiters.forEach(function (f) { f(v); });
      hit.waiters = [];
    }
    var img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = function () {
      var aspect = img.naturalWidth / (img.naturalHeight || 1) || 1;
      var full = { top: 0, bottom: 1, left: 0, right: 1, aspect: aspect };
      try {
        var w = 96, h = Math.max(1, Math.round(96 / aspect));
        var cv = document.createElement('canvas');
        cv.width = w; cv.height = h;
        var ctx = cv.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        var px = ctx.getImageData(0, 0, w, h).data;
        var t = h, btm = -1, l = w, r = -1;
        for (var y = 0; y < h; y++) {
          for (var x = 0; x < w; x++) {
            if (px[(y * w + x) * 4 + 3] > 24) {
              if (y < t) t = y; if (y > btm) btm = y; if (x < l) l = x; if (x > r) r = x;
            }
          }
        }
        finish(btm < 0 ? full : { top: t / h, bottom: (btm + 1) / h, left: l / w, right: (r + 1) / w, aspect: aspect });
      } catch (e) { finish(full); }
    };
    img.onerror = function () { finish({ top: 0, bottom: 1, left: 0, right: 1, aspect: 1 }); };
    img.src = cutoutSrc(url, width);
  }
  // Two bodies of one height are not one size: a turtle or a shark pup fills its height
  // edge to edge, a heron or a stag is mostly air. Sized by height alone the round ones
  // tower over slim cards of a higher band. `bulk` (tools/sprites/measure-bulk.js) is how
  // much body a sheet shows for its height, and this trades some height for it. Clamped,
  // so the card's size band still decides most of what the player sees, and capped at the
  // top because a battle slot has only about a tenth of headroom above the body.
  var BULK_TYPICAL = 0.70;
  function bodyScale(sheet) {
    if (!sheet || !sheet.bulk) return 1;
    return Math.max(0.8, Math.min(1.1, BULK_TYPICAL / sheet.bulk));
  }
  window.SiegeSprites = {
    sheets: sheets,
    cards: cards,
    poses: ['idle', 'walk', 'attack', 'cheer', 'hurt', 'fainted'],
    /** The sheet for a card id, or null when it has no animated sprite yet. */
    forCard: function (id) { return id && cards[id] ? sheets[cards[id]] : null; },
    /** Body height as a share of Squire Bob's figure. `rarity` (from live card
        data) wins over the catalog table. */
    overlayUrl: overlayUrl,
    cutoutSrc: cutoutSrc,
    measureCutout: measureCutout,
    heightVsSquire: function (id, rarity) {
      var key = String(rarity || (id && cards[id] && rarities[cards[id]]) || 'COMMON').toUpperCase();
      return COMMON_VS_SQUIRE * (RARITY_SCALE[key] || 1) * bodyScale(id && cards[id] && sheets[cards[id]]);
    },
    bodyScale: bodyScale
  };
})();
