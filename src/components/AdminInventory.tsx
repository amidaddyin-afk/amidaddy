"use client";

import { useActionState, useState } from "react";
import { Minus, Plus } from "lucide-react";
import type { AdminOverview } from "@/lib/admin-data";
import {
  updateStockAction,
  type AdminActionState,
} from "@/features/admin/actions";
import { SubmitButton, toast } from "@/components/AdminFeedback";

type Item = AdminOverview["inventory"][number];

const REASONS = [
  "New stock arrived",
  "Stock count",
  "Damaged or lost",
  "Other",
];

const available = (item: Item) => item.stock - item.reserved;

function level(item: Item) {
  if (available(item) <= 0) return { tone: "bad", label: "Sold out" };
  if (available(item) <= item.lowStockAt) return { tone: "warn", label: "Low" };
  return { tone: "ok", label: "In stock" };
}

/** Every size in one table: type the new counts, then save them together. */
export default function AdminInventory({ items }: { items: Item[] }) {
  // What has been typed, by variant. Kept as text so a field can be empty.
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const [state, save, saving] = useActionState(
    async (previous: AdminActionState, formData: FormData) => {
      const result = await updateStockAction(previous, formData);
      if (result.message) {
        setEdits({});
        toast(result.message);
      } else if (result.error) toast(result.error, "error");
      return result;
    },
    {},
  );

  const valueOf = (item: Item) => edits[item.id] ?? String(item.stock);
  const isValid = (value: string) => /^\d{1,6}$/.test(value);
  const changed = items.filter((item) => valueOf(item) !== String(item.stock));
  const invalid = changed.some((item) => !isValid(valueOf(item)));
  const low = items.filter((item) => level(item).tone !== "ok");
  const visible = (lowOnly ? low : items).filter((item) =>
    `${item.productName} ${item.name} ${item.sku}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  const set = (item: Item, value: string) =>
    setEdits((current) => ({ ...current, [item.id]: value }));
  const step = (item: Item, by: number) =>
    set(
      item,
      String(Math.max(item.reserved, (Number(valueOf(item)) || 0) + by)),
    );

  return (
    <form action={save}>
      <div className="admin-heading">
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          // Enter in the search box must not save the stock below it.
          onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
          placeholder="Search product, size or SKU"
          aria-label="Search inventory"
        />
      </div>
      <div className="admin-status-filter" role="group" aria-label="Show stock">
        <button
          type="button"
          aria-pressed={!lowOnly}
          onClick={() => setLowOnly(false)}
        >
          All <span>{items.length}</span>
        </button>
        <button
          type="button"
          aria-pressed={lowOnly}
          onClick={() => setLowOnly(true)}
        >
          Low or sold out <span>{low.length}</span>
        </button>
      </div>
      <ul className="admin-stock">
        {visible.map((item) => {
          const { tone, label } = level(item);
          const value = valueOf(item);
          const name = `${item.productName} ${item.name}`;
          return (
            <li
              key={item.id}
              data-changed={value !== String(item.stock) || undefined}
            >
              <div className="admin-stock-name">
                <strong>
                  {item.productName} · {item.name}
                </strong>
                <span>{item.sku}</span>
              </div>
              <span className="status-pill" data-tone={tone}>
                {label}
              </span>
              <p className="admin-stock-available">
                <strong>{available(item)}</strong> to sell
                {item.reserved > 0 && (
                  <span>{item.reserved} held at checkout</span>
                )}
              </p>
              <div className="admin-stepper">
                <button
                  type="button"
                  onClick={() => step(item, -1)}
                  disabled={saving}
                  aria-label={`One less ${name}`}
                >
                  <Minus size={15} aria-hidden="true" />
                </button>
                <input
                  inputMode="numeric"
                  value={value}
                  onChange={(event) => set(item, event.target.value.trim())}
                  onFocus={(event) => event.target.select()}
                  disabled={saving}
                  aria-label={`${name} stock on hand`}
                  aria-invalid={!isValid(value) || undefined}
                />
                <button
                  type="button"
                  onClick={() => step(item, 1)}
                  disabled={saving}
                  aria-label={`One more ${name}`}
                >
                  <Plus size={15} aria-hidden="true" />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
      {visible.length === 0 && (
        <p className="admin-empty">No matching stock found.</p>
      )}
      {changed.length > 0 && (
        <div className="admin-savebar">
          <input
            type="hidden"
            name="changes"
            value={JSON.stringify(
              changed.map((item) => ({
                variantId: item.id,
                from: item.stock,
                to: Number(valueOf(item)),
              })),
            )}
          />
          <strong>
            {changed.length} {changed.length === 1 ? "change" : "changes"}
          </strong>
          <select name="reason" aria-label="Reason for the change">
            {REASONS.map((reason) => (
              <option key={reason}>{reason}</option>
            ))}
          </select>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setEdits({})}
            disabled={saving}
          >
            Undo
          </button>
          <SubmitButton className="lux-button" disabled={invalid}>
            Save stock
          </SubmitButton>
          {(invalid || state.error) && (
            <p className="admin-status-error">
              {invalid ? "Stock must be a whole number." : state.error}
            </p>
          )}
        </div>
      )}
    </form>
  );
}
