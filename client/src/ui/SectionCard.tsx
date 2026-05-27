import type { ReactNode } from 'react';
import { Trash2 } from 'lucide-react';
import styles from './SectionCard.module.css';

interface SectionCardProps {
    title: string;
    count?: number;
    icon?: ReactNode;
    action?: ReactNode;
    children?: ReactNode;
    /** Render children as a muted note (no body padding box). */
    note?: boolean;
}

export function SectionCard({ title, count, icon, action, children, note }: SectionCardProps) {
    return (
        <section className={styles.card}>
            <div className={styles.head}>
                <div className={styles.titleWrap}>
                    {icon}
                    <span className={styles.title}>{title}</span>
                    {count != null && <span className={styles.count}>({count})</span>}
                </div>
                {action}
            </div>
            {note ? <div className={styles.note}>{children}</div> : <div className={styles.body}>{children}</div>}
        </section>
    );
}

interface SectionActionProps {
    icon?: ReactNode;
    children: ReactNode;
    onClick?: () => void;
    disabled?: boolean;
}

export function SectionAction({ icon, children, onClick, disabled }: SectionActionProps) {
    return (
        <button type="button" className={styles.action} onClick={onClick} disabled={disabled}>
            {icon}
            {children}
        </button>
    );
}

export function DetailRow({ label, value }: { label: string; value?: ReactNode }) {
    const isEmpty = value === undefined || value === null || value === '';
    return (
        <div className={styles.detailRow}>
            <span className={styles.detailLabel}>{label}</span>
            <span className={`${styles.detailValue} ${isEmpty ? styles.detailValueMuted : ''}`}>
                {isEmpty ? '—' : value}
            </span>
        </div>
    );
}

interface LinkedRowProps {
    title: string;
    id?: string;
    onDelete?: () => void;
}

export function LinkedRow({ title, id, onDelete }: LinkedRowProps) {
    return (
        <div className={styles.linkedRow}>
            <div className={styles.linkedMain}>
                <div className={styles.linkedTitle}>{title}</div>
                {id && <div className={styles.linkedId}>{id}</div>}
            </div>
            {onDelete && (
                <button type="button" className={styles.linkedDelete} aria-label="Remove" onClick={onDelete}>
                    <Trash2 size={16} />
                </button>
            )}
        </div>
    );
}
