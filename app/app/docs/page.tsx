'use client';

import { useState } from 'react';
import { Copy, Check, ChevronDown, Upload, FileText, Search, Folder, Key, Clock, Terminal } from 'lucide-react';
import { cn } from '@/lib/utils';

const endpointGroups = [
  {
    name: 'Ingest',
    icon: Upload,
    endpoints: [
      { id: 'ingest-upload', method: 'POST', path: '/api/v1/ingest', name: 'Upload documents', description: 'Upload files for processing and ingestion into the search index.' },
    ],
  },
  {
    name: 'Query',
    icon: Search,
    endpoints: [
      { id: 'query-search', method: 'POST', path: '/api/v1/query', name: 'Search documents', description: 'Semantic search with hybrid vector + keyword retrieval.' },
      { id: 'query-stream', method: 'POST', path: '/api/v1/query/stream', name: 'Stream search results', description: 'Server-sent events for real-time search results.' },
    ],
  },
  {
    name: 'Documents',
    icon: FileText,
    endpoints: [
      { id: 'documents-list', method: 'GET', path: '/api/v1/documents', name: 'List documents', description: 'Get all documents for the authenticated user.' },
      { id: 'documents-update', method: 'PATCH', path: '/api/v1/documents/{document_id}', name: 'Update document', description: 'Update document metadata.' },
      { id: 'documents-delete', method: 'DELETE', path: '/api/v1/documents/{document_id}', name: 'Delete document', description: 'Delete a document and all associated data.' },
    ],
  },
  {
    name: 'Collections',
    icon: Folder,
    endpoints: [
      { id: 'collections-list', method: 'GET', path: '/api/v1/collections', name: 'List collections', description: 'Get all collections for the authenticated user.' },
      { id: 'collections-create', method: 'POST', path: '/api/v1/collections', name: 'Create collection', description: 'Create a new document collection.' },
      { id: 'collections-get', method: 'GET', path: '/api/v1/collections/{id}', name: 'Get collection', description: 'Get collection details including document count.' },
      { id: 'collections-update', method: 'PATCH', path: '/api/v1/collections/{id}', name: 'Update collection', description: 'Update collection name, description, or metadata.' },
      { id: 'collections-delete', method: 'DELETE', path: '/api/v1/collections/{id}', name: 'Delete collection', description: 'Delete a collection and all its documents.' },
      { id: 'collections-documents', method: 'GET', path: '/api/v1/collections/{id}/documents', name: 'List collection documents', description: 'Get all documents in a specific collection.' },
    ],
  },
  {
    name: 'Jobs',
    icon: Clock,
    endpoints: [
      { id: 'jobs-get', method: 'GET', path: '/api/v1/jobs/{job_id}', name: 'Get job status', description: 'Check the processing status of an upload job.' },
    ],
  },
  {
    name: 'API Keys',
    icon: Key,
    endpoints: [
      { id: 'apikeys-list', method: 'GET', path: '/api/v1/api-keys', name: 'List API keys', description: 'Get all API keys for the authenticated user.' },
      { id: 'apikeys-create', method: 'POST', path: '/api/v1/api-keys', name: 'Create API key', description: 'Generate a new API key. The key is only shown once.' },
      { id: 'apikeys-delete', method: 'DELETE', path: '/api/v1/api-keys/{id}', name: 'Delete API key', description: 'Revoke an API key.' },
    ],
  },
];

interface EndpointSpec {
  request: {
    contentType: string | null;
    parameters?: Array<{ name: string; type: string; required: boolean; description: string }>;
    queryParams?: Array<{ name: string; type: string; required: boolean; description: string }>;
    body?: Record<string, unknown>;
  };
  responses: Record<string, { description: string; example?: Record<string, unknown> }>;
  curlExample: string;
}

interface Endpoint {
  id: string;
  method: string;
  path: string;
  name: string;
  description: string;
}

