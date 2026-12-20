export function TipPage({ slug }: { slug: string }) {
  return (
    <main className="page">
      <h1>Pourboire</h1>
      <p>{slug}</p>
    </main>
  );
}
