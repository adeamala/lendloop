"use client";

import { useMutation, usePaginatedQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { Category } from "../../../convex/schema";
import { useCurrentUser } from "@/components/CurrentUser";
import { Board, Button, ErrorNote, Flap, LoadMore, Loading, SignedInPage } from "@/components/ui";
import { errorMessage, formatDay, todayUtc } from "@/lib/format";
import { AVAILABILITY_LABELS, CATEGORY_COLORS, CATEGORY_LABELS, CONDITION_LABELS, categories } from "@/lib/labels";

type ToolView = (typeof api.tools.list._returnType)["page"][number];

const AVAILABILITY_COLOR = { available: "text-emerald-400", reserved: "text-amber-300", on_loan: "text-red-400" } as const;

export default function ToolsPage() {
  return (
    <SignedInPage>
      <ToolList />
    </SignedInPage>
  );
}

function ToolList() {
  const [category, setCategory] = useState<Category | "">("");
  const state = useCurrentUser();
  const isAdmin = state.status === "ready" && state.me.role === "admin";
  const { results, status, loadMore } = usePaginatedQuery(
    api.tools.list,
    category ? { category } : {},
    { initialNumItems: 20 },
  );
  const free = results.filter((t) => t.availability === "available").length;
  return (
    <>
      <fieldset className="mb-4 flex flex-wrap gap-2">
        <legend className="sr-only">Category</legend>
        {[{ value: "" as const, label: "All lines", color: "#111" }, ...categories.map((c) => ({ value: c, label: CATEGORY_LABELS[c], color: CATEGORY_COLORS[c] }))].map(
          (c) => (
            <button
              key={c.value}
              type="button"
              aria-pressed={category === c.value}
              onClick={() => setCategory(c.value)}
              className="flex min-h-9 items-center gap-2 rounded-md border-[1.5px] border-neutral-200 px-3 text-sm font-semibold hover:border-neutral-400 aria-pressed:border-neutral-900"
            >
              <span aria-hidden className="size-3 rounded-full" style={{ background: c.color }} />
              {c.label}
            </button>
          ),
        )}
      </fieldset>
      <Board title="Tools on the street" meta={status !== "LoadingFirstPage" && `${results.length} listed · ${free} available`}>
        {status === "LoadingFirstPage" ? (
          <Loading />
        ) : results.length === 0 ? (
          <p className="rounded-md bg-row p-6 text-center font-mono text-neutral-400">No tools on this line yet.</p>
        ) : (
          <>
            <div aria-hidden className="mb-1 hidden grid-cols-[minmax(0,1fr)_7.5rem_9.5rem_5.5rem_6rem_17rem] gap-4 px-3 text-xs text-neutral-400 lg:grid">
              <span>Tool</span>
              <span>Line</span>
              <span>Owner</span>
              <span>Back by</span>
              <span>Status</span>
              <span />
            </div>
            <ul className="space-y-1.5">
              {results.map((t) => (
                <ToolRow key={t._id} tool={t} isAdmin={isAdmin} />
              ))}
            </ul>
          </>
        )}
      </Board>
      <LoadMore status={status} loadMore={loadMore} />
    </>
  );
}

// One board row. The borrow form opens under the row, across its full width.
function ToolRow({ tool: t, isAdmin }: { tool: ToolView; isAdmin: boolean }) {
  const [asking, setAsking] = useState(false);
  return (
    <li className="rounded-md bg-row px-3 py-3">
      <div className="grid grid-cols-2 items-center gap-x-4 gap-y-1.5 font-mono font-bold uppercase lg:grid-cols-[minmax(0,1fr)_7.5rem_9.5rem_5.5rem_6rem_17rem]">
        <div className="col-span-2 lg:col-span-1">
          <Flap text={t.name} />
        </div>
        <span style={{ color: CATEGORY_COLORS[t.category] }}>{CATEGORY_LABELS[t.category]}</span>
        <span className="text-white">
          {t.isMine ? "You" : t.ownerName}
          {t.ownerTrusted && (
            <span className="text-emerald-400" title="Trusted lender">
              {" "}
              ★<span className="sr-only">Trusted lender</span>
            </span>
          )}
        </span>
        <span className={`text-flap ${t.backBy ? "" : "max-lg:hidden"}`}>
          {t.backBy ? (
            <>
              <span className="lg:hidden">Back </span>
              {formatDay(t.backBy)}
            </>
          ) : (
            "—"
          )}
        </span>
        <span className={AVAILABILITY_COLOR[t.availability]}>{AVAILABILITY_LABELS[t.availability]}</span>
        <div className="col-span-2 flex flex-wrap gap-2 font-sans normal-case lg:col-span-1 lg:justify-end">
          {!t.isMine && !asking && <Button onClick={() => setAsking(true)}>Ask to borrow</Button>}
          {isAdmin && <AdminRemove toolId={t._id} name={t.name} />}
        </div>
      </div>
      <p className="mt-1.5 text-sm text-neutral-400">
        {CONDITION_LABELS[t.condition]} condition{t.description && ` · ${t.description}`}
      </p>
      {asking && <RequestForm toolId={t._id} onClose={() => setAsking(false)} />}
    </li>
  );
}

function RequestForm({ toolId, onClose }: { toolId: Id<"tools">; onClose: () => void }) {
  const request = useMutation(api.loans.request);
  const [startDate, setStart] = useState(todayUtc());
  const [endDate, setEnd] = useState(todayUtc());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  if (done) return <p className="mt-3 text-sm text-emerald-400">Request sent. You&apos;ll see the answer in My requests.</p>;
  return (
    <form
      className="mt-3 flex flex-wrap items-end gap-3 border-t border-neutral-700 pt-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await request({ toolId, startDate, endDate });
          setDone(true);
        } catch (err) {
          setError(errorMessage(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <div className="flex flex-wrap gap-2">
        <label className="text-sm">
          <span className="block text-neutral-400">From</span>
          <input type="date" required min={todayUtc()} value={startDate} onChange={(e) => setStart(e.target.value)} className="min-h-9 rounded-md border border-neutral-600 bg-board px-2 text-white [color-scheme:dark]" />
        </label>
        <label className="text-sm">
          <span className="block text-neutral-400">Until</span>
          <input type="date" required min={startDate} value={endDate} onChange={(e) => setEnd(e.target.value)} className="min-h-9 rounded-md border border-neutral-600 bg-board px-2 text-white [color-scheme:dark]" />
        </label>
      </div>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? "Sending…" : "Send request"}
        </Button>
        <Button type="button" variant="boardSecondary" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function AdminRemove({ toolId, name }: { toolId: Id<"tools">; name: string }) {
  const remove = useMutation(api.tools.remove);
  const [error, setError] = useState("");
  return (
    <>
      <Button
        variant="boardDanger"
        onClick={async () => {
          if (!confirm(`Remove "${name}" from LendLoop? Pending requests will be declined.`)) return;
          try {
            await remove({ toolId });
          } catch (err) {
            setError(errorMessage(err));
          }
        }}
      >
        Remove (admin)
      </Button>
      <ErrorNote>{error}</ErrorNote>
    </>
  );
}
