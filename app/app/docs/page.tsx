'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import { 
  Copy, 
  ChevronDown, 
  Upload,
  FileText,
  Search,
  Folder,
  Key,
  Clock,
  Code2,
  Terminal
} from 'lucide-react';

const endpointGroups = [
  {
    name: 'Ingest',
    icon: Upload,
    endpoints: [
      {
        id: 'ingest-upload',
        method: 'POST',
        path: '/api/v1/ingest',
        name: 'Upload documents',
        description: 'Upload files for processing and ingestion into the search index.',
      },
    ],
  },
  {
    name: 'Query',
    icon: Search,
    endpoints: [
      {
        id: 'query-search',
        method: 'POST',
        path: '/api/v1/query',
        name: 'Search documents',
        description: 'Semantic search with hybrid vector + keyword retrieval.',
      },
      {
        id: 'query-stream',
        method: 'POST',
        path: '/api/v1/query/stream',
        name: 'Stream search results',
        description: 'Server-sent events for real-time search results.',
      },
    ],
  },
  {
    name: 'Documents',
    icon: FileText,
    endpoints: [
      {
        id: 'documents-list',
        method: 'GET',
        path: '/api/v1/documents',
        name: 'List documents',
        description: 'Get all documents for the authenticated user.',
      },
      {
        id: 'documents-update',
        method: 'PATCH',
        path: '/api/v1/documents/{document_id}',
        name: 'Update document',
        description: 'Update document metadata.',
      },
      {
        id: 'documents-delete',
        method: 'DELETE',
        path: '/api/v1/documents/{document_id}',
        name: 'Delete document',
        description: 'Delete a document and all associated data.',
      },
    ],
  },
  {
    name: 'Collections',
    icon: Folder,
    endpoints: [
      {
        id: 'collections-list',
        method: 'GET',
        path: '/api/v1/collections',
        name: 'List collections',
        description: 'Get all collections for the authenticated user.',
      },
      {
        id: 'collections-create',
        method: 'POST',
        path: '/api/v1/collections',
        name: 'Create collection',
        description: 'Create a new document collection.',
      },
      {
        id: 'collections-get',
        method: 'GET',
        path: '/api/v1/collections/{id}',
        name: 'Get collection',
        description: 'Get collection details including document count.',
      },
      {
        id: 'collections-update',
        method: 'PATCH',
        path: '/api/v1/collections/{id}',
        name: 'Update collection',
        description: 'Update collection name, description, or metadata.',
      },
      {
        id: 'collections-delete',
        method: 'DELETE',
        path: '/api/v1/collections/{id}',
        name: 'Delete collection',
        description: 'Delete a collection and all its documents.',
      },
      {
        id: 'collections-documents',
        method: 'GET',
        path: '/api/v1/collections/{id}/documents',
        name: 'List collection documents',
        description: 'Get all documents in a specific collection.',
      },
    ],
  },
  {
    name: 'Jobs',
    icon: Clock,
    endpoints: [
      {
        id: 'jobs-get',
        method: 'GET',
        path: '/api/v1/jobs/{job_id}',
        name: 'Get job status',
        description: 'Check the processing status of an upload job.',
      },
    ],
  },
  {
    name: 'API Keys',
    icon: Key,
    endpoints: [
      {
        id: 'apikeys-list',
        method: 'GET',
        path: '/api/v1/api-keys',
        name: 'List API keys',
        description: 'Get all API keys for the authenticated user.',
      },
      {
        id: 'apikeys-create',
        method: 'POST',
        path: '/api/v1/api-keys',
        name: 'Create API key',
        description: 'Generate a new API key. The key is only shown once.',
      },
      {
        id: 'apikeys-delete',
        method: 'DELETE',
        path: '/api/v1/api-keys/{id}',
        name: 'Delete API key',
        description: 'Revoke an API key.',
      },
    ],
  },
];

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
      '200': {
        description: 'Files queued successfully',
        example: {
          job_ids: ['550e8400-e29b-41d4-a716-446655440000'],
          status: 'queued',
          message: '1 file(s) queued for processing',
        },
      },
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
      body: {
        query: 'search query text',
        collection: 'my-collection',
        filters: { key: 'value' },
        top_k: 5,
      },
    },
    responses: {
      '200': {
        description: 'Search results',
        example: {
          results: [
            {
              chunk: {
                id: 'chunk-uuid',
                content: 'Relevant text content...',
                index: 0,
              },
              question: 'Generated question for this chunk',
              document: {
                id: 'doc-uuid',
                filename: 'document.pdf',
                metadata: { author: 'John' },
              },
              score: 0.89,
              metadata: {},
            },
          ],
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
    request: {
      contentType: 'application/json',
      body: {
        query: 'search query text',
        collection: 'my-collection',
        top_k: 5,
      },
    },
    responses: {
      '200': {
        description: 'SSE stream of results',
        example: { status: 'streaming', result: {} },
      },
    },
    curlExample: `curl -X POST "https://api.infex.dev/api/v1/query/stream" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -H "Accept: text/event-stream" \\
  -d '{"query": "AI research", "top_k": 3}'`,
  },
  'documents-list': {
    request: {
      contentType: null,
      queryParams: [
        { name: 'collection_id', type: 'string', required: false, description: 'Filter by collection ID' },
      ],
    },
    responses: {
      '200': {
        description: 'List of documents',
        example: {
          documents: [
            {
              id: 'doc-uuid',
              filename: 'paper.pdf',
              mimeType: 'application/pdf',
              fileSize: 1024000,
              status: 'completed',
              metadata: {},
              createdAt: '2024-01-15T10:00:00Z',
            },
          ],
        },
      },
    },
    curlExample: `curl "https://api.infex.dev/api/v1/documents?collection_id=uuid" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
  },
  'documents-update': {
    request: {
      contentType: 'application/json',
      body: { metadata: { key: 'value' } },
    },
    responses: {
      '200': { description: 'Updated document' },
      '404': { description: 'Document not found' },
    },
    curlExample: `curl -X PATCH "https://api.infex.dev/api/v1/documents/{document_id}" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"metadata": {"tags": ["important"]}}'`,
  },
  'documents-delete': {
    request: { contentType: null },
    responses: {
      '200': { description: 'Document deleted successfully' },
      '404': { description: 'Document not found' },
    },
    curlExample: `curl -X DELETE "https://api.infex.dev/api/v1/documents/{document_id}" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
  },
  'collections-list': {
    request: { contentType: null },
    responses: {
      '200': {
        description: 'List of collections',
        example: {
          collections: [
            {
              id: 'collection-uuid',
              name: 'research-papers',
              description: 'AI research papers',
              metadata: {},
              createdAt: '2024-01-15T10:00:00Z',
            },
          ],
        },
      },
    },
    curlExample: `curl "https://api.infex.dev/api/v1/collections" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
  },
  'collections-create': {
    request: {
      contentType: 'application/json',
      body: {
        name: 'my-collection',
        description: 'Collection description',
        metadata: {},
      },
    },
    responses: {
      '201': { description: 'Collection created' },
      '409': { description: 'Collection with this name already exists' },
    },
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
      '200': {
        description: 'Collection details',
        example: {
          id: 'collection-uuid',
          name: 'research-papers',
          description: 'AI research papers',
          document_count: 42,
        },
      },
      '404': { description: 'Collection not found' },
    },
    curlExample: `curl "https://api.infex.dev/api/v1/collections/{id}" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
  },
  'collections-update': {
    request: {
      contentType: 'application/json',
      body: {
        name: 'new-name',
        description: 'Updated description',
        metadata: {},
      },
    },
    responses: {
      '200': { description: 'Collection updated' },
      '404': { description: 'Collection not found' },
    },
    curlExample: `curl -X PATCH "https://api.infex.dev/api/v1/collections/{id}" \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"name": "updated-name"}'`,
  },
  'collections-delete': {
    request: { contentType: null },
    responses: {
      '200': { description: 'Collection deleted' },
      '404': { description: 'Collection not found' },
    },
    curlExample: `curl -X DELETE "https://api.infex.dev/api/v1/collections/{id}" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
  },
  'collections-documents': {
    request: { contentType: null },
    responses: {
      '200': { description: 'List of documents in collection' },
      '404': { description: 'Collection not found' },
    },
    curlExample: `curl "https://api.infex.dev/api/v1/collections/{id}/documents" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
  },
  'jobs-get': {
    request: { contentType: null },
    responses: {
      '200': {
        description: 'Job status',
        example: {
          job_id: 'job-uuid',
          status: 'completed',
          progress: 100,
          stage: 'completed',
          filename: 'document.pdf',
          created_at: '2024-01-15T10:00:00Z',
          updated_at: '2024-01-15T10:05:00Z',
        },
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
        example: {
          apiKeys: [
            {
              id: 'key-uuid',
              name: 'Production Key',
              keyPrefix: 'infex_abc...',
              lastUsedAt: '2024-01-15T10:00:00Z',
              expiresAt: null,
              createdAt: '2024-01-01T00:00:00Z',
            },
          ],
        },
      },
    },
    curlExample: `curl "https://api.infex.dev/api/v1/api-keys" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
  },
  'apikeys-create': {
    request: {
      contentType: 'application/json',
      body: {
        name: 'My API Key',
        expiresInDays: 30,
      },
    },
    responses: {
      '201': {
        description: 'API key created (key shown only once)',
        example: {
          apiKey: {
            id: 'key-uuid',
            name: 'My API Key',
            keyPrefix: 'infex_abc...',
            key: 'infex_actual_key_only_shown_once',
            expiresAt: '2024-02-15T00:00:00Z',
            createdAt: '2024-01-15T00:00:00Z',
          },
          message: "Save this key securely. You won't be able to see it again.",
        },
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
    responses: {
      '200': { description: 'API key deleted' },
      '404': { description: 'API key not found' },
    },
    curlExample: `curl -X DELETE "https://api.infex.dev/api/v1/api-keys/{id}" \\
  -H "Authorization: Bearer YOUR_API_KEY"`,
  },
};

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

interface EndpointGroup {
  name: string;
  icon: React.ElementType;
  endpoints: Endpoint[];
}

const methodColors: Record<string, string> = {
  GET: 'text-emerald-500',
  POST: 'text-blue-500',
  PUT: 'text-amber-500',
  PATCH: 'text-amber-500',
  DELETE: 'text-red-500',
};

const methodBgColors: Record<string, string> = {
  GET: 'bg-emerald-500/10 border-emerald-500/20',
  POST: 'bg-blue-500/10 border-blue-500/20',
  PUT: 'bg-amber-500/10 border-amber-500/20',
  PATCH: 'bg-amber-500/10 border-amber-500/20',
  DELETE: 'bg-red-500/10 border-red-500/20',
};

export default function DocsPage() {
  const [selectedEndpoint, setSelectedEndpoint] = useState<Endpoint>(endpointGroups[0].endpoints[0]);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    Ingest: true,
  });
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState('curl');
  const [selectedStatus, setSelectedStatus] = useState<string>('200');

  const toggleGroup = (name: string) => {
    setExpandedGroups((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const currentSpec = endpointSpecs[selectedEndpoint.id];
  const currentGroup = endpointGroups.find((g) =>
    g.endpoints.some((e) => e.id === selectedEndpoint.id)
  );

  const codeExamples: Record<string, string> = {
    curl: currentSpec?.curlExample || '',
    javascript: currentSpec?.curlExample
      ?.replace('curl -X ', 'fetch("')
      ?.replace(/\\\n\s*-H/g, ',\n  headers: {')
      ?.replace(/\\\n\s*-d/g, ',\n  body:')
      ?.replace(/" \\\\$/g, '"') || '',
    python: currentSpec?.curlExample
      ?.replace(
        /curl -X (\w+) "([^"]+)"/,
        `import requests\n\nresponse = requests.$1("$2"`
      )
      ?.replace(/\\\n\s*-H "([^:]+): ([^"]+)"/g, '\nheaders["$1"] = "$2"')
      ?.replace(/\\\n\s*-d '([\s\S]+)'/, ',\ndata=$1)')
      ?.replace(/\\$/gm, '') || '',
  };

  return (
    <div className="flex h-[calc(100vh-64px)] bg-background">
      <aside className="w-72 border-r border-border bg-sidebar flex flex-col overflow-hidden">
        <div className="p-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Terminal className="h-5 w-5 text-primary" />
            <h1 className="font-bold text-lg text-foreground">API Reference</h1>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {endpointGroups.map((group) => {
            const Icon = group.icon;
            const isExpanded = expandedGroups[group.name];

            return (
              <div key={group.name} className="mb-2">
                <button
                  onClick={() => toggleGroup(group.name)}
                  className="flex items-center gap-2 w-full px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
                >
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 transition-transform',
                      !isExpanded && '-rotate-90'
                    )}
                  />
                  <Icon className="h-4 w-4" />
                  <span>{group.name}</span>
                </button>

                {isExpanded && (
                  <div className="ml-6 mt-1 space-y-0.5">
                    {group.endpoints.map((endpoint) => (
                      <button
                        key={endpoint.id}
                        onClick={() => setSelectedEndpoint(endpoint)}
                        className={cn(
                          'w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-all',
                          selectedEndpoint.id === endpoint.id
                            ? 'bg-primary text-primary-foreground'
                            : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground'
                        )}
                      >
                        <span
                          className={cn(
                            'text-xs font-mono font-bold',
                            selectedEndpoint.id === endpoint.id
                              ? 'text-primary-foreground/80'
                              : methodColors[endpoint.method]
                          )}
                        >
                          {endpoint.method}
                        </span>
                        <span className="truncate">{endpoint.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <div className="max-w-6xl mx-auto p-8">
          <div className="mb-8">
            <div className="flex items-center gap-2 text-sm text-primary mb-2">
              {currentGroup && <currentGroup.icon className="h-4 w-4" />}
              <span>{currentGroup?.name}</span>
            </div>
            <h1 className="text-3xl font-bold text-foreground mb-2">
              {selectedEndpoint.name}
            </h1>
            <p className="text-muted-foreground">{selectedEndpoint.description}</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="space-y-6">
              <div className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="px-4 py-3 border-b border-border bg-muted/50 flex items-center justify-between">
                  <span className="text-sm font-medium text-muted-foreground">
                    https://api.infex.dev
                  </span>
                </div>
                <div className="p-4">
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        'px-2 py-1 rounded-md text-xs font-bold font-mono',
                        methodBgColors[selectedEndpoint.method],
                        methodColors[selectedEndpoint.method]
                      )}
                    >
                      {selectedEndpoint.method}
                    </span>
                    <code className="text-sm font-mono text-foreground">
                      {selectedEndpoint.path}
                    </code>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="px-4 py-3 border-b border-border bg-muted/50">
                  <h3 className="font-medium text-foreground">Authorization</h3>
                </div>
                <div className="p-4">
                  <p className="text-sm text-muted-foreground mb-3">
                    API key in the format: <code className="text-foreground">Bearer YOUR_API_KEY</code>
                  </p>
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-muted text-xs text-muted-foreground">
                    In: <code className="text-foreground">header</code>
                  </div>
                </div>
              </div>

              {currentSpec?.request.contentType && (
                <div className="rounded-xl border border-border bg-card overflow-hidden">
                  <div className="px-4 py-3 border-b border-border bg-muted/50 flex items-center justify-between">
                    <h3 className="font-medium text-foreground">Request Body</h3>
                    <span className="text-xs text-muted-foreground bg-muted px-2 py-1 rounded">
                      {currentSpec.request.contentType}
                    </span>
                  </div>
                  <div className="p-4">
                    {currentSpec.request.parameters && (
                      <div className="space-y-3">
                        {currentSpec.request.parameters.map((param) => (
                          <div key={param.name} className="flex items-start gap-3">
                            <code className="text-sm font-mono text-foreground min-w-[120px]">
                              {param.name}
                            </code>
                            <div className="flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs text-muted-foreground">{param.type}</span>
                                {param.required && (
                                  <span className="text-xs text-red-500">required</span>
                                )}
                              </div>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {param.description}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {currentSpec.request.body && (
                      <pre className="text-xs font-mono text-muted-foreground overflow-x-auto">
                        {JSON.stringify(currentSpec.request.body, null, 2)}
                      </pre>
                    )}
                  </div>
                </div>
              )}

              {currentSpec?.request.queryParams && (
                <div className="rounded-xl border border-border bg-card overflow-hidden">
                  <div className="px-4 py-3 border-b border-border bg-muted/50">
                    <h3 className="font-medium text-foreground">Query Parameters</h3>
                  </div>
                  <div className="p-4 space-y-3">
                    {currentSpec.request.queryParams.map((param) => (
                      <div key={param.name} className="flex items-start gap-3">
                        <code className="text-sm font-mono text-foreground min-w-[120px]">
                          {param.name}
                        </code>
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground">{param.type}</span>
                            {param.required && (
                              <span className="text-xs text-red-500">required</span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {param.description}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-6">
              <div className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="flex items-center border-b border-border bg-muted/50">
                  {['curl', 'javascript', 'python'].map((tab) => (
                    <button
                      key={tab}
                      onClick={() => setActiveTab(tab)}
                      className={cn(
                        'px-4 py-2.5 text-sm font-medium transition-colors capitalize',
                        activeTab === tab
                          ? 'text-primary border-b-2 border-primary'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
                <div className="relative p-4 bg-muted/30">
                  <button
                    onClick={() => copyToClipboard(codeExamples[activeTab] || '')}
                    className="absolute top-3 right-3 p-2 rounded-lg hover:bg-accent transition-colors"
                    title="Copy"
                  >
                    <Copy className="h-4 w-4 text-muted-foreground" />
                  </button>
                  <pre className="text-xs font-mono text-muted-foreground overflow-x-auto whitespace-pre-wrap">
                    {codeExamples[activeTab]}
                  </pre>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="flex items-center border-b border-border bg-muted/50 px-4 py-2">
                  <div className="flex gap-1">
                    {Object.keys(currentSpec?.responses || {}).map((status) => (
                      <button
                        key={status}
                        onClick={() => setSelectedStatus(status)}
                        className={cn(
                          'px-3 py-1.5 text-sm font-medium rounded-lg transition-colors',
                          selectedStatus === status
                            ? status === '200' || status === '201'
                              ? 'bg-emerald-500/10 text-emerald-500'
                              : status === '401' || status === '404'
                              ? 'bg-red-500/10 text-red-500'
                              : 'bg-amber-500/10 text-amber-500'
                            : 'text-muted-foreground hover:text-foreground'
                        )}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="p-4">
                  <p className="text-sm text-muted-foreground mb-3">
                    {currentSpec?.responses[selectedStatus]?.description}
                  </p>
                  {currentSpec?.responses[selectedStatus]?.example && (
                    <pre className="text-xs font-mono text-muted-foreground overflow-x-auto bg-muted/50 p-3 rounded-lg">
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
