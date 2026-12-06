import type { LabExperimentId } from '../src/data/opticsLabPresets';
import type {
  LearningPathResult,
  ZhihuInsightBundle,
} from '../src/types/aiExplore';

/**
 * 面向物理/光电专业水准的精选知乎思辨与常见误区知识库：
 * - 当配置 ZHIHU_ACCESS_SECRET 时，系统优先实时调用知乎搜索与知乎直答 API，并以本库作为结构兜底；
 * - 当尚未配置密钥或遇到限流时，确保前端所有思辨对照、误区排雷与溯源卡片均可完整流畅演示。
 */
export const CURATED_LAB_INSIGHTS: Record<LabExperimentId, ZhihuInsightBundle> = {
  'newton-prism': {
    topic: '牛顿三棱镜色散与光的本质',
    sourceMode: 'curated-fallback',
    consensus:
      '白光并非单一色光，而是由不同波长的连续电磁波混合而成；火石玻璃等色散介质对短波（紫光）折射率高于长波（红光），因此经棱镜双界面折射后按波长展开。',
    perspectives: [
      {
        stance: '经典电磁光学视角',
        title: '柯西色散公式与受迫振动极化',
        summary:
          '光进入玻璃后驱动介质内束缚电子做受迫振动；紫光频率更接近玻璃在紫外区的固有吸收峰，电偶极子相位滞后更显著，宏观表现为群/相速度降低、折射率增大。',
        tags: ['洛伦兹振子模型', '折射率色散'],
      },
      {
        stance: '光学工程视角',
        title: '色差灾难与消色差双胶合透镜',
        summary:
          '色散在光谱仪中是宝贵工具，但在相机与望远镜中会造成紫边色差；工程上用冕牌玻璃（高阿贝数）与火石玻璃（低阿贝数）胶合，抵消色散而保留聚焦能力。',
        tags: ['阿贝数', '镜头设计'],
      },
      {
        stance: '科学史思辨视角',
        title: '牛顿“决定性实验”如何终结千年染色说',
        summary:
          '当时主流认为棱镜是把纯白光“染脏”了；牛顿用第二块倒置三棱镜将七色光重新合成为纯白光，又滤出单一红光证明二次折射不再变色，奠定了现代实验物理学范式。',
        tags: ['科学方法论', '牛顿光学'],
      },
    ],
    misconceptions: [
      {
        myth: '“雨后彩虹和三棱镜一样，光在介质中色散后红光偏折角度最大。”',
        correction:
          '恰恰相反！紫光波长更短、折射率更大，偏折角始终大于红光；彩虹中“外红内紫”是因为水滴内部经历一次反射后，不同高度水滴把红光以约 42°、紫光以约 40° 射入人眼。',
      },
      {
        myth: '“入射角越小，三棱镜色散展得越宽越好。”',
        correction:
          '入射角过小时，光线抵达棱镜第二斜面时的入射角会超过玻璃-空气全反射临界角，短波紫光会率先被“关”在棱镜内部发生全反射，无法射出成像屏。',
      },
    ],
    references: [
      {
        title: '为什么不同频率的光在同一介质中的折射率不同？微观本质是什么？',
        excerpt: '从麦克斯韦方程组与洛伦兹电偶极子受迫振动出发，推导折射率随频率变化的色散曲线。',
        url: 'https://www.zhihu.com/search?type=content&q=%E4%B8%BA%E4%BB%80%E4%B9%88%E4%B8%8D%E5%90%8C%E9%A2%91%E7%8E%87%E7%9A%84%E5%85%89%E6%8A%98%E5%B0%84%E7%8E%87%E4%B8%8D%E5%90%8C',
        author: '知乎物理话题精选',
        voteCount: 3820,
      },
      {
        title: '牛顿三棱镜实验究竟高明在哪里？为何被称为决定性实验？',
        excerpt: '真正打破亚里士多德传统色彩观的不是第一块棱镜，而是双棱镜合光与单色光二次折射验证。',
        url: 'https://www.zhihu.com/search?type=content&q=%E7%89%9B%E9%A1%BF%E4%B8%89%E6%A3%B1%E9%95%9C%E5%AE%9E%E9%AA%8C+%E5%86%B3%E5%AE%9A%E6%80%A7%E5%AE%9E%E9%AA%8C',
        author: '知乎科学史专栏',
        voteCount: 1940,
      },
    ],
  },

  'double-slit': {
    topic: '杨氏双缝干涉与波粒二象性思辨',
    sourceMode: 'curated-fallback',
    consensus:
      '相干光经双狭缝产生稳定相位差叠加，形成间距 Δx = λL/d 的等距明暗条纹，同时受单缝衍射 sinc² 包络调制；即使将光强压低至“逐个光子发射”，累积后依然呈现干涉条纹。',
    perspectives: [
      {
        stance: '经典波动光学视角',
        title: '惠更斯-菲涅耳原理与相干长度',
        summary:
          '干涉不仅要求同频与恒定相位差，还要求两束光光程差小于光源的相干长度；真实双缝条纹强度并非无穷等高，而是受缝宽决定的单缝衍射包络调制。',
        tags: ['相干性', '衍射包络'],
      },
      {
        stance: '量子力学正统诠释',
        title: '路径信息与干涉条纹的互补原理',
        summary:
          '单光子干涉证明概率幅在空间中相干叠加；一旦在缝旁引入能区分“光子走哪条缝”的标记（哪怕是正交偏振片），两路径态矢量正交，交叉干涉项立刻消失。',
        tags: ['波尔互补原理', '退相干'],
      },
      {
        stance: '光刻与精密测量视角',
        title: '衍射极限如何卡住芯片制程咽喉',
        summary:
          '瑞利判据指出分辨率受限于 λ/NA；从 193nm DUV 浸没式光刻到 13.5nm EUV 极紫外光刻，本质上都是不断压缩波长 λ 以突破波动衍射极限。',
        tags: ['EUV 光刻', '瑞利判据'],
      },
    ],
    misconceptions: [
      {
        myth: '“双缝干涉里人类用眼睛‘看’了一眼，意识导致波函数坍缩。”',
        correction:
          '与人类意识毫无关系！干涉消失的真正原因是“哪条路径（Which-way）”信息与环境或探测器发生了量子纠缠与退相干，哪怕无人查看记录数据，条纹照样消失。',
      },
      {
        myth: '“延迟选择量子擦除实验证明未来可以改写过去。”',
        correction:
          '这是知乎物理区反复辟谣的经典误读！主屏总图像始终是一团无条纹的光斑；所谓“恢复的条纹”只是事后根据闲置光子的符合测量信号，把总数据拆分成两组互补子集筛选出来的。',
      },
    ],
    references: [
      {
        title: '量子擦除实验真的证明“未来可以改变过去”吗？',
        excerpt: '用严格的量子态密度矩阵与符合计数拆解，彻底破除“因果倒置”与“意识决定现实”的科普误区。',
        url: 'https://www.zhihu.com/search?type=content&q=%E9%87%8F%E5%AD%90%E6%93%A6%E9%99%A4%E5%AE%9E%E9%AA%8C+%E6%9C%AA%E6%9D%A5%E6%94%B9%E5%8F%98%E8%BF%87%E5%8E%BB',
        author: '知乎量子力学高赞合集',
        voteCount: 8650,
      },
      {
        title: '杨氏双缝干涉中，单缝衍射包络为什么会出现“缺级”现象？',
        excerpt: '当双缝间距 d 与单缝宽度 a 呈简单整数比时，衍射极小值恰好压制掉对应级次的干涉主极大。',
        url: 'https://www.zhihu.com/search?type=content&q=%E5%8F%8C%E7%BC%9D%E5%B9%B2%E6%B6%89+%E7%BC%BA%E7%BA%A7+%E5%8D%95%E7%BC%9D%E8%A1%8D%E5%B0%84%E5%8C%85%E7%BB%9C',
        author: '知乎光学答主',
        voteCount: 1520,
      },
    ],
  },

  'einstein-photoelectric': {
    topic: '爱因斯坦光电效应与光量子革命',
    sourceMode: 'curated-fallback',
    consensus:
      '光能以能量子 hν 离散传递，单光子能量必须超过金属逸出功 W₀（即波长短于截止波长 λ₀ = hc/W₀）才能瞬间击出光电子；增大光强仅增加单位时间光子数（饱和光电流），不能提升单电子最大初动能。',
    perspectives: [
      {
        stance: '量子跃迁核心机制',
        title: '为什么经典波动论彻底败北',
        summary:
          '按经典电磁波连续累加能量估算，弱紫外光照射锌板需等待数小时电子才能攒够能量逸出，但实验显示光电响应延迟短于纳秒级，且存在截然分明的频率门限。',
        tags: ['光量子假说', '瞬时响应'],
      },
      {
        stance: '半经典理论思辨',
        title: '光电效应本身真的“百分百证明”了光子存在吗？',
        summary:
          '知乎物理前沿讨论常提到：将原子量子化而保留经典电磁场（半经典费米黄金定则）也能导出类似阈值关系；真正一锤定音证明光场必须量子化的是康普顿散射与光子反聚束实验。',
        tags: ['半经典理论', '量子光学前沿'],
      },
      {
        stance: '现代光电工程视角',
        title: '从光电倍增管到手机 CMOS 图像传感器',
        summary:
          '内光电效应驱动了现代数字成像、太阳能光伏与单光子雪崩二极管（SPAD），让人类能探测到来自宇宙深处甚至激光雷达回波中的单个光子。',
        tags: ['CMOS', '光伏效应'],
      },
    ],
    misconceptions: [
      {
        myth: '“只要把红光激光笔功率开到足够大，就一定能把普通金属表面的电子打出来。”',
        correction:
          '在线性单光子光电效应区，无论红光多亮，单光子能量（~1.9 eV）低于钠/锌/铂逸出功时仍零发射；只有达到飞秒强激光级别才可能触发多光子电离或隧穿电离。',
      },
      {
        myth: '“爱因斯坦是凭相对论获得诺贝尔物理学奖的。”',
        correction:
          '1921 年诺贝尔物理学奖明确授予爱因斯坦“对理论物理学的贡献，特别是发现了光电效应定律”。',
      },
    ],
    references: [
      {
        title: '既然半经典理论也能解释光电效应，为什么教材还说它证明了光子存在？',
        excerpt: '区分“光量子启发意义”与“量子电动力学严格判据”，详解光子反聚束与 Hanbury Brown-Twiss 实验。',
        url: 'https://www.zhihu.com/search?type=content&q=%E5%8D%8A%E7%BB%8F%E5%85%B8%E7%90%86%E8%AE%BA+%E5%85%89%E7%94%B5%E6%95%88%E5%BA%94+%E5%85%89%E5%AD%90',
        author: '知乎理论物理高赞',
        voteCount: 5120,
      },
      {
        title: '逸出功的物理本质是什么？为什么碱金属铯和钠的逸出功这么低？',
        excerpt: '结合固体物理费米能级与真空能级差，直观理解不同金属表面势垒高度。',
        url: 'https://www.zhihu.com/search?type=content&q=%E9%80%B8%E5%87%BA%E5%8A%9F+%E8%B4%B9%E7%B1%B3%E8%83%BD%E7%BA%A7',
        author: '知乎凝聚态物理',
        voteCount: 2310,
      },
    ],
  },

  'michelson-interferometer': {
    topic: '迈克尔逊干涉仪：从否定以太到探测引力波',
    sourceMode: 'curated-fallback',
    consensus:
      '利用分光镜将光分为相互垂直的两臂并加装补偿板平衡色散光程，反射镜仅移动半个波长（λ/2）就会在屏心引起整整 1 个等倾干涉环吞吐，赋予人类亚纳米级的极端测距精度。',
    perspectives: [
      {
        stance: '精密仪器设计视角',
        title: '那块不起眼的“补偿板”为什么必不可少',
        summary:
          '一臂光束会三次穿过半透半反镜基底玻璃，另一臂只穿过一次；若不加同材质同厚度的平行补偿板，白光干涉会因玻璃色散彻底无法对齐零光程差。',
        tags: ['白光干涉', '补偿板'],
      },
      {
        stance: '科学史转折视角',
        title: '物理学史上最伟大的“失败实验”',
        summary:
          '迈克尔逊-莫雷本想测出地球穿越“以太风”的速度，却得到惊人的零结果，直接动摇经典绝对时空观，为爱因斯坦提出光速不变原理与狭义相对论铺平道路。',
        tags: ['以太假说', '狭义相对论'],
      },
      {
        stance: '前沿大科学装置视角',
        title: 'LIGO：放大到 4 公里的终极迈克尔逊干涉仪',
        summary:
          'LIGO 用法布里-珀罗腔把两臂有效光程延长至上千公里，能分辨比质子直径还小一万倍的时空涟漪，2015 年首次直接捕获双黑洞并合引力波。',
        tags: ['LIGO', '引力波探测'],
      },
    ],
    misconceptions: [
      {
        myth: '“引力波拉伸了 LIGO 的镜臂，但同时也拉伸了激光波长，那怎么测得出变化？”',
        correction:
          '这是知乎引力波区排名第一的硬核疑问！本质在于引力波改变的是两臂之间光往返的坐标时间差（相位累积），自由落体测试质量之间的时空度规改变会真实转化为光束到达光电探测器的相位差。',
      },
    ],
    references: [
      {
        title: 'LIGO 测引力波时，空间被拉伸了，那光的波长不也被拉伸了吗？为什么还能测出来？',
        excerpt: '从广义相对论 TT 规范与光相位传播积分出发，彻底讲透迈克尔逊臂长变化与相移的对应关系。',
        url: 'https://www.zhihu.com/search?type=content&q=LIGO+%E5%BC%95%E5%8A%9B%E6%B3%A2+%E5%85%89%E7%9A%84%E6%B3%A2%E9%95%BF%E4%B9%9F%E8%A2%AB%E6%8B%89%E4%BC%B8',
        author: '知乎天体物理与相对论',
        voteCount: 9420,
      },
    ],
  },

  'fiber-optic': {
    topic: '光纤全内反射与高锟的现代信息高速公路',
    sourceMode: 'curated-fallback',
    consensus:
      '光从高折射率纤芯（n₁）射向低折射率包层（n₂）且入射角大于临界角 θc = arcsin(n₂/n₁) 时发生几乎无损的全内反射；空气端面允许进入的最大接收半角由数值孔径 NA = √(n₁² - n₂²) 决定。',
    perspectives: [
      {
        stance: '波导光学深度视角',
        title: '全反射界面真的“完全没有光进入包层”吗？',
        summary:
          '麦克斯韦边界条件表明包层中存在沿界面传播、沿径向指数衰减的倏逝波（Evanescent Wave）；正是利用倏逝波耦合，工程师造出了光纤耦合器与生物传感探针。',
        tags: ['倏逝波', '光波导模式'],
      },
      {
        stance: '通信工程突破视角',
        title: '高锟为何能凭一篇论文拿下诺贝尔奖',
        summary:
          '1966 年玻璃损耗高达 1000 dB/km，全世界都以为玻璃不可能传长途信号；高锟敏锐指出衰减罪魁祸首不是玻璃本身而是金属离子杂质，指明提纯至 20 dB/km 以下即可建全球光网。',
        tags: ['高锟', '低损耗石英光纤'],
      },
    ],
    misconceptions: [
      {
        myth: '“光纤里的光传输速度和真空光速一样快，都是每秒 30 万公里。”',
        correction:
          '石英纤芯折射率约 1.46~1.52，光在光纤中的群速度大约只有真空光速的 2/3（约 20 万公里/秒），这也是高频交易有时宁愿架微波链路的原因。',
      },
      {
        myth: '“只要保证 n₁ > n₂，从空气端面以任意角度射入光纤都能全反射导光。”',
        correction:
          '端面入射角过大时，折射进纤芯的光线撞击芯-包层界面的角度会小于临界角 θc，导致能量直接折射漏出包层（可在 3D 实验台将入射角调大实时验证！）。',
      },
    ],
    references: [
      {
        title: '光纤全内反射时，包层里的倏逝波携带能量吗？为什么光纤弯曲过度会漏光？',
        excerpt: '结合几何光学临界角与波动光学导模/辐射模转换，解析光纤宏弯损耗与数值孔径设计权衡。',
        url: 'https://www.zhihu.com/search?type=content&q=%E5%85%89%E7%BA%A4+%E5%85%A8%E5%86%85%E5%8F%8D%E5%B0%84+%E5%80%8F%E9%80%9D%E6%B3%A2+%E5%BC%AF%E6%9B%B2%E6%BC%8F%E5%85%89',
        author: '知乎光通信与光电工程',
        voteCount: 2870,
      },
    ],
  },

  'ruby-laser': {
    topic: '红宝石激光谐振腔与受激辐射放大',
    sourceMode: 'curated-fallback',
    consensus:
      '激光诞生需要三要素协同：增益介质、外部泵浦实现“粒子数反转”（高能级粒子数多于低能级）、以及光学谐振腔选模与正反馈放大；仅当净往返增益突破起振阈值时，受激辐射才会雪崩式涌出高相干准直光束。',
    perspectives: [
      {
        stance: '激光物理视角',
        title: '为什么二能级系统不可能实现稳态激光',
        summary:
          '受激吸收与受激辐射概率对称，强泵浦最多把上下能级粒子数拉到 50%:50%（透明态），无法反超；梅曼的红宝石采用三能级系统，而氦氖/Nd:YAG 采用更易起振的四能级系统。',
        tags: ['粒子数反转', '三能级与四能级'],
      },
      {
        stance: '腔模设计视角',
        title: '输出镜反射率越高，输出激光功率越大吗？',
        summary:
          '存在最佳耦合输出率！反射率太低时腔内光子漏太快、难以起振；但若反射率逼近 99.9%，虽然腔内光强极高，却几乎“憋在腔里出不来”，外部测得输出功率反而骤降。',
        tags: ['谐振腔耦合', '增益饱和'],
      },
    ],
    misconceptions: [
      {
        myth: '“激光之所以颜色纯、亮度高，只是因为用滤光片把杂光滤掉了。”',
        correction:
          '完全不同！滤光片只是被动损耗筛出窄带光，能量极低；激光是受激辐射主动克隆出同频率、同相位、同偏振、同方向的全同光子雪崩，亮度可达太阳表面数百万倍。',
      },
    ],
    references: [
      {
        title: '为什么二能级系统无法产生激光？三能级和四能级系统的阈值差距有多大？',
        excerpt: '用爱因斯坦 A/B 系数速率方程一眼看穿粒子数反转条件与红宝石高阈值的根本原因。',
        url: 'https://www.zhihu.com/search?type=content&q=%E4%BA%8C%E8%83%BD%E7%BA%A7+%E6%97%A0%E6%B3%95%E4%BA%A7%E7%94%9F%E6%BF%80%E5%85%89+%E7%B2%92%E5%AD%90%E6%95%B0%E5%8F%8D%E8%BD%AC',
        author: '知乎激光物理专栏',
        voteCount: 3410,
      },
    ],
  },

  'newtons-rings': {
    topic: '牛顿环等厚干涉与半波损失',
    sourceMode: 'curated-fallback',
    consensus:
      '平凸透镜与平面玻璃间的空气薄膜满足等厚干涉，因底板反射存在 λ/2 半波损失，中心接触点严格呈零级暗斑，暗环半径按 r_k = √(kRλ/n) 呈内疏外密分布。',
    perspectives: [
      {
        stance: '精密光学计量视角',
        title: '为什么工厂质检员用牛顿环一眼测出纳米级镜面误差？',
        summary:
          '每出现一级牛顿环，对应空气膜厚度仅变化 λ/2（约 295 纳米）。如果镜片表面有几十纳米的局部凸起或凹陷，同心圆环会立刻发生肉眼可见的扭曲变形。',
        tags: ['等厚干涉', '光学面形检测'],
      },
      {
        stance: '介质折射率对照',
        title: '在牛顿环缝隙里滴一滴水或香柏油会发生什么？',
        summary:
          '光程由 2e 变为 2ne，所有干涉环严格按 1/√n 向中心收缩变密；如果液体折射率介于透镜与底板玻璃之间，半波损失消失，中心暗斑还会瞬间翻转为亮斑！',
        tags: ['半波损失', '折射率收缩'],
      },
    ],
    misconceptions: [
      {
        myth: '“牛顿环中心玻璃贴在一起厚度为 0，光程差是 0，所以中心应该是亮斑。”',
        correction:
          '恰好相反！上表面是玻璃到空气（光密到光疏，无半波损失），下表面是空气到玻璃（光疏到光密，附加 λ/2 半波损失），因此厚度为 0 时两束反射光反相相消，中心必为暗斑。',
      },
    ],
    references: [
      {
        title: '牛顿环中心为什么是暗斑？如果在空气隙里滴一滴水会发生什么变化？',
        excerpt: '用菲涅尔半波损失和等厚光程差公式彻底讲透中心暗斑与圆环向心收缩机制。',
        url: 'https://www.zhihu.com/search?type=content&q=%E7%89%9B%E9%A1%BF%E7%8E%AF+%E4%B8%AD%E5%BF%83%E6%9A%97%E6%96%91+%E6%BB%B4%E6%B0%B4',
        author: '知乎波动光学精选',
        voteCount: 5120,
      },
    ],
  },

  'soap-bubble': {
    topic: '肥皂泡薄膜干涉、随角异色与牛顿黑膜',
    sourceMode: 'curated-fallback',
    consensus:
      '肥皂泡内外表面反射光产生薄膜干涉，光程差 Δ = 2nd cosθ_t + λ/2；重力排液形成上薄下厚梯度与马兰戈尼涡流，当顶部薄至 <35 nm 时因半波损失全波段相消形成牛顿黑膜。',
    perspectives: [
      {
        stance: '生活物理奇观视角',
        title: '为什么肥皂泡即将破裂前，顶部会出现一块黑色区域？',
        summary:
          '并不是变脏或吸光！当顶部皂膜在重力排液下薄至远小于可见光波长（<35 nm）时，2nd 趋近于 0，只剩前表面的 λ/2 半波损失，所有颜色可见光全部相消，反射率趋近于零。',
        tags: ['牛顿黑膜', '薄膜干涉'],
      },
      {
        stance: '流体与光学耦合',
        title: '为什么转动视角看肥皂泡颜色会流动变化？',
        summary:
          '一方面，不同观察倾角 θ_i 通过斯涅耳定律改变折射角 cosθ_t 引发随角异色；另一方面，表面张力梯度驱动马兰戈尼对流涡旋，让膜厚分布实时流动重排。',
        tags: ['马兰戈尼效应', '随角异色'],
      },
    ],
    misconceptions: [
      {
        myth: '“肥皂泡五颜六色是因为肥皂水里的表面活性剂本身带有色素，或像三棱镜一样色散。”',
        correction:
          '肥皂液完全无色透明，泡泡色彩不是色素也不是棱镜色散，而是数百纳米级薄膜对不同波长可见光的相长/相消干涉筛选（结构色），与蝴蝶翅膀、孔雀羽毛同源。',
      },
    ],
    references: [
      {
        title: '为什么肥皂泡在破裂前顶部会变成透明发黑的“牛顿黑膜”？',
        excerpt: '结合薄膜反射率方程 R(λ)=sin²(2πnd cosθ_t / λ) 与重力排液动力学深度拆解。',
        url: 'https://www.zhihu.com/search?type=content&q=%E8%82%A5%E7%9A%82%E6%B3%A1+%E7%89%9B%E9%A1%BF%E9%BB%91%E8%86%9C+%E8%96%84%E8%86%9C%E5%B9%B2%E6%B6%89',
        author: '知乎物理现象高赞',
        voteCount: 8420,
      },
    ],
  },

  'compound-microscope': {
    topic: '复式显微镜两级成像与阿贝衍射极限',
    sourceMode: 'curated-fallback',
    consensus:
      '复式显微镜由短焦物镜成倒立放大实像、长焦目镜二次放大为倒立虚像；然而光学分辨本领受制于光的波动衍射，阿贝极限 d_min = 0.61λ / NA 决定了光学显微镜无法无限放大看清原子。',
    perspectives: [
      {
        stance: '波动光学与仪器极限',
        title: '为什么把显微镜目镜换成 1000 倍，也看不到病毒和原子？',
        summary:
          '只提高倍率叫“空放大”！受阿贝衍射极限 d_min = 0.61λ/NA 约束，可见光波长约 500 nm，即便油镜 NA=1.30，分辨极限仍约 200 nm；小于该尺度的两点艾里斑完全重叠，放大再多也只是一团模糊。',
        tags: ['阿贝衍射极限', '数值孔径 NA'],
      },
      {
        stance: '油镜与超分辨突破',
        title: '为什么高倍生物显微镜要在玻片和物镜间滴一滴香柏油？',
        summary:
          '香柏油折射率 n≈1.51 与玻璃近乎一致，既消除空气界面的全反射损失，更直接把数值孔径 NA = n sinα 突破 1.0 提升至 1.25–1.40，显著压缩最小可分辨间距。',
        tags: ['香柏油浸没', '超分辨显微'],
      },
    ],
    misconceptions: [
      {
        myth: '“只要把透镜打磨得足够精密、多串联几级镜片，光学显微镜就能无限放大看清任何微小结构。”',
        correction:
          '这是纯几何光学的误区！决定显微镜能否看清细节的不是放大倍率 M，而是由波长 λ 和数值孔径 NA 共同锁死的物理衍射分辨率 d_min = 0.61λ/NA。',
      },
    ],
    references: [
      {
        title: '为什么光学显微镜放大倍数不能无限提高？阿贝衍射极限到底卡在哪里？',
        excerpt: '从艾里斑瑞利判据、数值孔径 NA=n sinα 到油镜与 2014 诺奖超分辨显微技术演进。',
        url: 'https://www.zhihu.com/search?type=content&q=%E6%98%BE%E5%BE%AE%E9%95%9C+%E9%98%BF%E8%B4%9D%E8%A1%8D%E5%B0%84%E6%9E%81%E9%99%90+%E6%95%B0%E5%80%BC%E5%AD%94%E5%BE%84',
        author: '知乎精密光学专栏',
        voteCount: 6890,
      },
    ],
  },
};