const endpointSpecs: Record<string, EndpointSpec> = {
  'ingest-upload': {
    request: {
      contentType: 'multipart/form-data',
      parameters: [
        { name: 'files', type: 'File[]', required: true, description: 'Files to upload (PDF, DOCX, TXT, MD)' },
        { name: 'collection', type: 'string', required: false, description: 'Collection name or ID' },
        { name: 'metadata', type: 'object', required: false, description: 'JSON metadata to attach to documents' },
        { name: 'chunking_strategy', type: 'string', required: false, description: 'recursive | fixed-size | semantic' },
      ],
    },
    responses: {
      '200': { description: 'Files queued successfully', example: { job_ids: ['550e8400-e29b-41d4-a716-446655440000'], status: 'queued', message: '1 file(s) queued for processing' } },
      '400': { description: 'No files provided' },
      '401': { description: 'Unauthorized' },
    },
    curlExample: `curl -X POST "https://api.infex.dev/api/v1/ingest" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -F "files=@document.pdf" \\
  -F "collection=my-collection" \\
  -F 'metadata={"author": "John"}'`,
  },
  'query-search': {
    request: {
      contentType: 'application/json',
      body: { query: 'search query text', collection: 'my-collection', filters: { key: 'value' }, top_k: 5 },
    },
    responses: {
      '200': {
        description: 'Search results',
        example: {
          results: [{ chunk: { id: 'chunk-uuid', content: 'Relevant text content...', index: 0 }, question: 'Generated question for this chunk', document: { id: 'doc-uuid', filename: 'document.pdf', metadata: { author: 'John' } }, score: 0.89, metadata: {} }],
        },
      },
    },
    curlExample: `curl -X POST "https://api.infex.dev/api/v1/query" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "What is machine learning?",
    "collection": "research-papers",
    "top_k": 5
  }'`,
  },
  'query-stream': {
    request: { contentType: 'application/json', body: { query: 'search query text', collection: 'my-collection', top_k: 5 } },
    responses: { '200': { description: 'SSE stream of results', example: { status: 'streaming', result: {} } } },
    curlExample: `curl -X POST "https://api.infex.dev/api/v1/query/stream" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -H "Accept: text/event-stream" \\
  -d '{"query": "AI research", "top_k": 3}'`,
  },
  'documents-list': {
    request: { contentType: null, queryParams: [{ name: 'collection_id', type: 'string', required: false, description: 'Filter by collection ID' }] },
    responses: {
      '200': {
        description: 'List of documents',
        example: { documents: [{ id: 'doc-uuid', filename: 'paper.pdf', mimeType: 'application/pdf', fileSize: 1024000, status: 'completed', metadata: {}, createdAt: '2024-01-15T10:00:00Z' }] },
      },
    },
    curlExample: `curl "https://api.infex.dev/api/v1/documents?collection_id=uuid" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
  },
  'documents-update': {
    request: { contentType: 'application/json', body: { metadata: { key: 'value' } } },
    responses: { '200': { description: 'Updated document' }, '404': { description: 'Document not found' } },
    curlExample: `curl -X PATCH "https://api.infex.dev/api/v1/documents/{document_id}" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"metadata": {"tags": ["important"]}}'`,
  },
  'documents-delete': {
    request: { contentType: null },
    responses: { '200': { description: 'Document deleted successfully' }, '404': { description: 'Document not found' } },
    curlExample: `curl -X DELETE "https://api.infex.dev/api/v1/documents/{document_id}" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
  },
  'collections-list': {
    request: { contentType: null },
    responses: {
      '200': {
        description: 'List of collections',
        example: { collections: [{ id: 'collection-uuid', name: 'research-papers', description: 'AI research papers', metadata: {}, createdAt: '2024-01-15T10:00:00Z' }] },
      },
    },
    curlExample: `curl "https://api.infex.dev/api/v1/collections" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
  },
  'collections-create': {
    request: { contentType: 'application/json', body: { name: 'my-collection', description: 'Collection description', metadata: {} } },
    responses: { '201': { description: 'Collection created' }, '409': { description: 'Collection with this name already exists' } },
    curlExample: `curl -X POST "https://api.infex.dev/api/v1/collections" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "research-papers",
    "description": "AI research papers collection"
  }'`,
  },
  'collections-get': {
    request: { contentType: null },
    responses: {
      '200': { description: 'Collection details', example: { id: 'collection-uuid', name: 'research-papers', description: 'AI research papers', document_count: 42 } },
      '404': { description: 'Collection not found' },
    },
    curlExample: `curl "https://api.infex.dev/api/v1/collections/{id}" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
  },
  'collections-update': {
    request: { contentType: 'application/json', body: { name: 'new-name', description: 'Updated description', metadata: {} } },
    responses: { '200': { description: 'Collection updated' }, '404': { description: 'Collection not found' } },
    curlExample: `curl -X PATCH "https://api.infex.dev/api/v1/collections/{id}" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"name": "updated-name"}'`,
  },
  'collections-delete': {
    request: { contentType: null },
    responses: { '200': { description: 'Collection deleted' }, '404': { description: 'Collection not found' } },
    curlExample: `curl -X DELETE "https://api.infex.dev/api/v1/collections/{id}" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
  },
  'collections-documents': {
    request: { contentType: null },
    responses: { '200': { description: 'List of documents in collection' }, '404': { description: 'Collection not found' } },
    curlExample: `curl "https://api.infex.dev/api/v1/collections/{id}/documents" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
  },
  'jobs-get': {
    request: { contentType: null },
    responses: {
      '200': {
        description: 'Job status',
        example: { job_id: 'job-uuid', status: 'completed', progress: 100, stage: 'completed', filename: 'document.pdf', created_at: '2024-01-15T10:00:00Z', updated_at: '2024-01-15T10:05:00Z' },
      },
      '404': { description: 'Job not found' },
    },
    curlExample: `curl "https://api.infex.dev/api/v1/jobs/{job_id}" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
  },
  'apikeys-list': {
    request: { contentType: null },
    responses: {
      '200': {
        description: 'List of API keys',
        example: { apiKeys: [{ id: 'key-uuid', name: 'Production Key', keyPrefix: 'infex_abc...', lastUsedAt: '2024-01-15T10:00:00Z', expiresAt: null, createdAt: '2024-01-01T00:00:00Z' }] },
      },
    },
    curlExample: `curl "https://api.infex.dev/api/v1/api-keys" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
  },
  'apikeys-create': {
    request: { contentType: 'application/json', body: { name: 'My API Key', expiresInDays: 30 } },
    responses: {
      '201': {
        description: 'API key created (key shown only once)',
        example: { apiKey: { id: 'key-uuid', name: 'My API Key', keyPrefix: 'infex_abc...', key: 'infex_actual_key_only_shown_once', expiresAt: '2024-02-15T00:00:00Z', createdAt: '2024-01-15T00:00:00Z' }, message: "Save this key securely. You won't be able to see it again." },
      },
    },
    curlExample: `curl -X POST "https://api.infex.dev/api/v1/api-keys" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "name": "Production Key",
    "expiresInDays": 90
  }'`,
  },
  'apikeys-delete': {
    request: { contentType: null },
    responses: { '200': { description: 'API key deleted' }, '404': { description: 'API key not found' } },
    curlExample: `curl -X DELETE "https://api.infex.dev/api/v1/api-keys/{id}" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
  },
};

// Method badge styles using design system vars
function MethodBadge({ method }: { method: string }) {
  const isGet = method === 'GET';
  const isPost = method === 'POST';
  const isDelete = method === 'DELETE';

  const bg = isGet
    ? 'var(--color-blue-light)'
    : isPost
    ? 'var(--color-amber-light)'
    : isDelete
    ? '#fef2f2'
    : 'var(--color-sand)';

  const color = isGet
    ? '#1d4ed8'
    : isPost
    ? 'var(--color-amber-deep)'
    : isDelete
    ? '#dc2626'
    : 'var(--color-charcoal)';

  return (
    <span style={{
      display: 'inline-block',
      background: bg,
      color,
      borderRadius: '4px',
      padding: '0.1875rem 0.5rem',
      fontSize: '0.6875rem',
      fontWeight: 700,
      fontFamily: 'var(--font-geist-mono, monospace)',
      letterSpacing: '0.04em',
      whiteSpace: 'nowrap',
    }}>
      {method}
    </span>
  );
}

export default function DocsPage() {
  const [selectedEndpoint, setSelectedEndpoint] = useState<Endpoint>(endpointGroups[0].endpoints[0]);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({ Ingest: true });
  const [copied, setCopied] = useState(false);
  const [selectedStatus, setSelectedStatus] = useState<string>('200');
  const [curlExpanded, setCurlExpanded] = useState(true);

  const toggleGroup = (name: string) => {
    setExpandedGroups(prev => ({ ...prev, [name]: !prev[name] }));
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const currentSpec = endpointSpecs[selectedEndpoint.id];
  const currentGroup = endpointGroups.find(g => g.endpoints.some(e => e.id === selectedEndpoint.id));

  const statusOk = (s: string) => s === '200' || s === '201';
  const statusErr = (s: string) => ['400', '401', '403', '404', '409'].includes(s);

  return (
    <div style={{ display: 'flex', height: 'calc(100vh - 64px)', background: 'var(--color-cream)' }}>
      {/* Sidebar */}
      <aside style={{
        width: '17rem',
        borderRight: '1px solid var(--color-stone)',
        background: 'var(--color-sand)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        flexShrink: 0,
      }}>
        <div style={{ padding: '1.25rem', borderBottom: '1px solid var(--color-stone)', display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
          <Terminal size={16} color="var(--color-amber)" />
          <span style={{ fontFamily: 'Satoshi, sans-serif', fontWeight: 700, fontSize: '0.9375rem', color: 'var(--color-charcoal)' }}>
            API Reference
          </span>
        </div>

        <nav style={{ flex: 1, overflowY: 'auto', padding: '0.75rem 0.5rem' }}>
          {endpointGroups.map(group => {
            const Icon = group.icon;
            const isExpanded = expandedGroups[group.name];

            return (
              <div key={group.name} style={{ marginBottom: '0.25rem' }}>
                <button
                  onClick={() => toggleGroup(group.name)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '0.5rem',
                    width: '100%', padding: '0.4375rem 0.625rem',
                    background: 'transparent', border: 'none', cursor: 'pointer',
                    color: 'var(--color-gray-cool)', fontSize: '0.8125rem', fontWeight: 500,
                    fontFamily: 'Satoshi, sans-serif', borderRadius: '4px',
                    transition: 'color 150ms',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.color = 'var(--color-charcoal)')}
                  onMouseLeave={e => (e.currentTarget.style.color = 'var(--color-gray-cool)')}
                >
                  <ChevronDown
                    size={13}
                    style={{ transition: 'transform 200ms', transform: isExpanded ? 'rotate(0deg)' : 'rotate(-90deg)', flexShrink: 0 }}
                  />
                  <Icon size={13} style={{ flexShrink: 0 }} />
                  {group.name}
                </button>

                {isExpanded && (
                  <div style={{ marginLeft: '1.5rem', marginTop: '0.125rem' }}>
                    {group.endpoints.map(endpoint => {
                      const isSelected = selectedEndpoint.id === endpoint.id;
                      return (
                        <button
                          key={endpoint.id}
                          onClick={() => { setSelectedEndpoint(endpoint); setSelectedStatus('200'); }}
                          style={{
                            width: '100%', display: 'flex', alignItems: 'center', gap: '0.5rem',
                            padding: '0.375rem 0.625rem', marginBottom: '0.125rem',
                            borderRadius: '4px', border: 'none', cursor: 'pointer',
                            background: isSelected ? 'var(--color-amber-light)' : 'transparent',
                            color: isSelected ? 'var(--color-amber-deep)' : 'var(--color-gray-cool)',
                            fontSize: '0.8125rem', fontFamily: 'Satoshi, sans-serif',
                            textAlign: 'left', transition: 'background-color 120ms, color 120ms',
                          }}
                          onMouseEnter={e => { if (!isSelected) { e.currentTarget.style.backgroundColor = 'var(--color-stone)'; e.currentTarget.style.color = 'var(--color-charcoal)'; } }}
                          onMouseLeave={e => { if (!isSelected) { e.currentTarget.style.backgroundColor = 'transparent'; e.currentTarget.style.color = 'var(--color-gray-cool)'; } }}
                        >
                          <MethodBadge method={endpoint.method} />
                          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {endpoint.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </aside>

      {/* Main */}
      <main style={{ flex: 1, overflowY: 'auto' }}>
        <div style={{ maxWidth: '56rem', margin: '0 auto', padding: '2.5rem 2rem' }}>
          {/* Page heading */}
          <div style={{ marginBottom: '2rem' }}>
            {currentGroup && (
              <p className="label-caps" style={{ color: 'var(--color-amber)', marginBottom: '0.375rem' }}>
                {currentGroup.name}
              </p>
            )}
            <h1 style={{ fontFamily: 'Satoshi, sans-serif', fontWeight: 700, fontSize: '1.5rem', color: 'var(--color-charcoal)', letterSpacing: '-0.02em', marginBottom: '0.375rem' }}>
              {selectedEndpoint.name}
            </h1>
            <p style={{ fontSize: '0.9375rem', color: 'var(--color-gray-cool)' }}>
              {selectedEndpoint.description}
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.5rem' }}>
            {/* Left column: endpoint info */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* Endpoint card */}
              <div style={{ borderRadius: '6px', border: '1px solid var(--color-stone)', background: 'var(--color-cream)', overflow: 'hidden' }}>
                <div style={{ padding: '0.625rem 1rem', borderBottom: '1px solid var(--color-stone)', background: 'var(--color-sand)' }}>
                  <span style={{ fontSize: '0.75rem', color: 'var(--color-gray-cool)', fontFamily: 'var(--font-geist-mono, monospace)' }}>
                    https://api.infex.dev
                  </span>
                </div>
                <div style={{ padding: '0.875rem 1rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <MethodBadge method={selectedEndpoint.method} />
                  <code style={{ fontSize: '0.875rem', fontFamily: 'var(--font-geist-mono, monospace)', color: 'var(--color-charcoal)' }}>
                    {selectedEndpoint.path}
                  </code>
                </div>
              </div>

              {/* Authorization */}
              <div style={{ borderRadius: '6px', border: '1px solid var(--color-stone)', background: 'var(--color-cream)', overflow: 'hidden' }}>
                <div style={{ padding: '0.625rem 1rem', borderBottom: '1px solid var(--color-stone)', background: 'var(--color-sand)' }}>
                  <p className="label-caps" style={{ color: 'var(--color-gray-cool)' }}>Authorization</p>
                </div>
                <div style={{ padding: '0.875rem 1rem' }}>
                  <p style={{ fontSize: '0.8125rem', color: 'var(--color-gray-cool)', marginBottom: '0.625rem' }}>
                    API key in the format:{' '}
                    <code style={{ fontFamily: 'var(--font-geist-mono, monospace)', color: 'var(--color-charcoal)', fontSize: '0.8125rem' }}>
                      Bearer YOUR_API_KEY
                    </code>
                  </p>
                  <span style={{
                    display: 'inline-flex', alignItems: 'center', gap: '0.375rem',
                    padding: '0.25rem 0.625rem', borderRadius: '4px',
                    background: 'var(--color-sand)', border: '1px solid var(--color-stone)',
                    fontSize: '0.75rem', color: 'var(--color-gray-cool)',
                    fontFamily: 'var(--font-geist-mono, monospace)',
                  }}>
                    In: <span style={{ color: 'var(--color-charcoal)' }}>header</span>
                  </span>
                </div>
              </div>

              {/* Request body */}
              {currentSpec?.request.contentType && (
                <div style={{ borderRadius: '6px', border: '1px solid var(--color-stone)', background: 'var(--color-cream)', overflow: 'hidden' }}>
                  <div style={{ padding: '0.625rem 1rem', borderBottom: '1px solid var(--color-stone)', background: 'var(--color-sand)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <p className="label-caps" style={{ color: 'var(--color-gray-cool)' }}>Request Body</p>
                    <span style={{
                      fontSize: '0.6875rem', background: 'var(--color-stone)', color: 'var(--color-charcoal)',
                      padding: '0.125rem 0.5rem', borderRadius: '3px',
                      fontFamily: 'var(--font-geist-mono, monospace)',
                    }}>
                      {currentSpec.request.contentType}
                    </span>
                  </div>
                  <div style={{ padding: '0.875rem 1rem' }}>
                    {currentSpec.request.parameters && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {currentSpec.request.parameters.map(param => (
                          <div key={param.name} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
                            <code style={{ fontSize: '0.8125rem', fontFamily: 'var(--font-geist-mono, monospace)', color: 'var(--color-charcoal)', minWidth: '7rem' }}>
                              {param.name}
                            </code>
                            <div style={{ flex: 1 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.125rem' }}>
                                <span style={{ fontSize: '0.75rem', color: 'var(--color-gray-cool)' }}>{param.type}</span>
                                {param.required && (
                                  <span style={{ fontSize: '0.6875rem', color: '#dc2626', fontWeight: 500 }}>required</span>
                                )}
                              </div>
                              <p style={{ fontSize: '0.75rem', color: 'var(--color-gray-cool)' }}>{param.description}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {currentSpec.request.body && (
                      <pre style={{
                        fontSize: '0.75rem', fontFamily: 'var(--font-geist-mono, monospace)',
                        color: 'var(--color-charcoal)', overflowX: 'auto', margin: 0,
                      }}>
                        {JSON.stringify(currentSpec.request.body, null, 2)}
                      </pre>
                    )}
                  </div>
                </div>
              )}

              {/* Query params */}
              {currentSpec?.request.queryParams && (
                <div style={{ borderRadius: '6px', border: '1px solid var(--color-stone)', background: 'var(--color-cream)', overflow: 'hidden' }}>
                  <div style={{ padding: '0.625rem 1rem', borderBottom: '1px solid var(--color-stone)', background: 'var(--color-sand)' }}>
                    <p className="label-caps" style={{ color: 'var(--color-gray-cool)' }}>Query Parameters</p>
                  </div>
                  <div style={{ padding: '0.875rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {currentSpec.request.queryParams.map(param => (
                      <div key={param.name} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
                        <code style={{ fontSize: '0.8125rem', fontFamily: 'var(--font-geist-mono, monospace)', color: 'var(--color-charcoal)', minWidth: '7rem' }}>
                          {param.name}
                        </code>
                        <div style={{ flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.125rem' }}>
                            <span style={{ fontSize: '0.75rem', color: 'var(--color-gray-cool)' }}>{param.type}</span>
                            {param.required && <span style={{ fontSize: '0.6875rem', color: '#dc2626', fontWeight: 500 }}>required</span>}
                          </div>
                          <p style={{ fontSize: '0.75rem', color: 'var(--color-gray-cool)' }}>{param.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right column: code + responses */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* cURL example */}
              <div style={{ borderRadius: '6px', border: '1px solid var(--color-stone)', overflow: 'hidden' }}>
                <button
                  onClick={() => setCurlExpanded(!curlExpanded)}
                  style={{
                    width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '0.625rem 1rem',
                    background: 'var(--color-charcoal)', border: 'none', cursor: 'pointer',
                  }}
                >
                  <p className="label-caps" style={{ color: 'rgba(255,251,245,0.6)', margin: 0 }}>cURL</p>
                  <ChevronDown
                    size={14}
                    color="rgba(255,251,245,0.5)"
                    style={{ transition: 'transform 200ms', transform: curlExpanded ? 'rotate(0deg)' : 'rotate(-90deg)' }}
                  />
                </button>

                {curlExpanded && (
                  <div style={{ position: 'relative', background: 'var(--color-charcoal)', padding: '1rem', borderTop: '1px solid rgba(255,251,245,0.08)' }}>
                    <button
                      onClick={() => copyToClipboard(currentSpec?.curlExample || '')}
                      title="Copy"
                      style={{
                        position: 'absolute', top: '0.75rem', right: '0.75rem',
                        padding: '0.375rem', borderRadius: '4px', border: 'none',
                        background: 'rgba(255,251,245,0.08)', cursor: 'pointer',
                        color: copied ? 'var(--color-amber)' : 'rgba(255,251,245,0.5)',
                        transition: 'all 150ms',
                      }}
                      onMouseEnter={e => (e.currentTarget.style.backgroundColor = 'rgba(255,251,245,0.15)')}
                      onMouseLeave={e => (e.currentTarget.style.backgroundColor = 'rgba(255,251,245,0.08)')}
                    >
                      {copied ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                    <pre style={{
                      fontSize: '0.75rem',
                      fontFamily: 'var(--font-geist-mono, monospace)',
                      color: 'var(--color-cream)',
                      overflowX: 'auto',
                      margin: 0,
                      whiteSpace: 'pre-wrap',
                      paddingRight: '2rem',
                    }}>
                      {currentSpec?.curlExample}
                    </pre>
                  </div>
                )}
              </div>

              {/* Responses */}
              <div style={{ borderRadius: '6px', border: '1px solid var(--color-stone)', background: 'var(--color-cream)', overflow: 'hidden' }}>
                <div style={{
                  display: 'flex', alignItems: 'center', gap: '0.375rem',
                  padding: '0.625rem 0.75rem',
                  borderBottom: '1px solid var(--color-stone)',
                  background: 'var(--color-sand)',
                }}>
                  {Object.keys(currentSpec?.responses || {}).map(status => {
                    const isSelected = selectedStatus === status;
                    const ok = statusOk(status);
                    const err = statusErr(status);
                    return (
                      <button
                        key={status}
                        onClick={() => setSelectedStatus(status)}
                        style={{
                          padding: '0.25rem 0.625rem', borderRadius: '4px', border: 'none',
                          cursor: 'pointer', fontSize: '0.8125rem', fontWeight: 500,
                          fontFamily: 'var(--font-geist-mono, monospace)',
                          background: isSelected
                            ? ok ? 'var(--color-emerald-light)' : err ? '#fef2f2' : 'var(--color-amber-light)'
                            : 'transparent',
                          color: isSelected
                            ? ok ? '#065f46' : err ? '#dc2626' : 'var(--color-amber-deep)'
                            : 'var(--color-gray-cool)',
                          transition: 'all 120ms',
                        }}
                        onMouseEnter={e => { if (!isSelected) e.currentTarget.style.backgroundColor = 'var(--color-stone)'; }}
                        onMouseLeave={e => { if (!isSelected) e.currentTarget.style.backgroundColor = 'transparent'; }}
                      >
                        {status}
                      </button>
                    );
                  })}
                </div>
                <div style={{ padding: '0.875rem 1rem' }}>
                  <p style={{ fontSize: '0.875rem', color: 'var(--color-gray-cool)', marginBottom: '0.625rem' }}>
                    {currentSpec?.responses[selectedStatus]?.description}
                  </p>
                  {currentSpec?.responses[selectedStatus]?.example && (
                    <pre style={{
                      fontSize: '0.75rem', fontFamily: 'var(--font-geist-mono, monospace)',
                      color: 'var(--color-charcoal)', overflowX: 'auto',
                      background: 'var(--color-sand)', borderRadius: '4px', border: '1px solid var(--color-stone)',
                      padding: '0.75rem', margin: 0,
                    }}>
                      {JSON.stringify(currentSpec.responses[selectedStatus].example, null, 2)}
                    </pre>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
