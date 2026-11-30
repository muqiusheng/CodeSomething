export type SchoolTourKind='home'|'workbench';
export type ExploreTourKind='explore-home'|'explore-workbench';
export type TourKind=SchoolTourKind|ExploreTourKind;
type Step={target:string;title:string;description:string};
export const tours={
  home:{version:1,field:'homeTourVersion',steps:[
    {target:'home-hero',title:'从上次的实验继续',description:'首页会优先显示尚未完成的必做实验。点击主卡就能继续。'},
    {target:'home-trail',title:'查看七次实验进度',description:'进度条显示每个实验的必做完成度，点击任意实验可直接打开。'},
    {target:'home-interactions',title:'先试跑，再去复习',description:'在 SQL 沙盒切换查询并查看结果。旁边的复习雷达可打开实验错题与模拟卷。'},
    {target:'home-tools',title:'常用工具就在顶栏',description:'从导航打开「我的收藏」，按 Ctrl + K 快速前往页面。配色按钮可切换九套主题和明暗模式。'},
  ]},
  workbench:{version:1,field:'workbenchTourVersion',steps:[
    {target:'workbench-prompt',title:'先读题，再看表结构',description:'左侧题号目录可展开或收起。点开题干中的数据表，可查看表结构和样例。'},
    {target:'workbench-editor',title:'运行 SQL 并查看判分',description:'按 Ctrl + Enter 运行并判分。结果区可以放大，练题时也可展开参考答案和解析。'},
    {target:'workbench-bookmark',title:'把好题收进收藏',description:'点题目旁的收藏按钮。换设备登录后，可从「我的收藏」回到原题。'},
  ]},
  'explore-home':{version:1,steps:[
    {target:'explore-stages',title:'沿三个阶段做出第一个网站',description:'先搭网页，再接上 Java 和数据库，最后可以挑战进阶项目或自己的作品。'},
    {target:'explore-navigation',title:'从专属导航切换课外内容',description:'从零做网站、项目库、独立作品和互动微练都在课外探索导航。返回课内学习可回到实验首页。'},
    {target:'explore-start',title:'从当前一步开始',description:'这里显示接下来要做的事。完成实践后，可回来查看哪些建站能力已经点亮。'},
  ]},
  'explore-workbench':{version:1,steps:[
    {target:'explore-outline',title:'从左侧目录选择小节',description:'目录标出当前步骤。切换小节时可以留在同一标签页继续。'},
    {target:'explore-task',title:'先读本步目标，再动手',description:'任务区会指出修改位置和预期结果。需要帮助时打开参考与验收，遇到卡点可以看踩坑诊所。'},
    {target:'explore-code',title:'在右侧编写和验证',description:'按当前课程提供的选项网页直写或使用本地 IDEA。工程工具中可查看与管理文件。'},
  ]},
} satisfies Record<TourKind,{version:number;field?:'homeTourVersion'|'workbenchTourVersion';steps:Step[]}>;
