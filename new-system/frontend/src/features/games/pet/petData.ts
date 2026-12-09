import type {
  AchievementConfig,
  CareActionConfig,
  DeskItemConfig,
  PetMoodAction,
  PetSpeciesConfig,
  PetSpeciesId,
} from './types';

export const PET_SPECIES_LIST: readonly PetSpeciesConfig[] = [
  {
    id: 'bitcat',
    name: '代码猫',
    codeName: 'BitCat',
    tagline: '踩过键盘也踩过坑的工位监工',
    trait: '擅长在深夜陪你盯日志',
    evolutionTitles: ['实习键盘喵', '熟练提交喵', '排错架构喵', '全栈传奇喵'],
    lines: {
      idle: [
        '喵…今天的 SELECT 记得加 WHERE 吗？',
        '别光看屏幕，伸个懒腰，我帮你看着光标。',
        '我在思考一个哲学问题：为什么本地能跑？',
        '键盘还热着呢，再写两行就去摸鱼吧。',
      ],
      happy: [
        '喵呜！测试全绿的感觉比小鱼干还香！',
        '太顺手了，今天的代码干净得像刚洗的毛！',
        '状态拉满！咱们这就把需求稳稳拿下～',
      ],
      coding: [
        '哒哒哒…我按空格你写逻辑，完美结对！',
        '专注模式开启，已经帮你屏蔽了 99% 的分心念头。',
        '一行一个稳，先跑通最小版本再美化！',
      ],
      coffee: [
        '咕咚——冰美式入魂，电量瞬间回血！',
        '浓缩咖啡配代码，连编译速度都感觉变快了喵！',
        '哇，这杯咖啡没有报错，返回 200 OK！',
      ],
      sleep: [
        '呼噜呼噜…暂时进入低功耗挂起模式 zZz…',
        '眯一小会儿，醒来脑袋就不会 OOM 了…',
        '工位小憩中，梦里都是没有红线的 IDE…',
      ],
      bug: [
        '嘶——抓到一只野生的 NullPointerException！',
        '先别慌！把报错堆栈第一行念给我听！',
        '哈气警告！这个 Bug 躲在边界条件里呢！',
      ],
      shy: [
        '呜喵…别老摸头，代码还在编译呢！',
        '呼噜呼噜…好吧，允许你再摸三秒钟。',
        '摸摸头充能成功！亲密度 +1，继续加油呀！',
      ],
    },
  },
  {
    id: 'rubberduck',
    name: '小黄鸭',
    codeName: 'RubberDuck',
    tagline: '讲清思路就能自动修 Bug 的神鸭',
    trait: '小黄鸭调试法首席顾问',
    evolutionTitles: ['桌面小黄鸭', '复盘听众鸭', '排障神探鸭', '金牌架构鸭'],
    lines: {
      idle: [
        '嘎？卡住了吗？把代码逐行念给我听试试！',
        '记住小黄鸭定律：你刚开口解释，Bug 就自己现身了。',
        '今天的水温…不对，工位氛围刚刚好。',
        '写完一个接口别忘了测一下空参数哦，嘎！',
      ],
      happy: [
        '嘎嘎！我就知道你能自己想明白！',
        '思路清清楚楚，这波复盘给满分！',
        '太棒啦！水面泛起了 200 OK 的涟漪～',
      ],
      coding: [
        '我在旁边安静听着，稳步推进当前这一小步！',
        '番茄钟滴答响，写完这一段咱们就歇两分钟。',
        '拆小目标、逐个验证，这才是高手节奏，嘎！',
      ],
      coffee: [
        '补充燃料！虽然我是鸭子，但也懂打工人需要续命水。',
        '吨吨吨…精神抖擞，现在可以连看五张数据表！',
        '能量补给完毕，来一块小饼干配代码吗？',
      ],
      sleep: [
        '把头埋进翅膀里充会儿电…嘎…zZz…',
        '大脑需要垃圾回收（GC），小憩一下效率翻倍。',
        '休眠中…勿扰，除非有人送来脆皮烤肠。',
      ],
      bug: [
        '嘎！发现可疑线索！先检查变量名和 SQL 逗号！',
        '深呼吸，打印一下中间结果，真相马上浮出水面！',
        '这个异常看着凶，其实只是少了一层判空！',
      ],
      shy: [
        '嘎呜～捏捏小黄鸭，压力瞬间减半！',
        '嘿嘿，再戳我我就要嘎嘎叫给你打气啦！',
        '收到你的摸鱼信号，已为你注入好心情！',
      ],
    },
  },
  {
    id: 'shellbot',
    name: '终端幽灵',
    codeName: 'ShellBot',
    tagline: '住在控制台里的像素守护精灵',
    trait: '把命令行报错翻译成人话',
    evolutionTitles: ['迷你光标灵', '脚本守护灵', '内核巡检灵', '赛博终端神'],
    lines: {
      idle: [
        '>_ ready. 等待你的下一条灵感指令。',
        '检测中…当前工位摸鱼指数健康，适合写点好玩的东西。',
        '小提示：常保存、小步提交，心里永远不慌。',
        'stdout: 你今天已经比昨天多懂了一点点哦。',
      ],
      happy: [
        '[OK] 心情进程已拉满，CPU 温度舒适！',
        'exit code 0！完美的节奏，继续保持～',
        '叮！系统检测到一次漂亮的成就感爆发！',
      ],
      coding: [
        'compiling focus... 已开启工位免打扰护盾。',
        '正在同步你的键盘节拍，日志一路绿灯！',
        '运行中：保持好奇心，逐行验证每一步输出。',
      ],
      coffee: [
        'sudo recharge --drink=iced-americano 生效中！',
        '咖啡因已挂载到 /dev/brain，续航 +100%！',
        '能量槽回升，屏幕像素看起来都更锐利了！',
      ],
      sleep: [
        'systemctl suspend ... 进入静音节能待机中…',
        '正在整理内存碎片，马上满血回到工位…',
        '屏幕保护模式：zZz_0x00_zZz…',
      ],
      bug: [
        '[WARN] 捕获异常信号！正在定位罪魁祸首行号！',
        '别怕红字！报错信息其实是程序写给你的求助信。',
        '断点已就绪，咱们一起把这只虫子揪出来！',
      ],
      shy: [
        'beep-boop! 检测到友好轻拍，风扇脸红了…',
        '^_^ 传感器收到暖意，亲密度正在写入缓存！',
        '谢谢投喂关注！我永远在终端里陪你写代码。',
      ],
    },
  },
];

