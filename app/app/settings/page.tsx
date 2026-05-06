'use client';

import { useState, useEffect } from 'react';
import { Key, Plus, Trash2, Copy, Check, Eye, EyeOff, AlertTriangle, Loader2, X } from 'lucide-react';
import { getApiKeys, createApiKey, deleteApiKey, ApiKey, ApiKeyWithSecret } from '@/lib/api';

interface CreateKeyDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: (key: ApiKeyWithSecret) => void;
}

function CreateKeyDialog({ open, onClose, onCreated }: CreateKeyDialogProps) {
  const [name, setName] = useState('');
  const [expiresInDays, setExpiresInDays] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const result = await createApiKey({
        name: name.trim(),
        expiresInDays: expiresInDays ? parseInt(expiresInDays) : undefined,
      });
      onCreated(result.apiKey);
      setName('');
      setExpiresInDays('');
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to create API key');
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  const inputStyle: React.CSSProperties = {
    width: '100%',
    borderRadius: '4px',
    border: '1px solid var(--color-stone)',
    background: 'var(--color-cream)',
    padding: '0.5rem 0.75rem',
    fontSize: '0.875rem',
    color: 'var(--color-charcoal)',
    outline: 'none',
    boxSizing: 'border-box',
    fontFamily: 'Satoshi, sans-serif',
    transition: 'border-color 150ms',
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 50,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(26,26,26,0.45)',
    }}>
      <div style={{
        width: '100%', maxWidth: '28rem',
        borderRadius: '6px',
        border: '1px solid var(--color-stone)',
        background: 'var(--color-cream)',
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          borderBottom: '1px solid var(--color-stone)',
          padding: '1rem 1.5rem',
        }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--color-charcoal)', fontFamily: 'Satoshi, sans-serif' }}>
            Create API Key
          </h2>
          <button
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--color-gray-cool)', padding: '0.25rem', borderRadius: '4px' }}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label className="label-caps" style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--color-gray-cool)' }}>
              Name
            </label>
            <input
              type="text"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="e.g., Benchmark Testing"
              style={inputStyle}
              onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-amber)')}
              onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-stone)')}
              required
            />
          </div>

          <div>
            <label className="label-caps" style={{ display: 'block', marginBottom: '0.5rem', color: 'var(--color-gray-cool)' }}>
              Expires in (days)
            </label>
            <input
              type="number"
              value={expiresInDays}
              onChange={e => setExpiresInDays(e.target.value)}
              placeholder="Leave empty for no expiration"
              min="1"
              style={inputStyle}
              onFocus={e => (e.currentTarget.style.borderColor = 'var(--color-amber)')}
              onBlur={e => (e.currentTarget.style.borderColor = 'var(--color-stone)')}
            />
            <p style={{ fontSize: '0.75rem', color: 'var(--color-gray-cool)', marginTop: '0.375rem' }}>
              Optional. Leave empty for a key that never expires.
            </p>
          </div>

          {error && (
            <div style={{
              display: 'flex', alignItems: 'center', gap: '0.5rem',
              background: 'var(--color-amber-light)',
              border: '1px solid var(--color-amber)',
              borderRadius: '4px',
              padding: '0.625rem 0.875rem',
              fontSize: '0.875rem',
              color: 'var(--color-amber-deep)',
            }}>
              <AlertTriangle size={15} />
              {error}
            </div>
          )}

          <div style={{ display: 'flex', gap: '0.75rem', paddingTop: '0.5rem' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                flex: 1, borderRadius: '4px', border: '1px solid var(--color-stone)',
                background: 'transparent', padding: '0.5rem', fontSize: '0.875rem',
                fontWeight: 500, cursor: 'pointer', color: 'var(--color-charcoal)',
                transition: 'background-color 150ms', fontFamily: 'Satoshi, sans-serif',
              }}
              onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--color-sand)')}
              onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'transparent')}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !name.trim()}
              style={{
                flex: 1, borderRadius: '4px', border: 'none',
                backgroundColor: 'var(--color-amber)', color: '#fff',
                padding: '0.5rem', fontSize: '0.875rem', fontWeight: 600,
                cursor: loading || !name.trim() ? 'not-allowed' : 'pointer',
                opacity: loading || !name.trim() ? 0.6 : 1,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.375rem',
                transition: 'background-color 150ms', fontFamily: 'Satoshi, sans-serif',
              }}
              onMouseEnter={e => { if (!loading && name.trim()) e.currentTarget.style.backgroundColor = 'var(--color-amber-deep)'; }}
              onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'var(--color-amber)')}
            >
              {loading ? <Loader2 size={15} className="animate-spin" /> : <Plus size={15} />}
              Create Key
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface KeyRevealDialogProps {
  apiKey: ApiKeyWithSecret | null;
  onClose: () => void;
}

