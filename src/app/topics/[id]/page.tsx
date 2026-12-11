import { SYLLABUS_TOPICS } from "@/data/syllabus2026";
import { TopicDetailView } from "@/components/TopicDetailView";

export function generateStaticParams() {
  return SYLLABUS_TOPICS.map((topic) => ({ id: topic.id }));
}

export default async function TopicDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TopicDetailView id={id} />;
}
