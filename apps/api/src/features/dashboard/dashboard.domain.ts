export function splitEqually(totalCents: number, memberIds: string[]): Map<string, number> {
  if (memberIds.length === 0) return new Map();

  const baseShare = Math.floor(totalCents / memberIds.length);
  const extraCents = totalCents % memberIds.length;
  const sortedIds = [...memberIds].sort();

  return new Map(sortedIds.map((id, index) => [id, index < extraCents ? baseShare + 1 : baseShare]));
}
