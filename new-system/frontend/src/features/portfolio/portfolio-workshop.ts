import type {Design} from './portfolio-design';

const reservationTables='users(id, username, password_hash) · username 唯一\nreservations(id, user_id, resource_id, quantity, status) · 关联用户和资源，quantity 必须大于 0';

function buildApiSpec(actionVerb:string, cancelVerb:string, resource:string){
 return `GET /api/health：确认应用启动。\nPOST /api/auth/login：登录并取得 token。\nGET /api/resources：读取当前可用${resource}。\nPOST /api/reservations：提交 resourceId、quantity 完成${actionVerb}，成功返回 201。\nGET /api/reservations：查看自己的${actionVerb}记录。\nDELETE /api/reservations/{id}：${cancelVerb}并释放库存，成功返回 204。`;
}

export const portfolioTemplates=[
 {
  id:'equipment',title:'摄影 / 社团器材借用站',label:'推荐', features:'器材借出、归还与库存防超借',
  tables:'器材 resources · 借用 reservations · 用户 users', resource:'器材', record:'借用单',
  actionVerb:'借用', cancelVerb:'归还', stockNoun:'可借余量', batchLabel:'批量借用',
  unitExample:'最后一台相机', batchFailExample:'批量借用中第二项库存不足',
  scope:'社团成员登录后看器材余量，借出指定数量并查看自己的借用单。归还释放库存。第一版不做押金、续借和维修。', fields:'resources(id, title, available) · title 是器材名称，available 是可借件数',
  failure:'两个人抢最后一台相机时，用带库存条件的 UPDATE。扣库存与写借用单放进同一个事务。只有借用单首次从有效变为已归还才能恢复库存。',
 },
 {
  id:'rooms',title:'自习室 / 会议室预约站',label:'时段与名额',features:'时段预约、名额校验与取消释放',
  tables:'时段 resources · 预约 reservations · 用户 users',resource:'时段',record:'预约单',
  actionVerb:'预约', cancelVerb:'取消预约', stockNoun:'剩余名额', batchLabel:'批量预约',
  unitExample:'最后一个时段名额', batchFailExample:'批量预约中第二项名额不足',
  scope:'学生登录后选择房间与时段，预订可用名额，取消后释放名额。第一版不做跨时段预约和自动改期。',
  fields:'resources(id, title, available, room_name, starts_at, ends_at) · 房间与起止时间组成唯一时段，available 是剩余名额',
  failure:'同一时段的扣减与预约单写入在同一事务。余量不足返回 409；取消时先确认归属，仅首次取消释放名额。',
 },
 {
  id:'events',title:'校园活动报名与名额管理',label:'状态与候补',features:'报名、取消与名额回退，候补可扩展',
  tables:'活动 resources · 报名 reservations · 用户 users',resource:'活动',record:'报名记录',
  actionVerb:'报名', cancelVerb:'取消报名', stockNoun:'剩余名额', batchLabel:'批量报名',
  unitExample:'最后一个活动名额', batchFailExample:'批量报名中第二项名额不足',
  scope:'学生登录后查看各活动余量、报名、取消。第一版库存不足返回 409；核心检查通过后可加候补名单，保留原 API 行为。',
  fields:'resources(id, title, available, starts_at) · title 是活动名，available 是剩余名额；候补扩展可用 waitlist 表单独记录排队顺序',
  failure:'把带余量条件的扣减与报名写入放在事务里。只在报名状态第一次变为取消时恢复名额。候补升级时重新校验余量，避免重复占位。',
 },
] as const;

export type PortfolioTemplate=typeof portfolioTemplates[number];
export function findTemplate(id?:string|null,theme?:string):PortfolioTemplate {
 return portfolioTemplates.find(item=>item.id===id||item.title===theme)??portfolioTemplates[0];
}

export function templateDesign(template:PortfolioTemplate):Design{
 return {scope:template.scope,tables:template.fields+'\n'+reservationTables,api:buildApiSpec(template.actionVerb,template.cancelVerb,template.resource),failure:template.failure,legacy:''};
}

