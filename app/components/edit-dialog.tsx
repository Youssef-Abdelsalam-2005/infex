'use client';

import { useState, useEffect } from 'react';
import { X, Save, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface EditDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  initialName?: string;
  initialMetadata?: Record<string, any>;
  onSave: (name: string, metadata: Record<string, any>) => Promise<void>;
  showName?: boolean;
}

export function EditDialog({
  open,
  onClose,
  title,
  initialName = '',
  initialMetadata = {},
  onSave,
  showName = true,
}: EditDialogProps) {
  const [name, setName] = useState(initialName);
  const [metadata, setMetadata] = useState(JSON.stringify(initialMetadata, null, 2));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setName(initialName);
      setMetadata(JSON.stringify(initialMetadata, null, 2));
      setError(null);
    }
  }, [open, initialName, initialMetadata]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      let parsedMetadata = {};
      if (metadata.trim()) {
        try {
          parsedMetadata = JSON.parse(metadata);
        } catch {
          setError('Invalid JSON metadata');
          setLoading(false);
          return;
        }
      }

      await onSave(name, parsedMetadata);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save');
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  const controlClass =
    'w-full rounded-[4px] border px-3 py-2.5 text-sm outline-none transition-colors ' +
    'bg-white focus:ring-2 focus:ring-[var(--color-amber)]/30 focus:border-[var(--color-amber)]';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
      <div
        className="w-full max-w-lg rounded-[6px] border"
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {showName && (
            <div>
              <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--color-charcoal)' }}>
                Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={controlClass}
                style={{ borderColor: 'var(--color-stone)', color: 'var(--color-charcoal)' }}
                required
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--color-charcoal)' }}>
              Metadata{' '}
              <span className="font-normal" style={{ color: '#9E9589' }}>(JSON)</span>
            </label>
            <textarea
              value={metadata}
              onChange={(e) => setMetadata(e.target.value)}
              className={controlClass + ' font-mono resize-none'}
              style={{ borderColor: 'var(--color-stone)', color: 'var(--color-charcoal)' }}
              rows={8}
            />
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
              type="submit"
              disabled={loading}
              className={cn(
                'flex items-center gap-2 rounded-[4px] px-5 py-2 text-sm font-medium transition-colors',
                'disabled:opacity-40 disabled:cursor-not-allowed'
              )}
              style={{ background: 'var(--color-amber)', color: '#fff' }}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Save
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
