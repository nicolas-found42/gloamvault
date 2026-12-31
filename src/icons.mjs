// A drawn pixel icon for every base type and a distinct one for every named item.
// Each icon is a 16x16 grid, one character per pixel, from a small fixed palette: ash greys,
// cold violet, and ember orange kept for light and danger. Two palette entries are the item's
// rarity colour and a darker shade of it, so the same drawing reads as worn, fine, rare or relic.
// No image files: `drawIcon` paints onto a canvas, `iconDataUrl` gives an <img> source for DOM cards.

const ICON_SIZE = 16;
// One character per palette entry; a pixel's palette index is its character's position here.
const ICON_CHARS = '.kabcwvplroytu';
const ICON_PALETTE = [
  null,       // .  transparent
  '#0b0a10',  // k  outline, and holes
  '#3d3944',  // a  ash, dark
  '#6f6a76',  // b  ash, mid
  '#a8a2ad',  // c  ash, light
  '#e9e2d4',  // w  bone
  '#3a2e63',  // v  violet, dark
  '#6c58b0',  // p  violet
  '#a999e6',  // l  violet, light
  '#b23a1c',  // r  ember, deep
  '#ff7a2a',  // o  ember
  '#ffc65a',  // y  ember, bright
  'rarity',   // t  the item's rarity colour
  'rarity-dark', // u  a darker shade of it
];
const ICON_TINT = 12;
const ICON_TINT_DARK = 13;

