import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from '@/hooks/useAuth';

/** Kept on this phone only: health details never go to the cloud. */
type Medical = { on: boolean; notes: string };
type MedicalValue = Medical & { save: (m: Medical) => Promise<void> };

const EMPTY: Medical = { on: false, notes: '' };
const MedicalContext = createContext<MedicalValue | null>(null);

export function MedicalProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const uid = session?.user.id;
  const [medical, setMedical] = useState(EMPTY);

  useEffect(() => {
    setMedical(EMPTY);
    if (!uid) return;
    let alive = true;
    AsyncStorage.getItem(`sentrics.medical.${uid}`)
      .then((raw) => {
        if (alive && raw) setMedical({ ...EMPTY, ...JSON.parse(raw) });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [uid]);

  const save = useCallback(
    async (m: Medical) => {
      if (!uid) return;
      setMedical(m);
      await AsyncStorage.setItem(`sentrics.medical.${uid}`, JSON.stringify(m));
    },
    [uid],
  );

  const value = useMemo(() => ({ ...medical, save }), [medical, save]);
  return <MedicalContext.Provider value={value}>{children}</MedicalContext.Provider>;
}

export function useMedical() {
  const ctx = useContext(MedicalContext);
  if (!ctx) throw new Error('useMedical must be used inside MedicalProvider');
  return ctx;
}
