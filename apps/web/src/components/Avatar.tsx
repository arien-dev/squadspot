import { useEffect, useState } from 'react';
import { avatarPublicUrl } from '../lib/avatars';

interface AvatarProps {
  initials: string;
  avatarPath?: string | null;
  size?: 'sm' | 'md' | 'lg';
  muted?: boolean;
  className?: string;
}

/**
 * Circular profile picture. Falls back to the initials when the member has no
 * picture or the image cannot be loaded.
 */
export function Avatar({ initials, avatarPath, size = 'md', muted = false, className }: AvatarProps) {
  const url = avatarPublicUrl(avatarPath);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [url]);

  const showImage = Boolean(url) && !failed;
  const classes = [
    'avatar',
    size === 'md' ? '' : `avatar-${size}`,
    muted ? 'is-muted' : '',
    showImage ? 'has-image' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <span className={classes} aria-hidden="true">
      {showImage && url ? (
        <img src={url} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
      ) : (
        initials || '?'
      )}
    </span>
  );
}
