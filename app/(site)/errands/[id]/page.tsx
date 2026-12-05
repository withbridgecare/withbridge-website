import '../../../styles/errand.css';
import type { Metadata } from 'next';
import { ErrandDetailView } from './ErrandDetailView';

export const metadata: Metadata = {
  title: '심부름 상세',
  robots: { index: false, follow: false },
};

export default async function ErrandDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <main className="er-main">
      <div className="er-wrap">
        <ErrandDetailView id={id} />
      </div>
    </main>
  );
}