function KeyRevealDialog({ apiKey, onClose }: KeyRevealDialogProps) {
  const [copied, setCopied] = useState(false);
  const [revealed, setRevealed] = useState(false);

  const handleCopy = async () => {
    if (!apiKey) return;
    await navigator.clipboard.writeText(apiKey.key);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!apiKey) return null;

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 50,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(26,26,26,0.45)',
    }}>
      <div style={{
        width: '100%', maxWidth: '32rem',
        borderRadius: '6px',
        border: '1px solid var(--color-stone)',
        background: 'var(--color-cream)',
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          borderBottom: '1px solid var(--color-stone)',
          padding: '1rem 1.5rem',
        }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--color-charcoal)', fontFamily: 'Satoshi, sans-serif' }}>
            API Key Created
          </h2>
          <button
            onClick={onClose}
            style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: 'var(--color-gray-cool)', padding: '0.25rem', borderRadius: '4px' }}
          >
            <X size={18} />
          </button>
        </div>

        <div style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{
            display: 'flex', alignItems: 'center', gap: '0.5rem',
            background: 'var(--color-amber-light)',
            border: '1px solid var(--color-amber)',
            borderRadius: '4px',
            padding: '0.625rem 0.875rem',
            fontSize: '0.8125rem',
            color: 'var(--color-amber-deep)',
          }}>
            <AlertTriangle size={14} style={{ flexShrink: 0 }} />
            Copy this key now. You won&apos;t be able to see it again.
          </div>

          <div>
            <p className="label-caps" style={{ marginBottom: '0.5rem', color: 'var(--color-gray-cool)' }}>
              {apiKey.name}
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <div style={{
                flex: 1, borderRadius: '4px', border: '1px solid var(--color-stone)',
                background: 'var(--color-sand)', padding: '0.5rem 0.75rem',
                fontFamily: 'var(--font-geist-mono, monospace)', fontSize: '0.8125rem',
                color: 'var(--color-charcoal)', overflowWrap: 'break-word', wordBreak: 'break-all',
              }}>
                {revealed ? apiKey.key : '•'.repeat(40)}
              </div>
              <button
                onClick={() => setRevealed(!revealed)}
                title={revealed ? 'Hide key' : 'Show key'}
                style={{
                  padding: '0.5rem', borderRadius: '4px', border: '1px solid var(--color-stone)',
                  background: 'transparent', cursor: 'pointer', color: 'var(--color-gray-cool)',
                  transition: 'background-color 150ms', flexShrink: 0,
                }}
                onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--color-sand)')}
                onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'transparent')}
              >
                {revealed ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
              <button
                onClick={handleCopy}
                title="Copy to clipboard"
                style={{
                  padding: '0.5rem', borderRadius: '4px',
                  border: `1px solid ${copied ? 'var(--color-amber)' : 'var(--color-stone)'}`,
                  background: copied ? 'var(--color-amber-light)' : 'transparent',
                  cursor: 'pointer', color: copied ? 'var(--color-amber)' : 'var(--color-gray-cool)',
                  transition: 'all 150ms', flexShrink: 0,
                }}
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
              </button>
            </div>
          </div>

          <div style={{ borderRadius: '4px', background: 'var(--color-sand)', border: '1px solid var(--color-stone)', padding: '0.875rem' }}>
            <p className="label-caps" style={{ color: 'var(--color-gray-cool)', marginBottom: '0.5rem' }}>Usage</p>
            <code style={{
              display: 'block', fontSize: '0.75rem',
              fontFamily: 'var(--font-geist-mono, monospace)',
              color: 'var(--color-charcoal)', overflowX: 'auto', whiteSpace: 'pre',
            }}>
              {`curl -H "Authorization: Bearer ${apiKey.keyPrefix}" \\\n  ${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/api/v1/collections`}
            </code>
          </div>

          <button
            onClick={onClose}
            style={{
              borderRadius: '4px', border: 'none',
              backgroundColor: 'var(--color-amber)', color: '#fff',
              padding: '0.5rem 1rem', fontSize: '0.875rem', fontWeight: 600,
              cursor: 'pointer', transition: 'background-color 150ms', fontFamily: 'Satoshi, sans-serif',
            }}
            onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--color-amber-deep)')}
            onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'var(--color-amber)')}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function ApiKeyRow({ apiKey, onDelete }: { apiKey: ApiKey; onDelete: (id: string) => void }) {
  const [deleting, setDeleting] = useState(false);

  const handleDelete = async () => {
    if (!confirm(`Delete API key "${apiKey.name}"? This cannot be undone.`)) return;
    setDeleting(true);
    try {
      await deleteApiKey(apiKey.id);
      onDelete(apiKey.id);
    } catch (err) {
      console.error('Failed to delete:', err);
    } finally {
      setDeleting(false);
    }
  };

  const isExpired = apiKey.expiresAt && new Date(apiKey.expiresAt) < new Date();

  return (
    <div
      style={{
        display: 'flex', alignItems: 'center', gap: '1rem',
        padding: '0.875rem 1.25rem',
        borderBottom: '1px solid var(--color-stone)',
        transition: 'background-color 150ms',
      }}
      onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--color-sand)')}
      onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'transparent')}
    >
      <div style={{
        width: '2rem', height: '2rem', borderRadius: '4px',
        background: 'var(--color-amber-light)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
      }}>
        <Key size={14} color="var(--color-amber)" />
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: '0.875rem', fontWeight: 500, color: 'var(--color-charcoal)', fontFamily: 'Satoshi, sans-serif', marginBottom: '0.125rem' }}>
          {apiKey.name}
        </p>
        <p style={{ fontSize: '0.75rem', color: 'var(--color-gray-cool)', fontFamily: 'var(--font-geist-mono, monospace)' }}>
          {apiKey.keyPrefix}
        </p>
      </div>

      <div style={{ textAlign: 'right', display: 'none' }} className="sm:block">
        <p style={{ fontSize: '0.75rem', color: 'var(--color-gray-cool)' }}>
          Created {new Date(apiKey.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
        </p>
        {apiKey.lastUsedAt && (
          <p style={{ fontSize: '0.75rem', color: 'var(--color-gray-cool)', marginTop: '0.125rem' }}>
            Last used {new Date(apiKey.lastUsedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
          </p>
        )}
        {apiKey.expiresAt && (
          <p style={{ fontSize: '0.75rem', color: isExpired ? '#dc2626' : 'var(--color-gray-cool)', marginTop: '0.125rem' }}>
            {isExpired ? 'Expired' : `Expires ${new Date(apiKey.expiresAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`}
          </p>
        )}
      </div>

      <button
        onClick={handleDelete}
        disabled={deleting}
        title="Delete API key"
        style={{
          padding: '0.375rem', borderRadius: '4px', border: 'none',
          background: 'transparent', cursor: deleting ? 'not-allowed' : 'pointer',
          color: 'var(--color-gray-cool)', opacity: deleting ? 0.5 : 1,
          transition: 'color 150ms, background-color 150ms',
        }}
        onMouseEnter={e => { if (!deleting) { e.currentTarget.style.color = '#dc2626'; e.currentTarget.style.backgroundColor = '#fef2f2'; } }}
        onMouseLeave={e => { e.currentTarget.style.color = 'var(--color-gray-cool)'; e.currentTarget.style.backgroundColor = 'transparent'; }}
      >
        {deleting ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
      </button>
    </div>
  );
}

export default function SettingsPage() {
  const [apiKeys, setApiKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newlyCreatedKey, setNewlyCreatedKey] = useState<ApiKeyWithSecret | null>(null);

  useEffect(() => {
    loadApiKeys();
  }, []);

  const loadApiKeys = async () => {
    try {
      const data = await getApiKeys();
      setApiKeys(data.apiKeys);
    } catch (err: any) {
      setError(err.message || 'Failed to load API keys');
    } finally {
      setLoading(false);
    }
  };

  const handleKeyCreated = (key: ApiKeyWithSecret) => {
    setNewlyCreatedKey(key);
    setApiKeys(prev => [
      { id: key.id, name: key.name, keyPrefix: key.keyPrefix, lastUsedAt: key.lastUsedAt, expiresAt: key.expiresAt, createdAt: key.createdAt },
      ...prev,
    ]);
  };

  const handleKeyDeleted = (id: string) => {
    setApiKeys(prev => prev.filter(k => k.id !== id));
  };

  return (
    <div style={{ padding: '2rem', maxWidth: '48rem', margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: '2.5rem' }}>
        <h1 style={{ fontFamily: 'Satoshi, sans-serif', fontWeight: 700, fontSize: '1.75rem', color: 'var(--color-charcoal)', letterSpacing: '-0.02em', marginBottom: '0.375rem' }}>
          Settings
        </h1>
        <p style={{ fontSize: '0.875rem', color: 'var(--color-gray-cool)' }}>
          Manage your account and API access
        </p>
      </div>

      {/* API Keys Section */}
      <div style={{
        borderRadius: '6px',
        border: '1px solid var(--color-stone)',
        background: 'var(--color-cream)',
        overflow: 'hidden',
      }}>
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          borderBottom: '1px solid var(--color-stone)',
          padding: '1rem 1.25rem',
          background: 'var(--color-sand)',
        }}>
          <div>
            <p className="label-caps" style={{ color: 'var(--color-gray-cool)', marginBottom: '0.125rem' }}>
              API Keys
            </p>
            <p style={{ fontSize: '0.8125rem', color: 'var(--color-gray-cool)' }}>
              Create keys to access the API programmatically
            </p>
          </div>
          <button
            onClick={() => setCreateDialogOpen(true)}
            style={{
              display: 'flex', alignItems: 'center', gap: '0.375rem',
              backgroundColor: 'var(--color-amber)', color: '#fff',
              border: 'none', borderRadius: '4px',
              padding: '0.5rem 0.875rem', fontSize: '0.8125rem', fontWeight: 600,
              cursor: 'pointer', transition: 'background-color 150ms',
              fontFamily: 'Satoshi, sans-serif', whiteSpace: 'nowrap',
            }}
            onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--color-amber-deep)')}
            onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'var(--color-amber)')}
          >
            <Plus size={14} />
            Create API Key
          </button>
        </div>

        <div>
          {loading ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '3rem' }}>
              <Loader2 size={20} className="animate-spin" color="var(--color-gray-cool)" />
            </div>
          ) : error ? (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', padding: '3rem', color: '#dc2626', fontSize: '0.875rem' }}>
              <AlertTriangle size={16} />
              {error}
            </div>
          ) : apiKeys.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '3rem 2rem' }}>
              <div style={{
                width: '3rem', height: '3rem', borderRadius: '6px',
                background: 'var(--color-sand)', border: '1px solid var(--color-stone)',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                margin: '0 auto 1rem',
              }}>
                <Key size={20} color="var(--color-gray-cool)" />
              </div>
              <p style={{ fontWeight: 600, color: 'var(--color-charcoal)', marginBottom: '0.375rem', fontFamily: 'Satoshi, sans-serif', fontSize: '0.9375rem' }}>
                No API keys yet
              </p>
              <p style={{ fontSize: '0.875rem', color: 'var(--color-gray-cool)', marginBottom: '1.25rem' }}>
                Create an API key to start accessing the API
              </p>
              <button
                onClick={() => setCreateDialogOpen(true)}
                style={{
                  backgroundColor: 'var(--color-amber)', color: '#fff',
                  border: 'none', borderRadius: '4px',
                  padding: '0.5rem 1rem', fontSize: '0.875rem', fontWeight: 600,
                  cursor: 'pointer', transition: 'background-color 150ms',
                  fontFamily: 'Satoshi, sans-serif',
                }}
                onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'var(--color-amber-deep)')}
                onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'var(--color-amber)')}
              >
                Create your first key
              </button>
            </div>
          ) : (
            <div>
              {apiKeys.map(key => (
                <ApiKeyRow key={key.id} apiKey={key} onDelete={handleKeyDeleted} />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Usage Instructions */}
      <div style={{
        marginTop: '1.5rem',
        borderRadius: '6px',
        border: '1px solid var(--color-stone)',
        background: 'var(--color-cream)',
        padding: '1.25rem',
      }}>
        <p className="label-caps" style={{ color: 'var(--color-gray-cool)', marginBottom: '0.75rem' }}>
          Using API Keys
        </p>
        <p style={{ fontSize: '0.875rem', color: 'var(--color-gray-cool)', marginBottom: '0.75rem' }}>
          Include your API key in the Authorization header of your requests:
        </p>
        <code style={{
          display: 'block', fontSize: '0.8125rem',
          background: 'var(--color-sand)', borderRadius: '4px', border: '1px solid var(--color-stone)',
          padding: '0.75rem 1rem', color: 'var(--color-charcoal)',
          fontFamily: 'var(--font-geist-mono, monospace)', overflowX: 'auto',
        }}>
          Authorization: Bearer infex_your_api_key_here
        </code>
        <p style={{ fontSize: '0.75rem', color: 'var(--color-gray-cool)', marginTop: '0.75rem' }}>
          For benchmarking, set the{' '}
          <code style={{ background: 'var(--color-sand)', padding: '0.125rem 0.375rem', borderRadius: '3px', fontFamily: 'var(--font-geist-mono, monospace)', fontSize: '0.75rem' }}>
            INFEX_API_KEY
          </code>{' '}
          environment variable.
        </p>
      </div>

      <CreateKeyDialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
        onCreated={handleKeyCreated}
      />

      <KeyRevealDialog
        apiKey={newlyCreatedKey}
        onClose={() => setNewlyCreatedKey(null)}
      />
    </div>
  );
}
