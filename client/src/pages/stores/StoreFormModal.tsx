import { useState } from 'react';
import { ApiError, storeApi, type StoreRow } from '@/api';
import { Modal } from '@/ui/Modal';
import { Button } from '@/ui/Button';
import { TextField, TextArea, Checkbox } from '@/ui/Field';
import modal from '@/ui/Modal.module.css';

interface StoreFormModalProps {
    /** Existing store → edit mode; undefined → create mode. */
    store?: StoreRow;
    onClose: () => void;
    onSaved: () => void;
}

export function StoreFormModal({ store, onClose, onSaved }: StoreFormModalProps) {
    const isEdit = Boolean(store);
    const [name, setName] = useState(store?.name ?? '');
    const [description, setDescription] = useState(store?.description ?? '');
    const [isDefault, setIsDefault] = useState(store?.isDefault ?? false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function run(fn: () => Promise<unknown>) {
        setBusy(true);
        setError(null);
        try {
            await fn();
            onSaved();
        } catch (e) {
            setError(e instanceof ApiError ? e.message : 'Something went wrong');
            setBusy(false);
        }
    }

    function submit() {
        const payload = { name: name.trim(), description: description.trim() || undefined, isDefault };
        if (!payload.name) {
            setError('Name is required');
            return;
        }
        run(() => (isEdit ? storeApi.update({ storeId: store!.storeId, ...payload }) : storeApi.create(payload)));
    }

    function remove() {
        if (!store) return;
        if (!window.confirm(`Delete store "${store.name}"? This cannot be undone.`)) return;
        run(() => storeApi.remove(store.storeId));
    }

    const footer = (
        <>
            {isEdit ? (
                <Button variant="danger" onClick={remove} disabled={busy}>
                    Delete
                </Button>
            ) : (
                <span />
            )}
            <div style={{ display: 'flex', gap: 12 }}>
                <Button variant="outline" onClick={onClose} disabled={busy}>
                    Cancel
                </Button>
                <Button onClick={submit} disabled={busy}>
                    {isEdit ? 'Save' : 'Create'}
                </Button>
            </div>
        </>
    );

    return (
        <Modal title={isEdit ? 'Edit store' : 'New store'} onClose={onClose} footer={footer} footerSpread>
            <TextField
                id="store-name"
                label="Name"
                placeholder="e.g. AMURA_HYD"
                value={name}
                autoFocus
                onChange={(e) => setName(e.target.value)}
            />
            <TextArea
                id="store-description"
                label="Description"
                placeholder="Optional"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
            />
            <Checkbox
                id="store-default"
                label="Set as default store"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
            />
            {error && <p className={modal.error}>{error}</p>}
        </Modal>
    );
}
