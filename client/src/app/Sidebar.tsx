import { NavLink } from 'react-router-dom';
import { PanelLeft } from 'lucide-react';
import { navItems } from './navigation';
import styles from './Sidebar.module.css';

export function Sidebar() {
    return (
        <aside className={styles.sidebar}>
            <div className={styles.brand}>
                <span className={styles.brandMark}>AMURA</span>
            </div>

            <div className={styles.toggleRow}>
                <button type="button" className={styles.toggle} aria-label="Toggle sidebar">
                    <PanelLeft size={18} strokeWidth={1.75} />
                </button>
            </div>

            <nav className={styles.nav}>
                {navItems.map(({ key, label, path, icon: Icon }) => (
                    <NavLink
                        key={key}
                        to={path}
                        end={path === '/'}
                        className={({ isActive }) => (isActive ? `${styles.item} ${styles.itemActive}` : styles.item)}
                    >
                        <Icon className={styles.itemIcon} size={19} strokeWidth={1.75} />
                        <span>{label}</span>
                    </NavLink>
                ))}
            </nav>
        </aside>
    );
}
