import {
  defineCodeEffect,
  numberParam,
  BaseStatLevelMark,
  conditions,
  defineEffectState,
  EffectTrigger as T,
  ops,
  selectFrom,
  stageLevel,
  targets,
  values,
  type EffectModuleContext as Content,
  type NativeEffectContext as Frame,
  type Pet,
} from '@arcadia-eternity/content-sdk'
import { effect } from '@arcadia-eternity/battle/effect-loading'
import type { CodeEffectModuleContext, NativeEffectTrigger } from '@arcadia-eternity/battle/authoring'

const compound = 'mark_fuhelichang'
const warp = 'mark_niuqulichang'
const mental = 'mark_nianlilingyu'
const resisted = ['Bug', 'Electric', 'Ground', 'Psychic', 'Light', 'Trait', 'ElfKing', 'Ancient']

function mark(content: Content, id: string, local = true) {
  const prototype = content.marks.get(local ? content.id(id) : id)
  if (!prototype) throw new Error('Missing mark ' + id)
  return prototype
}

function activeMark(pet: Pet | undefined, id: string) {
  return pet?.marks.find(m => m.baseId === id && m.isActive && !m.isSuppressed)
}

function strength(pet: Pet, content: Content) {
  return activeMark(pet, content.id(compound))?.stack ?? 0
}

function absorb(ctx: Frame<T.BeforeHit>, stat: 'def' | 'spd') {
  const target = ctx.parent.actualTarget
  if (conditions.selfUsesSkill(ctx) && target)
    ops.transferStatStages(selectFrom([target]).first(), { stats: [stat], strategy: 'positive' })(ctx, [ctx.parent.pet])
}

@effect({ id: 'absorb-defense', sourceKind: 'skill' })
export class AbsorbDefense {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('absorb-defense'),
      sourceKind: 'skill',
      triggers: [T.BeforeHit],
      operations: ['transferStatStages'],
      apply(ctx) {
        absorb(ctx, 'def')
      },
    })
  }
}

@effect({ id: 'absorb-special-defense', sourceKind: 'skill' })
export class AbsorbSpecialDefense {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('absorb-special-defense'),
      sourceKind: 'skill',
      triggers: [T.BeforeHit],
      operations: ['transferStatStages'],
      apply(ctx) {
        absorb(ctx, 'spd')
      },
    })
  }
}

@effect({ id: 'grant-compound-field', sourceKind: 'skill' })
export class GrantCompound {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('grant-compound-field'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.ownerPet.apply(ops.addMark(mark(content, compound), { stack: values.randomInt(1, 4) })),
    })
  }
}

@effect({ id: 'compound-field-strength', sourceKind: 'petMark' })
export class CompoundField {
  static create({ id, sdk }: CodeEffectModuleContext) {
    return sdk.defineNativeBehavior({
      id: id('compound-field-strength'),
      sourceKind: 'petMark',
      parameters: {},
      build({ effectId }) {
        const attackSpeed = sdk.defineEffectState({
          id: id('compound-attack-speed'),
          type: 'number',
          default: 0,
        })
        const bindingValue = sdk.values.effectState(attackSpeed).capture({ key: 'percent', scope: 'binding' })
        const speedBinding = sdk.ops.bindAttribute({
          key: 'compound-attack-speed',
          attribute: 'spe',
          operation: 'percent',
          value: bindingValue,
          lifetime: 'sourceMark',
          missing: 'detach',
        })
        return sdk.defineEffect<NativeEffectTrigger>({
          id: effectId,
          operations: [
            { operation: 'bindAttribute', target: 'self' },
            { operation: 'addStacks', target: 'self' },
            { operation: 'consumeStacks', target: 'self' },
          ],
          markRelations: [
            { operation: 'modify', target: 'self', markId: id(compound) },
            { operation: 'consume', target: 'self', markId: id(compound) },
          ],
          triggers: [sdk.EffectTrigger.BeforeSort, sdk.EffectTrigger.TurnEnd],
          bindings: { 'compound-attack-speed': bindingValue },
          apply(ctx) {
            const field = ctx.read(sdk.targets.sourceMark.first())
            if (ctx.trigger === sdk.EffectTrigger.BeforeSort) {
              if (!sdk.conditions.ownerUsesSkill(ctx)) return
              ctx.ops.setEffectState(attackSpeed, ctx.parent.category === 'Status' ? 0 : (field?.stack ?? 0))
              sdk.targets.ownerPet.apply(speedBinding)(ctx)
              return
            }
            if (!field || !sdk.conditions.ownerIsActive(ctx)) return
            ctx.ops.setEffectState(attackSpeed, 0)
            sdk.targets.ownerPet.apply(speedBinding)(ctx)
            const delta = ctx.read(sdk.values.randomInt(1, 4)) - field.stack
            if (delta > 0) sdk.ops.addStacks(delta)(ctx, [field])
            if (delta < 0) sdk.ops.consumeStacks(-delta)(ctx, [field])
          },
        })
      },
    })
  }
}

