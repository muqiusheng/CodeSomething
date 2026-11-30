import {useEffect,useRef,useState,type ReactNode} from 'react';
import {BookOpen,Lightbulb} from 'lucide-react';
import {Modal} from '../../../components/ui/modal';
import {Tabs,TabsContent,TabsList,TabsTrigger} from '../../../components/ui/tabs';

export type ReferenceTabKey = 'syntax' | 'acceptance' | 'clinic' | 'running';

export function ReferenceDrawerModal({
  title = '参考与验收',
  description = '按需查阅本节语法、验收标准、排错诊所与运行说明，不打断当前编码。',
  syntax,
  acceptance,
  clinic,
  running,
  triggerLabel = '参考与验收',
  hasClinic = false,
  hasPractice = false,
  className = '',
}: {
  title?: string;
  description?: string;
  syntax?: ReactNode;
  acceptance?: ReactNode;
  clinic?: ReactNode;
  running?: ReactNode;
  triggerLabel?: string;
  hasClinic?: boolean;
  hasPractice?: boolean;
  className?: string;
}) {
  const sections: {key: ReferenceTabKey; label: string; content: ReactNode}[] = [];
  if (syntax) sections.push({key: 'syntax', label: '语法与拆解', content: syntax});
  if (acceptance) sections.push({key: 'acceptance', label: '验收与承接', content: acceptance});
  if (clinic) sections.push({key: 'clinic', label: hasPractice ? '诊所与演练' : '踩坑与实验', content: clinic});
  if (running) sections.push({key: 'running', label: '运行说明', content: running});

  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<ReferenceTabKey>(sections[0]?.key ?? 'syntax');
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!sections.some(s => s.key === activeTab) && sections[0]) {
      setActiveTab(sections[0].key);
    }
  }, [sections.map(s => s.key).join('|')]);

  useEffect(() => {
    const host = triggerRef.current?.closest('.workshop-layout, .sql-workspace');
    if (!host) return;
    function onOpenClinic() {
      setActiveTab(clinic ? 'clinic' : (sections[0]?.key ?? 'syntax'));
      setOpen(true);
    }
    host.addEventListener('workshop-show-clinic-modal', onOpenClinic);
    if (host.classList.contains('sql-workspace')) {
      host.addEventListener('workshop-open-clinic', onOpenClinic);
    }
    return () => {
      host.removeEventListener('workshop-show-clinic-modal', onOpenClinic);
      host.removeEventListener('workshop-open-clinic', onOpenClinic);
    };
  }, [Boolean(clinic), sections.map(s => s.key).join('|')]);

  if (!sections.length) return null;

  return (
    <div className={`practice-ref-bar ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        className="button secondary practice-ref-trigger"
        onClick={() => {
          setActiveTab(sections[0].key);
          setOpen(true);
        }}
      >
        <BookOpen size={15} aria-hidden="true" />
        <span>{triggerLabel}</span>
      </button>
      {clinic && hasClinic && (
        <button
          type="button"
          className="button secondary practice-ref-clinic-btn"
          onClick={() => {
            setActiveTab('clinic');
            setOpen(true);
          }}
        >
          <Lightbulb size={15} aria-hidden="true" />
          <span>{hasPractice ? '原理与踩坑' : '踩坑诊所'}</span>
        </button>
      )}
      <Modal
        open={open}
        onOpenChange={setOpen}
        title={title}
        description={description}
        className="practice-ref-modal"
        restoreFocus={() => triggerRef.current}
      >
        <Tabs value={activeTab} onValueChange={v => setActiveTab(v as ReferenceTabKey)} className="practice-ref-tabs">
          {sections.length > 1 && (
            <TabsList className="tabs practice-ref-tablist" aria-label={title}>
              {sections.map(item => (
                <TabsTrigger key={item.key} value={item.key}>
                  {item.label}
                </TabsTrigger>
              ))}
            </TabsList>
          )}
          <div className="practice-ref-body">
            {sections.map(item => (
              <TabsContent key={item.key} value={item.key} className="practice-ref-panel">
                {item.content}
              </TabsContent>
            ))}
          </div>
        </Tabs>
      </Modal>
    </div>
  );
}
