"use client";

import { useMutation, usePaginatedQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { Category, Condition } from "../../../convex/schema";
import { ActionButton, Badge, Button, Empty, ErrorNote, LoadMore, Loading, PageTitle, SignedInPage } from "@/components/ui";
import { errorMessage, formatDay } from "@/lib/format";
import { AVAILABILITY_LABELS, CATEGORY_COLORS, CATEGORY_LABELS, CONDITION_LABELS, categories, conditions } from "@/lib/labels";

type Fields = { name: string; category: Category; condition: Condition; description: string };
const AVAILABILITY_TONE = { available: "green", reserved: "amber", on_loan: "red" } as const;
const EMPTY: Fields = { name: "", category: "power_tools", condition: "good", description: "" };

export default function ListingsPage() {
  return (
    <SignedInPage>
      <PageTitle title="My listings" sub="Tools you lend. You can edit or remove them any time they are not lent out." />
      <Listings />
    </SignedInPage>
  );
}

function Listings() {
  const { results, status, loadMore } = usePaginatedQuery(api.tools.mine, {}, { initialNumItems: 20 });
  const create = useMutation(api.tools.create);
  const update = useMutation(api.tools.update);
  const remove = useMutation(api.tools.remove);
  const [editing, setEditing] = useState<Id<"tools"> | "new" | null>(null);

  return (
    <div className="space-y-6">
      {editing === "new" ? (
        <ToolForm
          initial={EMPTY}
          submitLabel="List tool"
          onCancel={() => setEditing(null)}
          onSubmit={async (f) => {
            await create(f);
            setEditing(null);
          }}
        />
      ) : (
        <Button onClick={() => setEditing("new")}>List a tool</Button>
      )}
      {status === "LoadingFirstPage" ? (
        <Loading />
      ) : results.length === 0 ? (
        <Empty>You haven&apos;t listed anything yet.</Empty>
      ) : (
        <ul className="space-y-3">
          {results.map((t) =>
            editing === t._id ? (
              <li key={t._id}>
                <ToolForm
                  initial={t}
                  submitLabel="Save changes"
                  onCancel={() => setEditing(null)}
                  onSubmit={async (f) => {
                    await update({ toolId: t._id, ...f });
                    setEditing(null);
                  }}
                />
              </li>
            ) : (
              <li key={t._id} className="flex flex-col gap-3 rounded-[10px] border-[1.5px] border-neutral-900 bg-white p-4 sm:flex-row sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xl font-bold tracking-tight">{t.name}</span>
                    <Badge tone={AVAILABILITY_TONE[t.availability]}>
                      {AVAILABILITY_LABELS[t.availability]}
                      {t.backBy && ` · back ${formatDay(t.backBy)}`}
                    </Badge>
                  </div>
                  <p className="flex items-center gap-2 text-sm text-neutral-600">
                    <span aria-hidden className="size-2.5 rounded-full" style={{ background: CATEGORY_COLORS[t.category] }} />
                    {CATEGORY_LABELS[t.category]} · {CONDITION_LABELS[t.condition]} condition
                  </p>
                  {t.description && <p className="text-sm text-neutral-700">{t.description}</p>}
                </div>
                <div className="flex shrink-0 items-start gap-2">
                  <Button variant="secondary" onClick={() => setEditing(t._id)}>
                    Edit
                  </Button>
                  <ActionButton
                    variant="danger"
                    confirmText={`Remove "${t.name}"? Pending requests for it will be declined.`}
                    run={() => remove({ toolId: t._id })}
                  >
                    Remove
                  </ActionButton>
                </div>
              </li>
            ),
          )}
        </ul>
      )}
      <LoadMore status={status} loadMore={loadMore} />
    </div>
  );
}

function ToolForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: Fields;
  submitLabel: string;
  onSubmit: (f: Fields) => Promise<void>;
  onCancel: () => void;
}) {
  const [f, setF] = useState<Fields>({
    name: initial.name,
    category: initial.category,
    condition: initial.condition,
    description: initial.description,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const input = "mt-1 block w-full min-h-10 rounded-md border-[1.5px] border-neutral-300 bg-white px-2.5 text-sm focus:border-neutral-900 focus:outline-none";

  return (
    <form
      className="space-y-3 rounded-[10px] border-[1.5px] border-neutral-900 bg-white p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        try {
          await onSubmit(f);
        } catch (err) {
          setError(errorMessage(err));
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="block text-sm font-semibold">
        Name
        <input required maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={input} />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Category
          <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as Category })} className={input}>
            {categories.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-semibold">
          Condition
          <select value={f.condition} onChange={(e) => setF({ ...f, condition: e.target.value as Condition })} className={input}>
            {conditions.map((c) => (
              <option key={c} value={c}>
                {CONDITION_LABELS[c]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="block text-sm font-semibold">
        Short description <span className="text-neutral-500">(optional)</span>
        <textarea maxLength={500} rows={2} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} className={`${input} py-1.5`} />
      </label>
      <ErrorNote>{error}</ErrorNote>
      <div className="flex gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : submitLabel}
        </Button>
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
