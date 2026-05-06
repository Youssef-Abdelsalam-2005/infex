'use client';

import { useEffect, useState } from 'react';
import { Upload, FileText } from 'lucide-react';
import { getAllDocuments, getCollections, updateDocument, deleteDocument, type Document, type Collection } from '@/lib/api';
import { DocumentRow } from '@/components/document-row';
import { UploadDialog } from '@/components/upload-dialog';
import { EditDialog } from '@/components/edit-dialog';
import { DeleteDialog } from '@/components/delete-dialog';
import { TableSkeleton } from '@/components/skeleton';
import { cn } from '@/lib/utils';

export default function AllDocumentsPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editDocumentOpen, setEditDocumentOpen] = useState(false);
  const [deleteDocumentOpen, setDeleteDocumentOpen] = useState(false);
  const [selectedDocument, setSelectedDocument] = useState<Document | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [documentsData, collectionsData] = await Promise.all([
        getAllDocuments(),
        getCollections(),
      ]);
      setDocuments(documentsData.documents);
      setCollections(collectionsData.collections);
      setError(null);
    } catch (err: any) {
      setError(err.message || 'Failed to load documents');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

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

  const getCollectionName = (collectionId: string | null) => {
    if (!collectionId) return 'No Collection';
    const collection = collections.find(c => c.id === collectionId);
    return collection?.name || 'Unknown';
  };

  return (
    <div className="min-h-screen relative noise-bg">
      <div className="relative z-10 p-8 max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8 flex items-end justify-between animate-fade-in">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-foreground">All Documents</h1>
            <p className="text-muted-foreground mt-1">
              View and manage all uploaded documents across collections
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

        {/* Error */}
        {error && (
          <div className="mb-6 rounded-xl bg-destructive/10 border border-destructive/20 p-4 text-sm text-destructive animate-scale-in">
            {error}
          </div>
        )}

        {/* Loading */}
        {loading && <TableSkeleton rows={6} />}

        {/* Empty state */}
        {!loading && documents.length === 0 && (
          <div className="rounded-2xl border-2 border-dashed border-border bg-card/50 p-16 text-center animate-fade-in-up">
            <div className="mx-auto mb-4 h-14 w-14 rounded-2xl bg-primary/10 flex items-center justify-center">
              <FileText className="h-7 w-7 text-primary" />
            </div>
            <p className="text-foreground font-medium mb-2">No documents uploaded yet</p>
            <p className="text-sm text-muted-foreground mb-6">
              Upload your first document to get started with semantic search.
            </p>
            <button
              onClick={() => setUploadOpen(true)}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium transition-all duration-200',
                'bg-primary text-primary-foreground shadow-md shadow-primary/20',
                'hover:opacity-90 active:scale-95'
              )}
            >
              <Upload className="h-4 w-4" />
              Upload your first document
            </button>
          </div>
        )}

        {/* Documents table */}
        {!loading && documents.length > 0 && (
          <div className="rounded-2xl border border-border bg-card overflow-hidden animate-fade-in-up">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-muted/50 border-b border-border">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Document
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Collection
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Size
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Uploaded
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-muted-foreground uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {documents.map((doc) => (
                    <tr key={doc.id} className="hover:bg-accent/30 transition-colors duration-150">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                            <FileText className="h-4 w-4 text-primary" />
                          </div>
                          <div>
                            <div className="text-sm font-medium text-foreground">
                              {doc.filename}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {doc.mimeType}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={cn(
                          'text-sm',
                          doc.collectionId ? 'text-foreground' : 'text-muted-foreground italic'
                        )}>
                          {getCollectionName(doc.collectionId)}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={cn(
                          'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
                          doc.status === 'completed' && 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
                          doc.status === 'processing' && 'bg-blue-500/10 text-blue-600 dark:text-blue-400 animate-pulse-subtle',
                          doc.status === 'failed' && 'bg-destructive/10 text-destructive',
                          doc.status === 'pending' && 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                        )}>
                          <span className={cn(
                            'h-1.5 w-1.5 rounded-full',
                            doc.status === 'completed' && 'bg-emerald-500',
                            doc.status === 'processing' && 'bg-blue-500',
                            doc.status === 'failed' && 'bg-destructive',
                            doc.status === 'pending' && 'bg-amber-500'
                          )} />
                          {doc.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground">
                        {doc.fileSize ? `${(doc.fileSize / 1024).toFixed(1)} KB` : 'N/A'}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-muted-foreground">
                        {new Date(doc.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => {
                              setSelectedDocument(doc);
                              setEditDocumentOpen(true);
                            }}
                            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => {
                              setSelectedDocument(doc);
                              setDeleteDocumentOpen(true);
                            }}
                            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-destructive/70 hover:text-destructive hover:bg-destructive/10 transition-colors"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Dialogs */}
        <UploadDialog
          open={uploadOpen}
          onClose={() => setUploadOpen(false)}
          onSuccess={loadData}
        />

        <EditDialog
          open={editDocumentOpen}
          onClose={() => {
            setEditDocumentOpen(false);
            setSelectedDocument(null);
          }}
          title="Edit Document"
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
          message={`Are you sure you want to delete "${selectedDocument?.filename}"? This action cannot be undone.`}
          onConfirm={handleDeleteDocument}
        />
      </div>
    </div>
  );
}
