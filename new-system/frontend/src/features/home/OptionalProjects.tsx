import { ArrowRight, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useWebsiteResume } from '../projects/useWebsiteProgress';

export function OptionalProjects() {
  const position = useWebsiteResume();

  return (
    <section className="home-explore" aria-labelledby="home-explore-title">
      <header className="home-explore-header">
        <div>
          <h2 id="home-explore-title">课外探索 · 从零做网站</h2>
          <p>先点一遍待办网站，看看网页、Java 和数据库怎么配合，再沿五站做出自己的第一个网站。</p>
        </div>
      </header>
      <div className="learning-home-actions">
        <Link className="btn button primary" to="/path">
          <Compass size={16} aria-hidden="true" /> 从零做网站
        </Link>
        {position && (
          <Link className="btn button secondary" to={position.href}>
            继续搭建我的网站 <ArrowRight size={16} aria-hidden="true" />
          </Link>
        )}
        <Link className="btn button secondary" to="/projects">浏览项目库</Link>
      </div>
    </section>
  );
}
