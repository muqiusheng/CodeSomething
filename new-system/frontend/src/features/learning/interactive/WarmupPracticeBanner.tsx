import {Link} from 'react-router-dom';
import {ArrowRight,Sparkles} from 'lucide-react';
import {lessonPath} from './catalog';

export type WarmupLessonId =
  | 'http-01-request-lifecycle'
  | 'http-02-json-contract'
  | 'http-03-java-to-endpoint'
  | 'sql-01-visual-where';

const WARMUP_META: Record<WarmupLessonId, {title: string; hint: string; minutes: number}> = {
  'http-01-request-lifecycle': {
    title: '5 分钟看懂浏览器请求如何到达 Java',
    hint: '点 3 个请求按钮观察路由分支、HTTP 报文和状态码，再回到工程写代码。',
    minutes: 5,
  },
  'http-02-json-contract': {
    title: '用 JSON 表达任务数据',
    hint: '交互排查引号与布尔值陷阱，确认前端任务卡为什么会把 "false" 当已完成。',
    minutes: 6,
  },
  'http-03-java-to-endpoint': {
    title: '把 Java 基础变成真正能跑的任务接口',
    hint: '排序组装 HTTP 响应写出顺序，练手 String.equals 与状态码变量。',
    minutes: 7,
  },
  'sql-01-visual-where': {
    title: '看得见的 SQL：精准捞出未完成任务',
    hint: '在任务表上实时切换 WHERE、ORDER BY 与 LIMIT，再修一次漏写 WHERE 的更新。',
    minutes: 7,
  },
};

export function WarmupPracticeBanner({
  lessonId,
  label = '2 分钟热身小练',
}: {
  lessonId: WarmupLessonId;
  label?: string;
}) {
  const item = WARMUP_META[lessonId];
  return (
    <aside className="warmup-practice-banner" aria-label={label}>
      <div className="warmup-practice-copy">
        <span className="warmup-practice-tag">
          <Sparkles size={13} aria-hidden="true" />
          {label} · 约 {item.minutes} 分钟
        </span>
        <strong>{item.title}</strong>
        <p>{item.hint}</p>
      </div>
      <Link className="button secondary warmup-practice-link" to={lessonPath(lessonId)}>
        开始热身
        <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </aside>
  );
}
