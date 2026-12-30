import { generatePageMetadata } from '@/lib/seoUtils';
import ResultPage from '@/components/CommonSections/Result_page';

export const metadata = generatePageMetadata({
  title: 'Verified Results 2026 | Aurous Academy - Success Stories of IIT-JEE & NEET Qualifiers',
  description: 'Browse all verified results of Aurous Academy students who qualified IIT-JEE, NEET, and Foundation & Boards examinations in 2026.',
  keywords: 'verified results 2026, IIT-JEE results, NEET results, Aurous Academy results, student success stories',
  canonical: 'https://aurousacademy.com/verified-results',
});

export default function VerifiedResultsPage() {
  return <ResultPage />;
}
