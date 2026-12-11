# Dette connue et idées

## Sécurité
- `VITE_SPOTIFY_CLIENT_SECRET` est encore embarqué dans le bundle (flux client-credentials, utilisé tant que l'utilisateur n'a pas connecté son compte Spotify). Pour le retirer : supprimer le repli client-credentials dans `services/spotify.ts` (chacun devra alors connecter Spotify ; en mode développement Spotify limite à 25 comptes autorisés) ou passer par une Firebase Function (forfait Blaze). Puis régénérer le secret.
- Connexion Spotify PKCE : déclarer l'URL de redirection (`<origine>/`, ex. `http://127.0.0.1:5173/` et l'URL de prod) dans le dashboard Spotify.

## À faire
- Last.fm : branché mais non testé en réel (pas de clé pendant le développement) ; vérifier les résultats Trap/Drill sur quelques artistes.
- Spotify : importer aussi les écoutes récentes et top artistes (l'import des albums enregistrés existe ; les genres importés sont « Autre »).
- Annulation de suppression : si on quitte l'app dans les 5 s, la suppression n'a pas lieu.
- Notifications push (FCM + backend) quand un ami ajoute un album.
- Extraits 30 s : Spotify ne renvoie plus `preview_url` pour beaucoup de titres, prévoir une autre source.
- Genres : le pays d'origine (MusicBrainz) départage Rap FR (FR, BE, CH, LU, MC ou tag « french ») et Rap US (le reste). Trap et Drill ne sont attribués automatiquement que si `VITE_LASTFM_API_KEY` est définie (tag Last.fm ≥ 60/100 ; seuil `STYLE_MIN` dans `services/genres.ts`). Un artiste absent de MusicBrainz reste « Hip-Hop ». iTunes limite à ~20 requêtes/min et MusicBrainz à ~1/s (≈3 s par artiste en lot).
- Tests : couverture minimale (`npm test`), aucun test de composant.
