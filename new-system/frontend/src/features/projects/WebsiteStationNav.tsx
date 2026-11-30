import {Link} from 'react-router-dom';
import '../../styles/website-path.css';

export function WebsiteStationNav({station}:{station:1|2|3|4}) {
 return <nav className="website-station-nav" aria-label="从零做网站站点">
  <span aria-current="location">{['第 2 步 · Java 请求','第 3 步 · MySQL','模块 A · Spring Boot','项目 A · 分段拼装'][station-1]}</span>
  <Link to="/path">← 返回从零做网站</Link>
  <Link to="/projects">返回项目库</Link>
 </nav>;
}
