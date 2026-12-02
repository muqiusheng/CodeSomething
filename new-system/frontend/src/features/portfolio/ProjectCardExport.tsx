import {Clipboard} from 'lucide-react';
import {useRef, useState, type ReactNode} from 'react';
import {Modal} from '../../components/ui/modal';
import '../../styles/takeaway-export.css';

export function ProjectCardExport({markdown, children}: {markdown: string; children?: ReactNode}) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState('');
  const trigger = useRef<HTMLButtonElement>(null);
  const preview = useRef<HTMLTextAreaElement>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(markdown);
      setStatus('Markdown 已复制。');
    } catch {
      preview.current?.focus();
      preview.current?.select();
      setStatus('浏览器未允许自动复制，Markdown 已选中，可手动复制。');
    }
  }

  return <>
    <button ref={trigger} className="button secondary" type="button" onClick={() => {
      setStatus('');
      setOpen(true);
    }}>导出项目卡片</button>
    <Modal open={open} onOpenChange={setOpen} restoreFocus={() => trigger.current}
      title="项目简历与讲解卡片" description="平台通过记录与学员自述分别列出。复制前可核对内容。"
      className="takeaway-modal">
      <div className="project-card-body">
        {children}
        <label>Markdown 预览<textarea ref={preview} className="textarea takeaway-markdown" readOnly value={markdown}/></label>
      </div>
      <div className="takeaway-actions">
        <button type="button" className="button primary" onClick={() => void copy()}>
          <Clipboard size={16} aria-hidden="true"/>复制 Markdown
        </button>
        <span role="status">{status}</span>
      </div>
    </Modal>
  </>;
}
