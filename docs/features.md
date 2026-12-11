# Fonctionnalités

| Fonctionnalité | Où |
|---|---|
| Ajout par recherche ou lien Spotify, « Ajouter et continuer », badge « Déjà ajouté », case « À écouter plus tard » | `AddAlbumModal`, `services/spotify.ts` |
| Genre automatique (même artiste en collection, sinon tags MusicBrainz de l'artiste puis iTunes ; rap départagé FR/US par le pays d'origine ; Spotify ne fournit plus `genres`) + bouton « Compléter / Tout recalculer » dans le profil | `services/genres.ts`, `ProfileModal` |
| Suppression avec annulation 5 s (masquée tout de suite, supprimée après le délai) | `deleteWithUndo` dans `App.tsx`, `hideAlbums` dans `useAlbums` |
| Connexion Spotify (PKCE) + import des albums enregistrés | `services/spotifyAuth.ts`, `ProfileModal` |
| « Mon année » partageable | `StatsView`, `lib/wrapped.ts` |
| Grille de pochettes, appui long = mode sélection | `AlbumGrid`, `AlbumCard` |
| Détail : note, favori, genre, listes, note perso, titres, extraits 30 s, partage, suppression | `AlbumDetailModal` |
| Recherche, tri (récents/attente, note, artiste, titre, sortie) | `App.tsx` (`filteredAlbums`) |
| Filtre par genre, renommage d'un genre | `GenreFilter`, `renameGenre` dans `App.tsx` |
| Listes thématiques (`album.lists`), filtre `# liste` | `AlbumDetailModal`, `BatchDialog`, `App.tsx` |
| « Surprends-moi » (album aléatoire de la liste affichée) | `surprise()` dans `App.tsx` |
| Actions en lot : genre, liste, déplacer, supprimer | `SelectionBar`, `BatchDialog` |
| Onglet « À écouter » + rappel après 14 jours | `App.tsx` (`staleAlbum`, `STALE_DAYS`) |
| Année de sortie, stat par décennie, complétion en arrière-plan | `StatsView`, effet `backfilled` dans `App.tsx` |
| Stats (genres, notes, par année) | `StatsView` |
| Export JSON/CSV, import JSON (sans doublons `spotifyId`+liste) | `lib/backup.ts`, `ProfileModal` |
| Suivre, fil d'activité, profil public | `FollowingPanel`, `PublicProfileView` |
| Compatibilité (50 % albums communs, 50 % goûts) + albums en commun | `lib/compat.ts`, `PublicProfileView` |
| J'aime et commentaires sur l'album d'un ami (suppression de ses propres commentaires) | `FriendAlbumSheet`, `services/firestore.ts` |
| Barre d'onglets mobile (Albums, Stats, +, Suivis, Profil) | `BottomNav` |
