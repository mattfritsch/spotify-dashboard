import { useEffect, useState } from 'react';
import {
  signInWithPopup,
  signOut as firebaseSignOut,
  onAuthStateChanged,
} from 'firebase/auth';
import type { User } from 'firebase/auth';
import { terminate, clearIndexedDbPersistence } from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import { clearSpotifyAuth } from '../services/spotifyAuth';

// Dev sans clé Firebase : faux utilisateur pour voir l'UI avec les albums mock
const MOCK_USER = import.meta.env.DEV && !import.meta.env.VITE_FIREBASE_API_KEY
  ? ({ uid: 'mock', displayName: 'Démo', photoURL: '' } as User)
  : null;

export function useAuth() {
  const [user, setUser] = useState<User | null>(MOCK_USER);
  const [loading, setLoading] = useState(!MOCK_USER);

  useEffect(() => {
    if (MOCK_USER) return;
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const signIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      console.error('Sign-in error:', err);
    }
  };

  const signOut = async () => {
    try {
      clearSpotifyAuth();
      await firebaseSignOut(auth);
      // Don't leave this user's data in the offline cache (shared devices)
      await terminate(db);
      await clearIndexedDbPersistence(db);
      location.reload();
    } catch (err) {
      console.error('Sign-out error:', err);
    }
  };

  return { user, loading, signIn, signOut };
}

