import {
  conditions,
  contexts,
  effect,
  EffectTrigger as T,
  ops,
  targets,
  values,
  type baseMarkId,
  type EffectModuleContext,
  type NativeEffectContext as Frame,
  type Pet,
  defineCodeEffect,
  numberParam,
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
const drops = stages.map(stat => 'stat_stage_' + stat + '_down')

function minimumStage(pet: Pet) {
  return pet.marks.some(
    mark =>
      mark.isActive &&
      !mark.isSuppressed &&
      stages.some(stat => mark.baseId === 'stat_stage_' + stat + '_down') &&
      mark.stack >= 6,
  )
}

@effect({ id: 'infest-on-attack-hit', sourceKind: 'petMark' })
export class InfestOnAttackHit {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('infest-on-attack-hit'),
      sourceKind: 'petMark',
      triggers: [T.OnHit],
      when: ctx =>
        conditions.ownerUsesSkill(ctx) &&
        ctx.parent.category !== 'Status' &&
        ctx.parent.actualTarget !== undefined &&
        ctx.parent.actualTarget.owner !== ctx.parent.origin,
      apply: targets.skillTarget.apply(ops.addMark(localMark(content, 'shifuchong'), { stack: 1 })),
    })
  }
}

@effect({ id: 'grant-insect-domain-on-entry', sourceKind: 'petMark' })
export class GrantInsectDomainOnEntry {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('grant-insect-domain-on-entry'),
      sourceKind: 'petMark',
      triggers: [T.OnBattleStart, T.OnOwnerSwitchIn],
      operations: [{ operation: 'addMark', target: 'self' }],
      markRelations: [{ operation: 'add', target: 'self', markId: content.id('mark_chongshilingyu') }],
      apply(ctx) {
        if (ctx.trigger === T.OnBattleStart) return GrantInsectDomainOnEntry.start(ctx, content)
        if (ctx.trigger === T.OnOwnerSwitchIn) return GrantInsectDomainOnEntry.enter(ctx, content)
      },
    })
  }

  static start(ctx: Frame<T.OnBattleStart>, content: EffectModuleContext) {
    GrantInsectDomainOnEntry.grant(ctx, content)
  }

  static enter(ctx: Frame<T.OnOwnerSwitchIn>, content: EffectModuleContext) {
    GrantInsectDomainOnEntry.grant(ctx, content)
  }

  static grant(ctx: Frame<T.OnBattleStart | T.OnOwnerSwitchIn>, content: EffectModuleContext) {
    if (conditions.ownerIsActive(ctx)) targets.ownerPet.apply(ops.addMark(localMark(content, 'chongshilingyu')))(ctx)
  }
}

@effect({ id: 'domain-drain-and-grant-dragon-morale', sourceKind: 'petMark' })
export class DomainDrainAndGrantDragonMorale {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('domain-drain-and-grant-dragon-morale'),
      sourceKind: 'petMark',
      triggers: [T.TurnEnd, T.OnOwnerSwitchOut],
      markRelations: [{ operation: 'add', target: 'ally', markId: content.id('mark_tulongshiqi') }],
      operations: [
        { operation: 'dealDamage', target: 'opponent' },
        { operation: 'addMark', target: 'ally' },
      ],
      apply(ctx) {
        if (ctx.trigger === T.TurnEnd) return DomainDrainAndGrantDragonMorale.drain(ctx)
        if (ctx.trigger === T.OnOwnerSwitchOut) return DomainDrainAndGrantDragonMorale.grant(ctx, content)
      },
    })
  }

  static drain(ctx: Frame<T.TurnEnd>) {
    const wearer = ctx.read(targets.ownerPet.first())
    const opponent = ctx.read(targets.opponentActive.first())
    if (wearer && opponent && conditions.ownerIsActive(ctx) && wearer.currentHp * 2 < wearer.stat.maxHp)
      ops.dealDamage(Math.min(35, Math.floor(opponent.stat.maxHp / 16)))(ctx, [opponent])
  }

  static grant(ctx: Frame<T.OnOwnerSwitchOut>, content: EffectModuleContext) {
    const next = ctx.parent.switchInPet
    if (next && next !== ctx.parent.switchOutPet) ops.addMark(localMark(content, 'tulongshiqi'))(ctx, [next])
  }
}

@effect({ id: 'damage-against-apocalypse-roar', sourceKind: 'petMark' })
export class DamageAgainstApocalypseRoar {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('damage-against-apocalypse-roar'),
      sourceKind: 'petMark',
      triggers: [T.OnBeforeCalculateDamage],
      when: ctx =>
        conditions.ownerUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect' && ctx.parent.target.base.num === 892,
      apply: contexts.damage.apply(ops.modifyDamage({ percent: 40, delta: 0 })),
    })
  }
}