function paralyze(ctx: Frame<T.OnHit>, content: Content, inverse: boolean) {
  const target = ctx.parent.actualTarget
  if (!conditions.selfUsesSkill(ctx) || !target || resisted.includes(target.element)) return
  const n = strength(ctx.parent.pet, content)
  const duration = inverse ? 8 - 2 * n : 2 * n
  if (n > 0 && duration > 0) ops.addMark(mark(content, 'mark_mabi', false), { duration })(ctx, [target])
}

@effect({ id: 'paralyze-by-strength', sourceKind: 'skill' })
export class ParalyzeByStrength {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('paralyze-by-strength'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      operations: [{ operation: 'addMark', target: 'skillTarget' }],
      markRelations: [
        { operation: 'check', target: 'self', markId: content.id('mark_fuhelichang') },
        { operation: 'add', target: 'skillTarget', markId: 'mark_mabi' },
      ],
      apply(ctx) {
        paralyze(ctx, content, false)
      },
    })
  }
}

@effect({ id: 'paralyze-by-inverse-strength', sourceKind: 'skill' })
export class ParalyzeByInverseStrength {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('paralyze-by-inverse-strength'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      operations: [{ operation: 'addMark', target: 'skillTarget' }],
      markRelations: [
        { operation: 'check', target: 'self', markId: content.id('mark_fuhelichang') },
        { operation: 'add', target: 'skillTarget', markId: 'mark_mabi' },
      ],
      apply(ctx) {
        paralyze(ctx, content, true)
      },
    })
  }
}

@effect({ id: 'grant-warp-field', sourceKind: 'skill' })
export class GrantWarp {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('grant-warp-field'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.ownerPet.apply(ops.addMark(mark(content, warp))),
    })
  }
}

// Remember whether this field was present at the start of the cast. A newly cast
// field must not transfer immediately merely because its own skill dealt no damage.
const triggeredDrops = defineEffectState({
  id: 'southern-soul-beasts-community:warp-rolled-drops',
  type: 'string',
  default: '',
})

// The base package names its unconditional, one-stat chance effects by their
// actual behavior. Conditional drops must retain their own eligibility checks.
const singleStageDrop = /^effect_skill_reduce_opponent_(atk|def|spa|spd|spe)_1_stage_[0-9]+_percent$/
type Stage = 'atk' | 'def' | 'spa' | 'spd' | 'spe'

function guaranteeMissedDrops(ctx: Frame<T.BeforeHit> | Frame<T.OnHit>) {
  if (!conditions.ownerIsSkillTarget(ctx)) return
  const seen = ctx.getEffectState(triggeredDrops).split('|')
  const target = ctx.parent.actualTarget
  ctx.ops.setEffectState(triggeredDrops, '')
  if (!target) return
  for (const entry of ctx.parent.skill.effects) {
    const match = singleStageDrop.exec(entry.id)
    if (match && entry.trigger === ctx.trigger && !seen.includes(entry.id))
      ops.changeStatStage(match[1] as Stage, -1)(ctx, [target])
  }
}

const warpCast = defineEffectState({ id: 'southern-soul-beasts-community:warp-cast', type: 'string', default: '' })

