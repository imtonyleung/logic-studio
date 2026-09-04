/**
 * P2-① 生成前输入契约单测（纯函数，无需 DB/网络）
 *
 * 覆盖：
 * - Route A：空文档拒绝(error)、过短拒绝(error)、偏短提醒(warning)、无流程信号提醒、健康输入通过
 * - Route B：空指令拒绝(error)、无动词提醒(warning)、含动作通过
 * - missingFactHints 汇总 error 补信息清单
 */
import {
  checkRouteAContract,
  checkRouteBContract,
  checkAiContract,
  missingFactHints,
  warningHints,
  type ContractReport,
} from './ai-contract';

describe('P2-① AI 生成前输入契约', () => {
  /* ── Route A ── */
  it('空文档 → doc-empty（error），valid=false', () => {
    const r = checkRouteAContract('   \n  ');
    expect(r.valid).toBe(false);
    expect(r.errors).toBe(1);
    expect(r.issues[0]!.code).toBe('doc-empty');
  });

  it('内容过短（<20 有效字）→ doc-too-short（error），拒绝生成', () => {
    const r = checkRouteAContract('这是一个流程');
    expect(r.valid).toBe(false);
    expect(r.issues.some((i) => i.code === 'doc-too-short' && i.severity === 'error')).toBe(true);
  });

  it('偏短但带箭头（60 字内）→ doc-too-short（warning）+ 无 error', () => {
    const r = checkRouteAContract('用户下单 -> 系统校验 -> 支付 -> 发货完成。这个流程结束了。');
    expect(r.valid).toBe(true);
    expect(r.errors).toBe(0);
    expect(r.issues.some((i) => i.code === 'doc-too-short' && i.severity === 'warning')).toBe(true);
  });

  it('无流程信号 → doc-no-flow-signals（warning，不阻断）', () => {
    const r = checkRouteAContract('本系统包含用户管理模块和订单管理模块，负责日常业务运营数据的维护与查询统计工作。');
    expect(r.valid).toBe(true);
    expect(r.issues.some((i) => i.code === 'doc-no-flow-signals')).toBe(true);
  });

  it('健康输入（编号步骤 + 分支连词）→ 通过', () => {
    const text = [
      '1. 用户打开网页并登录账号',
      '2. 系统校验登录状态',
      '3. 如果订单存在，则进入支付；否则返回购物车',
      '4. 支付成功后系统通知商家发货',
      '5. 最后用户确认收货，流程结束',
    ].join('\n');
    const r = checkRouteAContract(text);
    expect(r.valid).toBe(true);
    expect(r.errors).toBe(0);
    expect(r.warnings).toBe(0);
  });

  /* ── Route B ── */
  it('空指令 → instr-empty（error），valid=false', () => {
    const r = checkRouteBContract('   ');
    expect(r.valid).toBe(false);
    expect(r.issues[0]!.code).toBe('instr-empty');
  });

  it('无操作动词 → instr-not-actionable（warning，不阻断）', () => {
    const r = checkRouteBContract('这个图看起来不太对');
    expect(r.valid).toBe(true);
    expect(r.issues.some((i) => i.code === 'instr-not-actionable')).toBe(true);
  });

  it('含明确动作 → 通过', () => {
    const r = checkRouteBContract('在登录节点后面添加一个“校验权限”判断节点');
    expect(r.valid).toBe(true);
    expect(r.issues).toHaveLength(0);
  });

  /* ── 统一入口 + 补信息清单 ── */
  it('checkAiContract 按 mode 分派', () => {
    expect(checkAiContract('route-a', { text: '   ' }).issues[0]!.code).toBe('doc-empty');
    expect(checkAiContract('route-b', { instruction: '   ' }).issues[0]!.code).toBe('instr-empty');
  });

  it('missingFactHints 汇总 error 补信息清单', () => {
    const r = checkRouteAContract('这是很短的输入');
    const hints = missingFactHints(r);
    expect(hints.length).toBeGreaterThan(0);
    // error 已存在，无流程信号降级为 info，不进入清单
    expect(r.issues.find((i) => i.code === 'doc-no-flow-signals')?.severity).toBe('info');
  });

  it('warningHints 只取 warning 项（供透传模型，不含 error/info）', () => {
    // >60 字、无箭头/编号/流程连词 → 仅 doc-no-flow-signals（warning），valid=true
    const r = checkRouteAContract('本系统包含用户管理模块、订单管理模块、库存管理模块与财务报表模块，负责日常业务运营数据的维护、查询与统计工作，同时支持按部门进行数据权限的隔离与审计日志的留存。');
    expect(r.valid).toBe(true);
    expect(r.errors).toBe(0);
    expect(r.warnings).toBe(1);
    const hints = warningHints(r);
    expect(hints).toContain('流程性描述');
    expect(hints).not.toContain('有效内容过短'); // error 项不进 weak hints
  });

  it('warningHints 在无 warning 时返回空串', () => {
    const r = checkRouteAContract('1. 用户打开网页并登录账号\n2. 系统校验登录状态\n3. 如果订单存在，则进入支付；否则返回购物车\n4. 支付成功后系统通知商家发货\n5.最后用户确认收货，流程结束');
    expect(warningHints(r)).toBe('');
  });
});
