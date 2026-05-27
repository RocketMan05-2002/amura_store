import { useCallback, useEffect, useState } from 'react';
import { Plus, RefreshCw, Star } from 'lucide-react';
import { ApiError, storeApi, type StoreRow } from '@/api';
import { useUser } from '@/app/UserContext';
import { Button } from '@/ui/Button';
import { Badge } from '@/ui/Badge';
import { PageHeader } from '@/ui/PageHeader';
import { SearchBar } from '@/ui/SearchBar';
import { DataTable, type Column, tableStyles } from '@/ui/DataTable';
import { StoreFormModal } from './StoreFormModal';
import styles from './StoresPage.module.css';

const TEMPLATE = 'minmax(220px, 1.6fr) minmax(160px, 1fr) minmax(220px, 1.6fr)';

export function StoresPage() {
    const { profile } = useUser();
    const [stores, setStores] = useState<StoreRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState('');
    const [editing, setEditing] = useState<StoreRow | null>(null);
    const [creating, setCreating] = useState(false);

    const load = useCallback(async (namePrefix?: string) => {
        setLoading(true);
        setError(null);
        try {
            const res = await storeApi.list(namePrefix ? { namePrefix } : {});
            setStores(res.items ?? []);
        } catch (e) {
            setError(e instanceof ApiError ? e.message : 'Failed to load stores');
            setStores([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load();
    }, [load]);

    const search0 = () => load(search.trim() || undefined);

    function onSaved() {
        setCreating(false);
        setEditing(null);
        void search0();
    }

    const columns: Column<StoreRow>[] = [
        {
            key: 'name',
            header: 'Name',
            render: (s) => (
                <span className={styles.nameCell}>
                    {s.name}
                    {s.isDefault && (
                        <Badge tone="green">
                            <Star size={11} fill="currentColor" strokeWidth={0} /> Default
                        </Badge>
                    )}
                </span>
            ),
        },
        {
            key: 'description',
            header: 'Description',
            render: (s) => <span className={tableStyles.cell}>{s.description?.trim() ? s.description : '—'}</span>,
        },
        { key: 'id', header: 'ID', render: (s) => <span className={styles.idCell}>{s.storeId}</span> },
    ];

    return (
        <div className={styles.page}>
            <PageHeader
                title="Stores"
                subtitle={
                    <>
                        Manage stores for <strong>{profile?.tenantId ?? '—'}</strong>
                    </>
                }
                actions={
                    <>
                        <Button variant="icon" aria-label="Refresh" onClick={search0}>
                            <RefreshCw size={18} />
                        </Button>
                        <Button onClick={() => setCreating(true)}>
                            <Plus size={16} /> New store
                        </Button>
                    </>
                }
            />

            <SearchBar value={search} onChange={setSearch} onSearch={search0} />

            <DataTable
                columns={columns}
                rows={stores}
                getRowKey={(s) => s.storeId}
                template={TEMPLATE}
                onRowClick={setEditing}
                loading={loading}
                error={error}
                emptyText="No stores yet. Create your first store."
            />

            {creating && <StoreFormModal onClose={() => setCreating(false)} onSaved={onSaved} />}
            {editing && <StoreFormModal store={editing} onClose={() => setEditing(null)} onSaved={onSaved} />}
        </div>
    );
}
