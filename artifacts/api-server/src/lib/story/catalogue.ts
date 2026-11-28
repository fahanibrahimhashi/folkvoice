/**
 * Source-checked versions, not a universal folklore index.
 * Unsupported descriptions fail closed rather than using unsourced model memory.
 * Plot notes below abridge these specific public-domain texts, not modern films.
 */
export interface Tale {
  id: string;
  title: string;
  origin: string;
  aliases: string[];
  characters: string[];
  events: string[];
  moral: string;
  sources: { label: string; url: string }[];
}
const aesop = (id: string, title: string, page: string, characters: string[], events: string[], moral: string, aliases: string[] = []): Tale => ({
  id, title, aliases, characters, events, moral,
  origin: "Ancient Greek fable tradition — Aesop; The Aesop for Children (1919).",
  sources: [{ label: "Library of Congress — The Aesop for Children", url: `https://read.gov/aesop/${page}.html` }],
});
const grimm = (id: string, title: string, chapter: string, characters: string[], events: string[], moral: string, aliases: string[] = []): Tale => ({
  id, title, aliases, characters, events, moral,
  origin: "Germany — Brothers Grimm, Children's and Household Tales; Margaret Hunt's 1884 translation.",
  sources: [{ label: "Grimm's Household Tales — Margaret Hunt translation", url: `https://en.wikisource.org/wiki/Grimm%27s_Household_Tales,_Volume_1/${chapter}` }],
});
export const tales: readonly Tale[] = [
  {
    id: "swahili-monkey-shark", title: "The Monkey and the Shark", aliases: ["The Heart of a Monkey", "monkey shark heart", "kuyu", "sultan"],
    origin: "Zanzibar, East Africa — Swahili oral tradition, recorded by Edward Steere; The Heart of a Monkey in Andrew Lang's The Lilac Fairy Book (1910).",
    characters: ["monkey", "shark", "sick sultan (mentioned)"],
    events: [
      "A monkey lives by a fruit tree overhanging the sea and shares its kuyu fruit with a shark; they become friends.",
      "The shark invites the monkey to his home and carries him on his back out to sea.",
      "During the voyage the shark reveals that his country's sick sultan needs a monkey's heart as a cure. It is NOT a crocodile's wife asking for the heart.",
      "The monkey calmly pretends that monkeys leave their hearts hanging in trees at home and that he came without his heart.",
      "The shark believes him and carries him back to fetch it. The monkey climbs safely into his tree.",
      "The monkey refuses to go again and bids the shark farewell. The source's nested washerman's-donkey story may be omitted in this one-minute abridgment of the outer tale, but do not replace it with another plot.",
    ],
    moral: "Presence of mind can save one from betrayal; do not trust a betrayer a second time.",
    sources: [{ label: "The Heart of a Monkey — The Lilac Fairy Book, crediting Steere's Swahili Tales", url: "https://en.wikisource.org/wiki/The_Lilac_Fairy_Book/The_Heart_of_a_Monkey" }],
  },
  {
    id: "panchatantra-monkey-crocodile", title: "The Monkey and the Crocodile", aliases: ["Red-Face", "Ugly-Mug", "rose apples", "jamun", "monkey crocodile wife heart"],
    origin: "India — Panchatantra, Book IV, Loss of Gains; Purnabhadra's recension, Arthur W. Ryder translation (1925).",
    characters: ["monkey Red-Face", "crocodile Ugly-Mug", "crocodile's wife"],
    events: [
      "A monkey in a rose-apple tree beside the sea shares fruit with a crocodile; they become friends. The crocodile takes fruit home to his wife.",
      "His wife wants to eat the monkey's heart because the sweet fruit must have sweetened it, and threatens to starve herself unless he brings it.",
      "The crocodile invites the monkey to his home as a guest and carries him on his back.",
      "Out in deep water he admits that his wife wants the monkey's heart.",
      "In this Ryder version the monkey says he has another, sweeter heart stored in a hole in the rose-apple tree. The crocodile carries him back.",
      "The monkey climbs safely into his tree, points out that no one has two hearts, rebukes the faithless friend, and refuses another invitation. Do NOT replace the wife with a sick sultan or the crocodile with a shark.",
    ],
    moral: "Quick thinking overcomes danger; never trust a faithless friend twice.",
    sources: [{ label: "Panchatantra — Book IV, The Monkey and the Crocodile (Ryder)", url: "https://en.wikisource.org/wiki/The_Panchatantra_(Purnabhadra%27s_Recension_of_1199_CE)/Book_4/The_Monkey_and_the_Crocodile" }],
  },
  aesop("hare-tortoise", "The Hare and the Tortoise", "025", ["hare", "tortoise", "fox as race judge"], [
    "A hare mocks a tortoise's slowness; the tortoise challenges him to a race, and a fox marks the course and judges.",
    "The hare races far ahead and deliberately naps, confident the tortoise cannot beat him.",
    "The tortoise keeps moving steadily, passes the sleeping hare, and nears the finish.",
    "The hare wakes and runs fast but cannot catch up before the tortoise wins.",
  ], "The race is not always to the swift; steady effort beats careless overconfidence.", ["turtle rabbit race", "slow and steady"]),
  aesop("lion-mouse", "The Lion and the Mouse", "007", ["lion", "female mouse", "hunters (net)"], [
    "A mouse accidentally runs across a sleeping lion's nose. He catches her and threatens to kill her.",
    "She begs to be spared and promises to repay him. Amused that a mouse could help him, he lets her go.",
    "Later the lion is trapped in a hunter's net and roars.",
    "The mouse recognizes his voice, finds him, gnaws through the ropes, and frees him.",
  ], "A kindness is never wasted; even the smallest can help the mighty.", ["mouse frees lion net"]),
  aesop("crow-pitcher", "The Crow and the Pitcher", "012", ["thirsty crow"], [
    "In dry weather a thirsty crow finds a tall narrow-necked pitcher with too little water to reach.",
    "The crow drops small pebbles into the pitcher one by one.",
    "Each pebble raises the water until the crow can drink.",
  ], "Using one's wits can solve a difficulty.", ["crow stones water", "crow pebbles jug"]),
  aesop("fox-grapes", "The Fox and the Grapes", "005", ["fox"], [
    "A hungry fox sees ripe grapes hanging high in a vine in a tree.",
    "He leaps and tries running jumps repeatedly but cannot reach them.",
    "He leaves, pretending that the grapes must be sour and not worth having.",
  ], "People often belittle what they cannot obtain.", ["sour grapes"]),
  aesop("boy-wolf", "The Boy Who Cried Wolf", "043", ["shepherd boy", "villagers", "wolf", "sheep"], [
    "A bored shepherd boy twice cries wolf as a trick; villagers rush to help and he laughs at them.",
    "A real wolf comes and attacks the flock.",
    "The boy cries for help, but the villagers no longer believe him and do not come.",
    "The wolf kills many of the sheep and escapes. Do not kill the boy or add a rescue.",
  ], "Liars are not believed even when they tell the truth.", ["The Shepherd Boy and the Wolf"]),
  aesop("wind-sun", "The North Wind and the Sun", "143", ["North Wind", "Sun", "traveler"], [
    "The North Wind and Sun dispute who is stronger and agree to test who can make a traveler remove his cloak.",
    "The harder the Wind blows, the tighter the traveler holds his cloak.",
    "The Sun shines, gently then warmly, and the traveler removes his cloak and rests in shade.",
  ], "Gentleness and kind persuasion succeed where force fails.", ["wind coat traveler"]),
  aesop("golden-egg", "The Goose and the Golden Egg", "091", ["countryman", "goose"], [
    "A countryman's goose lays one golden egg every day, making him rich.",
    "Impatient for more, he kills and cuts open the goose, hoping to get all its gold at once.",
    "He finds no golden eggs inside and has lost his wonderful goose forever.",
  ], "Greed can destroy the source of one's good fortune.", ["goose golden eggs"]),
  aesop("town-country-mouse", "The Town Mouse and the Country Mouse", "004", ["town mouse", "country mouse", "cat", "servants", "house dog"], [
    "The town mouse visits her country relative, finds her simple meal poor, and invites her to a rich town home.",
    "They find luxurious banquet leftovers, but a cat's mewing and scratching frighten them into hiding.",
    "When they return to eat, servants enter followed by a dog.",
    "The country mouse chooses her plain country food with safety and peace over luxury with fear.",
  ], "Simple safety is better than riches with constant fear."),
  aesop("ants-grasshopper", "The Ants and the Grasshopper", "052", ["ants", "grasshopper"], [
    "In late autumn ants dry the grain they stored during summer.",
    "A hungry grasshopper with a fiddle begs for food; he spent summer making music instead of storing food.",
    "The ants tell him that since he played music he can now dance, turn away, and continue working.",
    "This 1919 version does NOT include ants sharing food or a later musical concert; do not add either.",
  ], "There is a time for work and a time for play; prepare for harder times.", ["ant cricket winter"]),
  aesop("fox-stork", "The Fox and the Stork", "016", ["fox", "stork"], [
    "A fox invites a stork to dinner and serves soup in shallow dishes; he can lap it but her long bill cannot.",
    "The stork invites him back and serves a fish dinner in a tall narrow-necked jar.",
    "Her bill can reach it, but the fox can only lick the outside and cannot eat.",
  ], "Do not play tricks on others unless you can stand the same treatment.", ["fox crane dinner"]),
  aesop("fox-crow", "The Fox and the Crow", "027", ["fox", "female crow"], [
    "A fox sees a crow perched in a tree with cheese in her beak.",
    "He flatters her beauty and says she surely has a wonderful voice.",
    "She opens her beak to caw, dropping the cheese into the fox's mouth.",
    "The fox walks away with the cheese and mocks her lack of wits.",
  ], "Flatterers profit at the expense of those who listen to them.", ["crow cheese singing"]),
  aesop("bundle-sticks", "The Bundle of Sticks", "040", ["father", "quarreling sons"], [
    "A father whose sons constantly quarrel asks each to break a bundle of sticks.",
    "None can break the bundle.",
    "He unties it and they easily break individual sticks.",
    "He explains that united they resist enemies, while divided they are weak.",
  ], "In unity there is strength.", ["father sons sticks unity"]),
  grimm("little-red-cap", "Little Red Riding Hood (Little Red-Cap)", "Little_Red-Cap", ["Little Red-Cap", "mother", "grandmother", "wolf", "huntsman"], [
    "A girl in a red cap takes cake and wine to her ill grandmother; her mother warns her not to leave the path.",
    "A wolf learns where she is going and tempts her to pick flowers, then runs ahead and swallows her grandmother.",
    "The wolf disguises himself in grandmother's clothes. The girl questions his large ears, eyes and mouth; he swallows her too.",
    "A huntsman hears the wolf snoring, cuts open his belly, and rescues both alive.",
    "They fill the wolf's belly with heavy stones; he falls dead on waking. Red-Cap resolves to stay on the path. Omit the separate second-wolf episode for brevity, not the rescue. Do not use Perrault's fatal ending or a woodcutter's axe.",
  ], "Heed wise warnings and beware deceptive strangers.", ["red hood grandmother wolf"]),
  grimm("rumpelstiltskin", "Rumpelstiltskin", "Rumpelstiltskin", ["miller", "miller's daughter who becomes queen", "king", "little man Rumpelstiltskin", "messenger", "baby"], [
    "A miller falsely boasts that his daughter can spin straw into gold; the greedy king orders her to do so under threat of death.",
    "A little man spins it for her on three nights: first for a necklace, then a ring, and finally her promise of her first child.",
    "She marries the king, has a baby, and the little man returns to claim it.",
    "He grants three days to guess his name. A messenger overhears him singing his name by a fire.",
    "The queen names Rumpelstiltskin and keeps her child. In anger he stamps his foot into the earth and tears himself in two; describe without graphic embellishment.",
  ], "Deceit and desperate bargains have consequences; discovering the truth breaks the little man's hold.", ["straw gold name baby"]),
];
export const taleById = new Map(tales.map(tale => [tale.id, tale]));
