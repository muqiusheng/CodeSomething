import {Link,useParams} from 'react-router-dom';
import {academyPath,lessons} from './catalog';
import {lessonAvailable} from './engine';
import {Status,UnlockActions} from './AcademyOverview';
import {useAcademy} from './useAcademy';
import {InteractiveLessonPlayer} from './InteractiveLessonPlayer';
export default function InteractiveLessonPage(){
 const {lessonId}=useParams(),lesson=lessons.find(l=>l.id===lessonId),api=useAcademy();
 return <div className="page ia ia-reader"><Status api={api}/>{!lesson?<><h1>找不到这节互动课</h1><Link to={academyPath}>返回学院</Link></>:api.data&&(
 lessonAvailable(lesson,api.data)?<InteractiveLessonPlayer key={lesson.id} lesson={lesson} api={api}/>:<section className="ia-card"><h1>本节尚未解锁</h1><p>{lesson.title}</p><UnlockActions module={lesson.module} api={api}/></section>)}</div>
}
