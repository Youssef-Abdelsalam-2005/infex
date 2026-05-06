'use client';

import { useEffect, useState } from 'react';
import { Upload, FileText } from 'lucide-react';
import { getAllDocuments, getCollections, updateDocument, deleteDocument, type Document, type Collection } from '@/lib/api';
import { DocumentRow } from '@/components/document-row';
import { UploadDialog } from '@/components/upload-dialog';
import { EditDialog } from '@/components/edit-dialog';
import { DeleteDialog } from '@/components/delete-dialog';
import { TableSkeleton } from '@/components/skeleton';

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
    if (!collectionId) return 'No collection';
    const collection = collections.find(c => c.id === collectionId);
    return collection?.name || 'Unknown';
  };

  return (
    <div className="p-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-10 flex items-end justify-between">
        <div>
          <h1 style={{ fontFamily: 'Satoshi, sans-serif', fontWeight: 700, fontSize: '1.75rem', color: 'var(--color-charcoal)', letterSpacing: '-0.02em' }}>
            Documents
          </h1>
          {!loading && (
            <p style={{ marginTop: '0.375rem', fontSize: '0.875rem', color: 'var(--color-gray-cool)' }}>
              {documents.length} {documents.length === 1 ? 'document' : 'documents'} total
            </p>
          )}
        </div>
        <button
          onClick={() => setUploadOpen(true)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            backgroundColor: 'var(--color-amber)',
            color: '#fff',
            border: 'none',
            borderRadius: '4px',
            padding: '0.5rem 1rem',
            fontSize: '0.8125rem',
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'background-color 150ms',
            fontFamily: 'Satoshi, sans-serif',
          }}
          onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--color-amber-deep)')}
          onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'var(--color-amber)')}
        >
          <Upload size={14} />
          Upload Files
        </button>
      </div>

      {/* Error */}
      {error && (
        <div style={{
          marginBottom: '1.5rem',
          borderRadius: '6px',
          background: 'var(--color-amber-light)',
          border: '1px solid var(--color-amber)',
          padding: '0.75rem 1rem',
          fontSize: '0.875rem',
          color: 'var(--color-amber-deep)',
        }}>
          {error}
        </div>
      )}

      {/* Loading */}
      {loading && <TableSkeleton rows={6} />}

      {/* Empty state */}
      {!loading && documents.length === 0 && (
        <div style={{
          border: '1.5px dashed var(--color-stone)',
          borderRadius: '6px',
          background: 'var(--color-sand)',
          padding: '5rem 2rem',
          textAlign: 'center',
        }}>
          <div style={{
            width: '3rem',
            height: '3rem',
            borderRadius: '6px',
            background: 'var(--color-amber-light)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 1rem',
          }}>
            <FileText size={22} color="var(--color-amber)" />
          </div>
          <p style={{ fontWeight: 600, color: 'var(--color-charcoal)', marginBottom: '0.375rem', fontFamily: 'Satoshi, sans-serif' }}>
            No documents uploaded yet
          </p>
          <p style={{ fontSize: '0.875rem', color: 'var(--color-gray-cool)', marginBottom: '1.5rem' }}>
            Upload your first document to get started with semantic search.
          </p>
          <button
            onClick={() => setUploadOpen(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              backgroundColor: 'var(--color-amber)',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              padding: '0.5rem 1.25rem',
              fontSize: '0.8125rem',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'background-color 150ms',
              fontFamily: 'Satoshi, sans-serif',
            }}
            onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--color-amber-deep)')}
            onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'var(--color-amber)')}
          >
            <Upload size={14} />
            Upload your first document
          </button>
        </div>
      )}

      {/* Documents table */}
      {!loading && documents.length > 0 && (
        <div style={{
          borderRadius: '6px',
          border: '1px solid var(--color-stone)',
          background: 'var(--color-cream)',
          overflow: 'hidden',
        }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--color-sand)', borderBottom: '1px solid var(--color-stone)' }}>
                  {['Name', 'Collection', 'Status', 'Pages', 'Chunks', 'Date'].map(col => (
                    <th
                      key={col}
                      className="label-caps"
                      style={{
                        padding: '0.75rem 1.25rem',
                        textAlign: 'left',
                        fontWeight: 500,
                        color: 'var(--color-gray-cool)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {col}
                    </th>
                  ))}
                  <th style={{ padding: '0.75rem 1.25rem', textAlign: 'right' }} />
                </tr>
              </thead>
              <tbody>
                {documents.map((doc) => (
                  <DocumentRow
                    key={doc.id}
                    document={doc}
                    collectionName={getCollectionName(doc.collectionId)}
                    onEdit={(d) => { setSelectedDocument(d); setEditDocumentOpen(true); }}
                    onDelete={(d) => { setSelectedDocument(d); setDeleteDocumentOpen(true); }}
                  />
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
  );
}
