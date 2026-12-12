import {
  conditions, contexts, on, ops, targets,
  EffectTrigger as T, type NativeEffectContext as Frame, type EffectModuleContext, type baseMarkId, type Value,
} from '@arcadia-eternity/content-sdk'
import { effect } from '@arcadia-eternity/battle/effect-loading'
import type { CodeEffectModuleContext, NativeEffectTrigger } from '@arcadia-eternity/battle/authoring'

function localMark(content: EffectModuleContext, id: string) {
  const mark = content.marks.get(content.id(id) as baseMarkId)
  if (!mark) throw new Error('Missing mark: ' + id)
  return mark
}

function grantOnHit(ctx: Frame<T.OnHit>, content: EffectModuleContext, id: string, target: 'self' | 'opponent') {
  if (!conditions.selfUsesSkill(ctx)) return
  const pet = target === 'self' ? ctx.parent.pet : ctx.parent.actualTarget
  if (pet) ops.addMark(localMark(content, id))(ctx, [pet])
}

const afterOpponent = conditions.all(conditions.lastSkillThisTurn, conditions.not(conditions.firstSkillThisTurn))

@effect({ id: 'inflict-reverse-wind', sourceKind: 'skill' })
export class InflictReverseWind {
  @on(T.OnHit)
  static hit(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    grantOnHit(ctx, content, 'mark_niliufeng', 'opponent')
  }
}

@effect({ id: 'deal-70-to-reverse-wind-target', sourceKind: 'skill' })
export class BonusAgainstReverseWind {
  @on(T.OnBeforeCalculateDamage)
  static damage(ctx: Frame<T.OnBeforeCalculateDamage>, content: EffectModuleContext) {
    if (conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect' &&
        ctx.parent.target.marks.some(m => m.isActive && !m.isSuppressed && m.baseId === content.id('mark_niliufeng')))
      ops.modifyDamage({ percent: 0, delta: 70 })(ctx, [ctx.parent])
  }
}

@effect({ id: 'grant-strong-wind', sourceKind: 'skill' })
export class GrantStrongWind {
  @on(T.OnHit)
  static hit(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    grantOnHit(ctx, content, 'mark_qiangjingfeng', 'self')
  }
}

@effect({ id: 'grant-hurricane', sourceKind: 'skill' })
export class GrantHurricane {
  @on(T.OnHit)
  static hit(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    grantOnHit(ctx, content, 'mark_jufengxiao', 'self')
  }
}

@effect({ id: 'add-75-crit-if-first', sourceKind: 'skill' })
export class CriticalChanceIfFirst {
  @on(T.AfterUseSkillCheck)
  static check(ctx: Frame<T.AfterUseSkillCheck>) {
    if (conditions.selfUsesSkill(ctx) && conditions.firstSkillThisTurn(ctx)) ops.addCritRate(75)(ctx, [ctx.parent])
  }
}

@effect({ id: 'heal-quarter-damage-if-last', sourceKind: 'skill' })
export class HealFromLateDamage {
  @on(T.OnDamage)
  static damage(ctx: Frame<T.OnDamage>) {
    if (conditions.selfUsesSkill(ctx) && afterOpponent(ctx) && ctx.parent.origin.trigger !== 'effect') {
      const lost = ctx.read(contexts.damageResult.first())?.hpLoss ?? 0
      targets.ownerPet.apply(ops.heal(Math.floor(lost / 4)))(ctx)
    }
  }
}

@effect({ id: 'raise-special-attack-if-first', sourceKind: 'skill' })
export class RaiseSpecialAttackIfFirst {
  @on(T.BeforeHit)
  static hit(ctx: Frame<T.BeforeHit>) {
    if (conditions.selfUsesSkill(ctx) && conditions.firstSkillThisTurn(ctx))
      ops.changeStatStage('spa', 1)(ctx, [ctx.parent.pet])
  }
}

@effect({ id: 'sure-hit-if-last', sourceKind: 'skill' })
export class SureHitIfLast {
  @on(T.AfterUseSkillCheck)
  static check(ctx: Frame<T.AfterUseSkillCheck>) {
    if (conditions.selfUsesSkill(ctx) && afterOpponent(ctx)) ops.setSureHit(2)(ctx, [ctx.parent])
  }
}

@effect({ id: 'inflict-dry-crack', sourceKind: 'skill' })
export class InflictDryCrack {
  @on(T.OnHit)
  static hit(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    grantOnHit(ctx, content, 'mark_ganlie', 'opponent')
  }
}

@effect({ id: 'lose-13-percent-after-action-with-dry-crack', sourceKind: 'petMark' })
export class DryCrack {
  @on(T.AfterSkillHits)
  static afterAction(ctx: Frame<T.AfterSkillHits>) {
    if (conditions.ownerUsesSkill(ctx)) {
      const owner = ctx.parent.pet
      ops.dealDamage(Math.floor(owner.stat.maxHp * 13 / 100))(ctx, [owner])
    }
  }

  @on(T.OnMarkCreated)
  static replaceBaseMark(ctx: Frame<T.OnMarkCreated>) {
    const owner = ctx.read(targets.ownerPet.first())
    const previous = owner?.marks.find(m => m.isActive && m.baseId === 'mark_ganlie')
    if (previous) ops.removeMark()(ctx, [previous])
  }

