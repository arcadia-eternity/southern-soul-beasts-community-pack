import {
  BaseStatLevelMark, conditions, defineEffectState, EffectTrigger as T, on, ops,
  selectFrom, stageLevel, targets, values, type EffectModuleContext as Content,
  type NativeEffectContext as Frame, type Pet,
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
  @on(T.BeforeHit)
  static apply(ctx: Frame<T.BeforeHit>) { absorb(ctx, 'def') }
}

@effect({ id: 'absorb-special-defense', sourceKind: 'skill' })
export class AbsorbSpecialDefense {
  @on(T.BeforeHit)
  static apply(ctx: Frame<T.BeforeHit>) { absorb(ctx, 'spd') }
}

@effect({ id: 'grant-compound-field', sourceKind: 'skill' })
export class GrantCompound {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: Content) {
    if (conditions.selfUsesSkill(ctx))
      ops.addMark(mark(content, compound), { stack: values.randomInt(1, 4) })(ctx, [ctx.parent.pet])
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
          triggers: [sdk.EffectTrigger.BeforeSort, sdk.EffectTrigger.TurnEnd],
          bindings: { 'compound-attack-speed': bindingValue },
          apply(ctx) {
            const field = ctx.read(sdk.targets.sourceMark.first())
            if (ctx.trigger === sdk.EffectTrigger.BeforeSort) {
              if (!sdk.conditions.ownerUsesSkill(ctx)) return
              ctx.ops.setEffectState(
                attackSpeed,
                ctx.parent.category === 'Status' ? 0 : (field?.stack ?? 0),
              )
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
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: Content) { paralyze(ctx, content, false) }
}

@effect({ id: 'paralyze-by-inverse-strength', sourceKind: 'skill' })
export class ParalyzeByInverseStrength {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: Content) { paralyze(ctx, content, true) }
}

@effect({ id: 'grant-warp-field', sourceKind: 'skill' })
export class GrantWarp {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: Content) {
    if (conditions.selfUsesSkill(ctx)) ops.addMark(mark(content, warp))(ctx, [ctx.parent.pet])
  }
}

// Remember whether this field was present at the start of the cast. A newly cast
// field must not transfer immediately merely because its own skill dealt no damage.
const triggeredDrops = defineEffectState({ id: 'southern-soul-beasts-community:warp-rolled-drops', type: 'string', default: '' })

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
  @on(T.AfterUseSkillCheck)
  static begin(ctx: Frame<T.AfterUseSkillCheck>) {
    if (conditions.ownerIsActive(ctx)) ctx.ops.setEffectState(warpCast, ctx.parent.skill.id)
  }

  @on(T.OnBeforeAddMark)
  static invert(ctx: Frame<T.OnBeforeAddMark>) {
    const base = ctx.parent.baseMark
    if (!conditions.ownerReceivesMark(ctx) || !(base instanceof BaseStatLevelMark)) return
    const origin = ctx.parent.parent.effect?.id
    if (origin && singleStageDrop.test(origin))
      ctx.ops.setEffectState(triggeredDrops, ctx.getEffectState(triggeredDrops) + '|' + origin)
    ops.setStatLevelMarkLevel(stageLevel(-base.initialLevel))(ctx, [ctx.parent])
  }

  @on(T.BeforeHit)
  static guaranteeBeforeDamage(ctx: Frame<T.BeforeHit>) { guaranteeMissedDrops(ctx) }

  @on(T.OnHit)
  static guaranteeAfterDamage(ctx: Frame<T.OnHit>) { guaranteeMissedDrops(ctx) }

  @on(T.OnDamage)
  static break(ctx: Frame<T.OnDamage>) {
    if (conditions.selfBeDamaged(ctx) && ctx.parent.origin.trigger !== 'effect' && ctx.parent.effectiveness > 1)
      targets.sourceMark.apply(ops.removeMark())(ctx)
  }

  @on(T.SkillUseEnd)
  static pass(ctx: Frame<T.SkillUseEnd>) {
    if (ctx.getEffectState(warpCast) !== ctx.parent.skill.id || !conditions.ownerIsActive(ctx)) return
    ctx.ops.setEffectState(warpCast, '')
    if (!ctx.parent.damageSummary?.totalHpLoss)
      targets.opponentActive.apply(ops.transferMarks(targets.sourceMark.all()))(ctx)
  }
}

