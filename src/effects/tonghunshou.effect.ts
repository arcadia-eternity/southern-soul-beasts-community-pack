import {
  conditions,
  contexts,
  ops,
  targets,
  EffectTrigger as T,
  type NativeEffectContext as Frame,
  type EffectModuleContext,
  type baseMarkId,
  type Value,
  defineCodeEffect,
} from '@arcadia-eternity/content-sdk'
import { effect } from '@arcadia-eternity/battle/effect-loading'
import type { CodeEffectModuleContext, NativeEffectTrigger } from '@arcadia-eternity/battle/authoring'

function localMark(content: EffectModuleContext, id: string) {
  const mark = content.marks.get(content.id(id) as baseMarkId)
  if (!mark) throw new Error('Missing mark: ' + id)
  return mark
}

const afterOpponent = conditions.all(conditions.lastSkillThisTurn, conditions.not(conditions.firstSkillThisTurn))

@effect({ id: 'inflict-reverse-wind', sourceKind: 'skill' })
export class InflictReverseWind {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('inflict-reverse-wind'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.skillTarget.apply(ops.addMark(localMark(content, 'mark_niliufeng'))),
    })
  }
}

@effect({ id: 'deal-70-to-reverse-wind-target', sourceKind: 'skill' })
export class BonusAgainstReverseWind {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('deal-70-to-reverse-wind-target'),
      sourceKind: 'skill',
      triggers: [T.OnBeforeCalculateDamage],
      markRelations: [{ operation: 'check', target: 'skillTarget', markId: content.id('mark_niliufeng') }],
      when: ctx =>
        Boolean(
          conditions.selfUsesSkill(ctx) &&
          ctx.parent.origin.trigger !== 'effect' &&
          ctx.parent.target.marks.some(m => m.isActive && !m.isSuppressed && m.baseId === content.id('mark_niliufeng')),
        ),
      apply: contexts.damage.apply(ops.modifyDamage({ percent: 0, delta: 70 })),
    })
  }
}

@effect({ id: 'grant-strong-wind', sourceKind: 'skill' })
export class GrantStrongWind {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('grant-strong-wind'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.ownerPet.apply(ops.addMark(localMark(content, 'mark_qiangjingfeng'))),
    })
  }
}

@effect({ id: 'grant-hurricane', sourceKind: 'skill' })
export class GrantHurricane {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('grant-hurricane'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.ownerPet.apply(ops.addMark(localMark(content, 'mark_jufengxiao'))),
    })
  }
}

@effect({ id: 'add-75-crit-if-first', sourceKind: 'skill' })
export class CriticalChanceIfFirst {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('add-75-crit-if-first'),
      sourceKind: 'skill',
      triggers: [T.AfterUseSkillCheck],
      when: ctx => Boolean(conditions.selfUsesSkill(ctx) && conditions.firstSkillThisTurn(ctx)),
      apply: contexts.skillUse.apply(ops.addCritRate(75)),
    })
  }
}

@effect({ id: 'heal-quarter-damage-if-last', sourceKind: 'skill' })
export class HealFromLateDamage {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('heal-quarter-damage-if-last'),
      sourceKind: 'skill',
      triggers: [T.OnDamage],
      operations: [{ operation: 'heal', target: 'self' }],
      apply(ctx) {
        if (conditions.selfUsesSkill(ctx) && afterOpponent(ctx) && ctx.parent.origin.trigger !== 'effect') {
          const lost = ctx.read(contexts.damageResult.first())?.hpLoss ?? 0
          targets.ownerPet.apply(ops.heal(Math.floor(lost / 4)))(ctx)
        }
      },
    })
  }
}

@effect({ id: 'raise-special-attack-if-first', sourceKind: 'skill' })
export class RaiseSpecialAttackIfFirst {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('raise-special-attack-if-first'),
      sourceKind: 'skill',
      triggers: [T.BeforeHit],
      when: ctx => Boolean(conditions.selfUsesSkill(ctx) && conditions.firstSkillThisTurn(ctx)),
      apply: targets.ownerPet.apply(ops.changeStatStage('spa', 1)),
    })
  }
}

@effect({ id: 'sure-hit-if-last', sourceKind: 'skill' })
export class SureHitIfLast {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('sure-hit-if-last'),
      sourceKind: 'skill',
      triggers: [T.AfterUseSkillCheck],
      when: ctx => Boolean(conditions.selfUsesSkill(ctx) && afterOpponent(ctx)),
      apply: contexts.skillUse.apply(ops.setSureHit(2)),
    })
  }
}

@effect({ id: 'inflict-dry-crack', sourceKind: 'skill' })
export class InflictDryCrack {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('inflict-dry-crack'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.skillTarget.apply(ops.addMark(localMark(content, 'mark_ganlie'))),
    })
  }
}

