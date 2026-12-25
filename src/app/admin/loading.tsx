import { Bar, Block, LoadingNote } from "@/components/Skeleton";

const CARDS = 6;
const ORDERS = 3;

export default function AdminLoading() {
  return (
    <main data-surface="commerce" className="admin-shell">
      <LoadingNote>Loading store control</LoadingNote>
      <div className="admin-layout">
        <aside className="admin-sidebar">
          <p className="eyebrow px-3 pb-5">Store control</p>
          <Block className="h-10 lg:h-96" />
        </aside>
        <div className="min-w-0">
          <div className="admin-intro">
            <div>
              <p className="eyebrow">Operations</p>
              <h1 className="display-title admin-title mt-3">
                The control room.
              </h1>
            </div>
          </div>
          <div className="admin-cards">
            {Array.from({ length: CARDS }, (_, index) => (
              <article key={index}>
                <span>
                  <Bar width="60%" />
                </span>
                <strong>
                  <Bar width="80%" />
                </strong>
              </article>
            ))}
          </div>
          <div className="mt-12 grid gap-4">
            {Array.from({ length: ORDERS }, (_, index) => (
              <Block key={index} className="min-h-60" />
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
