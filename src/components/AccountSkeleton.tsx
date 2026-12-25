import { Bar, Block, LoadingNote } from "@/components/Skeleton";

/** Order rows, shaped like .order-list links. */
function Rows({ count }: { count: number }) {
  return (
    <div className="order-list">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="sk-row" aria-hidden="true">
          <div>
            <Bar width="9rem" />
            <Bar width="6rem" />
          </div>
          <div>
            <Bar width="5rem" />
            <Bar width="3.5rem" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AccountHomeSkeleton() {
  return (
    <main data-surface="commerce" className="account-shell">
      <LoadingNote>Loading your account</LoadingNote>
      <div className="mx-auto max-w-6xl px-5 pt-16 pb-24 sm:px-8">
        <p className="eyebrow">Your Amidaddy™</p>
        <p className="display-title mt-4 max-w-md text-5xl">
          <Bar width="80%" />
        </p>
        <p className="text-subtle mt-3 max-w-xs">
          <Bar />
        </p>
        <section className="account-stats">
          {["Orders", "Order value", "Access"].map((label) => (
            <article key={label}>
              <Block className="h-6 w-6" />
              <span>
                <Bar width="4rem" />
              </span>
              <p>{label}</p>
            </article>
          ))}
        </section>
        <div className="mt-12 grid gap-8 lg:grid-cols-[1.2fr_.8fr]">
          <section>
            <h2 className="display-title text-3xl">Recent orders</h2>
            <div className="mt-5">
              <Rows count={3} />
            </div>
          </section>
          <Block className="min-h-60" />
        </div>
      </div>
    </main>
  );
}

export function OrderListSkeleton() {
  return (
    <main data-surface="commerce" className="account-shell">
      <LoadingNote>Loading your orders</LoadingNote>
      <div className="mx-auto max-w-5xl px-5 pt-16 pb-24 sm:px-8">
        <p className="eyebrow">Account · Orders</p>
        <h1 className="display-title mt-4 text-5xl">Your fragrance history.</h1>
        <div className="mt-10">
          <Rows count={4} />
        </div>
      </div>
    </main>
  );
}

/** One order, its tracking or support page, and the privacy page: a heading
 *  over panels. */
export function AccountDetailSkeleton() {
  return (
    <main data-surface="commerce" className="account-shell">
      <LoadingNote>Loading</LoadingNote>
      <div className="mx-auto max-w-5xl px-5 pt-16 pb-24 sm:px-8">
        <p className="eyebrow max-w-40">
          <Bar />
        </p>
        <p className="display-title mt-6 max-w-md text-5xl">
          <Bar width="75%" />
        </p>
        <div className="mt-10 grid gap-8 lg:grid-cols-[1.15fr_.85fr]">
          <Block className="min-h-80" />
          <Block className="min-h-60" />
        </div>
      </div>
    </main>
  );
}
