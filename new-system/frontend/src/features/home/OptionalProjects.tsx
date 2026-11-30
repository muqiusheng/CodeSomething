import { ArrowRight, BookOpen, Compass, Folder, Globe2, Timer, Trophy } from 'lucide-react';
import { NewTabLink } from '../../components/layout/NewTabLink';
import { WebsiteLens } from '../projects/WebsiteLens';
import '../../styles/website-path.css';

const WARMUP_ITEMS = [
  { id: 'http-01-request-lifecycle', title: 'HTTP 请求生命周期', time: '约 5 分钟' },
  { id: 'http-02-json-contract', title: 'JSON 数据契约排查', time: '约 6 分钟' },
  { id: 'sql-01-visual-where', title: '看得见的 SQL 查询', time: '约 7 分钟' },
] as const;

const PATH_OVERVIEW = [
  { step: '01', label: '极简网页与 Java / MySQL 前置' },
  { step: '02', label: '分段拼装个人任务网站' },
  { step: '03', label: '多人协作、Tlias 与独立作品 C' },
] as const;

export function OptionalProjects() {
  return (
    <section className="home-explore" aria-labelledby="home-explore-title">
      <header className="home-explore-header">
        <div className="home-explore-title-group">
          <div className="home-explore-title-row">
            <span className="home-explore-label">课外拓展</span>
            <h2 id="home-explore-title">课外探索 · 互动体验</h2>
          </div>
          <p>课余从零搭建完整网站：先在下方直接点选体验全链路，再用 2 分钟热身练手。</p>
        </div>
        <NewTabLink className="button primary home-explore-entry" to="/path">
          <Compass size={16} aria-hidden="true" />
          进入课外探索空间
        </NewTabLink>
      </header>

      <div className="home-explore-lens-panel" aria-label="网站透视镜互动演示">
        <div className="home-explore-panel-head">
          <h3>
            <Globe2 size={17} aria-hidden="true" />
            30 秒看懂网站怎么跑
          </h3>
          <p>直接在左侧添加或勾选任务，实时观察浏览器 → Java → 数据库的变化</p>
        </div>
        <WebsiteLens compact />
      </div>

      <div className="home-explore-lower">
        <article className="home-explore-card">
          <div className="home-explore-card-head">
            <h3>
              <Timer size={17} aria-hidden="true" />
              互动微练 · 2 分钟热身
            </h3>
            <NewTabLink className="home-explore-more" to="/learn/foundations">
              查看全部互动微练
              <ArrowRight size={14} aria-hidden="true" />
            </NewTabLink>
          </div>
          <p>先用轻互动直观感受请求流、JSON 与 SQL 语句执行顺序，再打开工程写代码。</p>
          <ul className="home-explore-warmup-list">
            {WARMUP_ITEMS.map((item) => (
              <li key={item.id}>
                <NewTabLink className="home-explore-warmup-item" to={`/learn/foundations/lesson/${item.id}`}>
                  <span>{item.title}</span>
                  <small>{item.time}</small>
                </NewTabLink>
              </li>
            ))}
          </ul>
        </article>

        <article className="home-explore-card">
          <div className="home-explore-card-head">
            <h3>
              <Compass size={17} aria-hidden="true" />
              从零做网站 · 3 阶段路线
            </h3>
          </div>
          <p>沿同一份工程从网页壳子一路做到多表后台与独立作品，每一步都有现成引导。</p>
          <ol className="home-explore-route-list">
            {PATH_OVERVIEW.map((stage) => (
              <li key={stage.step}>
                <span className="home-explore-step-num" aria-hidden="true">{stage.step}</span>
                <span>{stage.label}</span>
              </li>
            ))}
          </ol>
          <div className="home-explore-pills">
            <NewTabLink className="home-explore-pill" to="/path">
              <Compass size={14} aria-hidden="true" />
              从零做网站
            </NewTabLink>
            <NewTabLink className="home-explore-pill" to="/projects">
              <Folder size={14} aria-hidden="true" />
              项目库
            </NewTabLink>
            <NewTabLink className="home-explore-pill" to="/portfolio">
              <Trophy size={14} aria-hidden="true" />
              独立作品
            </NewTabLink>
          </div>
        </article>
      </div>
    </section>
  );
}
