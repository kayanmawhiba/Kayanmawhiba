import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth";
import { myCommunities, communityCards } from "@/server/services/structure";

/** «مجتمعي»: يوجّه العضو إلى صفحة مجتمعه الأساسي، أو إلى مجتمع الموهوبين للتعريف إن لم يُحدَّد مجتمعه بعد */
export default async function MyCommunity() {
  const user = await requireUser();
  const { primary } = await myCommunities(user.id);
  if (primary) redirect(`/app/communities/${primary.c.id}`);
  const cards = await communityCards();
  redirect(cards[0] ? `/app/communities/${cards[0].id}` : "/app/clubs");
}
