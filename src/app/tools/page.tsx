"use client";

import { useMutation, usePaginatedQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { Category } from "../../../convex/schema";
import { useCurrentUser } from "@/components/CurrentUser";
import { Badge, Button, Empty, ErrorNote, LoadMore, Loading, PageTitle, SignedInPage } from "@/components/ui";
import { errorMessage, todayUtc } from "@/lib/format";
import { AVAILABILITY_LABELS, CATEGORY_LABELS, CONDITION_LABELS, categories } from "@/lib/labels";

const AVAILABILITY_TONE = { available: "green", reserved: "amber", on_loan: "red" } as const;

export default function ToolsPage() {
  return (
    <SignedInPage>
      <PageTitle title="Browse tools" sub="Ask to borrow anything listed by your neighbours." />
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
  return (
    <>
      <div className="mb-4 flex items-center gap-2">
        <label htmlFor="category" className="text-sm text-stone-600">
          Category
        </label>
        <select
          id="category"
          value={category}
          onChange={(e) => setCategory(e.target.value as Category | "")}
          className="min-h-9 rounded-md border border-stone-300 bg-white px-2 text-sm"
        >
          <option value="">All</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
      </div>
      {status === "LoadingFirstPage" ? (
        <Loading />
      ) : results.length === 0 ? (
        <Empty>No tools in this category yet.</Empty>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {results.map((t) => (
            <li key={t._id} className="space-y-2 rounded-lg border border-stone-200 bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-medium">{t.name}</p>
                  <p className="text-sm text-stone-600">
                    {CATEGORY_LABELS[t.category]} · {CONDITION_LABELS[t.condition]} condition
                  </p>
                </div>
                <Badge tone={AVAILABILITY_TONE[t.availability]}>{AVAILABILITY_LABELS[t.availability]}</Badge>
              </div>
              {t.description && <p className="text-sm text-stone-700">{t.description}</p>}
              <p className="text-xs text-stone-500">
                Lent by {t.isMine ? "you" : t.ownerName} {t.ownerTrusted && <Badge tone="green">Trusted lender</Badge>}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {!t.isMine && <RequestForm toolId={t._id} />}
                {isAdmin && <AdminRemove toolId={t._id} name={t.name} />}
              </div>
            </li>
          ))}
        </ul>
      )}
      <LoadMore status={status} loadMore={loadMore} />
    </>
  );
}

function RequestForm({ toolId }: { toolId: Id<"tools"> }) {
  const request = useMutation(api.loans.request);
  const [open, setOpen] = useState(false);
  const [startDate, setStart] = useState(todayUtc());
  const [endDate, setEnd] = useState(todayUtc());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  if (done) return <p className="text-sm text-emerald-700">Request sent. You&apos;ll see the answer in My requests.</p>;
  if (!open)
    return (
      <Button variant="secondary" onClick={() => setOpen(true)}>
        Ask to borrow
      </Button>
    );
  return (
    <form
      className="w-full space-y-2"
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
          <span className="block text-stone-600">From</span>
          <input type="date" required min={todayUtc()} value={startDate} onChange={(e) => setStart(e.target.value)} className="min-h-9 rounded-md border border-stone-300 px-2" />
        </label>
        <label className="text-sm">
          <span className="block text-stone-600">Until</span>
          <input type="date" required min={startDate} value={endDate} onChange={(e) => setEnd(e.target.value)} className="min-h-9 rounded-md border border-stone-300 px-2" />
        </label>
      </div>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? "Sending…" : "Send request"}
        </Button>
        <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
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
        variant="danger"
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