@effect({ id: 'warped-stage-changes', sourceKind: 'petMark', priority: -50 })
export class WarpedField {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('warped-stage-changes'),
      sourceKind: 'petMark',
      priority: -50,
      triggers: [T.AfterUseSkillCheck, T.OnBeforeAddMark, T.BeforeHit, T.OnHit, T.OnDamage, T.SkillUseEnd],
      markRelations: [
        { operation: 'transfer', from: 'self', target: 'opponent', markId: content.id(warp) },
        { operation: 'remove', target: 'self', markId: content.id(warp) },
      ],
      operations: [
        'setStatLevelMarkLevel',
        { operation: 'removeMark', target: 'self' },
        { operation: 'transferMarks', target: 'opponent' },
      ],
      apply(ctx) {
        if (ctx.trigger === T.AfterUseSkillCheck) return WarpedField.begin(ctx)
        if (ctx.trigger === T.OnBeforeAddMark) return WarpedField.invert(ctx)
        if (ctx.trigger === T.BeforeHit) return WarpedField.guaranteeBeforeDamage(ctx)
        if (ctx.trigger === T.OnHit) return WarpedField.guaranteeAfterDamage(ctx)
        if (ctx.trigger === T.OnDamage) return WarpedField.break(ctx)
        if (ctx.trigger === T.SkillUseEnd) return WarpedField.pass(ctx)
      },
    })
  }

  static begin(ctx: Frame<T.AfterUseSkillCheck>) {
    if (conditions.ownerIsActive(ctx)) ctx.ops.setEffectState(warpCast, ctx.parent.skill.id)
  }

  static invert(ctx: Frame<T.OnBeforeAddMark>) {
    const base = ctx.parent.baseMark
    if (!conditions.ownerReceivesMark(ctx) || !(base instanceof BaseStatLevelMark)) return
    const origin = ctx.parent.parent.effect?.id
    if (origin && singleStageDrop.test(origin))
      ctx.ops.setEffectState(triggeredDrops, ctx.getEffectState(triggeredDrops) + '|' + origin)
    ops.setStatLevelMarkLevel(stageLevel(-base.initialLevel))(ctx, [ctx.parent])
  }

  static guaranteeBeforeDamage(ctx: Frame<T.BeforeHit>) {
    guaranteeMissedDrops(ctx)
  }

  static guaranteeAfterDamage(ctx: Frame<T.OnHit>) {
    guaranteeMissedDrops(ctx)
  }

  static break(ctx: Frame<T.OnDamage>) {
    if (conditions.selfBeDamaged(ctx) && ctx.parent.origin.trigger !== 'effect' && ctx.parent.effectiveness > 1)
      targets.sourceMark.apply(ops.removeMark())(ctx)
  }

  static pass(ctx: Frame<T.SkillUseEnd>) {
    if (ctx.getEffectState(warpCast) !== ctx.parent.skill.id || !conditions.ownerIsActive(ctx)) return
    ctx.ops.setEffectState(warpCast, '')
    if (!ctx.parent.damageSummary?.totalHpLoss)
      targets.opponentActive.apply(ops.transferMarks(targets.sourceMark.all()))(ctx)
  }
}

@effect({ id: 'trap-by-strength', sourceKind: 'skill' })
export class TrapByStrength {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('trap-by-strength'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      operations: [{ operation: 'addMark', target: 'skillTarget' }],
      markRelations: [
        { operation: 'check', target: 'self', markId: content.id('mark_fuhelichang') },
        { operation: 'check', target: 'skillTarget', markId: content.id('mark_niuqulichang') },
        { operation: 'add', target: 'skillTarget', markId: content.id('mark_zhonglichang') },
      ],
      apply(ctx) {
        const target = ctx.parent.actualTarget
        if (!conditions.selfUsesSkill(ctx) || !target) return
        const duration = strength(ctx.parent.pet, content) * (activeMark(target, content.id(warp)) ? 2 : 1)
        if (duration) ops.addMark(mark(content, 'mark_zhonglichang'), { duration })(ctx, [target])
      },
    })
  }
}

@effect({ id: 'block-living-switch', sourceKind: 'petMark' })
export class BlockLivingSwitch {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('block-living-switch'),
      sourceKind: 'petMark',
      triggers: [T.OnDetermineSelections],
      operations: ['disableSelections'],
      apply(ctx) {
        const pet = ctx.read(targets.ownerPet.first())
        const event: typeof ctx.parent & { pet?: Pet } = ctx.parent
        if (pet && pet.currentHp > 0 && (event.pet ?? event.player.activePet) === pet)
          ctx.ops.disableSelections(choice => choice.type === 'switch-pet')
      },
    })
  }
}

