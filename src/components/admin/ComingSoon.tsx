export function ComingSoon({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <div className="admin-pagehead">
        <h1>{title}</h1>
      </div>
      <div className="admin-card admin-empty">
        <p>{children}</p>
        <p className="muted">This section isn't built yet.</p>
      </div>
    </>
  );
}
