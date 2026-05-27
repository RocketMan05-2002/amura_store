// Loads the back-office self-profile once and shares it with the shell (header
// avatar/name) and the dashboard (tenant card). Also seeds session tenantId/
// userId for subsequent API calls (handled inside fetchUserMe).
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ApiError, fetchUserMe, type UserProfile } from '@/api';

interface UserContextValue {
    profile: UserProfile | null;
    loading: boolean;
    error: string | null;
    reload: () => void;
}

const UserContext = createContext<UserContextValue | undefined>(undefined);

export function UserProvider({ children }: { children: ReactNode }) {
    const [profile, setProfile] = useState<UserProfile | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [nonce, setNonce] = useState(0);

    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        setError(null);
        fetchUserMe()
            .then((p) => {
                if (!cancelled) setProfile(p);
            })
            .catch((e: unknown) => {
                if (cancelled) return;
                const msg = e instanceof ApiError ? e.message : 'Failed to load profile';
                setError(msg);
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [nonce]);

    return (
        <UserContext.Provider value={{ profile, loading, error, reload: () => setNonce((n) => n + 1) }}>
            {children}
        </UserContext.Provider>
    );
}

export function useUser(): UserContextValue {
    const ctx = useContext(UserContext);
    if (!ctx) throw new Error('useUser must be used within <UserProvider>');
    return ctx;
}