const ICON_ROWS = {
  band: ['................','................','......oooo......','.....oyyyo......','....oywwwyo.....','....koyyyok.....','...obkkkkbo.....','..obk....kbo....','..ob......bo....','..ob......bo....','..obk....kbo....','...obkkkkbo.....','....oooooo......','................','................','................'],
  pendant: ['................','...o........o...','....o......o....','.....o....o.....','......o..o......','.......oo.......','......oooo......','.....oyyyyo.....','....oywwwwyo....','....oywllwyo....','....oywllwyo....','.....oywwyo.....','......oyyo......','.......oo.......','................','................'],
  'knife': [
    '................',
    '............k...',
    '...........kwk..',
    '..........kwck..',
    '.........kwwk...',
    '........kwwck...',
    '.......kwwck....',
    '....k.kwwck.....',
    '...ktkwwck......',
    '....ktkck.......',
    '....kbtk........',
    '...kbkktk.......',
    '..kbk..k........',
    '.ktak...........',
    '..kk............',
    '................',
  ],
  'glaive': [
    '...........kwwk.',
    '..........kwwck.',
    '.........kwwcck.',
    '........kwwccck.',
    '.......kwwcccbk.',
    '......kcwwccbk..',
    '.....kcktwcbk...',
    '......kkbtkk....',
    '......kbkk......',
    '.....kbk........',
    '....kbk.........',
    '...kbk..........',
    '..kbk...........',
    '.kak............',
    'kak.............',
    '.k..............',
  ],
  'maul': [
    '................',
    '.......kkkkkkk..',
    '......kccctccck.',
    '......kcbbtbbak.',
    '......kccbtbbak.',
    '......kcbbtbaak.',
    '......kcbbtbbak.',
    '......kbaauaaak.',
    '......kbkkkkkk..',
    '.....kbk........',
    '....kbk.........',
    '...kbk..........',
    '..kbk...........',
    '.kbak...........',
    '.kak............',
    '..k.............',
  ],
  'censer': [
    '......kbkbk.....',
    '.......kbk......',
    '.......kck......',
    '.......kbk......',
    '.......kck......',
    '.....kkccck.....',
    '....kwwcccck....',
    '....ktttttttk...',
    '...kcbobobobbk..',
    '...kbbybybybbk..',
    '....kbbbbbbbk...',
    '.....kaaaaak....',
    '......kaaak.....',
    '.....kbbbbbk....',
    '......kkkkk.....',
    '................',
  ],
  'sickle': [
    '.......kkkk.....',
    '......kwwwwk....',
    '.....kwccccwk...',
    '....kwckkkkcwk..',
    '...kwck...kcwk..',
    '...kwk...kcwk...',
    '....k....kwk....',
    '.......kkwk.....',
    '......kbwk......',
    '......kbk.......',
    '.....kbk........',
    '....kbk.........',
    '..kkbk..........',
    '.ktbk...........',
    '.kttk...........',
    '..kk............',
  ],
  'pike': [
    '.............kk.',
    '............kwwk',
    '...........kwwck',
    '........kkkwwck.',
    '.......kcckwck..',
    '........kttkk...',
    '........kbtck...',
    '.......kbkkck...',
    '......kbk..k....',
    '.....kbk........',
    '....kbk.........',
    '...kbk..........',
    '..kbk...........',
    '.kak............',
    'kak.............',
    '.k..............',
  ],
  'brand': [
    '...........k....',
    '..........kok...',
    '..........kyok..',
    '.........koyok..',
    '........kroyork.',
    '........kroyork.',
    '........kbrork..',
    '......kkbbbkk...',
    '.....ktbbbk.....',
    '.....kbtbbk.....',
    '....kbaktk......',
    '...kbak.k.......',
    '..kbak..........',
    '.kbak...........',
    '.kak............',
    '..k.............',
  ],
  'cowl': [
    '.....kkkkkk.....',
    '....kcccccck....',
    '...kcbbbbbbck...',
    '..kcbbccccbbck..',
    '..kcbcaaaacbck..',
    '.kcbbaakkaabbck.',
    '.kcbbakkkkabbck.',
    '.kcbbakkkkabbck.',
    '.kcbbakkkkabbck.',
    '.kcbbaakkaabbck.',
    '..kcbbaaaabbck..',
    '..kcbbbttbbbck..',
    '.kcbbbbttbbbbck.',
    'kcbbbabbbbabbbck',
    'kcbbabbbbbbabbck',
    '.kkkkkkkkkkkkkk.',
  ],
  'mail': [
    '...kk......kk...',
    '..kbbk....kbbk..',
    '.kbccbkkkkbccbk.',
    'kbcbcbbbbbbcbcbk',
    'kcbcbcbcbcbcbcbk',
    'kbcbcbcbcbcbcbck',
    'kcbckbcbcbckcbck',
    'kbckkcbcbcbkkbck',
    '.kk.kbcbcbck.kk.',
    '....kcbcbcbk....',
    '....kbcbcbck....',
    '....kcbcbcbk....',
    '....kttttttk....',
    '....kcbcbcbk....',
    '....kbkbkbkbk...',
    '.....k.k.k.k....',
  ],
  'cloak': [
    '....kk....kk....',
    '...kttk..kttk...',
    '...ktctkktctk...',
    '...kbccttccbk...',
    '...kbcacccabk...',
    '..kbccacccacbk..',
    '..kbccaccaccbk..',
    '..kbcaccacccbk..',
    '.kbccaccacccabk.',
    '.kbccacccaccabk.',
    '.kbcacccaccacbk.',
    'kbccacccaccaccbk',
    'kbcacccacccaccbk',
    'kbcbccbccbccbcbk',
    '.kbkbbkbbkbbkbk.',
    '..k.kk.kk.kk.k..',
  ],
  'shroud': [
    '......kkkk......',
    '.....kbbbbk.....',
    '....kbvvvvbk....',
    '....kbvppvbk....',
    '...kbbvvvvbbk...',
    '...kbvvbvvvbk...',
    '...kbvvbvvvbk...',
    '..kbbvvbvvvbbk..',
    '..kbvvvbvvvvbk..',
    '..kbvvbvvbvvbk..',
    '..kbvvbvvbvvbk..',
    '.kbbvvbvvbvvbbk.',
    '.kbvvbbvvbvvvbk.',
    '.kbvbkbvvbkbvbk.',
    '.kbkk.kbbk.kbk..',
    '..k....kk...k...',
  ],
  'mantle': [
    '................',
    '................',
    '....kk....kk....',
    '...kcck..kcck...',
    '...kcbckkcbck...',
    '...kcbbttbbck...',
    '..kccbbttbbcck..',
    '.kcbbbbbbbbbbck.',
    'kcbbbbabbabbbbck',
    'kcbbbabbbbabbbck',
    'kcbbabbbbbbabbck',
    'kcttttttttttttck',
    '.kckckckkckckck.',
    '..k.k.k..k.k.k..',
    '................',
    '................',
  ],
  'harness': [
    '.kk..........kk.',
    'kbbk........kbbk',
    'kbcbk......kbcbk',
    '.kbcbk....kbcbk.',
    '..kbcbkkkkbcbk..',
    '...kbcbttbcbk...',
    '....kbtkktbk....',
    '....ktk..ktk....',
    '....ktk..ktk....',
    '....kbtkktbk....',
    '...kbcbttbcbk...',
    '..kbcbkkkkbcbk..',
    '.kbcbk....kbcbk.',
    'kbcbk......kbcbk',
    'kbbk........kbbk',
    '.kk..........kk.',
  ],
  'token': [
    '................',
    '.....kkkkkk.....',
    '....kbbbbbbk....',
    '...kbccccccbk...',
    '..kbccwwccccbk..',
    '.kbccwccccccabk.',
    '.kbcwcckkcccabk.',
    '.kbcccktukccabk.',
    '.kbcccktukccabk.',
    '.kbccccckkccabk.',
    '.kbcccccccccabk.',
    '..kbccccccaabk..',
    '...kbaaaaaabk...',
    '....kbbbbbbk....',
    '.....kkkkkk.....',
    '................',
  ],
  'sigil': [
    '.......kk.......',
    '......kbbk......',
    '.....kbccbk.....',
    '....kbccccbk....',
    '...kbccttccbk...',
    '..kbccctcccabk..',
    '.kbccttttccaabk.',
    'kbccctcctcccaabk',
    'kbccctcctccaaabk',
    '.kbccttttcaaabk.',
    '..kbccctccaabk..',
    '...kbcctcaabk...',
    '....kbccaabk....',
    '.....kbaabk.....',
    '......kbbk......',
    '.......kk.......',
  ],
  'knot': [
    '................',
    '.....kkkkkk.....',
    '....kcccccck....',
    '...kcbbbbbbck...',
    '..kcbkkkkkkbck..',
    '..kcbk....kbck..',
    '..kcbk....kbck..',
    '...kcbk..kbck...',
    '....kcbkkbck....',
    '.....kcttck.....',
    '.....kcttck.....',
    '....kcbkkbck....',
    '...kcbk..kbck...',
    '..kcbk....kbck..',
    '..kck......kck..',
    '...k........k...',
  ],
  'wick': [
    '.......k........',
    '......kyk.......',
    '.....kyoyk......',
    '.....koyok......',
    '.....kkakk......',
    '....kwwawwk.....',
    '...kwwwwwwwk....',
    '...kwwwwwwck....',
    '...kwwwwwcck....',
    '...kwwwwwcck....',
    '...kwwwwccck....',
    '...kwwwwccck....',
    '..ktwwwcccctk...',
    '..ktttttttttk...',
    '...kkkkkkkkk....',
    '................',
  ],
  'vial': [
    '......kkkk......',
    '.....kbbbbk.....',
    '.....kttttk.....',
    '......kcck......',
    '......kcck......',
    '.....kckkck.....',
    '....kck..kck....',
    '...kckkkkkkck...',
    '...kcppppppck...',
    '...kcpllpppck...',
    '...kcplppppck...',
    '...kcppppppck...',
    '....kcppppck....',
    '.....kcccck.....',
    '......kkkk......',
    '................',
  ],
  'bell': [
    '.......kk.......',
    '......kttk......',
    '.....ktkktk.....',
    '......kcck......',
    '.....kcccck.....',
    '....kcwcccbk....',
    '....kcwcccbk....',
    '...kcwcccccbk...',
    '...kcwcccccbk...',
    '...kcwcccccbk...',
    '..kcwcccccccbk..',
    '.kcccccccccccbk.',
    '.kbbbbbbbbbbbbk.',
    '..kkkkabbakkkk..',
    '......kbbk......',
    '.......kk.......',
  ],
  'ember-glaive': [
    '............kyyk',
    '......k....kyyok',
    '...k.kok..kyyook',
    '..kokkok.kyyoork',
    '...kk.kokyyoorrk',
    '...kyk.kyyoorrrk',
    '....k...krrrrrk.',
    '.......kykkkkkk.',
    '......kbk..kykyk',
    '.....kbk..kok.k.',
    '....kbk....k....',
    '...kbk..........',
    '..kbk...........',
    '.kak............',
    'kak.............',
    '.k..............',
  ],
  'widows-tithe': [
    '..............k.',
    '.............kwk',
    '............kwk.',
    '...........kwpk.',
    '..........kwpk..',
    '.........klpkk..',
    '........klpkkok.',
    '.......klpk.krk.',
    '..k...klpkk..k..',
    '.klk.klpkkok....',
    '..kpklpk.krk....',
    '...kpkk..krk....',
    '..kpkpk...k.....',
    '.kpk.kpk........',
    'kvk...klk.......',
    '.k.....k........',
  ],
  'long-night': [
    '.......kkkkkkk..',
    '......kpppppppk.',
    '.....kpvvvvvvvpk',
    '.....kpvvvllvvpk',
    '.....kpvvwvvvvpk',
    '.....kpvvwvvvvpk',
    '.....kpvvvllvvpk',
    '.....kpvvvvvvvpk',
    '.....kapppppppk.',
    '.....kbkkkkkkk..',
    '....kbk.........',
    '...kbk..........',
    '..kbk...........',
    '.kbak...........',
    '.kak............',
    '..k.............',
  ],
  'candlewrights-pike': [
    '..........koyok.',
    '.........koyyok.',
    '..........kaok..',
    '.........kwwwk..',
    '.........kwwck..',
    '.........kwwcwk.',
    '........kbwccck.',
    '.......kbwkkkk..',
    '......kbkwk.....',
    '.....kbwkck.....',
    '....kbkwkk......',
    '...kbwkwk.......',
    '..kbkwkck.......',
    '.kbkkckk........',
    'kbk..k..........',
    '.k..............',
  ],
  'gutterlight': [
    '.........kok..k.',
    '....k...koyokkok',
    '...kok.koyyokook',
    '....k.kroyyyook.',
    '.....kroyywyyork',
    '.....kroyywyyork',
    '......kroyyyork.',
    '.....k.krooork..',
    '....krkbbkkkk...',
    '....kkbbkrrk....',
    '...krbak.kkok...',
    '..kobak....k....',
    '..kbak..........',
    '.kbak...........',
    'kbak............',
    '.kk.............',
  ],
  'the-dwindle': [
    '.......kkcllk...',
    '......kccppplk..',
    '.....kckkkkkllk.',
    '....kbk....klwk.',
    '...kbk....klwk..',
    '..kbk.....kwk...',
    '..kak....kwk....',
    '.kak....kwk.....',
    '..k....kwk......',
    '......kwk.......',
    '.....kvk........',
    '....kvk.........',
    '..kkvk..........',
    '.kpvk...........',
    'kpvk............',
    '.kk.............',
  ],
  'pallbearer': [
    '........kbbbbk..',
    '.......kbccccbk.',
    '......kbccccccbk',
    '......kbcctcccbk',
    '......kbcctccabk',
    '......kbcctccabk',
    '.......kbctcabk.',
    '.......kbctcabk.',
    '......kbbctcabk.',
    '.....kbabccaabk.',
    '....kbakkbaabk..',
    '...kbak.kbbbbk..',
    '..kbak...kkkk...',
    '.kbak...........',
    'kbak............',
    '.kk.............',
  ],
  'hollow-psalm': [
    '......kbbkkk....',
    '......kckkllk...',
    '......kbklkklk..',
    '......kckkpklk..',
    '....kkccckkplk..',
    '...kccbbbcckpk..',
    '..kcbbkkkbbclk..',
    '.kcbkkpkkkkbck..',
    '.kcbk.klpkkbck..',
    '.kcbk..klkkbck..',
    '.kcbkkkpkkkbck..',
    '..kcbbkkkbbck...',
    '...kccbbbcck....',
    '....kktttkk.....',
    '....ktttttk.....',
    '.....kkkkk......',
  ],
  'magpies-regret': [
    '.............kk.',
    '............kwwk',
    '...........kwwbk',
    '..........kwwbbk',
    '.........kwwbbbk',
    '..k.....kwwbbabk',
    '.kok...kwwbbabk.',
    '..kyk.kwwbbakk..',
    '...kykwwbbak....',
    '....kykbbak.....',
    '....kbykak......',
    '.kkkbkkyk.......',
    'kwyok..kyk......',
    'kyoyk...kok.....',
    'kyyok....k......',
    '.kkk............',
  ],
  'tallowback': [
    '...kk......kk...',
    '..kwwk....kwwk..',
    '.kwwwwkkkkwwwwk.',
    'kwwwwwwccwwwwwwk',
    'kwwcwwwwwwwwcwwk',
    'kwwcwwwwwwwwcwwk',
    'kwwkcwwwwwwckwwk',
    'kwkkcwwwwwwckkwk',
    'kwkkcwwwwwwck.k.',
    '.k.kcwwtwwwck...',
    '...kcwwtwwwck...',
    '...kcwwwwwwck...',
    '...kwwcwwcwwk...',
    '...kwkcwkckwk...',
    '....kkckkckk....',
    '......k..k......',
  ],
  'cinder-shroud': [
    '...kokkkkkyk.k..',
    '.k..kkbbbbk.kok.',
    'kok.kbaaaabk.k..',
    '.k..kbaccabk..k.',
    '...kbbaaaabbkkyk',
    '...kbaabaaabk.k.',
    '...kbaabaaabk...',
    '.kkbbaabaaabbkk.',
    'kokbaaabaaaabkok',
    'koobaabaabaabook',
    'kyobrabaabarboyk',
    'oyrbaoraaroabryo',
    'oyroyoyorroyoyro',
    'koyyokoyyokoyyok',
    '.kook.kook.kook.',
    '..kk...kk...kk..',
  ],
  'lampwrights-coat': [
    '....kk....kk....',
    '...kcck..kcck...',
    '...kcbckkcbck...',
    '..kccbbccbbcck..',
    '.kcbbbbbbbbbbck.',
    'kcbbbbyyyybbbbck',
    'kcbcbyywwyybcbck',
    'kcbcbyywwyybcbck',
    'kcckbbyyyybbkcck',
    '.kkkbbbbbbbbkkk.',
    '...kbbbtbbbbk...',
    '..kcbbbtbbbbck..',
    '..kcbbbtbbbbck..',
    '.kcbbbbtbbbbbck.',
    '.kcccccckccccck.',
    '..kkkkkk.kkkkk..',
  ],
  'skin-of-the-unlit': [
    '........kppk....',
    '.......kpvvpk...',
    '......kpvvpk....',
    '.....kpvvvpk....',
    '....kpvvvvvpk...',
    '...kpvlvvvlvpk..',
    '...kpvvvvvvvpk..',
    '..kpvvvvlvvvvpk.',
    '..kpvlvvvvvvvpk.',
    '.kpvvvvvvvlvvvpk',
    '.kpvvvlvvvvvvvpk',
    'kpvvvvvvvvlvvvvp',
    'kpvvlvvvvvvvvlvp',
    'pvvvvvvlvvvvvvpk',
    'pppkppvvppkpppk.',
    'kkk.kkppkk.kkk..',
  ],
  'debtors-harness': [
    '.kk....kk....kk.',
    'kcbk..kcck..kbck',
    'kbcbkkckkckkbcbk',
    '.kbcbkckkckbcbk.',
    '..kbctttttttcbk.',
    '..kbctttttttcbk.',
    '...ktttuuutttk..',
    '...ktttukutttk..',
    '...ktttukutttk..',
    '...ktttttttttk..',
    '..kbcbkkkkkbcbk.',
    '.kbcbkkckckkbcbk',
    'kbcbk.kckck.kbcb',
    'kcbk..kckck..kbc',
    '.kk...kckck...kk',
    '.......k.k......',
  ],
  'chandlers-coin': [
    '................',
    '.....kkkk.......',
    '....kttttk......',
    '...ktccccuk.....',
    '..ktccwwccuk....',
    '.ktccwcccuk.....',
    '.ktcwccccukk....',
    '.ktcccycccttk...',
    '.ktcccocccccuk..',
    '.ktcccwccccauk..',
    '.ktcccwwcccauk..',
    '..ktccccccauk...',
    '...kuaaaaauk....',
    '....kuuuuuk.....',
    '.....kkkkk......',
    '................',
  ],
  'sootseer': [
    '................',
    '................',
    '......kkkk......',
    '....kkcccckk....',
    '..kkccwwwwcckk..',
    '.kccwwpllpwwcck.',
    'kcwwwplkkppwwwck',
    'kcwwwppkkppwwwck',
    '.kccwwppppwwcck.',
    '..kkccwwwwcckk..',
    '....kkcccckk....',
    '......kakk......',
    '.....kakakk.....',
    '......kakkak....',
    '.......k.kak....',
    '..........k.....',
  ],
  'last-wick': [
    '................',
    '................',
    '.......k........',
    '......kyk.......',
    '.....kyoyk......',
    '.....koyok......',
    '......kak.......',
    '......kak.......',
    '.....kwwwk......',
    '....kwwwwwk.....',
    '..kkwwwwwwckk...',
    '.kwwwwwwwwccckk.',
    'kwwwwwwwwwwcccwk',
    'kwcwwwwcwwwwccck',
    '.kcccccccccccck.',
    '..kkkkkkkkkkkk..',
  ],
  'vesper-bell': [
    '...kkkkkkkkkk...',
    '..kbbbbbbbbbbk..',
    '..kbkkkcckkkbk..',
    '...k.kcccck.k...',
    '....kcwcckbk....',
    '....kcwcckbk....',
    '...kcwccckcbk...',
    '...kcwcckccbk...',
    '...kcwcckccbk...',
    '..kcwccckcccbk..',
    '.kcwcccccccccbk.',
    '.kcccccccccccbk.',
    '.kbbbbbbbbbbbbk.',
    '..kkkkoyyokkkk..',
    '......kyyk......',
    '.......kk.......',
  ],
};

