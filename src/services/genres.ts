import { GENRES } from '../types';

type Genre = (typeof GENRES)[number];
export interface Tag { name: string; count: number }

// Spotify ne renvoie plus `genres`. Sources, dans l'ordre : iTunes (un genre par album, sans clé),
// puis les tags MusicBrainz. Les règles sont testées dans l'ordre : les plus spécifiques d'abord.
const RULES: [RegExp, Genre][] = [
  [/(french|francais).*(rap|hip)|rap fran/, 'Rap FR'],
  [/drill/, 'Drill'],
  [/trap/, 'Trap'],
  [/hip[- ]?hop|\brap\b/, 'Hip-Hop'],
  [/afro|amapiano/, 'Afrobeats'],
  [/k-?pop/, 'K-Pop'],
  [/latin|reggaeton|salsa|bachata/, 'Latin'],
  [/reggae|dancehall|\bska\b/, 'Reggae'],
  [/r&b|rnb|r&amp;b/, 'R&B'],
  [/soul/, 'Soul'],
  [/funk/, 'Funk'],
  [/jazz/, 'Jazz'],
  [/blues/, 'Blues'],
  [/country/, 'Country'],
  [/folk/, 'Folk'],
  [/metal/, 'Metal'],
  [/punk/, 'Punk'],
  [/indie|independant/, 'Indie'],
  [/alternative/, 'Alternative'],
  [/\bhouse\b/, 'House'],
  [/electro|techno|edm|trance|dubstep|synth|dance/, 'Electro'],
  [/classi/, 'Classique'],
  [/rock/, 'Rock'],
  [/pop|variete fran|chanson/, 'Pop'],
];

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Genre de l'app pour un nom de genre/tag externe (« Hip-hop/Rap », « Électronique »…), ou null. */
export function genreOf(tag: string): Genre | null {
  const n = norm(tag);
  return RULES.find(([re]) => re.test(n))?.[1] ?? null;
}

/** Tags MusicBrainz : le tag le plus voté qui correspond, sinon « Autre ». */
export function pickGenre(tags: Tag[]): Genre {
  for (const t of [...tags].sort((a, b) => b.count - a.count)) {
    const g = genreOf(t.name);
    if (g) return g;
  }
  return 'Autre';
}

/** Genre majoritaire parmi des noms de genres iTunes (ceux qu'on ne sait pas classer sont ignorés), ou null.
 *  `strict` : exige au moins 2 voix et une avance nette (évite de trancher sur 1 contre 1 quand des homonymes polluent la recherche). */
export function voteGenre(names: string[], strict = false): Genre | null {
  const score = new Map<Genre, number>();
  for (const n of names) {
    const g = genreOf(n);
    if (g) score.set(g, (score.get(g) ?? 0) + 1);
  }
  const [top, second] = [...score.entries()].sort((a, b) => b[1] - a[1]);
  if (!top || (strict && (top[1] < 2 || (second && second[1] === top[1])))) return null;
  return top[0];
}

// --- Réseau : chaque API a sa limite de débit (iTunes ~20/min, MusicBrainz 1/s) ---

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function limiter(gap: number) {
  let last: Promise<unknown> = Promise.resolve();
  return <T>(fn: () => Promise<T>): Promise<T> => {
    const run = last.then(fn);
    last = run.then(() => sleep(gap), () => sleep(gap));
    return run;
  };
}
const itunesLimit = limiter(3000);
const mbLimit = limiter(1100);

interface ItunesAlbum { artistName: string; collectionName: string; primaryGenreName: string }

function itunes(term: string, limit: number): Promise<ItunesAlbum[]> {
  return itunesLimit(async () => {
    const url = `https://itunes.apple.com/search?${new URLSearchParams({ term, entity: 'album', limit: String(limit), country: 'fr' })}`;
    let r = await fetch(url);
    if (r.status === 403 || r.status === 429) {
      await sleep(20000); // limite de débit atteinte : une seule nouvelle tentative
      r = await fetch(url);
    }
    if (!r.ok) throw new Error(String(r.status));
    return (await r.json()).results as ItunesAlbum[];
  });
}

async function musicBrainz(artist: string, album: string): Promise<Genre | null> {
  const q = (s: string) => `"${s.replace(/["\\]/g, ' ')}"`;
  const get = (path: string) => mbLimit(async () => {
    const r = await fetch(`https://musicbrainz.org/ws/2/${path}&limit=1&fmt=json`);
    if (!r.ok) throw new Error(String(r.status));
    const d = await r.json();
    return ((d['release-groups'] ?? d.artists ?? [])[0]?.tags ?? []) as Tag[];
  });
  for (const path of [
    `release-group/?query=${encodeURIComponent(`releasegroup:${q(album)} AND artist:${q(artist)}`)}`,
    `artist/?query=${encodeURIComponent(`artist:${q(artist)}`)}`,
  ]) {
    const g = pickGenre(await get(path));
    if (g !== 'Autre') return g;
  }
  return null;
}

/** Nom comparable : sans accents, sans « (Deluxe) », « - Single », ponctuation. */
const clean = (s: string) =>
  norm(s).replace(/\(.*?\)|\[.*?\]/g, '').replace(/\s+-\s+(single|ep)\s*$/, '').replace(/[^a-z0-9]+/g, ' ').trim();

const cache = new Map<string, Genre>(); // par artiste : cohérence + moins de requêtes

/** Devine le genre d'un album (null si introuvable ou service indisponible). */
export async function guessGenre(artist: string, album: string): Promise<Genre | null> {
  const main = artist.split(',')[0].trim();
  const a = clean(main);
  const hit = cache.get(a);
  if (hit) return hit;
  const remember = (g: Genre | null) => {
    if (g) cache.set(a, g);
    return g;
  };
  try {
    // 1. l'album lui-même (toutes éditions confondues)
    const target = clean(album);
    const byAlbum = (await itunes(`${main} ${album}`, 10)).filter((r) => {
      const n = clean(r.collectionName);
      const art = clean(r.artistName);
      return (art.includes(a) || a.includes(art)) && n.length > 2 && (n === target || n.startsWith(target) || target.startsWith(n));
    });
    const g1 = voteGenre(byAlbum.map((r) => r.primaryGenreName));
    if (g1) return remember(g1);
    // 2. le genre dominant de l'artiste
    const byArtist = (await itunes(main, 50)).filter((r) => clean(r.artistName) === a);
    const g2 = voteGenre(byArtist.map((r) => r.primaryGenreName), true);
    if (g2) return remember(g2);
  } catch {
    // iTunes indisponible : on tente MusicBrainz
  }
  try {
    return remember(await musicBrainz(main, album));
  } catch {
    return null;
  }
}

/** Genres de plusieurs albums : une recherche par artiste, appliquée à tous ses albums. Les albums sans résultat sont absents. */
export async function guessGenres(
  albums: { id: string; artist: string; name: string }[],
  onProgress?: (done: number, total: number) => void,
): Promise<Map<string, Genre>> {
  const byArtist = new Map<string, typeof albums>();
  for (const al of albums) {
    const k = clean(al.artist.split(',')[0]);
    byArtist.set(k, [...(byArtist.get(k) ?? []), al]);
  }
  const out = new Map<string, Genre>();
  let done = 0;
  for (const group of byArtist.values()) {
    const g = await guessGenre(group[0].artist, group[0].name);
    if (g) group.forEach((al) => out.set(al.id, g));
    done += group.length;
    onProgress?.(done, albums.length);
  }
  return out;
}