function raiseOnField(ctx: Frame<T.BeforeHit>, content: Content, paralyzed: 'atk' | 'spd', warped: 'def' | 'spa') {
  if (!conditions.selfUsesSkill(ctx)) return
  const target = ctx.parent.actualTarget
  if (activeMark(target, 'mark_mabi')) ops.changeStatStage(paralyzed, 1)(ctx, [ctx.parent.pet])
  if (activeMark(target, content.id(warp))) ops.changeStatStage(warped, 1)(ctx, [ctx.parent.pet])
}

@effect({ id: 'raise-physical-stages-by-field', sourceKind: 'skill' })
export class RaisePhysical {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('raise-physical-stages-by-field'),
      sourceKind: 'skill',
      triggers: [T.BeforeHit],
      operations: [
        { operation: 'changeStatStage', target: 'self', stat: 'atk', direction: 'up' },
        { operation: 'changeStatStage', target: 'self', stat: 'def', direction: 'up' },
      ],
      markRelations: [
        { operation: 'check', target: 'skillTarget', markId: 'mark_mabi' },
        { operation: 'check', target: 'skillTarget', markId: content.id('mark_niuqulichang') },
      ],
      apply(ctx) {
        raiseOnField(ctx, content, 'atk', 'def')
      },
    })
  }
}

@effect({ id: 'raise-special-stages-by-field', sourceKind: 'skill' })
export class RaiseSpecial {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('raise-special-stages-by-field'),
      sourceKind: 'skill',
      triggers: [T.BeforeHit],
      operations: [
        { operation: 'changeStatStage', target: 'self', stat: 'spd', direction: 'up' },
        { operation: 'changeStatStage', target: 'self', stat: 'spa', direction: 'up' },
      ],
      markRelations: [
        { operation: 'check', target: 'skillTarget', markId: 'mark_mabi' },
        { operation: 'check', target: 'skillTarget', markId: content.id('mark_niuqulichang') },
      ],
      apply(ctx) {
        raiseOnField(ctx, content, 'spd', 'spa')
      },
    })
  }
}

@effect({ id: 'roll-offenses-by-strength', sourceKind: 'skill' })
export class RollOffenses {
  static create(content: Content) {
    const attackChance = numberParam({ default: 60, role: 'triggerChance', tags: ['skill_effect_probability'] })
    const specialChance = numberParam({ default: 60, role: 'triggerChance', tags: ['skill_effect_probability'] })
    return defineCodeEffect({
      id: content.id('roll-offenses-by-strength'),
      sourceKind: 'skill',
      parameters: { attackChance, specialChance },
      triggers: [T.BeforeHit],
      operations: [
        {
          operation: 'changeStatStage',
          target: 'self',
          stat: 'atk',
          direction: 'up',
          parameters: { triggerChance: attackChance },
        },
        {
          operation: 'changeStatStage',
          target: 'self',
          stat: 'spa',
          direction: 'up',
          parameters: { triggerChance: specialChance },
        },
      ],
      markRelations: [{ operation: 'check', target: 'self', markId: content.id('mark_fuhelichang') }],
      apply(ctx) {
        if (!conditions.selfUsesSkill(ctx)) return
        const rolls = 1 + strength(ctx.parent.pet, content)
        for (let i = 0; i < rolls; i++) {
          if (conditions.chance(attackChance)(ctx)) ops.changeStatStage('atk', 1)(ctx, [ctx.parent.pet])
          if (conditions.chance(specialChance)(ctx)) ops.changeStatStage('spa', 1)(ctx, [ctx.parent.pet])
        }
      },
    })
  }
}

@effect({ id: 'grant-adaptive-field', sourceKind: 'skill' })
export class GrantAdaptive {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('grant-adaptive-field'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.ownerPet.apply(ops.addMark(mark(content, 'mark_shiyinglichang'))),
    })
  }
}

@effect({ id: 'shorten-received-status', sourceKind: 'petMark' })
export class ShortenReceivedStatus {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('shorten-received-status'),
      sourceKind: 'petMark',
      triggers: [T.OnBeforeAddMark],
      operations: ['disableContext', 'setMarkDuration'],
      markRelations: [{ operation: 'modify', target: 'self', mark: { tag: 'exceptional' } }],
      apply(ctx) {
        if (!conditions.ownerReceivesMark(ctx) || !ctx.parent.baseMark.tags.includes('exceptional')) return
        if (ctx.parent.duration === 1) ops.disableContext()(ctx, [ctx.parent])
        if (ctx.parent.duration > 1) ops.setMarkDuration(ctx.parent.duration - 1)(ctx, [ctx.parent])
      },
    })
  }
}

