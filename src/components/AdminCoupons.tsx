"use client";

import {
  startTransition,
  useActionState,
  useId,
  useState,
  type ReactNode,
} from "react";
import { SubmitButton, toast } from "@/components/AdminFeedback";
import {
  saveCouponAction,
  toggleCouponAction,
  type AdminActionState,
} from "@/features/admin/actions";
import type { AdminOverview } from "@/lib/admin-data";
import { COUPON_COMBOS, type CouponCombo } from "@/lib/commerce";
import { formatInr } from "@/lib/money";

type Coupon = AdminOverview["coupons"][number];

const ALL_COMBOS = COUPON_COMBOS.map((combo) => combo.key);

/** A labelled input with a line under it saying what it does. */
function Field({
  label,
  help,
  children,
}: {
  label: string;
  help: string;
  children: (ids: { id: string; "aria-describedby": string }) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="admin-field">
      <label htmlFor={id}>{label}</label>
      {children({ id, "aria-describedby": `${id}-help` })}
      <small id={`${id}-help`}>{help}</small>
    </div>
  );
}

/** Creates a coupon, or edits the one it is given. */
function CouponForm({
  coupon,
  onDone,
}: {
  coupon?: Coupon;
  onDone: () => void;
}) {
  const [type, setType] = useState(coupon?.type ?? "PERCENT");
  // The 20ml set starts ticked: coupons have always worked on it.
  const [combos, setCombos] = useState<CouponCombo[]>(
    coupon?.combos ?? ["set-other"],
  );
  const [state, save, pending] = useActionState(
    async (previous: AdminActionState, formData: FormData) => {
      const result = await saveCouponAction(previous, formData);
      if (result.error) toast(result.error, "error");
      else {
        toast(result.message ?? "Coupon saved.");
        onDone();
      }
      return result;
    },
    {},
  );
  const percent = type === "PERCENT";
  const rupees = (paise?: number | null) => (paise ? paise / 100 : "");

  return (
    <form
      className="admin-form admin-coupon"
      // Not action={save}: React empties such a form after every save, so a
      // rejected coupon would have to be typed again.
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => save(formData));
      }}
    >
      {coupon && <input type="hidden" name="id" value={coupon.id} />}
      <Field
        label="Coupon code"
        help={
          coupon?.codeLocked
            ? "Cannot be changed: an order has already used this code."
            : "What the customer types at checkout. 3 to 24 letters, numbers or dashes."
        }
      >
        {(ids) => (
          <input
            {...ids}
            name="code"
            className="uppercase"
            placeholder="e.g. DIWALI10"
            defaultValue={coupon?.code}
            readOnly={coupon?.codeLocked}
            minLength={3}
            maxLength={24}
            autoComplete="off"
            required
          />
        )}
      </Field>
      <Field
        label="Discount type"
        help="Percent takes a share off the price. Fixed takes a set number of rupees off."
      >
        {(ids) => (
          <select
            {...ids}
            name="type"
            value={type}
            onChange={(event) => setType(event.target.value)}
          >
            <option value="PERCENT">Percent (%)</option>
            <option value="FIXED">Fixed amount (₹)</option>
          </select>
        )}
      </Field>
      <Field
        label={percent ? "Discount (%)" : "Discount (₹)"}
        help={
          percent
            ? "How much to take off. 10 means 10% off."
            : "How much to take off. 100 means ₹100 off."
        }
      >
        {(ids) => (
          <input
            {...ids}
            name="value"
            type="number"
            min="1"
            max={percent ? 100 : undefined}
            placeholder={percent ? "e.g. 10" : "e.g. 100"}
            defaultValue={
              coupon &&
              (coupon.type === "FIXED" ? coupon.value / 100 : coupon.value)
            }
            required
          />
        )}
      </Field>
      <Field
        label="Minimum order (₹)"
        help="The items this coupon works on must add up to at least this. Empty means no minimum."
      >
        {(ids) => (
          <input
            {...ids}
            name="minSubtotalRupees"
            type="number"
            min="0"
            step="any"
            placeholder="e.g. 599"
            defaultValue={rupees(coupon?.minSubtotalPaise)}
          />
        )}
      </Field>
      <Field
        label="Maximum discount (₹)"
        help="The most one order can save, however big it is. Mainly for percent coupons. Empty means no cap."
      >
        {(ids) => (
          <input
            {...ids}
            name="maxDiscountRupees"
            type="number"
            min="0"
            step="any"
            placeholder="e.g. 200"
            defaultValue={rupees(coupon?.maxDiscountPaise)}
          />
        )}
      </Field>
      <Field
        label="Total uses"
        help="How many orders can use it, counting all customers. It stops working after that. Empty means unlimited."
      >
        {(ids) => (
          <input
            {...ids}
            name="usageLimit"
            type="number"
            min="1"
            placeholder="e.g. 100"
            defaultValue={coupon?.usageLimit ?? ""}
          />
        )}
      </Field>
      <Field
        label="Uses per customer"
        help="How many times one email address can use it. 1 means once each."
      >
        {(ids) => (
          <input
            {...ids}
            name="perCustomerLimit"
            type="number"
            min="1"
            placeholder="e.g. 1"
            defaultValue={coupon?.perCustomerLimit ?? 1}
            required
          />
        )}
      </Field>
      <fieldset className="admin-combos">
        <legend>Which combos does it work on?</legend>
        <small>
          Tick every combo this coupon may be used on. The discount comes off
          the combo price, on top of the combo saving. Bottles that are not part
          of a combo always accept the coupon.
        </small>
        <label className="admin-check">
          <input
            type="checkbox"
            checked={combos.length === ALL_COMBOS.length}
            onChange={(event) =>
              setCombos(event.target.checked ? ALL_COMBOS : [])
            }
          />
          <strong>All combos</strong>
        </label>
        {COUPON_COMBOS.map((combo) => (
          <label key={combo.key} className="admin-check">
            <input
              type="checkbox"
              name="combos"
              value={combo.key}
              checked={combos.includes(combo.key)}
              onChange={(event) =>
                setCombos((current) =>
                  event.target.checked
                    ? [...current, combo.key]
                    : current.filter((key) => key !== combo.key),
                )
              }
            />
            {combo.label}
          </label>
        ))}
      </fieldset>
      <div className="admin-coupon-actions">
        <SubmitButton
          disabled={pending}
          aria-busy={pending || undefined}
          className="lux-button"
        >
          {coupon ? "Save changes" : "Create coupon"}
        </SubmitButton>
        {coupon && (
          <button
            type="button"
            className="btn-ghost"
            disabled={pending}
            onClick={onDone}
          >
            Cancel
          </button>
        )}
      </div>
      {state.error && (
        <p className="admin-status-error text-sm" role="alert">
          {state.error}
        </p>
      )}
    </form>
  );
}

