export interface TimelineEra {
  id: string;
  year: string;
  title: string;
  location: string;
  summary: string;
  detail: string;
  artifactTag: string;
}

export interface BoardMaterial {
  id: string;
  name: string;
  origin: string;
  role: string;
  swatch: string;
  note: string;
}

export interface AncientPieceBird {
  name: string;
  sumerian: string;
  meaning: string;
}

export interface OmenEntry {
  rollPrompt: string;
  outcome: string;
  interpretation: string;
}

export const HISTORY_TIMELINE: TimelineEra[] = [
  {
    id: 'early-dynastic',
    year: 'c. 2600 BCE',
    title: 'The Royal Cemetery Boards',
    location: 'Ur, Southern Mesopotamia',
    summary: 'Ornate wooden game boxes inlaid with shell, red limestone, and lapis lazuli were buried alongside Sumerian elites.',
    detail:
      'Placed inside tombs such as PG 789 (the “King’s Grave”), PG 800 (associated with Queen Puabi), PG 779, and PG 513, these hollow boxes held counters and tetrahedral dice inside—meaning rulers took their favorite pastime into the afterlife.',
    artifactTag: 'BM 120834',
  },
  {
    id: 'ancient-spread',
    year: '2000–700 BCE',
    title: 'A Hit Across the Ancient World',
    location: 'Egypt, Levant, Crete & Assyria',
    summary: 'Merchants and soldiers carried the Game of Twenty Squares from Iran to the Mediterranean.',
    detail:
      'Variations such as Egyptian Aseb turned up in Pharaohs’ tombs and coastal cities. Most famously, bored Assyrian palace guards at Khorsabad scratched an Ur grid directly into the plinth of a giant winged-bull (lamassu) gateway.',
    artifactTag: 'Khorsabad Graffiti',
  },
  {
    id: 'babylon-tablet',
    year: '177 BCE',
    title: 'The Scribe’s Rulebook',
    location: 'Babylon, Seleucid Era',
    summary: 'Itti-Marduk-balāṭu copied a clay tablet linking the game to bird pieces, knucklebone dice, and zodiac omens.',
    detail:
      'Dated to November 3, 177 BCE, tablet BM 33333B preserves the only surviving ancient instructions for the Game of Twenty Squares. Over two millennia, a lively tavern race had deepened into a divination tool read by priests and scholars.',
    artifactTag: 'BM 33333B',
  },
  {
    id: 'woolley-discovery',
    year: '1922–1934 CE',
    title: 'Sir Leonard Woolley’s Excavation',
    location: 'Tell el-Muqayyar, Iraq',
    summary: 'Archaeologists unearthed five richly inlaid boards from deep royal shafts—yet nobody knew the rules.',
    detail:
      'Using poured plaster to preserve the rotted cedar cores, Woolley recovered mosaic tiles of shell, lapis, and limestone completely intact. The finds instantly captivated museum visitors worldwide, sparking decades of debate over how the tracks worked.',
    artifactTag: 'Royal Tombs Dig',
  },
  {
    id: 'finkel-decipher',
    year: '1980s CE',
    title: 'Cracking the Code',
    location: 'The British Museum, London',
    summary: 'Assyriologist Dr. Irving Finkel matched BM 33333B with the Royal Cemetery boards to reconstruct playable rules.',
    detail:
      'Combining the late Babylonian tablet with a living 20th-century descendant called Asha—still played by Jewish families originally from Cochin, India—Finkel restored the world’s oldest playable board game for modern players.',
    artifactTag: 'Finkel Rules',
  },
];

export const BOARD_MATERIALS: BoardMaterial[] = [
  {
    id: 'shell',
    name: 'White Sea Shell',
    origin: 'Persian Gulf',
    role: 'Engraved playing squares & light counters',
    swatch: '#EDE4D3',
    note: 'Sourced from large conch shells traded up the Persian Gulf, then carved with compass rosettes, geometric dots, and hunting animals.',
  },
  {
    id: 'lapis',
    name: 'Lapis Lazuli',
    origin: 'Badakhshan (modern Afghanistan)',
    role: 'Blue borders, rosettes & dark counters',
    swatch: '#1E4D8C',
    note: 'More prized than silver in Sumer, this deep ultramarine stone traveled over 2,000 kilometers along Bronze Age caravan routes just to frame the game board.',
  },
  {
    id: 'limestone',
    name: 'Red Limestone',
    origin: 'Zagros Mountains',
    role: 'Contrast pips & rosette centers',
    swatch: '#B83B2C',
    note: 'Warm crimson dots punctuated every rosette flower and five-eye tile, making special landing spaces unmistakable by candlelight.',
  },
  {
    id: 'bitumen',
    name: 'Bitumen Asphalt',
    origin: 'Mesopotamian Seeps (Hit)',
    role: 'Natural dark mortar & adhesive',
    swatch: '#1E1916',
    note: 'Thick naturally occurring tar glued each fragile shell and stone inlay tightly onto the cedar-wood hollow storage box.',
  },
];

export const ANCIENT_BIRDS: AncientPieceBird[] = [
  { name: 'Swallow', sumerian: 'sinuntu', meaning: 'Swift opening runner associated with spring and omens of travel' },
  { name: 'Storm-bird', sumerian: 'Anzû', meaning: 'Mythic lion-headed thunderbird representing fierce momentum' },
  { name: 'Raven', sumerian: 'āribu', meaning: 'Watchful messenger believed to carry omens from the sky' },
  { name: 'Rooster', sumerian: 'tarlugallu', meaning: 'Bold herald of dawn symbolizing courage in the war lane' },
  { name: 'Eagle', sumerian: 'erû', meaning: 'Royal hunter soaring safely past obstacles toward home' },
];

export const ANCIENT_OMENS: OmenEntry[] = [
  {
    rollPrompt: 'Landing on a Rosette',
    outcome: 'Divine Favor',
    interpretation: 'You will find plenty of fine beer and meat, and your household shall prosper.',
  },
  {
    rollPrompt: 'Entering the Central Bridge',
    outcome: 'Testing Ground',
    interpretation: 'Rivals watch closely along the road—steady nerves preserve your pack of birds.',
  },
  {
    rollPrompt: 'Passing Without Capture',
    outcome: 'Swift Passage',
    interpretation: 'The gods clear your path across the river; unexpected good news awaits at home.',
  },
  {
    rollPrompt: 'Captured in the War Lane',
    outcome: 'Warning & Reset',
    interpretation: 'A setback warns against haste—wait patiently and rebuild your strength from the gate.',
  },
];

export const TOMBS_INDEX = [
  { id: 'PG 789', title: 'The “King’s Grave”', detail: 'Yielded BM 120834, the best-preserved mosaic board with red, blue, and shell animal plaques.' },
  { id: 'PG 800', title: 'Queen Puabi’s Tomb', detail: 'Contained a second elaborate game box buried with royal banqueting vessels and golden jewelry.' },
  { id: 'PG 779', title: 'Great Royal Vault', detail: 'Four-chamber stone tomb housing ornate inlaid artifacts including the Standard of Ur.' },
  { id: 'PG 513', title: 'Private Officer’s Grave', detail: 'Proves the game was cherished beyond kings and queens—not just a solitary royal heirloom.' },
];
