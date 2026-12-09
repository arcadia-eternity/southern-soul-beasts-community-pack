import {
  conditions, contexts, effect, EffectTrigger as T, on, ops, targets, values,
  type baseMarkId, type EffectModuleContext, type NativeEffectContext as Frame, type Pet,
} from '@arcadia-eternity/content-sdk'

function localMark(content: EffectModuleContext, name: string) {
  const id = content.id('mark_' + name) as baseMarkId
  const mark = content.marks.get(id)
  if (!mark) throw new Error('Missing mark ' + id)
  return mark
}

function parasites(pet: Pet, content: EffectModuleContext) {
  const id = content.id('mark_shifuchong')
  return pet.marks.find(mark => mark.baseId === id && mark.isActive && !mark.isSuppressed)
}

const stages = ['atk', 'def', 'spa', 'spd', 'spe'] as const

function minimumStage(pet: Pet) {
  return pet.marks.some(mark => mark.isActive && !mark.isSuppressed &&
    stages.some(stat => mark.baseId === 'stat_stage_' + stat + '_down') && mark.stack >= 6)
}

@effect({ id: 'infest-on-attack-hit', sourceKind: 'petMark' })
export class InfestOnAttackHit {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    const target = ctx.parent.actualTarget
    if (conditions.ownerUsesSkill(ctx) && ctx.parent.category !== 'Status' && target && target !== ctx.parent.pet)
      ops.addMark(localMark(content, 'shifuchong'), { stack: 1 })(ctx, [target])
  }
}

@effect({ id: 'grant-insect-domain-on-entry', sourceKind: 'petMark' })
export class GrantInsectDomainOnEntry {
  @on(T.OnBattleStart)
  static start(ctx: Frame<T.OnBattleStart>, content: EffectModuleContext) {
    GrantInsectDomainOnEntry.grant(ctx, content)
  }

  @on(T.OnOwnerSwitchIn)
  static enter(ctx: Frame<T.OnOwnerSwitchIn>, content: EffectModuleContext) {
    GrantInsectDomainOnEntry.grant(ctx, content)
  }

  static grant(ctx: Frame<T.OnBattleStart | T.OnOwnerSwitchIn>, content: EffectModuleContext) {
    if (conditions.ownerIsActive(ctx))
      targets.ownerPet.apply(ops.addMark(localMark(content, 'chongshilingyu')))(ctx)
  }
}

@effect({ id: 'domain-drain-and-grant-dragon-morale', sourceKind: 'petMark' })
export class DomainDrainAndGrantDragonMorale {
  @on(T.TurnEnd)
  static drain(ctx: Frame<T.TurnEnd>) {
    const wearer = ctx.read(targets.ownerPet.first())
    const opponent = ctx.read(targets.opponentActive.first())
    if (wearer && opponent && conditions.ownerIsActive(ctx) && wearer.currentHp * 2 < wearer.stat.maxHp)
      ops.dealDamage(Math.min(35, Math.floor(opponent.stat.maxHp / 16)))(ctx, [opponent])
  }

  @on(T.OnOwnerSwitchOut)
  static grant(ctx: Frame<T.OnOwnerSwitchOut>, content: EffectModuleContext) {
    const next = ctx.parent.switchInPet
    if (next && next !== ctx.parent.switchOutPet) ops.addMark(localMark(content, 'tulongshiqi'))(ctx, [next])
  }
}

@effect({ id: 'damage-against-apocalypse-roar', sourceKind: 'petMark' })
export class DamageAgainstApocalypseRoar {
  @on(T.OnBeforeCalculateDamage)
  static apply(ctx: Frame<T.OnBeforeCalculateDamage>) {
    if (conditions.ownerUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect' && ctx.parent.target.base.num === 892)
      ops.modifyDamage({ percent: 40, delta: 0 })(ctx, [ctx.parent])
  }
}

@effect({ id: 'infest-one-to-three', sourceKind: 'skill' })
export class InfestOneToThree {
  @on(T.BeforeHit)
  static apply(ctx: Frame<T.BeforeHit>, content: EffectModuleContext) {
    const target = ctx.parent.actualTarget
    if (conditions.selfUsesSkill(ctx) && target)
      ops.addMark(localMark(content, 'shifuchong'), { stack: ctx.read(values.randomInt(1, 3)) })(ctx, [target])
  }
}

@effect({ id: 'detonate-parasites', sourceKind: 'skill' })
export class DetonateParasites {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    const target = ctx.parent.actualTarget
    if (!conditions.selfUsesSkill(ctx) || !target) return
    const infestation = parasites(target, content)
    if (!infestation) return
    const stacks = infestation.stack
    ops.consumeStacks(stacks)(ctx, [infestation])
    ops.dealDamage(30 * stacks)(ctx, [target])
  }
}