@effect({ id: 'trap-by-strength', sourceKind: 'skill' })
export class TrapByStrength {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: Content) {
    const target = ctx.parent.actualTarget
    if (!conditions.selfUsesSkill(ctx) || !target) return
    const duration = strength(ctx.parent.pet, content) * (activeMark(target, content.id(warp)) ? 2 : 1)
    if (duration) ops.addMark(mark(content, 'mark_zhonglichang'), { duration })(ctx, [target])
  }
}

@effect({ id: 'block-living-switch', sourceKind: 'petMark' })
export class BlockLivingSwitch {
  @on(T.OnDetermineSelections)
  static apply(ctx: Frame<T.OnDetermineSelections>) {
    const pet = ctx.read(targets.ownerPet.first())
    if (pet && pet.currentHp > 0 && ctx.parent.player.activePet?.id === pet.id)
      ctx.ops.disableSelections(choice => choice.type === 'switch-pet')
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
  @on(T.BeforeHit)
  static apply(ctx: Frame<T.BeforeHit>, content: Content) { raiseOnField(ctx, content, 'atk', 'def') }
}

@effect({ id: 'raise-special-stages-by-field', sourceKind: 'skill' })
export class RaiseSpecial {
  @on(T.BeforeHit)
  static apply(ctx: Frame<T.BeforeHit>, content: Content) { raiseOnField(ctx, content, 'spd', 'spa') }
}

@effect({ id: 'roll-offenses-by-strength', sourceKind: 'skill' })
export class RollOffenses {
  @on(T.BeforeHit)
  static apply(ctx: Frame<T.BeforeHit>, content: Content) {
    if (!conditions.selfUsesSkill(ctx)) return
    const rolls = 1 + strength(ctx.parent.pet, content)
    for (let i = 0; i < rolls; i++) {
      if (conditions.chance(60)(ctx)) ops.changeStatStage('atk', 1)(ctx, [ctx.parent.pet])
      if (conditions.chance(60)(ctx)) ops.changeStatStage('spa', 1)(ctx, [ctx.parent.pet])
    }
  }
}

@effect({ id: 'grant-adaptive-field', sourceKind: 'skill' })
export class GrantAdaptive {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: Content) {
    if (conditions.selfUsesSkill(ctx)) ops.addMark(mark(content, 'mark_shiyinglichang'))(ctx, [ctx.parent.pet])
  }
}

@effect({ id: 'shorten-received-status', sourceKind: 'petMark' })
export class ShortenReceivedStatus {
  @on(T.OnBeforeAddMark)
  static apply(ctx: Frame<T.OnBeforeAddMark>) {
    if (!conditions.ownerReceivesMark(ctx) || !ctx.parent.baseMark.tags.includes('exceptional')) return
    if (ctx.parent.duration === 1) ops.disableContext()(ctx, [ctx.parent])
    if (ctx.parent.duration > 1) ops.setMarkDuration(ctx.parent.duration - 1)(ctx, [ctx.parent])
  }
}

@effect({ id: 'inflict-chaos-field', sourceKind: 'skill' })
export class InflictChaos {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: Content) {
    if (conditions.selfUsesSkill(ctx) && ctx.parent.actualTarget)
      ops.addMark(mark(content, 'mark_hunluanlichang'))(ctx, [ctx.parent.actualTarget])
  }
}

@effect({ id: 'block-outgoing-status', sourceKind: 'petMark' })
export class BlockOutgoingStatus {
  @on(T.OnBeforeAddMark)
  static apply(ctx: Frame<T.OnBeforeAddMark>) {
    const opponent = ctx.read(targets.opponentPlayer.first())
    if (conditions.ownerAddsMark(ctx) && ctx.parent.baseMark.tags.includes('exceptional') &&
        opponent?.team.some(pet => pet === ctx.parent.target))
      ops.disableContext()(ctx, [ctx.parent])
  }
}

