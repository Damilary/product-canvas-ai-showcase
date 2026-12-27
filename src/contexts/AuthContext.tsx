import React, { createContext, useContext, useEffect, useState } from 'react';
import { User, onAuthStateChanged, signInWithPopup } from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db, googleProvider, githubProvider } from '../lib/firebase';

interface AuthContextType {
  user: User | null;
  userData: any | null;
  loading: boolean;
  isAuthenticating: boolean;
  authConfigured: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithGithub: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [userData, setUserData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthenticating, setIsAuthenticating] = useState(false);

  useEffect(() => {
    if (!auth || !db) {
      setLoading(false);
      return;
    }
    const firestore = db;
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          // Fetch or create user data in Firestore
          const userRef = doc(firestore, 'users', firebaseUser.uid);
          const userSnap = await getDoc(userRef);

          if (!userSnap.exists()) {
            const newUser = {
              uid: firebaseUser.uid,
              email: firebaseUser.email,
              displayName: firebaseUser.displayName,
              photoURL: firebaseUser.photoURL,
              subscriptionTier: 'free',
              tokens: 10, // Initial free tokens
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            await setDoc(userRef, newUser);
            setUserData(newUser);
          } else {
            setUserData(userSnap.data());
          }
        } catch (error) {
          console.error('Error fetching or creating user profile in Firestore:', error);
          setUserData({
            uid: firebaseUser.uid,
            email: firebaseUser.email,
            displayName: firebaseUser.displayName,
            photoURL: firebaseUser.photoURL,
            subscriptionTier: 'free',
            tokens: 10,
          });
        }
      } else {
        setUserData(null);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const signInWithGoogle = async () => {
    if (!auth || isAuthenticating) return;
    setIsAuthenticating(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error: any) {
      if (error?.code === 'auth/popup-closed-by-user') {
        console.log('Sign-in popup closed by user.');
      } else if (error?.code === 'auth/cancelled-popup-request') {
        console.log('Sign-in popup request cancelled.');
      } else {
        console.error('Error signing in with Google:', error);
      }
    } finally {
      setIsAuthenticating(false);
    }
  };

  const signInWithGithub = async () => {
    if (!auth || isAuthenticating) return;
    setIsAuthenticating(true);
    try {
      await signInWithPopup(auth, githubProvider);
    } catch (error: any) {
      if (error?.code === 'auth/popup-closed-by-user') {
        console.log('Sign-in popup closed by user.');
      } else if (error?.code === 'auth/cancelled-popup-request') {
        console.log('Sign-in popup request cancelled.');
      } else {
        console.error('Error signing in with Github:', error);
      }
    } finally {
      setIsAuthenticating(false);
    }
  };

  const signOut = async () => {
    try {
      if (!auth) return;
      await auth.signOut();
      setUser(null);
      setUserData(null);
    } catch (error) {
      console.error('Error signing out', error);
    }
  };

  return (
    <AuthContext.Provider value={{ user, userData, loading, isAuthenticating, authConfigured: !!auth, signInWithGoogle, signInWithGithub, signOut }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
