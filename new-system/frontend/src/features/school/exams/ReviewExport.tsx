import {Download, Printer} from 'lucide-react';
import {useRef, useState} from 'react';
import {Modal} from '../../../components/ui/modal';
import {downloadMarkdown} from '../../../components/shared/markdown-export';
import {buildReview, reviewMarkdown, reviewScopes, reviewTitle, type ReviewEntry, type ReviewScope} from './exam-review-export';
import '../../../styles/takeaway-export.css';

export function ReviewExport({entries, labTitles, byChapter, source}: {
  entries: ReviewEntry[]; labTitles?: Record<string, string>; byChapter?:boolean; source: string;
}) {
  const [open, setOpen] = useState(false);
  const [scope, setScope] = useState<ReviewScope>('pending');
  const trigger = useRef<HTMLButtonElement>(null);
  const groups = open ? buildReview(entries, scope, labTitles ?? {}, byChapter) : [];
  const total = groups.reduce((count, group) => count + group.questions.length, 0);
  return <>
    <button ref={trigger} type="button" className="button secondary exam-screen" onClick={() => {
      setScope('pending');
      setOpen(true);
    }}>导出复习单</button>
    <Modal open={open} onOpenChange={setOpen} restoreFocus={() => trigger.current}
      title={reviewTitle} description={source} className="takeaway-modal review-export-modal">
      <div className="takeaway-actions review-export-controls">
        <label>导出范围<select className="select" value={scope} onChange={event => setScope(event.target.value as ReviewScope)}>
          {Object.entries(reviewScopes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <button type="button" className="button secondary" disabled={!total} onClick={() => downloadMarkdown(reviewTitle, reviewMarkdown(groups, scope))}>
          <Download size={16} aria-hidden="true"/>下载 Markdown
        </button>
        <button type="button" className="button primary" disabled={!total} onClick={() => window.print()}>
          <Printer size={16} aria-hidden="true"/>打印 / 另存为 PDF
        </button>
      </div>
      <article className="review-export-document" aria-label="复习单预览" tabIndex={0}>
        <h1>{reviewTitle}</h1>
        <p role="status">{reviewScopes[scope]} · {total} 题</p>
        {!total && <p>当前范围没有错题。</p>}
        {groups.map(group => <section key={group.key}>
          <h2>{group.title}</h2>
          {group.questions.map((question, index) => <section className="review-export-question" key={question.id}>
            <h3>第 {index + 1} 题 · {question.status}</h3>
            <p className="exam-multiline">{question.summary}</p>
            <h4>{question.answerLabel}</h4><pre>{question.answer}</pre>
            <h4>核心错因与检查点</h4><ul>{question.checks.map((check, i) => <li key={i}>{check}</li>)}</ul>
            <h4>{question.referenceLabel}</h4><pre>{question.reference}</pre>
            {!!question.rubric.length && <><h4>采分点</h4><ul>{question.rubric.map((point,i)=><li key={i}>{point.label}（{point.points} 分）</li>)}</ul></>}
            <h4>解析</h4><p>{question.explanation}</p>
          </section>)}
        </section>)}
      </article>
    </Modal>
  </>;
}
