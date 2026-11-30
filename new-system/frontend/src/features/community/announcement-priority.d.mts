import type {Announcement} from '../../api/community-api';

export function announcementToken(item: Pick<Announcement, 'id' | 'updated_at' | 'created_at'>): string;
export function getUnreadAnnouncements<T extends Pick<Announcement, 'id' | 'updated_at' | 'created_at' | 'read'>>(
  items: T[],
  localDismissed: string[],
  signedIn: boolean,
): T[];
export function unreadAnnouncementSignature(unread: Array<Pick<Announcement, 'id' | 'updated_at' | 'created_at'>>): string;
export function shouldOpenAnnouncementSpotlight(input: {
  unreadCount: number;
  loaded: boolean;
  tourActive: boolean;
  tourPending: boolean;
  manualOpen: boolean;
  dismissedForSignature: string;
  currentSignature: string;
}): boolean;