const iconCache = new Map();

/** The icon an item uses: its own if it is a named item with one, otherwise its base type's. */
function iconKey(item) {
  if (item && typeof item.named === 'string' && ICON_ROWS[item.named]) return item.named;
  if (item && typeof item.base === 'string' && ICON_ROWS[item.base]) return item.base;
  return item && item.slot === 'guard' ? 'cowl' : item && item.slot === 'charm' ? 'token' : 'knife';
}

/** One icon as ICON_SIZE * ICON_SIZE palette indices, row by row. Throws on a character outside the palette. */
function iconPixels(key) {
  let px = iconCache.get(key);
  if (px) return px;
  const rows = ICON_ROWS[key];
  if (!rows) throw new Error('no icon ' + key);
  px = new Uint8Array(ICON_SIZE * ICON_SIZE);
  for (let y = 0; y < ICON_SIZE; y++) {
    for (let x = 0; x < ICON_SIZE; x++) {
      const i = ICON_CHARS.indexOf(rows[y][x]);
      if (i < 0) throw new Error(`icon ${key}: bad pixel at ${x},${y}`);
      px[y * ICON_SIZE + x] = i;
    }
  }
  iconCache.set(key, px);
  return px;
}

function shadeHex(hex, f) {
  const n = parseInt(String(hex).replace('#', ''), 16) || 0;
  const ch = (s) => Math.round(((n >> s) & 255) * f).toString(16).padStart(2, '0');
  return '#' + ch(16) + ch(8) + ch(0);
}

