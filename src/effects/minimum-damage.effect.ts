import { conditions, effect, EffectTrigger, on, ops, type NativeEffectContext } from '@arcadia-eternity/content-sdk'

@effect({ id: 'min-damage-200', sourceKind: 'skill' })
export class MinimumSkillDamage200 {
  @on(EffectTrigger.OnBeforeCalculateDamage)
  static apply(ctx: NativeEffectContext<EffectTrigger.OnBeforeCalculateDamage>) {
    if (conditions.selfUsesSkill(ctx) && ctx.parent.origin.trigger !== 'effect') {
      ops.setDamageThreshold({ min: 200 })(ctx, [ctx.parent])
    }
  }
}
