'use client';

import { FileText, MoreVertical, Edit, Trash2 } from 'lucide-react';
import { type Document } from '@/lib/api';
import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';

interface DocumentRowProps {
  document: Document;
  collectionName: string;
  onEdit: (document: Document) => void;
  onDelete: (document: Document) => void;
}

function StatusBadge({ status }: { status: string }) {
  const classes: Record<string, string> = {
    completed: 'badge badge-success',
    processing: 'badge badge-processing',
    failed: 'badge badge-failed',
    pending: 'badge badge-info',
  };
  const labels: Record<string, string> = {
    completed: 'Completed',
    processing: 'Processing',
    failed: 'Failed',
    pending: 'Pending',
  };
  return (
    <span className={classes[status] || 'badge'}>
      {labels[status] || status}
    </span>
  );
}

export function DocumentRow({ document, collectionName, onEdit, onDelete }: DocumentRowProps) {
  const [showMenu, setShowMenu] = useState(false);
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (showMenu && menuButtonRef.current) {
      const rect = menuButtonRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      if (spaceBelow < 200) {
        setMenuPosition({ top: rect.top - 8, left: rect.right - 160 });
      } else {
        setMenuPosition({ top: rect.bottom + 6, left: rect.right - 160 });
      }
    } else {
      setMenuPosition(null);
    }
  }, [showMenu]);

  const formatFileSize = (bytes: number | null) => {
    if (!bytes) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const rowStyle: React.CSSProperties = {
    borderBottom: '1px solid var(--color-stone)',
    transition: 'background-color 150ms',
  };

  return (
    <tr
      style={rowStyle}
      onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--color-sand)')}
      onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'transparent')}
      className="group"
    >
      {/* Name */}
      <td style={{ padding: '0.875rem 1.25rem', verticalAlign: 'middle' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
          <div style={{
            width: '2rem',
            height: '2rem',
            borderRadius: '4px',
            background: 'var(--color-amber-light)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}>
            <FileText size={14} color="var(--color-amber)" />
          </div>
          <div>
            <div style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--color-charcoal)', fontFamily: 'Satoshi, sans-serif' }}>
              {document.filename}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--color-gray-cool)', marginTop: '0.125rem' }}>
              {formatFileSize(document.fileSize)}
            </div>
          </div>
        </div>
      </td>

      {/* Collection */}
      <td style={{ padding: '0.875rem 1.25rem', verticalAlign: 'middle' }}>
        <span style={{
          fontSize: '0.875rem',
          color: document.collectionId ? 'var(--color-charcoal)' : 'var(--color-gray-cool)',
          fontStyle: document.collectionId ? 'normal' : 'italic',
        }}>
          {collectionName}
        </span>
      </td>

      {/* Status */}
      <td style={{ padding: '0.875rem 1.25rem', verticalAlign: 'middle' }}>
        <StatusBadge status={document.status} />
      </td>

      {/* Pages — not in Document type currently, show dash */}
      <td style={{ padding: '0.875rem 1.25rem', verticalAlign: 'middle', fontSize: '0.875rem', color: 'var(--color-gray-cool)' }}>
        {(document as any).pageCount ?? '—'}
      </td>

      {/* Chunks */}
      <td style={{ padding: '0.875rem 1.25rem', verticalAlign: 'middle', fontSize: '0.875rem', color: 'var(--color-gray-cool)' }}>
        {(document as any).chunkCount ?? '—'}
      </td>

      {/* Date */}
      <td style={{ padding: '0.875rem 1.25rem', verticalAlign: 'middle', fontSize: '0.875rem', color: 'var(--color-gray-cool)', whiteSpace: 'nowrap' }}>
        {new Date(document.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
      </td>

      {/* Actions */}
      <td style={{ padding: '0.875rem 1.25rem', verticalAlign: 'middle', textAlign: 'right' }}>
        <button
          ref={menuButtonRef}
          onClick={() => setShowMenu(!showMenu)}
          style={{
            padding: '0.25rem',
            borderRadius: '4px',
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            color: 'var(--color-gray-cool)',
            opacity: 0,
            transition: 'opacity 150ms, background-color 150ms',
          }}
          className="group-hover:opacity-100"
          onMouseEnter={e => { e.currentTarget.style.opacity = '1'; e.currentTarget.style.backgroundColor = 'var(--color-stone)'; }}
          onMouseLeave={e => { e.currentTarget.style.backgroundColor = 'transparent'; }}
        >
          <MoreVertical size={16} />
        </button>

        {showMenu && menuPosition && typeof window !== 'undefined' && createPortal(
          <>
            <div
              style={{ position: 'fixed', inset: 0, zIndex: 100 }}
              onClick={() => setShowMenu(false)}
            />
            <div
              style={{
                position: 'fixed',
                zIndex: 101,
                width: '10rem',
                borderRadius: '6px',
                border: '1px solid var(--color-stone)',
                background: 'var(--color-cream)',
                boxShadow: 'none',
                overflow: 'hidden',
                top: `${menuPosition.top}px`,
                left: `${Math.max(8, menuPosition.left)}px`,
              }}
            >
              <button
                onClick={() => { onEdit(document); setShowMenu(false); }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.625rem 1rem',
                  fontSize: '0.8125rem',
                  color: 'var(--color-charcoal)',
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'background-color 120ms',
                  fontFamily: 'Satoshi, sans-serif',
                }}
                onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--color-sand)')}
                onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <Edit size={13} />
                Edit Metadata
              </button>
              <button
                onClick={() => { onDelete(document); setShowMenu(false); }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.625rem 1rem',
                  fontSize: '0.8125rem',
                  color: '#dc2626',
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'background-color 120ms',
                  borderTop: '1px solid var(--color-stone)',
                  fontFamily: 'Satoshi, sans-serif',
                }}
                onMouseEnter={e => (e.currentTarget.style.backgroundColor = '#fef2f2')}
                onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                <Trash2 size={13} />
                Delete
              </button>
            </div>
          </>,
          globalThis.document.body
        )}
      </td>
    </tr>
  );
}
