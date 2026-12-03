export function buildAmazonUrl(item, rawTag = '') {
  const tag = typeof rawTag === 'string' ? rawTag.trim() : '';

  if (item?.asin) {
    const base = `https://www.amazon.com/dp/${encodeURIComponent(item.asin)}`;
    return tag ? `${base}?tag=${encodeURIComponent(tag)}` : base;
  }

  const query = item?.searchQuery || item?.name || '';
  const base = `https://www.amazon.com/s?k=${encodeURIComponent(query)}`;
  return tag ? `${base}&tag=${encodeURIComponent(tag)}` : base;
}
