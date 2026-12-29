"use client";

import {
  useActionState,
  useEffect,
  useState,
  useSyncExternalStore,
  type MouseEvent,
  type ReactNode,
} from "react";
import {
  Activity,
  BadgePercent,
  Boxes,
  ChartNoAxesCombined,
  ChevronLeft,
  ChevronRight,
  Download,
  Mail,
  MapPin,
  MessageSquareQuote,
  Package,
  Phone,
  RefreshCw,
  Settings,
  ShoppingBag,
  Star,
  TrendingUp,
  Truck,
  Users,
} from "lucide-react";
import type { AdminDeviceRow } from "@/lib/admin-access";
import type { AdminOverview } from "@/lib/admin-data";
import type { OrderStatus } from "@/lib/orders";
import { canCloseUnpaid, isInvalidOrder, wasPaid } from "@/lib/commerce";
import { formatInr } from "@/lib/money";
import {
  createCouponAction,
  moderateReviewAction,
  removeAdminDeviceAction,
  toggleCouponAction,
  updateStoreSettingsAction,
  updateUserRoleAction,
  type AdminActionState,
} from "@/features/admin/actions";
import {
  bookShipmentAction,
  cancelAdminOrderAction,
  linkShipmentAction,
  closeUnpaidOrderAction,
  refundOrderAction,
  removeInvalidOrdersAction,
  syncShipmentsAction,
  updateFulfillmentAction,
} from "@/features/orders/actions";
import AdminInventory from "@/components/AdminInventory";
import CatalogManager from "@/components/CatalogManager";
import { SubmitButton, Toaster, toast } from "@/components/AdminFeedback";
import InstallAdminApp from "@/components/InstallAdminApp";
import IndiaTrafficMap from "@/components/IndiaTrafficMap";

const initial: AdminActionState = {};
/** Sidebar, grouped by how often each page is needed. */
const NAV = [
  [
    "Daily",
    [
      ["overview", "Overview", ChartNoAxesCombined],
      ["orders", "Orders", ShoppingBag],
      ["inventory", "Inventory", Package],
    ],
  ],
  [
    "Shop",
    [
      ["products", "Products", Boxes],
      ["coupons", "Coupons", BadgePercent],
      ["reviews", "Reviews", MessageSquareQuote],
    ],
  ],
  [
    "Audience",
    [
      ["customers", "Customers", Users],
      ["leads", "Leads", TrendingUp],
      ["traffic", "Traffic", MapPin],
    ],
  ],
  [
    "System",
    [
      ["activity", "Activity", Activity],
      ["settings", "Settings", Settings],
    ],
  ],
] as const;
type SectionId = (typeof NAV)[number][1][number][0];
const SECTION_IDS: readonly string[] = NAV.flatMap(([, items]) =>
  items.map(([id]) => id),
);

function subscribeToHash(notify: () => void) {
  window.addEventListener("hashchange", notify);
  window.addEventListener("popstate", notify);
  return () => {
    window.removeEventListener("hashchange", notify);
    window.removeEventListener("popstate", notify);
  };
}
/** Follow a #section link. Through pushState, because Next.js tracks that: after
 *  a plain hash jump it does not know the hash and drops it on the next save. */
function openSection(event: MouseEvent<HTMLAnchorElement>) {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
  event.preventDefault();
  window.history.pushState(null, "", event.currentTarget.hash);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}
/** The open section lives in the address (/admin#orders), so reload, back and
 *  bookmarks all return to it. */
function useSection() {
  const hash = useSyncExternalStore(
    subscribeToHash,
    () => window.location.hash.slice(1),
    () => "",
  );
  return (SECTION_IDS.includes(hash) ? hash : "overview") as SectionId;
}

function Status({ state }: { state: AdminActionState }) {
  // A new state object arrives once per completed submission.
  useEffect(() => {
    if (state.error) toast(state.error, "error");
    else if (state.message) toast(state.message);
  }, [state]);
  return (
    <>
      {state.error && (
        <p className="admin-status-error mt-3 text-sm">{state.error}</p>
      )}
      {state.message && (
        <p className="admin-status-ok mt-3 text-sm">{state.message}</p>
      )}
    </>
  );
}
/** One page of the portal. Closed pages stay mounted, so a half-filled form
 *  survives a look at another page. */
function AdminSection({
  id,
  open,
  eyebrow,
  title,
  children,
}: {
  id: SectionId;
  open: SectionId;
  eyebrow: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} hidden={id !== open} className="admin-page">
      <header className="admin-page-heading">
        <span className="eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
      </header>
      {children}
    </section>
  );
}

type AdminOrder = AdminOverview["orders"][number];
type OrderView = OrderStatus | "INVALID";
const orderView = (order: AdminOrder): OrderView =>
  isInvalidOrder(order) ? "INVALID" : order.status;

/** The order of the filter buttons and of the "All" list: shipped first, then
 *  what still needs packing, and orders nobody paid for last. CONFIRMED is set
 *  only once Razorpay confirms payment. */
