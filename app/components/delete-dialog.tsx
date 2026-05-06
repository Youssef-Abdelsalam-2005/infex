'use client';

import { useState } from 'react';
import { X, AlertTriangle, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface DeleteDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  message: string;
  onConfirm: () => Promise<void>;
  itemName?: string;
}

export function DeleteDialog({
  open,
  onClose,
  title,
  message,
  onConfirm,
  itemName,
}: DeleteDialogProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleConfirm = async () => {
    setLoading(true);
    setError(null);

    try {
      await onConfirm();
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to delete');
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div
        className="w-full max-w-md rounded-[6px] border"
        style={{ background: 'var(--color-cream)', borderColor: 'var(--color-stone)' }}
      >
        <div
          className="flex items-center justify-between border-b px-6 py-4"
          style={{ borderColor: 'var(--color-stone)' }}
        >
          <h2 className="text-base font-semibold" style={{ color: 'var(--color-charcoal)' }}>
            {title}
          </h2>
          <button
            onClick={onClose}
            className="rounded-[4px] p-1.5 transition-colors hover:bg-[var(--color-sand)]"
          >
            <X className="h-4 w-4" style={{ color: '#9E9589' }} />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-start gap-4">
            <div
              className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-[6px] border"
              style={{ background: '#FEF2F2', borderColor: '#FECACA' }}
            >
              <AlertTriangle className="h-4 w-4" style={{ color: '#DC2626' }} />
            </div>
            <div className="flex-1">
              <p className="text-sm leading-relaxed" style={{ color: '#6B6560' }}>
                {message}
              </p>
              {itemName && (
                <p className="mt-2 text-sm font-semibold" style={{ color: 'var(--color-charcoal)' }}>
                  {itemName}
                </p>
              )}
            </div>
          </div>

          {error && (
            <div
              className="rounded-[4px] border px-4 py-3 text-sm"
              style={{ background: '#FEF2F2', borderColor: '#FECACA', color: '#DC2626' }}
            >
              {error}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-[4px] border px-4 py-2 text-sm font-medium transition-colors hover:bg-[var(--color-sand)]"
              style={{ borderColor: 'var(--color-stone)', color: '#6B6560' }}
            >
              Cancel
            </button>
            <button
              onClick={handleConfirm}
              disabled={loading}
              className={cn(
                'flex items-center gap-2 rounded-[4px] px-5 py-2 text-sm font-medium transition-colors',
                'disabled:opacity-40 disabled:cursor-not-allowed'
              )}
              style={{ background: '#DC2626', color: '#fff' }}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Deleting...
                </>
              ) : (
                'Delete'
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
