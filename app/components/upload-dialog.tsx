'use client';

import { useState, useRef, useEffect } from 'react';
import { X, Upload, File as FileIcon, CloudUpload, Loader2, CheckCircle } from 'lucide-react';
import { uploadFiles, getCollections, type Collection } from '@/lib/api';
import { cn } from '@/lib/utils';

interface UploadDialogProps {
  open: boolean;
  onClose: () => void;
  defaultCollectionId?: string;
  onSuccess?: () => void;
}

export function UploadDialog({ open, onClose, defaultCollectionId, onSuccess }: UploadDialogProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [collectionId, setCollectionId] = useState<string>(defaultCollectionId || '');
  const [collections, setCollections] = useState<Collection[]>([]);
  const [metadata, setMetadata] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    if (open && collections.length === 0) {
      loadCollections();
    }
  }, [open]);

  useEffect(() => {
    if (defaultCollectionId) {
      setCollectionId(defaultCollectionId);
    }
  }, [defaultCollectionId]);

  useEffect(() => {
    if (open) {
      setSuccess(false);
      setError(null);
    }
  }, [open]);

  const loadCollections = async () => {
    try {
      const data = await getCollections();
      setCollections(data.collections);
    } catch (err) {
      console.error('Failed to load collections:', err);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      setFiles(Array.from(e.dataTransfer.files));
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setFiles(Array.from(e.target.files));
    }
  };

  const removeFile = (index: number) => {
    setFiles(files.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (files.length === 0) {
      setError('Please select at least one file');
      return;
    }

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

      if (!collectionId) {
        const confirmed = confirm('No collection selected. These documents will not be associated with any collection. Continue?');
        if (!confirmed) {
          setLoading(false);
          return;
        }
      }

      const collection = collections.find(c => c.id === collectionId);
      await uploadFiles(files, collection?.name, parsedMetadata);

      setSuccess(true);
      setTimeout(() => {
        setFiles([]);
        setMetadata('');
        setSuccess(false);
        onSuccess?.();
        onClose();
      }, 1200);
    } catch (err: any) {
      setError(err.message || 'Failed to upload files');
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
        className="w-full max-w-md rounded-[6px] border"
        style={{ background: 'var(--color-cream)', borderColor: 'var(--color-stone)' }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-6 py-4"
          style={{ borderColor: 'var(--color-stone)' }}
        >
          <div className="flex items-center gap-2">
            <CloudUpload className="h-4 w-4" style={{ color: 'var(--color-amber)' }} />
            <h2 className="text-base font-semibold" style={{ color: 'var(--color-charcoal)' }}>
              Upload Documents
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-[4px] p-1.5 transition-colors hover:bg-[var(--color-sand)]"
          >
            <X className="h-4 w-4" style={{ color: '#9E9589' }} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Drop zone */}
          <div
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            className="rounded-[6px] border-2 border-dashed p-8 text-center transition-colors"
            style={{
              borderColor: dragActive ? 'var(--color-amber)' : 'var(--color-stone)',
              background: dragActive ? 'var(--color-sand)' : 'transparent',
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              multiple
              onChange={handleFileSelect}
              className="hidden"
              accept=".pdf,.txt,.md,.docx"
            />

            {files.length === 0 ? (
              <div className="space-y-3">
                <div
                  className="mx-auto flex h-10 w-10 items-center justify-center rounded-[6px]"
                  style={{ background: 'var(--color-sand)', border: '1px solid var(--color-stone)' }}
                >
                  <Upload className="h-5 w-5" style={{ color: 'var(--color-amber)' }} />
                </div>
                <div className="text-sm" style={{ color: '#6B6560' }}>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="font-medium transition-colors"
                    style={{ color: 'var(--color-amber)' }}
                  >
                    Click to upload
                  </button>
                  <span> or drag and drop</span>
                </div>
                <p className="text-xs" style={{ color: '#9E9589' }}>PDF, TXT, Markdown, DOCX</p>
              </div>
            ) : (
              <div className="space-y-2 text-left">
                {files.map((file, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-3 rounded-[4px] border px-3 py-2 text-sm"
                    style={{ background: 'var(--color-sand)', borderColor: 'var(--color-stone)' }}
                  >
                    <div className="flex items-center gap-2">
                      <FileIcon className="h-4 w-4 flex-shrink-0" style={{ color: 'var(--color-amber)' }} />
                      <span className="font-medium truncate" style={{ color: 'var(--color-charcoal)' }}>
                        {file.name}
                      </span>
                      <span className="text-xs flex-shrink-0" style={{ color: '#9E9589' }}>
                        ({(file.size / 1024).toFixed(1)} KB)
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeFile(idx)}
                      className="flex-shrink-0 p-0.5 rounded transition-colors hover:bg-[var(--color-stone)]"
                    >
                      <X className="h-3 w-3" style={{ color: '#9E9589' }} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="mt-2 text-sm font-medium"
                  style={{ color: 'var(--color-amber)' }}
                >
                  + Add more files
                </button>
              </div>
            )}
          </div>

          {/* Collection */}
          <div>
            <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--color-charcoal)' }}>
              Collection
            </label>
            <select
              value={collectionId}
              onChange={(e) => setCollectionId(e.target.value)}
              className={controlClass}
              style={{ borderColor: 'var(--color-stone)', color: 'var(--color-charcoal)' }}
            >
              <option value="">No collection</option>
              {collections.map((col) => (
                <option key={col.id} value={col.id}>{col.name}</option>
              ))}
            </select>
          </div>

          {/* Metadata */}
          <div>
            <label className="block text-sm font-medium mb-1.5" style={{ color: 'var(--color-charcoal)' }}>
              Metadata{' '}
              <span className="font-normal" style={{ color: '#9E9589' }}>(JSON, optional)</span>
            </label>
            <textarea
              value={metadata}
              onChange={(e) => setMetadata(e.target.value)}
              placeholder='{"key": "value"}'
              className={controlClass + ' font-mono resize-none'}
              style={{ borderColor: 'var(--color-stone)', color: 'var(--color-charcoal)' }}
              rows={3}
            />
          </div>

          {/* Error */}
          {error && (
            <div
              className="rounded-[4px] border px-4 py-3 text-sm"
              style={{ background: '#FEF2F2', borderColor: '#FECACA', color: '#DC2626' }}
            >
              {error}
            </div>
          )}

          {/* Actions */}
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
              disabled={loading || files.length === 0 || success}
              className={cn(
                'flex items-center gap-2 rounded-[4px] px-5 py-2 text-sm font-medium transition-colors',
                'disabled:opacity-40 disabled:cursor-not-allowed'
              )}
              style={{
                background: success ? '#059669' : 'var(--color-amber)',
                color: '#fff',
              }}
            >
              {success ? (
                <>
                  <CheckCircle className="h-4 w-4" />
                  Uploaded!
                </>
              ) : loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Uploading...
                </>
              ) : (
                'Upload'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
