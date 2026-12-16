import {
  conditions,
  effect,
  EffectTrigger,
  ops,
  defineCodeEffect,
  type EffectModuleContext,
  contexts,
} from '@arcadia-eternity/content-sdk'

@effect({ id: 'min-damage-200', sourceKind: 'skill' })
export class MinimumSkillDamage200 {
  static create(content: EffectModuleContext) {
    return defineCodeEffect({
      id: content.id('min-damage-200'),
      sourceKind: 'skill',
      triggers: [EffectTrigger.OnBeforeCalculateDamage],
      when: ctx => conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect',
      apply: contexts.damage.apply(ops.setDamageThreshold({ min: 200 })),
    })
  }
}
