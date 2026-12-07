/** Lower case, without diacritics: "Biserica Învierea" finds "invierea". */
export const foldText = (text: string) =>
  text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
