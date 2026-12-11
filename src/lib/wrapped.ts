import type { Album } from '../types';

/** Résumé d'une année : albums ajoutés, genre dominant, note moyenne, coup de cœur. */
export function yearSummary(albums: Album[], year: number) {
  const list = albums.filter((a) => !a.wishlist && a.addedAt.startsWith(String(year)));
  if (list.length === 0) return null;
  const byGenre: Record<string, number> = {};
  list.forEach((a) => (byGenre[a.genre] = (byGenre[a.genre] || 0) + 1));
  const topGenre = Object.entries(byGenre).sort((a, b) => b[1] - a[1])[0][0];
  const rated = list.filter((a) => a.rating);
  const avg = rated.length ? rated.reduce((s, a) => s + a.rating!, 0) / rated.length : null;
  const best = rated.reduce<Album | null>((b, a) => (!b || a.rating! > b.rating! ? a : b), null);
  return { year, count: list.length, topGenre, avg, best };
}

export function summaryText(s: NonNullable<ReturnType<typeof yearSummary>>) {
  return [
    `Mon année ${s.year} en musique 🎧`,
    `${s.count} album${s.count > 1 ? 's' : ''} ajouté${s.count > 1 ? 's' : ''} · genre n°1 : ${s.topGenre}`,
    s.best && `Coup de cœur : ${s.best.name} — ${s.best.artist} (${'★'.repeat(s.best.rating!)})`,
  ].filter(Boolean).join('\n');
}
