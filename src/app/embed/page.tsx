import { readStoriesForDays } from '@/lib/storage';
import { sortStoriesByRank } from '@/lib/ranking';
import { ROLLING_DAY_BLOBS } from '@/lib/config';
import { EmbedView } from '@/components/organisms/embed-view';

export const dynamic = 'force-dynamic';

export default async function EmbedPage() {
  const stories = await readStoriesForDays(ROLLING_DAY_BLOBS);
  const renderedAt = new Date().getTime();

  return <EmbedView initialStories={sortStoriesByRank(stories)} renderedAt={renderedAt} />;
}
