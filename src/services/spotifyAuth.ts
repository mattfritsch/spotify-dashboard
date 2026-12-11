import type { Album } from '../types';

// Connexion Spotify « Authorization Code + PKCE » : aucun secret côté navigateur.
// Le redirect URI (origine de l'app + "/") doit être déclaré dans le dashboard Spotify.
const CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID;
const REDIRECT = `${location.origin}/`;
const KEY = 'sp_auth';
const VERIFIER = 'sp_verifier';

interface Stored { access: string; refresh: string; expires: number }

const read = (): Stored | null => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; }
};
export const isSpotifyConnected = () => !!read();
export const clearSpotifyAuth = () => localStorage.removeItem(KEY);

const b64url = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export async function startSpotifyLogin() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)).buffer);
  sessionStorage.setItem(VERIFIER, verifier);
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const params = new URLSearchParams({
    response_type: 'code', client_id: CLIENT_ID, scope: 'user-library-read', redirect_uri: REDIRECT,
    code_challenge_method: 'S256', code_challenge: challenge,
  });
  location.href = `https://accounts.spotify.com/authorize?${params}`;
}

async function token(body: Record<string, string>): Promise<Stored> {
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, ...body }),
  });
  if (!r.ok) throw new Error('Connexion Spotify refusée');
  const d = await r.json();
  const s = { access: d.access_token, refresh: d.refresh_token ?? read()?.refresh ?? '', expires: Date.now() + d.expires_in * 1000 - 60000 };
  localStorage.setItem(KEY, JSON.stringify(s));
  return s;
}

/** À appeler au chargement : termine la connexion si l'URL contient ?code=… (retour de Spotify). */
export async function completeSpotifyLogin(): Promise<'connected' | 'error' | null> {
  const p = new URLSearchParams(location.search);
  const code = p.get('code');
  const verifier = sessionStorage.getItem(VERIFIER);
  if (!code || !verifier) return null;
  history.replaceState(history.state, '', location.pathname);
  sessionStorage.removeItem(VERIFIER);
  try {
    await token({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT, code_verifier: verifier });
    return 'connected';
  } catch {
    return 'error';
  }
}

/** Jeton utilisateur valide (rafraîchi si besoin), ou null si non connecté. */
export async function getUserToken(): Promise<string | null> {
  const s = read();
  if (!s) return null;
  if (Date.now() < s.expires) return s.access;
  try {
    return (await token({ grant_type: 'refresh_token', refresh_token: s.refresh })).access;
  } catch {
    clearSpotifyAuth();
    return null;
  }
}

/** Albums enregistrés dans la bibliothèque Spotify (jusqu'à 1000). Le genre n'est pas fourni par Spotify. */
export async function fetchSavedAlbums(): Promise<Omit<Album, 'id'>[]> {
  const access = await getUserToken();
  if (!access) throw new Error('Spotify non connecté');
  const out: Omit<Album, 'id'>[] = [];
  let next: string | null = 'https://api.spotify.com/v1/me/albums?limit=50';
  for (let page = 0; next && page < 20; page++) {
    const r: Response = await fetch(next, { headers: { Authorization: `Bearer ${access}` } });
    if (!r.ok) throw new Error('Import Spotify impossible');
    const d = await r.json();
    for (const { added_at, album: a } of d.items as { added_at: string; album: any }[]) { // eslint-disable-line @typescript-eslint/no-explicit-any
      out.push({
        spotifyId: a.id,
        name: a.name,
        artist: a.artists.map((x: { name: string }) => x.name).join(', '),
        coverUrl: a.images?.[0]?.url ?? '',
        spotifyUrl: a.external_urls?.spotify ?? `https://open.spotify.com/album/${a.id}`,
        genre: 'Autre',
        rating: null,
        addedAt: added_at,
        ...(parseInt(a.release_date) && { releaseYear: parseInt(a.release_date) }),
      });
    }
    next = d.next;
  }
  return out;
}
