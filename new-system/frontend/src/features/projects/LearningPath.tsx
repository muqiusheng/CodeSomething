import { useState } from 'react';
import { ArrowRight, Check, Circle, Clock3 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '../../components/ui/accordion';
import { modulesForCourse } from '../learning/journey/catalog';
import {taskWebsitePath,useTaskWebsiteChecklist} from '../learning/boot/useTaskWebsiteChecklist';
import { JourneyDirectory } from '../learning/journey/JourneyDirectory';
import { tliasChapters } from '../learning/tlias/tlias-course';
import { WebsiteLens } from './WebsiteLens';
import { useWebsiteProgress } from './useWebsiteProgress';
import { websiteCapabilities, websiteProjects, type WebsiteCourse } from './website-progress';
import '../../styles/website-path.css';

const stations: {
  course: WebsiteCourse;
  title: string;
  result: string;
  reason: string;
  time: string;
  chapters: string;
}[] = [
  {
    course: 'http-json-basics',
    title: '用你会的 Java，点亮第一个网页',
    result: '先在网页里写几行 Java，运行后看到真实响应。再让程序返回任务数据，找不到时说明原因。',
    reason: '先弄懂浏览器怎么跟 Java 说话，之后的网页按钮都用得上。',
    time: '约 3–5 小时',
    chapters: '开发准备 → 浏览器请求 → 响应与 JSON → 运行与追踪 → 修复和迁移',
  },
  {
    course: 'sql-foundations',
    title: '给网站装上「记忆」（接上数据库）',
    result: '任务有了自己的表，可以保存、查找、修改和删除。',
    reason: '把任务放进数据库，Java 重启后还能找回原来的数据。',
    time: '约 3–5 小时',
    chapters: '连接数据库 → 建任务表 → 筛选与写入 → 分页 → 迁移到书签',
  },
  {
    course: 'boot-foundations',
    title: '换上专业引擎，用 Spring Boot 串起网页和数据库',
    result: '在浏览器请求一个编号，Spring Boot 到数据库里找出那条任务。',
    reason: '用现成框架接收请求，把精力放在网站要做的事情上。',
    time: '约 4–6 小时',
    chapters: '启动 Boot → 接收和返回数据 → 整理代码分工 → 接上数据库',
  },
  {
    course: 'task-manager',
    title: '装上真网页，完成你的第一个可用网站',
    result: '走完这站并做完网页联调，你就能在浏览器里玩自己做的待办网站。',
    reason: '把自己的任务接口接到网页上，用输入框和按钮读写真实任务。',
    time: '约 6–10 小时（含网页联调）',
    chapters: '读任务 → 新增 → 修改和删除 → 校验与分页 → 测试和迁移 → 网页联调',
  },
];

const capstone = [
  { id: 'collaboration', title: '项目 B · 协作系统', href: '/projects/collaboration', outcome: '让不同账号登录后，只看到自己有权限的计划和任务。', time: '约 8–12 小时' },
  { id: 'tlias', title: 'Tlias 教务实战', href: '/projects/tlias', outcome: '做一个能管理部门、员工、班级和学员的教务网站。', time: '约 14–20 小时' },
  { id: 'portfolio', title: '独立作品 C', href: '/projects/independent', outcome: '自己选题，把一个想法做成能运行、能演示的作品。', time: '约 10 小时起，随题材调整' },
] as const;

const stationIds = [...stations.map(station => station.course), 'advanced'];

export function LearningPath() {
  const [expanded, setExpanded] = useState<string[]>([]);
  const records = useWebsiteProgress();
  const { courses, failures, position, pending, retry, tlias, works, resume } = records;
  const {selected}=useTaskWebsiteChecklist();
  const capabilities = websiteCapabilities(courses, works.data, position, failures, resume.data?.session?.courseId, selected.size);
  const allExpanded = expanded.length === stationIds.length;
  const resourcesUnavailable = failures.size > 0 || Boolean(resume.error && !resume.data);
  const positionUnavailable = !position && !pending && resourcesUnavailable;

  function toggle(id: string, value: string) {
    setExpanded(previous => value ? [...previous.filter(item => item !== id), id] : previous.filter(item => item !== id));
  }

  function courseStatus(course: WebsiteCourse) {
    const progress = courses[course];
    if (!progress) return failures.has(course) ? '进度暂不可读' : '正在读取进度…';
    if (progress.projectCompleted) return '已通过 ' + progress.totalCodeStages + '/' + progress.totalCodeStages + ' 个正式关卡';
    const active = position?.courseId === course || resume.data?.session?.courseId === course || Boolean(progress.passedPractices?.length);
    return (active || progress.completedCount ? '进行中 · ' : '') + progress.completedCount + '/' + progress.totalCodeStages + ' 个正式关卡';
  }

  function advancedStatus(id: typeof capstone[number]['id']) {
    if (id === 'collaboration') return courseStatus(id);
    if (id === 'tlias') {
      const chapter = tliasChapters.find(chapter => chapter.id === tlias);
      return chapter ? '读到「' + chapter.title + '」 · 本机记录' : '资料自查 · ' + tliasChapters.length + ' 章';
    }
    if (!works.data) return works.error ? '作品记录暂不可读' : '正在读取作品记录…';
    if (!works.data.length) return '还未创建作品';
    return works.data.filter(work => work.state === 'evidence-ready').length + '/' + works.data.length + ' 件作品证据齐备';
  }

  return (
    <div className="page path-page website-path">
      <h1>从零做网站</h1>
      <WebsiteLens />
      <div className="website-start">
        <Link className="button primary" to={position?.href || '/projects/backend-foundations'}>
          {position ? '继续搭建我的网站' : pending || positionUnavailable ? '打开第 1 站' : '从第 1 站开始，点亮我的第一个网页'}
          <ArrowRight size={17} aria-hidden="true" />
        </Link>
        {pending && <small role="status">正在查找续学位置…</small>}
        {positionUnavailable && <small role="status">暂时读不到续学位置，可以先打开第 1 站。</small>}
      </div>

      <section className="website-capabilities" aria-labelledby="website-capabilities-title">
        <h2 id="website-capabilities-title">我的网站现在学会了什么</h2>
        <ul>
          {capabilities.map(({ title, detail, state }) => (
            <li key={title} data-state={state}>
              {state === '已点亮' ? <Check size={17} aria-hidden="true" /> : <Circle size={15} aria-hidden="true" />}
              <div><strong>{title}</strong>{detail && <small>{detail}</small>}</div>
              <span className="website-status">{state}</span>
            </li>
          ))}
        </ul>
        {resourcesUnavailable && <button className="button secondary" type="button" onClick={retry}>重新读取学习记录</button>}
      </section>

      <section className="website-map" aria-labelledby="website-map-title">
        <div className="website-map-heading">
          <h2 id="website-map-title">从零做出我的第一个网站</h2>
          <button className="button secondary" type="button" aria-expanded={allExpanded}
            onClick={() => setExpanded(allExpanded ? [] : stationIds)}>{allExpanded ? '收起全部' : '展开全部'}</button>
        </div>
        <ol className="website-stations">
          {stations.map(({ course, title, result, reason, time, chapters }, index) => {
            const href = '/projects/' + websiteProjects[course].slug;
            return (
              <li key={course} className="website-station" data-milestone={index === 3}>
                <span className="website-station-number" aria-hidden="true">{index + 1}</span>
                <section aria-labelledby={'website-station-' + course}>
                  <h3 id={'website-station-' + course}><span className="sr-only">第 {index + 1} 站，</span>{title}</h3>
                  <p>{result}</p>
                  <p className="website-station-reason">{reason}</p>
                  <div className="website-station-meta"><span><Clock3 size={15} aria-hidden="true" />{time}</span><span>{courseStatus(course)}</span></div>
                  {course === 'sql-foundations' && <p className="website-station-reason">如果你已做过课内数据库实验，可以快速浏览，或<Link to="/projects/boot-foundations">直接进入第 3 站</Link>。</p>}
                  <div className="website-station-actions">
                    <Link className="button secondary" to={href}>进入第 {index + 1} 站 <ArrowRight size={15} aria-hidden="true" /></Link>
                    {course === 'task-manager' && <Link to={taskWebsitePath}>装上真网页</Link>}
                  </div>
                  <Accordion type="single" collapsible value={expanded.includes(course) ? 'chapters' : ''} onValueChange={value => toggle(course, value)}>
                    <AccordionItem value="chapters">
                      <AccordionTrigger>详细章节与逐课练习</AccordionTrigger>
                      <AccordionContent>
                        <p>{chapters}</p>
                        <JourneyDirectory selection={modulesForCourse(course)} from="/path" label={title + '逐课练习'} />
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>
                </section>
              </li>
            );
          })}
          <li className="website-station">
            <span className="website-station-number" aria-hidden="true">5</span>
            <section aria-labelledby="website-station-advanced">
              <h3 id="website-station-advanced"><span className="sr-only">第 5 站，</span>走向完整系统与个人作品</h3>
              <p>做好第一个网站后，可以挑一个方向自由进阶。想练多人系统、做教务网站，或把自己的点子做出来，都可以从这里出发。</p>
              <ul className="website-advanced">
                {capstone.map(option => (
                  <li key={option.id}>
                    <Link to={option.href}>{option.title} <ArrowRight size={15} aria-hidden="true" /></Link>
                    <p>{option.outcome}</p>
                    <small>{option.time} · {advancedStatus(option.id)}</small>
                  </li>
                ))}
              </ul>
              <Accordion type="single" collapsible value={expanded.includes('advanced') ? 'chapters' : ''} onValueChange={value => toggle('advanced', value)}>
                <AccordionItem value="chapters">
                  <AccordionTrigger>进阶章节与逐课练习</AccordionTrigger>
                  <AccordionContent>
                    <JourneyDirectory selection={modulesForCourse('collaboration')} from="/path" label="项目 B 逐课练习" />
                    <details className="website-tlias-chapters">
                      <summary>Tlias 教务实战 · {tliasChapters.length} 章</summary>
                      <ol>{tliasChapters.map(chapter => <li key={chapter.id}><Link to={'/learn/tlias/' + chapter.id}>{chapter.title}</Link></li>)}</ol>
                    </details>
                    <JourneyDirectory selection={modulesForCourse('portfolio')} from="/path" label="独立作品 C 逐课练习" />
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </section>
          </li>
        </ol>
      </section>
      <p className="website-optional"><Link to="/learn/foundations">打开互动微练</Link>，单独练一练请求和任务表。</p>
    </div>
  );
}
