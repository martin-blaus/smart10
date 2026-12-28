import { useEffect, useState } from "react";
import { signInAnonymously, onAuthStateChanged, User } from "firebase/auth";
import { auth } from "../firebase/config";

let signingIn: Promise<User> | null = null;

// The current player, signing them in first if needed. Calls made meanwhile
// share one sign-in: a second would give the player another identity.
export function signedInUser(): Promise<User> {
  signingIn ??= auth
    .authStateReady()
    .then(async () => auth.currentUser ?? (await signInAnonymously(auth)).user)
    .finally(() => {
      signingIn = null;
    });
  return signingIn;
}

export function useAuth() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
        setLoading(false);
      } else {
        try {
          await signedInUser();
        } catch (error) {
          console.error("Firebase Anonymous Auth Error:", error);
          setLoading(false);
        }
      }
    });

    return unsubscribe;
  }, []);

  return {
    user,
    uid: user?.uid ?? null,
    loading,
  };
}
