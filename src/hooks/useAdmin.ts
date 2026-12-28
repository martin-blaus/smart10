import { useEffect, useState } from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "../firebase/config";

// Who is looking at the review screen. The database rules are what protect the
// cards; this only decides what to show. `isAdmin` is null while checking.
export function useAdmin() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [access, setAccess] = useState<{ uid: string; ok: boolean } | null>(null);

  // Players are signed in anonymously, which doesn't count here.
  useEffect(() => onAuthStateChanged(auth, (u) => setUser(u && !u.isAnonymous ? u : null)), []);

  const uid = user?.uid;
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      doc(db, "admins", uid),
      (snap) => setAccess({ uid, ok: snap.exists() }),
      () => setAccess({ uid, ok: false }),
    );
  }, [uid]);

  return {
    user,
    isAdmin: access && access.uid === uid ? access.ok : null,
    signIn: () => signInWithPopup(auth, new GoogleAuthProvider()),
    signOut: () => signOut(auth),
  };
}
