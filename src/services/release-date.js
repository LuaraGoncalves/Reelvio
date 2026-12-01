export function isUpcomingRelease(item, today = new Date()) {
  const value =
    item.media_type === 'tv' ? item.first_air_date : item.release_date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
  const [year, month, day] = value.split('-').map(Number);
  const release = new Date(year, month - 1, day);
  if (
    release.getFullYear() !== year ||
    release.getMonth() !== month - 1 ||
    release.getDate() !== day
  )
    return false;
  const currentDay = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );
  return release > currentDay;
}
