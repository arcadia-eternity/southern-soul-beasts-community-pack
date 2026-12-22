import assert from 'node:assert/strict'
import test from 'node:test'
import { mark, scenario } from './scenario.mjs'

const beast = (skills, options = {}) => ({ species: 'pet_tonghunshou', skills, ...options })
const active = (pet, id) => pet.marks.find(m => m.isActive && !m.isSuppressed && m.baseId === id)
const has = (pet, name) => Boolean(active(pet, mark(name)))

test('风瞳领域按当前体力调整速度并在换宠时继承', async t => {
  const { a, round } = await scenario(t, { left: beast(['tafeng'], { reserve: [{ species: 'pet_xiuxiu', skills: ['skill_qili'] }] }) })
  const owner = a.activePet
  const base = owner.stat.spe
  assert.ok(has(owner, 'fengtonglingyu'))
  owner.currentHp = Math.floor(owner.stat.maxHp / 2) - 1
  assert.ok(Math.abs(owner.stat.spe - base * 1.15) < 1)
  owner.currentHp = owner.stat.maxHp
  assert.equal(owner.stat.spe, base)
  await round('switch')
  const ally = a.activePet
  assert.ok(has(ally, 'fengtonglingyu'))
  const speed = ally.stat.spe
  ally.currentHp = 100
  assert.ok(Math.abs(ally.stat.spe - speed * 1.15) < 1)
})

test('逆流风降低实际速度 双防弱化和踏风在技能命中时结算', async t => {
  const { a, b, round } = await scenario(t, { left: beast(['niliufeng', 'tafeng', 'tongli']) })
  const speed = b.activePet.stat.spe
  a.currentRage = 100
  await round('niliufeng')
  assert.ok(has(b.activePet, 'niliufeng'))
  assert.ok(Math.abs(b.activePet.stat.spe - speed * 0.75) < 1)
  await round('tongli')
  for (const stat of ['def','spd']) assert.equal(active(b.activePet, 'stat_stage_'+stat+'_down')?.stack, 1)
  await round('tafeng')
  assert.equal(active(a.activePet, 'stat_stage_spe_up')?.stack, 1)
})

test('狂风潮保留风瞳领域的速度加成，忽略踏风的速度等级', async t => {
  const { a, b, round, events } = await scenario(t, { left: beast(['tafeng', 'kuangfengchao']) })
  const owner = a.activePet
  a.currentRage = 100
  owner.attributeSystem.updateBaseValue('spe', 320)
  owner.currentHp = 100
  const speed = owner.stat.spe
  assert.ok(speed > 320)
  await round('tafeng')
  assert.ok(owner.stat.spe > speed)
  owner.skills.find(move => move.baseId.endsWith('skill_kuangfengchao')).sureHit = true
  await round('kuangfengchao')
  const hit = events.find(event => event.type === 'DAMAGE' && event.data.target === b.activePet.id)
  assert.ok(hit.data.result.trace.some(step => step.kind === 'modifier' && step.after - step.before === Math.floor(speed / 4)))
})

test('两种风势互斥 负先制使飓风啸按伤害回复 四分之一只结算一次', async t => {
  const { a, b, round } = await scenario(t, { left: beast(['qiangjingfeng', 'jufengjuan', 'jufengxiao']) })
  const owner = a.activePet
  a.currentRage = 100
  await round('qiangjingfeng')
  assert.ok(has(owner, 'qiangjingfeng'))
  await round('jufengjuan')
  assert.equal(has(owner, 'qiangjingfeng'), false)
  assert.ok(has(owner, 'jufengxiao'))
  owner.currentHp = 100
  const hp = b.activePet.currentHp
  await round('jufengxiao', 'skill_qili')
  const damage = hp - b.activePet.currentHp
  assert.ok(damage > 0)
  assert.equal(owner.currentHp, 100 + Math.floor(damage / 4))
  await round()
  await round()
  assert.equal(has(owner, 'jufengxiao'), false)
})

test('先手恢复25体力并由强劲强化特攻', async t => {
  const { a, round } = await scenario(t, { left: beast(['qiangjin']), right: { species:'pet_xiuxiu', level:75, skills:['skill_qili'] } })
  a.currentRage = 100
  a.activePet.currentHp = 100
  await round('qiangjin','skill_qili')
  assert.equal(a.activePet.currentHp,125)
  assert.equal(active(a.activePet,'stat_stage_spa_up')?.stack,1)
})

test('飓风龙卷只施加环境提供的基础包干裂，不再注册同名魂兽印记', async t => {
  const { a, b, round, project, events } = await scenario(t, { left: beast(['jufenglongjuan']) })
  const definitions = project.environment.data.marks.filter(m => m.id === 'mark_ganlie' || m.id === mark('ganlie'))
  assert.deepEqual(definitions.map(m => m.id), ['mark_ganlie'])
  const target = b.activePet
  target.attributeSystem.updateBaseValue('maxHp', 10000)
  target.currentHp = target.stat.maxHp
  a.currentRage = 100
  await round('jufenglongjuan')
  const applied = events.filter(e => e.type === 'MARK_APPLY' && e.data.target === target.id &&
    [mark('ganlie'), 'mark_ganlie'].includes(e.data.baseMarkId))
  assert.deepEqual(applied.map(e => e.data.baseMarkId), ['mark_ganlie'])
  assert.ok(active(target, 'mark_ganlie'))
  assert.equal(has(target, 'ganlie'), false)
})

test('风系免疫干裂', async t => {
  const { a, b, round } = await scenario(t, { left: beast(['jufenglongjuan']), right: beast(['tafeng']) })
  a.currentRage = 100
  await round('jufenglongjuan')
  assert.equal(active(b.activePet, 'mark_ganlie'), undefined)
  assert.equal(has(b.activePet, 'ganlie'), false)
})
