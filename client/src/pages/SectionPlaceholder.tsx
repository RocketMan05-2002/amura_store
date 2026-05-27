// Temporary landing for sections whose screens haven't been built yet. Keeps
// the shell and routing intact so navigation works while we build each screen.
import styles from './SectionPlaceholder.module.css';

export function SectionPlaceholder({ title, description }: { title: string; description?: string }) {
    return (
        <div className={styles.page}>
            <p className={styles.eyebrow}>Amura Store</p>
            <h1 className={styles.title}>{title}</h1>
            <p className={styles.note}>{description || 'This screen is coming next.'}</p>
        </div>
    );
}
