import assert from 'node:assert/strict'
import test from 'node:test'
import { mark, scenario } from './scenario.mjs'

const beast = (skills, options = {}) => ({ species: 'pet_shihunshou', skills, ...options })
const stacks = (pet, name) => pet.marks.find(m => m.isActive && !m.isSuppressed && m.baseId === mark(name))?.stack ?? 0
const stages = (pet, stat, sign) => pet.marks.find(m => m.isActive && m.baseId === 'stat_stage_' + stat + '_' + sign)?.stack ?? 0

test('血祭虫扣除80点体力 叠层后蚀虫分裂和魂蚀先后结算 引爆消耗全部蚀附虫', async t => {
  const { a, b, round } = await scenario(t, {
    left: beast(['xuejichong', 'shichongfenlie', 'chonghuanshajie', 'jichongsha']),
    right: beast(['chongjian']),
  })
  const owner = a.activePet
  const target = b.activePet
  await round('xuejichong')
  assert.equal(owner.currentHp, owner.stat.maxHp - 80)
  assert.equal(stacks(target, 'shifuchong'), 5)
  a.currentRage = 100
  await round('shichongfenlie')
  assert.equal(stacks(target, 'shifuchong'), 11)
  await round('jichongsha')
  assert.equal(stacks(target, 'shifuchong'), 11)
  target.currentHp = target.stat.maxHp
  const before = target.currentHp
  await round('chonghuanshajie')
  assert.equal(before - target.currentHp, 330)
  assert.equal(stacks(target, 'shifuchong'), 0)
})

test('血祭虫体力不足不生效 蚀附虫随机获得1至3层 低血量领域伤害按对手最大体力计算', async t => {
  const { a, b, round } = await scenario(t, { left: beast(['xuejichong', 'shifuchong']) })
  const owner = a.activePet
  const target = b.activePet
  assert.equal(stacks(owner, 'chongshilingyu'), 1)
  owner.currentHp = 79
  await round('xuejichong')
  assert.equal(owner.currentHp, 79)
  assert.equal(stacks(target, 'shifuchong'), 0)
  assert.equal(target.stat.maxHp - target.currentHp, Math.min(35, Math.floor(target.stat.maxHp / 16)))
  const hp = target.currentHp
  owner.currentHp = owner.stat.maxHp
  a.currentRage = 100
  await round('shifuchong')
  assert.ok(stacks(target, 'shifuchong') >= 1 && stacks(target, 'shifuchong') <= 3)
  assert.equal(target.currentHp, hp)
})

test('虫群壁垒弱化五项能力两级 在本回合和下回合挡住技能攻击', async t => {
  const { a, round } = await scenario(t, { left: beast(['chongqunbilei']) })
  const owner = a.activePet
  const hp = owner.currentHp
  a.currentRage = 100
  await round('chongqunbilei', 'skill_lizhua')
  for (const stat of ['atk', 'def', 'spa', 'spd', 'spe']) assert.equal(stages(owner, stat, 'down'), 2)
  assert.equal(owner.currentHp, hp)
  assert.equal(stacks(owner, 'chongqunbilei'), 1)
  await round(undefined, 'skill_lizhua')
  assert.equal(owner.currentHp, hp)
  assert.equal(stacks(owner, 'chongqunbilei'), 0)
  await round(undefined, 'skill_lizhua')
  assert.ok(owner.currentHp < hp)
})

test('吞蚀腐虫回复12%至多85点并强化双防 虫净术获得五回合不良免疫', async t => {
  const { a, round } = await scenario(t, { left: beast(['tunshifuchong', 'chongjingshu']) })
  const owner = a.activePet
  owner.currentHp = 100
  a.currentRage = 100
  await round('tunshifuchong')
  assert.equal(owner.currentHp, 100 + Math.min(85, Math.floor(owner.stat.maxHp * 12 / 100)))
  assert.equal(stages(owner, 'def', 'up'), 1)
  assert.equal(stages(owner, 'spd', 'up'), 1)
  await round('chongjingshu')
  assert.ok(owner.marks.some(m => m.isActive && m.baseId === 'mark_mianyibuliang' && m.duration === 4))
})

test('虫蚀领域换场交给下一只精灵屠龙士气', async t => {
  const reserve = { species: 'pet_xiuxiu', skills: ['skill_lizhua'] }
  const { a, round } = await scenario(t, { left: beast(['shifuchong'], { reserve: [reserve] }) })
  await round('switch')
  assert.equal(a.activePet, a.team[1])
  assert.equal(stacks(a.activePet, 'tulongshiqi'), 1)
  assert.equal(stacks(a.activePet, 'chongshilingyu'), 0)
  await round('switch')
  assert.equal(stacks(a.activePet, 'chongshilingyu'), 1)
})

test('虫群壁垒遇到最低能力时不再抵挡技能伤害', async t => {
  const { a, round } = await scenario(t, { left: beast(['chongqunbilei']) })
  const owner = a.activePet
  for (let i = 0; i < 3; i++) {
    a.currentRage = 100
    await round('chongqunbilei')
  }
  assert.equal(stages(owner, 'atk', 'down'), 6)
  const hp = owner.currentHp
  await round('chongqunbilei', 'skill_lizhua')
  assert.ok(owner.currentHp < hp)
  assert.equal(stacks(owner, 'chongqunbilei'), 0)
})

test('嗜血蛰击按本击实际伤害回复 先出手四分之一 后出手二分之一', async t => {
  for (const [level, opponentLevel, divisor] of [[100, 90, 4], [90, 100, 2]]) {
    const { a, b, round } = await scenario(t, {
      left: beast(['shixuezheji'], { level }),
      right: beast(['chongjian'], { level: opponentLevel }),
      seed: 'drain-parasite',
    })
    const owner = a.activePet
    const target = b.activePet
    const before = owner.stat.maxHp - 130
    owner.currentHp = before
    a.currentRage = 100
    await round('shixuezheji', 'chongjian')
    const damage = target.stat.maxHp - target.currentHp
    assert.ok(damage > 0)
    assert.equal(owner.currentHp - before, Math.floor(damage / divisor))
  }
})

test('低等级的巨钳虫腕和蚀神分别造成至少100和200点技能伤害', async t => {
  const { a, b, round } = await scenario(t, {
    left: beast(['juqianchongwan', 'shishen'], { level: 60 }),
    right: beast(['chongjian']),
  })
  for (const [move, floor] of [['juqianchongwan', 100], ['shishen', 200]]) {
    const before = b.activePet.currentHp
    a.currentRage = 100
    await round(move)
    assert.equal(before - b.activePet.currentHp, floor)
  }
})

test('蚀附虫留在原目标身上，换回后仍可引爆', async t => {
  const { a, b, round } = await scenario(t, {
    left: beast(['xuejichong', 'chonghuanshajie']),
    right: beast(['chongjian'], { reserve: [{ species: 'pet_xiuxiu', skills: ['skill_qili'] }] }),
  })
  const target = b.activePet
  await round('xuejichong')
  await round(undefined, 'switch')
  assert.equal(stacks(target, 'shifuchong'), 5)
  assert.equal(stacks(b.activePet, 'shifuchong'), 0)
  await round(undefined, 'switch')
  assert.equal(b.activePet, target)
  const before = target.currentHp
  a.currentRage = 100
  await round('chonghuanshajie')
  assert.equal(before - target.currentHp, 150)
  assert.equal(stacks(target, 'shifuchong'), 0)
})
