// IXEAM — Reels « Claude × Store » (mode sombre). Coordinates of marks are fractions of the n8n screenshot.
const WIN = (img, label, top, extra = '') => `<div class="tw" data-float="0" style="top:${top}px;${extra}"><div class="wbar"><i class="dot" style="background:#ff5f57"></i><i class="dot" style="background:#febc2e"></i><i class="dot" style="background:#28c840"></i><span class="wl">n8n — ${label}</span><span class="live">REAL</span></div><img src="img/${img}"></div>`;
const COVERS = {
  r1: { lines: ['^Claude^ يسيّر', 'الـ Store تاعك؟'], strip: '3 طرق + Workflow حقيقي 👇',
    art: WIN('mcp-canvas.jpg', 'Ask your store (MCP)', 790) +
      `<div class="fl u" data-float="1" style="top:650px;right:40px;max-width:720px">{{شنو أكثر منتج بعت هاد السيمانة؟}}</div>
       <div class="fchip c-c" data-float="2" style="top:1235px;right:70px;background:#0b3b4a">Shopify MCP · read only</div>
       <div class="fl a" data-float="3" style="top:1345px;left:40px">{{🥇 المنتج A — 42 طلبية}} <span class="chip c-a" style="font-size:24px;vertical-align:middle">مثال</span></div>` },
  r2: { lines: ['^Claude^ يجاوب', 'كليانك في الليل'], strip: 'Workflow حقيقي في n8n 👇',
    art: WIN('agent-canvas.jpg', 'AI Agent — Store support', 800) +
      `<div class="fl u" data-float="1" style="top:660px;right:40px">{{وين راهي الطلبية تاعي؟ 🌙}}</div>
       <div class="giant" data-float="2" style="top:1200px;right:40px;font-size:150px">24/24</div>
       <div class="fl a" data-float="3" style="top:1360px;left:40px">{{راهي مع شركة التوصيل 🚚}}</div>` },
  r3: { lines: ['الـ AI ما يدير والو', 'بلا ^موافقتك^'], strip: 'Human in the loop 👇',
    art: WIN('hitl-canvas.jpg', 'Refund with human approval', 900, 'opacity:.5') +
      `<div class="card" data-float="1" style="position:absolute;left:110px;right:110px;top:690px;padding:0;overflow:hidden;background:rgba(17,24,64,.95)">
         <div class="chead"><div class="av">BOT</div><div><div class="cn">IXEAM Store Bot</div><div class="cs">● Telegram</div></div><span class="chip c-a ex">مثال</span></div>
         <div class="tgm" style="font-size:42px">{{🔔 طلب Refund — الطلبية #1024}}<br>{{اقتراح Claude: Refund كامل}}<br>{{توافق؟}}</div></div>
       <div class="bigbtn" data-float="2" style="top:1225px;right:110px;background:#34d399;color:#06281c;box-shadow:0 0 90px rgba(52,211,153,.75)">✅ موافق</div>
       <div class="bigbtn" data-float="2" style="top:1225px;left:110px;width:330px;background:rgba(255,255,255,.06);border:2px solid rgba(244,114,182,.5);color:#f9a8d4">❌ رفض</div>
       <div data-float="4" style="position:absolute;top:1330px;right:250px;font-size:130px;filter:drop-shadow(0 10px 30px rgba(0,0,0,.8))">👆</div>` },
  r4: { lines: ['^3 Hacks^', 'في Claude ⚡'], strip: 'لكل تاجر — سجّلو قبل ما يضيع 📌',
    art: `<div class="giant" data-float="0" style="top:640px;left:30px;font-size:540px">3</div>` +
      [['📁', 'Projects', 'الكتالوج والـ Brand voice', 700, 'v'], ['📸', 'Screenshot', 'Audit لصفحة المنتج', 980, 'c'], ['⚡', 'Artifacts', 'حاسبة الربح', 1260, 'p']].map(([ic, t, d, top, c], i) =>
        `<div class="card key" data-float="${i + 1}" style="position:absolute;right:50px;top:${top}px;width:640px;padding:26px 32px;display:flex;align-items:center;gap:24px;transform:rotate(${i % 2 ? 2 : -2}deg)">
           <div style="font-size:80px">${ic}</div><div><div class="mono hl" style="font-size:50px;font-weight:800">${t}</div><div style="font-weight:800;font-size:34px;color:#c7d2fe">{{${d}}}</div></div></div>`).join('') },
};
const cover = id => ({ type: 'cover', dur: 1.0, ...COVERS[id] });
module.exports = [
{
  id: 'r1', dir: '2026-11-29-reel-claude-store', kw: 'CLAUDE', cover: 0.5,
  scenes: [
    cover('r1'),
    { type: 'hook', dur: 4.2, badge: 'Claude × Store',
      lines: ['سقسي الـ Store تاعك', 'و *Claude* يجاوبك'], sub: 'من الداتا الحقيقية، ماشي من التخمين',
      duo: [['🛒', 'Store'], ['🤖', 'Claude']],
      caps: [[0, 4.2, 'واش لو تسقسي الـ Store تاعك كيما تسقسي صاحبك؟ 🤔']] },
    { type: 'chat', dur: 9, badge: 'Chat مع الـ Store', head: 'Claude — Store analyst', ex: true,
      msgs: [
        { who: 'u', t: 0.4, text: 'شنو أكثر 3 منتجات بعتهم هاد السيمانة؟' },
        { who: 'tool', t: 1.8, text: 'shopify · get_orders', sub: 'read only' },
        { who: 'a', t: 3.3, d: 2.4, text: 'هاذو أكثر 3 منتجات بيعا هاد السيمانة:\n🥇 المنتج A — 42 طلبية\n🥈 المنتج B — 31 طلبية\n🥉 المنتج C — 18 طلبية' },
        { who: 'u', t: 6.6, text: 'ابعثلي ملخص كل نهار سبت 🙏' },
      ],
      caps: [[0, 4.4, 'Claude ما يخمّنش: يعيّط لـ *Tool* يقرا الطلبيات…'], [4.4, 9, '…ومن بعد يجاوبك بالأرقام اللي لقاهم.']] },
    { type: 'list', dur: 8, badge: 'كيفاش يتربط؟', title: '3 طرق باش تربط *Claude*',
      items: [
        { t: 'MCP / Connectors', d: 'Claude يتربط مباشرة بالـ Tools تاع الـ Store', chip: 'بلا كود', c: 'g' },
        { t: 'n8n + Claude', d: 'AI Agent في Workflow يخدم 24/24', chip: 'Low-code', c: 'c' },
        { t: 'API', d: 'تبني الـ Integration تاعك بالكود', chip: 'Developers', c: 'p' },
      ],
      caps: [[0, 4, 'كاين 3 طرق: *MCP*، *n8n*، ولا الـ *API*.'], [4, 8, 'الـ MCP هو Standard يخلي الـ AI يتربط بالـ Tools والداتا.']] },
    { type: 'shot', dur: 9.5, badge: 'Workflow حقيقي', title: 'هاذا هو في *n8n*', img: 'mcp-canvas.jpg', wl: 'Ask your store (MCP)',
      focus: [{ t: 0, x: .5, y: .5, z: 1 }, { t: 2.4, x: .45, y: .45, z: 1.3 }, { t: 4.2, x: .45, y: .62, z: 1.45 }, { t: 6, x: .66, y: .62, z: 1.45 }, { t: 8.4, x: .5, y: .5, z: 1.1 }],
      marks: [
        { t: 0.8, x: .284, y: .336, w: .078, h: .115, label: 'السؤال تاعك' },
        { t: 2.4, x: .501, y: .336, w: .169, h: .115, label: 'الـ AI Agent' },
        { t: 4.2, x: .398, y: .601, w: .066, h: .098, label: '*Claude* = المخ' },
        { t: 6.0, x: .649, y: .601, w: .066, h: .098, label: '*MCP* = اليدين (Read only)' },
      ],
      caps: [[0, 4.4, 'هنا *Claude* هو المخ: يفهم السؤال ويقرر شنو يدير.'], [4.4, 9.5, 'والـ *MCP* هو اليدين: يقرا الداتا تاع الـ Store.']] },
    { type: 'list', dur: 6.5, badge: 'الأمان', title: 'قبل ما تربط: *3 قواعد*',
      items: [
        { t: 'ابدا بـ Read only', d: 'يقرا برك، ما يبدّل والو', at: 0.6 },
        { t: 'Scopes قلال', d: 'اعطيه غير واش يحتاج', at: 1.6 },
        { t: 'الـ Token سرّ', d: 'ما يبانش في Screenshot، ما تبارطاجيهش', at: 2.6 },
      ],
      caps: [[0, 6.5, 'ابدا بـ *Read only*، وأي تبديل يستنى الموافقة تاعك.']] },
    { type: 'end', dur: 5, q: 'تحب نربطو *Claude* بالـ Store تاعك؟', cta: 'اكتب CLAUDE في الكومنتار',
      caps: [[0.8, 5, 'اكتب *CLAUDE* ونبعثلك الخطوات في الـ DM 📩']] },
  ],
},
{
  id: 'r2', dir: '2026-12-01-reel-claude-support', kw: 'SUPPORT', cover: 0.5,
  scenes: [
    cover('r2'),
    { type: 'hook', dur: 4.2, badge: 'Claude والكليان',
      lines: ['الكليان يسقسي في الليل', 'و *Claude* يجاوبو 🌙'], sub: 'AI Agent متربط بالـ Store تاعك',
      duo: [['💬', 'الكليان'], ['🤖', 'Claude']],
      caps: [[0, 4.2, 'شحال من ميساج «وين راهي الطلبية؟» يجيك في النهار؟']] },
    { type: 'chat', dur: 10.5, badge: 'DM', head: 'Store support — AI Agent', ex: true,
      msgs: [
        { who: 'u', t: 0.4, text: 'السلام، وين راهي الطلبية تاعي #1024؟' },
        { who: 'tool', t: 1.7, text: 'shopify · get_order', sub: '#1024' },
        { who: 'a', t: 3.0, d: 2.0, text: 'وعليكم السلام 👋 الطلبية #1024 راهي مع شركة التوصيل، وتوصلك قريب إن شاء الله.' },
        { who: 'u', t: 5.8, text: 'كاين المقاس L في الكحلة؟' },
        { who: 'tool', t: 6.8, text: 'shopify · check_stock', sub: 'size L' },
        { who: 'a', t: 8.1, d: 1.2, text: 'إيه كاين ✅ تحب نزيدهولك؟' },
      ],
      caps: [[0, 5.6, 'الـ Agent يقرا الطلبية من *Shopify* قبل ما يجاوب…'], [5.6, 10.5, '…ويشيكي الـ *Stock* في نفس اللحظة.']] },
    { type: 'shot', dur: 10, badge: 'Workflow حقيقي', title: 'الـ Workflow في *n8n*', img: 'agent-canvas.jpg', wl: 'AI Agent — Store support',
      focus: [{ t: 0, x: .5, y: .5, z: 1 }, { t: 0.6, x: .3, y: .38, z: 1.35 }, { t: 2.2, x: .5, y: .4, z: 1.35 }, { t: 3.8, x: .4, y: .62, z: 1.45 }, { t: 5.6, x: .64, y: .62, z: 1.4 }, { t: 7.6, x: .7, y: .4, z: 1.35 }, { t: 9.2, x: .5, y: .5, z: 1.1 }],
      marks: [
        { t: 0.6, x: .21, y: .317, w: .078, h: .115, label: 'الميساج يدخل' },
        { t: 2.2, x: .428, y: .317, w: .168, h: .115, label: 'الـ AI Agent' },
        { t: 3.8, x: .348, y: .62, w: .065, h: .097, label: '*Claude* = المخ' },
        { t: 5.6, x: .575, y: .62, w: .18, h: .097, label: 'Tools: Get order + Check stock' },
        { t: 7.6, x: .713, y: .317, w: .078, h: .115, label: 'الرد يرجع للكليان' },
      ],
      caps: [[0, 3.8, 'الميساج يدخل للـ *AI Agent*…'], [3.8, 7.6, '*Claude* يقرر أي *Tool* يستعمل…'], [7.6, 10, '…والرد يرجع للكليان.']] },
    { type: 'list', dur: 7, badge: 'الـ System Prompt', title: 'القواعد اللي تعطيهالو',
      items: [
        { t: 'جاوب غير من الداتا', d: 'ما تخترعش سومة ولا تاريخ', at: 0.6 },
        { t: 'ما توعدش بحاجة', d: 'ماشي في الـ Policy تاع الـ Store', at: 1.7 },
        { t: 'ما عرفتش؟ حوّل لإنسان', d: 'Handoff لواحد من الفريق', at: 2.8 },
      ],
      caps: [[0, 3.5, 'الـ System Prompt هو القواعد تاع الـ Agent.'], [3.5, 7, 'وكي ما يعرفش؟ يحوّل الكليان لواحد من الفريق.']] },
    { type: 'end', dur: 5, q: 'تحب Agent يجاوب كليانك 24/24؟', cta: 'اكتب SUPPORT في الكومنتار',
      caps: [[0.8, 5, 'اكتب *SUPPORT* ونبعثلك الـ System Prompt في الـ DM 📩']] },
  ],
},
{
  id: 'r3', dir: '2026-12-03-reel-claude-approval', kw: 'HUMAN', cover: 0.5,
  scenes: [
    cover('r3'),
    { type: 'hook', dur: 4.2, badge: 'Human in the loop',
      lines: ['تخاف تعطي الـ AI', 'الـ Store تاعك؟ 😬'], sub: 'الحل: *Human in the loop*',
      duo: [['🤖', 'Claude'], ['👤', 'انت']],
      caps: [[0, 4.2, 'الـ AI يقترح… وانت اللي تقرر.']] },
    { type: 'approve', dur: 9, badge: 'الموافقة في Telegram', head: 'IXEAM Store Bot', press: 5.6,
      lines: ['🔔 طلب *Refund*', 'الطلبية: #1024', 'السبب: المنتج وصل مكسور', 'اقتراح Claude: Refund كامل', 'توافق؟'],
      result: '✅ الـ Refund تدار في Shopify',
      caps: [[0, 4.6, 'Claude يحضّر القرار ويبعثهولك في *Telegram*…'], [4.6, 9, '…وما يتنفذ والو حتى تضغط *موافق*.']] },
    { type: 'shot', dur: 10, badge: 'Workflow حقيقي', title: 'الـ Workflow في *n8n*', img: 'hitl-canvas.jpg', wl: 'Refund with human approval',
      focus: [{ t: 0, x: .5, y: .5, z: 1 }, { t: 0.6, x: .2, y: .5, z: 1.35 }, { t: 2.2, x: .3, y: .55, z: 1.35 }, { t: 4.0, x: .5, y: .5, z: 1.35 }, { t: 5.8, x: .7, y: .48, z: 1.35 }, { t: 7.6, x: .85, y: .45, z: 1.35 }, { t: 9.2, x: .5, y: .5, z: 1 }],
      marks: [
        { t: 0.6, x: .079, y: .398, w: .078, h: .115, label: 'طلب الـ Refund يدخل' },
        { t: 2.2, x: .25, y: .398, w: .169, h: .115, label: '*Claude* يحضّر القرار' },
        { t: 4.0, x: .467, y: .398, w: .078, h: .115, label: 'Send and wait: يستنى الرد تاعك' },
        { t: 5.8, x: .65, y: .398, w: .078, h: .115, label: 'موافق ولا لا؟' },
        { t: 7.6, x: .843, y: .292, w: .078, h: .345, label: 'Refund ولا رفض' },
      ],
      caps: [[0, 4, 'الطلب يدخل، و *Claude* يكتب القرار مع السبب…'], [4, 7.6, 'n8n يبعثو في *Telegram* ويستنى الجواب تاعك…'], [7.6, 10, '…وعلى حساب الجواب: Refund ولا رفض.']] },
    { type: 'split', dur: 8, badge: 'شكون يقرر؟', title: 'القاعدة الذهبية',
      a: { h: 'Claude يدير وحدو', items: ['يجاوب على الأسئلة', 'يقرا الطلبيات والـ Stock', 'يكتب الـ Rapport'], t0: 1.1 },
      b: { h: 'يستنى الموافقة تاعك', items: ['Refund', 'تبديل السومة', 'حذف منتج', 'ميساج لكل الكليان'], t0: 3.0 },
      caps: [[0, 8, 'القراءة أوتوماتيك… والدراهم والتبديلات بالموافقة تاعك.']] },
    { type: 'end', dur: 5, q: 'تحب Workflow بالموافقة تاعك؟', cta: 'اكتب HUMAN في الكومنتار',
      caps: [[0.8, 5, 'اكتب *HUMAN* ونبعثلك الـ Workflow في الـ DM 📩']] },
  ],
},
{
  id: 'r4', dir: '2026-12-05-reel-claude-hacks', kw: 'HACKS', cover: 0.5,
  scenes: [
    cover('r4'),
    { type: 'hook', dur: 4.2, badge: 'Hacks',
      lines: ['3 Hacks في *Claude*', 'لازم كل تاجر يعرفهم ⚡'], sub: 'سجّل الـ Reel باش ترجعلو',
      chips: [['Projects', 'v'], ['Screenshot', 'c'], ['Artifacts', 'p']],
      caps: [[0, 4.2, 'ماشي غير Chat… هاذو 3 حوايج تبدّلك الخدمة.']] },
    { type: 'project', dur: 9.5, badge: 'Hack 1 · Projects', name: 'Project: الـ Store تاعي',
      files: ['catalogue.csv', 'brand-voice.txt', 'livraison-retour.txt'],
      instr: 'جاوب بالدارجة، بالـ Ton تاع الـ Brand، وما تخترعش سومة.',
      ask: 4.6, q: 'اكتبلي Caption للمنتج B', ans: '✍️ Caption بالـ Ton تاعك، من المعلومات اللي في الكتالوج.',
      caps: [[0, 4.6, '*Projects*: حط الكتالوج والـ Brand voice مرة وحدة…'], [4.6, 9.5, '…و Claude يستعملهم في كل Chat داخل الـ Project.']] },
    { type: 'audit', dur: 9.5, badge: 'Hack 2 · Screenshot',
      prompt: '«دير Audit لصفحة المنتج هاذي: الـ Hook، الصور، الثقة، الـ CTA»',
      notes: [
        { t: 1.8, txt: 'الـ Hook ما يبانش في أول شاشة', pos: 'top:150px;left:-20px' },
        { t: 3.2, txt: 'ما كاينش آراء الكليان', pos: 'top:470px;left:-20px' },
        { t: 4.6, txt: 'زر الطلب بعيد: خليه يبان ديما', pos: 'bottom:36px;left:-20px' },
      ],
      caps: [[0, 4.6, 'ابعث *Screenshot* تاع صفحة المنتج لـ Claude…'], [4.6, 9.5, '…واطلب *Audit*: الـ Hook، الصور، الثقة، والـ CTA.']] },
    { type: 'calc', dur: 9.5, badge: 'Hack 3 · Artifacts', prompt: '«صنعلي حاسبة الربح للـ COD»', head: 'Artifact — حاسبة الربح',
      fields: [['سومة البيع', '4500 DA'], ['سومة الشرا', '1800 DA'], ['التوصيل (والرجوع)', '600 DA'], ['الـ Ads لكل طلبية', '700 DA'], ['نسبة التوصيل', '70 %']],
      rl: 'الربح المتوقع لكل طلبية', rv: 590, rf: '0.7 × (4500 − 1800 − 600) − 0.3 × 600 − 700',
      caps: [[0, 4.6, '*Artifacts*: قولو «صنعلي حاسبة الربح» ويصنعهالك قدامك…'], [4.6, 9.5, '…تبدّل الأرقام وتشوف الربح بعد الرجوع والـ Ads.']] },
    { type: 'end', dur: 5, q: 'شكون فيهم تجربو الأول؟', cta: 'اكتب HACKS في الكومنتار',
      caps: [[0.8, 5, 'اكتب *HACKS* ونبعثلك الـ Prompts تاع الـ 3 في الـ DM 📩']] },
  ],
},
];
