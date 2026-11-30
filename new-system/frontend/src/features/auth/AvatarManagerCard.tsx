import {useId, useRef, useState, type ChangeEvent} from 'react';
import {Camera, RotateCcw} from 'lucide-react';
import {resetAvatar, uploadAvatar} from '../../api/auth-api';
import {useAuth} from './AuthContext';
import {AVATAR_ACCEPT, validateAvatarFile} from './avatar-validation.mjs';
import {UserAvatar} from '../../components/shared/UserAvatar';
import {InlineSpinner} from '../../components/shared/LoadingState';

export function AvatarManagerCard({variant = 'learner'}: {variant?: 'learner' | 'admin'}) {
  const {user, config} = useAuth();
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'upload' | 'reset' | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  if (!config?.enabled || !user) return null;

  const isAdmin = variant === 'admin';
  const panelClass = isAdmin ? 'admin-card avatar-manager-card' : 'profile-panel avatar-manager-card';
  const primaryBtn = isAdmin ? 'csx-btn csx-btn-primary' : 'button primary';
  const secondaryBtn = isAdmin ? 'csx-btn csx-btn-outline' : 'button secondary';
  const displayedSrc = preview || user.avatarUrl || null;

  function readPreview(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPreview(reader.result);
    };
    reader.readAsDataURL(file);
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setStatus('');
    const check = validateAvatarFile(file);
    if (!check.ok) {
      setError(check.message);
      return;
    }
    readPreview(file);
    setBusy('upload');
    try {
      await uploadAvatar(file);
      setPreview(null);
      setStatus('头像已更新。');
    } catch (failure) {
      setPreview(null);
      setError(failure instanceof Error ? failure.message : '头像上传失败，请重试。');
    } finally {
      setBusy(null);
    }
  }

  async function handleReset() {
    setError('');
    setStatus('');
    setBusy('reset');
    try {
      await resetAvatar();
      setPreview(null);
      setStatus('已恢复默认头像。');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '恢复默认头像失败，请重试。');
    } finally {
      setBusy(null);
    }
  }

  return (
    <section id="avatar" tabIndex={-1} className={`${panelClass} settings-section-anchor`} aria-labelledby={titleId}>
      <div className="avatar-manager-layout">
        <div className="avatar-manager-preview" data-busy={busy === 'upload' || undefined}>
          <UserAvatar size="xl" src={displayedSrc} name={user.username}/>
          {busy === 'upload' && (
            <span className="avatar-manager-loading" aria-hidden="true">
              <InlineSpinner active/>
            </span>
          )}
        </div>
        <div className="avatar-manager-copy">
          <div className="avatar-manager-heading">
            <h2 id={titleId}>个人头像</h2>
            <span className="text-pill">{user.avatarUrl ? '自定义头像' : '默认头像'}</span>
          </div>
          <p>支持 PNG、JPG、WebP 图片（最大 2 MB，WebP 最大 1 MB），服务端将自动居中裁切为正方形头像。</p>
          <input
            ref={inputRef}
            type="file"
            accept={AVATAR_ACCEPT}
            className="avatar-file-input"
            aria-label="选择头像图片文件"
            disabled={busy !== null}
            onChange={event => void handleFileChange(event)}
          />
          <div className="avatar-manager-actions">
            <button
              type="button"
              className={primaryBtn}
              disabled={busy !== null}
              onClick={() => inputRef.current?.click()}
            >
              {busy === 'upload' ? <InlineSpinner active/> : <Camera size={15} aria-hidden="true"/>}
              {busy === 'upload' ? '正在上传…' : user.avatarUrl ? '更换头像' : '上传头像'}
            </button>
            <button
              type="button"
              className={secondaryBtn}
              disabled={busy !== null || !user.avatarUrl}
              onClick={() => void handleReset()}
            >
              {busy === 'reset' ? <InlineSpinner active/> : <RotateCcw size={15} aria-hidden="true"/>}
              {busy === 'reset' ? '正在恢复…' : '恢复默认头像'}
            </button>
          </div>
          {error && <p className="avatar-manager-error" role="alert">{error}</p>}
          {status && <p className="avatar-manager-status" role="status">{status}</p>}
        </div>
      </div>
    </section>
  );
}