@effect({ id: 'infest-one-to-three', sourceKind: 'skill' })
export class InfestOneToThree {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('infest-one-to-three'),
      sourceKind: 'skill',
      triggers: [T.BeforeHit],
      operations: [{ operation: 'addMark', target: 'skillTarget' }],
      markRelations: [{ operation: 'add', target: 'skillTarget', markId: content.id('mark_shifuchong') }],
      apply(ctx) {
        const target = ctx.parent.actualTarget
        if (conditions.selfUsesSkill(ctx) && target)
          ops.addMark(localMark(content, 'shifuchong'), { stack: ctx.read(values.randomInt(1, 3)) })(ctx, [target])
      },
    })
  }
}

@effect({ id: 'detonate-parasites', sourceKind: 'skill' })
export class DetonateParasites {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('detonate-parasites'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      operations: [
        { operation: 'consumeStacks', target: 'skillTarget' },
        { operation: 'dealDamage', target: 'skillTarget' },
      ],
      markRelations: [
        { operation: 'check', target: 'skillTarget', markId: content.id('mark_shifuchong') },
        { operation: 'consume', target: 'skillTarget', markId: content.id('mark_shifuchong') },
      ],
      apply(ctx) {
        const target = ctx.parent.actualTarget
        if (!conditions.selfUsesSkill(ctx) || !target) return
        const infestation = parasites(target, content)
        if (!infestation) return
        const stacks = infestation.stack
        ops.consumeStacks(stacks)(ctx, [infestation])
        ops.dealDamage(30 * stacks)(ctx, [target])
      },
    })
  }
}

@effect({ id: 'spend-parasite-for-fifty', sourceKind: 'skill' })
export class SpendParasiteForFifty {
  static create(content: EffectModuleContext) {
    const cost = numberParam({
      default: 1,
      tags: ['skill_effect_consume_stack'],
      markId: content.id('mark_shifuchong'),
    })
    return defineCodeEffect({
      parameters: { cost },
      id: content.id('spend-parasite-for-fifty'),
      sourceKind: 'skill',
      triggers: [T.OnBeforeCalculateDamage],
      operations: [{ operation: 'payDamageStacks', target: 'skillTarget', parameters: { cost } }],
      markRelations: [
        { operation: 'consume', target: 'skillTarget', markId: content.id('mark_shifuchong'), parameters: { cost } },
      ],
      apply(ctx) {
        if (!conditions.selfUsesSkill(ctx) || ctx.parent.origin.trigger === 'effect') return
        const infestation = parasites(ctx.parent.target, content)
        if (infestation) {
          ops.payDamageStacks(cost, undefined, { percent: 0, delta: 50 })(ctx, [infestation])
        }
      },
    })
  }
}

@effect({ id: 'pay-eighty-hp-to-infest', sourceKind: 'skill' })
export class PayEightyHpToInfest {
  static create(content: EffectModuleContext) {
    const damage = numberParam({ default: 80, role: 'damage' })
    const stack = numberParam({ default: 5, tags: ['skill_effect_stack'], markId: content.id('mark_shifuchong') })
    return defineCodeEffect({
      id: content.id('pay-eighty-hp-to-infest'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      parameters: { stack, damage },
      operations: [
        { operation: 'dealDamage', target: 'self', parameters: { damage } },
        { operation: 'addMark', target: 'skillTarget', parameters: { stack } },
      ],
      markRelations: [
        { operation: 'add', target: 'skillTarget', markId: content.id('mark_shifuchong'), parameters: { stack } },
      ],
      apply(ctx) {
        const { pet, actualTarget } = ctx.parent
        if (!conditions.selfUsesSkill(ctx) || pet.currentHp < ctx.read(damage) || !actualTarget) return
        ops.dealDamage(damage)(ctx, [pet])
        ops.addMark(localMark(content, 'shifuchong'), { stack })(ctx, [actualTarget])
      },
    })
  }
}

@effect({ id: 'drain-quarter-double-when-last', sourceKind: 'skill' })
export class DrainQuarterDoubleWhenLast {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('drain-quarter-double-when-last'),
      sourceKind: 'skill',
      triggers: [T.OnDamage],
      operations: [{ operation: 'heal', target: 'self' }],
      apply(ctx) {
        const use = contexts.nearestSkillUse(ctx)
        if (!conditions.selfUsesSkill(ctx) || ctx.parent.origin.trigger === 'effect' || !use) return
        const second = conditions.lastSkillThisTurn(ctx) && !conditions.firstSkillThisTurn(ctx)
        const lost = ctx.parent.result?.hpLoss ?? 0
        if (lost) ops.heal(Math.floor(lost / (second ? 2 : 4)))(ctx, [use.pet])
      },
    })
  }
}