export const CURATED_LEARNING_PATHS: Record<string, LearningPathResult> = {
  highschool: {
    title: '高考与竞赛光学直觉通关星轨',
    audience: '高中生 / 物理竞赛备考',
    summary:
      '用 4 站 3D 交互实验直接打通高考光学最易错的折射色散、双缝间距、光电效应截止频率与全反射临界角，告别死背结论。',
    sourceMode: 'curated-fallback',
    steps: [
      {
        order: 1,
        title: '三棱镜色散：吃透折射率与偏向角关系',
        scientistId: 'newton',
        experimentId: 'newton-prism',
        suggestedParams: { incidentAngle: 45, refractiveIndex: 1.62, dispersion: 0.085 },
        rationale: '通过动态调小入射角触发右斜面紫光全反射，一次看懂色散顺序与临界角陷阱。',
        challengeQuestion: '把入射角慢慢拉低到 28° 左右，为什么是紫光比红光先发生全内反射？',
      },
      {
        order: 2,
        title: '杨氏双缝干涉：验证 Δx = λL/d 三要素',
        scientistId: 'young',
        experimentId: 'double-slit',
        suggestedParams: { wavelength: 650, slitSeparation: 0.25, screenDistance: 1.8 },
        rationale: '直观对比红光与紫光条纹疏密，理解为什么“双缝越窄条纹反而越宽”。',
        challengeQuestion: '保持 L 和 d 不变，把激光从 650nm 红光换到 450nm 蓝光，条纹间距变宽还是变窄？',
      },
      {
        order: 3,
        title: '爱因斯坦光电效应：攻破截止频率考点',
        scientistId: 'einstein',
        experimentId: 'einstein-photoelectric',
        suggestedParams: { wavelength: 580, workFunction: 2.28, intensity: 100 },
        rationale: '先用满功率黄光照射钠板观察“零发射”，再缩短波长突破截止波长，建立光量子直觉。',
        challengeQuestion: '在 580nm 下把光强拉满到 100%，微安表为什么依然是 0？换用哪种金属可以立刻出电子？',
      },
      {
        order: 4,
        title: '光纤全内反射：看懂双界面折射与漏光',
        scientistId: 'kao',
        experimentId: 'fiber-optic',
        suggestedParams: { entryAngle: 35, coreIndex: 1.52, claddingIndex: 1.44 },
        rationale: '把端面入射角从 18° 逐渐推过最大接收半角，亲眼见证光线击穿包层发生漏光。',
        challengeQuestion: '如果要让光纤能接收更大角度射入的光，应该拉大还是缩小纤芯与包层的折射率差？',
      },
    ],
  },
  undergrad: {
    title: '光电信息与物理本科硬核进阶星轨',
    audience: '理工科大学生 / 光电专业',
    summary:
      '串联波动相干、精密干涉计量、波导数值孔径与谐振腔增益阈值，衔接《物理光学》与《激光原理》核心方程。',
    sourceMode: 'curated-fallback',
    steps: [
      {
        order: 1,
        title: '单缝衍射包络调制的双缝干涉场',
        scientistId: 'young',
        experimentId: 'double-slit',
        suggestedParams: { wavelength: 532, slitSeparation: 0.42, screenDistance: 2.0 },
        rationale: '观察 cos² 干涉条纹与 sinc² 衍射包络的乘积分布，联系空间频谱与傅里叶光学。',
        challengeQuestion: '当缝距 d 增大一倍，中央零级衍射包络内能容纳的干涉明纹条数会如何变化？',
      },
      {
        order: 2,
        title: '迈克尔逊等倾干涉与光程差灵敏度',
        scientistId: 'michelson',
        experimentId: 'michelson-interferometer',
        suggestedParams: { mirrorShift: 589, wavelength: 589 },
        rationale: '验证动镜微移 Δd = λ 时干涉条纹精确吞吐 N = 2 级，理解高精度干涉测距与 LIGO 原理。',
        challengeQuestion: '为什么动镜移动 1 个波长，屏心会涌出或吞入 2 圈完整条纹而不是 1 圈？',
      },
      {
        order: 3,
        title: '阶跃光纤数值孔径与导模边界',
        scientistId: 'kao',
        experimentId: 'fiber-optic',
        suggestedParams: { entryAngle: 26, coreIndex: 1.58, claddingIndex: 1.46 },
        rationale: '通过改变 n₁、n₂ 计算 NA = √(n₁²-n₂²)，直观评估接收锥角与模式色散的工程权衡。',
        challengeQuestion: '提高纤芯折射率能增大 NA 便于耦合，但为什么长途单模通信光纤反而追求极小的折射率差？',
      },
      {
        order: 4,
        title: '红宝石谐振腔起振阈值与最佳耦合率',
        scientistId: 'maiman',
        experimentId: 'ruby-laser',
        suggestedParams: { pumpPower: 82, reflectivity: 92, wavelength: 694 },
        rationale: '在泵浦能量 45% 阈值附近扫参，再将输出镜反射率推至 99%，观察腔内与输出功率的博弈。',
        challengeQuestion: '把输出镜反射率从 88% 拉到 99%，为什么外部实测激光输出功率反而跌下来了？',
      },
    ],
  },
  curious: {
    title: '2400 年人类追光史沉浸式科普路线',
    audience: '硬核科普爱好者 / 跨学科探索者',
    summary:
      '不考公式也能玩懂光的四大革命：拆开白光 → 发现光波 → 叩开量子大门 → 驯服激光点亮现代互联网。',
    sourceMode: 'curated-fallback',
    steps: [
      {
        order: 1,
        title: '1666 年的暗室：牛顿把阳光拆成七色星河',
        scientistId: 'newton',
        experimentId: 'newton-prism',
        suggestedParams: { incidentAngle: 48, refractiveIndex: 1.56, dispersion: 0.08 },
        rationale: '亲手转动三棱镜，重演科学史上最著名的色彩解密时刻。',
        challengeQuestion: '如果把色散强度调到最大，哪一侧的光线拐弯最狠？',
      },
      {
        order: 2,
        title: '1905 奇迹年：爱因斯坦用一束紫外光推开量子之门',
        scientistId: 'einstein',
        experimentId: 'einstein-photoelectric',
        suggestedParams: { wavelength: 300, workFunction: 2.28, intensity: 80 },
        rationale: '感受“颜色（频率）比亮度更决定能量”的反直觉量子法则。',
        challengeQuestion: '把波长拖向红光区，为什么再亮的光都打不出哪怕一颗电子？',
      },
      {
        order: 3,
        title: '1960 年的红宝石闪光：人类造出第一束激光',
        scientistId: 'maiman',
        experimentId: 'ruby-laser',
        suggestedParams: { pumpPower: 75, reflectivity: 90, wavelength: 694 },
        rationale: '调高氙灯泵浦冲破 45% 门槛，看受激辐射如何瞬间点燃笔直的红宝石激光。',
        challengeQuestion: '泵浦能量在 40% 和 50% 时，谐振腔里发生了怎样截然不同的突变？',
      },
      {
        order: 4,
        title: '1966 年的玻璃丝预言：高锟如何让光承载整个互联网',
        scientistId: 'kao',
        experimentId: 'fiber-optic',
        suggestedParams: { entryAngle: 18, coreIndex: 1.52, claddingIndex: 1.44 },
        rationale: '看一束光如何在细如发丝的玻璃管里反复全反射奔跑，把你的每一次搜索送达屏幕。',
        challengeQuestion: '试着把入射角调大到 40°，看看为什么过度弯折家里的网线光纤会导致断网？',
      },
    ],
  },
};
