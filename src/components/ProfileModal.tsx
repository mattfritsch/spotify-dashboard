import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { FaUser, FaHeart } from 'react-icons/fa';
import AlbumCover from './AlbumCover';
import { exportJSON, exportCSV, parseImport } from '../lib/backup';
import { isSpotifyConnected, startSpotifyLogin, clearSpotifyAuth, fetchSavedAlbums } from '../services/spotifyAuth';
import { guessGenres } from '../services/genres';
import { GENRES } from '../types';
import type { UserProfile, Album, AlbumFields } from '../types';

interface ProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  profile: UserProfile | null;
  albums: Album[];
  onSave: (data: Partial<UserProfile>) => Promise<void>;
  onSignOut: () => void;
  onImport: (albums: Omit<Album, 'id'>[]) => Promise<number>;
  onBatchUpdate: (ids: string[], fields: AlbumFields) => Promise<void>;
}

export default function ProfileModal({ isOpen, onClose, profile, albums, onSave, onSignOut, onImport, onBatchUpdate }: ProfileModalProps) {
  const [name, setName] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [favoriteAlbumId, setFavoriteAlbumId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [spotifyOn, setSpotifyOn] = useState(isSpotifyConnected);
  const [importing, setImporting] = useState(false);
  const [genreBusy, setGenreBusy] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);

  /** onlyMissing : seulement « Autre », « Hip-Hop » (à départager FR/US) et les genres hors liste ; sinon tout est recalculé. */
  const updateGenres = async (onlyMissing: boolean) => {
    const list = albums.filter((a) => !onlyMissing || a.genre === 'Autre' || a.genre === 'Hip-Hop' || !(GENRES as readonly string[]).includes(a.genre));
    setConfirmAll(false);
    if (!list.length) {
      toast('Tous tes albums ont déjà un genre');
      return;
    }
    setGenreBusy(true);
    const id = toast.loading(`Genres… 0/${list.length}`);
    try {
      const found = await guessGenres(list, (d, t) => toast.loading(`Genres… ${d}/${t}`, { id }));
      const byGenre = new Map<string, string[]>();
      for (const a of list) {
        const g = found.get(a.id);
        if (g && g !== a.genre) byGenre.set(g, [...(byGenre.get(g) ?? []), a.id]);
      }
      for (const [g, ids] of byGenre) await onBatchUpdate(ids, { genre: g });
      const changed = [...byGenre.values()].reduce((n, ids) => n + ids.length, 0);
      const missing = list.length - found.size;
      toast.success(`${changed} genre${changed > 1 ? 's' : ''} mis à jour${missing ? ` · ${missing} introuvable${missing > 1 ? 's' : ''}` : ''}`, { id });
    } catch {
      toast.error('Mise à jour impossible', { id });
    } finally {
      setGenreBusy(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setName(profile?.displayName || '');
      setPhotoURL(profile?.photoURL || '');
      setFavoriteAlbumId(profile?.favoriteAlbumId ?? null);
    }
  }, [isOpen, profile]);

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error('Le nom ne peut pas être vide');
      return;
    }
    setSaving(true);
    try {
      await onSave({ displayName: name.trim(), photoURL: photoURL.trim(), favoriteAlbumId });
      toast.success('Profil mis à jour !');
      onClose();
    } catch {
      toast.error('Erreur lors de la sauvegarde');
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen) return null;

  const favAlbum = albums.find((a) => a.id === favoriteAlbumId);

  return (
    <dialog className="modal modal-open modal-bottom sm:modal-middle">
      <div className="modal-box bg-base-200 border border-white/5 p-4 sm:p-5 safe-bottom">
        <h3 className="font-semibold text-base mb-4 sm:mb-5">Modifier le profil</h3>

        {/* Avatar preview */}
        <div className="flex justify-center mb-5">
          <div className="w-20 h-20 rounded-full overflow-hidden ring-2 ring-white/10 bg-base-300 flex items-center justify-center">
            {photoURL.trim() ? (
              <img src={photoURL.trim()} alt="Avatar" className="w-full h-full object-cover" />
            ) : (
              <FaUser className="text-2xl text-base-content/20" />
            )}
          </div>
        </div>

        {/* Photo URL */}
        <label className="text-xs text-base-content/40 mb-1 block">URL de la photo</label>
        <input
          type="url"
          placeholder="https://exemple.com/photo.jpg"
          className="w-full px-4 py-3 rounded-xl bg-base-300 border border-white/5 text-sm placeholder:text-base-content/30 focus:outline-none focus:border-brand/50 transition-colors mb-4"
          value={photoURL}
          onChange={(e) => setPhotoURL(e.target.value)}
        />

        {/* Name */}
        <label className="text-xs text-base-content/40 mb-1 block">Nom d'affichage</label>
        <input
          type="text"
          placeholder="Ton prénom..."
          className="w-full px-4 py-3 rounded-xl bg-base-300 border border-white/5 text-sm placeholder:text-base-content/30 focus:outline-none focus:border-brand/50 transition-colors mb-4"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={30}
        />

        {/* Favorite album */}
        <label className="text-xs text-base-content/40 mb-1 block flex items-center gap-1">
          <FaHeart className="text-error text-[10px]" /> Album préféré
        </label>
        {albums.length > 0 ? (
          <select
            className="w-full px-4 py-3 rounded-xl bg-base-300 border border-white/5 text-sm focus:outline-none focus:border-brand/50 transition-colors"
            value={favoriteAlbumId || ''}
            onChange={(e) => setFavoriteAlbumId(e.target.value || null)}
          >
            <option value="">Aucun</option>
            {albums.map((a) => (
              <option key={a.id} value={a.id}>{a.name} — {a.artist}</option>
            ))}
          </select>
        ) : (
          <p className="text-xs text-base-content/30 mb-2">Ajoute des albums d'abord</p>
        )}

        {/* Fav preview */}
        {favAlbum && (
          <div className="mt-3 flex items-center gap-2 p-2 rounded-lg bg-base-300/50 border border-white/5">
            <AlbumCover src={favAlbum.coverUrl} alt={favAlbum.name} size="sm" />
            <div className="min-w-0">
              <p className="text-xs font-medium truncate">{favAlbum.name}</p>
              <p className="text-[10px] text-base-content/40 truncate">{favAlbum.artist}</p>
            </div>
          </div>
        )}

        {/* Backup */}
        <p className="text-xs text-base-content/40 mt-5 mb-2">Sauvegarde</p>
        <div className="flex gap-2">
          <button className="flex-1 min-h-11 rounded-xl bg-base-300 text-xs" onClick={() => exportJSON(albums)}>Export JSON</button>
          <button className="flex-1 min-h-11 rounded-xl bg-base-300 text-xs" onClick={() => exportCSV(albums)}>Export CSV</button>
          <label className="flex-1 min-h-11 rounded-xl bg-base-300 text-xs flex items-center justify-center cursor-pointer">
            Importer
            <input
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  const added = await onImport(parseImport(await file.text()));
                  toast.success(`${added} album${added > 1 ? 's' : ''} importé${added > 1 ? 's' : ''}`);
                } catch {
                  toast.error('Import impossible : fichier invalide');
                }
              }}
            />
          </label>
        </div>

        {/* Genres */}
        <p className="text-xs text-base-content/40 mt-5 mb-2">Genres</p>
        <div className="flex gap-2">
          <button className="flex-1 min-h-11 rounded-xl bg-base-300 text-xs disabled:opacity-50" disabled={genreBusy} onClick={() => updateGenres(true)}>
            Compléter les manquants
          </button>
          <button
            className={`flex-1 min-h-11 rounded-xl text-xs disabled:opacity-50 ${confirmAll ? 'bg-error/20 text-error' : 'bg-base-300'}`}
            disabled={genreBusy}
            onClick={() => (confirmAll ? updateGenres(false) : setConfirmAll(true))}
          >
            {confirmAll ? 'Écraser tout ?' : 'Tout recalculer'}
          </button>
        </div>
        <p className="text-[11px] text-base-content/30 mt-1.5">Source : iTunes, puis MusicBrainz. Compte environ 3 s par artiste.</p>

        {/* Spotify */}
        <p className="text-xs text-base-content/40 mt-5 mb-2">Compte Spotify</p>
        {spotifyOn ? (
          <div className="flex gap-2">
            <button
              className="flex-1 min-h-11 rounded-xl bg-base-300 text-xs disabled:opacity-50"
              disabled={importing}
              onClick={async () => {
                setImporting(true);
                try {
                  const added = await onImport(await fetchSavedAlbums());
                  toast.success(`${added} album${added > 1 ? 's' : ''} importé${added > 1 ? 's' : ''} de Spotify`);
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Import impossible');
                } finally {
                  setImporting(false);
                }
              }}
            >
              {importing ? 'Import…' : 'Importer mes albums enregistrés'}
            </button>
            <button className="px-4 min-h-11 rounded-xl bg-base-300 text-xs text-base-content/50" onClick={() => { clearSpotifyAuth(); setSpotifyOn(false); }}>
              Déconnecter
            </button>
          </div>
        ) : (
          <button className="w-full min-h-11 rounded-xl bg-base-300 text-xs" onClick={() => void startSpotifyLogin()}>
            Connecter Spotify
          </button>
        )}

        <div className="flex gap-2 mt-5 justify-end">
          <button className="mr-auto px-4 min-h-11 rounded-lg text-sm text-error/80" onClick={() => { onClose(); onSignOut(); }}>
            Déconnexion
          </button>
          <button className="px-4 py-2 rounded-lg text-sm text-base-content/50 hover:text-base-content transition-colors" onClick={onClose}>
            Annuler
          </button>
          <button
            className="px-5 py-2 rounded-lg text-sm font-medium bg-brand text-black hover:bg-brand-dark transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            onClick={handleSave}
            disabled={saving}
          >
            {saving ? 'Sauvegarde...' : 'Enregistrer'}
          </button>
        </div>
      </div>
      <form method="dialog" className="modal-backdrop bg-black/60 backdrop-blur-sm">
        <button onClick={onClose}>close</button>
      </form>
    </dialog>
  );
}