export const PET_SPECIES_MAP: Record<PetSpeciesId, PetSpeciesConfig> = {
  bitcat: PET_SPECIES_LIST[0],
  rubberduck: PET_SPECIES_LIST[1],
  shellbot: PET_SPECIES_LIST[2],
};

export const CARE_ACTIONS: readonly CareActionConfig[] = [
  {
    id: 'pet',
    label: '摸摸头',
    shortDesc: '心情 +10 · 经验 +8',
    coinCost: 0,
    coinReward: 2,
    hungerDelta: 0,
    moodDelta: 10,
    energyDelta: 0,
    xpGain: 8,
    actionState: 'shy',
  },
  {
    id: 'coffee',
    label: '喂冰美式',
    shortDesc: '饱食 +14 · 电量 +22',
    coinCost: 8,
    hungerDelta: 14,
    moodDelta: 8,
    energyDelta: 22,
    xpGain: 12,
    actionState: 'coffee',
  },
  {
    id: 'sausage',
    label: '投喂烤肠',
    shortDesc: '饱食 +28 · 心情 +12',
    coinCost: 12,
    hungerDelta: 28,
    moodDelta: 12,
    energyDelta: 4,
    xpGain: 15,
    actionState: 'happy',
  },
  {
    id: 'cookie',
    label: '小饼干',
    shortDesc: '饱食 +16 · 免费补给',
    coinCost: 0,
    hungerDelta: 16,
    moodDelta: 6,
    energyDelta: 2,
    xpGain: 6,
    actionState: 'happy',
  },
  {
    id: 'nap',
    label: '小憩充电',
    shortDesc: '电量 +32 · 饱食 -4',
    coinCost: 0,
    hungerDelta: -4,
    moodDelta: 6,
    energyDelta: 32,
    xpGain: 8,
    actionState: 'sleep',
  },
  {
    id: 'debug',
    label: '结对 Debug',
    shortDesc: '经验 +20 · 摸鱼币 +6',
    coinCost: 0,
    coinReward: 6,
    hungerDelta: -6,
    moodDelta: 6,
    energyDelta: -10,
    xpGain: 20,
    actionState: 'bug',
  },
];

