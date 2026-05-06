'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Plus, MoreVertical, Edit, Trash2, Folder, Upload } from 'lucide-react';
import { getCollection, getCollectionDocuments, updateCollection, deleteCollection, updateDocument, deleteDocument, type Collection, type Document } from '@/lib/api';
import { DocumentRow } from '@/components/document-row';
import { UploadDialog } from '@/components/upload-dialog';
import { EditDialog } from '@/components/edit-dialog';
import { DeleteDialog } from '@/components/delete-dialog';
import { TableSkeleton } from '@/components/skeleton';
import { cn } from '@/lib/utils';

export default function CollectionDetailPage() {
  const params = useParams();
  const router = useRouter();
  const collectionId = params.id as string;

  const [collection, setCollection] = useState<Collection | null>(null);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editCollectionOpen, setEditCollectionOpen] = useState(false);
  const [deleteCollectionOpen, setDeleteCollectionOpen] = useState(false);
  const [editDocumentOpen, setEditDocumentOpen] = useState(false);
  const [deleteDocumentOpen, setDeleteDocumentOpen] = useState(false);
  const [selectedDocument, setSelectedDocument] = useState<Document | null>(null);
  const [showCollectionMenu, setShowCollectionMenu] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const [collectionData, documentsData] = await Promise.all([
        getCollection(collectionId),
        getCollectionDocuments(collectionId),
      ]);
      setCollection(collectionData);
      setDocuments(documentsData.documents);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to load collection');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (collectionId) {
      loadData();
    }
  }, [collectionId]);

  const handleUpdateCollection = async (name: string, metadata: Record<string, any>) => {
    if (!collection) return;
    await updateCollection(collection.id, { name, metadata });
    await loadData();
  };

  const handleDeleteCollection = async () => {
    if (!collection) return;
    await deleteCollection(collection.id);
    router.push('/collections');
  };

  const handleUpdateDocument = async (name: string, metadata: Record<string, any>) => {
    if (!selectedDocument) return;
    await updateDocument(selectedDocument.id, metadata);
    await loadData();
  };

  const handleDeleteDocument = async () => {
    if (!selectedDocument) return;
    await deleteDocument(selectedDocument.id);
    await loadData();
  };

  if (loading) {
    return (
      <div className="min-h-screen relative noise-bg">
        <div className="relative z-10 p-8 max-w-7xl mx-auto">
          <div className="mb-8 space-y-4">
            <div className="h-4 w-32 bg-muted rounded animate-shimmer" />
            <div className="h-8 w-64 bg-muted rounded animate-shimmer" />
          </div>
          <TableSkeleton rows={4} />
        </div>
      </div>
    );
  }

  if (!collection) {
    return (
      <div className="min-h-screen relative noise-bg flex items-center justify-center">
        <div className="text-center animate-fade-in">
          <Folder className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-muted-foreground">Collection not found</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen relative noise-bg">
      <div className="relative z-10 p-8 max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8 animate-fade-in">
          <button
            onClick={() => router.push('/collections')}
            className="mb-4 flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors duration-200 group"
          >
            <ArrowLeft className="h-4 w-4 transition-transform duration-200 group-hover:-translate-x-1" />
            Back to Collections
          </button>

          <div className="flex items-start justify-between">
            <div>
              <div className="flex items-center gap-3 mb-2">
                <div className="rounded-xl bg-primary/10 p-2.5">
                  <Folder className="h-5 w-5 text-primary" />
                </div>
                <h1 className="text-3xl font-bold tracking-tight text-foreground">
                  {collection.name}
                </h1>
                <div className="relative">
                  <button
                    onClick={() => setShowCollectionMenu(!showCollectionMenu)}
                    className="rounded-xl p-1.5 hover:bg-accent transition-colors"
                  >
                    <MoreVertical className="h-5 w-5 text-muted-foreground" />
                  </button>
                  
                  {showCollectionMenu && (
                    <>
                      <div
                        className="fixed inset-0 z-10"
                        onClick={() => setShowCollectionMenu(false)}
                      />
                      <div className="absolute right-0 top-9 z-20 w-44 rounded-xl border border-border bg-popover shadow-xl animate-scale-in overflow-hidden">
                        <button
                          onClick={() => {
                            setEditCollectionOpen(true);
                            setShowCollectionMenu(false);
                          }}
                          className="w-full flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-accent transition-colors"
                        >
                          <Edit className="h-3.5 w-3.5" />
                          Edit Collection
                        </button>
                        <button
                          onClick={() => {
                            setDeleteCollectionOpen(true);
                            setShowCollectionMenu(false);
                          }}
                          className="w-full flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-destructive/10 text-destructive transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete Collection
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
              {collection.description && (
                <p className="text-muted-foreground">{collection.description}</p>
              )}
              <p className="text-sm text-muted-foreground/60 mt-2">
                {documents.length} document{documents.length !== 1 ? 's' : ''}
              </p>
            </div>
            
            <button
              onClick={() => setUploadOpen(true)}
              className={cn(
                'flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-200',
                'bg-primary text-primary-foreground shadow-md shadow-primary/20',
                'hover:opacity-90 active:scale-95'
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

        {/* Empty state */}
        {documents.length === 0 ? (
          <div className="rounded-2xl border-2 border-dashed border-border bg-card/50 p-16 text-center animate-fade-in-up">
            <div className="mx-auto mb-4 h-14 w-14 rounded-2xl bg-primary/10 flex items-center justify-center">
              <Upload className="h-7 w-7 text-primary" />
            </div>
            <p className="text-foreground font-medium mb-2">No documents yet</p>
            <p className="text-sm text-muted-foreground mb-6 max-w-sm mx-auto">
              Upload PDF, TXT, Markdown, or DOCX files to get started.
            </p>
            <button
              onClick={() => setUploadOpen(true)}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium transition-all duration-200',
                'bg-primary text-primary-foreground shadow-md shadow-primary/20',
                'hover:opacity-90 active:scale-95'
              )}
            >
              <Plus className="h-4 w-4" />
              Upload your first document
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-border bg-card overflow-hidden animate-fade-in-up">
            <table className="w-full">
              <thead className="bg-muted/50 border-b border-border">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    File
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Metadata
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Created
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {documents.map((document) => (
                  <DocumentRow
                    key={document.id}
                    document={document}
                    onEdit={(doc) => {
                      setSelectedDocument(doc);
                      setEditDocumentOpen(true);
                    }}
                    onDelete={(doc) => {
                      setSelectedDocument(doc);
                      setDeleteDocumentOpen(true);
                    }}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Dialogs */}
        <UploadDialog
          open={uploadOpen}
          onClose={() => setUploadOpen(false)}
          defaultCollectionId={collectionId}
          onSuccess={loadData}
        />

        <EditDialog
          open={editCollectionOpen}
          onClose={() => setEditCollectionOpen(false)}
          title="Edit Collection"
          initialName={collection.name}
          initialMetadata={collection.metadata || {}}
          onSave={handleUpdateCollection}
          showName={true}
        />

        <DeleteDialog
          open={deleteCollectionOpen}
          onClose={() => setDeleteCollectionOpen(false)}
          title="Delete Collection"
          message="Are you sure you want to delete this collection? All documents in this collection will also be deleted."
          itemName={collection.name}
          onConfirm={handleDeleteCollection}
        />

        <EditDialog
          open={editDocumentOpen}
          onClose={() => {
            setEditDocumentOpen(false);
            setSelectedDocument(null);
          }}
          title="Edit Document Metadata"
          initialName={selectedDocument?.filename || ''}
          initialMetadata={selectedDocument?.metadata || {}}
          onSave={handleUpdateDocument}
          showName={false}
        />

        <DeleteDialog
          open={deleteDocumentOpen}
          onClose={() => {
            setDeleteDocumentOpen(false);
            setSelectedDocument(null);
          }}
          title="Delete Document"
          message="Are you sure you want to delete this document? This action cannot be undone."
          itemName={selectedDocument?.filename}
          onConfirm={handleDeleteDocument}
        />
      </div>
    </div>
  );
}