const ORDER_VIEWS = [
  "SHIPPED",
  "CONFIRMED",
  "PROCESSING",
  "DELIVERED",
  "PAYMENT_PENDING",
  "EXPIRED",
  "CANCELLED",
  "INVALID",
] as const satisfies readonly OrderView[];
const ORDER_VIEW_LABELS: Record<OrderView, string> = {
  CONFIRMED: "Paid · to pack",
  PROCESSING: "Processing",
  SHIPPED: "Shipped",
  DELIVERED: "Completed",
  PAYMENT_PENDING: "Awaiting payment",
  EXPIRED: "Expired · unpaid",
  CANCELLED: "Cancelled",
  INVALID: "Invalid",
};
const ORDER_VIEW_TONES: Partial<Record<OrderView, string>> = {
  CONFIRMED: "warn",
  PROCESSING: "warn",
  DELIVERED: "ok",
};
const UNPAID_REASONS = [
  "Test order",
  "Fake or spam",
  "Duplicate order",
  "Customer never paid",
  "Customer changed their mind",
];

const PAGE_SIZES = [10, 20, 30] as const;

type Pager = {
  page: number;
  pages: number;
  size: number;
  total: number;
  setPage: (page: number) => void;
  setSize: (size: number) => void;
};

/** Client-side paging over a list already in memory. The page is clamped
 *  rather than trusted, so a narrowing search never lands on an empty page. */
function usePaged<T>(items: T[]): { rows: T[]; pager: Pager } {
  const [size, setSizeState] = useState<number>(PAGE_SIZES[0]);
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(page, pages - 1);
  return {
    rows: items.slice(current * size, current * size + size),
    pager: {
      page: current,
      pages,
      size,
      total: items.length,
      setPage,
      setSize: (next) => {
        setSizeState(next);
        setPage(0);
      },
    },
  };
}