const clearWarpTurn = defineEffectState({ id: 'southern-soul-beasts-community:clear-warp-turn', type: 'number', default: -1 })
@effect({ id: 'lower-defenses-clear-warp-if-first', sourceKind: 'skill' })
export class LowerDefenses {
  @on(T.BeforeHit)
  static lower(ctx: Frame<T.BeforeHit>) {
    if (!conditions.selfUsesSkill(ctx) || !ctx.parent.actualTarget) return
    const both = [ctx.parent.pet, ctx.parent.actualTarget]
    ops.changeStatStage('def', -1)(ctx, both)
    ops.changeStatStage('spd', -1)(ctx, both)
    if (conditions.firstSkillThisTurn(ctx)) ctx.ops.setEffectState(clearWarpTurn, ctx.parent.battle.currentTurn)
  }

  @on(T.TurnEnd)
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
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: Content) {
    const target = ctx.parent.actualTarget
    if (!conditions.selfUsesSkill(ctx) || !target) return
    const field = activeMark(ctx.parent.pet, content.id(warp))
    if (field) ops.transferMarks(selectFrom([field]).all())(ctx, [target])
    if (activeMark(target, 'mark_mabi')) ops.addMark(mark(content, 'mark_hunluan', false))(ctx, [target])
  }
}

@effect({ id: 'boost-first-hit-against-resistance', sourceKind: 'skill' })
export class BoostFirstHit {
  @on(T.BeforeHit)
  static apply(ctx: Frame<T.BeforeHit>, content: Content) {
    const target = ctx.parent.actualTarget
    if (conditions.selfUsesSkill(ctx) && conditions.firstSkillThisTurn(ctx) && target && resisted.includes(target.element))
      ops.amplifyPower(1 + strength(ctx.parent.pet, content) * 0.8)(ctx, [ctx.parent])
  }
}

@effect({ id: 'heal-sixteenth-on-attack', sourceKind: 'petMark' })
export class HealOnAttack {
  @on(T.AfterUseSkillCheck)
  static apply(ctx: Frame<T.AfterUseSkillCheck>) {
    if (conditions.ownerUsesSkill(ctx) && ctx.parent.category !== 'Status' && conditions.chance(15)(ctx))
      ops.heal(Math.min(50, Math.floor(ctx.parent.pet.stat.maxHp / 16)))(ctx, [ctx.parent.pet])
  }
}

function mentalDomain(ctx: Frame<T.OnBattleStart> | Frame<T.OnOwnerSwitchIn>, content: Content) {
  const pet = ctx.read(targets.ownerPet.first())
  if (pet && conditions.ownerIsActive(ctx) && !activeMark(pet, content.id(mental)))
    ops.addMark(mark(content, mental))(ctx, [pet])
}

@effect({ id: 'grant-mental-domain-on-entry', sourceKind: 'petMark' })
export class MentalDomainOnEntry {
  @on(T.OnBattleStart)
  static start(ctx: Frame<T.OnBattleStart>, content: Content) { mentalDomain(ctx, content) }
  @on(T.OnOwnerSwitchIn)
  static enter(ctx: Frame<T.OnOwnerSwitchIn>, content: Content) { mentalDomain(ctx, content) }
}

@effect({ id: 'speed-when-below-half', sourceKind: 'petMark' })
export class MentalDomainSpeed {
  @on(T.TurnEnd)
  static apply(ctx: Frame<T.TurnEnd>) {
    const pet = ctx.read(targets.ownerPet.first())
    if (pet && conditions.ownerIsActive(ctx) && pet.currentHp * 2 < pet.stat.maxHp && conditions.chance(15)(ctx))
      ops.changeStatStage('spe', 1)(ctx, [pet])
  }
}
