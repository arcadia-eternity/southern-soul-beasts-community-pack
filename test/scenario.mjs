import assert from 'node:assert/strict'
import { after } from 'node:test'
import { AttackTargetOpinion, cancelled, nextTurn, prepareContentPack, setGlobalLogger } from '@arcadia-eternity/content-sdk/testing'

const namespace = 'southern-soul-beasts-community:'
function qualify(prefix, name) {
  if (name.includes(':')) return name
  return namespace + (name.startsWith(prefix) ? name : prefix + name)
}
export const skill = name => qualify('skill_', name)
export const mark = name => qualify('mark_', name)
setGlobalLogger({ debug() {}, info() {}, warn() {}, error() {} })
let prepared
export const project = () => prepared ??= prepareContentPack(process.cwd(), { environmentId: 'verification' })
after(async () => { if (prepared) await prepared.then(pack => pack.dispose(), () => {}) })

export async function scenario(t, { left, right = { species: 'pet_xiuxiu', skills: ['skill_qili', 'skill_lizhua'] }, seed = 'southern-soul-beasts' }) {
  const pack = await project()
  const players = pack.defaultPlayers()
  function createPet(template, opts) {
    const species = pack.environment.data.species.find(row => row.id === opts.species || row.id === namespace + opts.species)
    assert.ok(species, opts.species)
    const skills = opts.skills.map(name => {
      const choices = [name, skill(name), 'skill_' + name]
      return species.learnable_skills.find(row => choices.includes(row.skill_id))?.skill_id ?? name
    })
    return {
      ...template, id: undefined, name: species.id, level: opts.level ?? 100,
      species: species.id, skills,
      ability: opts.ability === undefined ? species.ability?.[0] : opts.ability,
      emblem: opts.emblem === undefined ? species.emblem?.[0] : opts.emblem,
      ...(opts.evs && { evs: opts.evs }), ...(opts.ivs && { ivs: opts.ivs }),
    }
  }
  for (const [i, side] of [left, right].entries()) {
    const template = players[i].team[0]
    players[i].team = [side, ...(side.reserve ?? [])].map(opts => createPet(template, opts))
  }
  const battle = await pack.createBattle(seed, { players, runtimeIds: true })
  const events = []
  battle.registerListener(event => events.push(event))
  const running = battle.startBattle().catch(cancelled)
  t.after(async () => {
    await battle.cleanup()
    await running
    assert.deepEqual(events.filter(event => ['EFFECT_APPLY_FAIL', 'ERROR'].includes(event.type)), [])
  })
  await battle.waitForInputReady()
  const { playerA: a, playerB: b } = battle
  async function round(leftSkill, rightSkill) {
    const next = nextTurn(battle)
    for (const [player, name] of [[a, leftSkill], [b, rightSkill]]) {
      let action
      if (name === undefined || name === null) {
        player.setDisabledSelections(player.getAvailableSkills())
        action = { type: 'do-nothing', player: player.id }
      } else if (name === 'switch') {
        action = { type: 'switch-pet', player: player.id, pet: player.team.find(pet => pet !== player.activePet && pet.currentHp > 0).id }
      } else {
        const chosen = player.activePet.skills.find(move => [name, skill(name), 'skill_' + name].includes(move.baseId))
        assert.ok(chosen, name)
        action = { type: 'use-skill', player: player.id, skill: chosen.id, target: chosen.base.target ?? AttackTargetOpinion.opponent }
      }
      assert.equal(battle.setSelection(action), true, JSON.stringify(action))
      if (name === undefined || name === null) player.setDisabledSelections([])
    }
    await next
  }
  return { a, b, battle, round, events, project: pack }
}
