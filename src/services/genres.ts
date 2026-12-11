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
  [/dance[- ]?pop|electropop|synth[- ]?pop|indie pop|k-?pop/, 'Pop'],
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

/** Tags MusicBrainz : on additionne les votes par genre ; à égalité, la règle la plus spécifique (la plus haute de la liste) l'emporte. */
export function pickGenre(tags: Tag[]): Genre {
  const score = new Map<Genre, number>();
  for (const t of tags) {
    const g = t.count > 0 ? genreOf(t.name) : null;
    if (g) score.set(g, (score.get(g) ?? 0) + t.count);
  }
  const rank = (g: Genre) => RULES.findIndex(([, x]) => x === g);
  return [...score.entries()].sort((x, y) => y[1] - x[1] || rank(x[0]) - rank(y[0]))[0]?.[0] ?? 'Autre';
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
const mbLimit = limiter(1500);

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

interface MbArtist { country: string | null; tags: Tag[] }
const mbArtists = new Map<string, MbArtist | null>();

/** Artiste MusicBrainz dont le nom (ou un alias) correspond exactement : pays d'origine + tags. Évite les homonymes. */
async function mbArtist(name: string): Promise<MbArtist | null> {
  const key = clean(name);
  if (mbArtists.has(key)) return mbArtists.get(key)!;
  const url = `https://musicbrainz.org/ws/2/artist/?query=${encodeURIComponent(`artist:"${name.replace(/["\\]/g, ' ')}"`)}&limit=5&fmt=json`;
  const r = await mbLimit(async () => {
    let res = await fetch(url);
    for (const wait of [4000, 8000]) {
      if (res.status !== 503 && res.status !== 429) break;
      await sleep(wait); // limite de débit : nouvelles tentatives espacées
      res = await fetch(url);
    }
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  });
  type Raw = { score: number; name: string; country?: string; aliases?: { name: string }[]; tags?: Tag[] };
  const hit = ((r.artists ?? []) as Raw[]).find((x) => x.score >= 90 && [x.name, ...(x.aliases ?? []).map((al) => al.name)].some((n) => clean(n) === key));
  const out = hit ? { country: hit.country ?? null, tags: hit.tags ?? [] } : null;
  mbArtists.set(key, out);
  return out;
}

const RAP = new Set<Genre>(['Hip-Hop', 'Trap', 'Drill', 'Rap FR', 'Rap US']);
const FRANCOPHONE = new Set(['FR', 'BE', 'CH', 'LU', 'MC']);

/** Rap : Rap FR si l'artiste vient d'un pays francophone (ou porte un tag « french »), sinon Rap US. */
export function rapOrigin(a: MbArtist): Genre {
  return FRANCOPHONE.has(a.country ?? '') || a.tags.some((t) => /french|rap fr|francophone|rap qu/.test(norm(t.name))) ? 'Rap FR' : 'Rap US';
}

async function mbReleaseGroup(artist: string, album: string): Promise<Genre | null> {
  const q = (s: string) => `"${s.replace(/["\\]/g, ' ')}"`;
  const url = `https://musicbrainz.org/ws/2/release-group/?query=${encodeURIComponent(`releasegroup:${q(album)} AND artist:${q(artist)}`)}&limit=1&fmt=json`;
  const tags = await mbLimit(async () => {
    const r = await fetch(url);
    if (!r.ok) throw new Error(String(r.status));
    return ((await r.json())['release-groups']?.[0]?.tags ?? []) as Tag[];
  });
  const g = pickGenre(tags);
  return g === 'Autre' ? null : g;
}

const cache = new Map<string, Genre>(); // par artiste : cohérence + moins de requêtes

/** Nom comparable : sans accents, sans « (Deluxe) », « - Single », ponctuation. */
const clean = (s: string) =>
  norm(s).replace(/\(.*?\)|\[.*?\]/g, '').replace(/\s+-\s+(single|ep)\s*$/, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Devine le genre d'un album (null si introuvable ou service indisponible).
 *  Ordre : tags MusicBrainz de l'artiste (nom exact, donc pas d'homonyme) → iTunes (album) → iTunes (artiste) → tags MusicBrainz de l'album.
 *  Un rap est ensuite départagé FR / US par le pays d'origine de l'artiste. */
export async function guessGenre(artist: string, album: string): Promise<Genre | null> {
  const main = artist.split(',')[0].trim();
  const a = clean(main);
  const hit = cache.get(a);
  if (hit) return hit;

  let genre: Genre | null = null;
  const attempt = async (fn: () => Promise<Genre | null>) => {
    if (genre) return;
    try {
      genre = await fn();
    } catch {
      // service indisponible : on passe à la source suivante
    }
  };
  await attempt(async () => {
    const g = pickGenre((await mbArtist(main))?.tags ?? []);
    return g === 'Autre' ? null : g;
  });
  const target = clean(album);
  await attempt(async () => {
    const byAlbum = (await itunes(`${main} ${album}`, 10)).filter((r) => {
      const n = clean(r.collectionName);
      const art = clean(r.artistName);
      return art === a && n.length > 2 && (n === target || n.startsWith(target) || target.startsWith(n));
    });
    return voteGenre(byAlbum.map((r) => r.primaryGenreName));
  });
  await attempt(async () => voteGenre((await itunes(main, 50)).filter((r) => clean(r.artistName) === a).map((r) => r.primaryGenreName), true));
  await attempt(() => mbReleaseGroup(main, album));

  if (genre && RAP.has(genre)) {
    try {
      const mb = await mbArtist(main);
      if (mb) genre = rapOrigin(mb);
      else genre = 'Hip-Hop'; // origine inconnue : on ne devine pas
    } catch {
      genre = 'Hip-Hop';
    }
  }
  if (genre) cache.set(a, genre);
  return genre;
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
