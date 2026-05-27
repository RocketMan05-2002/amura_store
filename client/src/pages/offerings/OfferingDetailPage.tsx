import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, History, Plus } from 'lucide-react';
import {
    ApiError,
    offeringApi,
    storeApi,
    storeItemApi,
    type OfferingDetail,
    type StoreItemRow,
    type StoreRow,
} from '@/api';
import { SectionCard, SectionAction, DetailRow, LinkedRow } from '@/ui/SectionCard';
import { AddBindingModal, type BindingKind } from './AddBindingModal';
import styles from './OfferingDetailPage.module.css';

export function OfferingDetailPage() {
    const { offeringId = '' } = useParams();
    const [detail, setDetail] = useState<OfferingDetail | null>(null);
    const [storeItems, setStoreItems] = useState<StoreItemRow[]>([]);
    const [storeNames, setStoreNames] = useState<Record<string, string>>({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [adding, setAdding] = useState<BindingKind | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [d, items, stores] = await Promise.all([
                offeringApi.get(offeringId),
                storeItemApi.listByOffering({ offeringId }).catch(() => ({ items: [] as StoreItemRow[] })),
                storeApi.list({ limit: 200 }).catch(() => ({ items: [] as StoreRow[] })),
            ]);
            setDetail(d);
            setStoreItems(items.items ?? []);
            const map: Record<string, string> = {};
            for (const s of stores.items ?? []) map[s.storeId] = s.name;
            setStoreNames(map);
        } catch (e) {
            setError(e instanceof ApiError ? e.message : 'Failed to load offering');
        } finally {
            setLoading(false);
        }
    }, [offeringId]);

    useEffect(() => {
        void load();
    }, [load]);

    async function removeBinding(kind: BindingKind, bindingId: string) {
        try {
            if (kind === 'physicalProduct') await offeringApi.physicalProduct.remove(offeringId, bindingId);
            else if (kind === 'digitalProduct') await offeringApi.digitalProduct.remove(offeringId, bindingId);
            else await offeringApi.digitalService.remove(offeringId, bindingId);
            void load();
        } catch {
            void load();
        }
    }

    if (loading) {
        return (
            <div className={styles.page}>
                <div className={styles.container}>
                    <div className={styles.state}>Loading…</div>
                </div>
            </div>
        );
    }
    if (error || !detail) {
        return (
            <div className={styles.page}>
                <div className={styles.container}>
                    <Link to="/offerings" className={styles.back}>
                        <ArrowLeft size={14} /> Back to Offerings
                    </Link>
                    <div className={styles.state}>{error ?? 'Offering not found'}</div>
                </div>
            </div>
        );
    }

    const { offering, services, physicalProducts, digitalProducts, digitalServices } = detail;

    return (
        <div className={styles.page}>
            <div className={styles.container}>
                <Link to="/offerings" className={styles.back}>
                    <ArrowLeft size={14} /> Back to Offerings
                </Link>
                <h1 className={styles.title}>Offering</h1>
                <p className={styles.subId}>{offering.offeringId}</p>

                {/* DETAILS */}
                <SectionCard title="Details">
                    <DetailRow label="ID" value={offering.offeringId} />
                    <DetailRow label="Name" value={offering.offeringName} />
                    <DetailRow label="Description" value={offering.description} />
                    <DetailRow label="Active" />
                    <DetailRow label="Cancellable" />
                    <DetailRow label="Returnable" />
                    <DetailRow label="Valid From" />
                    <DetailRow label="Valid Till" />
                    <DetailRow label="Image" />
                    <DetailRow label="Created At" />
                    <DetailRow label="Updated At" />
                </SectionCard>

                {/* LINKED PHYSICAL PRODUCTS */}
                <SectionCard
                    title="Linked physical products"
                    count={physicalProducts.length}
                    action={
                        <SectionAction icon={<Plus size={13} />} onClick={() => setAdding('physicalProduct')}>
                            Add physical product
                        </SectionAction>
                    }
                >
                    {physicalProducts.length === 0 ? (
                        <p className={styles.empty}>None linked.</p>
                    ) : (
                        physicalProducts.map((b) => (
                            <LinkedRow
                                key={b.bindingId}
                                title={`${b.title ?? b.physicalProductId} · qty ${b.qty ?? 0}`}
                                id={b.physicalProductId}
                                onDelete={() => removeBinding('physicalProduct', b.bindingId)}
                            />
                        ))
                    )}
                </SectionCard>

                {/* LINKED DIGITAL PRODUCTS */}
                <SectionCard
                    title="Linked digital products"
                    count={digitalProducts.length}
                    action={
                        <SectionAction icon={<Plus size={13} />} onClick={() => setAdding('digitalProduct')}>
                            Add digital product
                        </SectionAction>
                    }
                >
                    {digitalProducts.length === 0 ? (
                        <p className={styles.empty}>None linked.</p>
                    ) : (
                        digitalProducts.map((b) => (
                            <LinkedRow
                                key={b.bindingId}
                                title={`${b.title ?? b.digitalProductId} · qty ${b.qty ?? 0}`}
                                id={b.digitalProductId}
                                onDelete={() => removeBinding('digitalProduct', b.bindingId)}
                            />
                        ))
                    )}
                </SectionCard>

                {/* LINKED DIGITAL SERVICES */}
                <SectionCard
                    title="Linked digital services"
                    count={digitalServices.length}
                    action={
                        <SectionAction icon={<Plus size={13} />} onClick={() => setAdding('digitalService')}>
                            Add digital service
                        </SectionAction>
                    }
                >
                    {digitalServices.length === 0 ? (
                        <p className={styles.empty}>None linked.</p>
                    ) : (
                        digitalServices.map((b) => (
                            <LinkedRow
                                key={b.bindingId}
                                title={b.title ?? b.digitalServiceId}
                                id={b.digitalServiceId}
                                onDelete={() => removeBinding('digitalService', b.bindingId)}
                            />
                        ))
                    )}
                </SectionCard>

                {/* LINKED PHYSICAL SERVICES — bind not supported by backend */}
                <SectionCard title="Linked physical services" note>
                    {services.length > 0
                        ? `${services.length} service(s) associated. `
                        : ''}
                    Physical services binding is not yet supported by the backend.
                </SectionCard>

                {/* STORES CARRYING THIS OFFERING */}
                <SectionCard title="Stores carrying this offering">
                    {storeItems.length === 0 ? (
                        <p className={styles.empty}>No stores carry this offering.</p>
                    ) : (
                        storeItems.map((si) => {
                            const name = storeNames[si.storeId] ?? `Store ${si.storeId}`;
                            const qty = si.qty != null ? ` · qty ${si.qty}` : ' · qty';
                            return <LinkedRow key={si.storeItemId} title={`${name}${qty}`} id={si.storeItemId} />;
                        })
                    )}
                </SectionCard>

                {/* AUDIT HISTORY */}
                <SectionCard
                    title="Audit history"
                    icon={<History size={15} />}
                    action={
                        <SectionAction disabled>
                            View
                        </SectionAction>
                    }
                />

                {adding && (
                    <AddBindingModal
                        offeringId={offeringId}
                        kind={adding}
                        onClose={() => setAdding(null)}
                        onSaved={() => {
                            setAdding(null);
                            void load();
                        }}
                    />
                )}
            </div>
        </div>
    );
}
