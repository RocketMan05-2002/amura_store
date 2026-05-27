import { Fragment, type ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import styles from './DataTable.module.css';

export interface Column<T> {
    key: string;
    header: string;
    render: (row: T) => ReactNode;
}

interface DataTableProps<T> {
    columns: Column<T>[];
    rows: T[];
    getRowKey: (row: T) => string;
    /** grid-template-columns for the data columns (chevron column is appended when onRowClick is set). */
    template: string;
    onRowClick?: (row: T) => void;
    loading?: boolean;
    error?: string | null;
    emptyText?: string;
}

export function DataTable<T>({
    columns,
    rows,
    getRowKey,
    template,
    onRowClick,
    loading,
    error,
    emptyText = 'Nothing here yet.',
}: DataTableProps<T>) {
    const gridTemplate = onRowClick ? `${template} 48px` : template;

    return (
        <div className={styles.card}>
            <div className={`${styles.row} ${styles.headRow}`} style={{ gridTemplateColumns: gridTemplate }}>
                {columns.map((c) => (
                    <span key={c.key} className={styles.headCell}>
                        {c.header}
                    </span>
                ))}
                {onRowClick && <span />}
            </div>

            {loading ? (
                <div className={styles.state}>Loading…</div>
            ) : error ? (
                <div className={styles.state}>{error}</div>
            ) : rows.length === 0 ? (
                <div className={styles.state}>{emptyText}</div>
            ) : (
                rows.map((row) => {
                    const clickable = Boolean(onRowClick);
                    return (
                        <div
                            key={getRowKey(row)}
                            className={`${styles.row} ${styles.bodyRow} ${clickable ? styles.clickable : ''}`}
                            style={{ gridTemplateColumns: gridTemplate }}
                            onClick={onRowClick ? () => onRowClick(row) : undefined}
                            role={clickable ? 'button' : undefined}
                            tabIndex={clickable ? 0 : undefined}
                            onKeyDown={clickable ? (e) => e.key === 'Enter' && onRowClick?.(row) : undefined}
                        >
                            {columns.map((c) => (
                                <Fragment key={c.key}>{c.render(row)}</Fragment>
                            ))}
                            {onRowClick && (
                                <span className={styles.chevron}>
                                    <ChevronRight size={18} />
                                </span>
                            )}
                        </div>
                    );
                })
            )}
        </div>
    );
}

export const tableStyles = styles;
