'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getAllDocuments, getCollections, Document, Collection } from '@/lib/api';

interface SystemStatus {
  status: 'ok' | 'degraded' | 'unknown';
}

const STATUS_COLORS: Record<Document['status'], { bg: string; text: string; label: string }> = {
  completed: { bg: 'var(--color-emerald-light)', text: 'var(--color-emerald)', label: 'Completed' },
  processing: { bg: 'var(--color-amber-light)', text: 'var(--color-amber)', label: 'Processing' },
  pending: { bg: 'var(--color-gray-light)', text: 'var(--color-gray-cool)', label: 'Pending' },
  failed: { bg: '#FEE2E2', text: '#DC2626', label: 'Failed' },
};

function StatCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string | number;
  sub?: string;
}) {
  return (
    <div
      className="p-6"
      style={{
        backgroundColor: 'var(--color-sand)',
        border: '1px solid var(--color-stone)',
        borderRadius: '6px',
      }}
    >
      <div
        className="mb-2 text-[11px] font-medium tracking-[1.5px] uppercase"
        style={{ color: 'var(--color-gray-cool)' }}
      >
        {label}
      </div>
      <div
        className="text-3xl font-bold"
        style={{ color: 'var(--color-charcoal)', fontFamily: "'Satoshi', sans-serif" }}
      >
        {value}
      </div>
      {sub && (
        <div className="text-sm mt-1" style={{ color: 'var(--color-gray-cool)' }}>
          {sub}
        </div>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: Document['status'] }) {
  const config = STATUS_COLORS[status];
  return (
    <span
      className="text-[11px] font-medium tracking-[1px] uppercase px-2 py-0.5"
      style={{
        backgroundColor: config.bg,
        color: config.text,
        borderRadius: '4px',
      }}
    >
      {config.label}
    </span>
  );
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function DashboardPage() {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [systemStatus, setSystemStatus] = useState<SystemStatus>({ status: 'unknown' });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      try {
        const [docsRes, colsRes] = await Promise.all([
          getAllDocuments(),
          getCollections(),
        ]);
        setDocuments(docsRes.documents);
        setCollections(colsRes.collections);
      } catch {
        // data remains empty
      }

      try {
        const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';
        const res = await fetch(`${API_BASE}/ready`, { credentials: 'include' });
        setSystemStatus({ status: res.ok ? 'ok' : 'degraded' });
      } catch {
        setSystemStatus({ status: 'degraded' });
      }

      setLoading(false);
    }

    fetchData();
  }, []);

  const completedDocs = documents.filter((d) => d.status === 'completed');
  const totalChunks = '—'; // not exposed by current API
  const recentDocs = [...documents]
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 5);

  return (
    <div>
      {/* Page header */}
      <div className="mb-10">
        <h1
          className="text-2xl font-bold mb-1"
          style={{ color: 'var(--color-charcoal)', fontFamily: "'Satoshi', sans-serif" }}
        >
          Dashboard
        </h1>
        <p className="text-sm" style={{ color: 'var(--color-gray-cool)' }}>
          Overview of your knowledge base
        </p>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
        <StatCard
          label="Documents"
          value={loading ? '—' : documents.length}
          sub={loading ? undefined : `${completedDocs.length} indexed`}
        />
        <StatCard
          label="Chunks"
          value={totalChunks}
          sub="Across all documents"
        />
        <StatCard
          label="Collections"
          value={loading ? '—' : collections.length}
          sub={loading || collections.length === 0 ? undefined : `${collections.length} active`}
        />
        <StatCard
          label="System Status"
          value={
            systemStatus.status === 'ok'
              ? 'Healthy'
              : systemStatus.status === 'degraded'
              ? 'Degraded'
              : '—'
          }
          sub={systemStatus.status === 'ok' ? 'All services operational' : undefined}
        />
      </div>

      {/* Quick actions */}
      <div className="mb-10">
        <div
          className="text-[11px] font-medium tracking-[1.5px] uppercase mb-4"
          style={{ color: 'var(--color-gray-cool)' }}
        >
          Quick Actions
        </div>
        <div className="flex gap-3">
          <Link
            href="/documents"
            className="px-4 py-2 text-sm font-medium transition-colors duration-150"
            style={{
              backgroundColor: 'var(--color-amber)',
              color: '#fff',
              borderRadius: '4px',
              fontFamily: "'Satoshi', sans-serif",
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--color-amber-deep)';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--color-amber)';
            }}
          >
            Upload Document
          </Link>
          <Link
            href="/search"
            className="px-4 py-2 text-sm font-medium transition-colors duration-150"
            style={{
              backgroundColor: 'transparent',
              color: 'var(--color-charcoal)',
              border: '1px solid var(--color-stone)',
              borderRadius: '4px',
              fontFamily: "'Satoshi', sans-serif",
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLElement).style.backgroundColor = 'var(--color-sand)';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent';
            }}
          >
            Search
          </Link>
        </div>
      </div>

      {/* Recent activity */}
      <div>
        <div
          className="text-[11px] font-medium tracking-[1.5px] uppercase mb-4"
          style={{ color: 'var(--color-gray-cool)' }}
        >
          Recent Documents
        </div>
        <div
          style={{
            border: '1px solid var(--color-stone)',
            borderRadius: '6px',
            backgroundColor: 'var(--color-sand)',
            overflow: 'hidden',
          }}
        >
          {loading ? (
            <div className="px-6 py-8 text-sm text-center" style={{ color: 'var(--color-gray-cool)' }}>
              Loading…
            </div>
          ) : recentDocs.length === 0 ? (
            <div className="px-6 py-8 text-sm text-center" style={{ color: 'var(--color-gray-cool)' }}>
              No documents yet.{' '}
              <Link href="/documents" style={{ color: 'var(--color-amber)' }}>
                Upload one
              </Link>{' '}
              to get started.
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr style={{ borderBottom: '1px solid var(--color-stone)' }}>
                  {['Filename', 'Collection', 'Uploaded', 'Status'].map((h) => (
                    <th
                      key={h}
                      className="px-6 py-3 text-left text-[11px] font-medium tracking-[1.5px] uppercase"
                      style={{ color: 'var(--color-gray-cool)' }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {recentDocs.map((doc, i) => {
                  const col = collections.find((c) => c.id === doc.collectionId);
                  return (
                    <tr
                      key={doc.id}
                      style={{
                        borderBottom:
                          i < recentDocs.length - 1 ? '1px solid var(--color-stone)' : 'none',
                      }}
                    >
                      <td className="px-6 py-4 font-medium" style={{ color: 'var(--color-charcoal)' }}>
                        {doc.filename}
                      </td>
                      <td className="px-6 py-4" style={{ color: 'var(--color-gray-cool)' }}>
                        {col ? col.name : <span style={{ opacity: 0.4 }}>—</span>}
                      </td>
                      <td className="px-6 py-4" style={{ color: 'var(--color-gray-cool)' }}>
                        {formatDate(doc.createdAt)}
                      </td>
                      <td className="px-6 py-4">
                        <StatusBadge status={doc.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