function Pagination({ pager, label }: { pager: Pager; label: string }) {
  if (pager.total <= PAGE_SIZES[0]) return null;
  const from = pager.page * pager.size + 1;
  const to = Math.min(pager.total, from + pager.size - 1);
  return (
    <nav className="admin-pager" aria-label={`${label} pages`}>
      <div
        className="admin-pager-sizes"
        role="group"
        aria-label="Rows per page"
      >
        <span>Show</span>
        {PAGE_SIZES.map((size) => (
          <button
            key={size}
            type="button"
            aria-pressed={pager.size === size}
            onClick={() => pager.setSize(size)}
          >
            {size}
          </button>
        ))}
      </div>
      <span className="admin-pager-range">
        {from}–{to} of {pager.total}
      </span>
      <div className="admin-pager-steps">
        <button
          type="button"
          onClick={() => pager.setPage(pager.page - 1)}
          disabled={pager.page === 0}
          aria-label="Previous page"
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <span>
          Page {pager.page + 1} of {pager.pages}
        </span>
        <button
          type="button"
          onClick={() => pager.setPage(pager.page + 1)}
          disabled={pager.page >= pager.pages - 1}
          aria-label="Next page"
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}

type Couriers = AdminOverview["shippingProviders"];

/** These actions move the order on, which removes their own form from the card, so
 *  the result is announced here rather than by a <Status> inside the form. */
function useAnnounced(
  action: (
    previous: AdminActionState,
    formData: FormData,
  ) => Promise<AdminActionState>,
) {
  const [, run, pending] = useActionState(
    async (previous: AdminActionState, formData: FormData) => {
      const result = await action(previous, formData);
      if (result.error) toast(result.error, "error");
      else if (result.message) toast(result.message);
      return result;
    },
    initial,
  );
  return [run, pending] as const;
}

/** An unpaid order can only be cancelled or marked invalid. */
function CloseUnpaidOrder({ order }: { order: AdminOrder }) {
  const [close, closing] = useAnnounced(closeUnpaidOrderAction);
  if (canCloseUnpaid(order.status, order.paymentStatus))
    return (
      <form
        action={close}
        className="admin-invalid"
        onSubmit={(event) => {
          const { submitter } = event.nativeEvent as SubmitEvent;
          const cancel =
            submitter instanceof HTMLButtonElement &&
            submitter.value === "cancelled";
          const lines = [
            "Any bottles held for it go back on sale.",
            cancel
              ? `${order.customerName} will be emailed that the order was cancelled.`
              : "The customer is not emailed.",
            order.shipment &&
              `The courier booking ${order.shipment.awb} is not cancelled.`,
            "This cannot be undone.",
          ].filter(Boolean);
          if (
            !window.confirm(
              `${cancel ? "Cancel" : "Mark invalid"}: ${order.id}?\n\n${lines.join(" ")}`,
            )
          )
            event.preventDefault();
        }}
      >
        <input type="hidden" name="orderId" value={order.id} />
        <select name="reason" aria-label="Reason for closing this order">
          {UNPAID_REASONS.map((reason) => (
            <option key={reason}>{reason}</option>
          ))}
        </select>
        <SubmitButton
          name="as"
          value="cancelled"
          disabled={closing}
          className="btn-ghost"
        >
          Cancel order
        </SubmitButton>
        <SubmitButton
          name="as"
          value="invalid"
          disabled={closing}
          className="btn-ghost"
        >
          Mark invalid
        </SubmitButton>
      </form>
    );
  return null;
}

function OrderActions({
  order,
  couriers,
}: {
  order: AdminOrder;
  couriers: Couriers;
}) {
  const [fulfillment, fulfillmentAction, fulfillmentPending] = useActionState(
    updateFulfillmentAction,
    initial,
  );
  const [refund, refundAction, refundPending] = useActionState(
    refundOrderAction,
    initial,
  );
  const [cancellation, cancelAction, cancelPending] = useActionState(
    cancelAdminOrderAction,
    initial,
  );
  const [booking, bookAction, bookPending] = useActionState(
    bookShipmentAction,
    initial,
  );
  const [linking, linkAction, linkPending] = useActionState(
    linkShipmentAction,
    initial,
  );
  const [complete, completing] = useAnnounced(updateFulfillmentAction);
  // Unpaid orders are closed with the buttons on the card instead.
  const paid = wasPaid(order.paymentStatus);
  const canBook =
    paid &&
    !order.shipment &&
    !order.trackingNumber &&
    (order.status === "CONFIRMED" || order.status === "PROCESSING");
  // Parcels shipped by hand or before the courier integration.
  const canLink =
    paid &&
    !order.shipment &&
    ["CONFIRMED", "PROCESSING", "SHIPPED", "DELIVERED"].includes(order.status);
  const next = !paid
    ? null
    : order.status === "CONFIRMED"
      ? "PROCESSING"
      : order.status === "PROCESSING"
        ? "SHIPPED"
        : null;
  const canRefund =
    Boolean(order.paymentId) && order.refundedPaise < order.totalPaise;
  const canCancel = paid && order.status === "CONFIRMED";
  const canComplete =
    paid && ["CONFIRMED", "PROCESSING", "SHIPPED"].includes(order.status);
  if (!(canLink || order.shipment || canRefund || canComplete)) return null;
  return (
    <details className="admin-details">
      <summary>More actions</summary>
      {canBook && (
        <form action={bookAction} className="admin-form">
          <input type="hidden" name="orderId" value={order.id} />
          <SubmitButton disabled={bookPending} className="btn-ghost">
            Book courier pickup
          </SubmitButton>
          <Status state={booking} />
        </form>
      )}
      {canLink && (
        <form action={linkAction} className="admin-form">
          <input type="hidden" name="orderId" value={order.id} />
          <select name="provider" aria-label="Courier">
            {couriers.map((courier) => (
              <option key={courier.id} value={courier.id}>
                {courier.label}
              </option>
            ))}
          </select>
          <input
            name="awb"
            placeholder="Existing AWB number"
            defaultValue={order.trackingNumber ?? ""}
            required
          />
          <SubmitButton disabled={linkPending} className="btn-ghost">
            Start tracking
          </SubmitButton>
          <Status state={linking} />
        </form>
      )}
      {order.shipment && (
        <a href={`/admin/orders/${order.id}/track`} className="btn-ghost">
          Track shipment
        </a>
      )}
      {next && (
        <form action={fulfillmentAction} className="admin-form">
          <input type="hidden" name="orderId" value={order.id} />
          <input type="hidden" name="status" value={next} />
          {next === "SHIPPED" && (
            <>
              <input name="courierName" placeholder="Courier" required />
              <input
                name="trackingNumber"
                placeholder="Tracking number"
                required
              />
              <input
                name="trackingUrl"
                type="url"
                placeholder="https://tracking-link"
              />
            </>
          )}
          <SubmitButton disabled={fulfillmentPending} className="btn-ghost">
            Mark {next.toLowerCase()}
          </SubmitButton>
          <Status state={fulfillment} />
        </form>
      )}
      {canRefund && (
        <form action={refundAction} className="admin-form">
          <input type="hidden" name="orderId" value={order.id} />
          <input
            type="hidden"
            name="refundedPaise"
            value={order.refundedPaise}
          />
          <input
            name="amountRupees"
            type="number"
            min="1"
            step=".01"
            max={(order.totalPaise - order.refundedPaise) / 100}
            placeholder="Refund ₹"
            required
          />
          <input name="reason" placeholder="Refund reason" required />
          <SubmitButton disabled={refundPending} className="btn-ghost">
            Issue refund
          </SubmitButton>
          <Status state={refund} />
        </form>
      )}
      {canCancel && (
        <form action={cancelAction} className="admin-form">
          <input type="hidden" name="orderId" value={order.id} />
          <input name="reason" placeholder="Cancellation reason" required />
          <SubmitButton disabled={cancelPending} className="btn-ghost">
            Cancel and refund
          </SubmitButton>
          <Status state={cancellation} />
        </form>
      )}
      {canComplete && (
        <form
          action={complete}
          className="admin-form"
          onSubmit={(event) => {
            if (
              !window.confirm(
                `Mark ${order.id} completed?\n\n${order.customerName} will be emailed that the order was delivered. This cannot be undone.`,
              )
            )
              event.preventDefault();
          }}
        >
          <input type="hidden" name="orderId" value={order.id} />
          <input type="hidden" name="status" value="DELIVERED" />
          {order.shipment && (
            <p className="admin-note">
              This happens by itself once the courier reports it delivered.
            </p>
          )}
          <SubmitButton disabled={completing} className="btn-ghost">
            Mark completed
          </SubmitButton>
        </form>
      )}
    </details>
  );
}
const indiaTime = (value: string) =>
  new Date(value).toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Kolkata",
  });

const COURIER_STAGES: Record<string, { label: string; tone?: string }> = {
  BOOKED: { label: "Pickup scheduled", tone: "warn" },
  PICKED_UP: { label: "Picked up" },
  IN_TRANSIT: { label: "In transit" },
  OUT_FOR_DELIVERY: { label: "Out for delivery" },
  DELIVERED: { label: "Delivered", tone: "ok" },
  RETURNING: { label: "Coming back to you", tone: "bad" },
  RETURNED: { label: "Returned to you", tone: "bad" },
  LOST: { label: "Lost by courier", tone: "bad" },
};

