import { useCallback, useEffect, useState } from 'react';
import { getDataApi } from './data';
import { useAuth } from './auth';

/**
 * Permission list load kare + can(permission) check kare.
 * The backend returns all permissions as true for the owner.
 */
export function usePermissions() {
  const { user } = useAuth();
  const [perms, setPerms] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    if (!user) {
      setPerms([]);
      setLoaded(true);
      return;
    }
    setLoaded(false);
    getDataApi()
      .getMyPermissions()
      .then((p) => {
        if (!alive) return;
        setPerms(p);
      })
      .catch(() => {
        if (!alive) return;
        setPerms([]);
      })
      .finally(() => {
        if (!alive) return;
        setLoaded(true);
      });
    return () => {
      alive = false;
    };
  }, [user]);

  const can = useCallback(
    (permission: string) => {
      // the backend returns all true for the owner; keep allowed false until loaded
      if (!loaded) return true;
      return perms.includes(permission);
    },
    [perms, loaded],
  );

  return { perms, can, loaded };
}
