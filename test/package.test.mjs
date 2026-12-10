import assert from 'node:assert/strict'
import test from 'node:test'
import { project, scenario } from './scenario.mjs'

const ns = 'southern-soul-beasts-community'
test('安装包只含三只南半球魂兽 形态与技能表现均使用远程资源', async () => {
  const pack = await project()
  const records = pack.environment.data.species.filter(pet => pet.id.startsWith(ns + ':'))
  assert.deepEqual(records.map(pet => pet.num).sort(), [739, 740, 741])
  const presentation = pack.environment.presentation.find(p => p.namespace === ns).manifest
  assert.ok(presentation.resources.length > 0)
  assert.ok(presentation.resources.every(r => r.kind === 'http' && r.source.startsWith('https://')))
  const covers = new Set(['workshop-cover.png', 'workshop-cover-thumb.png'])
  for (const file of pack.files) {
    if (!covers.has(file)) assert.doesNotMatch(file, /\.(png|jpe?g|gif|webp|mp3|wav|swf)$/i)
  }
  for (const pet of records) {
    assert.equal(pet.learnable_skills.length, 17)
    assert.deepEqual(pet.learnable_skills.filter(skill => skill.hidden).map(skill => skill.level), [60, 60, 60, 60])
    const binding = presentation.bindings.find(b => b.target.kind === 'species' && ns + ':' + b.target.id === pet.id)
    assert.ok(binding.icon && binding.portrait && binding.cry && binding.battle.source && binding.battle.fallback)
    for (const { skill_id } of pet.learnable_skills) {
      const move = presentation.bindings.find(b => b.target.kind === 'skills' && ns + ':' + b.target.id === skill_id)
      assert.ok(move?.sfx && move?.vfx, skill_id)
    }
  }
})

test('低等级原魂兽用原神攻击抗超能目标时实际造成200点伤害', async t => {
  const { a, b, round } = await scenario(t, {
    left: { species: 'pet_yuanhunshou', skills: ['yuanshen'], level: 60 },
    right: { species: 'pet_yuanhunshou', skills: ['fuhelichang'] },
  })
  a.currentRage = 100
  const hp = b.activePet.currentHp
  await round('yuanshen')
  assert.equal(hp - b.activePet.currentHp, 200)
})
