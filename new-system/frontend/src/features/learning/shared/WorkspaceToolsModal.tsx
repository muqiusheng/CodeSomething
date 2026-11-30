import {useRef,useState,type ReactNode} from 'react';
import {Wrench} from 'lucide-react';
import {Modal} from '../../../components/ui/modal';

export function WorkspaceToolsModal({
  title = '工程工具',
  description = '管理当前工程的本地读写、文件导出与运行说明。',
  label = '工程工具',
  children,
  triggerClassName = 'button secondary workspace-tools-trigger',
}: {
  title?: string;
  description?: string;
  label?: string;
  children: ReactNode | ((close: () => void) => ReactNode);
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={triggerClassName}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <Wrench size={15} aria-hidden="true" />
        <span>{label}</span>
      </button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
        className="workspace-tools-modal"
        restoreFocus={() => triggerRef.current}
      >
        <div className="workspace-tools-cards">
          {typeof children === 'function' ? children(() => setOpen(false)) : children}
        </div>
      </Modal>
    </>
  );
}