/** The sixteen-odd colours for one item: the fixed palette with its rarity colour dropped in. */
function iconColors(item) {
  const tint = rarityColor(item && item.rarity);
  const out = ICON_PALETTE.slice();
  out[ICON_TINT] = tint;
  out[ICON_TINT_DARK] = shadeHex(tint, 0.55);
  return out;
}

// Calls back once per horizontal run of one colour, so a row costs a few rectangles, not sixteen.
function iconRuns(item, each) {
  const px = iconPixels(iconKey(item));
  const colors = iconColors(item);
  for (let y = 0; y < ICON_SIZE; y++) {
    let x = 0;
    while (x < ICON_SIZE) {
      const c = px[y * ICON_SIZE + x];
      let w = 1;
      while (x + w < ICON_SIZE && px[y * ICON_SIZE + x + w] === c) w++;
      if (c) each(x, y, w, colors[c]);
      x += w;
    }
  }
}

/**
 * Paints an item's icon with its top-left corner at x, y. `size` is the edge in canvas pixels;
 * it is rounded down to a whole multiple of 16 (never below 16) so every pixel stays square and crisp.
 * Returns the edge actually drawn.
 */
function drawIcon(ctx, item, x, y, size = ICON_SIZE) {
  const scale = Math.max(1, Math.floor(size / ICON_SIZE));
  const ox = Math.round(x), oy = Math.round(y);
  iconRuns(item, (px, py, w, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(ox + px * scale, oy + py * scale, w * scale, scale);
  });
  return scale * ICON_SIZE;
}

const urlCache = new Map();

/** The same icon as an image source for a DOM card. Needs no canvas, so it also works in Node. */
function iconDataUrl(item, size = 32) {
  const edge = Math.max(1, Math.floor(size / ICON_SIZE)) * ICON_SIZE;
  const id = iconKey(item) + '|' + ((item && item.rarity) || 'worn') + '|' + edge;
  let url = urlCache.get(id);
  if (url) return url;
  let rects = '';
  iconRuns(item, (px, py, w, color) => { rects += `<rect x="${px}" y="${py}" width="${w}" height="1" fill="${color}"/>`; });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${edge}" height="${edge}" viewBox="0 0 ${ICON_SIZE} ${ICON_SIZE}" shape-rendering="crispEdges">${rects}</svg>`;
  url = 'data:image/svg+xml,' + encodeURIComponent(svg);
  urlCache.set(id, url);
  return url;
}

function iconKeys() { return Object.keys(ICON_ROWS); }
