import {Link} from 'react-router-dom';
import '../../styles/website-path.css';

export function WebsiteStationNav({station}:{station:1|2|3|4}) {
 return <nav className="website-station-nav" aria-label="从零做网站站点">
  <span>第 {station} 站 · 从零做网站</span>
  <Link to="/path">← 返回从零做网站</Link>
  <Link to="/projects">返回项目库</Link>
 </nav>;
}
