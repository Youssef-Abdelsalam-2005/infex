'use client';

import { useState, useEffect } from 'react';
import { Key, Plus, Trash2, Copy, Check, Eye, EyeOff, AlertTriangle, Loader2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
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

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-md rounded-2xl bg-card border border-border shadow-2xl animate-scale-in">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="text-lg font-semibold text-foreground">Create API Key</h2>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 hover:bg-accent transition-colors"
          >
            <X className="h-5 w-5 text-muted-foreground" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label htmlFor="name" className="block text-sm font-medium text-foreground mb-1.5">
              Name
            </label>
            <input
              id="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Benchmark Testing"
              className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
              required
            />
          </div>

          <div>
            <label htmlFor="expires" className="block text-sm font-medium text-foreground mb-1.5">
              Expires in (days)
            </label>
            <input
              id="expires"
              type="number"
              value={expiresInDays}
              onChange={(e) => setExpiresInDays(e.target.value)}
              placeholder="Leave empty for no expiration"
              min="1"
              className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition-all"
            />
            <p className="text-xs text-muted-foreground mt-1">
              Optional. Leave empty for a key that never expires.
            </p>
          </div>

          {error && (
            <div className="flex items-center gap-2 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
              <AlertTriangle className="h-4 w-4" />
              {error}
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-input px-4 py-2.5 text-sm font-medium hover:bg-accent transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !name.trim()}
              className="flex-1 rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm animate-fade-in">
      <div className="w-full max-w-lg rounded-2xl bg-card border border-border shadow-2xl animate-scale-in">
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <h2 className="text-lg font-semibold text-foreground">API Key Created</h2>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 hover:bg-accent transition-colors"
          >
            <X className="h-5 w-5 text-muted-foreground" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-center gap-2 rounded-xl bg-amber-500/10 border border-amber-500/20 px-4 py-3 text-sm text-amber-600 dark:text-amber-400">
            <AlertTriangle className="h-4 w-4 flex-shrink-0" />
            <span>Copy this key now. You won't be able to see it again!</span>
          </div>

          <div>
            <label className="block text-sm font-medium text-foreground mb-1.5">
              {apiKey.name}
            </label>
            <div className="flex items-center gap-2">
              <div className="flex-1 rounded-xl border border-input bg-muted/50 px-4 py-2.5 font-mono text-sm break-all">
                {revealed ? apiKey.key : '•'.repeat(40)}
              </div>
              <button
                onClick={() => setRevealed(!revealed)}
                className="rounded-xl p-2.5 border border-input hover:bg-accent transition-colors"
                title={revealed ? 'Hide key' : 'Show key'}
              >
                {revealed ? (
                  <EyeOff className="h-4 w-4 text-muted-foreground" />
                ) : (
                  <Eye className="h-4 w-4 text-muted-foreground" />
                )}
              </button>
              <button
                onClick={handleCopy}
                className={cn(
                  'rounded-xl p-2.5 border border-input transition-colors',
                  copied ? 'bg-green-500/10 border-green-500/30' : 'hover:bg-accent'
                )}
                title="Copy to clipboard"
              >
                {copied ? (
                  <Check className="h-4 w-4 text-green-500" />
                ) : (
                  <Copy className="h-4 w-4 text-muted-foreground" />
                )}
              </button>
            </div>
          </div>

          <div className="rounded-xl bg-muted/30 p-4 space-y-2">
            <p className="text-sm font-medium text-foreground">Usage</p>
            <code className="block text-xs bg-background rounded-lg p-3 text-muted-foreground overflow-x-auto">
              curl -H "Authorization: Bearer {apiKey.keyPrefix}" \<br />
              &nbsp;&nbsp;{process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000'}/api/v1/collections
            </code>
          </div>

          <button
            onClick={onClose}
            className="w-full rounded-xl bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function ApiKeyRow({
  apiKey,
  onDelete,
}: {
  apiKey: ApiKey;
  onDelete: (id: string) => void;
}) {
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

  return (
    <div className="flex items-center gap-4 rounded-xl border border-border bg-card/50 p-4 hover:bg-card transition-colors">
      <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0">
        <Key className="h-5 w-5 text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-foreground truncate">{apiKey.name}</p>
        <p className="text-xs text-muted-foreground font-mono">{apiKey.keyPrefix}</p>
      </div>
      <div className="text-right hidden sm:block">
        <p className="text-xs text-muted-foreground">
          Created {new Date(apiKey.createdAt).toLocaleDateString()}
        </p>
        {apiKey.lastUsedAt && (
          <p className="text-xs text-muted-foreground">
            Last used {new Date(apiKey.lastUsedAt).toLocaleDateString()}
          </p>
        )}
        {apiKey.expiresAt && (
          <p className={cn(
            'text-xs',
            new Date(apiKey.expiresAt) < new Date() ? 'text-destructive' : 'text-muted-foreground'
          )}>
            {new Date(apiKey.expiresAt) < new Date() ? 'Expired' : `Expires ${new Date(apiKey.expiresAt).toLocaleDateString()}`}
          </p>
        )}
      </div>
      <button
        onClick={handleDelete}
        disabled={deleting}
        className="rounded-xl p-2 hover:bg-destructive/10 hover:text-destructive transition-colors disabled:opacity-50"
        title="Delete API key"
      >
        {deleting ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Trash2 className="h-4 w-4" />
        )}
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
    setApiKeys((prev) => [
      {
        id: key.id,
        name: key.name,
        keyPrefix: key.keyPrefix,
        lastUsedAt: key.lastUsedAt,
        expiresAt: key.expiresAt,
        createdAt: key.createdAt,
      },
      ...prev,
    ]);
  };

  const handleKeyDeleted = (id: string) => {
    setApiKeys((prev) => prev.filter((k) => k.id !== id));
  };

  return (
    <div className="min-h-screen pb-8">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-foreground mb-2">Settings</h1>
          <p className="text-muted-foreground">Manage your account and API access</p>
        </div>

        {/* API Keys Section */}
        <div className="rounded-2xl border border-border bg-card shadow-sm">
          <div className="flex items-center justify-between border-b border-border px-6 py-4">
            <div>
              <h2 className="text-lg font-semibold text-foreground">API Keys</h2>
              <p className="text-sm text-muted-foreground">
                Create keys to access the API programmatically
              </p>
            </div>
            <button
              onClick={() => setCreateDialogOpen(true)}
              className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors flex items-center gap-2"
            >
              <Plus className="h-4 w-4" />
              Create Key
            </button>
          </div>

          <div className="p-6">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : error ? (
              <div className="flex items-center justify-center gap-2 py-12 text-destructive">
                <AlertTriangle className="h-5 w-5" />
                <span>{error}</span>
              </div>
            ) : apiKeys.length === 0 ? (
              <div className="text-center py-12">
                <div className="h-12 w-12 rounded-xl bg-muted/50 flex items-center justify-center mx-auto mb-4">
                  <Key className="h-6 w-6 text-muted-foreground" />
                </div>
                <h3 className="text-sm font-medium text-foreground mb-1">No API keys yet</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  Create an API key to start accessing the API
                </p>
                <button
                  onClick={() => setCreateDialogOpen(true)}
                  className="rounded-xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90 transition-colors"
                >
                  Create your first key
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {apiKeys.map((key) => (
                  <ApiKeyRow key={key.id} apiKey={key} onDelete={handleKeyDeleted} />
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Usage Instructions */}
        <div className="mt-6 rounded-2xl border border-border bg-card shadow-sm p-6">
          <h3 className="text-sm font-semibold text-foreground mb-3">Using API Keys</h3>
          <p className="text-sm text-muted-foreground mb-4">
            Include your API key in the Authorization header of your requests:
          </p>
          <code className="block text-xs bg-muted rounded-xl p-4 text-muted-foreground overflow-x-auto">
            Authorization: Bearer infex_your_api_key_here
          </code>
          <p className="text-xs text-muted-foreground mt-3">
            For benchmarking, set the <code className="bg-muted px-1 py-0.5 rounded">INFEX_API_KEY</code> environment variable.
          </p>
        </div>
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
