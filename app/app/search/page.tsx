'use client';

import { useState, useRef, useEffect } from 'react';
import { FileText, ChevronDown, Clock, X } from 'lucide-react';
import { queryDocuments, getCollections, type QueryResult, type Collection } from '@/lib/api';

export default function SearchPage() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<QueryResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCollection, setSelectedCollection] = useState<string>('');
  const [collections, setCollections] = useState<Collection[]>([]);
  const [topK, setTopK] = useState(5);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [latency, setLatency] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getCollections()
      .then((data) => setCollections(data.collections))
      .catch(() => {});

    const saved = localStorage.getItem('infex-recent-searches');
    if (saved) setRecentSearches(JSON.parse(saved));

    inputRef.current?.focus();
  }, []);

  const handleSearch = async (searchQuery?: string) => {
    const q = searchQuery || query;
    if (!q.trim()) return;

    setLoading(true);
    setError(null);
    setSearched(true);

    const updated = [q, ...recentSearches.filter((s) => s !== q)].slice(0, 5);
    setRecentSearches(updated);
    localStorage.setItem('infex-recent-searches', JSON.stringify(updated));

    const start = performance.now();

    try {
      const data = await queryDocuments({
        query: q,
        collection: selectedCollection || undefined,
        top_k: topK,
      });
      setLatency(Math.round(performance.now() - start));
      setResults(data.results);
    } catch (err: any) {
      setError(err.message || 'Search failed');
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSearch();
  };

  const clearSearch = () => {
    setQuery('');
    setResults([]);
    setSearched(false);
    setError(null);
    setLatency(null);
    inputRef.current?.focus();
  };

  return (
    <div className="min-h-screen" style={{ background: 'var(--color-cream)' }}>
      <div className="max-w-4xl mx-auto px-6 pt-12 pb-24">

        {/* Page header */}
        <div className="mb-8">
          <h1
            className="text-3xl mb-1"
            style={{ fontWeight: 700, color: 'var(--color-charcoal)', fontFamily: 'Satoshi, sans-serif' }}
          >
            Search
          </h1>
          <p style={{ color: 'var(--color-gray-cool)', fontSize: '0.95rem' }}>
            Semantic search across your document collections
          </p>
        </div>

        {/* Search bar */}
        <div className="flex gap-0 mb-4">
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="What would you like to find?"
            style={{
              flex: 1,
              background: '#fff',
              border: '1px solid var(--color-stone)',
              borderRight: 'none',
              borderRadius: '4px 0 0 4px',
              padding: '10px 14px',
              fontSize: '0.95rem',
              color: 'var(--color-charcoal)',
              outline: 'none',
            }}
          />
          {query && (
            <button
              onClick={clearSearch}
              style={{
                background: '#fff',
                border: '1px solid var(--color-stone)',
                borderRight: 'none',
                padding: '0 10px',
                color: 'var(--color-gray-cool)',
                cursor: 'pointer',
              }}
            >
              <X size={14} />
            </button>
          )}
          <button
            onClick={() => handleSearch()}
            disabled={loading || !query.trim()}
            style={{
              background: loading || !query.trim() ? 'var(--color-stone)' : 'var(--color-amber)',
              color: loading || !query.trim() ? 'var(--color-gray-cool)' : '#fff',
              border: 'none',
              borderRadius: '0 4px 4px 0',
              padding: '10px 20px',
              fontSize: '0.875rem',
              fontWeight: 600,
              cursor: loading || !query.trim() ? 'not-allowed' : 'pointer',
              whiteSpace: 'nowrap',
              fontFamily: 'Satoshi, sans-serif',
              transition: 'background 0.15s',
            }}
            onMouseEnter={(e) => {
              if (!loading && query.trim()) {
                (e.currentTarget as HTMLButtonElement).style.background = 'var(--color-amber-deep)';
              }
            }}
            onMouseLeave={(e) => {
              if (!loading && query.trim()) {
                (e.currentTarget as HTMLButtonElement).style.background = 'var(--color-amber)';
              }
            }}
          >
            {loading ? 'Searching…' : 'Search →'}
          </button>
        </div>

        {/* Filter row */}
        <div className="flex items-center gap-3 mb-6 flex-wrap">
          {/* Collection pills */}
          <button
            onClick={() => setSelectedCollection('')}
            style={{
              background: selectedCollection === '' ? 'var(--color-amber)' : 'var(--color-sand)',
              color: selectedCollection === '' ? '#fff' : 'var(--color-charcoal)',
              border: '1px solid var(--color-stone)',
              borderRadius: '4px',
              padding: '5px 12px',
              fontSize: '0.8rem',
              fontWeight: 500,
              cursor: 'pointer',
              transition: 'background 0.15s',
            }}
          >
            All collections
          </button>
          {collections.map((col) => (
            <button
              key={col.id}
              onClick={() => setSelectedCollection(col.name)}
              style={{
                background: selectedCollection === col.name ? 'var(--color-amber)' : 'var(--color-sand)',
                color: selectedCollection === col.name ? '#fff' : 'var(--color-charcoal)',
                border: '1px solid var(--color-stone)',
                borderRadius: '4px',
                padding: '5px 12px',
                fontSize: '0.8rem',
                fontWeight: 500,
                cursor: 'pointer',
                transition: 'background 0.15s',
              }}
            >
              {col.name}
            </button>
          ))}

          {/* Divider */}
          <div style={{ width: 1, height: 20, background: 'var(--color-stone)', margin: '0 4px' }} />

          {/* Top K selector */}
          <div className="flex items-center gap-2">
            <span
              className="label-caps"
              style={{ color: 'var(--color-gray-cool)' }}
            >
              Top
            </span>
            <select
              value={topK}
              onChange={(e) => setTopK(Number(e.target.value))}
              style={{
                background: 'var(--color-sand)',
                border: '1px solid var(--color-stone)',
                borderRadius: '4px',
                padding: '5px 8px',
                fontSize: '0.8rem',
                color: 'var(--color-charcoal)',
                outline: 'none',
                cursor: 'pointer',
              }}
            >
              {[3, 5, 10, 15, 20].map((k) => (
                <option key={k} value={k}>{k}</option>
              ))}
            </select>
          </div>

          {latency !== null && (
            <span style={{ marginLeft: 'auto', fontSize: '0.75rem', color: 'var(--color-gray-light)' }}>
              {results.length} result{results.length !== 1 ? 's' : ''} · {latency}ms
            </span>
          )}
        </div>

        {/* Recent searches */}
        {!searched && recentSearches.length > 0 && (
          <div className="mb-6">
            <div className="label-caps mb-2" style={{ color: 'var(--color-gray-cool)' }}>Recent searches</div>
            <div className="flex flex-wrap gap-2">
              {recentSearches.map((s, i) => (
                <button
                  key={i}
                  onClick={() => { setQuery(s); handleSearch(s); }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    background: 'var(--color-sand)',
                    border: '1px solid var(--color-stone)',
                    borderRadius: '4px',
                    padding: '5px 12px',
                    fontSize: '0.8rem',
                    color: 'var(--color-gray-cool)',
                    cursor: 'pointer',
                  }}
                >
                  <Clock size={11} />
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Error */}
        {error && (
          <div
            className="mb-6"
            style={{
              background: '#FEF2F2',
              border: '1px solid #FECACA',
              borderRadius: '6px',
              padding: '12px 16px',
              fontSize: '0.875rem',
              color: '#DC2626',
            }}
          >
            {error}
          </div>
        )}

        {/* Empty state after search */}
        {searched && !loading && results.length === 0 && !error && (
          <div className="text-center py-16">
            <p style={{ color: 'var(--color-gray-cool)', marginBottom: 4 }}>No results found</p>
            <p style={{ fontSize: '0.875rem', color: 'var(--color-gray-light)' }}>
              Try a different query or check your document collections
            </p>
          </div>
        )}

        {/* Loading skeletons */}
        {loading && (
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                style={{
                  background: 'var(--color-sand)',
                  border: '1px solid var(--color-stone)',
                  borderRadius: '6px',
                  padding: '24px',
                  opacity: 1 - i * 0.2,
                }}
              >
                <div style={{ height: 12, width: '35%', background: 'var(--color-stone)', borderRadius: 3, marginBottom: 12 }} />
                <div style={{ height: 10, width: '100%', background: 'var(--color-stone)', borderRadius: 3, marginBottom: 8 }} />
                <div style={{ height: 10, width: '80%', background: 'var(--color-stone)', borderRadius: 3 }} />
              </div>
            ))}
          </div>
        )}

        {/* Results */}
        {results.length > 0 && (
          <div className="space-y-4">
            {results.map((result, index) => (
              <ResultCard key={result.chunk.id} result={result} rank={index + 1} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ResultCard({ result, rank }: { result: QueryResult; rank: number }) {
  const [expanded, setExpanded] = useState(false);
  const scorePercent = Math.round(result.score * 100);

  return (
    <div
      onClick={() => setExpanded(!expanded)}
      style={{
        background: '#fff',
        border: '1px solid var(--color-stone)',
        borderRadius: '6px',
        padding: '20px 24px',
        cursor: 'pointer',
        transition: 'border-color 0.15s, background 0.15s',
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--color-amber)';
        (e.currentTarget as HTMLDivElement).style.background = 'var(--color-sand)';
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--color-stone)';
        (e.currentTarget as HTMLDivElement).style.background = '#fff';
      }}
    >
      {/* Top row */}
      <div className="flex items-start justify-between gap-4 mb-3">
        <div className="flex items-center gap-3">
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: 22,
              height: 22,
              borderRadius: '4px',
              background: 'var(--color-amber-light)',
              color: 'var(--color-amber-deep)',
              fontSize: '0.7rem',
              fontWeight: 700,
              flexShrink: 0,
            }}
          >
            {rank}
          </span>
          {result.document && (
            <div className="flex items-center gap-2">
              <FileText size={13} style={{ color: 'var(--color-gray-cool)', flexShrink: 0 }} />
              <span style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--color-charcoal)' }}>
                {result.document.filename}
              </span>
              {result.chunk.page_number && (
                <span className="label-caps" style={{ color: 'var(--color-gray-light)' }}>
                  p. {result.chunk.page_number}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Score + badges row */}
        <div className="flex items-center gap-2 flex-shrink-0">
          {result.chunk.content_type && result.chunk.content_type !== 'text' && (
            <span className="badge badge-info">
              {result.chunk.content_type}
            </span>
          )}
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              background: 'var(--color-amber-light)',
              border: '1px solid var(--color-amber)',
              borderRadius: '4px',
              padding: '2px 8px',
              fontSize: '0.7rem',
              fontWeight: 600,
              color: 'var(--color-amber-deep)',
            }}
          >
            {scorePercent}% match
          </span>
        </div>
      </div>

      {/* Matched question */}
      {result.question && (
        <div className="mb-2">
          <span className="label-caps" style={{ color: 'var(--color-amber-deep)' }}>Matched question</span>
          <p style={{ fontSize: '0.875rem', color: 'var(--color-charcoal)', fontStyle: 'italic', marginTop: 2 }}>
            &ldquo;{result.question}&rdquo;
          </p>
        </div>
      )}

      {/* Content snippet */}
      <p
        style={{
          fontSize: '0.875rem',
          color: 'var(--color-gray-cool)',
          lineHeight: 1.6,
          display: '-webkit-box',
          WebkitLineClamp: expanded ? undefined : 3,
          WebkitBoxOrient: 'vertical' as any,
          overflow: expanded ? 'visible' : 'hidden',
        }}
      >
        {result.chunk.content}
      </p>

      {/* Expand */}
      <div
        className="flex items-center gap-1 mt-3"
        style={{ fontSize: '0.75rem', color: 'var(--color-gray-light)' }}
      >
        <ChevronDown
          size={12}
          style={{ transform: expanded ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}
        />
        {expanded ? 'Show less' : 'Show more'}
      </div>
    </div>
  );
}
