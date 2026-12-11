import { useState, useRef, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { FaSearch, FaLink, FaTimes } from 'react-icons/fa';
import { extractAlbumId, fetchAlbumFromSpotify, searchAlbums } from '../services/spotify';
import { addAlbum } from '../services/firestore';
import GenreSelect from './GenreSelect';
import { guessGenre } from '../services/genres';
import type { Album, SpotifyAlbumData, SpotifySearchResult } from '../types';

interface AddAlbumModalProps {
  isOpen: boolean;
  onClose: () => void;
  uid: string;
  genres: string[];
  albums: Album[];
  initialValue?: string;
  defaultWishlist?: boolean;
}

function isSpotifyLink(value: string): boolean {
  return value.includes('spotify.com/album') || value.includes('spotify:album:');
}

export default function AddAlbumModal({ isOpen, onClose, uid, genres, albums, initialValue, defaultWishlist }: AddAlbumModalProps) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [searching, setSearching] = useState(false);
  const [preview, setPreview] = useState<SpotifyAlbumData | null>(null);
  const [results, setResults] = useState<SpotifySearchResult[]>([]);
  const [selectedGenre, setSelectedGenre] = useState<string>('Autre');
  const [wishlist, setWishlist] = useState(!!defaultWishlist);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const owned = new Set(albums.map((a) => a.spotifyId));

  // Même artiste déjà en collection → même genre ; sinon tags MusicBrainz.
  const resolveGenre = async (data: SpotifyAlbumData) => {
    const known = albums.find((a) => a.artist === data.artist && a.genre !== 'Autre');
    setSelectedGenre(known ? known.genre : (await guessGenre(data.artist, data.name)) ?? 'Autre');
  };

  const resetState = useCallback(() => {
    setInput('');
    setPreview(null);
    setResults([]);
    setSelectedGenre('Autre');
    setLoading(false);
    setSearching(false);
  }, []);

  // Prefill (Share Target) / default list when opened
  useEffect(() => {
    if (!isOpen) return;
    setWishlist(!!defaultWishlist);
    if (initialValue) {
      setInput(initialValue);
      void handleLinkFetch(initialValue);
    }
  }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Cleanup debounce on unmount
  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, []);

  const handleLinkFetch = async (value: string) => {
    const albumId = extractAlbumId(value);
    if (!albumId) return;
    setLoading(true);
    setResults([]);
    try {
      const data = await fetchAlbumFromSpotify(albumId);
      setPreview(data);
      void resolveGenre(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erreur inconnue');
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (query: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (query.trim().length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await searchAlbums(query);
        setResults(res);
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 400);
  };

  const handleInputChange = (value: string) => {
    setInput(value);
    setPreview(null);
    if (isSpotifyLink(value)) {
      handleLinkFetch(value);
    } else {
      handleSearch(value);
    }
  };

  const handleSelectResult = async (result: SpotifySearchResult) => {
    setResults([]);
    setLoading(true);
    try {
      const data = await fetchAlbumFromSpotify(result.spotifyId);
      setPreview(data);
      setInput(result.name);
      void resolveGenre(data);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erreur inconnue');
    } finally {
      setLoading(false);
    }
  };

  const handleAdd = async (keepOpen = false) => {
    if (!preview) return;
    setLoading(true);
    try {
      await addAlbum(uid, {
        spotifyId: preview.spotifyId,
        name: preview.name,
        artist: preview.artist,
        coverUrl: preview.coverUrl,
        spotifyUrl: preview.spotifyUrl,
        genre: selectedGenre,
        ...(preview.releaseYear && { releaseYear: preview.releaseYear }),
        rating: null,
        addedAt: new Date().toISOString(),
        ...(wishlist && { wishlist: true }),
      });
      toast.success(`"${preview.name}" ajouté !`);
      resetState();
      if (keepOpen) inputRef.current?.focus();
      else onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erreur lors de l'ajout");
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    resetState();
    onClose();
  };

  if (!isOpen) return null;

  const linkMode = isSpotifyLink(input);

  return (
    <dialog className="modal modal-open modal-middle">
      <div className="modal-box bg-base-200 border border-white/5 p-5">
        <h3 className="font-semibold text-lg">Ajouter un album</h3>
        <p className="text-xs text-base-content/40 mb-4">Cherche un titre ou un artiste, ou colle un lien Spotify.</p>

        {/* Smart input */}
        <div className="relative">
          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-base-content/30">
            {linkMode ? <FaLink className="text-sm" /> : <FaSearch className="text-sm" />}
          </div>
          <input
            type="text"
            placeholder="Rechercher un album..."
            className="w-full pl-10 pr-11 h-12 rounded-xl bg-base-300 border border-white/5 placeholder:text-base-content/30 focus:outline-none focus:border-brand/60 transition-colors"
            value={input}
            onChange={(e) => handleInputChange(e.target.value)}
            ref={inputRef}
            autoFocus
            disabled={loading}
          />
          {searching ? (
            <div className="absolute right-3 top-1/2 -translate-y-1/2">
              <span className="loading loading-spinner loading-xs text-brand"></span>
            </div>
          ) : input && !loading && (
            <button
              aria-label="Effacer"
              className="absolute right-0 top-0 w-12 h-12 flex items-center justify-center text-base-content/40 active:text-base-content"
              onClick={() => { resetState(); inputRef.current?.focus(); }}
            >
              <FaTimes className="text-sm" />
            </button>
          )}
        </div>

        {/* Search results dropdown */}
        {results.length > 0 && !preview && (
          <div className="mt-2 max-h-60 overflow-y-auto rounded-xl bg-base-300 border border-white/5 divide-y divide-white/5">
            {results.map((r) => (
              <button
                key={r.spotifyId}
                className="w-full flex items-center gap-3 px-3 py-2 min-h-14 active:bg-white/5 transition-colors text-left"
                onClick={() => handleSelectResult(r)}
              >
                <img src={r.coverUrl} alt={r.name} className="w-11 h-11 rounded-md flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{r.name}</p>
                  <p className="text-xs text-base-content/40 truncate">{r.artist} · {r.releaseDate?.slice(0, 4)}</p>
                </div>
                {owned.has(r.spotifyId) && <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand/15 text-brand shrink-0">Déjà ajouté</span>}
              </button>
            ))}
          </div>
        )}

        {!searching && !preview && !loading && !linkMode && input.trim().length >= 2 && results.length === 0 && (
          <p className="mt-4 text-center text-sm text-base-content/40">Aucun résultat</p>
        )}

        {/* Loading */}
        {loading && (
          <div className="flex justify-center py-8">
            <span className="loading loading-spinner loading-md text-brand"></span>
          </div>
        )}

        {/* Preview */}
        {preview && !loading && (
          <div className="mt-4 flex gap-4 items-center p-3 rounded-xl bg-base-300 border border-white/5">
            <img src={preview.coverUrl} alt={preview.name} className="w-24 h-24 rounded-lg shadow-lg flex-shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="font-semibold truncate">{preview.name}</p>
              <p className="text-xs text-base-content/50 truncate">{preview.artist}{preview.releaseYear ? ` · ${preview.releaseYear}` : ''}</p>
              <GenreSelect className="mt-2 w-full" value={selectedGenre} genres={genres} onChange={setSelectedGenre} />
            </div>
          </div>
        )}

        {preview && owned.has(preview.spotifyId) && (
          <p className="mt-2 text-xs text-brand">Cet album est déjà dans ta bibliothèque.</p>
        )}

        <label className="flex items-center gap-2 mt-4 text-sm text-base-content/60 min-h-11">
          <input type="checkbox" className="checkbox checkbox-sm checkbox-success" checked={wishlist} onChange={(e) => setWishlist(e.target.checked)} />
          À écouter plus tard
        </label>

        {/* Actions */}
        <button
          className="w-full h-11 rounded-xl text-sm font-semibold bg-brand text-black active:bg-brand-dark transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
          onClick={() => handleAdd()}
          disabled={!preview || loading}
        >
          Ajouter
        </button>
        <div className="flex gap-2 mt-2">
          <button className="px-4 h-11 rounded-xl text-sm text-base-content/50 active:text-base-content transition-colors" onClick={handleClose}>
            Annuler
          </button>
          <button
            className="flex-1 h-11 rounded-xl text-sm border border-white/10 text-base-content/80 active:bg-white/5 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
            onClick={() => handleAdd(true)}
            disabled={!preview || loading}
          >
            Ajouter et continuer
          </button>
        </div>
      </div>
      <form method="dialog" className="modal-backdrop bg-black/60 backdrop-blur-sm">
        <button onClick={handleClose}>close</button>
      </form>
    </dialog>
  );
}
