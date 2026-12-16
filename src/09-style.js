// ---------- style: themes, win/loss colours, accent ----------
//
// 'auto' everywhere means "follow the Obsidian theme". Anything else is written onto <body> as --tvj-* values
// (see styles.css); nothing outside this plugin's screens and dialogs reads those variables.

const THEMES = {
  gold: { scheme: 'dark', label: 'Black & Gold', bg: '#000000', card: '#0c0c0c', border: '#242424', text: '#ffffff', muted: '#9b9b9b', faint: '#555555', accent: '#e9b44c' },
  ivory: { scheme: 'light', label: 'White & Gold', bg: '#faf9f6', card: '#ffffff', border: '#e8e4da', text: '#0a0a0a', muted: '#6b675e', faint: '#b3ada0', accent: '#b8891f' },
  dark: { scheme: 'dark', label: 'Dark', bg: '#0b0b0c', card: '#111113', border: '#212125', text: '#ececee', muted: '#8a8a93', faint: '#4b4b54', accent: '#3ddc84' },
  midnight: { scheme: 'dark', label: 'Midnight', bg: '#0a0f1c', card: '#0f1627', border: '#1d2942', text: '#e6ebf5', muted: '#8492ad', faint: '#46536e', accent: '#5b8cff' },
  terminal: { scheme: 'dark', label: 'Terminal', bg: '#050805', card: '#0a110a', border: '#183218', text: '#d6f5d6', muted: '#6fa56f', faint: '#3a5a3a', accent: '#39ff6a' },
  amber: { scheme: 'dark', label: 'Amber', bg: '#0a0805', card: '#130f08', border: '#2b2111', text: '#f3e9d6', muted: '#a8946e', faint: '#5c4f36', accent: '#ffb020' },
  mono: { scheme: 'dark', label: 'Mono', bg: '#0c0c0c', card: '#131313', border: '#272727', text: '#e5e5e5', muted: '#8c8c8c', faint: '#505050', accent: '#d4d4d4' },
  light: { scheme: 'light', label: 'Light', bg: '#f6f6f7', card: '#ffffff', border: '#e3e3e8', text: '#1b1b1f', muted: '#6b6b76', faint: '#a8a8b2', accent: '#2563eb' },
  lavender: { scheme: 'light', label: 'Lavender', bg: '#f5f3fd', card: '#ffffff', border: '#e2dcf6', text: '#241f38', muted: '#6f6790', faint: '#aaa3c6', accent: '#7c5cff' },
  breeze: { scheme: 'light', label: 'Breeze', bg: '#f0faf7', card: '#ffffff', border: '#d4ebe4', text: '#12302a', muted: '#5b7d75', faint: '#a0bdb6', accent: '#0fa98a' },
  // Liquid's own four: the frame (bg) round a page (card), shown only in the Liquid look's Appearance
  liquidMidnight: { scheme: 'dark', liquid: true, label: 'Midnight', about: 'Pure black canvas. Quiet high contrast.', bg: '#000000', page: '#0a0a0a', card: '#141414', border: '#262626', text: '#f5f5f7', muted: '#a3a3a3', faint: '#858585', accent: '#f5f5f7' },
  liquidOnyx: { scheme: 'dark', liquid: true, label: 'Onyx', about: 'Jet black frame, onyx grey page.', bg: '#1a1a1a', page: '#222526', card: '#2b2f31', border: '#3a3f42', text: '#f5f5f7', muted: '#a3a3a3', faint: '#959c9f', accent: '#f5f5f7' },
  liquidZagato: { scheme: 'dark', liquid: true, wallpaper: 'zagato', wallpaperDim: 46, label: 'Zagato', about: 'The Zagato studio: black-green, sage.', bg: '#070c09', page: '#0c1612', card: '#16251d', border: '#2a3d33', text: '#f0f4f0', muted: '#a8b9ac', faint: '#869a8d', accent: '#cddacf' },
  liquidAgera: { scheme: 'dark', liquid: true, label: 'Agera', about: 'The Agera studio: carbon black, one red-orange.', bg: '#070707', page: '#0e0e0f', card: '#18181a', border: '#302b2a', text: '#f6f2f0', muted: '#b9b0ac', faint: '#958c88', accent: '#ff5230' },
  liquidLagoon: { scheme: 'dark', liquid: true, label: 'Lagoon', about: 'Deep teal glass, a cyan accent.', bg: '#02090c', page: '#06161b', card: '#0b232a', border: '#1d3d46', text: '#e6f4f6', muted: '#9dbcc4', faint: '#7fa3ac', accent: '#3fc7e0' },
  liquidSignal: { scheme: 'dark', liquid: true, label: 'Signal', about: 'Black with one signal red.', bg: '#090303', page: '#120606', card: '#1d0b0a', border: '#431a17', text: '#fbf3f1', muted: '#d0aca7', faint: '#ac8681', accent: '#ff5d4d' },
  liquidDusk: { scheme: 'dark', liquid: true, label: 'Dusk', about: 'Deep violet evening, a lilac accent.', bg: '#1b1730', page: '#241f3f', card: '#2e2850', border: '#443c70', text: '#f3f0ff', muted: '#bdb6e0', faint: '#9f98cb', accent: '#e0b0f5' },
  liquidSand: { scheme: 'dark', liquid: true, label: 'Sand', about: 'Warm brown-black, sand text, one amber accent.', bg: '#14100b', page: '#1d1710', card: '#28201a', border: '#3f3426', text: '#f6ecda', muted: '#c7b390', faint: '#a08d6c', accent: '#f2ab35' },
  liquidVisionNight: { scheme: 'dark', liquid: true, label: 'Vision Night', about: 'Ink blue over the ridge, an ice accent.', bg: '#050a10', page: '#0a121b', card: '#121d29', border: '#243444', text: '#eef4f9', muted: '#adc0cf', faint: '#8a9eae', accent: '#c3dcf0' },
  liquidVisionPriority: { scheme: 'dark', liquid: true, paint: 'priority', label: 'Vision Priority', about: 'Black card, champagne gold.', bg: '#080706', page: '#0f0d0a', card: '#18140e', border: '#42351d', text: '#f5eddc', muted: '#c8b896', faint: '#a39372', accent: '#dcb86e' },
  liquidPlatinum: { scheme: 'light', liquid: true, label: 'Platinum', about: 'Light grey, black ink, one orange accent.', bg: '#d6d6d6', page: '#ececec', card: '#f6f6f6', border: '#cfcfcf', text: '#111113', muted: '#4f4e4e', faint: '#666666', accent: '#a83a08' },
  // the signature pair: night over Ridge, day over Summit, one cool blue between them
  liquidVisionDay: { scheme: 'light', liquid: true, label: 'Vision Day', about: 'Mist white over the pines, an ink-blue accent.', bg: '#e3e8ed', page: '#f0f3f6', card: '#fbfcfd', border: '#d3dae1', text: '#0d1a26', muted: '#445565', faint: '#536372', accent: '#1d4a6e' },
  liquidLight: { scheme: 'light', liquid: true, label: 'Paper', about: 'Pure white report pages on a pale frame.', bg: '#f0f0f0', page: '#fafafa', card: '#ffffff', border: '#e2e2e2', text: '#0a0a0a', muted: '#545454', faint: '#6a6a6a', accent: '#0a0a0a' },
  liquidZagatoLight: { scheme: 'light', liquid: true, paint: 'sage', label: 'Zagato Light', about: 'Pale sage, racing-green ink.', bg: '#d4d8d5', page: '#e8ebe9', card: '#f5f6f5', border: '#c5cbc7', text: '#0b1813', muted: '#4b5a52', faint: '#566359', accent: '#1d4a39' },
  liquidSky: { scheme: 'light', liquid: true, label: 'Sky', about: 'Clear morning blue, a single blue accent.', bg: '#c4def4', page: '#e1eefa', card: '#f4f9fe', border: '#b3d0ea', text: '#0c2036', muted: '#425e7a', faint: '#4d6883', accent: '#1760b0' },
  liquidSlate: { scheme: 'light', liquid: true, label: 'Slate', about: 'Dusty blue-grey, navy ink.', bg: '#b4c3ce', page: '#d9e2e9', card: '#e9eff3', border: '#b9c8d3', text: '#13202b', muted: '#3a4a56', faint: '#4c5d6a', accent: '#2b4b6b' },
  rose: { scheme: 'light', label: 'Rose', bg: '#fdf3f6', card: '#ffffff', border: '#f2dae1', text: '#3a1d25', muted: '#8d6470', faint: '#c9a8b1', accent: '#e0457b' },
};
// Monkeytype's themes (monkeytype.com, open source under GPL-3.0; the colours only): many are the colourways of GMK
// keycap sets (olivia, botanical, laser, dots, 8008, carbon …). Each is [bg, main, sub, subAlt, text, error] the way
// Monkeytype defines them; monkeytypeTheme() turns one into a True Journal theme. Picked as settings.theme = 'mt:<name>'.
const MONKEYTYPE_THEMES = {
  "8008": ['#333a45', '#f44c7f', '#939eae', '#2e343d', '#e9ecf0', '#da3333'],
  "9009": ['#eeebe2', '#080909', '#99947f', '#d3cfc1', '#080909', '#c87e74'],
  "80s_after_dark": ['#1b1d36', '#fca6d1', '#99d6ea', '#17182c', '#e1e7ec', '#fffb85'],
  "aether": ['#101820', '#eedaea', '#cf6bdd', '#292136', '#eedaea', '#ff5253'],
  "alduin": ['#1c1c1c', '#dfd7af', '#444444', '#242424', '#f5f3ed', '#af5f5f'],
  "alpine": ['#6c687f', '#ffffff', '#9994b8', '#77738c', '#ffffff', '#e32b2b'],
  "anti_hero": ['#00002e', '#ffadad', '#ff3d8b', '#060548', '#f1deef', '#8fecff'],
  "arch": ['#0c0d11', '#7ebab5', '#454864', '#171a25', '#f6f5f5', '#ff4754'],
  "aurora": ['#011926', '#00e980', '#245c69', '#000c13', '#ffffff', '#b94da1'],
  "beach": ['#ffeead', '#96ceb4', '#ffcc5c', '#f7dc8f', '#5b7869', '#ff6f69'],
  "bento": ['#2d394d', '#ff7a90', '#4a768d', '#263041', '#fffaf8', '#ee2a3a'],
  "bingsu": ['#b8a7aa', '#83616e', '#48373d', '#ab989e', '#ebe6ea', '#921341'],
  "bliss": ['#262727', '#f0d3c9', '#665957', '#343231', '#ffffff', '#bd4141'],
  "blue_dolphin": ['#003950', '#ffcefb', '#00e4ff', '#014961', '#82eaff', '#ffbde6'],
  "blueberry_dark": ['#212b42', '#add7ff', '#5c7da5', '#1b2334', '#91b4d5', '#df4576'],
  "blueberry_light": ['#dae0f5', '#506477', '#92a4be', '#c1c7df', '#678198', '#df4576'],
  "botanical": ['#7b9c98', '#eaf1f3', '#495755', '#72908d', '#eaf1f3', '#f6c9b4'],
  "bouquet": ['#173f35', '#eaa09c', '#408e7b', '#1f4e43', '#e9e0d2', '#d44729'],
  "breeze": ['#e8d5c4', '#7d67a9', '#3a98b9', '#f6e6da', '#1b4c5e', '#7d67a9'],
  "bushido": ['#242933', '#ec4c56', '#596172', '#1c222d', '#f6f0e9', '#ec4c56'],
  "cafe": ['#ceb18d', '#14120f', '#d4d2d1', '#bba180', '#14120f', '#c82931'],
  "camping": ['#faf1e4', '#618c56', '#c2b8aa', '#e7dccb', '#3c403b', '#ad4f4e'],
  "carbon": ['#313131', '#f66e0d', '#616161', '#2b2b2b', '#f5e6c8', '#e72d2d'],
  "catppuccin": ['#1e1e2e', '#cba6f7', '#7f849c', '#181825', '#cdd6f4', '#f38ba8'],
  "chaos_theory": ['#141221', '#fd77d7', '#676e8a', '#1e1d2f', '#dde5ed', '#fd77d7'],
  "cheesecake": ['#fdf0d5', '#8e2949', '#d91c81', '#f3e2bf', '#3a3335', '#5cf074'],
  "cherry_blossom": ['#323437', '#d65ccc', '#787d82', '#2d2f31', '#d1d0c5', '#ca4754'],
  "comfy": ['#4a5b6e', '#f8cdc6', '#9ec1cc', '#425366', '#f5efee', '#c9465e'],
  "copper": ['#442f29', '#b46a55', '#7ebab5', '#50362e', '#e7e0de', '#a32424'],
  "creamsicle": ['#ff9869', '#fcfcf8', '#ff661f', '#fe8954', '#fcfcf8', '#6a0dad'],
  "cy_red": ['#6e2626', '#e55050', '#ff6060', '#3f1616', '#ffaaaa', '#919fd9'],
  "cyberspace": ['#181c18', '#00ce7c', '#9578d3', '#131613', '#c2fbe1', '#ff5f5f'],
  "dark": ['#111111', '#eeeeee', '#444444', '#191919', '#eeeeee', '#da3333'],
  "dark_magic_girl": ['#091f2c', '#f5b1cc', '#93e8d3', '#071823', '#a288d9', '#e45c96'],
  "dark_note": ['#1f1f1f', '#f2c17b', '#768f95', '#141414', '#d2dff4', '#ff0000'],
  "darling": ['#fec8cd', '#ffffff', '#a30000', '#f2babd', '#ffffff', '#2e7dde'],
  "deku": ['#058b8c', '#b63530', '#255458', '#0e7d7e', '#f7f2ea', '#b63530'],
  "desert_oasis": ['#fff2d5', '#d19d01', '#0061fe', '#eddebc', '#332800', '#76bb40'],
  "dev": ['#1b2028', '#23a9d5', '#4b5975', '#151a21', '#ccccb5', '#b81b2c'],
  "diner": ['#537997', '#c3af5b', '#445c7f', '#4d6f8b', '#dfdbc8', '#ad5145'],
  "dino": ['#ffffff', '#40d672', '#d5d5d5', '#cafad8', '#1d221f', '#ff5f5f'],
  "discord": ['#313338', '#5a65ea', '#565861', '#2b2d31', '#dcdee3', '#df4f4b'],
  "dmg": ['#dadbdc', '#ae185e', '#3846b1', '#bec1d2', '#414141', '#ae185e'],
  "dollar": ['#e4e4d4', '#6b886b', '#8a9b69', '#cbd0bf', '#555a56', '#d60000'],
  "dots": ['#121520', '#ffffff', '#676e8a', '#1b1e2c', '#ffffff', '#da3333'],
  "dracula": ['#282a36', '#bd93f9', '#6272a4', '#20222c', '#f8f8f2', '#ff5555'],
  "drowning": ['#191826', '#4a6fb5', '#50688c', '#1e1f2f', '#9393a7', '#be555f'],
  "dualshot": ['#737373', '#212222', '#aaaaaa', '#646464', '#212222', '#c82931'],
  "earthsong": ['#292521', '#509452', '#f5ae2d', '#1d1b18', '#e6c7a8', '#7e2a33'],
  "everblush": ['#141b1e', '#8ccf7e', '#838887', '#232a2d', '#dadada', '#e57474'],
  "evil_eye": ['#0084c2', '#f7f2ea', '#01589f', '#0c79be', '#171718', '#ca4754'],
  "ez_mode": ['#0068c6', '#fa62d5', '#138bf7', '#005bac', '#ffffff', '#4ddb47'],
  "fire": ['#0f0000', '#b31313', '#683434', '#200a0a', '#ffffff', '#2f3cb6'],
  "fledgling": ['#3b363f', '#fc6e83', '#8e5568', '#332e38', '#e6d5d3', '#f52443'],
  "fleuriste": ['#c6b294', '#405a52', '#64374d', '#b4a389', '#091914', '#990000'],
  "floret": ['#00272c', '#ffdd6d', '#779097', '#173033', '#e5e5e5', '#8a4000'],
  "froyo": ['#e1dacb', '#7b7d7d', '#b29c5e', '#d3cdc1', '#7b7d7d', '#f28578'],
  "frozen_llama": ['#9bf2ea', '#6d44a6', '#b690fd', '#7fe7dd', '#ffffff', '#e42629'],
  "fruit_chew": ['#d6d3d6', '#5c1e5f', '#b49cb5', '#cabfca', '#282528', '#bd2621'],
  "fundamentals": ['#727474', '#7fa482', '#cac4be', '#666868', '#131313', '#5e477c'],
  "future_funk": ['#2e1a47', '#f7f2ea', '#c18fff', '#27173c', '#f7f2ea', '#f04e98'],
  "github": ['#212830', '#41ce5c', '#788386', '#141b23', '#ccdae6', '#c23e3a'],
  "godspeed": ['#eae4cf', '#9abbcd', '#ada998', '#ded9c9', '#646669', '#ca4754'],
  "graen": ['#303c36', '#a59682', '#181d1a', '#36453c', '#a59682', '#601420'],
  "grand_prix": ['#36475c', '#c0d036', '#5c6c80', '#42536b', '#c1c7d7', '#fc5727'],
  "grape": ['#2c003e', '#ff8f00', '#6e225e', '#1f002d', '#ffffff', '#ff4081'],
  "gruvbox_dark": ['#282828', '#d79921', '#665c54', '#212121', '#ebdbb2', '#fb4934'],
  "gruvbox_light": ['#fbf1c7', '#689d6a', '#a89984', '#daceae', '#3c3836', '#cc241d'],
  "hammerhead": ['#030613', '#4fcdb9', '#213c53', '#0a1928', '#e2f1f5', '#e32b2b'],
  "hanok": ['#d8d2c3', '#513a2a', '#8b6f5c', '#cdc0af', '#393b3b', '#ca4754'],
  "hedge": ['#415e31', '#6a994e', '#ede5b4', '#38502a', '#f7f1d6', '#ca3d3f'],
  "honey": ['#f2aa00', '#fff546', '#a66b00', '#e19e00', '#f3eecb', '#df3333'],
  "horizon": ['#1c1e26', '#c4a88a', '#db886f', '#17181f', '#bbbbbb', '#d55170'],
  "husqy": ['#000000', '#c58aff', '#972fff', '#1e001e', '#ebd7ff', '#da3333'],
  "iceberg_dark": ['#161821', '#84a0c6', '#595e76', '#232531', '#c6c8d1', '#e27878'],
  "iceberg_light": ['#e8e9ec', '#2d539e', '#adb1c4', '#ccceda', '#33374c', '#cc517a'],
  "incognito": ['#0e0e0e', '#ff9900', '#555555', '#151515', '#c6c6c6', '#e44545'],
  "ishtar": ['#202020', '#91170c', '#847869', '#272727', '#fae1c3', '#bb1e10'],
  "iv_clover": ['#a0a0a0', '#573e40', '#353535', '#bebebe', '#3b2d3b', '#937173'],
  "iv_spade": ['#0c0c0c', '#b7976a', '#404040', '#121212', '#d3c2c3', '#9d7b7d'],
  "joker": ['#1a0e25', '#99de1e', '#7554a3', '#14081f', '#e9e2f5', '#e32b2b'],
  "laser": ['#221b44', '#009eaf', '#b82356', '#1e173b', '#dbe7e8', '#a8d400'],
  "lavender": ['#ada6c2', '#e4e3e9', '#e4e3e9', '#a19bb9', '#2f2a41', '#ca4754'],
  "leather": ['#a86948', '#ffe4bc', '#81482b', '#9a5f3f', '#ffe4bc', '#ca4754'],
  "lil_dragon": ['#ebe1ef', '#8a5bd6', '#a28db8', '#dac7e2', '#212b43', '#f794ca'],
  "lilac_mist": ['#fffbfe', '#b94189', '#e094c2', '#ecdcee', '#5c2954', '#ff6f69'],
  "lime": ['#7c878e', '#93c247', '#4b5257', '#737d82', '#bfcfdc', '#ea4221'],
  "luna": ['#221c35', '#f67599', '#5a3a7e', '#2f2346', '#ffe3eb', '#efc050'],
  "macroblank": ['#b2d2c8', '#c13117', '#717977', '#c6ddd3', '#490909', '#c13117'],
  "magic_girl": ['#ffffff', '#f5b1cc', '#93e8d3', '#f2f2f2', '#00ac8c', '#ffe495'],
  "mashu": ['#2b2b2c', '#76689a', '#d8a0a6', '#27242c', '#f1e2e4', '#d44729'],
  "matcha_moccha": ['#523525', '#7ec160', '#9e6749', '#422b1e', '#ecddcc', '#fb4934'],
  "material": ['#263238', '#80cbc4', '#4c6772', '#2e3c43', '#e6edf3', '#fb4934'],
  "matrix": ['#000000', '#15ff00', '#006500', '#032000', '#d1ffcd', '#da3333'],
  "menthol": ['#00c18c', '#ffffff', '#186544', '#17ae7d', '#ffffff', '#e03c3c'],
  "metaverse": ['#232323', '#d82934', '#5e5e5e', '#1d1d1d', '#e8e8e8', '#da3333'],
  "metropolis": ['#0f1f2c', '#56c3b7', '#326984', '#0b1822', '#e4edf1', '#d44729'],
  "mexican": ['#f8ad34', '#b12189', '#333333', '#f9b951', '#eeeeee', '#da3333'],
  "miami": ['#f35588', '#05dfd7', '#94294c', '#db4979', '#f0e9ec', '#fff591'],
  "miami_nights": ['#18181a', '#e4609b', '#47bac0', '#0f0f10', '#ffffff', '#fff591'],
  "midnight": ['#0b0e13', '#60759f', '#394760', '#141a24', '#9fadc6', '#c27070'],
  "milkshake": ['#ffffff', '#212b43', '#62cfe6', '#ddeff3', '#212b43', '#f19dac'],
  "mint": ['#05385b', '#5cdb95', '#20688a', '#07324e', '#edf5e1', '#f35588'],
  "mizu": ['#afcbdd', '#fcfbf6', '#85a5bb', '#9fc1d4', '#1a2633', '#bf616a'],
  "modern_dolch": ['#2d2e30', '#7eddd3', '#54585c', '#242527', '#e3e6eb', '#d36a7b'],
  "modern_dolch_light": ['#dbdbdb', '#8fd1c3', '#a3a2a2', '#e8e8e8', '#454545', '#ea8a9a'],
  "modern_ink": ['#ffffff', '#ff360d', '#b7b7b7', '#ececec', '#000000', '#d70000'],
  "monokai": ['#272822', '#a6e22e', '#e6db74', '#1f201b', '#e2e2dc', '#f92672'],
  "moonlight": ['#191f28', '#c69f68', '#4b5975', '#141a22', '#ccccb5', '#b81b2c'],
  "mountain": ['#0f0f0f', '#e7e7e7', '#4c4c4c', '#1a1a1a', '#e7e7e7', '#ac8c8c'],
  "mr_sleeves": ['#d1d7da', '#daa99b', '#9a9fa1', '#bfcbd1', '#1d1d1d', '#bf6464'],
  "ms_cupcakes": ['#ffffff', '#5ed5f3', '#d64090', '#edf8fa', '#0a282f', '#a4dd32'],
  "muted": ['#525252', '#c5b4e3', '#939eae', '#494949', '#b1e4e3', '#edc1cd'],
  "nautilus": ['#132237', '#ebb723', '#0b4c6c', '#0e1a29', '#1cbaac', '#da3333'],
  "nebula": ['#212135', '#be3c88', '#19b3b8', '#191928', '#838686', '#ca4754'],
  "night_runner": ['#212121', '#feff04', '#5c4a9c', '#1a1a1a', '#e8e8e8', '#da3333'],
  "nord": ['#242933', '#88c0d0', '#929aaa', '#2e3440', '#d8dee9', '#bf616a'],
  "nord_light": ['#eceff4', '#8fbcbb', '#6a7791', '#d8dee9', '#8fbcbb', '#bf616a'],
  "norse": ['#242425', '#2b5f6d', '#505b5e', '#303333', '#ccc2b1', '#7e2a2a'],
  "oblivion": ['#313231', '#a5a096', '#5d6263', '#3a3b3b', '#f7f5f1', '#dd452e'],
  "olive": ['#e9e5cc', '#92946f', '#b7b39e', '#d4cfbc', '#373731', '#cf2f2f'],
  "olivia": ['#1c1b1d', '#deaf9d', '#4e3e3e', '#262223', '#f2efed', '#bf616a'],
  "onedark": ['#2f343f', '#61afef', '#eceff4', '#262b34', '#98c379', '#e06c75'],
  "our_theme": ['#ce1226', '#fcd116', '#6d0f19', '#9f1020', '#ffffff', '#fcd116'],
  "pale_nimbus": ['#433e4c', '#94ffc2', '#ffaca3', '#694f5e', '#feffdb', '#ff5c5c'],
  "paper": ['#eeeeee', '#444444', '#b2b2b2', '#dddddd', '#444444', '#d70000'],
  "passion_fruit": ['#7c2142', '#f4a3b4', '#9994b8', '#833c5e', '#ffffff', '#deb80b'],
  "pastel": ['#e0b2bd', '#fbf4b6', '#b4e9ff', '#d29fab', '#6d5c6f', '#ff6961'],
  "peach_blossom": ['#292929', '#99b898', '#616161', '#2a363b', '#fecea8', '#ff6961'],
  "peaches": ['#e0d7c1', '#dd7a5f', '#e7b28e', '#e2caaf', '#5f4c41', '#ff6961'],
  "phantom": ['#000011', '#7aa2f7', '#414868', '#24283b', '#c0caf5', '#f7768e'],
  "pink_lemonade": ['#f6d992', '#f6a192', '#f6b092', '#f6cc93', '#fcfcf8', '#ff6f69'],
  "pulse": ['#181818', '#17b8bd', '#53565a', '#121212', '#e5f4f4', '#da3333'],
  "purpleish": ['#1e1e32', '#7a52cc', '#5c5c99', '#181829', '#a3a3cc', '#ff6666'],
  "rainbow_trail": ['#f5f5f5', '#363636', '#4f4f4f', '#e0e0e0', '#1f1f1f', '#ff0008'],
  "red_dragon": ['#1a0b0c', '#ff3a32', '#e2a528', '#0e0506', '#4a4d4e', '#771b1f'],
  "red_samurai": ['#84202c', '#c79e6e', '#55131b', '#751d26', '#e2dad0', '#33bbda'],
  "repose_dark": ['#2f3338', '#d6d2bc', '#8f8e84', '#3a3c3d', '#d6d2bc', '#ff4a59'],
  "repose_light": ['#efead0', '#5f605e', '#8f8e84', '#dbd6c4', '#333538', '#c43c53'],
  "retro": ['#dad3c1', '#1d1b17', '#918b7d', '#c8c3b3', '#1d1b17', '#bf616a'],
  "retrocast": ['#07737a', '#88dbdf', '#f3e03b', '#26858b', '#ffffff', '#ff585d'],
  "rgb": ['#111111', '#eeeeee', '#444444', '#1a1a1a', '#eeeeee', '#eeeeee'],
  "rose_pine": ['#1f1d27', '#9ccfd8', '#c4a7e7', '#282533', '#e0def4', '#eb6f92'],
  "rose_pine_dawn": ['#fffaf3', '#56949f', '#c4a7e7', '#f0e9df', '#286983', '#b4637a'],
  "rose_pine_moon": ['#2a273f', '#9ccfd8', '#c4a7e7', '#211f32', '#e0def4', '#eb6f92'],
  "rudy": ['#1a2b3e', '#af8f5c', '#3a506c', '#152231', '#c9c8bf', '#bf616a'],
  "ryujinscales": ['#081426', '#f17754', '#ffbc90', '#040e1d', '#ffe4bc', '#ca4754'],
  "serika": ['#e1e1e3', '#e2b714', '#aaaeb3', '#d1d3d8', '#323437', '#da3333'],
  "serika_dark": ['#323437', '#e2b714', '#646669', '#2c2e31', '#d1d0c5', '#ca4754'],
  "sewing_tin": ['#241963', '#f2ce83', '#446ad5', '#2a277a', '#ffffff', '#c6915e'],
  "sewing_tin_light": ['#ffffff', '#2d2076', '#385eca', '#c8cedf', '#2d2076', '#f2ce83'],
  "shadow": ['#000000', '#eeeeee', '#444444', '#171717', '#eeeeee', '#ffffff'],
  "shoko": ['#ced7e0', '#81c4dd', '#7599b1', '#b7cada', '#3b4c58', '#bf616a'],
  "slambook": ['#fffdde', '#03001c', '#1c82ad', '#c6dce4', '#13005a', '#f900bf'],
  "snes": ['#bfbec2', '#553d94', '#9f8ad4', '#b5b0c2', '#2e2e2e', '#ca4754'],
  "soaring_skies": ['#fff9f2', '#55c6f0', '#1e107a', '#e5ddd4', '#1d1e1e', '#fb5745'],
  "solarized_dark": ['#002b36', '#859900', '#2aa198', '#00222b', '#268bd2', '#d33682'],
  "solarized_light": ['#fdf6e3', '#859900', '#2aa198', '#e2d8be', '#181819', '#d33682'],
  "solarized_osaka": ['#00141a', '#859900', '#2aa198', '#00222b', '#eee8d5', '#dc322f'],
  "sonokai": ['#2c2e34', '#9ed072', '#e7c664', '#232429', '#e2e2e3', '#fc5d7c'],
  "spiderman": ['#0d1219', '#e23636', '#0476f2', '#0b1c2e', '#f0f0f0', '#0476f2'],
  "stealth": ['#010203', '#383e42', '#5e676e', '#121212', '#383e42', '#e25303'],
  "strawberry": ['#f37f83', '#fcfcf8', '#e53c58', '#ef6e77', '#fcfcf8', '#fcd23f'],
  "striker": ['#124883', '#d7dcda', '#0f2d4e', '#104176', '#d6dbd9', '#fb4934'],
  "suisei": ['#3b4a62', '#bef0ff', '#fe9841', '#313e55', '#dbdeeb', '#ed2939'],
  "sunset": ['#211e24', '#f79777', '#5b578e', '#161319', '#f4e0c9', '#66a1ff'],
  "superuser": ['#262a33', '#43ffaf', '#526777', '#1f232c', '#e5f7ef', '#ff5f5f'],
  "sweden": ['#0058a3', '#ffcc02', '#57abdb', '#024f8e', '#ffffff', '#e74040'],
  "tangerine": ['#ffede0', '#fe5503', '#ff9562', '#fdd3bf', '#3d1705', '#7fb500'],
  "taro": ['#b3baff', '#130f1a', '#6f6c91', '#a3a7df', '#130f1a', '#ffe23e'],
  "terminal": ['#191a1b', '#79a617', '#48494b', '#141516', '#e7eae0', '#a61717'],
  "terra": ['#0c100e', '#89c559', '#436029', '#0f1d18', '#f0edd1', '#d3ca78'],
  "terrazzo": ['#f1e5da', '#e0794e', '#688e8f', '#e3d3c6', '#023e3b', '#a01034'],
  "terror_below": ['#0b1e1a', '#66ac92', '#015c53', '#041715', '#dceae5', '#bf616a'],
  "tiramisu": ['#cfc6b9', '#c0976f', '#c0976f', '#d0bca7', '#7d5448', '#e9632d'],
  "trackday": ['#464d66', '#e0513e', '#5c7eb9', '#3d4359', '#cfcfcf', '#e44e4e'],
  "trance": ['#00021b', '#e51376', '#3c4c79', '#18214c', '#ffffff', '#02d3b0'],
  "tron_orange": ['#0d1c1c', '#f0e800', '#ff6600', '#9c9191', '#ffffff', '#ff0000'],
  "vaporwave": ['#a4a7ea', '#e368da', '#7c7faf', '#989bd9', '#f1ebf1', '#573ca9'],
  "vesper": ['#101010', '#ffc799', '#a0a0a0', '#1c1c1c', '#ffffff', '#ff8080'],
  "vesper_light": ['#ffffff', '#fb7100', '#a0a0a0', '#fff8f4', '#000000', '#ed2839'],
  "viridescent": ['#2c3333', '#95d5b2', '#84a98c', '#232828', '#e9f5db', '#ff4646'],
  "voc": ['#190618', '#e0caac', '#4c1e48', '#2c0c28', '#eeeae4', '#af3735'],
  "vscode": ['#1e1e1e', '#007acc', '#4d4d4d', '#191919', '#d4d4d4', '#f44747'],
  "watermelon": ['#1f4437', '#d6686f', '#3e7a65', '#244d3f', '#cdc6bc', '#c82931'],
  "wavez": ['#1c292f', '#6bde3b', '#1f5e6b', '#1b3238', '#e9efe6', '#ca4754'],
  "witch_girl": ['#f3dbda', '#56786a', '#ddb4a7', '#e7c8be', '#56786a', '#b29a91'],
};
const hexLight = (h) => (0.2126 * parseInt(h.slice(1, 3), 16) + 0.7152 * parseInt(h.slice(3, 5), 16) + 0.0722 * parseInt(h.slice(5, 7), 16)) / 255;
/** WCAG contrast ratio of two #rrggbb colours (1 = none, 21 = black on white). */
function contrastRatio(a, b) {
  const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((acc, v, i) => acc + v * [0.2126, 0.7152, 0.0722][i], 0);
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
/** `color`, moved toward `toward` in small steps until it reads on `bg` at `ratio` (unchanged when it already does).
 *  When even `toward` is too close to the background, it goes on toward black or white, whichever stands out more. */
function readableTone(color, bg, toward, ratio) {
  let out = color;
  for (let t = 0.1; t <= 1.001 && contrastRatio(out, bg) < ratio; t += 0.1) out = mixHex(color, toward, t);
  const pole = contrastRatio('#000000', bg) > contrastRatio('#ffffff', bg) ? '#000000' : '#ffffff';
  const from = out;
  for (let t = 0.1; t <= 1.001 && contrastRatio(out, bg) < ratio; t += 0.1) out = mixHex(from, pole, t);
  return out;
}
/** A Monkeytype theme as one of True Journal's: its background, cards on its second background ("sub alt"), its text,
 *  its "sub" colour for muted text and its main colour as the accent; borders and faint text are blended from them.
 *  `error` is kept for the "From theme" win / loss colours. Null for a name it doesn't have. */
function monkeytypeTheme(name) {
  const c = MONKEYTYPE_THEMES[name];
  if (!c) return null;
  const [bg, main, sub, subAlt, text, error] = c;
  const card = Math.abs(hexLight(subAlt) - hexLight(bg)) < 0.012 ? mixHex(bg, text, 0.06) : subAlt;
  // Monkeytype's "sub" is the colour of text not typed yet, often very faint; as muted text here it has to be read
  const muted = readableTone(sub, bg, text, 3.5);
  return { label: name.replace(/_/g, ' '), bg, card, border: mixHex(card, sub, 0.35), text, muted, faint: mixHex(bg, sub, 0.55), accent: main, error, monkeytype: true, scheme: hexLight(text) > hexLight(bg) ? 'dark' : 'light' }; // mid-tone backgrounds (botanical, honey): the text decides
}
/** The theme a settings.theme id stands for: a built-in one, a Monkeytype one ('mt:olivia'), or null for "auto". */
const themeOf = (id) => THEMES[id] || (String(id || '').startsWith('mt:') ? monkeytypeTheme(String(id).slice(3)) : null);
/** 'dark' (light text on dark surfaces) or 'light' (dark text on light ones): a theme owns its scheme, whatever
 *  Obsidian's own light or dark mode is. null for "auto", which follows Obsidian. */
const themeScheme = (theme) => (theme ? theme.scheme || (hexLight(theme.text) > hexLight(theme.bg) ? 'dark' : 'light') : null);
// win / loss colour pairs
const PAIRS = {
  green: { label: 'Green / Red', up: '#22c55e', down: '#ef4444' },
  cyan: { label: 'Cyan / Red', up: '#22d3ee', down: '#ef4444' },
  teal: { label: 'Teal / Rose', up: '#14b8a6', down: '#f43f5e' },
  indigo: { label: 'Indigo / Amber', up: '#818cf8', down: '#fbbf24' },
  mint: { label: 'Mint / Pink', up: '#34d399', down: '#fb7185' },
  lavender: { label: 'Lavender / Orange', up: '#a78bfa', down: '#fb923c' },
  sky: { label: 'Sky / Magenta', up: '#38bdf8', down: '#e879f9' },
  lime: { label: 'Lime / Rose', up: '#a3e635', down: '#f43f5e' },
  mono: { label: 'White / Grey', up: '#e5e5e5', down: '#737373' },
};
const ACCENTS = ['#e9b44c', '#3ddc84', '#5b8cff', '#8a5cf5', '#ffb020', '#22d3ee', '#f43f5e', '#f97316', '#d4d4d4'];
/** The music keys' glyphs, each a list of [path, drawn as a line?] on a 24-unit square. */
const MUSIC_GLYPHS = {
  previous: [['M11.5 6v12L3 12zM21 6v12l-8.5-6z']],
  next: [['M12.5 6v12L21 12zM3 6v12l8.5-6z']],
  play: [['M7 4.5v15L19.5 12z']],
  pause: [['M6.5 5h4v14h-4zM13.5 5h4v14h-4z']],
  quiet: [['M7 9.5v5h3.5l4.5 4v-13l-4.5 4z']],
  loud: [['M3 9.5v5h3.5l4.5 4v-13l-4.5 4z'], ['M14.5 9a4.2 4.2 0 0 1 0 6', true], ['M17 6.5a8 8 0 0 1 0 11', true]],
};
/** How much of the theme's own colour is laid over the background picture, in percent. */
/** The bundled backgrounds that ship (each also as -grey). Photos from Unsplash. scripts/build.sh (WALL_SHIP) leaves every
 *  other picture in plugin/art/wall out of Vision's build; to bring one back, add it here and to WALL_SHIP. Kept in the repo,
 *  not shipped: porsche, knight (personal pictures, not for publishing). */
const WALL_PRESETS = [
  { key: 'ridge', name: 'Ridge', tone: 'dark' },
  { key: 'umbra', name: 'Umbra', tone: 'dark' },
  { key: 'ebony', name: 'Ebony', tone: 'dark' },
  { key: 'mound', name: 'Mound', tone: 'dark' },
  { key: 'slope', name: 'Slope', tone: 'dark' },
  { key: 'summit', name: 'Summit', tone: 'light' },
  { key: 'bleach', name: 'Bleach', tone: 'light' },
  { key: 'pine', name: 'Pine', tone: 'light' },
  { key: 'chalk', name: 'Chalk', tone: 'light' },
  { key: 'veil', name: 'Veil', tone: 'light' },
];
/** The background a saved choice stands for: '' (none, or your own picture) stays '', one that no longer ships falls back to Ridge. */
function wallPresetKey(key) { return !key ? '' : WALL_PRESETS.some((w) => w.key === key) ? key : 'ridge'; }
/** The backgrounds are their own download (an Obsidian store install carries no pictures): this folder at the top of the vault,
 *  unzipped from the page below. A copy inside the plugin (art/wall, a build installed from source) comes first. */
const WALL_FOLDER = 'Vision Backgrounds';
const WALL_DOWNLOAD_URL = 'https://github.com/DanSoDumb/vision-obsidian/releases/tag/backgrounds';
const WALLPAPER_DIMS = [[0, 'Original'], [30, 'Bright'], [55, 'Balanced'], [75, 'Dim'], [88, 'Faint']];
/** How strongly the theme's colour washes over the background, in %: 0 is the picture as it is. A theme with its own picture
 *  has its own strength until you choose one other than Balanced. */
function wallDim(settings, themed) {
  const own = settings.wallpaperDim;
  if (themed && themed.wallpaperDim && (own == null || own === 55)) return themed.wallpaperDim;
  return own == null ? 55 : own;
}
const STYLE_VARS = ['bg', 'card', 'border', 'text', 'muted', 'faint', 'accent', 'on-accent', 'up', 'down', 'warn', 'blue'];

/** Black or white, whichever reads better on `hex`. */
function readableOn(hex) {
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#0b0b0c' : '#ffffff';
}

/** How much the journal moves: 'full'; 'light', fewer and cheaper effects (Settings → Motion, or by itself on a phone
 *  or tablet, for its battery, and on a computer with 4 cores or fewer, or 4 GB of memory or less); or 'still' when
 *  the user or system asks for reduced motion. The plugin keeps its body classes in step (see applyStyle). */
let MOTION_CHOICE = 'auto';
const onPhone = () => { const list = typeof document !== 'undefined' && document.body && document.body.classList; return !!(list && typeof list.contains === 'function' && list.contains('is-mobile')); };
const slowComputer = () => onPhone() || (typeof navigator !== 'undefined' && ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4));
function motionLevel() {
  if (MOTION_CHOICE === 'reduced') return 'still';
  if (MOTION_CHOICE === 'full' || MOTION_CHOICE === 'light') return MOTION_CHOICE;
  if (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return 'still';
  return slowComputer() ? 'light' : 'full';
}

/** Plays the screen's entrance once (cards rise in, bars grow); later re-renders stay still. Inside a cross-fade
 *  (see smoothly) the cards stay put: the fade is already the motion, and two at once would feel heavy. */
function playEnter(el) {
  if (motionLevel() !== 'full') return; // light: a screen is simply there
  // Vision's pieces carry their own entrances (CSS, on creation): a wrapper class that is taken away later would
  // restart them, so Vision only makes sure the screen is not held still
  if (isLiquid()) { el.classList.remove('tvj-soft'); return; }
  el.classList.add('tvj-enter');
  if (TVJ_MOVING) el.classList.add('tvj-enter-soft');
  window.setTimeout(() => el.classList.remove('tvj-enter', 'tvj-enter-soft'), 900);
}

/** Segmented controls beyond the screen switcher and tabs: their chosen option glides too (see markGlides). */
const GLIDE_ROWS = '.tvj-seg, .tvj-pills, .tvj-stage-tabs, .tvj-plan-tabs, .tvj-import-switch, .tvj-nhan-modes';
const GLIDE_ON = ':scope > :is(.is-active, .is-on, [aria-pressed="true"]):not(.tvj-glide)';
/** Gives every segmented control in `doc` a pill under its chosen option, wearing that option's own fill, and names
 *  the pill and the labels after the control's labels, so a change glides the pill within the same control (and
 *  never across to a different one) while the labels stay on top. */
function markGlides(doc) {
  const seen = {};
  for (const row of doc.querySelectorAll(GLIDE_ROWS)) {
    const on = row.querySelector(GLIDE_ON);
    if (!on) continue;
    const labels = [...row.children].filter((c) => !c.classList.contains('tvj-glide'));
    let h = 5381;
    for (const ch of labels.map((c) => c.textContent).join('|')) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
    seen[h] = (seen[h] || 0) + 1;
    const key = `tvj-g${h.toString(36)}${seen[h] > 1 ? `-${seen[h]}` : ''}`;
    let pill = row.querySelector(':scope > .tvj-glide');
    if (!pill) {
      const look = getComputedStyle(on);
      pill = doc.createElement('span');
      pill.className = 'tvj-glide tvj-glide-auto';
      pill.setAttribute('aria-hidden', 'true');
      pill.style.background = look.backgroundColor;
      pill.style.borderRadius = look.borderRadius;
      pill.style.boxShadow = look.boxShadow;
      row.prepend(pill);
      row.classList.add('tvj-glides');
    }
    pill.style.viewTransitionName = key;
    labels.forEach((c, i) => { c.style.viewTransitionName = `${key}-${i}`; c.style.viewTransitionClass = 'tvj-label'; });
  }
}

/** True while smoothly() is changing the screen. */
let TVJ_MOVING = false;
/** What was pressed last, and when (the plugin keeps it, see onload): a tab change knows which tab row it came from. */
let TVJ_PRESS = null;
let tvjMoveId = 0;
/** Runs `update` (it redraws a screen) as one soft change instead of a blink: the old screen fades away, the new one
 *  floats up a few pixels, the header holds still and the chosen tab's pill glides to its new place. `kind`: 'tab'
 *  keeps a screen's own tabs still, 'swap' is a plain cross-fade for small changes (a month in a calendar),
 *  'dialog' eases a dialog to its new size as the change dissolves in, 'dialog-view' moves a dialog to another
 *  step (the old fades away, the new floats up), 'theme' cross-fades the whole window to a new look. Without the browser's view transitions, or when
 *  the system asks for less motion, it simply runs `update`. */
/** #rrggbb part way (amount 0-1) towards another #rrggbb */
const mixHex = (hex, other, amount) => {
  const a = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
  const b = [1, 3, 5].map((k) => parseInt(other.slice(k, k + 2), 16));
  return `#${a.map((v, k) => Math.round(v + (b[k] - v) * amount).toString(16).padStart(2, '0')).join('')}`;
};

/** The colour of the wash that dims the wallpaper behind a screen (the same mix the screen's own background uses), as a resolved colour. */
function wallpaperVeil(doc) {
  const probe = doc.createElement('div');
  probe.className = 'tvj-dashboard'; // so the theme's variables resolve as they do on a screen
  const factor = doc.body.classList.contains('tvj-metal') && doc.body.classList.contains('tvj-wallvideo') ? ' * 0.6' : '';
  probe.style.cssText = `position:fixed;left:-9999px;top:0;width:1px;height:1px;visibility:hidden;pointer-events:none;background:none;background-color:color-mix(in srgb, var(--tvj-bg) calc(var(--tvj-wallpaper-dim, 55%)${factor}), transparent);`;
  doc.body.appendChild(probe);
  const color = getComputedStyle(probe).backgroundColor;
  probe.remove();
  return color && color !== 'rgba(0, 0, 0, 0)' ? color : '';
}

/** Redraws a screen for an in-page control (a month arrow, a unit, a switch) without the entrance animation and
 *  without losing the scroll place: nothing flies in again, only what changed is different. */
function softRender(view, render = () => view.render()) {
  const root = view.contentEl;
  if (!root) return render();
  const top = root.scrollTop, left = root.scrollLeft;
  holdStill(root);
  render();
  window.requestAnimationFrame(() => { if (!root.isConnected) return; root.style.scrollBehavior = 'auto'; root.scrollTop = top; root.scrollLeft = left; root.style.scrollBehavior = ''; });
}

/** Marks a screen so its next redraw shows no entrance (Vision: .tvj-soft stops every animation inside it). */
function holdStill(root) {
  if (!root || !root.classList) return;
  root.classList.add('tvj-soft');
  root.classList.remove('tvj-enter', 'tvj-enter-soft');
}

/** Vision: the move is a flat picture of the page, and a picture has no frosted glass (the blur needs the
 *  wallpaper behind it). So when the live page takes over, each glass surface eases its blur in from clear
 *  instead of snapping to full blur. */
let GLASS_SELECTOR = null;
/** The selectors of every style rule that sets a backdrop-filter, read once: glassIn then looks only at those, not at every element
 *  of a page (the Journal has thousands, and asking each for its computed style cost 150 ms). */
function glassSelector(doc) {
  if (GLASS_SELECTOR !== null) return GLASS_SELECTOR;
  const picked = [];
  const visit = (rules) => {
    for (const r of rules || []) {
      if (r.cssRules && !r.selectorText) { visit(r.cssRules); continue; }
      const st = r.style;
      if (!r.selectorText || !st || !(st.getPropertyValue('backdrop-filter') || st.getPropertyValue('-webkit-backdrop-filter'))) continue;
      for (const part of r.selectorText.split(/,(?![^(]*\))/)) {
        const sel = part.trim();
        if (!sel || sel.includes('::') || /:(hover|focus|active)/.test(sel)) continue;
        try { doc.querySelector(sel); picked.push(sel); } catch (e) { /* not a selector this engine takes */ }
      }
    }
  };
  for (const sheet of doc.styleSheets) { try { visit(sheet.cssRules); } catch (e) { /* a sheet from another origin */ } }
  GLASS_SELECTOR = picked.join(',');
  return GLASS_SELECTOR;
}

function glassIn(root) {
  if (!root || !root.querySelectorAll || typeof window === 'undefined') return;
  const sel = glassSelector(root.ownerDocument || document);
  const els = [root, ...(sel ? root.querySelectorAll(sel) : [])];
  for (const el of els) {
    if (!el.animate) continue;
    const cs = getComputedStyle(el);
    const bf = cs.backdropFilter || cs.webkitBackdropFilter;
    if (!bf || bf === 'none') continue;
    el.animate([{ backdropFilter: 'blur(0px)', webkitBackdropFilter: 'blur(0px)' }, { backdropFilter: bf, webkitBackdropFilter: bf }], { duration: 650, easing: 'cubic-bezier(0.22, 0.8, 0.2, 1)' });
  }
}

function smoothly(update, kind = 'page') {
  // Vision: a change of screen is a blur cross-fade under a top bar that holds still
  if (kind === 'page' && isLiquid()) kind = 'screen';
  // a real change of screen plays its entrance again (a small swap in place stays still)
  // a dialog's own change leaves the page behind it alone (replaying the page's entrance there made it fade and redraw)
  if (kind !== 'swap' && kind !== 'still' && !kind.startsWith('dialog') && typeof document !== 'undefined' && document.querySelectorAll) for (const el of document.querySelectorAll('.tvj-soft')) el.classList.remove('tvj-soft');
  const doc = typeof document !== 'undefined' ? document : null;
  // light motion skips the move too: it takes a picture of the whole window and cross-fades it
  // 'still' draws at once: for changes that also move the window's own panels, where a picture cross-fade would show two pages
  // a swap (cards/rows, a filter) in Liquid draws at once too: the screens there are see-through glass over the wallpaper, so a picture
  // cross-fade shows the old and new one over each other (doubled text) however it is tuned
  // a Vision dialog changes in place too: the cross-fade takes a picture of the dialog without its shadow, so the shadow
  // blinked off and back on at every press
  if (!doc || !doc.startViewTransition || kind === 'still' || (isLiquid() && (kind === 'swap' || kind === 'tab' || kind.startsWith('dialog'))) || motionLevel() !== 'full') return Promise.resolve(update());
  const mine = ++tvjMoveId;
  // what moves stands on its own colour (the screen's, or the dialog's), so the cross-fade never shows a wash
  const inDialog = kind.startsWith('dialog');
  const dialogs = inDialog ? doc.querySelectorAll('.modal.tvj-modal') : [];
  const page = inDialog ? dialogs[dialogs.length - 1] : doc.querySelector('.workspace-leaf.mod-active .view-content.tvj-dashboard');
  // a screen's own tabs: what sits above the tab row, and the row itself, is the same before and after, so it holds
  // still and only what is below the row moves. Each part above gets a name of its own for the move (old and new
  // are paired by their place on the page).
  let above = -1;
  if (kind === 'tab' && page) {
    const pressed = TVJ_PRESS && Date.now() - TVJ_PRESS.at < 1500 && TVJ_PRESS.el && TVJ_PRESS.el.closest ? TVJ_PRESS.el.closest(`.tvj-tabs, ${GLIDE_ROWS}`) : null;
    const row = pressed && page.contains(pressed) ? pressed : page.querySelector(':scope > .tvj-tabs');
    for (let el = row; el && el.parentElement; el = el.parentElement) if (el.parentElement === page) { above = [...page.children].indexOf(el); break; }
  }
  const holdAbove = () => {
    const kept = above < 0 ? [] : [...page.children].slice(0, above + 1).filter((el) => !el.classList.contains('tvj-head'));
    kept.forEach((el, i) => { el.style.viewTransitionName = `tvj-keep-${i}`; el.style.viewTransitionClass = 'tvj-keep'; });
    return kept;
  };
  const held = holdAbove();
  let floor = page ? getComputedStyle(page).backgroundColor : '';
  // with a wallpaper the screen's own colour is the dimming veil (a gradient, which reads as transparent here): the move's floor is
  // that same veil (only for moves that fade; page and tab moves land at once, and a veil under the screen's own would dim it twice until the move ends), so the wallpaper is dimmed from the first frame instead of showing bright while the new screen fades in
  if (kind !== 'page' && kind !== 'screen' && kind !== 'tab' && (!floor || floor === 'rgba(0, 0, 0, 0)') && doc.body && doc.body.classList.contains('tvj-wallpaper')) floor = wallpaperVeil(doc);
  doc.documentElement.style.setProperty('--tvj-move-floor', floor && floor !== 'rgba(0, 0, 0, 0)' ? floor : 'transparent');
  doc.documentElement.dataset.tvjMove = kind;
  TVJ_MOVING = true;
  markGlides(doc);
  // a click always answers at once: the move waits a quarter of a second at most for the new screen; a heavy
  // screen that takes longer moves anyway and fills in the rest as it comes, instead of freezing the old one
  // (the redraw starts inside the callback, after the browser has taken its picture of the old screen)
  let drawn = Promise.resolve();
  const move = doc.startViewTransition(async () => {
    drawn = Promise.resolve().then(update);
    drawn.catch((e) => console.error('Vision:', e));
    await Promise.race([drawn, new Promise((done) => window.setTimeout(done, 250))]);
    // the cross-fade is the only motion: the new screen's own entrance on top of it made the two fight
    if (kind === 'screen') holdStill(doc.querySelector('.workspace-leaf.mod-active .view-content.tvj-dashboard'));
    held.push(...holdAbove());
    markGlides(doc);
  });
  move.finished.catch(() => {}).then(() => {
    for (const el of held) { el.style.viewTransitionName = ''; el.style.viewTransitionClass = ''; }
    if (mine !== tvjMoveId) return;
    TVJ_MOVING = false;
    delete doc.documentElement.dataset.tvjMove;
    if (isLiquid()) glassIn(inDialog ? [...doc.querySelectorAll('.modal.tvj-modal')].pop() : doc.querySelector('.workspace-leaf.mod-active .view-content.tvj-dashboard'));
  });
  return move.updateCallbackDone.then(() => drawn).catch(() => {});
}

/** Redraws a screen or a dialog after something you did, in one soft move: a dialog eases to its new size, a
 *  screen dissolves to its new state (`kind` as in smoothly). Every click that redraws goes through here, so every
 *  tab behaves the same. */
function rerender(owner, kind = 'swap') {
  if (typeof ThemedModal !== 'undefined' && owner instanceof ThemedModal && owner.redraw) return owner.redraw(() => owner.render());
  const root = owner && owner.contentEl;
  const top = root ? root.scrollTop : 0;
  const left = root ? root.scrollLeft : 0;
  return smoothly(() => {
    owner.render();
    if (root) requestAnimationFrame(() => { if (root.isConnected) { root.scrollTop = top; root.scrollLeft = left; } });
  }, kind);
}

/** Gives a chosen tab its pill: a layer of its own beside the buttons, pinned under the chosen one (CSS anchor
 *  positioning), so a screen change can glide it to the next tab while the labels stay on top. */
function withPill(btn, on) {
  const row = on && (btn.parentElement || btn.parent);
  if (row) row.createSpan({ cls: 'tvj-glide', attr: { 'aria-hidden': 'true' } });
  return btn;
}

/** The screen a press on the bar counts from: the one a press asked for a moment ago while its draw is still waiting (a curtain
 *  draws only the newest), else the one drawn. Without it a press on the screen you left a moment ago was dropped as "already there". */
const NAV_ASK_MS = 3000;
function navScreenNow(nav, now = Date.now()) {
  return nav.tvjAsked && now - (nav.tvjAskedAt || 0) < NAV_ASK_MS ? nav.tvjAsked : nav.tvjCurrent;
}

/** Vision: the kept top bar moves into a screen's new header, with the tab you are on marked. */
function moveBar(parent, kept, screens, current) {
  const { nav } = kept;
  nav.tvjCurrent = current;
  nav.tvjAsked = null; // the screen is drawn: what it shows is the truth again
  const buttons = [...nav.querySelectorAll('.tvj-nav-item[data-key]')];
  screens.forEach(([type], i) => {
    const on = type === 'tu' ? TU_VIEW_TYPES.some(([t]) => t === current) : type === current;
    buttons[i].classList.toggle('is-active', on);
  });
  // the pill behind the chosen tab goes with it
  const pill = nav.querySelector('.tvj-glide');
  const here = buttons.find((b) => b.classList.contains('is-active'));
  if (pill && here) nav.insertBefore(pill, here);
  else if (pill) pill.remove();
  else if (here) nav.insertBefore(createSpan({ cls: 'tvj-glide', attr: { 'aria-hidden': 'true' } }), here);
  for (const el of kept.nodes) parent.appendChild(el);
}

/** A narrow bar scrolls sideways: bring the tab you are on into view (only the bar moves, not the page). */
function centreTab(nav) {
  window.requestAnimationFrame(() => {
    const on = nav.querySelector('.tvj-nav-item.is-active');
    if (!on || nav.scrollWidth <= nav.clientWidth) return;
    const a = on.getBoundingClientRect(), b = nav.getBoundingClientRect();
    nav.scrollLeft += (a.left + a.width / 2) - (b.left + b.width / 2);
  });
}

/** Settings -> the --tvj-* values to set (keys without the prefix). Empty object = everything follows Obsidian. */
function styleValues(settings) {
  const out = {};
  const theme = themeOf(settings.theme);
  if (theme) Object.assign(out, { bg: theme.bg, card: theme.card, border: theme.border, text: theme.text, muted: theme.muted, faint: theme.faint, accent: theme.accent, warn: '#f5a524', blue: '#4d9dff' });
  // Vision: a solid background colour of your own replaces the theme's frame colour (and any picture); only while the theme's text still reads on it
  if (theme && lookOf(settings) === 'liquid' && /^#[0-9a-f]{6}$/i.test(settings.solidBackground || '') && contrastRatio(theme.text, settings.solidBackground) >= 4.5) out.bg = settings.solidBackground;
  if (/^#[0-9a-f]{6}$/i.test(settings.accent || '')) out.accent = settings.accent;
  if (settings.accent === 'photo' && typeof PHOTO_ACCENT === 'string' && PHOTO_ACCENT) out.accent = PHOTO_ACCENT;
  if (typeof apTextColour === 'function' && lookOf(settings) === 'liquid' && apTextColour(settings)) out.text = apTextColour(settings);
  if (out.accent) out['on-accent'] = readableOn(out.accent);
  // "From theme": a Monkeytype theme's main colour for wins and its error colour for losses
  const pair = settings.pair === 'theme' && theme && theme.error ? { up: theme.accent, down: theme.error } : PAIRS[settings.pair] || (theme && lookOf(settings) !== 'liquid' ? PAIRS.green : null); // Liquid's money is black and white until you pick a pair
  if (pair) Object.assign(out, { up: pair.up, down: pair.down });
  if (/^#[0-9a-f]{6}$/i.test(settings.winColour || '')) out.up = settings.winColour;
  if (/^#[0-9a-f]{6}$/i.test(settings.lossColour || '')) out.down = settings.lossColour;
  return out;
}


// ---------- the on-screen keyboard (phones and tablets) ----------
//
// When a field takes focus the keyboard covers the lower part of the screen. The journal measures how much of it is
// covered (--tvj-kb, from the visual viewport, or Obsidian's own --keyboard-height when it sets one), gives every
// screen and dialog that much room at the bottom, keeps a dialog's Save row above the keyboard, and scrolls the
// field you are typing in to the middle of what is still visible.

/** How many pixels the keyboard covers, from the visible part of the page against the whole of it. */
function keyboardCover(win, viewport, obsidianHeight) {
  const fromViewport = viewport ? win.innerHeight - viewport.height - viewport.offsetTop : 0;
  return Math.max(0, Math.round(Math.max(fromViewport, Number.parseFloat(obsidianHeight) || 0)));
}

/** Is `el` a field that brings up the keyboard? */
const typesIn = (el) => !!el && (el.tagName === 'TEXTAREA' || el.isContentEditable
  || (el.tagName === 'INPUT' && !/^(checkbox|radio|range|button|submit|file|color)$/.test(el.type)));

/** The field after `el` in `modal`, for the keyboard's return key: a field you type in, or a dropdown. A dropdown
 *  dressed as a pill (see dressSelect) is hidden, so its pill is the one reached. */
function fieldAfter(modal, el) {
  const fields = [...modal.querySelectorAll('input, textarea, select')]
    .filter((f) => !f.disabled && f.offsetParent !== null && (typesIn(f) || f.tagName === 'SELECT') && !f.classList.contains('tvj-tf-own'))
    .map((f) => (f.tagName === 'SELECT' && f.classList.contains('tvj-select-hidden') && f.nextElementSibling && f.nextElementSibling.classList.contains('tvj-select-pill') ? f.nextElementSibling : f));
  return fields[fields.indexOf(el) + 1] || null;
}

/** Watches the keyboard for the plugin's screens and dialogs; only on a phone or tablet. */
function watchKeyboard(plugin) {
  const doc = document, body = doc.body;
  if (!body.classList.contains('is-mobile')) return;
  const viewport = window.visualViewport;
  const reveal = () => {
    const el = doc.activeElement;
    if (!typesIn(el) || !el.closest('.tvj-modal, .tvj-dashboard')) return;
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  };
  let last = 0;
  const measure = () => {
    const kb = keyboardCover(window, viewport, getComputedStyle(body).getPropertyValue('--keyboard-height'));
    if (kb === last) return;
    last = kb;
    body.style.setProperty('--tvj-kb', `${kb}px`);
    body.style.setProperty('--tvj-visible', `${viewport ? Math.round(viewport.height) : window.innerHeight}px`);
    body.classList.toggle('tvj-kb-open', kb > 80);
    if (kb > 80) window.setTimeout(reveal, 60);
  };
  if (viewport) {
    plugin.registerDomEvent(viewport, 'resize', measure);
    plugin.registerDomEvent(viewport, 'scroll', measure);
  }
  plugin.registerDomEvent(window, 'resize', measure);
  // the keyboard takes a moment to come up: look again once it has
  plugin.registerDomEvent(doc, 'focusin', (e) => { if (typesIn(e.target)) { window.setTimeout(measure, 120); window.setTimeout(() => { measure(); reveal(); }, 380); } });
  plugin.registerDomEvent(doc, 'focusout', () => window.setTimeout(measure, 120));
  // in a dialog, the keyboard's return key goes to the next field ("next"), and on the last one it saves ("done")
  plugin.registerDomEvent(doc, 'keydown', (e) => {
    const el = e.target;
    if (e.key !== 'Enter' || e.defaultPrevented || e.shiftKey || e.isComposing || !el || el.tagName !== 'INPUT' || !typesIn(el)) return;
    const modal = el.closest('.modal.tvj-modal');
    if (!modal || el.closest('.tvj-tf-chips, .tvj-tf-own') || el.classList.contains('tvj-tf-own')) return;
    const next = fieldAfter(modal, el);
    if (next) { e.preventDefault(); next.focus(); return; }
    const save = modal.querySelector('.tvj-modal-foot button.mod-cta');
    if (save) { e.preventDefault(); el.blur(); save.click(); }
  });
  plugin.registerDomEvent(doc, 'focusin', (e) => {
    const el = e.target;
    if (el && el.tagName === 'INPUT' && typesIn(el) && el.closest('.modal.tvj-modal') && !el.getAttribute('enterkeyhint')) el.setAttribute('enterkeyhint', 'next');
  });
  measure();
}

// ---------- sheets instead of dropdowns ----------
//
// Every dropdown in the journal's screens, dialogs and settings becomes a pill that opens a sheet: a small window
// of choices under the pill on a computer, a panel rising from the bottom on a narrow screen. The real <select>
// stays in the page, hidden, so everything that reads or sets it works as before. Short choices (hours, minutes)
// open as a grid of keys.

const SHEET_SCOPE = '.tvj-dashboard, .tvj-modal, .tvj-settings';

/** Opens a sheet under `anchor` (or from the bottom on a narrow screen). `fill(sheet, close)` adds its rows, which
 *  are buttons with the class tvj-sheet-item (the chosen one also is-on). Arrow keys move, Escape closes. */
function openSheet(anchor, fill, opts = {}) {
  const doc = anchor.ownerDocument, win = doc.defaultView;
  doc.querySelectorAll('.tvj-scope-layer').forEach((l) => l.remove());
  const layer = doc.body.createDiv({ cls: 'tvj-scope-layer' });
  const narrow = doc.body.classList.contains('is-mobile') || win.innerWidth < 620;
  if (narrow) layer.addClass('is-sheet');
  const sheet = layer.createDiv({ cls: `tvj-scope-sheet${opts.cls ? ` ${opts.cls}` : ''}`, attr: { role: 'listbox' } });
  if (narrow) sheet.createDiv({ cls: 'tvj-scope-grip' });
  if (opts.title) sheet.createDiv({ cls: 'tvj-scope-title', text: opts.title });
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    layer.addClass('is-leaving');
    win.removeEventListener('keydown', keys, true);
    win.removeEventListener('resize', onResize);
    doc.removeEventListener('scroll', onScroll, true);
    win.setTimeout(() => layer.remove(), 160);
    if (anchor.isConnected) anchor.focus({ preventScroll: true });
  };
  const onResize = () => close();
  const onScroll = (e) => { if (e.target && sheet.contains && sheet.contains(e.target)) return; close(); };
  const keys = (e) => {
    const items = [...sheet.querySelectorAll('.tvj-sheet-item:not(:disabled):not(.is-filtered-out)')];
    const at = items.indexOf(doc.activeElement);
    const grid = sheet.classList.contains('is-grid') ? Math.max(1, Math.round(sheet.querySelector('.tvj-sheet-keys')?.clientWidth / (items[0]?.offsetWidth + 6)) || 6) : 1;
    const move = { ArrowDown: grid, ArrowUp: -grid, ArrowRight: grid > 1 ? 1 : 0, ArrowLeft: grid > 1 ? -1 : 0 }[e.key];
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    else if (move && items.length) { e.preventDefault(); e.stopPropagation(); items[Math.min(items.length - 1, Math.max(0, (at < 0 ? 0 : at + move)))].focus(); }
    else if (e.key === 'Tab') { e.preventDefault(); close(); }
  };
  fill(sheet, close);
  // a long list gets a search field: type to narrow, Enter picks the first match, the arrows walk into the list
  const all = [...(sheet.querySelectorAll ? sheet.querySelectorAll('.tvj-sheet-item') : [])];
  if (isLiquid() && all.length > 8 && !(opts.cls || '').includes('is-grid') && sheet.insertBefore) {
    const search = sheet.createEl('input', { cls: 'tvj-sheet-search', attr: { type: 'search', placeholder: tx('Search'), 'aria-label': tx('Search') } });
    sheet.insertBefore(search, all[0].parentElement === sheet ? all[0] : all[0].parentElement);
    search.addEventListener('input', () => {
      const q = search.value.trim().toLowerCase();
      for (const item of all) item.toggleClass('is-filtered-out', !!q && !item.textContent.toLowerCase().includes(q));
    });
    search.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const first = all.find((i) => !i.classList.contains('is-filtered-out'));
      if (first) first.click();
    });
  }
  if (!narrow) {
    const r = anchor.getBoundingClientRect();
    const w = Math.min(win.innerWidth - 16, Math.max(opts.width || 240, r.width));
    sheet.style.width = `${w}px`;
    sheet.style.left = `${Math.max(8, Math.min(r.left, win.innerWidth - w - 8))}px`;
    const below = win.innerHeight - r.bottom - 16, above = r.top - 16;
    if (below >= 220 || below >= above) { sheet.style.top = `${r.bottom + 6}px`; sheet.style.maxHeight = `${Math.max(160, below)}px`; }
    else { sheet.style.bottom = `${win.innerHeight - r.top + 6}px`; sheet.style.maxHeight = `${above}px`; sheet.addClass('is-above'); }
  }
  win.addEventListener('keydown', keys, true);
  win.addEventListener('resize', onResize);
  doc.addEventListener('scroll', onScroll, true);
  layer.addEventListener('pointerdown', (e) => { if (e.target === layer) { e.preventDefault(); close(); } });
  win.requestAnimationFrame(() => {
    const on = sheet.querySelector('.tvj-sheet-item.is-on') || sheet.querySelector('.tvj-sheet-item');
    if (on) { on.focus({ preventScroll: true }); on.scrollIntoView({ block: 'nearest' }); } // only when it is out of sight: no jump as the sheet opens
  });
  return close;
}

/** A choice's mark in a long list: an icon for the special choices (detect, new, from the file), a logo when the
 *  journal has one (prop firms), else the name's initials on a tint of its own. */
function choiceMark(row, value, text) {
  const icon = { auto: 'sparkles', other: 'table', '': 'circle-dashed', __new: 'plus', __file: 'file-text' }[value];
  const mark = row.createSpan({ cls: `tvj-sheet-mark${icon ? ' is-icon' : ''}` });
  if (icon) { setIcon(mark, icon); return mark; }
  const logo = (typeof PLATFORM_LOGOS !== 'undefined' && PLATFORM_LOGOS[value]) || (typeof FIRM_LOGOS !== 'undefined' && FIRM_LOGOS[text]);
  if (logo) { mark.addClass('has-logo'); mark.createEl('img', { attr: { src: logo, alt: '' } }); return mark; }
  const words = String(text).replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  mark.setText((words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '?').slice(0, 2)).toUpperCase());
  let hue = 0;
  for (const ch of String(text)) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
  mark.style.setProperty('--tvj-mark-hue', String(hue));
  return mark;
}

/** Plays a card's video background while the card can be seen, drawing the card again for each new frame of the
 *  video (requestVideoFrameCallback, else a look each animation frame). Out of sight (another tab, scrolled away) the
 *  video pauses and nothing is drawn; once the card is gone it stops for good. Returns stop(). */
function playWhileSeen(canvas, video, draw) {
  let seen = true, wait = 0, last = -1, done = false;
  const byFrame = typeof video.requestVideoFrameCallback === 'function';
  const cancel = () => {
    if (!wait) return;
    if (byFrame) video.cancelVideoFrameCallback(wait); else window.cancelAnimationFrame(wait);
    wait = 0;
  };
  const step = () => {
    wait = 0;
    if (done) return;
    if (!canvas.isConnected) { stop(); return; }
    if (!seen) return;
    if (video.currentTime !== last) { last = video.currentTime; draw(); }
    wait = byFrame ? video.requestVideoFrameCallback(step) : window.requestAnimationFrame(step);
  };
  const watch = typeof IntersectionObserver === 'function' ? new IntersectionObserver((entries) => {
    const now = entries[entries.length - 1].isIntersecting;
    if (!now && !canvas.isConnected) { stop(); return; }
    if (now === seen || done) return;
    seen = now;
    if (seen) { video.play().catch(() => {}); if (!wait) step(); } else { video.pause(); cancel(); }
  }) : null;
  const stop = () => { done = true; cancel(); if (watch) watch.disconnect(); video.pause(); };
  if (watch) watch.observe(canvas);
  video.play().catch(() => {});
  step();
  return stop;
}

/** Plays the CSS animation that `cls` gives `el` again from the start, without making the page lay itself out
 *  (taking the class off and reading offsetWidth did, each time). */
function replayAnimation(el, cls) {
  if (!el.classList.contains(cls)) { el.classList.add(cls); return; }
  for (const a of typeof el.getAnimations === 'function' ? el.getAnimations() : []) { a.cancel(); a.play(); }
}

/** A big number's length in characters, for the CSS that shrinks a long one to fit its tile (see .tvj-tile-value):
 *  set as it is drawn, so fitting it never measures the page. */
function fitValue(el) {
  const text = el.textContent;
  el.style.setProperty('--tvj-len', String((LANG === 'vi' ? viText(text) : text).length)); // as it will read once translated
  return el;
}

const DRESSED = new WeakSet(); // the dropdowns that already have their pill

/** Turns one <select> into a pill with a sheet. The select stays, hidden, and still fires its change event. */
function dressSelect(select) {
  // (Obsidian keeps a hidden copy of each dropdown, is-measuring, to size it: that one is left alone)
  if (DRESSED.has(select) || select.dataset.tvjDressed || select.multiple || select.size > 1 || select.classList.contains('tvj-native')
    || select.classList.contains('is-measuring') || select.getAttribute('aria-hidden') === 'true') return;
  if (select.nextElementSibling && select.nextElementSibling.classList.contains('tvj-select-pill')) { DRESSED.add(select); return; }
  DRESSED.add(select);
  select.dataset.tvjDressed = '1';
  select.classList.add('tvj-select-hidden');
  select.tabIndex = -1;
  const pill = select.ownerDocument.createElement('button');
  pill.className = `tvj-select-pill${select.classList.contains('tvj-clock') ? ' is-clock' : ''}`;
  pill.type = 'button';
  select.after(pill);
  const sync = () => {
    const o = select.selectedOptions[0];
    const before = pill.querySelector('.tvj-select-text') ? pill.querySelector('.tvj-select-text').textContent : null;
    pill.empty();
    const shown = pill.createSpan({ cls: 'tvj-select-text', text: o ? o.text : '—' });
    pill.createSpan({ cls: 'tvj-select-caret', text: '▾' });
    if (typeof labPillText === 'function') labPillText(shown, before, shown.textContent, select.classList.contains('tvj-clock'));
    pill.disabled = select.disabled;
    const label = select.getAttribute('aria-label') || select.closest('.setting-item')?.querySelector('.setting-item-name')?.textContent || '';
    pill.setAttribute('aria-label', label ? `${label}: ${o ? o.text : ''}` : (o ? o.text : ''));
  };
  // a value set by code (select.value = …) shows on the pill too
  const proto = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  Object.defineProperty(select, 'value', { configurable: true, get() { return proto.get.call(this); }, set(v) { proto.set.call(this, v); sync(); } });
  select.addEventListener('change', sync);
  sync();
  pill.addEventListener('click', () => {
    sync();
    const options = [...select.options];
    const grid = options.length > 7 && options.every((o) => o.text.trim().length <= 4);
    // a long list of names (platforms, accounts): two columns of compact rows, each with a mark
    const tiles = !grid && options.length > 10;
    const title = select.getAttribute('aria-label') || select.closest('.setting-item')?.querySelector('.setting-item-name')?.textContent || '';
    openSheet(pill, (sheet, close) => {
      if (grid) sheet.addClass('is-grid');
      const box = grid ? sheet.createDiv({ cls: 'tvj-sheet-keys' }) : tiles ? sheet.createDiv({ cls: 'tvj-sheet-tiles' }) : sheet;
      let group = null;
      for (const o of options) {
        if (!grid && o.parentElement && o.parentElement.tagName === 'OPTGROUP' && o.parentElement !== group) {
          group = o.parentElement;
          box.createDiv({ cls: 'tvj-scope-head', text: group.label });
        }
        const on = o.value === select.value;
        const row = box.createEl('button', { cls: `tvj-sheet-item tvj-sheet-choice${on ? ' is-on' : ''}`, attr: { role: 'option', 'aria-selected': String(on), type: 'button' } });
        if (tiles) choiceMark(row, o.value, o.text);
        row.createSpan({ cls: 'tvj-sheet-text', text: o.text });
        if (!grid) row.createSpan({ cls: 'tvj-sheet-check', text: on ? '✓' : '' });
        row.disabled = o.disabled;
        row.addEventListener('click', () => {
          close();
          if (o.value === select.value) return;
          select.value = o.value;
          select.dispatchEvent(new Event('input', { bubbles: true }));
          select.dispatchEvent(new Event('change', { bubbles: true }));
        });
      }
    }, { title: title.trim(), width: grid ? 300 : tiles ? 480 : 260, cls: grid ? 'is-grid' : tiles ? 'is-tiles' : '' });
  });
}

/** Dresses every dropdown in the journal as it appears, in screens, dialogs and the settings. */
function watchSelects(plugin) {
  if (typeof MutationObserver === 'undefined' || typeof document === 'undefined' || !document.body) return;
  const dress = (root) => {
    const list = root.tagName === 'SELECT' ? [root] : root.querySelectorAll ? root.querySelectorAll('select:not([data-tvj-dressed])') : [];
    for (const s of list) if (!s.dataset.tvjDressed && s.closest(SHEET_SCOPE)) dressSelect(s);
  };
  // dressed in the observer's own turn, before the screen is painted, so a bare dropdown never shows for a frame. A
  // redraw adds thousands of nodes one by one: past a few, one look over the page costs less than one per node.
  const observer = new MutationObserver((records) => {
    const added = [];
    for (const r of records) for (const n of r.addedNodes) if (n.nodeType === 1 && added.push(n) > 24) { dress(document.body); return; }
    for (const n of added) if (n.isConnected) dress(n);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  plugin.register(() => observer.disconnect());
  dress(document.body);
}