/** Where the parcel is, from the last time the courier was asked. */
function CourierStatus({
  shipment,
}: {
  shipment: NonNullable<AdminOrder["shipment"]>;
}) {
  const stage = COURIER_STAGES[shipment.stage] ?? { label: shipment.stage };
  const { latest, syncedAt } = shipment;
  return (
    <section className="admin-courier" aria-label="Courier status">
      <Truck size={16} aria-hidden="true" />
      <span className="status-pill" data-tone={stage.tone}>
        {stage.label}
      </span>
      <p>
        {latest ? (
          <>
            <strong>{latest.label}</strong>
            <span>
              <time dateTime={latest.at}>{indiaTime(latest.at)}</time>
              {latest.location && ` · ${latest.location}`}
            </span>
          </>
        ) : (
          <span>No courier updates yet.</span>
        )}
      </p>
      {syncedAt && <small>Checked {indiaTime(syncedAt)}</small>}
    </section>
  );
}

function SyncCouriers() {
  const [sync, syncing] = useAnnounced(syncShipmentsAction);
  return (
    <form action={sync}>
      <SubmitButton
        disabled={syncing}
        className="btn-ghost inline-flex items-center gap-2"
      >
        <RefreshCw size={15} aria-hidden="true" /> Sync courier status
      </SubmitButton>
    </form>
  );
}

/** Clears invalid orders from the portal, a few or all at once. */
function RemoveInvalidOrders({
  ids,
  selected,
  onSelect,
}: {
  ids: string[];
  selected: string[];
  onSelect: (ids: string[]) => void;
}) {
  const [remove, removing] = useAnnounced(removeInvalidOrdersAction);
  const all = selected.length === ids.length;
  return (
    <form
      action={remove}
      className="admin-bulk-remove"
      onSubmit={(event) => {
        if (
          !window.confirm(
            `Remove ${selected.length} invalid ${selected.length === 1 ? "order" : "orders"} from the portal?\n\nThey stay in the database, but you cannot bring them back here.`,
          )
        )
          event.preventDefault();
      }}
    >
      <label>
        <input
          type="checkbox"
          checked={all}
          ref={(box) => {
            if (box) box.indeterminate = selected.length > 0 && !all;
          }}
          onChange={() => onSelect(all ? [] : ids)}
        />
        Select all {ids.length}
      </label>
      {selected.map((id) => (
        <input key={id} type="hidden" name="orderId" value={id} />
      ))}
      <SubmitButton
        disabled={removing || !selected.length}
        className="btn-ghost"
      >
        Remove selected{selected.length > 0 && ` (${selected.length})`}
      </SubmitButton>
    </form>
  );
}

function OrderCard({
  order,
  couriers,
  selected,
  onSelect,
}: {
  order: AdminOrder;
  couriers: Couriers;
  selected?: boolean;
  /** Given only where orders can be picked for removal. */
  onSelect?: (selected: boolean) => void;
}) {
  const locality = [order.city, order.state, order.postalCode]
    .filter(Boolean)
    .join(", ");
  const view = orderView(order);
  const itemCount = order.lines.reduce((sum, line) => sum + line.qty, 0);

  return (
    <article className="admin-order-card">
      <header>
        <div>
          {onSelect ? (
            <label className="admin-order-label">
              <input
                type="checkbox"
                checked={Boolean(selected)}
                onChange={(event) => onSelect(event.target.checked)}
                aria-label={`Select order ${order.id}`}
              />
              Select
            </label>
          ) : (
            <span className="admin-order-label">Order</span>
          )}
          <strong>{order.id}</strong>
          <time dateTime={order.createdAt}>{indiaTime(order.createdAt)}</time>
        </div>
        <div className="admin-order-summary">
          <span className="status-pill" data-tone={ORDER_VIEW_TONES[view]}>
            {ORDER_VIEW_LABELS[view]}
          </span>
          <strong>{formatInr(order.totalPaise)}</strong>
          <span>{order.paymentStatus.replaceAll("_", " ")}</span>
        </div>
      </header>

      <div className="admin-order-body">
        <section className="admin-order-contact" aria-label="Customer details">
          <span className="admin-order-label">Customer & delivery</span>
          <strong>{order.customerName}</strong>
          <a href={`mailto:${order.email}`}>
            <Mail size={14} aria-hidden="true" /> {order.email}
          </a>
          <a href={`tel:${order.phone}`}>
            <Phone size={14} aria-hidden="true" /> {order.phone}
          </a>
          <address>
            <MapPin size={15} aria-hidden="true" />
            <span>
              {order.address}
              {locality && (
                <>
                  ,<br />
                  {locality}
                </>
              )}
              {order.country && (
                <>
                  ,<br />
                  {order.country}
                </>
              )}
            </span>
          </address>
        </section>

        <section className="admin-order-items" aria-label="Order items">
          <span className="admin-order-label">
            <Package size={14} aria-hidden="true" /> {itemCount} item
            {itemCount === 1 ? "" : "s"}
          </span>
          <div>
            {order.lines.map((line) => (
              <p key={line.id}>
                <span>
                  {line.qty} × {line.name} · {line.size}
                </span>
                <strong>{formatInr(line.lineTotalPaise)}</strong>
              </p>
            ))}
          </div>
        </section>
      </div>

      {order.shipment && <CourierStatus shipment={order.shipment} />}

      <footer>
        <div className="admin-order-meta">
          {order.cancellationReason && <span>{order.cancellationReason}</span>}
          {order.couponCode && <span>Coupon: {order.couponCode}</span>}
          {order.courierName && <span>Courier: {order.courierName}</span>}
          {order.trackingNumber && (
            <span>Tracking: {order.trackingNumber}</span>
          )}
        </div>
        <div className="admin-order-actions">
          <CloseUnpaidOrder order={order} />
          <OrderActions order={order} couriers={couriers} />
        </div>
      </footer>
    </article>
  );
}