@effect({ id: 'spend-parasite-for-fifty', sourceKind: 'skill' })
export class SpendParasiteForFifty {
  @on(T.OnBeforeCalculateDamage)
  static apply(ctx: Frame<T.OnBeforeCalculateDamage>, content: EffectModuleContext) {
    if (!conditions.selfUsesSkill(ctx) || ctx.parent.origin.trigger === 'effect') return
    const infestation = parasites(ctx.parent.target, content)
    if (infestation) {
      ops.consumeStacks(1)(ctx, [infestation])
      ops.modifyDamage({ percent: 0, delta: 50 })(ctx, [ctx.parent])
    }
  }
}

@effect({ id: 'pay-eighty-hp-to-infest', sourceKind: 'skill' })
export class PayEightyHpToInfest {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>, content: EffectModuleContext) {
    const { pet, actualTarget } = ctx.parent
    if (!conditions.selfUsesSkill(ctx) || pet.currentHp < 80 || !actualTarget) return
    ops.dealDamage(80)(ctx, [pet])
    ops.addMark(localMark(content, 'shifuchong'), { stack: 5 })(ctx, [actualTarget])
  }
}

@effect({ id: 'drain-quarter-double-when-last', sourceKind: 'skill' })
export class DrainQuarterDoubleWhenLast {
  @on(T.OnDamage)
  static apply(ctx: Frame<T.OnDamage>) {
    const use = contexts.nearestSkillUse(ctx)
    if (!conditions.selfUsesSkill(ctx) || ctx.parent.origin.trigger === 'effect' || !use) return
    const second = conditions.lastSkillThisTurn(ctx) && !conditions.firstSkillThisTurn(ctx)
    const lost = ctx.parent.result?.hpLoss ?? 0
    if (lost) ops.heal(Math.floor(lost / (second ? 2 : 4)))(ctx, [use.pet])
  }
}

@effect({ id: 'infest-up-to-ten-and-lower-defenses', sourceKind: 'skill' })
export class InfestUpToTenAndLowerDefenses {
  @on(T.BeforeHit)
  static apply(ctx: Frame<T.BeforeHit>, content: EffectModuleContext) {
    const { pet, actualTarget } = ctx.parent
    if (!conditions.selfUsesSkill(ctx) || !actualTarget) return
    const roll = ctx.read(values.randomInt(1, 10))
    ops.addMark(localMark(content, 'shifuchong'), { stack: roll })(ctx, [actualTarget])
    if (roll > 5) {
      ops.changeStatStage('def', -1)(ctx, [pet])
      ops.changeStatStage('spd', -1)(ctx, [pet])
    }
  }
}

@effect({ id: 'damage-floor-at-power', sourceKind: 'skill' })
export class DamageFloorAtPower {
  @on(T.OnBeforeCalculateDamage)
  static apply(ctx: Frame<T.OnBeforeCalculateDamage>) {
    const cast = contexts.nearestSkillUse(ctx)
    if (cast && conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect')
      ops.setDamageThreshold({ min: cast.power })(ctx, [ctx.parent])
  }
}

@effect({ id: 'heal-twelve-percent-capped-eighty-five', sourceKind: 'skill' })
export class HealTwelvePercentCappedEightyFive {
  @on(T.OnHit)
  static apply(ctx: Frame<T.OnHit>) {
    if (conditions.selfUsesSkill(ctx))
      ops.heal(Math.min(85, Math.floor(ctx.parent.pet.stat.maxHp * 12 / 100)))(ctx, [ctx.parent.pet])
  }
}

@effect({ id: 'double-parasites', sourceKind: 'skill' })
export class DoubleParasites {
  @on(T.BeforeHit)
  static apply(ctx: Frame<T.BeforeHit>, content: EffectModuleContext) {
    const target = ctx.parent.actualTarget
    if (!conditions.selfUsesSkill(ctx) || !target) return
    const infestation = parasites(target, content)
    if (infestation) ops.addMark(localMark(content, 'shifuchong'), { stack: infestation.stack })(ctx, [target])
  }
}

@effect({ id: 'lower-stages-to-gain-barrier', sourceKind: 'skill' })
export class LowerStagesToGainBarrier {
  @on(T.BeforeHit)
  static apply(ctx: Frame<T.BeforeHit>, content: EffectModuleContext) {
    const pet = ctx.parent.pet
    if (!conditions.selfUsesSkill(ctx) || minimumStage(pet)) return
    for (const stat of stages) ops.changeStatStage(stat, -2)(ctx, [pet])
    ops.addMark(localMark(content, 'chongqunbilei'))(ctx, [pet])
  }
}

@effect({ id: 'prevent-skill-damage-unless-stage-minimum', sourceKind: 'petMark' })
export class PreventSkillDamageUnlessStageMinimum {
  @on(T.OnDamageReplacement)
  static apply(ctx: Frame<T.OnDamageReplacement>) {
    if (conditions.selfBeDamaged(ctx) && ctx.parent.origin.trigger !== 'effect' && !minimumStage(ctx.parent.target))
      ops.preventDamage()(ctx, [ctx.parent])
  }
}
