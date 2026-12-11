import Link from "next/link";
import { CalendarDays, MapPin, Video, Layers } from "lucide-react";
import { Badge, DynIcon, statusTone } from "./ui";
import { fmtDateTime } from "@/lib/utils";
import { EVENT_STRUCTURE, REG_STATUS } from "@/lib/labels";
import type { InferSelectModel } from "drizzle-orm";
import type { events, eventTypes } from "@/server/db/schema";

export function EventCard({ e, t, href, regStatus }: { e: InferSelectModel<typeof events>; t: InferSelectModel<typeof eventTypes> | null; href: string; regStatus?: string }) {
  const color = t?.color ?? "#0E7490";
  return (
    <Link href={href} className="card card-hover group flex flex-col overflow-hidden">
      <div className="relative h-24 overflow-hidden" style={{ background: `linear-gradient(135deg, ${color}, #0B1F3A)` }}>
        {e.coverUrl && <img src={e.coverUrl} alt="" className="absolute inset-0 size-full object-cover opacity-60" />}
        <div className="dots absolute inset-0" />
        <span className="absolute bottom-3 right-4 grid size-10 place-items-center rounded-xl bg-white/15 text-white ring-1 ring-white/25 backdrop-blur"><DynIcon name={t?.icon} className="size-5" /></span>
        {regStatus && <span className="absolute top-3 left-3"><Badge tone={statusTone(regStatus)}>{REG_STATUS[regStatus]}</Badge></span>}
      </div>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex flex-wrap gap-1.5">{t && <Badge color={color}>{t.name}</Badge>}{e.structure !== "single" && <Badge tone="slate"><Layers className="size-3" />{EVENT_STRUCTURE[e.structure]}</Badge>}</div>
        <h3 className="mt-2 font-semibold leading-snug text-ink group-hover:text-brand-600">{e.title}</h3>
        {e.summary && <p className="mt-1 line-clamp-2 text-sm text-muted">{e.summary}</p>}
        <div className="mt-auto space-y-1 pt-3 text-xs text-muted">
          <div className="flex items-center gap-1.5"><CalendarDays className="size-3.5" />{fmtDateTime(e.startAt)}</div>
          {e.location ? <div className="flex items-center gap-1.5"><MapPin className="size-3.5" />{e.location}</div> : e.onlineUrl ? <div className="flex items-center gap-1.5"><Video className="size-3.5" />عن بُعد</div> : null}
        </div>
      </div>
    </Link>
  );
}
