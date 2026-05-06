'use client';

import { FileText, MoreVertical, Edit, Trash2, Clock, CheckCircle, XCircle, Loader } from 'lucide-react';
import { type Document } from '@/lib/api';
import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

interface DocumentRowProps {
  document: Document;
  onEdit: (document: Document) => void;
  onDelete: (document: Document) => void;
}

const statusConfig = {
  pending: { icon: Clock, label: 'Pending', dotColor: 'bg-amber-500', textColor: 'text-amber-600 dark:text-amber-400', bgColor: 'bg-amber-500/10' },
  processing: { icon: Loader, label: 'Processing', dotColor: 'bg-blue-500', textColor: 'text-blue-600 dark:text-blue-400', bgColor: 'bg-blue-500/10' },
  completed: { icon: CheckCircle, label: 'Completed', dotColor: 'bg-emerald-500', textColor: 'text-emerald-600 dark:text-emerald-400', bgColor: 'bg-emerald-500/10' },
  failed: { icon: XCircle, label: 'Failed', dotColor: 'bg-destructive', textColor: 'text-destructive', bgColor: 'bg-destructive/10' },
};

export function DocumentRow({ document, onEdit, onDelete }: DocumentRowProps) {
  const [showMenu, setShowMenu] = useState(false);
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const config = statusConfig[document.status];

  useEffect(() => {
    if (showMenu && menuButtonRef.current) {
      const rect = menuButtonRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      
      if (spaceBelow < 200) {
        setMenuPosition({ top: rect.top - 8, left: rect.right - 176 });
      } else {
        setMenuPosition({ top: rect.bottom + 8, left: rect.right - 176 });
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

  return (
    <tr className="group hover:bg-accent/30 transition-colors duration-150">
      <td className="px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
            <FileText className="h-4 w-4 text-primary" />
          </div>
          <div>
            <div className="font-medium text-sm text-foreground">{document.filename}</div>
            <div className="text-xs text-muted-foreground">{formatFileSize(document.fileSize)}</div>
          </div>
        </div>
      </td>
      
      <td className="px-6 py-4">
        <span className={cn(
          'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium',
          config.bgColor,
          config.textColor,
          document.status === 'processing' && 'animate-pulse-subtle'
        )}>
          <span className={cn('h-1.5 w-1.5 rounded-full', config.dotColor)} />
          {config.label}
        </span>
      </td>
      
      <td className="px-6 py-4">
        <div className="text-sm text-muted-foreground max-w-md truncate font-mono text-xs">
          {Object.keys(document.metadata || {}).length > 0
            ? JSON.stringify(document.metadata)
            : '—'}
        </div>
      </td>
      
      <td className="px-6 py-4 text-sm text-muted-foreground">
        {new Date(document.createdAt).toLocaleDateString()}
      </td>
      
      <td className="px-6 py-4 text-right">
        <button
          ref={menuButtonRef}
          onClick={() => setShowMenu(!showMenu)}
          className="rounded-lg p-1.5 hover:bg-accent opacity-0 group-hover:opacity-100 transition-all duration-200"
        >
          <MoreVertical className="h-4 w-4 text-muted-foreground" />
        </button>
        
        {showMenu && menuPosition && typeof window !== 'undefined' && createPortal(
          <>
            <div
              className="fixed inset-0 z-[100]"
              onClick={() => setShowMenu(false)}
            />
            <div
              className="fixed z-[101] w-44 rounded-xl border border-border bg-popover shadow-xl animate-scale-in overflow-hidden"
              style={{
                top: `${menuPosition.top}px`,
                left: `${Math.max(8, menuPosition.left)}px`,
              }}
            >
              <button
                onClick={() => {
                  onEdit(document);
                  setShowMenu(false);
                }}
                className="w-full flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-accent transition-colors"
              >
                <Edit className="h-3.5 w-3.5" />
                Edit Metadata
              </button>
              <button
                onClick={() => {
                  onDelete(document);
                  setShowMenu(false);
                }}
                className="w-full flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-destructive/10 text-destructive transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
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

