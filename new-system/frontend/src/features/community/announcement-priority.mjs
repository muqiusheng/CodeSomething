export function announcementToken(item) {
  return `${item.id}:${item.updated_at || item.created_at}`;
}

export function getUnreadAnnouncements(items, localDismissed, signedIn) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const dismissedSet = new Set(Array.isArray(localDismissed) ? localDismissed : []);
  return items.filter(item => {
    const token = announcementToken(item);
    if (dismissedSet.has(token)) return false;
    if (signedIn && typeof item.read === 'boolean') return !item.read;
    return true;
  });
}

export function unreadAnnouncementSignature(unread) {
  if (!Array.isArray(unread) || unread.length === 0) return '';
  return unread.map(announcementToken).join('|');
}

export function shouldOpenAnnouncementSpotlight({
  unreadCount,
  loaded,
  tourActive,
  tourPending,
  manualOpen,
  dismissedForSignature,
  currentSignature,
}) {
  if (!loaded || unreadCount <= 0 || !currentSignature) return false;
  if (tourActive || tourPending || manualOpen) return false;
  if (dismissedForSignature === currentSignature) return false;
  return true;
}
