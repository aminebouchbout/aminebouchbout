module.exports = {
  r1: { wf: 'mcp', run: async a => {
    await a.sleep(1400); a.mark('overview');
    await a.to('[data-node-name="Claude (Chat Model)"]', 1000); a.mark('claude'); await a.sleep(700);
    await a.dbl(); await a.sleep(2800); a.mark('claude_ndv_end'); await a.key('Escape'); await a.sleep(900);
    await a.to('[data-node-name="Shopify MCP (read only)"]', 1000); a.mark('mcp'); await a.sleep(700);
    await a.dbl(); await a.sleep(2800); a.mark('mcp_ndv_end'); await a.key('Escape'); await a.sleep(900);
    const btns = a.p.getByRole('button', { name: /open chat/i }); const btn = btns.nth((await btns.count()) - 1);
    await a.to(btn, 1000); await a.click(); a.mark('chat_open'); await a.sleep(1100);
    await a.to(a.p.getByPlaceholder('Type a message'), 800); await a.click(); await a.sleep(200); await a.glide(500, 690, 400); a.mark('typing');
    await a.type('شنو أكثر 3 منتجات بعتهم هاد السيمانة؟', 65); await a.sleep(400); await a.key('Enter'); a.mark('sent');
    await a.sleep(3200); a.mark('answer');
    await a.glide(1000, 300, 1100); await a.sleep(1500);
  } },
};
module.exports.r2 = { wf: 'agent', run: async a => {
  const ndv = async (name, mk, hold = 2900) => { await a.to(`[data-node-name="${name}"]`, 1000); a.mark(mk); await a.sleep(600); await a.dbl(); await a.sleep(hold); a.mark(mk + '_end'); await a.key('Escape'); await a.sleep(800); };
  await a.sleep(1300); a.mark('overview');
  await ndv('Instagram / Messenger DM', 'dm');
  await ndv('AI Agent — Store support', 'agent', 3300);
  await ndv('Get order (Shopify)', 'tool');
  const ex = a.p.locator('[data-test-id^="execute-workflow-button"]').first();
  await a.to(ex, 1000); a.mark('exec'); await a.click(); await a.sleep(2600); a.mark('exec_end');
  await a.to('[data-node-name="AI Agent — Store support"]', 1000); await a.sleep(400); a.mark('final'); await a.dbl(); await a.sleep(4200); a.mark('final_end');
} };
module.exports.r3 = { wf: 'hitl', run: async a => {
  const ndv = async (name, mk, hold = 3000) => { await a.to(`[data-node-name="${name}"]`, 1000); a.mark(mk); await a.sleep(600); await a.dbl(); await a.sleep(hold); a.mark(mk + '_end'); await a.key('Escape'); await a.sleep(800); };
  await a.sleep(1300); a.mark('overview');
  await ndv('Refund request', 'req');
  await ndv('AI drafts a decision', 'draft', 3300);
  await ndv('Ask owner on Telegram', 'tg', 3400);
  const ex = a.p.locator('[data-test-id^="execute-workflow-button"]').first();
  await a.to(ex, 1000); a.mark('exec'); await a.click(); await a.sleep(3000); a.mark('exec_end');
  await a.to('[data-node-name="Create refund (Shopify API)"]', 1200); a.mark('final'); await a.sleep(2200); a.mark('final_end');
} };
module.exports.r4 = { wf: 'agent', run: async a => {
  const ndv = async (name, mk, hold = 3200) => { await a.to(`[data-node-name="${name}"]`, 1000); a.mark(mk); await a.sleep(600); await a.dbl(); await a.sleep(hold); a.mark(mk + '_end'); await a.key('Escape'); await a.sleep(800); };
  await a.sleep(1300); a.mark('overview');
  await ndv('Get order (Shopify)', 'h1', 3600);
  await ndv('Memory', 'h2', 3600);
  await ndv('AI Agent — Store support', 'h3', 3800);
} };