@effect({ id: 'infest-up-to-ten-and-lower-defenses', sourceKind: 'skill' })
export class InfestUpToTenAndLowerDefenses {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('infest-up-to-ten-and-lower-defenses'),
      sourceKind: 'skill',
      triggers: [T.BeforeHit],
      operations: [
        { operation: 'addMark', target: 'skillTarget' },
        { operation: 'changeStatStage', target: 'self', stat: 'def', direction: 'down' },
        { operation: 'changeStatStage', target: 'self', stat: 'spd', direction: 'down' },
      ],
      markRelations: [{ operation: 'add', target: 'skillTarget', markId: content.id('mark_shifuchong') }],
      apply(ctx) {
        const { pet, actualTarget } = ctx.parent
        if (!conditions.selfUsesSkill(ctx) || !actualTarget) return
        const roll = ctx.read(values.randomInt(1, 10))
        ops.addMark(localMark(content, 'shifuchong'), { stack: roll })(ctx, [actualTarget])
        if (roll > 5) {
          ops.changeStatStage('def', -1)(ctx, [pet])
          ops.changeStatStage('spd', -1)(ctx, [pet])
        }
      },
    })
  }
}

@effect({ id: 'damage-floor-at-power', sourceKind: 'skill' })
export class DamageFloorAtPower {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('damage-floor-at-power'),
      sourceKind: 'skill',
      triggers: [T.OnBeforeCalculateDamage],
      operations: ['setDamageThreshold'],
      apply(ctx) {
        const cast = contexts.nearestSkillUse(ctx)
        if (cast && conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect')
          ops.setDamageThreshold({ min: cast.power })(ctx, [ctx.parent])
      },
    })
  }
}

@effect({ id: 'heal-twelve-percent-capped-eighty-five', sourceKind: 'skill' })
export class HealTwelvePercentCappedEightyFive {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('heal-twelve-percent-capped-eighty-five'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      operations: [{ operation: 'heal', target: 'self' }],
      apply(ctx) {
        if (conditions.selfUsesSkill(ctx))
          ops.heal(Math.min(85, Math.floor((ctx.parent.pet.stat.maxHp * 12) / 100)))(ctx, [ctx.parent.pet])
      },
    })
  }
}

@effect({ id: 'double-parasites', sourceKind: 'skill' })
export class DoubleParasites {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('double-parasites'),
      sourceKind: 'skill',
      triggers: [T.BeforeHit],
      operations: [{ operation: 'addMark', target: 'skillTarget' }],
      markRelations: [
        { operation: 'add', target: 'skillTarget', markId: content.id('mark_shifuchong') },
        { operation: 'check', target: 'skillTarget', markId: content.id('mark_shifuchong') },
      ],
      apply(ctx) {
        const target = ctx.parent.actualTarget
        if (!conditions.selfUsesSkill(ctx) || !target) return
        const infestation = parasites(target, content)
        if (infestation) ops.addMark(localMark(content, 'shifuchong'), { stack: infestation.stack })(ctx, [target])
      },
    })
  }
}

@effect({ id: 'lower-stages-to-gain-barrier', sourceKind: 'skill' })
export class LowerStagesToGainBarrier {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('lower-stages-to-gain-barrier'),
      sourceKind: 'skill',
      triggers: [T.BeforeHit],
      operations: [
        ...stages.map(stat => ({ operation: 'changeStatStage', target: 'self', stat, direction: 'down' }) as const),
        { operation: 'addMark', target: 'self' },
      ],
      markRelations: [
        { operation: 'check', target: 'self', markId: drops },
        { operation: 'add', target: 'self', markId: content.id('mark_chongqunbilei') },
      ],
      apply(ctx) {
        const pet = ctx.parent.pet
        if (!conditions.selfUsesSkill(ctx) || minimumStage(pet)) return
        for (const stat of stages) ops.changeStatStage(stat, -2)(ctx, [pet])
        ops.addMark(localMark(content, 'chongqunbilei'))(ctx, [pet])
      },
    })
  }
}

@effect({ id: 'prevent-skill-damage-unless-stage-minimum', sourceKind: 'petMark' })
export class PreventSkillDamageUnlessStageMinimum {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('prevent-skill-damage-unless-stage-minimum'),
      sourceKind: 'petMark',
      triggers: [T.OnDamageReplacement],
      markRelations: [{ operation: 'check', target: 'self', markId: drops }],
      when: ctx =>
        Boolean(
          conditions.selfBeDamaged(ctx) && ctx.parent.origin.trigger !== 'effect' && !minimumStage(ctx.parent.target),
        ),
      apply: contexts.damage.apply(ops.preventDamage()),
    })
  }
}
