/** A menu name with a number on it. `what` explains the number to people who cannot see it. */
export function Counted({ name, count = 0, what }: { name: string; count?: number; what: string }) {
  return (
    <>
      {name}
      {count > 0 && (
        <span className="count">
          {count}
          <span className="sr-only"> {what}</span>
        </span>
      )}
    </>
  );
}
