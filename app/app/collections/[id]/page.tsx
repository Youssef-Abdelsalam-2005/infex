'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Plus, MoreVertical, Edit, Trash2, Folder, Upload } from 'lucide-react';
import {
  getCollection,
  getCollectionDocuments,
  updateCollection,
  deleteCollection,
  updateDocument,
  deleteDocument,
  type Collection,
  type Document,
} from '@/lib/api';
import { DocumentRow } from '@/components/document-row';
import { UploadDialog } from '@/components/upload-dialog';
import { EditDialog } from '@/components/edit-dialog';
import { DeleteDialog } from '@/components/delete-dialog';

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
    if (collectionId) loadData();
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
      <div className="min-h-screen" style={{ background: 'var(--color-cream)' }}>
        <div className="p-8 max-w-7xl mx-auto">
          <div style={{ marginBottom: 32 }}>
            <div style={{ height: 12, width: 120, background: 'var(--color-stone)', borderRadius: 3, marginBottom: 16 }} />
            <div style={{ height: 28, width: 240, background: 'var(--color-stone)', borderRadius: 3 }} />
          </div>
          <div style={{ background: 'var(--color-sand)', border: '1px solid var(--color-stone)', borderRadius: 6, padding: 24 }}>
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} style={{ height: 44, background: 'var(--color-stone)', borderRadius: 3, marginBottom: i < 3 ? 8 : 0, opacity: 1 - i * 0.15 }} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!collection) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: 'var(--color-cream)' }}>
        <div style={{ textAlign: 'center' }}>
          <Folder size={40} style={{ color: 'var(--color-stone)', margin: '0 auto 12px' }} />
          <p style={{ color: 'var(--color-gray-cool)' }}>Collection not found</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen" style={{ background: 'var(--color-cream)' }}>
      <div className="p-8 max-w-7xl mx-auto">

        {/* Back link */}
        <button
          onClick={() => router.push('/collections')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: 'var(--color-gray-cool)',
            fontSize: '0.875rem',
            marginBottom: 24,
            padding: 0,
            transition: 'color 0.15s',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--color-charcoal)')}
          onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--color-gray-cool)')}
        >
          <ArrowLeft size={14} />
          Back to Collections
        </button>

        {/* Collection header */}
        <div className="mb-8 flex items-start justify-between">
          <div>
            <div className="label-caps mb-2" style={{ color: 'var(--color-gray-light)' }}>Collection</div>
            <div className="flex items-center gap-3 mb-2">
              <h1
                style={{
                  fontSize: '1.75rem',
                  fontWeight: 700,
                  color: 'var(--color-charcoal)',
                  fontFamily: 'Satoshi, sans-serif',
                  lineHeight: 1.2,
                }}
              >
                {collection.name}
              </h1>

              {/* Collection context menu */}
              <div style={{ position: 'relative', zIndex: 10 }}>
                <button
                  onClick={() => setShowCollectionMenu(!showCollectionMenu)}
                  style={{
                    background: 'none',
                    border: '1px solid var(--color-stone)',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    padding: '4px 6px',
                    color: 'var(--color-gray-cool)',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  <MoreVertical size={14} />
                </button>

                {showCollectionMenu && (
                  <>
                    <div style={{ position: 'fixed', inset: 0, zIndex: 10 }} onClick={() => setShowCollectionMenu(false)} />
                    <div
                      style={{
                        position: 'absolute',
                        right: 0,
                        top: 34,
                        zIndex: 20,
                        width: 168,
                        background: '#fff',
                        border: '1px solid var(--color-stone)',
                        borderRadius: '6px',
                        overflow: 'hidden',
                      }}
                    >
                      <button
                        onClick={() => { setEditCollectionOpen(true); setShowCollectionMenu(false); }}
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '9px 14px',
                          fontSize: '0.85rem',
                          color: 'var(--color-charcoal)',
                          background: 'none',
                          border: 'none',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--color-sand)')}
                        onMouseLeave={(e) => (e.currentTarget.style.background = 'none')}
                      >
                        <Edit size={13} />
                        Edit Collection
                      </button>
                      <button
                        onClick={() => { setDeleteCollectionOpen(true); setShowCollectionMenu(false); }}
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          padding: '9px 14px',
                          fontSize: '0.85rem',
                          color: '#DC2626',
                          background: 'none',
                          border: 'none',
                          borderTop: '1px solid var(--color-stone)',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = '#FEF2F2')}
                        onMouseLeave={(e) => (e.currentTarget.style.background = 'none')}
                      >
                        <Trash2 size={13} />
                        Delete Collection
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>

            {collection.description && (
              <p style={{ color: 'var(--color-gray-cool)', fontSize: '0.95rem', marginBottom: 8 }}>
                {collection.description}
              </p>
            )}
            <p style={{ fontSize: '0.8rem', color: 'var(--color-gray-light)' }}>
              {documents.length} document{documents.length !== 1 ? 's' : ''}
              {collection.createdAt && (
                <> · Created {new Date(collection.createdAt).toLocaleDateString()}</>
              )}
            </p>
          </div>

          <button
            onClick={() => setUploadOpen(true)}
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
              flexShrink: 0,
            }}
            onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--color-amber-deep)')}
            onMouseLeave={(e) => (e.currentTarget.style.background = 'var(--color-amber)')}
          >
            <Upload size={14} />
            Upload Document
          </button>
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

        {/* Empty state */}
        {documents.length === 0 ? (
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
              <Upload size={22} style={{ color: 'var(--color-amber)' }} />
            </div>
            <p style={{ fontWeight: 600, color: 'var(--color-charcoal)', marginBottom: 6 }}>No documents yet</p>
            <p style={{ fontSize: '0.875rem', color: 'var(--color-gray-cool)', maxWidth: 320, margin: '0 auto 24px' }}>
              Upload PDF, TXT, Markdown, or DOCX files to get started.
            </p>
            <button
              onClick={() => setUploadOpen(true)}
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
              Upload your first document
            </button>
          </div>
        ) : (
          <div
            style={{
              border: '1px solid var(--color-stone)',
              borderRadius: '6px',
              overflow: 'hidden',
            }}
          >
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ background: 'var(--color-sand)', borderBottom: '1px solid var(--color-stone)' }}>
                  {['File', 'Status', 'Metadata', 'Created', 'Actions'].map((col, i) => (
                    <th
                      key={col}
                      className="label-caps"
                      style={{
                        padding: '10px 20px',
                        textAlign: i === 4 ? 'right' : 'left',
                        color: 'var(--color-gray-cool)',
                        fontWeight: 600,
                      }}
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {documents.map((document, i) => (
                  <DocumentRow
                    key={document.id}
                    document={document}
                    collectionName={collection?.name || ''}
                    onEdit={(doc) => { setSelectedDocument(doc); setEditDocumentOpen(true); }}
                    onDelete={(doc) => { setSelectedDocument(doc); setDeleteDocumentOpen(true); }}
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
          onClose={() => { setEditDocumentOpen(false); setSelectedDocument(null); }}
          title="Edit Document Metadata"
          initialName={selectedDocument?.filename || ''}
          initialMetadata={selectedDocument?.metadata || {}}
          onSave={handleUpdateDocument}
          showName={false}
        />

        <DeleteDialog
          open={deleteDocumentOpen}
          onClose={() => { setDeleteDocumentOpen(false); setSelectedDocument(null); }}
          title="Delete Document"
          message="Are you sure you want to delete this document? This action cannot be undone."
          itemName={selectedDocument?.filename}
          onConfirm={handleDeleteDocument}
        />
      </div>
    </div>
  );
}
