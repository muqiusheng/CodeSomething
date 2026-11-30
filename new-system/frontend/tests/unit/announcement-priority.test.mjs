import assert from 'node:assert/strict';
import test from 'node:test';
import {
  announcementToken,
  getUnreadAnnouncements,
  shouldOpenAnnouncementSpotlight,
  unreadAnnouncementSignature,
} from '../../src/features/community/announcement-priority.mjs';

const sample = [
  {id: 'a1', title: '新功能上线', updated_at: '2026-11-30T10:00:00Z', created_at: '2026-11-30T10:00:00Z', read: false},
  {id: 'a2', title: '已读公告', updated_at: '2026-11-29T10:00:00Z', created_at: '2026-11-29T10:00:00Z', read: true},
];

test('getUnreadAnnouncements respects server read flag when signed in and re-surfaces updated items', () => {
  const unread = getUnreadAnnouncements(sample, [], true);
  assert.deepEqual(unread.map(i => i.id), ['a1']);

  // Local optimistic dismissal hides it immediately even before refresh
  const dismissed = [announcementToken(sample[0])];
  assert.equal(getUnreadAnnouncements(sample, dismissed, true).length, 0);

  // Admin updates the announcement -> updated_at changes -> token changes -> unread again
  const edited = [{...sample[0], updated_at: '2026-11-30T11:00:00Z', read: false}, sample[1]];
  assert.deepEqual(getUnreadAnnouncements(edited, dismissed, true).map(i => i.id), ['a1']);
});

test('getUnreadAnnouncements falls back to localDismissed in local non-signed-in mode', () => {
  const localItems = [
    {id: 'l1', title: '本地通知', updated_at: '2026-11-30T08:00:00Z', created_at: '2026-11-30T08:00:00Z'},
  ];
  assert.equal(getUnreadAnnouncements(localItems, [], false).length, 1);
  assert.equal(getUnreadAnnouncements(localItems, [announcementToken(localItems[0])], false).length, 0);
});

test('announcement spotlight strictly yields to new user onboarding tour and opens immediately after', () => {
  const sig = unreadAnnouncementSignature([sample[0]]);

  // Blocked while onboarding status is pending or tour is active
  assert.equal(shouldOpenAnnouncementSpotlight({
    unreadCount: 1, loaded: true, tourActive: false, tourPending: true,
    manualOpen: false, dismissedForSignature: '', currentSignature: sig,
  }), false);
  assert.equal(shouldOpenAnnouncementSpotlight({
    unreadCount: 1, loaded: true, tourActive: true, tourPending: false,
    manualOpen: false, dismissedForSignature: '', currentSignature: sig,
  }), false);

  // Opens as soon as tour finishes/skips (tourActive=false, tourPending=false)
  assert.equal(shouldOpenAnnouncementSpotlight({
    unreadCount: 1, loaded: true, tourActive: false, tourPending: false,
    manualOpen: false, dismissedForSignature: '', currentSignature: sig,
  }), true);

  // Suppressed if closed for the exact signature in current session, but opens if signature changes
  assert.equal(shouldOpenAnnouncementSpotlight({
    unreadCount: 1, loaded: true, tourActive: false, tourPending: false,
    manualOpen: false, dismissedForSignature: sig, currentSignature: sig,
  }), false);
  assert.equal(shouldOpenAnnouncementSpotlight({
    unreadCount: 1, loaded: true, tourActive: false, tourPending: false,
    manualOpen: false, dismissedForSignature: sig, currentSignature: sig + '|a3:1',
  }), true);
});
