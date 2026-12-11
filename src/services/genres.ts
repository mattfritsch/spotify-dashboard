import { GENRES } from '../types';

type Genre = (typeof GENRES)[number];
export interface Tag { name: string; count: number }

// Spotify ne renvoie plus `genres` : on lit les tags communautaires de MusicBrainz (gratuit, sans clé, CORS ouvert).
// Les règles sont testées dans l'ordre : les plus spécifiques d'abord.
const RULES: [RegExp, Genre][] = [
  [/(french|fran[cç]ais).*(rap|hip)|rap fran/, 'Rap FR'],
  [/drill/, 'Drill'],
  [/trap/, 'Trap'],
  [/hip[- ]?hop|\brap\b/, 'Hip-Hop'],
  [/afro/, 'Afrobeats'],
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
  [/indie/, 'Indie'],
  [/alternative/, 'Alternative'],
  [/house/, 'House'],
  [/electro|techno|edm|trance|dubstep|synth|dance/, 'Electro'],
  [/classical|classique|orchestral/, 'Classique'],
  [/rock/, 'Rock'],
  [/pop/, 'Pop'],
];

/** Genre de l'app pour la liste de tags (le plus voté qui correspond), sinon « Autre ». */
export function pickGenre(tags: Tag[]): Genre {
  for (const t of [...tags].sort((a, b) => b.count - a.count)) {
    const name = t.name.toLowerCase();
    const hit = RULES.find(([re]) => re.test(name));
    if (hit) return hit[1];
  }
  return 'Autre';
}

// MusicBrainz limite à ~1 requête/s : on espace les appels.
let last = Promise.resolve();
function mb(path: string): Promise<{ tags?: Tag[] }[]> {
  const run = last.then(async () => {
    const r = await fetch(`https://musicbrainz.org/ws/2/${path}&limit=1&fmt=json`);
    if (!r.ok) throw new Error(String(r.status));
    const d = await r.json();
    return (d['release-groups'] ?? d.artists ?? []) as { tags?: Tag[] }[];
  });
  last = run.then(() => new Promise<void>((res) => setTimeout(res, 1100)), () => new Promise<void>((res) => setTimeout(res, 1100)));
  return run;
}

const q = (s: string) => `"${s.replace(/["\\]/g, ' ')}"`;
const cache = new Map<string, Genre>();

/** Devine le genre d'un album : tags de l'album, sinon tags de l'artiste. */
export async function guessGenre(artist: string, album: string): Promise<Genre> {
  const main = artist.split(',')[0].trim();
  const key = `${main}|${album}`.toLowerCase();
  const hit = cache.get(key);
  if (hit) return hit;
  let genre: Genre = 'Autre';
  try {
    const [rg] = await mb(`release-group/?query=${encodeURIComponent(`releasegroup:${q(album)} AND artist:${q(main)}`)}`);
    genre = pickGenre(rg?.tags ?? []);
    if (genre === 'Autre') {
      const [ar] = await mb(`artist/?query=${encodeURIComponent(`artist:${q(main)}`)}`);
      genre = pickGenre(ar?.tags ?? []);
    }
  } catch {
    // réseau / limite de débit : on laisse « Autre », l'utilisateur choisit
  }
  cache.set(key, genre);
  return genre;
}
