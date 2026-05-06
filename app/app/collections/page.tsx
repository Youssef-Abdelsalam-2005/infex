'use client';

import { useEffect, useState } from 'react';
import { Plus, Upload, Folder } from 'lucide-react';
import { getCollections, createCollection, updateCollection, deleteCollection, type Collection } from '@/lib/api';
import { CollectionCard } from '@/components/collection-card';
import { UploadDialog } from '@/components/upload-dialog';
import { EditDialog } from '@/components/edit-dialog';
import { DeleteDialog } from '@/components/delete-dialog';

export default function CollectionsPage() {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [selectedCollection, setSelectedCollection] = useState<Collection | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const loadCollections = async () => {
    try {
      setLoading(true);
      const data = await getCollections();
      setCollections(data.collections);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to load collections');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCollections();
  }, []);

  const handleCreateCollection = async (name: string, metadata: Record<string, any>) => {
    await createCollection({ name, metadata });
    await loadCollections();
  };

  const handleUpdateCollection = async (name: string, metadata: Record<string, any>) => {
    if (!selectedCollection) return;
    await updateCollection(selectedCollection.id, { name, metadata });
    await loadCollections();
  };

  const handleDeleteCollection = async () => {
    if (!selectedCollection) return;
    await deleteCollection(selectedCollection.id);
    await loadCollections();
  };

  return (
    <div className="min-h-screen" style={{ background: 'var(--color-cream)' }}>
      <div className="p-8 max-w-7xl mx-auto">

        {/* Page header */}
        <div className="mb-8 flex items-end justify-between">
          <div>
            <h1
              className="text-3xl mb-1"
              style={{ fontWeight: 700, color: 'var(--color-charcoal)', fontFamily: 'Satoshi, sans-serif' }}
            >
              Collections
            </h1>
            <p style={{ color: 'var(--color-gray-cool)', fontSize: '0.95rem' }}>
              Organise your documents into searchable collections
            </p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => setUploadOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                background: 'var(--color-sand)',
                border: '1px solid var(--color-stone)',
                borderRadius: '4px',
                padding: '9px 16px',
                fontSize: '0.875rem',
                fontWeight: 500,
                color: 'var(--color-charcoal)',
                cursor: 'pointer',
                fontFamily: 'Satoshi, sans-serif',
                transition: 'background 0.15s',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--color-stone)')}
              onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--color-sand)')}
            >
              <Upload size={14} />
              Upload Files
            </button>
            <button
              onClick={() => setCreateOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                background: 'var(--color-amber)',
                border: 'none',
                borderRadius: '4px',
                padding: '9px 16px',
                fontSize: '0.875rem',
                fontWeight: 600,
                color: '#fff',
                cursor: 'pointer',
                fontFamily: 'Satoshi, sans-serif',
                transition: 'background 0.15s',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--color-amber-deep)')}
              onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--color-amber)')}
            >
              <Plus size={14} />
              Create Collection
            </button>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div
            className="mb-6"
            style={{
              background: '#FEF2F2',
              border: '1px solid #FECACA',
              borderRadius: '6px',
              padding: '12px 16px',
              fontSize: '0.875rem',
              color: '#DC2626',
            }}
          >
            {error}
          </div>
        )}

        {/* Loading skeleton */}
        {loading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                style={{
                  background: 'var(--color-sand)',
                  border: '1px solid var(--color-stone)',
                  borderRadius: '6px',
                  padding: '24px',
                  opacity: 1 - i * 0.12,
                }}
              >
                <div style={{ height: 10, width: '40%', background: 'var(--color-stone)', borderRadius: 3, marginBottom: 12 }} />
                <div style={{ height: 14, width: '70%', background: 'var(--color-stone)', borderRadius: 3, marginBottom: 8 }} />
                <div style={{ height: 10, width: '55%', background: 'var(--color-stone)', borderRadius: 3, marginBottom: 20 }} />
                <div style={{ height: 10, width: '30%', background: 'var(--color-stone)', borderRadius: 3 }} />
              </div>
            ))}
          </div>
        )}

        {/* Empty state */}
        {!loading && collections.length === 0 && (
          <div
            style={{
              border: '2px dashed var(--color-stone)',
              borderRadius: '6px',
              padding: '64px 32px',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: '6px',
                background: 'var(--color-sand)',
                border: '1px solid var(--color-stone)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px',
              }}
            >
              <Folder size={22} style={{ color: 'var(--color-amber)' }} />
            </div>
            <p style={{ fontWeight: 600, color: 'var(--color-charcoal)', marginBottom: 6 }}>No collections yet</p>
            <p style={{ fontSize: '0.875rem', color: 'var(--color-gray-cool)', maxWidth: 320, margin: '0 auto 24px' }}>
              Collections help you organise your documents. Create one to get started.
            </p>
            <button
              onClick={() => setCreateOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                background: 'var(--color-amber)',
                border: 'none',
                borderRadius: '4px',
                padding: '10px 20px',
                fontSize: '0.875rem',
                fontWeight: 600,
                color: '#fff',
                cursor: 'pointer',
                fontFamily: 'Satoshi, sans-serif',
                transition: 'background 0.15s',
              }}
              onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--color-amber-deep)')}
              onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--color-amber)')}
            >
              <Plus size={14} />
              Create your first collection
            </button>
          </div>
        )}

        {/* Collection grid */}
        {!loading && collections.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {collections.map((collection) => (
              <CollectionCard
                key={collection.id}
                collection={collection}
                onEdit={(col) => {
                  setSelectedCollection(col);
                  setEditOpen(true);
                }}
                onDelete={(col) => {
                  setSelectedCollection(col);
                  setDeleteOpen(true);
                }}
              />
            ))}
          </div>
        )}

        {/* Dialogs */}
        <EditDialog
          open={createOpen}
          onClose={() => { setCreateOpen(false); setSelectedCollection(null); }}
          title="Create Collection"
          initialName=""
          initialMetadata={{}}
          onSave={handleCreateCollection}
          showName={true}
        />

        <EditDialog
          open={editOpen}
          onClose={() => { setEditOpen(false); setSelectedCollection(null); }}
          title="Edit Collection"
          initialName={selectedCollection?.name || ''}
          initialMetadata={selectedCollection?.metadata || {}}
          onSave={handleUpdateCollection}
          showName={true}
        />

        <DeleteDialog
          open={deleteOpen}
          onClose={() => { setDeleteOpen(false); setSelectedCollection(null); }}
          title="Delete Collection"
          message="Are you sure you want to delete this collection? All documents in this collection will also be deleted."
          itemName={selectedCollection?.name}
          onConfirm={handleDeleteCollection}
        />

        <UploadDialog
          open={uploadOpen}
          onClose={() => setUploadOpen(false)}
          onSuccess={loadCollections}
        />
      </div>
    </div>
  );
}
