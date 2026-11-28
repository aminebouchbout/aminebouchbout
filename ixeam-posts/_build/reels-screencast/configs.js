// Build compositor configs from a recording (rec.json) + per-reel edit decisions.
const fs = require('fs'); const path = require('path');
function load(dir) { const r = JSON.parse(fs.readFileSync(path.join(dir, 'rec.json')));
  const t0 = r.t0; const M = {}; r.marks.forEach(m => { if (!['at', 'click', 'key'].includes(m.name)) M[m.name] = +(m.t - t0).toFixed(3); });
  return { r, t0, M, frames: r.frames.map(f => ({ t: +(f.t - t0).toFixed(3), file: f.file })), clicks: r.marks.filter(m => m.name === 'click').map(m => m.t - t0), keys: r.marks.filter(m => m.name === 'key').map(m => m.t - t0) }; }
const ring = (x, y, d = 220) => `<div class="ann" style="left:${x - d / 2}px;top:${y - d / 2}px;width:${d}px;height:${d}px"></div>`;
const tag = (x, y, t) => `<div style="position:absolute;left:${x}px;top:${y}px;transform:translateX(-50%);background:#facc15;color:#111;font-weight:900;font-size:44px;padding:4px 26px;border-radius:14px;white-space:nowrap">${t}</div>`;
module.exports = {
  r1: dir => { const { M, frames, clicks, keys } = load(dir); const end = M.end;
    return { frames, clicks, keys, M, intro: 2.4, screen: end, outro: 3.5,
      hook: '^Claude^ يسيّر\nالـ Store تاعك؟', hookSize: 84, introFrame: 1.0,
      introCam: { cx: 820, cy: 440, w: 760 }, introAnno: ring(290, 686, 230) + ring(790, 686, 230) + tag(290, 836, 'المخ') + tag(790, 836, 'اليدين'),
      introCap: 'Workflow *حقيقي* — شوف كيفاش',
      title: 'Claude × Store — Workflow حقيقي',
      cam: [
        { t: 0, cx: 820, cy: 440, w: 700 },
        { t: M.claude - 1.0, d: 1.0, cx: 644, cy: 500, w: 560 },
        { t: M.claude + 0.9, d: 0.6, cx: 640, cy: 200, w: 520 },
        { t: M.claude_ndv_end + 0.2, d: 0.6, cx: 820, cy: 460, w: 680 },
        { t: M.mcp - 0.5, d: 0.8, cx: 996, cy: 500, w: 560 },
        { t: M.mcp + 0.9, d: 0.6, cx: 640, cy: 200, w: 520 },
        { t: M.mcp_ndv_end + 0.2, d: 0.7, cx: 760, cy: 560, w: 780 },
        { t: M.chat_open + 0.3, d: 0.8, cx: 420, cy: 600, w: 640 },
        { t: M.typing - 0.3, d: 0.6, cx: 360, cy: 660, w: 480 },
        { t: M.sent + 0.3, d: 0.7, cx: 640, cy: 400, w: 780 },
        { t: M.sent + 2.0, d: 0.7, cx: 360, cy: 650, w: 460 },
      ],
      caps: [
        [0, M.claude - 0.9, 'هاذا Workflow *حقيقي* في n8n 👇'],
        [M.claude - 0.9, M.claude + 0.9, 'هاذا هو *Claude*: المخ تاع الـ Agent'],
        [M.claude + 0.9, M.claude_ndv_end + 0.2, 'تختار الـ *Model* وتربط الـ API key تاعك'],
        [M.claude_ndv_end + 0.2, M.mcp + 0.9, 'وهاذا الـ *MCP*: اليدين اللي يوصلو للـ Store'],
        [M.mcp + 0.9, M.mcp_ndv_end + 0.2, 'يقرا الداتا تاع الـ Store — اعطيه *Read only*'],
        [M.mcp_ndv_end + 0.2, M.typing, 'دوك نسقسيو الـ Store مباشرة 💬'],
        [M.typing, M.sent + 0.3, 'نكتب السؤال بالدارجة…'],
        [M.sent + 0.3, M.sent + 2.0, 'الـ Agent يخدم ✅'],
        [M.sent + 2.0, end + 1, 'والجواب يجي من الطلبيات، ماشي من التخمين *(مثال)*'],
      ],
      chime: M.sent + 1.0,
      outroQ: 'تحب نربطو *Claude*\nبالـ Store تاعك؟', outroKw: 'اكتب CLAUDE في الكومنتار 👇' }; },
};
module.exports.r2 = dir => { const { M, frames, clicks, keys } = load(dir); const end = M.end;
  return { frames, clicks, keys, M, intro: 2.4, screen: end, outro: 3.5,
    hook: '^Claude^ يجاوب\nكليانك 24/24', hookSize: 84, introFrame: 1.0,
    introCam: { cx: 700, cy: 420, w: 700 }, introAnno: ring(315, 669, 230) + ring(774, 669, 230) + tag(315, 816, 'Claude') + tag(774, 816, 'Shopify'),
    introCap: 'Workflow *حقيقي* — شوف كيفاش',
    title: 'Claude يجاوب الكليان — n8n',
    cam: [
      { t: 0, cx: 700, cy: 420, w: 700 },
      { t: M.dm - 1.0, d: 1.0, cx: 420, cy: 330, w: 560 },
      { t: M.dm + 0.9, d: 0.6, cx: 1008, cy: 230, w: 480 },
      { t: M.dm_end + 0.2, d: 0.6, cx: 700, cy: 380, w: 700 },
      { t: M.agent - 0.6, d: 0.8, cx: 756, cy: 330, w: 560 },
      { t: M.agent + 0.9, d: 0.6, cx: 636, cy: 420, w: 470 },
      { t: M.agent_end + 0.2, d: 0.6, cx: 760, cy: 450, w: 700 },
      { t: M.tool - 0.6, d: 0.8, cx: 892, cy: 520, w: 560 },
      { t: M.tool + 0.9, d: 0.6, cx: 636, cy: 300, w: 470 },
      { t: M.tool_end + 0.2, d: 0.7, cx: 640, cy: 420, w: 780 },
      { t: M.final + 0.9, d: 0.7, cx: 230, cy: 190, w: 460 },
      { t: M.final + 2.6, d: 0.8, cx: 1010, cy: 190, w: 460 },
    ],
    caps: [
      [0, M.dm - 0.9, 'Workflow *حقيقي*: Agent يجاوب الكليان 24/24'],
      [M.dm - 0.9, M.dm + 0.9, 'الميساج تاع الكليان يدخل من *Instagram*'],
      [M.dm + 0.9, M.dm_end + 0.2, '«وين راهي الطلبية تاعي؟» *(مثال)*'],
      [M.dm_end + 0.2, M.agent + 0.9, 'يوصل للـ *AI Agent* اللي يخدم بـ Claude'],
      [M.agent + 0.9, M.agent_end + 0.2, 'والقواعد في الـ *System Prompt*: ما يخترع والو'],
      [M.agent_end + 0.2, M.tool + 0.9, 'الـ Agent عندو *Tools* تاع Shopify'],
      [M.tool + 0.9, M.tool_end + 0.2, '*Claude* يعمّر رقم الطلبية ويقرا الحالة'],
      [M.tool_end + 0.2, M.exec_end, 'نجربو الـ Workflow… ✅'],
      [M.exec_end, M.final + 2.4, 'الكليان سقسى…'],
      [M.final + 2.4, end + 1, '…والـ Agent جاوب من الداتا *(مثال)*'],
    ],
    chime: M.exec + 1.2,
    outroQ: 'تحب Agent يجاوب\nكليانك 24/24؟', outroKw: 'اكتب SUPPORT في الكومنتار' }; };
