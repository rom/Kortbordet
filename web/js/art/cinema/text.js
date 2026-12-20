// Cinematic strings, English and Swedish.
export const TEXT = {
  en: {
    title: 'Kortbordet', tagline: 'Classic card games around the table', skip: 'Skip ›',
    presents: 'A table full of friends, rivals and legends',
    level: 'Level', boss: 'BOSS', megaboss: 'FINAL BOSS', objective: 'Goal', scene: 'Venue',
    victory: 'Victory!', victorySub: 'Level {level} cleared', victorySubBoss: '{name} is defeated!',
    defeat: 'Defeat', defeatSub: 'Shuffle up and try again!',
    levelup: 'Level up!', reached: 'You reached level {level}',
    xp: 'Experience', stamina: 'Stamina', strength: 'Strength',
    finaleTitle: 'The Card King has fallen!', finaleSub: 'You are the new Monarch of Cards',
    credits: 'Credits', cast: 'The cast', thanks: 'Thank you for playing!',
    madeWith: 'Made with Go, canvas and a lot of shuffling',
    roles: ['Game design', 'Rules engines', 'Characters & animation', 'Scenes', 'Music & sound', 'Table & cards'],
    challenger: 'A challenger approaches...',
  },
  sv: {
    title: 'Kortbordet', tagline: 'Klassiska kortspel runt bordet', skip: 'Hoppa över ›',
    presents: 'Ett bord fullt av vänner, rivaler och legender',
    level: 'Nivå', boss: 'BOSS', megaboss: 'SLUTBOSS', objective: 'Mål', scene: 'Plats',
    victory: 'Seger!', victorySub: 'Nivå {level} avklarad', victorySubBoss: '{name} är besegrad!',
    defeat: 'Förlust', defeatSub: 'Blanda om och försök igen!',
    levelup: 'Ny nivå!', reached: 'Du har nått nivå {level}',
    xp: 'Erfarenhet', stamina: 'Uthållighet', strength: 'Styrka',
    finaleTitle: 'Kortkungen har fallit!', finaleSub: 'Du är kortens nya monark',
    credits: 'Medverkande', cast: 'Rollista', thanks: 'Tack för att du spelade!',
    madeWith: 'Gjort med Go, canvas och massor av kortblandning',
    roles: ['Speldesign', 'Regelmotorer', 'Figurer & animation', 'Miljöer', 'Musik & ljud', 'Bord & kort'],
    challenger: 'En utmanare närmar sig...',
  },
};
export function tr(lang, key, params = {}) {
  const d = TEXT[lang] || TEXT.en;
  const s = d[key] ?? TEXT.en[key] ?? key;
  return typeof s === 'string' ? s.replace(/\{(\w+)\}/g, (_, k) => params[k] ?? '') : s;
}
