/**
 * Placeholder shapes for pages that wait on the database.
 *
 * Bars sit inside the page's own text classes, so each line is as tall as the
 * text that replaces it and nothing jumps when the data arrives.
 */
export function Bar({ width = "100%" }: { width?: string }) {
  return <span aria-hidden="true" className="sk-bar" style={{ width }} />;
}

export function Block({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`sk-block ${className}`} />;
}

/** Tells screen readers what the moving shapes mean. */
export function LoadingNote({ children }: { children: string }) {
  return (
    <p role="status" className="sr-only">
      {children}
    </p>
  );
}
