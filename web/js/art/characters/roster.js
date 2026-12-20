// The cast of Kortbordet: ~30 opponents and 4 bosses.
//
// Every entry is plain data. `look` drives the procedural painter (paint.js),
// `personality` picks the quote archetype (quotes.js), `tier` is the skill
// tier the campaign uses (1 = beginner tables .. 4 = sharks).
//
// look fields
//   skin        hex
//   face        'oval' | 'round' | 'square' | 'long' | 'heart'
//   age         0 child, 1 young, 2 middle, 3 elderly
//   build       'slim' | 'normal' | 'broad'
//   hair        { style, color }  style: short side slick bun bob long wavy curly afro ponytail
//                                 braids spiky bald balding pixie locs headwrap hijab
//   eyes        iris colour        lashes: bool (longer, darker lashes)
//   brows       colour (defaults to darker hair)
//   nose        'small' | 'button' | 'long' | 'broad' | 'hook'
//   lips        colour (optional lipstick)   makeup: eyeshadow colour
//   facial      none | stubble | mustache | handlebar | goatee | beard | fullbeard | pencil | chinstrap
//   glasses     none | round | square | cateye | sunglasses | monocle | half
//   hat         { type, color, color2 }  type: captain beanie sunhat fedora safari beret cap tophat crown
//                                         hood headphones flower flowers bandana
//   earrings    none | studs | hoops | pearls | drops   (+ earColor)
//   necklace    none | pearls | chain | pendant | beads | sharktooth | shells | stethoscope | medallion | scarf
//   outfit      { type, c1, c2, c3, pattern }
//   freckles, wrinkles(auto by age), cardBack colour, accent colour