@effect({ id: 'inflict-chaos-field', sourceKind: 'skill' })
export class InflictChaos {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('inflict-chaos-field'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.skillTarget.apply(ops.addMark(mark(content, 'mark_hunluanlichang'))),
    })
  }
}

@effect({ id: 'block-outgoing-status', sourceKind: 'petMark' })
export class BlockOutgoingStatus {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('block-outgoing-status'),
      sourceKind: 'petMark',
      triggers: [T.OnBeforeAddMark],
      operations: ['disableContext'],
      apply(ctx) {
        const opponent = ctx.read(targets.opponentPlayer.first())
        if (
          conditions.ownerAddsMark(ctx) &&
          ctx.parent.baseMark.tags.includes('exceptional') &&
          opponent?.team.some(pet => pet === ctx.parent.target)
        )
          ops.disableContext()(ctx, [ctx.parent])
      },
    })
  }
}

const clearWarpTurn = defineEffectState({
  id: 'southern-soul-beasts-community:clear-warp-turn',
  type: 'number',
  default: -1,
})
@effect({ id: 'lower-defenses-clear-warp-if-first', sourceKind: 'skill' })
export class LowerDefenses {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('lower-defenses-clear-warp-if-first'),
      sourceKind: 'skill',
      triggers: [T.BeforeHit, T.TurnEnd],
      operations: [
        { operation: 'changeStatStage', target: 'self', stat: 'def', direction: 'down' },
        { operation: 'changeStatStage', target: 'self', stat: 'spd', direction: 'down' },
        { operation: 'changeStatStage', target: 'skillTarget', stat: 'def', direction: 'down' },
        { operation: 'changeStatStage', target: 'skillTarget', stat: 'spd', direction: 'down' },
        { operation: 'removeMark', target: 'self' },
        { operation: 'removeMark', target: 'opponent' },
      ],
      markRelations: [
        { operation: 'remove', target: 'self', markId: content.id('mark_niuqulichang') },
        { operation: 'remove', target: 'opponent', markId: content.id('mark_niuqulichang') },
      ],
      apply(ctx) {
        if (ctx.trigger === T.BeforeHit) return LowerDefenses.lower(ctx)
        if (ctx.trigger === T.TurnEnd) return LowerDefenses.clear(ctx, content)
      },
    })
  }

  static lower(ctx: Frame<T.BeforeHit>) {
    if (!conditions.selfUsesSkill(ctx) || !ctx.parent.actualTarget) return
    const both = [ctx.parent.pet, ctx.parent.actualTarget]
    ops.changeStatStage('def', -1)(ctx, both)
    ops.changeStatStage('spd', -1)(ctx, both)
    if (conditions.firstSkillThisTurn(ctx)) ctx.ops.setEffectState(clearWarpTurn, ctx.parent.battle.currentTurn)
  }

  static clear(ctx: Frame<T.TurnEnd>, content: Content) {
    if (ctx.getEffectState(clearWarpTurn) !== ctx.parent.battle.currentTurn) return
    const fields = [ctx.read(targets.ownerPet.first()), ctx.read(targets.opponentActive.first())]
    for (const pet of fields) {
      const field = activeMark(pet, content.id(warp))
      if (field) ops.removeMark()(ctx, [field])
    }
  }
}

@effect({ id: 'transfer-warp-confuse-paralyzed', sourceKind: 'skill' })
export class TransferWarpAndConfuse {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('transfer-warp-confuse-paralyzed'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      operations: [
        { operation: 'transferMarks', target: 'skillTarget' },
        { operation: 'addMark', target: 'skillTarget' },
      ],
      markRelations: [
        { operation: 'check', target: 'skillTarget', markId: 'mark_mabi' },
        { operation: 'add', target: 'skillTarget', markId: 'mark_hunluan' },
        { operation: 'transfer', from: 'self', target: 'skillTarget', markId: content.id(warp) },
      ],
      apply(ctx) {
        const target = ctx.parent.actualTarget
        if (!conditions.selfUsesSkill(ctx) || !target) return
        const field = activeMark(ctx.parent.pet, content.id(warp))
        if (field) ops.transferMarks(selectFrom([field]).all())(ctx, [target])
        if (activeMark(target, 'mark_mabi')) ops.addMark(mark(content, 'mark_hunluan', false))(ctx, [target])
      },
    })
  }
}

