import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
const optionalConfig = {
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};
const app = Object.values(config).every(Boolean)
  ? initializeApp({ ...config, ...optionalConfig })
  : null;

export const auth = app ? getAuth(app) : null;

if (app && optionalConfig.measurementId && typeof window !== 'undefined') {
  void import('firebase/analytics')
    .then(async ({ getAnalytics, isSupported }) => {
      if (await isSupported()) getAnalytics(app);
    })
    .catch(() => {});
}

export async function workspace(user, change) {
  const response = await fetch('/api/workspace', {
    method: change ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + await user.getIdToken(), ...(change && {'Content-Type':'application/json'}) },
    body: change ? JSON.stringify(change) : undefined,
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}