export const ROSTER = [
  // ───────────── garden
  {
    id: 'greta', name: 'Grandma Greta', name_sv: 'Farmor Greta', scene: 'garden', tier: 1, personality: 'warm',
    title: { en: 'The Knitting Grandma', sv: 'Den stickande farmodern' },
    bio: { en: 'Has knitted 412 sweaters and never lost a game of Finns i sjön on purpose.', sv: 'Har stickat 412 tröjor och har aldrig förlorat Finns i sjön med flit.' },
    look: { skin: '#f3d3bf', face: 'round', age: 3, build: 'normal', hair: { style: 'bun', color: '#dcd8d4' }, eyes: '#5f86a8', lashes: true,
      nose: 'button', lips: '#c27a7d', glasses: 'round', glassesColor: '#b8913a', earrings: 'pearls', necklace: 'pearls',
      outfit: { type: 'cardigan', c1: '#9b7cb8', c2: '#f6efe6', c3: '#e9d9a8', pattern: 'knit' }, cardBack: '#7a4f9a', accent: '#b89ad6' },
  },
  {
    id: 'tore', name: 'Gardener Tore', name_sv: 'Trädgårds-Tore', scene: 'garden', tier: 1, personality: 'outdoorsy',
    title: { en: 'Keeper of the Rhubarb', sv: 'Rabarberns väktare' },
    bio: { en: 'Talks to his tomatoes. They say he talks to his cards too.', sv: 'Pratar med sina tomater. Det sägs att han pratar med korten också.' },
    look: { skin: '#e9b896', face: 'square', age: 3, build: 'broad', hair: { style: 'short', color: '#8f8578' }, eyes: '#6a7d4a',
      nose: 'broad', facial: 'fullbeard', facialColor: '#a39a8c', hat: { type: 'sunhat', color: '#e2c27a', color2: '#6b8f3a' },
      outfit: { type: 'flannel', c1: '#4f7a3a', c2: '#2c4a22', c3: '#efe6d2', pattern: 'check' }, cardBack: '#3f6b2b', accent: '#8cc06a' },
  },
  {
    id: 'rosa', name: 'Rosa Martínez', scene: 'garden', tier: 2, personality: 'cheerful',
    title: { en: 'The Rose Whisperer', sv: 'Rosviskerskan' },
    bio: { en: 'Florist from Sevilla who plays cards like she arranges flowers: with flair.', sv: 'Florist från Sevilla som spelar kort som hon binder buketter: med stil.' },
    look: { skin: '#c98e64', face: 'heart', age: 1, build: 'slim', hair: { style: 'wavy', color: '#241612' }, eyes: '#4a2e1a', lashes: true,
      nose: 'small', lips: '#b8323e', makeup: '#8a4a5a', hat: { type: 'flower', color: '#d8233a' }, earrings: 'hoops', earColor: '#e0b84a',
      outfit: { type: 'blouse', c1: '#fbf4ea', c2: '#d8233a', c3: '#2f8a4a' }, cardBack: '#b8233a', accent: '#ff6a7a' },
  },
  // ───────────── café
  {
    id: 'lisa', name: 'Lisa', scene: 'cafe', tier: 1, personality: 'cheerful',
    title: { en: 'The Barista', sv: 'Baristan' },
    bio: { en: 'Draws hearts in the latte foam and plays Hjärter during her breaks.', sv: 'Ritar hjärtan i mjölkskummet och spelar Hjärter på rasterna.' },
    look: { skin: '#f5d6c2', face: 'oval', age: 1, build: 'slim', hair: { style: 'ponytail', color: '#a4502a' }, eyes: '#4e7a52', lashes: true,
      nose: 'button', lips: '#d0717a', freckles: true, earrings: 'studs', earColor: '#e8e8f0',
      outfit: { type: 'apron', c1: '#f2ead8', c2: '#6b4630', c3: '#e9c46a', pattern: 'stripes' }, cardBack: '#6b4630', accent: '#e9a46a' },
  },
  {
    id: 'pierre', name: 'Pierre', scene: 'cafe', tier: 2, personality: 'artist',
    title: { en: 'The Brooding Poet', sv: 'Den grubblande poeten' },
    bio: { en: 'Writes sonnets about the queen of spades. Never smiles while winning.', sv: 'Skriver sonetter om spaderdam. Ler aldrig när han vinner.' },
    look: { skin: '#efc6a8', face: 'long', age: 2, build: 'slim', hair: { style: 'side', color: '#2a211c' }, eyes: '#3c3026',
      nose: 'long', facial: 'goatee', hat: { type: 'beret', color: '#1e1e24' }, necklace: 'scarf', neckColor: '#b0283a',
      outfit: { type: 'turtleneck', c1: '#24232a', c2: '#3a3842' }, cardBack: '#24232a', accent: '#c94a5a' },
  },
  {
    id: 'aisha', name: 'Aisha', scene: 'cafe', tier: 2, personality: 'clever',
    title: { en: 'The Maths Student', sv: 'Mattestudenten' },
    bio: { en: 'Counts cards for fun and explains probability between tricks.', sv: 'Räknar kort för nöjes skull och förklarar sannolikhet mellan sticken.' },
    look: { skin: '#b07a55', face: 'oval', age: 1, build: 'slim', hair: { style: 'hijab', color: '#1d7a7a' }, hijabColor: '#1f7f84', eyes: '#3b2414', lashes: true,
      nose: 'small', lips: '#9a5a50', glasses: 'square', glassesColor: '#2a2a2a',
      outfit: { type: 'cardigan', c1: '#d6a43a', c2: '#f4efe6', c3: '#8a6a2a' }, cardBack: '#1f7f84', accent: '#44c2c8' },
  },
  // ───────────── game room
  {
    id: 'kenji', name: 'Kenji', scene: 'gameroom', tier: 2, personality: 'nerd',
    title: { en: 'The Speedrunner', sv: 'Speedrunnern' },
    bio: { en: 'Holds three world records and plays every card in under a second.', sv: 'Har tre världsrekord och spelar varje kort på under en sekund.' },
    look: { skin: '#f0d0ae', face: 'oval', age: 1, build: 'slim', hair: { style: 'spiky', color: '#17151a' }, eyes: '#2e1e14',
      nose: 'small', hat: { type: 'headphones', color: '#d8283a', color2: '#2a2a30' },
      outfit: { type: 'hoodie', c1: '#2b3a6b', c2: '#5ad0ff', c3: '#e8e8f0', pattern: 'print' }, cardBack: '#2b3a6b', accent: '#5ad0ff' },
  },
  {
    id: 'zoe', name: 'Zoe "Pixel"', scene: 'gameroom', tier: 3, personality: 'nerd',
    title: { en: 'The Pixel Artist', sv: 'Pixelkonstnären' },
    bio: { en: 'Pink hair, 8-bit heart and a perfect memory for discarded cards.', sv: 'Rosa hår, 8-bitarshjärta och perfekt minne för slängda kort.' },
    look: { skin: '#f4d4c0', face: 'heart', age: 1, build: 'slim', hair: { style: 'bob', color: '#f06aa8' }, brows: '#6a3a4a', eyes: '#5a3a8a', lashes: true,
      nose: 'button', lips: '#c0507a', freckles: true, glasses: 'round', glassesColor: '#3a2a5a', earrings: 'hoops', earColor: '#c8c8d8',
      outfit: { type: 'tshirt', c1: '#6a3aa8', c2: '#ff5a8a', pattern: 'pixelheart' }, cardBack: '#6a3aa8', accent: '#ff7ac0' },
  },
  {
    id: 'bosse', name: 'Bosse', scene: 'gameroom', tier: 1, personality: 'joker',
    title: { en: 'The Arcade Owner', sv: 'Spelhallsägaren' },
    bio: { en: 'Runs the arcade, laughs at his own jokes, loses on purpose to kids.', sv: 'Driver spelhallen, skrattar åt sina egna skämt och förlorar med flit mot barn.' },
    look: { skin: '#eab99a', face: 'round', age: 2, build: 'broad', hair: { style: 'short', color: '#5a3d28' }, eyes: '#4a3424',
      nose: 'broad', facial: 'mustache', hat: { type: 'cap', color: '#c8302a', color2: '#f2f2f2' },
      outfit: { type: 'tshirt', c1: '#2a6ab0', c2: '#f2c43a', pattern: 'stripes' }, cardBack: '#c8302a', accent: '#ffcc33' },
  },
  // ───────────── living room
  {
    id: 'sven', name: 'Grandpa Sven', name_sv: 'Morfar Sven', scene: 'livingroom', tier: 1, personality: 'warm',
    title: { en: 'The Storyteller', sv: 'Berättaren' },
    bio: { en: 'Every card reminds him of a story from 1962.', sv: 'Varje kort påminner honom om en historia från 1962.' },
    look: { skin: '#f1c8b0', face: 'round', age: 3, build: 'broad', hair: { style: 'balding', color: '#e8e6e2' }, eyes: '#6a8aa8',
      nose: 'broad', facial: 'fullbeard', facialColor: '#ecebe8', glasses: 'half', glassesColor: '#6a4a2a',
      outfit: { type: 'sweater', c1: '#b0303a', c2: '#f4f0e8', pattern: 'nordic' }, cardBack: '#b0303a', accent: '#ff7a6a' },
  },
  {
    id: 'karin', name: 'Mum Karin', name_sv: 'Mamma Karin', scene: 'livingroom', tier: 1, personality: 'warm',
    title: { en: 'Fika Champion', sv: 'Fikamästarinnan' },
    bio: { en: 'Organises the family card night. Bakes cinnamon buns for the winner.', sv: 'Ordnar familjens kortkväll. Bakar kanelbullar till vinnaren.' },
    look: { skin: '#f6d8c4', face: 'oval', age: 2, build: 'normal', hair: { style: 'bob', color: '#d8b46a' }, eyes: '#4a7aa0', lashes: true,
      nose: 'small', lips: '#c46a72', necklace: 'pendant', neckColor: '#e0b84a', earrings: 'studs', earColor: '#e0b84a',
      outfit: { type: 'cardigan', c1: '#2e8a8a', c2: '#faf3e8', c3: '#f0e2c0' }, cardBack: '#2e8a8a', accent: '#6ad0c8' },
  },
  {
    id: 'olle', name: 'Little Olle', name_sv: 'Lille Olle', scene: 'livingroom', tier: 1, personality: 'kid',
    title: { en: 'The Seven-Year-Old', sv: 'Sjuåringen' },
    bio: { en: 'Just learned Svarte Petter and is very, very sure he will win.', sv: 'Har precis lärt sig Svarte Petter och är väldigt, väldigt säker på att vinna.' },
    look: { skin: '#f8dcc8', face: 'round', age: 0, build: 'slim', hair: { style: 'curly', color: '#e8c86a' }, eyes: '#4a8ac8',
      nose: 'button', freckles: true, outfit: { type: 'tshirt', c1: '#2a7ac8', c2: '#f8d43a', pattern: 'stripes' }, cardBack: '#2a7ac8', accent: '#ffd84a' },
  },
  // ───────────── beach
  {
    id: 'ove', name: 'Captain Ove', name_sv: 'Kapten Ove', scene: 'beach', tier: 2, personality: 'sailor',
    title: { en: 'The Old Sea Dog', sv: 'Den gamle sjöbjörnen' },
    bio: { en: 'Sailed the seven seas and played Whist in every harbour.', sv: 'Har seglat de sju haven och spelat whist i varje hamn.' },
    look: { skin: '#e2a888', face: 'square', age: 3, build: 'broad', hair: { style: 'short', color: '#efefef' }, eyes: '#3a6a9a',
      nose: 'broad', facial: 'fullbeard', facialColor: '#f4f4f2', hat: { type: 'captain', color: '#f6f6f4', color2: '#1c2a4a' },
      outfit: { type: 'uniform', c1: '#1c2a4a', c2: '#e0b84a', c3: '#f4f4f4' }, cardBack: '#1c2a4a', accent: '#e0b84a' },
  },
  {
    id: 'sandra', name: 'Surf-Sandra', scene: 'beach', tier: 2, personality: 'cool',
    title: { en: 'Queen of the Waves', sv: 'Vågornas drottning' },
    bio: { en: 'Waits for the perfect wave and the perfect hand with the same calm.', sv: 'Väntar på den perfekta vågen och den perfekta handen med samma lugn.' },
    look: { skin: '#dba27a', face: 'oval', age: 1, build: 'slim', hair: { style: 'long', color: '#f0d690' }, brows: '#a07a4a', eyes: '#3a8ab0', lashes: true,
      nose: 'small', lips: '#c87a70', freckles: true, glasses: 'sunglasses', glassesColor: '#2ac0c8', necklace: 'shells',
      outfit: { type: 'tank', c1: '#20b0b8', c2: '#f8f8f0' }, cardBack: '#20a0b0', accent: '#5ae0e8' },
  },
  {
    id: 'kalle', name: 'Kalle Kanon', scene: 'beach', tier: 1, personality: 'joker',
    title: { en: 'The Beach Bum', sv: 'Strandlodaren' },
    bio: { en: 'Has worn the same Hawaiian shirt since 1994. Excellent at Krig.', sv: 'Har burit samma hawaiiskjorta sedan 1994. Utmärkt på Krig.' },
    look: { skin: '#e4ae88', face: 'round', age: 2, build: 'broad', hair: { style: 'short', color: '#6a4a2a' }, eyes: '#5a4a3a',
      nose: 'broad', facial: 'stubble', glasses: 'sunglasses', glassesColor: '#1a1a1a',
      outfit: { type: 'hawaiian', c1: '#f08a2a', c2: '#fff2c0', c3: '#2a8a4a' }, cardBack: '#f08a2a', accent: '#ffb050' },
  },
  {
    id: 'leilani', name: 'Leilani', scene: 'beach', tier: 3, personality: 'cheerful',
    title: { en: 'The Hula Dancer', sv: 'Huladansaren' },
    bio: { en: 'Dances between rounds and never forgets which cards have been played.', sv: 'Dansar mellan omgångarna och glömmer aldrig vilka kort som spelats.' },
    look: { skin: '#b87b52', face: 'oval', age: 1, build: 'slim', hair: { style: 'long', color: '#1a120e' }, eyes: '#3a2414', lashes: true,
      nose: 'small', lips: '#b04a50', hat: { type: 'flower', color: '#ff8ab0' }, necklace: 'beads', neckColor: '#ffd04a',
      outfit: { type: 'hawaiian', c1: '#e8487a', c2: '#fff0f4', c3: '#3a9a5a', sleeve: 'none' }, cardBack: '#e8487a', accent: '#ff9ac0' },
  },
  // ───────────── woods
  {
    id: 'johan', name: 'Johan the Hunter', name_sv: 'Jägar-Johan', scene: 'woods', tier: 2, personality: 'outdoorsy',
    title: { en: 'Man of the Forest', sv: 'Skogens man' },
    bio: { en: 'Can track a moose for days and a trump card for hours.', sv: 'Kan spåra en älg i dagar och ett trumfkort i timmar.' },
    look: { skin: '#f0c8a8', face: 'square', age: 2, build: 'broad', hair: { style: 'short', color: '#b0582a' }, eyes: '#5a7a4a',
      nose: 'broad', facial: 'fullbeard', facialColor: '#a8522a', hat: { type: 'beanie', color: '#e8682a', color2: '#c8501a' },
      outfit: { type: 'flannel', c1: '#b02a2a', c2: '#2a1a1a', c3: '#4a4a4a', pattern: 'check' }, cardBack: '#7a2a1a', accent: '#ff8a4a' },
  },
  {
    id: 'saga', name: 'Saga', scene: 'woods', tier: 3, personality: 'artist',
    title: { en: 'The Forest Witch', sv: 'Skogsfrun' },
    bio: { en: 'Reads the future in moss and tea leaves. Reads your hand too.', sv: 'Läser framtiden i mossa och teblad. Och i din hand.' },
    look: { skin: '#f4d8c6', face: 'heart', age: 1, build: 'slim', hair: { style: 'braids', color: '#8a3a1e' }, eyes: '#3a7a4a', lashes: true,
      nose: 'small', lips: '#b06a6a', freckles: true, hat: { type: 'flowers', color: '#f0e070', color2: '#c8a0e0' }, necklace: 'pendant', neckColor: '#6ac08a',
      outfit: { type: 'dress', c1: '#3a6a3a', c2: '#e0c070', neckline: 'v', sleeve: 'long' }, cardBack: '#2a5a3a', accent: '#8ae0a0' },
  },
  {
    id: 'birgitta', name: 'Mushroom Birgitta', name_sv: 'Svamp-Birgitta', scene: 'woods', tier: 2, personality: 'warm',
    title: { en: 'The Chanterelle Hunter', sv: 'Kantarelljägaren' },
    bio: { en: 'Knows every secret mushroom spot and never tells. Same with her cards.', sv: 'Känner till alla hemliga svampställen och avslöjar inget. Samma sak med korten.' },
    look: { skin: '#f2cfb8', face: 'long', age: 3, build: 'normal', hair: { style: 'pixie', color: '#b8b4ae' }, eyes: '#6a7a5a',
      nose: 'long', lips: '#b07070', glasses: 'cateye', glassesColor: '#7a2a5a', earrings: 'drops', earColor: '#e0a040',
      outfit: { type: 'raincoat', c1: '#f2c42a', c2: '#3a5a8a' }, cardBack: '#c89a1a', accent: '#ffd84a' },
  },
  // ───────────── jungle
  {
    id: 'tembo', name: 'Mama Tembo', scene: 'jungle', tier: 3, personality: 'adventurer',
    title: { en: 'The Jungle Guide', sv: 'Djungelguiden' },
    bio: { en: 'Has guided explorers through the jungle for thirty years. Fears nothing.', sv: 'Har guidat upptäcktsresande genom djungeln i trettio år. Rädd för ingenting.' },
    look: { skin: '#5e3a26', face: 'round', age: 2, build: 'broad', hair: { style: 'headwrap', color: '#e8762a' }, wrapColor2: '#2a8a4a', eyes: '#2a160c', lashes: true,
      nose: 'broad', lips: '#7a3a34', earrings: 'hoops', earColor: '#e8c04a', necklace: 'beads', neckColor: '#e84a3a',
      outfit: { type: 'safari', c1: '#c8a870', c2: '#8a6a3a' }, cardBack: '#c86a2a', accent: '#ffb04a' },
  },
  {
    id: 'ahmed', name: 'Dr. Ahmed', scene: 'jungle', tier: 3, personality: 'clever',
    title: { en: 'The Field Doctor', sv: 'Fältläkaren' },
    bio: { en: 'Diagnoses a bluff faster than a fever. Plays with clinical precision.', sv: 'Diagnostiserar en bluff snabbare än en feber. Spelar med klinisk precision.' },
    look: { skin: '#b5825a', face: 'oval', age: 2, build: 'normal', hair: { style: 'side', color: '#1e1814' }, eyes: '#3a2414',
      nose: 'long', facial: 'beard', facialColor: '#1e1814', glasses: 'square', glassesColor: '#4a3a2a', hat: { type: 'safari', color: '#d8c49a', color2: '#7a5a3a' },
      necklace: 'stethoscope', outfit: { type: 'safari', c1: '#e8e0cc', c2: '#9a8a6a' }, cardBack: '#4a7a8a', accent: '#7ad0e0' },
  },
  {
    id: 'lindqvist', name: 'Professor Lindqvist', scene: 'jungle', tier: 4, personality: 'adventurer',
    title: { en: 'The Archaeologist', sv: 'Arkeologen' },
    bio: { en: 'Found a 3,000-year-old deck in a temple. Plays like he has nothing to lose.', sv: 'Hittade en 3000 år gammal kortlek i ett tempel. Spelar som om han inte har något att förlora.' },
    look: { skin: '#e8b898', face: 'square', age: 2, build: 'normal', hair: { style: 'side', color: '#6a4a2a' }, eyes: '#4a6a8a',
      nose: 'long', facial: 'stubble', hat: { type: 'fedora', color: '#7a5434', color2: '#3a2414' },
      outfit: { type: 'leather', c1: '#6a3e22', c2: '#d8ccb0' }, cardBack: '#6a3e22', accent: '#e0a060' },
  },
  // ───────────── lounge
  {
    id: 'jonas', name: 'Jazz-Jonas', scene: 'lounge', tier: 3, personality: 'cool',
    title: { en: 'The Saxophonist', sv: 'Saxofonisten' },
    bio: { en: 'Improvises on stage and at the card table. Never plays the same game twice.', sv: 'Improviserar på scen och vid kortbordet. Spelar aldrig samma parti två gånger.' },
    look: { skin: '#8a5636', face: 'long', age: 2, build: 'slim', hair: { style: 'slick', color: '#141010' }, eyes: '#2a160c',
      nose: 'broad', facial: 'pencil', outfit: { type: 'tux', c1: '#5a1a2a', c2: '#f4f0ea', c3: '#141414' }, cardBack: '#5a1a2a', accent: '#e0a040' },
  },
  {
    id: 'viola', name: 'Lady Viola', scene: 'lounge', tier: 4, personality: 'posh',
    title: { en: 'The Velvet Voice', sv: 'Sammetsrösten' },
    bio: { en: 'Sings torch songs at midnight and takes your money by one.', sv: 'Sjunger smäktande sånger vid midnatt och har tagit dina pengar vid ett.' },
    look: { skin: '#f0cdb4', face: 'heart', age: 2, build: 'slim', hair: { style: 'wavy', color: '#1a1014' }, eyes: '#3a5a3a', lashes: true,
      nose: 'small', lips: '#b0102a', makeup: '#5a2a4a', earrings: 'drops', earColor: '#e8e8ff', necklace: 'pearls',
      outfit: { type: 'dress', c1: '#a8102a', c2: '#f0c0c8', neckline: 'sweetheart', sleeve: 'none', pattern: 'sequins' }, cardBack: '#7a0a1a', accent: '#ff4a6a' },
  },
  {
    id: 'chen', name: 'Mr. Chen', scene: 'lounge', tier: 4, personality: 'cold',
    title: { en: 'The Investor', sv: 'Investeraren' },
    bio: { en: 'Treats every hand like a quarterly report. Rarely wrong.', sv: 'Behandlar varje hand som en kvartalsrapport. Har sällan fel.' },
    look: { skin: '#ecc8a2', face: 'square', age: 2, build: 'normal', hair: { style: 'side', color: '#2a2a2e', gray: 0.3 }, eyes: '#2a1a10',
      nose: 'small', glasses: 'square', glassesColor: '#1a1a1a', outfit: { type: 'suit', c1: '#4a4e58', c2: '#f4f6fa', c3: '#2a5aa8', pattern: 'pinstripe' }, cardBack: '#2a3a5a', accent: '#6a9ae0' },
  },
  // ───────────── club
  {
    id: 'gustaf', name: 'Count Gustaf', name_sv: 'Greve Gustaf', scene: 'club', tier: 3, personality: 'posh',
    title: { en: 'The Old Nobleman', sv: 'Den gamle adelsmannen' },
    bio: { en: 'Twelfth of his name. Plays Whist as his great-great-grandfather did.', sv: 'Den tolfte i sin släkt. Spelar whist som hans farfars farfar gjorde.' },
    look: { skin: '#f2d0bc', face: 'long', age: 3, build: 'slim', hair: { style: 'slick', color: '#c8c4c0' }, eyes: '#5a7a9a',
      nose: 'hook', facial: 'handlebar', facialColor: '#d8d4d0', glasses: 'monocle', glassesColor: '#d4aa40',
      outfit: { type: 'waistcoat', c1: '#5a2a4a', c2: '#f6f2ea', c3: '#1a1a2a', neckwear: 'bowtie' }, cardBack: '#5a2a4a', accent: '#d4aa40' },
  },
  {
    id: 'maggan', name: 'Maggan Lind', scene: 'club', tier: 2, personality: 'warm',
    title: { en: 'The Bridge Lady', sv: 'Bridgedamen' },
    bio: { en: 'Club chairwoman since 1987. Sweet as sugar until you renege.', sv: 'Klubbens ordförande sedan 1987. Söt som socker tills du gör en revoke.' },
    look: { skin: '#f4d6c6', face: 'round', age: 3, build: 'normal', hair: { style: 'curly', color: '#cfcad2' }, eyes: '#6a6aa0', lashes: true,
      nose: 'small', lips: '#c0506a', makeup: '#8a7ab0', earrings: 'pearls', necklace: 'pearls',
      outfit: { type: 'blouse', c1: '#283a6a', c2: '#e8e0c8', c3: '#283a6a', sleeve: 'long' }, cardBack: '#283a6a', accent: '#a0b0f0' },
  },
  {
    id: 'reginald', name: 'Sir Reginald', scene: 'club', tier: 4, personality: 'posh',
    title: { en: 'The Retired Colonel', sv: 'Den pensionerade översten' },
    bio: { en: 'Commands the card table like a regiment. Tea at five, sharp.', sv: 'Kommenderar kortbordet som ett regemente. Te klockan fem, prick.' },
    look: { skin: '#f0c4ac', face: 'square', age: 3, build: 'broad', hair: { style: 'balding', color: '#b8b0a8' }, eyes: '#4a6a8a',
      nose: 'broad', facial: 'mustache', facialColor: '#c8c0b8', outfit: { type: 'suit', c1: '#7a6040', c2: '#f4f0e6', c3: '#2a5a3a', pattern: 'check' }, cardBack: '#2a5a3a', accent: '#c0a060' },
  },
  {
    id: 'sofia', name: 'Sofia Petrova', scene: 'club', tier: 4, personality: 'cold',
    title: { en: 'The Grandmaster', sv: 'Stormästaren' },
    bio: { en: 'Chess grandmaster who switched to cards. Thinks twelve tricks ahead.', sv: 'Schackstormästare som bytte till kort. Tänker tolv stick framåt.' },
    look: { skin: '#f6dccc', face: 'long', age: 2, build: 'slim', hair: { style: 'bun', color: '#2a1a16' }, eyes: '#4a5a6a', lashes: true,
      nose: 'long', lips: '#a0202a', earrings: 'studs', earColor: '#f0f0ff',
      outfit: { type: 'turtleneck', c1: '#1a1a1e', c2: '#2e2e34' }, cardBack: '#1a1a1e', accent: '#e0e0e8' },
  },
  {
    id: 'magnus', name: 'Magnus the Magician', name_sv: 'Magiker-Magnus', scene: 'gameroom', tier: 4, personality: 'artist',
    title: { en: 'The Illusionist', sv: 'Illusionisten' },
    bio: { en: 'Pulls aces from your ear. Swears he never does it during a game.', sv: 'Drar ess ur ditt öra. Svär att han aldrig gör det under ett parti.' },
    look: { skin: '#eec2a4', face: 'long', age: 2, build: 'slim', hair: { style: 'slick', color: '#1a1414' }, eyes: '#3a2a4a',
      nose: 'long', facial: 'goatee', outfit: { type: 'waistcoat', c1: '#9a1a2a', c2: '#f6f2ea', c3: '#141414', neckwear: 'bowtie' }, cardBack: '#9a1a2a', accent: '#ffd04a' },
  },

  // ───────────── bosses
  {
    id: 'baron', name: 'The Baron of Bluff', name_sv: 'Baronen av Bluff', scene: 'club', tier: 2, boss: 1, personality: 'boss_baron',
    title: { en: 'Master of Deception', sv: 'Bedrägeriets mästare' },
    bio: { en: 'Nobody has ever seen his real cards. Some say he has none.', sv: 'Ingen har någonsin sett hans riktiga kort. Vissa säger att han inte har några.' },
    look: { skin: '#f0d4c8', face: 'long', age: 2, build: 'slim', hair: { style: 'slick', color: '#16121a' }, eyes: '#7a3aa8',
      nose: 'hook', facial: 'handlebar', facialColor: '#16121a', glasses: 'monocle', glassesColor: '#e0c060',
      hat: { type: 'tophat', color: '#16121a', color2: '#7a2aa8' }, outfit: { type: 'tux', c1: '#1a1622', c2: '#f4f0ea', c3: '#7a2aa8' },
      cape: '#1a1222', capeLining: '#6a1a8a', aura: '#a060ff', particles: 'suits', prop: 'cane', scale: 1.1, cardBack: '#3a1a5a', accent: '#b070ff' },
  },
  {
    id: 'madame', name: 'Madame Darkness', name_sv: 'Madame Mörker', scene: 'woods', tier: 3, boss: 2, personality: 'boss_madame',
    title: { en: 'Seer of Fates', sv: 'Ödenas siare' },
    bio: { en: 'She has already seen how this game ends. Have you?', sv: 'Hon har redan sett hur det här partiet slutar. Har du?' },
    look: { skin: '#e8cfc8', face: 'heart', age: 2, build: 'slim', hair: { style: 'long', color: '#100c16' }, eyes: '#c070ff', lashes: true,
      nose: 'small', lips: '#5a1a4a', makeup: '#4a1a6a', glowEyes: '#d890ff', earrings: 'drops', earColor: '#b070ff', necklace: 'medallion', neckColor: '#c8a0ff',
      hat: { type: 'hood', color: '#2a1440', color2: '#e0c060' }, outfit: { type: 'gown', c1: '#2a1440', c2: '#c8a0ff' },
      cape: '#1a0c2a', capeLining: '#4a1a6a', aura: '#8a40ff', particles: 'wisps', prop: 'orb', scale: 1.12, cardBack: '#2a1440', accent: '#c080ff' },
  },
  {
    id: 'hajen', name: 'The Shark', name_sv: 'Hajen', scene: 'beach', tier: 4, boss: 3, personality: 'boss_shark',
    title: { en: 'The Card Shark', sv: 'Korthajen' },
    bio: { en: 'Smells weakness from across the room. Has never lost a hand he cared about.', sv: 'Känner lukten av svaghet från andra sidan rummet. Har aldrig förlorat en hand han brytt sig om.' },
    look: { skin: '#dcb49a', face: 'square', age: 2, build: 'broad', hair: { style: 'slick', color: '#b8c0c8' }, eyes: '#3a8a9a',
      nose: 'broad', facial: 'stubble', facialColor: '#8a9098', glasses: 'sunglasses', glassesColor: '#0a1a2a', scar: true, goldTooth: true,
      necklace: 'sharktooth', outfit: { type: 'suit', c1: '#1a2a3a', c2: '#0a0a12', c3: '#c8a040', pattern: 'pinstripe' },
      cape: '#0e1a28', capeLining: '#1a6a8a', aura: '#20b0d0', particles: 'bubbles', prop: 'aces', scale: 1.14, cardBack: '#0e2a3a', accent: '#40d0f0' },
  },
  {
    id: 'kortkungen', name: 'The Card King', name_sv: 'Kortkungen', scene: 'lounge', tier: 4, boss: 4, personality: 'boss_king',
    title: { en: 'Ruler of All Decks', sv: 'Alla kortlekars härskare' },
    bio: { en: 'The King of Hearts, Spades, Diamonds and Clubs. Undefeated for a thousand years.', sv: 'Kung av hjärter, spader, ruter och klöver. Obesegrad i tusen år.' },
    look: { skin: '#f0cdb0', face: 'square', age: 3, build: 'broad', hair: { style: 'wavy', color: '#e8e4dc' }, eyes: '#e0a020',
      nose: 'long', facial: 'fullbeard', facialColor: '#efece6', glowEyes: '#ffd040',
      hat: { type: 'crown', color: '#e8b830', color2: '#b0102a' }, necklace: 'medallion', neckColor: '#ffd040',
      outfit: { type: 'robe', c1: '#a0102a', c2: '#f4f0e8', c3: '#e8b830' },
      cape: '#8a0a22', capeLining: '#f4f0e8', aura: '#ffc030', particles: 'cards', prop: 'scepter', scale: 1.2, cardBack: '#8a0a22', accent: '#ffd040' },
  },
];

export const BY_ID = Object.fromEntries(ROSTER.map((c) => [c.id, c]));
export const BOSSES = ROSTER.filter((c) => c.boss).sort((a, b) => a.boss - b.boss);
/** Level at which each boss appears. */
export const BOSS_LEVEL = { 1: 10, 2: 20, 3: 30, 4: 40 };
