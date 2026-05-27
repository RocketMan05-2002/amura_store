import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { ApiError, offeringApi, type OfferingDropdownItem } from '@/api';
import { useUser } from '@/app/UserContext';
import { Button } from '@/ui/Button';
import { PageHeader } from '@/ui/PageHeader';
import { SearchBar } from '@/ui/SearchBar';
import { DataTable, type Column, tableStyles } from '@/ui/DataTable';
import styles from './OfferingsPage.module.css';

// An offering IS a room-config card; the list is sourced from /storeV1/offerings/list.
// It carries no active flag, so the ACTIVE column is always an em-dash here.
const TEMPLATE = 'minmax(200px, 1.4fr) minmax(240px, 2fr) 90px minmax(200px, 1.4fr)';

export function OfferingsPage() {
    const { profile } = useUser();
    const navigate = useNavigate();
    const [offerings, setOfferings] = useState<OfferingDropdownItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState('');

    const load = useCallback(async (prefix?: string) => {
        setLoading(true);
        setError(null);
        try {
            const res = await offeringApi.listOfferings(prefix ? { offeringNamePrefix: prefix } : {});
            setOfferings(res.items ?? []);
        } catch (e) {
            setError(e instanceof ApiError ? e.message : 'Failed to load offerings');
            setOfferings([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const search0 = () => load(search.trim() || undefined);

    const columns: Column<OfferingDropdownItem>[] = [
        { key: 'name', header: 'Name', render: (o) => <span className={tableStyles.cell}>{o.offeringName}</span> },
        {
            key: 'description',
            header: 'Description',
            render: (o) => <span className={styles.descCell}>{o.description?.trim() ? o.description : '—'}</span>,
        },
        { key: 'active', header: 'Active', render: () => <span className={styles.muted}>—</span> },
        { key: 'id', header: 'ID', render: (o) => <span className={styles.idCell}>{o.offeringId}</span> },
    ];

    return (
        <div className={styles.page}>
            <PageHeader
                title="Offerings"
                subtitle={
                    <>
                        Manage offerings for <strong>{profile?.tenantId ?? '—'}</strong>
                    </>
                }
                actions={
                    <Button variant="icon" aria-label="Refresh" onClick={search0}>
                        <RefreshCw size={18} />
                    </Button>
                }
            />

            <SearchBar value={search} onChange={setSearch} onSearch={search0} />

            <DataTable
                columns={columns}
                rows={offerings}
                getRowKey={(o) => o.offeringId}
                template={TEMPLATE}
                onRowClick={(o) => navigate(`/offerings/${o.offeringId}`)}
                loading={loading}
                error={error}
                emptyText="No offerings found."
            />
        </div>
    );
}
