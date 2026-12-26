import assert from 'node:assert/strict'
import { test } from 'node:test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

// The pinned SDK only supports singles. Run against a built doubles engine.
const root = process.env.ARCADIA_WORKSPACE
assert.ok(root, 'Set ARCADIA_WORKSPACE to a built Arcadia checkout')
const load = file => import(pathToFileURL(resolve(root, 'packages', file)))
const { prepareContentPack, cancelled, setGlobalLogger } = await load('content-dev/dist/testing.js')
const { prepareSandboxContent } = await load('battle/dist/sandbox-effects.js')

test('重力场只禁止印记持有者换场', async t => {
  setGlobalLogger({ debug() {}, info() {}, warn() {}, error: console.error })
  const project = await prepareContentPack(process.cwd(), { environmentId: 'verification' })
  t.after(() => project.dispose())
  const sandbox = await prepareSandboxContent(project.environment.sandbox, {
    skillParameters: project.effectiveRules.skillParameters,
  })
  t.after(() => sandbox.dispose())
  const stats = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }
  const member = (name, species = 'pet_dilan') => ({
    name,
    species,
    level: 100,
    nature: 'Hardy',
    ivs: stats,
    evs: stats,
    skills: ['skill_paida'],
  })
  for (const slot of [0, 1]) {
    await t.test(slot === 0 ? '主位持有' : '副位持有', async () => {
      sandbox.beginSession()
      const [a, b] = sandbox.content.parsePlayers([
        { name: 'A', team: [member('front'), member('rear'), member('reserve1'), member('reserve2')] },
        { name: 'B', team: [member('enemy'), member('partner')] },
      ])
      const battle = sandbox.content.createBattle(a, b, {
        format: 'doubles',
        timerConfig: { enabled: false },
        opening: {
          pets: { [a.team[slot].id]: { marks: [{ baseId: 'southern-soul-beasts-community:mark_zhonglichang' }] } },
        },
      })
      const running = battle.startBattle().catch(cancelled)
      try {
        await battle.waitForInputReady()
        assert.equal(battle.format, 'doubles')
        for (const [i, pet] of a.team.slice(0, 2).entries()) {
          const blocked = i === slot
          const choices = battle.getAvailableSelection(a.id)
          assert.equal(
            choices.some(c => c.type === 'switch-pet'),
            !blocked,
            pet.name,
          )
          const swap = { type: 'switch-pet', player: a.id, actor: pet.id, pet: a.team[i + 2].id }
          assert.equal(battle.setSelection(swap), !blocked, pet.name)
          if (blocked) assert.ok(battle.setSelection(choices.find(c => c.type === 'use-skill')))
        }
      } finally {
        await battle.cleanup()
        await running
        sandbox.endSession()
      }
    })
  }
})