/** Where this admin is signed in, to cut off a lost phone or an old laptop. */
function SignedInDevices({ devices }: { devices: AdminDeviceRow[] }) {
  const [remove, removing] = useAnnounced(removeAdminDeviceAction);
  return (
    <section className="admin-devices">
      <h3>Signed-in devices</h3>
      <ul>
        {devices.map((device) => (
          <li key={device.id}>
            <p>
              <strong>{device.label}</strong>
              <span>
                {device.current
                  ? "This device"
                  : `Last used ${device.lastSeen}`}
                {device.ip && ` · ${device.ip}`}
              </span>
            </p>
            {!device.current && (
              <form action={remove}>
                <input type="hidden" name="deviceId" value={device.id} />
                <SubmitButton disabled={removing} className="btn-ghost">
                  Sign out
                </SubmitButton>
              </form>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function AdminPortal({
  overview,
  devices,
}: {
  overview: AdminOverview;
  devices: AdminDeviceRow[];
}) {
  const section = useSection();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [section]);
  const [coupon, couponAction, couponPending] = useActionState(
    createCouponAction,
    initial,
  );
  const [settings, settingsAction, settingsPending] = useActionState(
    updateStoreSettingsAction,
    initial,
  );
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatus, setOrderStatus] = useState<OrderView | "ALL">("ALL");
  const searchedOrders = overview.orders.filter((order) =>
    `${order.id} ${order.email} ${order.customerName} ${order.phone} ${order.address} ${order.city ?? ""} ${order.state ?? ""} ${order.postalCode ?? ""}`
      .toLowerCase()
      .includes(orderSearch.toLowerCase()),
  );
  const visibleOrders =
    orderStatus === "ALL"
      ? // Newest first within each group, as the orders arrive sorted by date.
        searchedOrders.toSorted(
          (a, b) =>
            ORDER_VIEWS.indexOf(orderView(a)) -
            ORDER_VIEWS.indexOf(orderView(b)),
        )
      : searchedOrders.filter((order) => orderView(order) === orderStatus);
  const [picked, setPicked] = useState<string[]>([]);
  const invalidIds =
    orderStatus === "INVALID" ? visibleOrders.map((order) => order.id) : [];
  // Only what the list shows now, so a search never removes a hidden order.
  const pickedIds = invalidIds.filter((id) => picked.includes(id));
  const statusCounts = new Map<string, number>();
  for (const order of searchedOrders)
    statusCounts.set(
      orderView(order),
      (statusCounts.get(orderView(order)) ?? 0) + 1,
    );
  const countOf = (status: OrderStatus) =>
    overview.orders.filter((order) => order.status === status).length;
  const lowStock = overview.metrics.lowStockCount;
  const badges: Partial<Record<SectionId, number>> = {
    orders: countOf("CONFIRMED"),
    inventory: lowStock,
  };
  const todo: Array<{
    label: string;
    count: number;
    href: `#${SectionId}`;
    status?: OrderStatus;
  }> = [
    {
      label: "Paid, waiting to be packed",
      count: countOf("CONFIRMED"),
      href: "#orders",
      status: "CONFIRMED",
    },
    {
      label: "Being prepared",
      count: countOf("PROCESSING"),
      href: "#orders",
      status: "PROCESSING",
    },
    {
      label: "Shipped, not completed",
      count: countOf("SHIPPED"),
      href: "#orders",
      status: "SHIPPED",
    },
    { label: "Low or sold out", count: lowStock, href: "#inventory" },
  ];
  const cards = [
    ["Net revenue", formatInr(overview.metrics.netRevenuePaise)],
    ["Paid orders", String(overview.metrics.orderCount)],
    ["Average order", formatInr(overview.metrics.averageOrderPaise)],
    ["Potential customers", String(overview.metrics.potentialCustomers)],
  ];
  const [leadSearch, setLeadSearch] = useState("");
  const [leadStageFilter, setLeadStageFilter] = useState("");
  const visibleLeads = overview.leads.filter((lead) => {
    if (leadStageFilter && lead.stage !== leadStageFilter) return false;
    if (!leadSearch) return true;
    return `${lead.email} ${lead.fullName ?? ""}`
      .toLowerCase()
      .includes(leadSearch.toLowerCase());
  });
  const leadStages = [
    "SUBSCRIBER",
    "SIGNED_UP",
    "CHECKOUT_STARTED",
    "ABANDONED",
    "CUSTOMER",
    "REPEAT_CUSTOMER",
  ] as const;
  const leadStageLabels: Record<(typeof leadStages)[number], string> = {
    SUBSCRIBER: "Subscriber",
    SIGNED_UP: "Signed up",
    CHECKOUT_STARTED: "Checkout started",
    ABANDONED: "Abandoned checkout",
    CUSTOMER: "Customer",
    REPEAT_CUSTOMER: "Repeat customer",
  };
  const orderPages = usePaged(visibleOrders);
  const customerPages = usePaged(overview.customers);
  const leadPages = usePaged(visibleLeads);
  const reviewPages = usePaged(overview.reviews);
  const couponPages = usePaged(overview.coupons);
  const activityPages = usePaged(overview.activity);
  const funnelCards: Array<[string, number]> = [
    ["Subscribers", overview.leadFunnel.subscribers],
    ["Signed up", overview.leadFunnel.signedUp],
    ["Started checkout", overview.leadFunnel.checkoutStarted],
    ["Abandoned", overview.leadFunnel.abandoned],
    ["Customers", overview.leadFunnel.customers],
    ["Repeat customers", overview.leadFunnel.repeatCustomers],
  ];
  return (
    <main data-surface="commerce" className="admin-shell">
      <Toaster />
      <div className="admin-layout">
        <aside className="admin-sidebar">
          <nav aria-label="Admin">
            {NAV.map(([group, items]) => (
              <div key={group}>
                <p>{group}</p>
                {items.map(([id, label, Icon]) => (
                  <a
                    key={id}
                    href={`#${id}`}
                    onClick={openSection}
                    aria-current={section === id ? "page" : undefined}
                  >
                    <Icon size={15} aria-hidden="true" />
                    {label}
                    {Boolean(badges[id]) && (
                      <span aria-label={`${badges[id]} need attention`}>
                        {badges[id]}
                      </span>
                    )}
                  </a>
                ))}
              </div>
            ))}
          </nav>
        </aside>
        <div className="min-w-0">
          <h1 className="sr-only">Admin portal</h1>
          <AdminSection
            id="overview"
            open={section}
            eyebrow="At a glance"
            title="Overview"
          >
            <InstallAdminApp />
            <div className="admin-todo">
              {todo.map(({ label, count, href, status }) => (
                <a
                  key={label}
                  href={href}
                  data-empty={!count || undefined}
                  onClick={(event) => {
                    openSection(event);
                    if (!status) return;
                    setOrderSearch("");
                    setOrderStatus(status);
                    orderPages.pager.setPage(0);
                  }}
                >
                  <strong>{count}</strong>
                  <span>{label}</span>
                  <ChevronRight size={16} aria-hidden="true" />
                </a>
              ))}
            </div>
            <div className="admin-cards">
              {cards.map(([label, value]) => (
                <article key={label}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </article>
              ))}
            </div>
          </AdminSection>
          <AdminSection
            id="orders"
            open={section}
            eyebrow="Fulfillment"
            title="Orders"
          >
            <div className="admin-heading">
              <input
                value={orderSearch}
                onChange={(event) => {
                  setOrderSearch(event.target.value);
                  orderPages.pager.setPage(0);
                }}
                placeholder="Search order, customer, phone or address"
                aria-label="Search orders"
              />
              <SyncCouriers />
            </div>
            <div
              className="admin-status-filter"
              role="group"
              aria-label="Filter orders by status"
            >
              {(["ALL", ...ORDER_VIEWS] as const).map((status) => {
                const count =
                  status === "ALL"
                    ? searchedOrders.length
                    : (statusCounts.get(status) ?? 0);
                // Empty statuses stay hidden unless selected, so the row only
                // lists what there is to look at.
                if (status !== "ALL" && !count && orderStatus !== status)
                  return null;
                return (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={orderStatus === status}
                    onClick={() => {
                      setOrderStatus(status);
                      orderPages.pager.setPage(0);
                    }}
                  >
                    {status === "ALL" ? "All" : ORDER_VIEW_LABELS[status]}
                    <span>{count}</span>
                  </button>
                );
              })}
            </div>
            {invalidIds.length > 0 && (
              <RemoveInvalidOrders
                ids={invalidIds}
                selected={pickedIds}
                onSelect={setPicked}
              />
            )}
            <div className="admin-orders-list">
              {orderPages.rows.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  couriers={overview.shippingProviders}
                  selected={pickedIds.includes(order.id)}
                  onSelect={
                    orderStatus === "INVALID"
                      ? (on) =>
                          setPicked(
                            on
                              ? [...pickedIds, order.id]
                              : pickedIds.filter((id) => id !== order.id),
                          )
                      : undefined
                  }
                />
              ))}
              {visibleOrders.length === 0 && (
                <p className="admin-empty">No matching orders found.</p>
              )}
            </div>
            <Pagination pager={orderPages.pager} label="Orders" />
          </AdminSection>
          <AdminSection
            id="products"
            open={section}
            eyebrow="Catalog"
            title="Products"
          >
            <CatalogManager products={overview.products} />
          </AdminSection>
          <AdminSection
            id="inventory"
            open={section}
            eyebrow="Stock ledger"
            title="Inventory"
          >
            <AdminInventory items={overview.inventory} />
          </AdminSection>
          <AdminSection
            id="customers"
            open={section}
            eyebrow="Relationships"
            title="Customers & access"
          >
            <div className="admin-table">
              <table>
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Role</th>
                    <th>Orders</th>
                    <th>Lifetime value</th>
                    <th>Access</th>
                  </tr>
                </thead>
                <tbody>
                  {customerPages.rows.map((customer) => (
                    <tr key={customer.id}>
                      <td data-label="Customer">
                        {customer.fullName ?? "—"}
                        <span>{customer.email}</span>
                      </td>
                      <td data-label="Role">{customer.role}</td>
                      <td data-label="Orders">{customer.orderCount}</td>
                      <td data-label="Lifetime value">
                        {formatInr(customer.lifetimePaise)}
                      </td>
                      <td data-label="Access">
                        <form action={updateUserRoleAction}>
                          <input
                            type="hidden"
                            name="profileId"
                            value={customer.id}
                          />
                          <input
                            type="hidden"
                            name="role"
                            value={
                              customer.role === "ADMIN" ? "CUSTOMER" : "ADMIN"
                            }
                          />
                          <SubmitButton className="btn-ghost">
                            Make{" "}
                            {customer.role === "ADMIN" ? "customer" : "admin"}
                          </SubmitButton>
                        </form>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination pager={customerPages.pager} label="Customers" />
          </AdminSection>
          <AdminSection
            id="traffic"
            open={section}
            eyebrow="Audience"
            title="Where the traffic is"
          >
            <div className="admin-heading">
              <div>
                <p className="text-subtle max-w-prose text-sm">
                  First-party page views over the last 30 days, by state, and
                  the share of shoppers who added to cart but did not buy. GA4
                  holds the full report; this is the at-a-glance version.
                </p>
              </div>
            </div>
            <div className="admin-cards">
              <article>
                <span>Added to cart, didn&rsquo;t buy (30d)</span>
                <strong>
                  {overview.traffic.abandonment.abandonedSessions.toLocaleString(
                    "en-IN",
                  )}
                </strong>
              </article>
              <article>
                <span>Cart abandonment rate</span>
                <strong>
                  {Math.round(
                    overview.traffic.abandonment.abandonmentRate * 100,
                  )}
                  %
                </strong>
              </article>
              <article>
                <span>Sessions with a cart add</span>
                <strong>
                  {overview.traffic.abandonment.cartSessions.toLocaleString(
                    "en-IN",
                  )}
                </strong>
              </article>
              <article>
                <span>Of those, purchased</span>
                <strong>
                  {overview.traffic.abandonment.purchasedSessions.toLocaleString(
                    "en-IN",
                  )}
                </strong>
              </article>
            </div>
            <IndiaTrafficMap data={overview.traffic.byRegion} />
          </AdminSection>
          <AdminSection
            id="leads"
            open={section}
            eyebrow="Funnel"
            title="Potential customers"
          >
            <div className="admin-heading">
              <a
                href="/api/admin/leads"
                className="btn-ghost inline-flex items-center gap-2"
              >
                <Download size={15} />
                Export CSV
              </a>
            </div>
            <div className="admin-cards">
              {funnelCards.map(([label, value]) => (
                <article key={label}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </article>
              ))}
            </div>
            <div className="admin-heading mt-6">
              <input
                value={leadSearch}
                onChange={(event) => {
                  setLeadSearch(event.target.value);
                  leadPages.pager.setPage(0);
                }}
                placeholder="Search email or name"
                aria-label="Search leads"
              />
              <select
                value={leadStageFilter}
                onChange={(event) => {
                  setLeadStageFilter(event.target.value);
                  leadPages.pager.setPage(0);
                }}
                aria-label="Filter by stage"
              >
                <option value="">All stages</option>
                {leadStages.map((stage) => (
                  <option key={stage} value={stage}>
                    {leadStageLabels[stage]}
                  </option>
                ))}
              </select>
            </div>
            <div className="admin-table">
              <table>
                <thead>
                  <tr>
                    <th>Lead</th>
                    <th>Stage</th>
                    <th>Signed up</th>
                    <th>Last activity</th>
                    <th>Orders</th>
                    <th>Lifetime value</th>
                  </tr>
                </thead>
                <tbody>
                  {leadPages.rows.map((lead) => (
                    <tr key={lead.email}>
                      <td data-label="Lead">
                        {lead.fullName ?? "—"}
                        <span>{lead.email}</span>
                      </td>
                      <td data-label="Stage">{leadStageLabels[lead.stage]}</td>
                      <td data-label="Signed up">
                        {lead.signedUpAt
                          ? new Date(lead.signedUpAt).toLocaleDateString(
                              "en-IN",
                            )
                          : "—"}
                      </td>
                      <td data-label="Last activity">
                        {new Date(lead.lastSeenAt).toLocaleDateString("en-IN")}
                      </td>
                      <td data-label="Orders">{lead.orderCount}</td>
                      <td data-label="Lifetime value">
                        {formatInr(lead.lifetimePaise)}
                      </td>
                    </tr>
                  ))}
                  {visibleLeads.length === 0 && (
                    <tr>
                      <td colSpan={6} className="admin-empty">
                        No matching leads found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pagination pager={leadPages.pager} label="Leads" />
          </AdminSection>
          <AdminSection
            id="reviews"
            open={section}
            eyebrow="Moderation"
            title="Reviews"
          >
            <p className="admin-note">
              Reviews go live as soon as they are posted. Hide spam to take it
              off the storefront; highlight a review to pin it to the top of its
              product&rsquo;s panel. A customer editing a highlighted review
              removes the highlight until you approve it again.
            </p>
            {overview.reviews.length === 0 && (
              <p className="admin-empty">No reviews yet.</p>
            )}
            <div className="admin-review-list mt-5">
              {reviewPages.rows.map((review) => (
                <article
                  key={review.id}
                  data-hidden={review.status === "HIDDEN" || undefined}
                >
                  <header>
                    <span
                      className="admin-review-stars"
                      aria-label={`${review.rating} out of 5`}
                    >
                      {[1, 2, 3, 4, 5].map((value) => (
                        <Star
                          key={value}
                          size={13}
                          aria-hidden="true"
                          data-filled={value <= review.rating || undefined}
                        />
                      ))}
                    </span>
                    <a href={`/products/${review.productSlug}#reviews`}>
                      {review.productName}
                    </a>
                    {review.featured && <em>Highlighted</em>}
                    {review.status === "HIDDEN" && <em>Hidden</em>}
                    {review.verifiedPurchase && <em>Verified buyer</em>}
                  </header>
                  {review.title && <strong>{review.title}</strong>}
                  <p>{review.body}</p>
                  <footer>
                    <span>
                      {review.authorName}
                      {review.customerEmail &&
                        ` · ${review.customerEmail}`} ·{" "}
                      {new Date(review.createdAt).toLocaleDateString("en-IN")}
                    </span>
                    <div>
                      {review.status === "PUBLISHED" && (
                        <form action={moderateReviewAction}>
                          <input type="hidden" name="id" value={review.id} />
                          <input
                            type="hidden"
                            name="op"
                            value={review.featured ? "unfeature" : "feature"}
                          />
                          <SubmitButton className="btn-ghost">
                            {review.featured ? "Remove highlight" : "Highlight"}
                          </SubmitButton>
                        </form>
                      )}
                      <form action={moderateReviewAction}>
                        <input type="hidden" name="id" value={review.id} />
                        <input
                          type="hidden"
                          name="op"
                          value={
                            review.status === "HIDDEN" ? "publish" : "hide"
                          }
                        />
                        <SubmitButton className="btn-ghost">
                          {review.status === "HIDDEN" ? "Restore" : "Take down"}
                        </SubmitButton>
                      </form>
                    </div>
                  </footer>
                </article>
              ))}
            </div>
            <Pagination pager={reviewPages.pager} label="Reviews" />
          </AdminSection>
          <AdminSection
            id="coupons"
            open={section}
            eyebrow="Offers"
            title="Coupons"
          >
            <form action={couponAction} className="admin-form admin-coupon">
              <input name="code" placeholder="CODE" required />
              <select name="type">
                <option value="PERCENT">Percent</option>
                <option value="FIXED">Fixed ₹</option>
              </select>
              <input
                name="value"
                type="number"
                min="1"
                placeholder="Value"
                required
              />
              <input
                name="minSubtotalRupees"
                type="number"
                min="0"
                placeholder="Min order ₹"
              />
              <input
                name="maxDiscountRupees"
                type="number"
                min="0"
                placeholder="Max discount ₹"
              />
              <input
                name="usageLimit"
                type="number"
                min="1"
                placeholder="Total uses"
              />
              <input
                name="perCustomerLimit"
                type="number"
                min="1"
                defaultValue="1"
              />
              <label className="admin-check">
                <input type="checkbox" name="appliesToCombos" />
                Special: also works on 100ml combo offers
              </label>
              <SubmitButton disabled={couponPending} className="lux-button">
                Create coupon
              </SubmitButton>
              <Status state={coupon} />
            </form>
            <div className="admin-product-grid mt-5">
              {couponPages.rows.map((item) => (
                <article key={item.id}>
                  <div>
                    <strong>{item.code}</strong>
                    <span>
                      {item.type} · {item.uses} uses ·{" "}
                      {item.active ? "Active" : "Paused"}
                      {item.appliesToCombos && " · Works on combos"}
                    </span>
                  </div>
                  <form action={toggleCouponAction}>
                    <input type="hidden" name="id" value={item.id} />
                    <SubmitButton className="btn-ghost">
                      {item.active ? "Pause" : "Activate"}
                    </SubmitButton>
                  </form>
                </article>
              ))}
            </div>
            <Pagination pager={couponPages.pager} label="Coupons" />
          </AdminSection>
          <AdminSection
            id="activity"
            open={section}
            eyebrow="Audit trail"
            title="Activity"
          >
            <div className="activity-list">
              {activityPages.rows.map((item) => (
                <div key={item.id}>
                  <span>{item.event.replaceAll(".", " · ")}</span>
                  <time>
                    {new Date(item.createdAt).toLocaleString("en-IN")}
                  </time>
                </div>
              ))}
            </div>
            <Pagination pager={activityPages.pager} label="Activity" />
          </AdminSection>
          <AdminSection
            id="settings"
            open={section}
            eyebrow="Configuration"
            title="Store settings"
          >
            <form action={settingsAction} className="admin-form settings-form">
              <label className="field">
                <span>Support email</span>
                <input
                  name="supportEmail"
                  type="email"
                  defaultValue={overview.settings.supportEmail}
                />
              </label>
              <label className="field">
                <span>Support phone</span>
                <input
                  name="supportPhone"
                  defaultValue={overview.settings.supportPhone ?? ""}
                />
              </label>
              <label className="field">
                <span>Shipping fee ₹</span>
                <input
                  name="shippingFeeRupees"
                  type="number"
                  min="0"
                  defaultValue={overview.settings.shippingFeePaise / 100}
                />
              </label>
              <label className="field">
                <span>Free above ₹</span>
                <input
                  name="freeShippingAboveRupees"
                  type="number"
                  min="0"
                  defaultValue={overview.settings.freeShippingAbovePaise / 100}
                />
              </label>
              <label className="field sm:col-span-2">
                <span>Cancellation message</span>
                <input
                  name="cancellationMessage"
                  defaultValue={overview.settings.cancellationMessage}
                />
              </label>
              <SubmitButton disabled={settingsPending} className="lux-button">
                Save settings
              </SubmitButton>
              <Status state={settings} />
            </form>
            <SignedInDevices devices={devices} />
          </AdminSection>
        </div>
      </div>
    </main>
  );
}
