import {useEffect,useRef,useState} from 'react';
import {ArrowRight} from 'lucide-react';
import {Link,useLocation} from 'react-router-dom';

const recipes=[
  {id:'tasks',label:'待办清单',fields:['id','title','completed'],fieldLabels:'编号、标题、是否完成',actions:'添加任务、改标题、标记完成、删除任务'},
  {id:'posts',label:'个人博客',fields:['id','title','content','published'],fieldLabels:'编号、标题、正文、是否发布',actions:'写文章、编辑正文、发布或撤回、删除文章'},
  {id:'books',label:'图书借阅',fields:['id','title','author','borrowed'],fieldLabels:'编号、书名、作者、是否已借出',actions:'添加图书、标记借出、归还、删除图书'},
  {id:'messages',label:'留言板',fields:['id','author','content'],fieldLabels:'编号、昵称、留言正文',actions:'读留言、发布、改正文、删除留言'},
  {id:'bookmarks',label:'书签夹',fields:['id','title','saved'],fieldLabels:'编号、书签标题、是否收藏',actions:'看书签、添加、收藏、改名或删除'},
  {id:'expenses',label:'极简记账本',fields:['id','title','amount','category'],fieldLabels:'编号、支出名称、金额、分类',actions:'记一笔、改金额或分类、删除记录'},
] as const;

export function WebsiteRecipes({finished,hideHeading=false}:{finished:boolean;hideHeading?:boolean}){
 const [selected,setSelected]=useState<typeof recipes[number]['id']>('tasks');
 const recipe=recipes.find(item=>item.id===selected)??recipes[0];
 const {hash}=useLocation();
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{
  if(hash!=='#website-recipes')return;
  const title=heading.current;
  const disclosure=title?.closest('details');
  if(disclosure)disclosure.open=true;
  const frame=requestAnimationFrame(()=>{
   title?.focus({preventScroll:true});
   title?.scrollIntoView({block:'start',behavior:'instant'});
  });
  return ()=>cancelAnimationFrame(frame);
 },[hash]);

 const resource='/api/'+recipe.id;
 return <section className="website-recipes" id="website-recipes" aria-labelledby="website-recipes-title">
  <h3 id="website-recipes-title" ref={heading} tabIndex={-1} className={hideHeading?'sr-only':undefined}>换张表就是另一个网站</h3>
  <fieldset className="website-recipe-options">
   <legend className="sr-only">选择网站题材</legend>
   {recipes.map(item=><label key={item.id}>
    <input className="sr-only" type="radio" name="website-recipe" value={item.id}
     checked={recipe.id===item.id} onChange={()=>setSelected(item.id)}/>
    <span>{item.label}{item.id==='tasks'&&finished&&<small>已学会</small>}</span>
   </label>)}
  </fieldset>
  <div className="website-recipe-columns" role="group" aria-label={recipe.label+'建站配方'}>
   <section>
    <h4>数据表长什么样</h4>
    <code translate="no">{recipe.id}({recipe.fields.join(', ')})</code>
    <p>{recipe.fieldLabels}</p>
   </section>
   <section>
    <h4>网站接口怎么定</h4>
    <ul aria-label="接口示例">
     <li><code translate="no"><strong>GET</strong> {resource}</code><span>列表</span></li>
     <li><code translate="no"><strong>POST</strong> {resource}</code><span>新增</span></li>
     <li><code translate="no"><strong>PUT</strong> {resource}/{'{id}'}</code><span>修改</span></li>
     <li><code translate="no"><strong>DELETE</strong> {resource}/{'{id}'}</code><span>删除</span></li>
    </ul>
   </section>
   <section>
    <h4>网页上长出什么按钮</h4>
    <p>{recipe.actions}</p>
   </section>
  </div>
  <ol className="website-recipe-steps">
   <li>在自己的数据库加一张表，先放一条样例，用 GET 读到网页列表。</li>
   <li>沿用待办页的输入框和提交按钮，把字段改成新题材所需的字段。提交后重启服务再读一次。</li>
   <li>给原列表补改删和错误提示，最后检查原待办接口仍然工作。</li>
  </ol>
  <div className="website-recipe-footer">
   <p>做完待办网站，你就练过了独立建站的大部分套路。换表、字段和按钮，查、增、改、删的写法还能接着用。</p>
   <Link className="button secondary" to="/portfolio">开始独立作品 C <ArrowRight size={16} aria-hidden="true"/></Link>
  </div>
 </section>;
}
