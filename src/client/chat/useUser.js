import { useCallback, useEffect, useState } from "react";
import { getUser, onAuthChange } from "../admin/backend.js";

/** The logged-in guest account (or null), kept up to date across the page */
export default function useUser() {
  const [user, setUser] = useState(undefined); // undefined = still checking
  const refresh = useCallback(() => {
    getUser().then(setUser).catch(() => setUser(null));
  }, []);
  useEffect(() => {
    refresh();
    return onAuthChange(refresh);
  }, [refresh]);
  return { user, loading: user === undefined, refresh };
}
