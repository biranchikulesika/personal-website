import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ContentService } from '@/lib/services/content.service';
import { getAuthService } from '@/lib/auth';
import { ComposeWorkspace } from './compose-workspace-loader';

export const metadata: Metadata = {
  title: { absolute: 'Compose' },
  description: 'Full-page IDE-grade MDX composer for essays, notes, and Now entries.',
  robots: {
    index: false,
    follow: false,
  },
};

interface ComposePageProps {
  searchParams: Promise<{
    slug?: string;
    type?: 'post' | 'note' | 'now';
  }>;
}

export default async function ComposePage({ searchParams }: ComposePageProps) {
  try {
    const authService = getAuthService();
    await authService.requireAdmin();
  } catch {
    redirect('/admin/login?next=/admin/compose');
  }

  const { slug, type } = await searchParams;
  const contentService = new ContentService();

  const [mediaItems, allPosts, allNotes, allNow, allBooks, post, note] =
    await Promise.all([
      contentService.getMedia(),
      contentService.getAllPosts(),
      contentService.getAllNotes(),
      contentService.getNowEntries(),
      contentService.getAllBooks(),
      slug && type !== 'note' && type !== 'now'
        ? contentService.getPost(slug)
        : Promise.resolve(null),
      slug && type === 'note'
        ? contentService.getNote(slug)
        : Promise.resolve(null),
    ]);

  // Content manager links by slug, but Now entries are also addressable by
  // id -- match either so reopening an entry loads its body.
  const now =
    slug && type === 'now'
      ? allNow.find((e) => e.id === slug || e.slug === slug) || null
      : null;

  return (
    <ComposeWorkspace
      initialDocument={{
        docType: type || (note ? 'note' : 'post'),
        slug,
        post: post || undefined,
        note: note || undefined,
        now: now || undefined,
      }}
      allPosts={allPosts}
      allNotes={allNotes}
      allBooks={allBooks}
      mediaItems={mediaItems}
    />
  );
}