  @on(T.OnBeforeAddMark)
  static rejectDuplicate(ctx: Frame<T.OnBeforeAddMark>) {
    if (conditions.ownerReceivesMark(ctx) && ctx.parent.baseMark.id === 'mark_ganlie') {
      targets.sourceMark.apply(ops.refreshMarkDuration())(ctx)
      ops.disableContext()(ctx, [ctx.parent])
    }
  }
}

const readSpeed: (key: 'spe', options: { ignoreStageStrategy: 'all' }) => Value<number, 'optional'> =
  targets.skillActor.first().attribute
const speedDamage = readSpeed('spe', { ignoreStageStrategy: 'all' }).map(speed => Math.min(150, Math.floor(speed / 4)))

@effect({ id: 'add-speed-quarter-damage-up-to-150', sourceKind: 'skill' })
export class BonusFromSpeed {
  @on(T.OnBeforeCalculateDamage)
  static damage(ctx: Frame<T.OnBeforeCalculateDamage>) {
    const cast = contexts.nearestSkillUse(ctx)
    if (cast && conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect')
      ops.modifyDamage({ percent: 0, delta: speedDamage })(ctx, [ctx.parent])
  }
}

@effect({ id: 'grant-status-immunity-five-turns', sourceKind: 'skill' })
export class GrantStatusImmunity {
  @on(T.OnHit)
  static hit(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    grantOnHit(ctx, content, 'mark_tongshi', 'self')
  }
}

@effect({ id: 'heal-25-on-first-action', sourceKind: 'petMark' })
export class HealOnFirstAction {
  @on(T.AfterUseSkillCheck)
  static heal(ctx: Frame<T.AfterUseSkillCheck>) {
    if (conditions.ownerUsesSkill(ctx) && conditions.firstSkillThisTurn(ctx)) ops.heal(25)(ctx, [ctx.parent.pet])
  }
}

@effect({ id: 'grant-wind-domain-on-entry', sourceKind: 'petMark' })
export class WindDomainOnEntry {
  @on(T.OnBattleStart)
  static start(ctx: Frame<T.OnBattleStart>, content: EffectModuleContext) {
    if (conditions.ownerIsActive(ctx)) targets.ownerPet.apply(ops.addMark(localMark(content, 'mark_fengtonglingyu')))(ctx)
  }

  @on(T.OnOwnerSwitchIn)
  static enter(ctx: Frame<T.OnOwnerSwitchIn>, content: EffectModuleContext) {
    targets.ownerPet.apply(ops.addMark(localMark(content, 'mark_fengtonglingyu')))(ctx)
  }
}

@effect({ id: 'speed-15-percent-below-half', sourceKind: 'petMark' })
export class SpeedBelowHalfHp {
  static create({ id, sdk }: CodeEffectModuleContext) {
    return sdk.defineNativeBehavior({
      id: id('speed-15-percent-below-half'),
      sourceKind: 'petMark',
      parameters: {},
      build({ effectId }) {
        const bindingValue = sdk.bindings.combine(
          sdk.targets.ownerPet.select(pet => pet.currentHp).first().follow({ key: 'hp' }),
          sdk.targets.ownerPet.first().attribute('maxHp').follow({ key: 'max-hp' }),
          (hp, max) => hp * 2 < max ? 15 : 0,
        )
        const binding = sdk.ops.bindAttribute({
          key: 'low-hp-speed',
          attribute: 'spe',
          operation: 'percent',
          stacking: 'replace',
          lifetime: 'sourceMark',
          missing: 'detach',
          value: bindingValue,
        })
        return sdk.defineEffect<NativeEffectTrigger>({
          id: effectId,
          triggers: [sdk.EffectTrigger.OnMarkCreated, sdk.EffectTrigger.OnOwnerSwitchIn],
          bindings: { 'low-hp-speed': bindingValue },
          apply: sdk.targets.ownerPet.apply(binding),
        })
      },
    })
  }
}

@effect({ id: 'reduce-speed-by-quarter', sourceKind: 'petMark' })
export class ReduceSpeedByQuarter {
  @on(T.OnMarkCreated)
  static apply(ctx: Frame<T.OnMarkCreated>) {
    targets.ownerPet.apply(ops.addAttributeModifier('spe', 'percent', -25))(ctx)
  }
}

@effect({ id: 'raise-priority-one', sourceKind: 'petMark' })
export class RaisePriorityOne {
  @on(T.BeforeSort)
  static sort(ctx: Frame<T.BeforeSort>) {
    if (conditions.ownerUsesSkill(ctx)) contexts.skillUse.property('priority').apply(ops.add(1))(ctx)
  }
}

@effect({ id: 'lower-priority-boost-power-65', sourceKind: 'petMark' })
export class SlowPowerfulWind {
  @on(T.BeforeSort)
  static sort(ctx: Frame<T.BeforeSort>) {
    if (conditions.ownerUsesSkill(ctx)) contexts.skillUse.property('priority').apply(ops.add(-1))(ctx)
  }
  @on(T.BeforeHit)
  static hit(ctx: Frame<T.BeforeHit>) {
    if (conditions.ownerUsesSkill(ctx) && ctx.parent.category !== 'Status') ops.addPower(65)(ctx, [ctx.parent])
  }
}