export type WorkshopInstruction={title:string;file:string;instruction:string;expected:string;pitfall:string};
export function skeletonInstructions(template:PortfolioTemplate):WorkshopInstruction[]{
 return [
  {title:'启动最小工程',file:'pom.xml / Application.java / HealthController.java',instruction:'沿用起步工程的 dev.codesomething.lab 包。在 @RestController 中用 @GetMapping 注册 GET /api/health。用 Java 21 启动应用。',expected:'打开 /api/health 返回 200 和 {"status":"ok"}。',pitfall:'控制器放在启动类的包或子包中，先确认 Spring 能扫描到。'},
  {title:`建表并放入两条初始${template.resource}`,file:'src/main/resources/schema.sql / application.properties',instruction:`给${template.resource}定主键和非负余量约束。在单独的 MySQL 库准备编号 1、2，初始${template.stockNoun} 3、2。使用 SPRING_DATASOURCE_URL、USERNAME、PASSWORD 传入配置。`,expected:`初次启动查得到两条${template.resource}。重启前后行数一致，${template.stockNoun}保持原值。`,pitfall:`初始化只补缺失记录。不要每次启动都覆盖${template.stockNoun}。`},
  {title:`登录后读取${template.resource}列表`,file:'AuthController.java / SessionService.java / ResourceController.java / ResourceRepository.java',instruction:`实现登录，给会话生成随机令牌。受保护的 GET /api/resources 校验 Authorization: Bearer，再用 JdbcTemplate 查询 id、title、available。`,expected:`缺少令牌返回 401；登录后返回两条${template.resource}及${template.stockNoun}。`,pitfall:'令牌由服务端映射到已登录用户，不能把请求传来的用户名当成身份。'},
 ];
}

export function coreInstructions(template:PortfolioTemplate):WorkshopInstruction[]{
 return [
  {title:`把数量和${template.resource}校验放在写入之前`,file:'ReservationController.java / ReservationService.java / ApiErrors.java',instruction:`实现 POST /api/reservations 完成${template.actionVerb}。数量是正整数，未知${template.resource}是 404。用 @RestControllerAdvice 返回带 message 的错误 JSON。`,expected:'合法输入进入扣减；空值、零和小数返回 400。',pitfall:'验证 JSON 的真实类型，避免小数或字符串被转换成整数。'},
  {title:`原子扣减并写入${template.record}`,file:'ReservationService.java / ResourceRepository.java / ReservationRepository.java',instruction:`在 @Transactional 服务方法中用 WHERE id = ? AND available >= ? 做条件扣减。检查受影响行数，再写${template.record}；写入失败时让事务整体回滚。`,expected:`两人同时抢${template.unitExample}时，一个得到 201，另一个得到 409；${template.stockNoun}不会成为负数。`,pitfall:`单独 SELECT ${template.stockNoun}再 UPDATE 存在竞争，需要条件 UPDATE 或同一事务内的行锁。`},
  {title:`本人查询、${template.cancelVerb}与恢复${template.stockNoun}`,file:'ReservationController.java / ReservationService.java / ReservationRepository.java',instruction:`查询按会话用户过滤。${template.cancelVerb}先辨认归属，在事务里仅首次从 active 改成 cancelled 时恢复${template.stockNoun}，重复${template.cancelVerb}直接返回 204。`,expected:`不同用户互不见${template.record}；本人重复${template.cancelVerb}两次只释放一次，他人操作返回 403。`,pitfall:'仅凭 URL 里的记录编号不能证明当前用户有权限。'},
  {title:'补网页入口和回归检查',file:'src/main/resources/static/index.html / src/test/java/... / RUN.md',instruction:`先按第 4 步接好同源网页。用 JUnit 覆盖登录、${template.actionVerb}扣减和重复${template.cancelVerb}，写下使用的数据库环境、启动、测试和部署命令。`,expected:'本机能访问 /，能演示完整流程，再运行核心检查。',pitfall:'平台会检查同源网页入口和重启后的数据，因此核心检查前先加网页，并保留独立测试环境。'},
 ];
}

export function explanationPromptsFor(template:PortfolioTemplate){
 return [
  ['flow','接口与数据流',`从点击「${template.actionVerb}」开始，按网页、控制器、服务、数据库和响应顺序讲一遍。`],
  ['failure','并发、失败与回滚',`用两个人抢${template.unitExample}和${template.batchFailExample}举例，说明最终${template.stockNoun}与${template.record}。`],
  ['tradeoff','表关系、约束与技术取舍',`解释${template.resource}与${template.record}的关联字段、状态含义，以及为什么选择这种扣减方式。`],
  ['deployment','测试、部署与帮助来源','给出可复现的启动与测试命令，说明参考了哪些提示以及自己验证了什么。'],
 ] as const;
}

export const explanationPrompts=explanationPromptsFor(portfolioTemplates[1]);
