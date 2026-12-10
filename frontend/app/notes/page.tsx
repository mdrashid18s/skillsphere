"use client";

import { track } from "@/utils/tracker";
import { useMemo, useState } from "react";
import { BookOpenText, Crown, FileText, Lock, Search, Sparkles } from "lucide-react";
import { useAsync } from "@/hooks/useAsync";
import { notesService, type NoteItem, type NoteOwner } from "@/services/extras.service";
import { PageHeader } from "@/components/dashboard/StudentShell";
import { ButtonLink, Button } from "@/components/common/Button";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/common/Feedback";
import { Modal } from "@/components/common/Modal";
import { PaginationBar, usePagination } from "@/components/common/Pagination";
import { RichText } from "@/components/common/RichText";
import { useToast } from "@/contexts/ToastContext";
import { cn } from "@/utils/cn";

const kb = (n?: number) => (n ? (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`) : "");

function NoteCard({ n, onRead, onOpenFile }: { n: NoteItem; onRead: () => void; onOpenFile: () => void }) {
  return (
    <div className={cn("flex min-w-0 flex-col rounded-2xl border bg-white p-3.5 shadow-card sm:p-5", n.locked ? "border-navy-100" : "border-navy-100 hover:border-navy-300")}>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-2 sm:flex-nowrap">
        <span className={cn("grid h-9 w-9 shrink-0 sm:h-10 sm:w-10 place-items-center rounded-xl", n.locked ? "bg-navy-50 text-navy-400" : "icon-chip")}>
          {n.locked ? <Lock className="h-[18px] w-[18px]" /> : n.hasFile ? <FileText className="h-[18px] w-[18px]" /> : <BookOpenText className="h-[18px] w-[18px]" />}
        </span>
        <div className="order-last min-w-0 basis-full sm:order-none sm:basis-auto sm:flex-1">
          <p className="break-words font-display text-[14px] font-semibold leading-snug text-navy-900 sm:text-[15px]">{n.title}</p>
          <p className="mt-0.5 break-words text-xs text-navy-500 sm:truncate">{[n.topicName, n.hasFile ? `PDF ${kb(n.fileSize)}` : null].filter(Boolean).join(" · ") || "Notes"}</p>
        </div>
        {n.isFree && <span className="ml-auto shrink-0 rounded-full bg-success-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-success-700">Free</span>}
      </div>
      {n.excerpt && <p className={cn("mt-3 line-clamp-3 text-[13px] text-navy-600 sm:text-sm", n.locked && "select-none blur-[3px]")}>{n.excerpt}</p>}
      <div className="mt-4 flex-1" />
      {n.locked ? (
        <ButtonLink href="/subscription" variant="outline" size="sm" className="px-2" leftIcon={<Crown className="h-4 w-4" />}>
          <span className="sm:hidden">Unlock</span>
          <span className="hidden sm:inline">Unlock with the package</span>
        </ButtonLink>
      ) : (
        <div className="grid gap-2 sm:flex">
          {n.excerpt && (
            <Button size="sm" variant="outline" className="flex-1" onClick={onRead}>
              Read
            </Button>
          )}
          {n.hasFile && (
            <Button size="sm" className="flex-1" leftIcon={<FileText className="h-4 w-4" />} onClick={onOpenFile}>
              Open PDF
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

/** Notes of each class / exam: free ones for everybody, the rest with that class's or exam's package. */
export default function NotesPage() {
  const toast = useToast();
  const [owner, setOwner] = useState<NoteOwner | null>(null);
  const [q, setQ] = useState("");
  const [reading, setReading] = useState<NoteItem | null>(null);
  const { data, loading, error, reload } = useAsync(() => notesService.list(owner ?? undefined), [owner?.category, owner?.id]);
  const selected = data?.selected ?? null;

  const filteredNotes = useMemo(
    () => (data?.notes ?? []).filter((n) => `${n.title} ${n.topicName ?? ""} ${n.subjectName ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())),
    [data, q],
  );
  const pager = usePagination(filteredNotes, 12);

  const groups = useMemo(() => {
    const map = new Map<string, NoteItem[]>();
    for (const n of pager.items) {
      const k = n.subjectName ?? "General";
      map.set(k, [...(map.get(k) ?? []), n]);
    }
    return [...map.entries()];
  }, [pager.items]);

  const read = async (n: NoteItem) => {
    try {
      track({ category: "notes", action: "read", label: n.title, data: { noteId: n.id } });
      setReading(await notesService.get(n.id));
    } catch (e) {
      toast.error("Couldn't open the notes", e instanceof Error ? e.message : undefined);
    }
  };
  const openFile = (n: NoteItem) => (track({ category: "notes", action: "open_pdf", label: n.title, data: { noteId: n.id } }), notesService.openFile(n)).catch((e) => toast.error("Couldn't open the PDF", e instanceof Error ? e.message : undefined));

  return (
    <>
      <PageHeader title="Notes" description="Chapter-wise notes for your class or exam." />

      {loading && !data ? (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <CardSkeleton key={i} lines={3} />
          ))}
        </div>
      ) : error || !data ? (
        <ErrorState message={error?.message ?? "Couldn't load the notes."} onRetry={reload} />
      ) : !data.owners.length ? (
        <EmptyState icon={<BookOpenText className="h-5 w-5" />} title="No notes yet" description="Notes for your classes and exams will appear here as soon as they are added." />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Class or exam">
            {data.owners.map((o) => {
              const on = selected?.category === o.category && selected.id === o.id;
              return (
                <button
                  key={`${o.category}-${o.id}`}
                  role="tab"
                  aria-selected={on}
                  onClick={() => { setOwner(o); pager.setPage(1); }}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold ring-1 ring-inset transition",
                    on ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-navy-700 ring-navy-200 hover:ring-navy-400",
                  )}
                >
                  {o.unlocked ? <Crown className={cn("h-3.5 w-3.5", on ? "text-royal-300" : "text-royal-600")} /> : o.free ? <Sparkles className="h-3.5 w-3.5 text-success-600" /> : <Lock className="h-3.5 w-3.5 opacity-60" />}
                  {o.name}
                  <span className={cn("rounded-full px-1.5 text-[11px]", on ? "bg-white/15" : "bg-navy-50")}>{o.total}</span>
                </button>
              );
            })}
          </div>

          {selected && !selected.unlocked && (
            <div className="flex flex-col gap-3 rounded-2xl border border-accent-300 bg-accent-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-navy-700">
                <span className="font-semibold text-navy-900">{selected.name}:</span> {selected.free ? `${selected.free} free note${selected.free === 1 ? "" : "s"} open to you.` : ""} Get the {selected.name} package to unlock all {selected.total} notes.
              </p>
              <ButtonLink href="/subscription" size="sm" variant="primary" leftIcon={<Crown className="h-4 w-4" />}>
                See package
              </ButtonLink>
            </div>
          )}

          <div className="relative max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400" />
            <input value={q} onChange={(e) => { setQ(e.target.value); pager.setPage(1); }} placeholder="Search notes" className="h-10 w-full rounded-xl border border-navy-200 bg-white pl-9 pr-3 text-sm outline-none focus:border-navy-400" />
          </div>

          {loading ? (
            <CardSkeleton lines={4} />
          ) : !groups.length ? (
            <EmptyState icon={<Search className="h-5 w-5" />} title="Nothing found" description="Try another word or pick another class or exam." />
          ) : (
            <>
              {groups.map(([subject, notes]) => (
                <section key={subject}>
                  <h2 className="mb-3 font-display text-lg font-semibold text-navy-900">{subject}</h2>
                  <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2">
                    {notes.map((n) => (
                      <NoteCard key={n.id} n={n} onRead={() => void read(n)} onOpenFile={() => void openFile(n)} />
                    ))}
                  </div>
                </section>
              ))}
              <div className="overflow-hidden rounded-2xl border border-navy-100 bg-white shadow-card">
                <PaginationBar
                  page={pager.page}
                  pageSize={pager.pageSize}
                  total={pager.total}
                  onPageChange={pager.setPage}
                  onPageSizeChange={pager.setPageSize}
                  pageSizeOptions={[12, 24, 48]}
                  className="border-t-0"
                />
              </div>
            </>
          )}
        </div>
      )}

      <Modal open={!!reading} onClose={() => setReading(null)} title={reading?.title ?? ""} description={[reading?.ownerName, reading?.subjectName, reading?.topicName].filter(Boolean).join(" · ")} size="lg">
        {reading && (
          <div className="max-h-[65vh] overflow-y-auto pr-1">
            <RichText as="div" text={reading.body} className="text-[15px] leading-relaxed text-navy-800" />
            {reading.hasFile && (
              <Button className="mt-5" leftIcon={<FileText className="h-4 w-4" />} onClick={() => void openFile(reading)}>
                Open PDF
              </Button>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
