import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  browserPopupRedirectResolver, GoogleAuthProvider, inMemoryPersistence, initializeAuth, signInWithPopup, signOut,
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';

const app = initializeApp({
  apiKey: 'AIzaSyB33vHDNuEgbfWhWm4qYbmf_xaZl0D_e6U',
  authDomain: 'vision-space-241ce.firebaseapp.com',
  projectId: 'vision-space-241ce',
  appId: '1:988115156191:web:a41e7aa3b4a41888d0bd6a',
});
const auth = initializeAuth(app, {
  persistence: inMemoryPersistence,
  popupRedirectResolver: browserPopupRedirectResolver,
});

export async function getGoogleIdToken() {
  const { user } = await signInWithPopup(auth, new GoogleAuthProvider());
  try {
    return await user.getIdToken();
  } finally {
    await signOut(auth);
  }
}

