'use client';

import { useEffect, useMemo, useState } from 'react';
import type { BlogPost, NoteItem } from '@/lib/types';
import { NoSearchResults, NoContentState } from '@/components/ui/states';

interface DraftsModalProps {
  isOpen: boolean;
  onClose: () => void;
  posts: BlogPost[];
  notes: NoteItem[];
  onSelect: (doc: BlogPost | NoteItem, type: 'post' | 'note') => void;
}

/**
 * Modal for opening an existing essay or note in a new compose tab.
 * Isolated and lazy-loaded so filtering/rendering the list never runs while typing.
 */
export function DraftsModal({
  isOpen,
  onClose,
  posts,
  notes,
  onSelect,
}: DraftsModalProps) {
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const filteredItems = useMemo(() => {
    if (!isOpen) return [];
    const q = searchQuery.toLowerCase();
    return [
      ...posts.map((p) => ({ ...p, itemKind: 'post' as const })),
      ...notes.map((n) => ({ ...n, itemKind: 'note' as const })),
    ].filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.slug.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
    );
  }, [isOpen, posts, notes, searchQuery]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/60 backdrop-blur-xs p-4 animate-in fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-2xl border border-tinted/20 bg-ink shadow-2xl flex flex-col max-h-[80vh] overflow-hidden text-paper/90">
        <div className="flex items-center justify-between p-4 border-b border-tinted/20 bg-night-soft">
          <div className="flex items-center gap-2">
            <span className="text-base">📁</span>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-paper">
              Open Existing Draft or Note
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-ink-soft hover:text-paper p-1"
          >
            ✕
          </button>
        </div>

        <div className="p-3 border-b border-tinted/20">
          <input
            type="text"
            placeholder="Search essays or notes by title..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            autoFocus
            className="w-full rounded-lg border border-tinted/20 bg-night-soft px-3.5 py-2 text-xs text-paper placeholder-ink-soft/50 focus:border-tinted/40 focus:outline-none"
          />
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
          {filteredItems.length === 0 ? (
            searchQuery ? (
              <NoSearchResults
                compact
                query={searchQuery}
                onReset={() => setSearchQuery('')}
              />
            ) : (
              <NoContentState
                compact
                title="No drafts found"
                description="Create a new document to begin writing."
              />
            )
          ) : (
            filteredItems.map((item) => (
              <button
                key={`${item.itemKind}-${item.slug}`}
                type="button"
                onClick={() => onSelect(item, item.itemKind)}
                className="w-full flex items-center justify-between p-3 rounded-lg bg-night-soft/60 hover:bg-night-soft border border-transparent hover:border-tinted/20 text-left transition-all group"
              >
                <div className="flex flex-col min-w-0 pr-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs">
                      {item.itemKind === 'post' ? '📄' : '📝'}
                    </span>
                    <span className="text-xs font-semibold text-paper/90 group-hover:text-accent truncate">
                      {item.title}
                    </span>
                  </div>
                  <span className="text-[11px] text-ink-soft truncate mt-0.5">
                    {item.description || 'No description'}
                  </span>
                </div>
                <div className="text-[10px] font-mono text-ink-soft uppercase shrink-0">
                  {item.itemKind} ↗
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
