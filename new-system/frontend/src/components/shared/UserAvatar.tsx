import {useState} from 'react';
import {defaultAvatarVariant} from '../../features/auth/avatar-validation.mjs';
import {DefaultAvatarArt} from './DefaultAvatarArt';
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
  const variant = defaultAvatarVariant(name || 'codesomething');

  return (
    <span
      className={`user-avatar user-avatar-${size}${className ? ` ${className}` : ''}`}
      data-variant={showImage ? undefined : variant}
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
        <DefaultAvatarArt variant={variant} label={label} decorative={decorative}/>
      )}
    </span>
  );
}
