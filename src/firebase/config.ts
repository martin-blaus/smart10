import { initializeApp } from "firebase/app";
import { getAuth, connectAuthEmulator } from "firebase/auth";
import { getFirestore, connectFirestoreEmulator } from "firebase/firestore";
import { getDatabase, connectDatabaseEmulator } from "firebase/database";

// These values are public and safe to commit to version control.
// Martin should paste his actual Firebase web app config here once created in the console.
const firebaseConfig = {
  apiKey: "AIzaSyAUefsjexrTewYE7peb7aFTJf-D5_nSC5M",
  authDomain: "smart10-cb385.firebaseapp.com",
  databaseURL: "https://smart10-cb385-default-rtdb.firebaseio.com",
  projectId: "smart10-cb385",
  storageBucket: "smart10-cb385.firebasestorage.app",
  messagingSenderId: "427007375730",
  appId: "1:427007375730:web:dd2bbb86aa9667872685eb"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const rtdb = getDatabase(app);

// `npm run dev` talks to the local emulators (npm run emulators) so development
// never touches live data. Opt into production with VITE_USE_PROD_FIREBASE=true.
if (import.meta.env.DEV && import.meta.env.VITE_USE_PROD_FIREBASE !== "true") {
  // Same host as the page, so a phone on the LAN reaches the emulators too.
  const host = window.location.hostname;
  connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true });
  connectFirestoreEmulator(db, host, 8080);
  connectDatabaseEmulator(rtdb, host, 9000);
}
