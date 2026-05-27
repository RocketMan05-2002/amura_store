import { useUser } from './UserContext';
import styles from './Topbar.module.css';

export function Topbar() {
    const { profile, loading } = useUser();

    return (
        <header className={styles.topbar}>
            <div className={styles.user}>
                {loading && !profile ? (
                    <div className={styles.userText}>
                        <span className={styles.skeletonName} />
                        <span className={styles.skeletonRole} />
                    </div>
                ) : (
                    <div className={styles.userText}>
                        <span className={styles.userName}>{profile?.displayName}</span>
                        <span className={styles.userRole}>{profile?.role}</span>
                    </div>
                )}
                <div className={styles.avatar} aria-hidden>
                    {profile?.initials ?? ''}
                </div>
            </div>
        </header>
    );
}
