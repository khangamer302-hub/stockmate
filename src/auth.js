import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};
export const auth = Object.values(config).every(Boolean) ? getAuth(initializeApp(config)) : null;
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
