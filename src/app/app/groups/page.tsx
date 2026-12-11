import Link from "next/link";
import { requireUser } from "@/server/auth";
import { myGroups } from "@/server/services/member";
import { Badge, Empty, PageHeader } from "@/components/ui";
import { ActionForm, Submit } from "@/components/client";
import { respondGroupInvite } from "@/app/actions/member";

export const metadata = { title: "مجموعاتي" };
export default async function GroupsPage() {
  const user = await requireUser();
  const groups = (await myGroups(user.id)).filter((g) => g.gm.status !== "declined");
  return (
    <div>
      <PageHeader title="مجموعاتي" subtitle="فرق العمل والمجموعات التي تنتمي إليها" />
      {groups.length === 0 ? <Empty title="لست عضواً في أي مجموعة بعد" hint="يضيفك المشرف أو قائد المجموعة، أو تصلك دعوة للانضمام" icon="UsersRound" /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {groups.map(({ g, gm }) => (
            <div key={g.id} className="card p-5">
              <div className="flex items-center justify-between"><h3 className="font-bold">{g.name}</h3>
                {gm.role === "leader" ? <Badge tone="amber">قائد المجموعة</Badge> : gm.status === "invited" ? <Badge tone="violet">دعوة</Badge> : <Badge tone="green">عضو</Badge>}</div>
              <p className="mt-2 line-clamp-3 text-sm text-muted">{g.description}</p>
              {gm.status === "invited" ? (
                <div className="mt-4 flex gap-2">
                  <ActionForm action={respondGroupInvite}><input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="decision" value="accept" /><Submit className="btn-teal btn-sm">قبول الدعوة</Submit></ActionForm>
                  <ActionForm action={respondGroupInvite}><input type="hidden" name="groupId" value={g.id} /><input type="hidden" name="decision" value="decline" /><Submit className="btn-outline btn-sm">اعتذار</Submit></ActionForm>
                </div>
              ) : <Link href={`/app/groups/${g.id}`} className="btn-primary btn-sm mt-4">دخول المجموعة</Link>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
