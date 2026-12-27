/// <reference types="vite/client" />

import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, GithubAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const env = import.meta.env;
const firebaseConfig = {
  apiKey: env?.VITE_FIREBASE_API_KEY,
  authDomain: env?.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env?.VITE_FIREBASE_PROJECT_ID,
  appId: env?.VITE_FIREBASE_APP_ID,
  firestoreDatabaseId: env?.VITE_FIREBASE_DATABASE_ID,
};
const { apiKey, authDomain, projectId, appId } = firebaseConfig;
const app = apiKey && authDomain && projectId && appId
  ? initializeApp({ apiKey, authDomain, projectId, appId })
  : null;

export const auth = app ? getAuth(app) : null;
export const db = !app ? null : firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

export const googleProvider = new GoogleAuthProvider();
export const githubProvider = new GithubAuthProvider();
