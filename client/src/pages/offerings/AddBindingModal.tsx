import { useEffect, useMemo, useState } from 'react';
import { ApiError, digitalProductApi, digitalServiceApi, offeringApi, physicalProductApi } from '@/api';
import { Modal } from '@/ui/Modal';
import { Button } from '@/ui/Button';
import { SelectField, TextField } from '@/ui/Field';
import modal from '@/ui/Modal.module.css';

export type BindingKind = 'physicalProduct' | 'digitalProduct' | 'digitalService';

const COPY: Record<BindingKind, { title: string; label: string; hasQty: boolean }> = {
    physicalProduct: { title: 'Add physical product', label: 'Physical product', hasQty: true },
    digitalProduct: { title: 'Add digital product', label: 'Digital product', hasQty: true },
    digitalService: { title: 'Add digital service', label: 'Digital service', hasQty: false },
};

interface Option {
    value: string;
    label: string;
}

async function loadOptions(kind: BindingKind): Promise<Option[]> {
    if (kind === 'physicalProduct') {
        const res = await physicalProductApi.list({ limit: 200 });
        return (res.items ?? []).map((p) => ({ value: p.physicalProductId, label: p.title }));
    }
    if (kind === 'digitalProduct') {
        const res = await digitalProductApi.list({ limit: 200 });
        return (res.items ?? []).map((p) => ({ value: p.digitalProductId, label: p.title }));
    }
    const res = await digitalServiceApi.list({ limit: 200 });
    return (res.items ?? []).map((s) => ({ value: s.digitalServiceId, label: s.title }));
}

interface AddBindingModalProps {
    offeringId: string;
    kind: BindingKind;
    onClose: () => void;
    onSaved: () => void;
}

export function AddBindingModal({ offeringId, kind, onClose, onSaved }: AddBindingModalProps) {
    const copy = COPY[kind];
    const [options, setOptions] = useState<Option[]>([]);
    const [loadingOptions, setLoadingOptions] = useState(true);
    const [selectedId, setSelectedId] = useState('');
    const [qty, setQty] = useState('1');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        setLoadingOptions(true);
        loadOptions(kind)
            .then((opts) => !cancelled && setOptions(opts))
            .catch((e) => !cancelled && setError(e instanceof ApiError ? e.message : 'Failed to load options'))
            .finally(() => !cancelled && setLoadingOptions(false));
        return () => {
            cancelled = true;
        };
    }, [kind]);

    const qtyNum = useMemo(() => {
        const n = Number(qty);
        return Number.isFinite(n) && n >= 0 ? Math.floor(n) : undefined;
    }, [qty]);

    async function submit() {
        if (!selectedId) {
            setError(`Select a ${copy.label.toLowerCase()}`);
            return;
        }
        setBusy(true);
        setError(null);
        try {
            if (kind === 'physicalProduct') {
                await offeringApi.physicalProduct.upsert({ offeringId, physicalProductId: selectedId, qty: qtyNum });
            } else if (kind === 'digitalProduct') {
                await offeringApi.digitalProduct.upsert({ offeringId, digitalProductId: selectedId, qty: qtyNum });
            } else {
                await offeringApi.digitalService.upsert({ offeringId, digitalServiceId: selectedId });
            }
            onSaved();
        } catch (e) {
            setError(e instanceof ApiError ? e.message : 'Failed to add');
            setBusy(false);
        }
    }

    const footer = (
        <>
            <Button variant="outline" onClick={onClose} disabled={busy}>
                Cancel
            </Button>
            <Button onClick={submit} disabled={busy || loadingOptions}>
                Add
            </Button>
        </>
    );

    return (
        <Modal title={copy.title} onClose={onClose} footer={footer}>
            <SelectField
                id="binding-target"
                label={copy.label}
                placeholder={loadingOptions ? 'Loading…' : `Select a ${copy.label.toLowerCase()}`}
                options={options}
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
            />
            {copy.hasQty && (
                <TextField
                    id="binding-qty"
                    label="Quantity"
                    type="number"
                    min={0}
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                />
            )}
            {error && <p className={modal.error}>{error}</p>}
        </Modal>
    );
}
