'use client';

import { useEffect, useState } from 'react';
import { Plus, Upload, Folder } from 'lucide-react';
import { getCollections, createCollection, updateCollection, deleteCollection, type Collection } from '@/lib/api';
import { CollectionCard } from '@/components/collection-card';
import { UploadDialog } from '@/components/upload-dialog';
import { EditDialog } from '@/components/edit-dialog';
import { DeleteDialog } from '@/components/delete-dialog';
import { CardSkeleton } from '@/components/skeleton';
import { cn } from '@/lib/utils';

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
    <div className="min-h-screen relative noise-bg">
      <div className="relative z-10 p-8 max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8 flex items-end justify-between animate-fade-in">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground">Collections</h1>
            <p className="text-muted-foreground mt-1">
              Organise your documents into searchable collections
            </p>
          </div>
          <div className="flex gap-3">
            <button
              onClick={() => setCreateOpen(true)}
              className={cn(
                'flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-200',
                'bg-primary text-primary-foreground shadow-md shadow-primary/20',
                'hover:opacity-90 active:scale-95'
              )}
            >
              <Plus className="h-4 w-4" />
              New Collection
            </button>
            <button
              onClick={() => setUploadOpen(true)}
              className={cn(
                'flex items-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium transition-all duration-200',
                'text-foreground hover:bg-accent hover:border-primary/20 active:scale-95'
              )}
            >
              <Upload className="h-4 w-4" />
              Upload Files
            </button>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="mb-6 rounded-xl bg-destructive/10 border border-destructive/20 p-4 text-sm text-destructive animate-scale-in">
            {error}
          </div>
        )}

        {/* Loading skeleton */}
        {loading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <CardSkeleton key={i} />
            ))}
          </div>
        )}

        {/* Empty state */}
        {!loading && collections.length === 0 && (
          <div className="rounded-2xl border-2 border-dashed border-border bg-card/50 p-16 text-center animate-fade-in-up">
            <div className="mx-auto mb-4 h-14 w-14 rounded-2xl bg-primary/10 flex items-center justify-center">
              <Folder className="h-7 w-7 text-primary" />
            </div>
            <p className="text-foreground font-medium mb-2">No collections yet</p>
            <p className="text-sm text-muted-foreground mb-6 max-w-sm mx-auto">
              Collections help you organise your documents. Create one to get started.
            </p>
            <button
              onClick={() => setCreateOpen(true)}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium transition-all duration-200',
                'bg-primary text-primary-foreground shadow-md shadow-primary/20',
                'hover:opacity-90 active:scale-95'
              )}
            >
              <Plus className="h-4 w-4" />
              Create your first collection
            </button>
          </div>
        )}

        {/* Collection grid */}
        {!loading && collections.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 stagger-children">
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
          onClose={() => {
            setCreateOpen(false);
            setSelectedCollection(null);
          }}
          title="Create Collection"
          initialName=""
          initialMetadata={{}}
          onSave={handleCreateCollection}
          showName={true}
        />

        <EditDialog
          open={editOpen}
          onClose={() => {
            setEditOpen(false);
            setSelectedCollection(null);
          }}
          title="Edit Collection"
          initialName={selectedCollection?.name || ''}
          initialMetadata={selectedCollection?.metadata || {}}
          onSave={handleUpdateCollection}
          showName={true}
        />

        <DeleteDialog
          open={deleteOpen}
          onClose={() => {
            setDeleteOpen(false);
            setSelectedCollection(null);
          }}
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