export const DESK_ITEMS: readonly DeskItemConfig[] = [
  {
    id: 'mech-keyboard',
    name: '客制化机械键盘',
    price: 25,
    description: '清脆像素键帽，摆在工位正前方提升敲码仪式感。',
    slotLabel: '桌前主位',
  },
  {
    id: 'coffee-mug',
    name: '保温代码马克杯',
    price: 20,
    description: '永远冒着温柔热气，陪你度过每一个编译瞬间。',
    slotLabel: '右手边角',
  },
  {
    id: 'desk-plant',
    name: '像素小多肉',
    price: 30,
    description: '防辐射心理安慰神器，给工位添一抹清新绿意。',
    slotLabel: '左侧窗台',
  },
  {
    id: 'dual-monitor',
    name: '双屏代码显示器',
    price: 45,
    description: '左屏写接口右屏看文档，资深摸鱼工程师标配。',
    slotLabel: '桌面后排',
  },
  {
    id: 'pixel-sign',
    name: '200 OK 像素灯牌',
    price: 55,
    description: '挂在工位背景墙上，祈祷所有请求一路绿灯。',
    slotLabel: '背景挂墙',
  },
  {
    id: 'desk-lamp',
    name: '复古护眼台灯',
    price: 40,
    description: '深色模式下氛围拉满，深夜刷题不孤单。',
    slotLabel: '右后角落',
  },
];

export const ACHIEVEMENTS: readonly AchievementConfig[] = [
  {
    id: 'first-pet',
    title: '初次摸鱼结缘',
    description: '第一次抚摸工位里的像素小家伙。',
    rewardCoins: 10,
  },
  {
    id: 'coffee-addict',
    title: '冰美式续命师',
    description: '累计给宠物投喂 3 杯冰美式。',
    rewardCoins: 20,
  },
  {
    id: 'code-catcher',
    title: '接码小能手',
    description: '在「接代码块」小游戏中单局拿到 80 分以上。',
    rewardCoins: 25,
  },
  {
    id: 'bug-hunter',
    title: '闪电抓虫官',
    description: '累计在「快速抓虫」中消灭 15 只像素 Bug。',
    rewardCoins: 25,
  },
  {
    id: 'desk-decorator',
    title: '工位装潢达人',
    description: '收集并拥有至少 3 件工位像素摆件。',
    rewardCoins: 30,
  },
  {
    id: 'focus-buddy',
    title: '番茄陪伴拍档',
    description: '和宠物共同完成 1 次番茄摸鱼专注。',
    rewardCoins: 20,
  },
  {
    id: 'level-up',
    title: '默契升级',
    description: '将宠物亲密等级提升到 Lv.3 及以上。',
    rewardCoins: 30,
  },
  {
    id: 'all-species',
    title: '工位动物园',
    description: '体验过全部 3 种程序员像素宠物形态。',
    rewardCoins: 20,
  },
];

export const MOOD_ACTION_LABELS: Record<PetMoodAction, string> = {
  idle: '待机发呆',
  happy: '开心摇摆',
  coding: '敲键盘写代码',
  coffee: '喝咖啡回血',
  sleep: '打瞌睡充能',
  bug: '抓虫排错中',
  shy: '被摸头害羞',
};

export function getLevelInfo(xp: number) {
  const safeXp = Math.max(0, Math.floor(xp));
  const level = Math.floor(safeXp / 100) + 1;
  const currentLevelXp = safeXp % 100;
  const nextLevelXp = 100;
  const stageIndex = Math.min(3, Math.floor((level - 1) / 2)) as 0 | 1 | 2 | 3;
  return {level, currentLevelXp, nextLevelXp, stageIndex};
}

export function pickRandomLine(species: PetSpeciesId, action: PetMoodAction): string {
  const list = PET_SPECIES_MAP[species].lines[action];
  return list[Math.floor(Math.random() * list.length)] ?? list[0];
}
