export const designPrompts = [
 {key:'scope',title:'谁来用、做什么与不做什么',hint:'写清一条完整使用流程，以及第一版暂时不做的功能。'},
 {key:'tables',title:'核心数据表与字段',hint:'标出主键、外键、状态，以及需要唯一或不能小于零的字段。'},
 {key:'api',title:'需要写的 API 接口清单',hint:'每个接口写明方法、地址、输入、成功结果和常见错误。'},
 {key:'failure',title:'并发超卖与失败怎么处理',hint:'两个人抢最后一份时谁成功？写入失败或重复取消时怎么保护库存？'},
] as const;

type Field = typeof designPrompts[number]['key'];
export type Design = Record<Field|'legacy',string>;
export const emptyDesign:Design={scope:'',tables:'',api:'',failure:'',legacy:''};

const headings=[...designPrompts.map(({title})=>'## '+title),'## 旧版设计笔记'];
const keys=[...designPrompts.map(({key})=>key),'legacy'] as const;
const start='<!-- maqibu-design-v1 -->';
const end='<!-- /maqibu-design-v1 -->';
// Escape only lines that could be read as structure. Existing Markdown headings are retained.
const reserved=(line:string)=>headings.includes(line)||line===end||line.startsWith('\\');

export function serializeDesign(design:Design){
 if(!designPrompts.some(({key})=>design[key].trim()))return design.legacy;
 const sections=keys.map((key,index)=>headings[index]+'\n'+design[key].split('\n').map(line=>reserved(line)?'\\'+line:line).join('\n'));
 if(!design.legacy)sections.pop();
 return [start,...sections,end].join('\n');
}

export function parseDesign(markdown:string):Design {
 const lines=markdown.split('\n');
 const legacy={...emptyDesign,legacy:markdown};
 if(lines[0]!==start||lines.at(-1)!==end)return legacy;
 const design={...emptyDesign};
 let heading=-1;
 let content:string[]=[];
 for(const line of lines.slice(1,-1)){
  const next=headings.indexOf(line);
  if(next!==-1){
   if(next!==heading+1)return legacy;
   if(heading>=0)design[keys[heading]]=content.join('\n');
   heading=next;
   content=[];
  }else{
   if(heading<0)return legacy;
   content.push(line.startsWith('\\')&&reserved(line.slice(1))?line.slice(1):line);
  }
 }
 if(heading<3)return legacy;
 design[keys[heading]]=content.join('\n');
 return design;
}
