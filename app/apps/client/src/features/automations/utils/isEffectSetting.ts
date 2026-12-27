/** A setting of the effect in a slot (`par/03`): what it is depends on the effect. */
export const isEffectSetting = (param: string) => /^par\/\d+$/.test(param)
