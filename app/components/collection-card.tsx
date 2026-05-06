'use client';

import Link from 'next/link';
import { MoreVertical, Edit, Trash2 } from 'lucide-react';
import { type Collection } from '@/lib/api';
import { useState } from 'react';

interface CollectionCardProps {
  collection: Collection;
  onEdit: (collection: Collection) => void;
  onDelete: (collection: Collection) => void;
}

export function CollectionCard({ collection, onEdit, onDelete }: CollectionCardProps) {
  const [showMenu, setShowMenu] = useState(false);
  const docCount = collection.document_count || 0;

  return (
    <div
      className="bg-[var(--card)] border border-[var(--border)] rounded-[6px] p-6 hover:bg-[var(--color-sand)] transition-colors cursor-pointer"
      style={{
        background: '#fff',
        border: '1px solid var(--color-stone)',
        borderRadius: '6px',
        padding: '24px',
        position: 'relative',
        transition: 'background 0.15s, border-color 0.15s',
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLDivElement).style.background = 'var(--color-sand)';
        (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--color-amber)';
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLDivElement).style.background = '#fff';
        (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--color-stone)';
      }}
    >
      {/* Label */}
      <div className="label-caps mb-3" style={{ color: 'var(--color-gray-light)' }}>
        Collection
      </div>

      {/* Name + menu */}
      <div className="flex items-start justify-between mb-1">
        <h3
          className="text-lg font-semibold"
          style={{ color: 'var(--color-charcoal)', fontFamily: 'Satoshi, sans-serif', fontWeight: 700, lineHeight: 1.3 }}
        >
          {collection.name}
        </h3>

        {/* Context menu */}
        <div style={{ position: 'relative', zIndex: 10, flexShrink: 0 }}>
          <button
            onClick={(e) => { e.preventDefault(); setShowMenu(!showMenu); }}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: '2px 4px',
              color: 'var(--color-gray-cool)',
              borderRadius: '4px',
            }}
          >
            <MoreVertical size={15} />
          </button>

          {showMenu && (
            <>
              <div
                style={{ position: 'fixed', inset: 0, zIndex: 10 }}
                onClick={() => setShowMenu(false)}
              />
              <div
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 28,
                  zIndex: 20,
                  width: 160,
                  background: '#fff',
                  border: '1px solid var(--color-stone)',
                  borderRadius: '6px',
                  overflow: 'hidden',
                }}
              >
                <button
                  onClick={(e) => { e.preventDefault(); onEdit(collection); setShowMenu(false); }}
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
                  Edit
                </button>
                <button
                  onClick={(e) => { e.preventDefault(); onDelete(collection); setShowMenu(false); }}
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
                  Delete
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Description */}
      <p
        className="text-sm text-[var(--color-gray-cool)] mb-4 line-clamp-2"
        style={{ color: 'var(--color-gray-cool)', fontSize: '0.875rem', lineHeight: 1.5, minHeight: 40 }}
      >
        {collection.description || 'No description'}
      </p>

      {/* Footer */}
      <div className="flex items-center justify-between">
        <span className="text-xs text-[var(--color-gray-light)]" style={{ fontSize: '0.75rem', color: 'var(--color-gray-light)' }}>
          {docCount} document{docCount !== 1 ? 's' : ''}
        </span>
        <span className="badge badge-success">Ready</span>
      </div>

      {/* Date */}
      <div style={{ marginTop: 12, fontSize: '0.7rem', color: 'var(--color-gray-light)' }}>
        Created {new Date(collection.createdAt).toLocaleDateString()}
      </div>

      <Link
        href={`/collections/${collection.id}`}
        style={{ position: 'absolute', inset: 0, zIndex: 0 }}
        aria-label={`View ${collection.name}`}
      />
    </div>
  );
}
