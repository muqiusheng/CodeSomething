import {useCallback, useEffect, useMemo, useState} from 'react';
import {Bell, ChevronRight, Image as ImageIcon, Megaphone, Pin, Sparkles, X, ZoomIn} from 'lucide-react';
import {
  announcementCategories,
  fetchAnnouncements,
  markAllAnnouncementsRead,
  markAnnouncementRead,
  type Announcement,
  type AnnouncementImage,
} from '../../api/community-api';
import {localState} from '../../api/browser-state.mjs';
import {Modal} from '../../components/ui/modal';
import {
  announcementToken,
  getUnreadAnnouncements,
  unreadAnnouncementSignature,
} from './announcement-priority.mjs';
import '../../styles/community.css';

const DISMISSED_KEY = 'cs-dismissed-announcements';
const timeFormat = new Intl.DateTimeFormat('zh-CN', {dateStyle: 'short', timeStyle: 'short'});

function readDismissed(): string[] {
  try {
    const raw = JSON.parse(localState.getItem(DISMISSED_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter(v => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function saveDismissed(tokens: string[]) {
  try {
    localState.setItem(DISMISSED_KEY, JSON.stringify(tokens.slice(-60)));
  } catch { /* Keep in memory when storage is unavailable. */ }
}

function formatDate(value?: string | null) {
  return value ? timeFormat.format(new Date(value)) : '';
}

function announcementImages(item: Announcement): AnnouncementImage[] {
  if (Array.isArray(item.images) && item.images.length > 0) return item.images;
  if (item.imageUrl) return [{id: item.id, url: item.imageUrl}];
  return [];
}

export function useAnnouncements(owner = 'local', signedIn = false) {
  const [items, setItems] = useState<Announcement[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [dismissed, setDismissed] = useState<string[]>(() => readDismissed());

  useEffect(() => {
    let active = true;
    setLoaded(false);
    setDismissed(readDismissed());
    fetchAnnouncements()
      .then(data => {
        if (active) {
          setItems(data);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active) setLoaded(true);
      });
    return () => { active = false; };
  }, [owner, signedIn]);

  const unread = useMemo(
    () => getUnreadAnnouncements(items, dismissed, signedIn) as Announcement[],
    [items, dismissed, signedIn],
  );
  const signature = useMemo(() => unreadAnnouncementSignature(unread), [unread]);

  const dismiss = useCallback((item: Announcement) => {
    const token = announcementToken(item);
    setItems(prev => prev.map(entry => (entry.id === item.id ? {...entry, read: true} : entry)));
    setDismissed(prev => {
      if (prev.includes(token)) return prev;
      const next = [...prev, token];
      saveDismissed(next);
      return next;
    });
    void markAnnouncementRead(item.id).catch(() => { /* Optimistic local dismissal still applies. */ });
  }, []);

  const markAllRead = useCallback(() => {
    setItems(prev => prev.map(entry => ({...entry, read: true})));
    setDismissed(prev => {
      const next = Array.from(new Set([...prev, ...items.map(announcementToken)]));
      saveDismissed(next);
      return next;
    });
    void markAllAnnouncementsRead().catch(() => { /* Optimistic local dismissal still applies. */ });
  }, [items]);

  return {items, unread, loaded, signature, dismiss, markAllRead};
}

function AnnouncementGallery({
  images,
  title,
  onZoom,
}: {
  images: AnnouncementImage[];
  title: string;
  onZoom: (image: AnnouncementImage) => void;
}) {
  if (images.length === 0) return null;
  return (
    <div className="announcement-gallery" data-count={images.length === 1 ? '1' : 'multi'}>
      {images.map((img, index) => (
        <button
          key={img.id + '-' + index}
          type="button"
          className="announcement-gallery-item"
          aria-label={`放大查看「${title}」配图 ${index + 1}`}
          onClick={() => onZoom(img)}
        >
          <img src={img.url} alt={`${title} 配图 ${index + 1}`} loading="lazy" decoding="async"/>
          <span className="announcement-zoom-badge" aria-hidden="true">
            <ZoomIn size={13}/>
          </span>
        </button>
      ))}
    </div>
  );
}

export function AnnouncementSpotlightModal({
  open,
  unread,
  onAcknowledge,
  onAcknowledgeAll,
  onCloseSession,
  onOpenCenter,
}: {
  open: boolean;
  unread: Announcement[];
  onAcknowledge: (item: Announcement) => void;
  onAcknowledgeAll: () => void;
  onCloseSession: () => void;
  onOpenCenter: (focus: Announcement) => void;
}) {
  const [zoomed, setZoomed] = useState<AnnouncementImage | null>(null);
  const current = unread[0];

  useEffect(() => {
    if (!open) setZoomed(null);
  }, [open, current?.id]);

  if (!open || !current) return null;
  const images = announcementImages(current);
  const categoryLabel = announcementCategories[current.category] || '公告';

  return (
    <>
      <Modal
        open={open}
        onOpenChange={nextOpen => {
          if (!nextOpen) onCloseSession();
        }}
        title={current.title}
        description={current.category === 'feature' ? '新功能上线通知 · 抢先了解平台最新能力' : '平台最新公告与通知'}
        className="announcement-spotlight-modal"
      >
        <div className="announcement-spotlight-meta">
          <span className="announcement-tag" data-category={current.category}>
            {current.category === 'feature' ? <Sparkles size={12} aria-hidden="true"/> : <Megaphone size={12} aria-hidden="true"/>}
            {current.pinned ? <Pin size={11} aria-hidden="true"/> : null}
            {current.pinned ? '置顶 · ' : ''}{categoryLabel}
          </span>
          {unread.length > 1 && <span className="announcement-spotlight-count">还有 {unread.length} 条未读公告</span>}
          <time>{formatDate(current.published_at || current.created_at)}</time>
        </div>

        <p className="announcement-spotlight-body">{current.content}</p>
        <AnnouncementGallery images={images} title={current.title} onZoom={setZoomed}/>

        <div className="announcement-spotlight-actions">
          <button type="button" className="csx-btn csx-btn-primary" onClick={() => onAcknowledge(current)}>
            {unread.length > 1 ? '知道了，看下一条' : '我知道了'}
          </button>
          {unread.length > 1 && (
            <button type="button" className="csx-btn csx-btn-outline" onClick={onAcknowledgeAll}>
              全部标为已读
            </button>
          )}
          <button
            type="button"
            className="csx-btn csx-btn-ghost"
            onClick={() => {
              onCloseSession();
              onOpenCenter(current);
            }}
          >
            查看全部公告
          </button>
        </div>
      </Modal>

      {zoomed && (
        <Modal
          open
          onOpenChange={nextOpen => { if (!nextOpen) setZoomed(null); }}
          title={current.title}
          description="公告配图大图预览"
          className="announcement-lightbox-modal"
        >
          <div className="announcement-lightbox-frame">
            <img src={zoomed.url} alt={`${current.title} 大图预览`}/>
          </div>
        </Modal>
      )}
    </>
  );
}

export function AnnouncementBar({items, unread, hidden = false, onDismiss, onOpenAll}: {
  items: Announcement[];
  unread: Announcement[];
  hidden?: boolean;
  onDismiss: (item: Announcement) => void;
  onOpenAll: (focus?: Announcement) => void;
}) {
  const active = unread[0];
  if (hidden || !active || items.length === 0) return null;
  const tag = announcementCategories[active.category] || '公告';
  const imageCount = announcementImages(active).length;
  return (
    <div className="site-announcement-bar" role="region" aria-label="全站公告" data-category={active.category}>
      <div className="site-announcement-main">
        <span className="site-announcement-pill">
          {active.category === 'feature' ? <Sparkles size={13} aria-hidden="true"/> : <Megaphone size={13} aria-hidden="true"/>}
          {active.pinned ? '置顶 · ' : ''}{tag}
        </span>
        <strong className="site-announcement-title">{active.title}</strong>
        <span className="site-announcement-excerpt">{active.content}</span>
        {imageCount > 0 && (
          <span className="site-announcement-pic-badge" aria-label={`包含 ${imageCount} 张配图`}>
            <ImageIcon size={12} aria-hidden="true"/>{imageCount} 图
          </span>
        )}
      </div>
      <div className="site-announcement-actions">
        <button type="button" className="site-announcement-link" onClick={() => onOpenAll(active)}>
          查看详情{unread.length > 1 ? `（共 ${unread.length} 条新公告）` : ''}<ChevronRight size={14} aria-hidden="true"/>
        </button>
        <button type="button" className="site-announcement-close" aria-label="关闭本条公告提示" title="知道了" onClick={() => onDismiss(active)}>
          <X size={15} aria-hidden="true"/>
        </button>
      </div>
    </div>
  );
}

export function AnnouncementBell({unreadCount, onOpen}: {unreadCount: number; onOpen: () => void}) {
  return (
    <button
      type="button"
      className="theme-toggle announcement-bell"
      aria-label={unreadCount > 0 ? `全站公告（${unreadCount} 条未读）` : '全站公告'}
      title={unreadCount > 0 ? `全站公告（${unreadCount} 条未读）` : '全站公告'}
      onClick={onOpen}
    >
      <Bell size={17} aria-hidden="true"/>
      {unreadCount > 0 && <span className="announcement-dot" aria-hidden="true"/>}
    </button>
  );
}

export function AnnouncementCenterModal({open, onOpenChange, items, focus, onMarkAllRead}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: Announcement[];
  focus?: Announcement | null;
  onMarkAllRead: () => void;
}) {
  const [zoomed, setZoomed] = useState<{title: string; url: string} | null>(null);

  useEffect(() => {
    if (open && items.length > 0) onMarkAllRead();
    if (!open) setZoomed(null);
  }, [open, items.length, onMarkAllRead]);

  return (
    <>
      <Modal open={open} onOpenChange={onOpenChange} title="全站公告" description="查看平台最新功能上线、备考提醒与维护通知。" className="announcement-modal">
        {items.length ? (
          <div className="announcement-list">
            {items.map(item => {
              const images = announcementImages(item);
              return (
                <article key={item.id} className="announcement-card" data-focused={focus?.id === item.id || undefined} data-category={item.category}>
                  <header className="announcement-card-head">
                    <span className="announcement-tag" data-category={item.category}>
                      {item.pinned ? <Pin size={12} aria-hidden="true"/> : null}
                      {announcementCategories[item.category] || '公告'}
                    </span>
                    <time>{formatDate(item.published_at || item.created_at)}</time>
                  </header>
                  <h3>{item.title}</h3>
                  <p className="announcement-body">{item.content}</p>
                  <AnnouncementGallery
                    images={images}
                    title={item.title}
                    onZoom={img => setZoomed({title: item.title, url: img.url})}
                  />
                </article>
              );
            })}
          </div>
        ) : (
          <p className="announcement-empty">暂无全站公告。</p>
        )}
      </Modal>
      {zoomed && (
        <Modal
          open
          onOpenChange={nextOpen => { if (!nextOpen) setZoomed(null); }}
          title={zoomed.title}
          description="公告配图大图预览"
          className="announcement-lightbox-modal"
        >
          <div className="announcement-lightbox-frame">
            <img src={zoomed.url} alt={`${zoomed.title} 大图预览`}/>
          </div>
        </Modal>
      )}
    </>
  );
}