@effect({ id: 'boost-first-hit-against-resistance', sourceKind: 'skill' })
export class BoostFirstHit {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('boost-first-hit-against-resistance'),
      sourceKind: 'skill',
      triggers: [T.BeforeHit],
      operations: ['amplifyPower'],
      markRelations: [{ operation: 'check', target: 'self', markId: content.id('mark_fuhelichang') }],
      apply(ctx) {
        const target = ctx.parent.actualTarget
        if (
          conditions.selfUsesSkill(ctx) &&
          conditions.firstSkillThisTurn(ctx) &&
          target &&
          resisted.includes(target.element)
        )
          ops.amplifyPower(1 + strength(ctx.parent.pet, content) * 0.8)(ctx, [ctx.parent])
      },
    })
  }
}

@effect({ id: 'heal-sixteenth-on-attack', sourceKind: 'petMark' })
export class HealOnAttack {
  static create(content: Content) {
    const chance = numberParam({ default: 15, role: 'triggerChance' })
    return defineCodeEffect({
      id: content.id('heal-sixteenth-on-attack'),
      sourceKind: 'petMark',
      triggers: [T.AfterUseSkillCheck],
      parameters: { chance },
      operations: [{ operation: 'heal', target: 'self' }],
      apply(ctx) {
        if (conditions.ownerUsesSkill(ctx) && ctx.parent.category !== 'Status' && conditions.chance(chance)(ctx))
          ops.heal(Math.min(50, Math.floor(ctx.parent.pet.stat.maxHp / 16)))(ctx, [ctx.parent.pet])
      },
    })
  }
}

function mentalDomain(ctx: Frame<T.OnBattleStart> | Frame<T.OnOwnerSwitchIn>, content: Content) {
  const pet = ctx.read(targets.ownerPet.first())
  if (pet && conditions.ownerIsActive(ctx) && !activeMark(pet, content.id(mental)))
    ops.addMark(mark(content, mental))(ctx, [pet])
}

@effect({ id: 'grant-mental-domain-on-entry', sourceKind: 'petMark' })
export class MentalDomainOnEntry {
  static create(content: Content) {
    return defineCodeEffect({
      id: content.id('grant-mental-domain-on-entry'),
      sourceKind: 'petMark',
      triggers: [T.OnBattleStart, T.OnOwnerSwitchIn],
      operations: [{ operation: 'addMark', target: 'self' }],
      markRelations: [
        { operation: 'add', target: 'self', markId: content.id('mark_nianlilingyu') },
        { operation: 'check', target: 'self', markId: content.id('mark_nianlilingyu') },
      ],
      apply(ctx) {
        if (ctx.trigger === T.OnBattleStart) return MentalDomainOnEntry.start(ctx, content)
        if (ctx.trigger === T.OnOwnerSwitchIn) return MentalDomainOnEntry.enter(ctx, content)
      },
    })
  }

  static start(ctx: Frame<T.OnBattleStart>, content: Content) {
    mentalDomain(ctx, content)
  }
  static enter(ctx: Frame<T.OnOwnerSwitchIn>, content: Content) {
    mentalDomain(ctx, content)
  }
}

@effect({ id: 'speed-when-below-half', sourceKind: 'petMark' })
export class MentalDomainSpeed {
  static create(content: Content) {
    const chance = numberParam({ default: 15, role: 'triggerChance' })
    return defineCodeEffect({
      id: content.id('speed-when-below-half'),
      sourceKind: 'petMark',
      triggers: [T.TurnEnd],
      parameters: { chance },
      operations: [{ operation: 'changeStatStage', target: 'self', stat: 'spe', direction: 'up' }],
      apply(ctx) {
        const pet = ctx.read(targets.ownerPet.first())
        if (
          pet &&
          conditions.ownerIsActive(ctx) &&
          pet.currentHp * 2 < pet.stat.maxHp &&
          conditions.chance(chance)(ctx)
        )
          ops.changeStatStage('spe', 1)(ctx, [pet])
      },
    })
  }
}
