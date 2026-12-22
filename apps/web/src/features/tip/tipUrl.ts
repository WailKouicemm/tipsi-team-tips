const TIP_PARAM = 'tip';
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readTipId(search: string): string | null {
  const tipId = new URLSearchParams(search).get(TIP_PARAM);
  return tipId && UUID_PATTERN.test(tipId) ? tipId : null;
}

export function withTipId(href: string, tipId: string): string {
  const url = new URL(href);
  url.searchParams.set(TIP_PARAM, tipId);
  return relativeAddress(url);
}

export function withoutTipId(href: string): string {
  const url = new URL(href);
  url.searchParams.delete(TIP_PARAM);
  return relativeAddress(url);
}

function relativeAddress(url: URL): string {
  return `${url.pathname}${url.search}${url.hash}`;
}