@effect({ id: 'lose-13-percent-after-action-with-dry-crack', sourceKind: 'petMark' })
export class DryCrack {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('lose-13-percent-after-action-with-dry-crack'),
      sourceKind: 'petMark',
      triggers: [T.AfterSkillHits, T.OnMarkCreated, T.OnBeforeAddMark],
      operations: [
        { operation: 'dealDamage', target: 'self' },
        { operation: 'removeMark', target: 'self' },
        { operation: 'refreshMarkDuration', target: 'self' },
        'disableContext',
      ],
      markRelations: [
        { operation: 'remove', target: 'self', markId: 'mark_ganlie' },
        { operation: 'modify', target: 'self', markId: content.id('mark_ganlie') },
      ],
      apply(ctx) {
        if (ctx.trigger === T.AfterSkillHits) return DryCrack.afterAction(ctx)
        if (ctx.trigger === T.OnMarkCreated) return DryCrack.replaceBaseMark(ctx)
        if (ctx.trigger === T.OnBeforeAddMark) return DryCrack.rejectDuplicate(ctx)
      },
    })
  }

  static afterAction(ctx: Frame<T.AfterSkillHits>) {
    if (conditions.ownerUsesSkill(ctx)) {
      const owner = ctx.parent.pet

      ops.dealDamage(Math.floor((owner.stat.maxHp * 13) / 100))(ctx, [owner])
    }
  }

  static replaceBaseMark(ctx: Frame<T.OnMarkCreated>) {
    const owner = ctx.read(targets.ownerPet.first())
    const previous = owner?.marks.find(m => m.isActive && m.baseId === 'mark_ganlie')
    if (previous) ops.removeMark()(ctx, [previous])
  }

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
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('add-speed-quarter-damage-up-to-150'),
      sourceKind: 'skill',
      triggers: [T.OnBeforeCalculateDamage],
      operations: ['modifyDamage'],
      apply(ctx) {
        const cast = contexts.nearestSkillUse(ctx)
        if (cast && conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect')
          ops.modifyDamage({ percent: 0, delta: speedDamage })(ctx, [ctx.parent])
      },
    })
  }
}

@effect({ id: 'grant-status-immunity-five-turns', sourceKind: 'skill' })
export class GrantStatusImmunity {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('grant-status-immunity-five-turns'),
      sourceKind: 'skill',
      triggers: [T.OnHit],
      when: conditions.selfUsesSkill,
      apply: targets.ownerPet.apply(ops.addMark(localMark(content, 'mark_tongshi'))),
    })
  }
}

@effect({ id: 'heal-25-on-first-action', sourceKind: 'petMark' })
export class HealOnFirstAction {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('heal-25-on-first-action'),
      sourceKind: 'petMark',
      triggers: [T.AfterUseSkillCheck],
      when: ctx => Boolean(conditions.ownerUsesSkill(ctx) && conditions.firstSkillThisTurn(ctx)),
      apply: targets.ownerPet.apply(ops.heal(25)),
    })
  }
}

@effect({ id: 'grant-wind-domain-on-entry', sourceKind: 'petMark' })
export class WindDomainOnEntry {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('grant-wind-domain-on-entry'),
      sourceKind: 'petMark',
      triggers: [T.OnBattleStart, T.OnOwnerSwitchIn],
      operations: [{ operation: 'addMark', target: 'self' }],
      markRelations: [{ operation: 'add', target: 'self', markId: content.id('mark_fengtonglingyu') }],
      apply(ctx) {
        if (ctx.trigger === T.OnBattleStart) return WindDomainOnEntry.start(ctx, content)
        if (ctx.trigger === T.OnOwnerSwitchIn) return WindDomainOnEntry.enter(ctx, content)
      },
    })
  }

  static start(ctx: Frame<T.OnBattleStart>, content: EffectModuleContext) {
    if (conditions.ownerIsActive(ctx))
      targets.ownerPet.apply(ops.addMark(localMark(content, 'mark_fengtonglingyu')))(ctx)
  }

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
          sdk.targets.ownerPet
            .select(pet => pet.currentHp)
            .first()
            .follow({ key: 'hp' }),
          sdk.targets.ownerPet.first().attribute('maxHp').follow({ key: 'max-hp' }),
          (hp, max) => (hp * 2 < max ? 15 : 0),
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
          operations: [{ operation: 'bindAttribute', target: 'self' }],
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
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('reduce-speed-by-quarter'),
      sourceKind: 'petMark',
      triggers: [T.OnMarkCreated],
      apply: targets.ownerPet.apply(ops.addAttributeModifier('spe', 'percent', -25)),
    })
  }
}

@effect({ id: 'raise-priority-one', sourceKind: 'petMark' })
export class RaisePriorityOne {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('raise-priority-one'),
      sourceKind: 'petMark',
      triggers: [T.BeforeSort],
      when: conditions.ownerUsesSkill,
      apply: contexts.skillUse.property('priority').apply(ops.add(1)),
    })
  }
}

@effect({ id: 'lower-priority-boost-power-65', sourceKind: 'petMark' })
export class SlowPowerfulWind {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('lower-priority-boost-power-65'),
      sourceKind: 'petMark',
      triggers: [T.BeforeSort, T.BeforeHit],
      operations: ['add', 'addPower'],
      apply(ctx) {
        if (ctx.trigger === T.BeforeSort) return SlowPowerfulWind.sort(ctx)
        if (ctx.trigger === T.BeforeHit) return SlowPowerfulWind.hit(ctx)
      },
    })
  }

  static sort(ctx: Frame<T.BeforeSort>) {
    if (conditions.ownerUsesSkill(ctx)) contexts.skillUse.property('priority').apply(ops.add(-1))(ctx)
  }
  static hit(ctx: Frame<T.BeforeHit>) {
    if (conditions.ownerUsesSkill(ctx) && ctx.parent.category !== 'Status') ops.addPower(65)(ctx, [ctx.parent])
  }
}
