'use client';

import Link from 'next/link';
import { Folder, FileText, MoreVertical, Edit, Trash2, ArrowUpRight } from 'lucide-react';
import { type Collection } from '@/lib/api';
import { useState } from 'react';
import { cn } from '@/lib/utils';

interface CollectionCardProps {
  collection: Collection;
  onEdit: (collection: Collection) => void;
  onDelete: (collection: Collection) => void;
}

export function CollectionCard({ collection, onEdit, onDelete }: CollectionCardProps) {
  const [showMenu, setShowMenu] = useState(false);
  const docCount = collection.document_count || 0;

  return (
    <div className="group relative rounded-2xl border border-border bg-card p-6 transition-all duration-300 hover:shadow-xl hover:shadow-primary/5 hover:border-primary/20 hover:-translate-y-0.5">
      {/* Top row */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-primary/10 p-2.5 transition-colors duration-200 group-hover:bg-primary/15">
            <Folder className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h3 className="font-semibold text-foreground group-hover:text-primary transition-colors duration-200">
              {collection.name}
            </h3>
            {collection.description && (
              <p className="text-sm text-muted-foreground mt-0.5 line-clamp-1">
                {collection.description}
              </p>
            )}
          </div>
        </div>
        
        <div className="relative z-10">
          <button
            onClick={(e) => {
              e.preventDefault();
              setShowMenu(!showMenu);
            }}
            className="rounded-xl p-1.5 hover:bg-accent opacity-0 group-hover:opacity-100 transition-all duration-200"
          >
            <MoreVertical className="h-4 w-4 text-muted-foreground" />
          </button>
          
          {showMenu && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setShowMenu(false)}
              />
              <div className="absolute right-0 top-9 z-20 w-44 rounded-xl border border-border bg-popover shadow-xl animate-scale-in overflow-hidden">
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    onEdit(collection);
                    setShowMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-accent transition-colors"
                >
                  <Edit className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    onDelete(collection);
                    setShowMenu(false);
                  }}
                  className="w-full flex items-center gap-2 px-4 py-2.5 text-sm hover:bg-destructive/10 text-destructive transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Stats row */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <FileText className="h-3.5 w-3.5" />
          <span>
            {docCount} document{docCount !== 1 ? 's' : ''}
          </span>
        </div>
        <ArrowUpRight className="h-4 w-4 text-muted-foreground/0 group-hover:text-primary transition-all duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </div>

      {/* Date */}
      <div className="mt-3 text-xs text-muted-foreground/60">
        Created {new Date(collection.createdAt).toLocaleDateString()}
      </div>

      <Link
        href={`/collections/${collection.id}`}
        className="absolute inset-0 z-0"
        aria-label={`View ${collection.name}`}
      />
    </div>
  );
}