function describeCombos(combos: CouponCombo[]) {
  if (!combos.length) return "No combos";
  if (combos.length === ALL_COMBOS.length) return "All combos";
  return COUPON_COMBOS.filter((combo) => combos.includes(combo.key))
    .map((combo) => combo.short)
    .join(", ");
}

export function NewCoupon() {
  // A new key gives an empty form once the coupon is created.
  const [created, setCreated] = useState(0);
  return (
    <CouponForm key={created} onDone={() => setCreated((count) => count + 1)} />
  );
}

export function CouponCard({ coupon }: { coupon: Coupon }) {
  const [editing, setEditing] = useState(false);
  if (editing)
    return (
      <article className="admin-coupon-editing">
        <strong>Editing {coupon.code}</strong>
        <p>Changes apply to new orders. Orders already placed stay the same.</p>
        <CouponForm coupon={coupon} onDone={() => setEditing(false)} />
      </article>
    );
  return (
    <article>
      <div>
        <strong>{coupon.code}</strong>
        <span>
          {[
            coupon.type === "PERCENT"
              ? `${coupon.value}% off`
              : `${formatInr(coupon.value)} off`,
            coupon.active ? "Active" : "Paused",
            coupon.usageLimit
              ? `Used ${coupon.uses} of ${coupon.usageLimit}`
              : `Used ${coupon.uses} times`,
            `${coupon.perCustomerLimit} per customer`,
            coupon.minSubtotalPaise > 0 &&
              `Min order ${formatInr(coupon.minSubtotalPaise)}`,
            coupon.maxDiscountPaise &&
              `Max discount ${formatInr(coupon.maxDiscountPaise)}`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <span>Works on combos: {describeCombos(coupon.combos)}</span>
      </div>
      <div className="admin-coupon-actions">
        <button
          type="button"
          className="btn-ghost"
          aria-label={`Edit ${coupon.code}`}
          onClick={() => setEditing(true)}
        >
          Edit
        </button>
        <form action={toggleCouponAction}>
          <input type="hidden" name="id" value={coupon.id} />
          <SubmitButton className="btn-ghost">
            {coupon.active ? "Pause" : "Activate"}
          </SubmitButton>
        </form>
      </div>
    </article>
  );
}
