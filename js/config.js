// Platform + achievement-site metadata. Data files reference these by id.

export const PLATFORMS = {
  steam:       { label: 'Steam',       system: 'PC',                   type: 'pc',       color: '#66c0f4', achSite: 'steam' },
  gog:         { label: 'GOG',         system: 'PC',                   type: 'pc',       color: '#c86bff', achSite: 'gog' },
  ps5:         { label: 'PS5',         system: 'PlayStation 5',        type: 'console',  color: '#3d7bff', achSite: 'psn' },
  ps4:         { label: 'PS4',         system: 'PlayStation 4',        type: 'console',  color: '#2f5fd0', achSite: 'psn' },
  ps3:         { label: 'PS3',         system: 'PlayStation 3',        type: 'console',  color: '#c9c9c9', achSite: 'psn' },
  ps2:         { label: 'PS2',         system: 'PlayStation 2',        type: 'retro',    color: '#7b8cff', achSite: null },
  ps1:         { label: 'PS1',         system: 'PlayStation',          type: 'retro',    color: '#ff5d73', achSite: null },
  psp:         { label: 'PSP',         system: 'PlayStation Portable', type: 'retro',    color: '#ff9edb', achSite: null },
  xbox:        { label: 'Xbox',        system: 'Original Xbox',        type: 'retro',    color: '#7ed957', achSite: null },
  rpcs3:       { label: 'RPCS3',       system: 'PS3 emulator',         type: 'emulator', color: '#ffd23f', achSite: 'retroachievements' },
  pcsx2:       { label: 'PCSX2',       system: 'PS2 emulator',         type: 'emulator', color: '#5aa2ff', achSite: 'retroachievements' },
  ppsspp:      { label: 'PPSSPP',      system: 'PSP emulator',         type: 'emulator', color: '#f7a8ff', achSite: 'retroachievements' },
  duckstation: { label: 'DuckStation', system: 'PS1 emulator',         type: 'emulator', color: '#ff8a2a', achSite: 'retroachievements' },
  dolphin:     { label: 'Dolphin',     system: 'GameCube / Wii emulator', type: 'emulator', color: '#3ee8d8', achSite: 'retroachievements' },
};
export const PLATFORM_ORDER = Object.keys(PLATFORMS);

export const ACH_SITES = {
  steam:             { label: 'Steam',            unit: 'achievements', color: '#66c0f4' },
  psn:               { label: 'PSN Trophies',     unit: 'trophies',     color: '#3d7bff' },
  retroachievements: { label: 'RetroAchievements', unit: 'achievements', color: '#ffb000' },
  gog:               { label: 'GOG',              unit: 'achievements', color: '#c86bff' },
};
export const ACH_SITE_ORDER = Object.keys(ACH_SITES);

// done = counts as "beaten" for ordering / totals
export const STATUS = {
  'platinum':  { label: 'PLATINUM',  done: true,  cls: 'st-100' },
  'beaten':    { label: 'BEATEN',    done: true,  cls: 'st-beaten' },
  'completed': { label: 'COMPLETED', done: true,  cls: 'st-completed' },
  '100%':      { label: '100%',      done: true,  cls: 'st-100' },
  'playing':   { label: 'PLAYING',   done: false, cls: 'st-playing' },
  'unfinished':{ label: 'UNFINISHED', done: false, cls: 'st-dropped' },
  'played':    { label: 'PLAYED',    done: false, cls: 'st-playing' },
  'dropped':   { label: 'DROPPED',   done: false, cls: 'st-dropped' },
};

export const PRIORITY = {
  high: { label: 'HIGH', rank: 0, cls: 'pr-high' },
  med:  { label: 'MED',  rank: 1, cls: 'pr-med' },
  low:  { label: 'LOW',  rank: 2, cls: 'pr-low' },
};

export const NAV = [
  { id: 'wrapped',      label: 'WRAPPED' },
  { id: 'platforms',    label: 'PLAYED GAMES', dropdown: true },
  { id: 'achievements', label: 'ACHIEVEMENTS' },
  { id: 'backlog',      label: 'BACKLOG' },
  { id: 'reviews',      label: 'REVIEWS' },
  { id: 'stats',        label: 'STATS' },
];

export const steamThumb = (appId) =>
  `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${appId}/header.jpg`;

// Daniel's rating system (score out of 10 -> tier)
export const TIERS = [
  { id: 'S',  min: 9.5, label: 'Masterpiece' },
  { id: 'A+', min: 9.0, label: 'Amazing' },
  { id: 'A',  min: 8.0, label: 'Good' },
  { id: 'B+', min: 7.5, label: 'Above average' },
  { id: 'B',  min: 7.0, label: 'Average / mid' },
  { id: 'C+', min: 6.5, label: 'Below average' },
  { id: 'C',  min: 6.0, label: 'Sucks but playable' },
  { id: 'F',  min: 0,   label: 'Horrible' },
];
export const tierOf = (score) => (score == null ? null : TIERS.find((t) => score >= t.min));

// Title keywords used to group games into series on the Stats page
export const FRANCHISES = [
  ['Assassin\'s Creed', /assassin'?s creed/i], ['Call of Duty', /call of duty/i], ['God of War', /god of war/i],
  ['Final Fantasy', /final fantasy|crisis core/i], ['Crash Bandicoot', /crash (bandicoot|team)/i], ['Halo', /halo/i],
  ['LittleBigPlanet', /little ?big ?planet|sackboy/i], ['Spyro', /spyro/i], ['Uncharted', /uncharted/i], ['Jak', /jak|daxter/i],
  ['BioShock', /bioshock/i], ['Dishonored', /dishonou?red/i], ['Spider-Man', /spider-?man/i], ['FIFA', /fifa/i],
  ['WWE SmackDown', /smackdown/i], ['Far Cry', /far cry/i], ['Tomb Raider', /tomb raider/i], ['Portal', /^portal/i],
  ['Tom Clancy', /tom clanc|splinter cell|rainbow six|ghost recon/i], ['Rayman', /rayman/i], ['inFAMOUS', /infamous/i],
  ['Batman: Arkham', /arkham/i], ['Horizon', /horizon/i], ['Red Dead', /red dead/i],
];
