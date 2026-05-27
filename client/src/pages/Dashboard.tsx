import { Link } from 'react-router-dom';
import { useUser } from '@/app/UserContext';
import { dashboardCards } from '@/app/navigation';
import styles from './Dashboard.module.css';

export function Dashboard() {
    const { profile } = useUser();

    const welcomeName = (profile?.displayName ?? '').toUpperCase();
    const tenantName = profile?.tenantName ?? '';
    const service = profile?.service ?? '';
    const tenantId = profile?.tenantId ?? '';

    return (
        <div className={styles.page}>
            <p className={styles.welcome}>{welcomeName ? `Welcome, ${profile?.displayName}` : 'Welcome'}</p>
            <h1 className={styles.title}>Amura Store</h1>
            <p className={styles.subtitle}>
                Manage campaigns, coupons, regions, warehouses, offerings, and the catalog of physical &amp; digital
                products that power Amura's storefront.
            </p>

            <section className={styles.tenantCard} aria-label="Tenant">
                <div className={styles.tenantCell}>
                    <span className={styles.tenantLabel}>Tenant</span>
                    <span className={styles.tenantValue}>{tenantName}</span>
                </div>
                <div className={`${styles.tenantCell} ${styles.tenantCellCenter}`}>
                    <span className={styles.tenantLabel}>Service</span>
                    <span className={styles.tenantValue}>{service}</span>
                </div>
                <div className={`${styles.tenantCell} ${styles.tenantCellEnd}`}>
                    <span className={styles.tenantLabel}>Tenant ID</span>
                    <span className={styles.tenantValue}>{tenantId}</span>
                </div>
            </section>

            <div className={styles.grid}>
                {dashboardCards.map(({ key, label, path, cardDescription }) => (
                    <Link key={key} to={path} className={styles.card}>
                        <span className={styles.cardTitle}>{label}</span>
                        {cardDescription && <span className={styles.cardDescription}>{cardDescription}</span>}
                    </Link>
                ))}
            </div>
        </div>
    );
}
