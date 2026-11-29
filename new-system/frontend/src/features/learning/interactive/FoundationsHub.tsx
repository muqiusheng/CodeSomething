import { Link } from 'react-router-dom';
import { FocusCard, ModuleMap } from './AcademyOverview';
import { useAcademy } from './useAcademy';

export default function FoundationsHub() {
  const api = useAcademy();
  return (
    <div className="page ia">
      <header className="ia-heading">
        <h1>互动微练</h1>
        <p>想单独练一练请求和任务表，可以在这里继续。</p>
        <Link className="button secondary" to="/path">返回从零做网站</Link>
      </header>
      <FocusCard api={api} />
      <ModuleMap api={api} />
    </div>
  );
}
