'use client';

import { useState, useRef, useEffect } from 'react';
import { Search, Sparkles, FileText, ChevronDown, ArrowRight, Loader2, X, Clock } from 'lucide-react';
import { queryDocuments, getCollections, type QueryResult, type Collection } from '@/lib/api';
import { cn } from '@/lib/utils';

export default function SearchPage() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<QueryResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedCollection, setSelectedCollection] = useState<string>('');
  const [collections, setCollections] = useState<Collection[]>([]);
  const [topK, setTopK] = useState(5);
  const [showFilters, setShowFilters] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [latency, setLatency] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getCollections()
      .then((data) => setCollections(data.collections))
      .catch(() => {});
    
    // Load recent searches from localStorage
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

    // Save to recent searches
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
    if (e.key === 'Enter') {
      handleSearch();
    }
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
    <div className="min-h-screen relative noise-bg">
      <div className="relative z-10 max-w-4xl mx-auto px-6 pt-12 pb-24">
        {/* Header */}
        <div
          className={cn(
            'transition-all duration-500 ease-out',
            searched ? 'mb-8' : 'mb-0 pt-[18vh]'
          )}
        >
          <div
            className={cn(
              'transition-all duration-500 ease-out',
              searched ? 'opacity-0 h-0 overflow-hidden' : 'opacity-100 mb-8'
            )}
          >
            <div className="flex items-center gap-3 mb-3">
              <Sparkles className="h-6 w-6 text-primary animate-pulse-subtle" />
              <h1 className="text-4xl font-bold tracking-tight text-foreground">
                Search your knowledge
              </h1>
            </div>
            <p className="text-lg text-muted-foreground max-w-xl">
              Ask anything — Infex uses semantic search with QuOTE-style hypothetical question embeddings to find the most relevant passages.
            </p>
          </div>

          {/* Search bar */}
          <div className="relative group">
            <div
              className={cn(
                'flex items-center gap-3 rounded-2xl border-2 bg-card px-5 py-4 transition-all duration-300',
                'shadow-lg shadow-primary/5',
                loading
                  ? 'border-primary/50 animate-glow'
                  : 'border-border group-focus-within:border-primary/40 group-focus-within:shadow-xl group-focus-within:shadow-primary/10'
              )}
            >
              {loading ? (
                <Loader2 className="h-5 w-5 text-primary animate-spin flex-shrink-0" />
              ) : (
                <Search className="h-5 w-5 text-muted-foreground flex-shrink-0" />
              )}
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="What would you like to find?"
                className="flex-1 bg-transparent text-foreground placeholder:text-muted-foreground/60 outline-none text-base"
              />
              {query && (
                <button
                  onClick={clearSearch}
                  className="p-1 rounded-lg hover:bg-accent transition-colors"
                >
                  <X className="h-4 w-4 text-muted-foreground" />
                </button>
              )}
              <button
                onClick={() => handleSearch()}
                disabled={loading || !query.trim()}
                className={cn(
                  'flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-all duration-200',
                  'bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed',
                  'active:scale-95'
                )}
              >
                <span className="hidden sm:inline">Search</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Filters toggle */}
          <div className="mt-3 flex items-center gap-4">
            <button
              onClick={() => setShowFilters(!showFilters)}
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <ChevronDown
                className={cn(
                  'h-3.5 w-3.5 transition-transform duration-200',
                  showFilters && 'rotate-180'
                )}
              />
              Filters
            </button>
            {latency !== null && (
              <span className="text-xs text-muted-foreground/60 animate-fade-in">
                {results.length} result{results.length !== 1 ? 's' : ''} in {latency}ms
              </span>
            )}
          </div>

          {/* Filter panel */}
          <div
            className={cn(
              'overflow-hidden transition-all duration-300 ease-out',
              showFilters ? 'max-h-32 mt-3 opacity-100' : 'max-h-0 opacity-0'
            )}
          >
            <div className="flex items-center gap-4 p-4 rounded-xl bg-card border border-border">
              <div className="flex-1">
                <label className="text-xs font-medium text-muted-foreground mb-1 block">
                  Collection
                </label>
                <select
                  value={selectedCollection}
                  onChange={(e) => setSelectedCollection(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-primary/40"
                >
                  <option value="">All collections</option>
                  {collections.map((col) => (
                    <option key={col.id} value={col.name}>
                      {col.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="w-28">
                <label className="text-xs font-medium text-muted-foreground mb-1 block">
                  Results
                </label>
                <select
                  value={topK}
                  onChange={(e) => setTopK(Number(e.target.value))}
                  className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm outline-none focus:border-primary/40"
                >
                  {[3, 5, 10, 15, 20].map((k) => (
                    <option key={k} value={k}>
                      Top {k}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>

        {/* Recent searches (shown when not searched) */}
        {!searched && recentSearches.length > 0 && (
          <div className="mt-6 animate-fade-in-up">
            <h3 className="text-xs font-medium text-muted-foreground mb-3 uppercase tracking-wider">
              Recent searches
            </h3>
            <div className="flex flex-wrap gap-2">
              {recentSearches.map((s, i) => (
                <button
                  key={i}
                  onClick={() => {
                    setQuery(s);
                    handleSearch(s);
                  }}
                  className="flex items-center gap-2 rounded-xl border border-border bg-card px-3 py-1.5 text-sm text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all duration-200 hover:shadow-sm"
                >
                  <Clock className="h-3 w-3" />
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="mt-6 rounded-xl bg-destructive/10 border border-destructive/20 p-4 text-sm text-destructive animate-scale-in">
            {error}
          </div>
        )}

        {/* Results */}
        {searched && !loading && results.length === 0 && !error && (
          <div className="mt-12 text-center animate-fade-in-up">
            <Search className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
            <p className="text-muted-foreground">No results found</p>
            <p className="text-sm text-muted-foreground/60 mt-1">
              Try a different query or check your document collections
            </p>
          </div>
        )}

        {/* Loading skeleton */}
        {loading && (
          <div className="mt-6 space-y-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="rounded-2xl border border-border bg-card p-6 animate-shimmer"
                style={{ animationDelay: `${i * 0.2}s` }}
              >
                <div className="h-4 w-1/3 bg-muted rounded-lg mb-3" />
                <div className="space-y-2">
                  <div className="h-3 w-full bg-muted rounded-lg" />
                  <div className="h-3 w-4/5 bg-muted rounded-lg" />
                  <div className="h-3 w-2/3 bg-muted rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        )}

        {results.length > 0 && (
          <div className="mt-6 space-y-4 stagger-children">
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
      className={cn(
        'group rounded-2xl border border-border bg-card p-6 transition-all duration-300',
        'hover:shadow-lg hover:shadow-primary/5 hover:border-primary/20',
        'cursor-pointer'
      )}
      onClick={() => setExpanded(!expanded)}
    >
      <div className="flex items-start justify-between gap-4 mb-3">
        <div className="flex items-center gap-3">
          <span className="flex items-center justify-center h-7 w-7 rounded-lg bg-primary/10 text-primary text-xs font-bold">
            {rank}
          </span>
          {result.document && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <FileText className="h-3.5 w-3.5" />
              <span className="font-medium">{result.document.filename}</span>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="h-1.5 w-16 rounded-full bg-muted overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500"
              style={{ width: `${scorePercent}%` }}
            />
          </div>
          <span className="text-xs font-mono text-muted-foreground">{scorePercent}%</span>
        </div>
      </div>

      {/* Matched question */}
      <div className="mb-2">
        <span className="text-xs font-medium text-primary/70 uppercase tracking-wider">
          Matched question
        </span>
        <p className="text-sm text-foreground/80 mt-0.5 italic">
          &ldquo;{result.question}&rdquo;
        </p>
      </div>

      {/* Content preview / full */}
      <div
        className={cn(
          'text-sm text-foreground/70 leading-relaxed transition-all duration-300',
          expanded ? '' : 'line-clamp-3'
        )}
      >
        {result.chunk.content}
      </div>

      {/* Expand indicator */}
      <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground/50">
        <ChevronDown
          className={cn(
            'h-3 w-3 transition-transform duration-200',
            expanded && 'rotate-180'
          )}
        />
        {expanded ? 'Show less' : 'Show more'}
      </div>
    </div>
  );
}
