import { redirect } from "next/navigation";

/** صفحة المجتمع انتقلت إلى /app/communities/[id] */
export default async function OldClubPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  redirect(`/app/communities/${id}`);
}
