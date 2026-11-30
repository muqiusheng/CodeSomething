import {useState} from 'react';
import {defaultAvatarPalette} from '../../features/auth/avatar-validation.mjs';
import '../../styles/personal-center.css';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export function UserAvatar({
  src,
  name,
  size = 'md',
  className = '',
  decorative = false,
}: {
  src?: string | null;
  name?: string | null;
  size?: AvatarSize;
  className?: string;
  decorative?: boolean;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const normalizedSrc = typeof src === 'string' && src.trim() ? src.trim() : null;
  const showImage = !!normalizedSrc && failedSrc !== normalizedSrc;
  const label = name ? `${name}的头像` : '默认头像';
  const tone = defaultAvatarPalette(name || 'codesomething');

  return (
    <span
      className={`user-avatar user-avatar-${size}${className ? ` ${className}` : ''}`}
      data-tone={showImage ? undefined : tone}
      aria-hidden={decorative ? true : undefined}
    >
      {showImage ? (
        <img
          className="user-avatar-img"
          src={normalizedSrc}
          alt={decorative ? '' : label}
          decoding="async"
          onError={() => setFailedSrc(normalizedSrc)}
        />
      ) : (
        <svg
          className="user-avatar-fallback"
          viewBox="0 0 40 40"
          role={decorative ? undefined : 'img'}
          aria-label={decorative ? undefined : label}
          aria-hidden={decorative ? true : undefined}
        >
          <circle cx="20" cy="14.5" r="6.2" fill="currentColor" opacity="0.92"/>
          <path
            d="M8.5 34.5c1.3-6.1 5.8-9.5 11.5-9.5s10.2 3.4 11.5 9.5"
            fill="currentColor"
            opacity="0.88"
          />
        </svg>
      )}
    </span>
  );
}
