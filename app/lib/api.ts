const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export interface Collection {
  id: string;
  name: string;
  description: string | null;
  metadata: Record<string, any>;
  createdAt: string;
  document_count?: number;
}

export interface Document {
  id: string;
  filename: string;
  mimeType: string;
  fileSize: number | null;
  fileHash: string | null;
  collectionId: string | null;
  metadata: Record<string, any>;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  createdAt: string;
  updatedAt: string;
}

async function fetchAPI<T>(
  endpoint: string,
  options?: RequestInit
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `HTTP ${response.status}`);
  }

  return response.json();
}

// Collections API
export async function getCollections(): Promise<{ collections: Collection[] }> {
  return fetchAPI('/api/v1/collections');
}

export async function getCollection(id: string): Promise<Collection & { document_count: number }> {
  return fetchAPI(`/api/v1/collections/${id}`);
}

export async function createCollection(data: {
  name: string;
  description?: string;
  metadata?: Record<string, any>;
}): Promise<Collection> {
  return fetchAPI('/api/v1/collections', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function updateCollection(
  id: string,
  data: {
    name?: string;
    description?: string;
    metadata?: Record<string, any>;
  }
): Promise<Collection> {
  return fetchAPI(`/api/v1/collections/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

export async function deleteCollection(id: string): Promise<{ message: string }> {
  return fetchAPI(`/api/v1/collections/${id}`, {
    method: 'DELETE',
  });
}

export async function getCollectionDocuments(collectionId: string): Promise<{ documents: Document[] }> {
  return fetchAPI(`/api/v1/collections/${collectionId}/documents`);
}

// Get all documents (including orphaned ones)
export async function getAllDocuments(): Promise<{ documents: Document[] }> {
  return fetchAPI('/api/v1/documents');
}

// Documents API
export async function updateDocument(
  documentId: string,
  metadata: Record<string, any>
): Promise<Document> {
  return fetchAPI(`/api/v1/documents/${documentId}`, {
    method: 'PATCH',
    body: JSON.stringify({ metadata }),
  });
}

export async function deleteDocument(documentId: string): Promise<{ message: string }> {
  return fetchAPI(`/api/v1/documents/${documentId}`, {
    method: 'DELETE',
  });
}

// Ingestion API
export async function uploadFiles(
  files: File[],
  collectionName?: string,
  metadata?: Record<string, any>,
  chunkingStrategy: string = 'recursive'
): Promise<{ job_ids: string[]; status: string; message: string }> {
  const formData = new FormData();
  
  files.forEach(file => {
    formData.append('files', file);
  });
  
  if (collectionName) {
    formData.append('collection', collectionName);
  }
  
  if (metadata) {
    formData.append('metadata', JSON.stringify(metadata));
  }
  
  formData.append('chunking_strategy', chunkingStrategy);

  const response = await fetch(`${API_BASE_URL}/api/v1/ingest`, {
    method: 'POST',
    credentials: 'include',
    body: formData,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(error.error || `HTTP ${response.status}`);
  }

  return response.json();
}

// Query API
export interface QueryResult {
  chunk: {
    id: string;
    content: string;
    index: number;
    content_type?: string;
    page_number?: number | null;
  };
  question: string;
  document: {
    id: string;
    filename: string;
    metadata: Record<string, any>;
  } | null;
  score: number;
  metadata: Record<string, any>;
}

export async function queryDocuments(params: {
  query: string;
  collection?: string;
  top_k?: number;
}): Promise<{ results: QueryResult[] }> {
  return fetchAPI('/api/v1/query', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

// Job status API
export async function getJobStatus(jobId: string): Promise<{
  job_id: string;
  status: string;
  progress: number;
  stage: string;
  filename: string;
  created_at: string;
  updated_at: string;
}> {
  return fetchAPI(`/api/v1/jobs/${jobId}`);
}

// API Keys
export interface ApiKey {
  id: string;
  name: string;
  keyPrefix: string;
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
}

export interface ApiKeyWithSecret extends ApiKey {
  key: string; // Only returned when creating
}

export async function getApiKeys(): Promise<{ apiKeys: ApiKey[] }> {
  return fetchAPI('/api/v1/api-keys');
}

export async function createApiKey(data: {
  name: string;
  expiresInDays?: number;
}): Promise<{ apiKey: ApiKeyWithSecret; message: string }> {
  return fetchAPI('/api/v1/api-keys', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export async function deleteApiKey(id: string): Promise<{ message: string }> {
  return fetchAPI(`/api/v1/api-keys/${id}`, {
    method: 'DELETE',
  });
}

