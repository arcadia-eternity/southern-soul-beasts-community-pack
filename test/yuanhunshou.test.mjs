import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mark, scenario } from './scenario.mjs'

const yuan = (skills, extra = {}) => ({ species: 'pet_yuanhunshou', skills, ...extra })
const xiuxiu = { species: 'pet_xiuxiu', skills: ['skill_qili', 'skill_lizhua'] }
const find = (pet, id) => pet.marks.find(item => item.baseId === id && item.isActive)
const hasStage = (pet, id, level) => pet.marks.some(item => item.baseId === id && item.isActive && item.level === level)

test('复合力场按场强施加麻痹和重力场，封锁换宠选项', async t => {
  const { a, b, battle, round } = await scenario(t, {
    left: yuan(['fuhelichang', 'dianchangli', 'zhonglichang']),
    right: { ...xiuxiu, reserve: [xiuxiu] },
  })
  const pet = a.activePet
  assert.ok(find(pet, mark('nianlilingyu')))
  await round('fuhelichang')
  const strength = find(pet, mark('fuhelichang')).stack
  assert.ok(strength >= 1 && strength <= 4)
  a.currentRage = 100
  await round('dianchangli')
  const paralysis = find(b.activePet, 'mark_mabi')
  assert.ok(paralysis)
  assert.ok([strength * 2, strength * 2 - 1].includes(paralysis.duration))
  const nextStrength = find(pet, mark('fuhelichang')).stack
  await round('zhonglichang')
  assert.equal(find(b.activePet, mark('zhonglichang')).duration, nextStrength)
  assert.equal(battle.setSelection({ type: 'switch-pet', player: b.id, pet: b.team[1].id }), false)
})

test('扭曲力场跟随无伤出招转移，曲速跳跃反转持有者双防并在回合末清场', async t => {
  const { a, b, round } = await scenario(t, { left: yuan(['niuqulichang', 'zhonglichang', 'qusutiaoyue']) })
  a.currentRage = 100
  await round('niuqulichang')
  assert.ok(find(a.activePet, mark('niuqulichang')))
  await round('zhonglichang')
  assert.ok(find(b.activePet, mark('niuqulichang')))
  await round('qusutiaoyue')
  assert.ok(find(a.activePet, 'stat_stage_def_down'))
  assert.ok(find(a.activePet, 'stat_stage_spd_down'))
  assert.ok(hasStage(b.activePet, 'stat_stage_def_down', 1))
  assert.ok(hasStage(b.activePet, 'stat_stage_spd_down', 1))
  assert.equal(find(b.activePet, mark('niuqulichang')), undefined)
  assert.equal(find(a.activePet, mark('niuqulichang')), undefined)
})

test('意念拳与意念弹分别吸收对应物防和特防强化', async t => {
  const { a, b, round } = await scenario(t, {
    left: yuan(['yinianquan', 'yiniandan', 'qusutiaoyue']),
    right: yuan(['niuqulichang', 'zhonglichang', 'yinianquan', 'yiniandan']),
  })
  a.currentRage = b.currentRage = 100
  await round(undefined, 'niuqulichang')
  await round(undefined, 'zhonglichang')
  assert.ok(find(a.activePet, mark('niuqulichang')))
  await round('qusutiaoyue')
  assert.ok(hasStage(a.activePet, 'stat_stage_def_down', 1))
  assert.ok(hasStage(a.activePet, 'stat_stage_spd_down', 1))
  await round(undefined, 'yinianquan')
  assert.equal(hasStage(a.activePet, 'stat_stage_def_down', 1), false)
  assert.equal(find(a.activePet, 'stat_stage_def_down'), undefined)
  assert.equal(find(b.activePet, 'stat_stage_def_down'), undefined)
  assert.ok(hasStage(a.activePet, 'stat_stage_spd_down', 1))
  await round(undefined, 'yiniandan')
  assert.equal(hasStage(a.activePet, 'stat_stage_spd_down', 1), false)
  assert.equal(find(a.activePet, 'stat_stage_spd_down'), undefined)
  assert.equal(find(b.activePet, 'stat_stage_spd_down'), undefined)
})

test('适应力场与念力领域换场继承，复合力场随换场解除', async t => {
  const { a, round } = await scenario(t, {
    left: yuan(['shiyinglichang', 'fuhelichang'], { reserve: [xiuxiu] }),
  })
  a.currentRage = 100
  await round('shiyinglichang')
  await round('fuhelichang')
  const remaining = find(a.activePet, mark('shiyinglichang')).duration
  await round('switch')
  assert.ok(find(a.activePet, mark('nianlilingyu')))
  assert.equal(find(a.activePet, mark('shiyinglichang')).duration, remaining - 1)
  assert.equal(find(a.activePet, mark('fuhelichang')), undefined)
})
