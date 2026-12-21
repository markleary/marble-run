// Each variant is a complete take. Never splice names into another recording.
import { liveries } from '../src/liveries.ts'
import { courseCalls } from './course-commentary.mjs'

export const packs = {
  broadcast: {
    start: [
      "And they're off! What a race we have in store!",
      "The gate is up, and away we go!",
      "We're racing! Who'll get the jump?",
      "There's the signal! And they're off!",
      "Down comes the field! Here we go!",
      "The wait is over! We're underway!",
    ],
    'start/2': ["Two marbles, one trophy, and they're off!", "Head to head, right from the gate!", "It's a straight duel for the win!"],
    'start/3': ["All three are away!", "A three-way contest, and we're off!", "A trio on the move! Who takes command?"],
    'start/4': ["Four contenders, and away they go!", "All four are rolling! Let's race!", "Four marbles chasing that top spot!"],
    'start/5': ["All five are off and running!", "Five on the track! Who'll lead the way?", "Five marbles, one winner. We're racing!"],
    'start/6': ["All six are charging out of the gate!", "A full field of six, and we're off!", "Six contenders! Here comes the pack!"],
    sprint: [
      "Here comes the dash for the line!", "One last push to the stripe!",
      "The finish line's in sight!", "We're down to the final stretch!",
      "Here we go, the run for home!", "No more room for mistakes!",
      "They're bringing it home now!", "Keep your eyes on that line!",
    ],
    photo: [
      "Too close to call!", "Right to the wire!", "Look at that finish!",
      "I can't split them!", "Oh, this is close!", "Watch the stripe!",
    ],
    changes: [
      "They keep trading the lead!", "Who's going to hold on to first?",
      "What a tussle for the lead!", "Back and forth they go!",
      "Another change up front!", "The lead changes hands again!",
    ],
    release: [
      "And away they go again!", "The survivors are back in action!",
      "A fresh start for the qualifiers!", "The gate opens! We're racing again!",
    ],
    finalPair: [
      "Just two left! Here we go!", "Two finalists, one last sprint!",
      "The final pair are away!", "Down to two! Who wants it more?",
      "And we're off! Winner takes it!", "Side by side for the final leg!",
    ],
  },
  racing: {},
  passes: {},
  obstacles: {},
  checkpoints: {},
  courses: {},
  // Separate new courses so returning players can reuse their cached library.
  tilt: {},
  breakfast: {},
  mail: {},
  cyber: {},
  // These are memories from the booth, independent of who's in today's field.
  booth: {
    story: [
      "My first commentary box was a shoebox. You had to whisper, or the roof came off.",
      "We used to race down my grandmother's banister. She caught the winner in her apron.",
      "Emerald once missed the team bus. Rolled all the way to the track and won.",
      "I called a dead heat in the dark once. Two marbles hit the same saucepan.",
      "Violet still travels in the little velvet bag that carried the whole team to regionals.",
      "They retired the old wooden track last spring. I've got turn three in my kitchen.",
      "Rose used to train on a pool table. Six pockets, and never went down one.",
      "My sister built a finish gate out of toast. We had one race before the dog found it.",
      "Golden yellow's first trophy was a bottle cap. It still goes to every race.",
      "We once stopped a final for twenty minutes. A ladybug was walking the racing line.",
      "The first time I interviewed Vermilion, I put the microphone down. Away they both went.",
      "I learned to call a photo finish from my dad. He'd say, son, wait for the photo.",
      "Azure won the seaside cup on a track made of sand. They had to beat the tide.",
      "At my first night race, every parent brought a flashlight. The spotlight followed their own kid.",
      "Our school champion went missing in June. Turned up in September in the chalk tray.",
      "I still have the stopwatch from my first final. Couldn't bring myself to reset it.",
    ],
    quip: [
      "Did you folks know my mother's name is Azure? Hi, Mum!",
      "Apparently my desk slopes to the left. There goes my co-host.",
      "Do marbles get dizzy, or does the world just hold still for them?",
      "I've been asked to stop calling the trophy a very fancy egg cup.",
      "Somewhere out there, a gumball thinks it's got a shot at this.",
    ],
  },
  session: {},
  grandprix: {
    cupStart: [
      "Round one of the Grand Prix, and they're off!",
      "The Grand Prix is underway! Who'll take the first three points?",
      "Here we go! The first race of the championship!",
    ],
    cupRound: [
      "We're racing again! Three points for a win!",
      "Another round of the Grand Prix, another shot at the podium!",
    ],
    cupTied: [
      "Level on points at the top, and away we go!",
      "A tie at the top of the points table! Who'll break it?",
    ],
    cupFinal: [
      "And they're off! It's the last race of the Grand Prix!",
      "Final round! They've got the trophy ready down at the finish.",
      "One last chance to score points! We're racing!",
    ],
    cupFinalTied: [
      "Tied on points at the top, going into the final race!",
      "What a finale! Our championship leaders are level on points!",
    ],
  },
  awards: {},
}
const colors = liveries.map(livery => livery.label)
for (const [id, color] of colors.entries()) {
  const awards = {
    flyer: [
      `${color}, the track's down here!`,
      `Cabin crew, prepare ${color} for landing!`,
      `${color} wins Frequent Flyer. Do marbles earn air miles?`,
      `Lovely flight by ${color}. Shame about the legroom.`,
      `${color} spent so long in the air, they served lunch!`,
      `Control tower calling ${color}. You can roll now.`,
    ],
    comeback: [
      `What a comeback! ${color} heard there were snacks up front.`,
      `I wrote ${color} off. I've just eaten the pencil.`,
      `${color} came charging back! Did someone leave the oven on?`,
      `A fine recovery by ${color}. My notes are a mess.`,
      `${color} gets Comeback Kid. I'd already waved goodbye!`,
      `What a comeback from ${color}! Who wound that marble up?`,
    ],
    cannonball: [
      `${color} hit so hard, my tea changed cups!`,
      `A mighty wallop from ${color}! Mum, that was the telly.`,
      `What a thump from ${color}! The replay shook as well.`,
      `${color} wins Human Cannonball! There goes the deposit.`,
      `That bang from ${color} set off a car alarm!`,
      `${color} rattled the booth! Has anyone seen my biscuits?`,
    ],
    late: [
      `${color} took the scenic route. Lovely postcards.`,
      `${color} arrives in style! Was parking a problem?`,
      `Welcome back, ${color}! How was the traffic?`,
      `There's ${color}! Call off the search party!`,
      `${color} gets Fashionably Late. Bang on time for tomorrow.`,
      `${color} has arrived. Someone put the kettle back on.`,
    ],
    whisker: [
      `Through by a whisker! ${color}, don't shave.`,
      `How did ${color} make that cut? Even the stopwatch squinted.`,
      `By a whisker for ${color}! And that's a very small cat.`,
      `${color} scraped through! I've seen thicker pancakes.`,
      `That close for ${color}! Anyone got a magnifying glass?`,
      `${color} squeezed through sideways. Quite a trick for a marble!`,
    ],
    front: [
      `${color} led the longest. How's the view up there?`,
      `So much time up front! ${color} ought to pay rent.`,
      `${color} led the longest. A lovely view of absolutely nobody.`,
      `${color} spent ages in front. I hope they knew the way.`,
      `Front Runner goes to ${color}. The perfect tour guide!`,
      `${color} spent so long up front, they started getting mail there.`,
    ],
    untouchable: [
      `Smooth work, ${color}. We checked for butter.`,
      `Fewest obstacle hits for ${color}. The obstacles want a rematch!`,
      `Lovely dodging by ${color}. Try that in a supermarket.`,
      `${color} gets Untouchable. Good luck pinning on the medal.`,
      `${color} dodges beautifully. I suspect ballet lessons.`,
      `A tidy run for ${color}. The repair shop's gutted.`,
    ],
    heartbreaker: [
      `Poor ${color}! I had the big cheque ready.`,
      `Oh, ${color}! I was halfway through the victory speech.`,
      `A heartbreaker for ${color}. Someone give that marble a hug.`,
      `${color} nearly had it! I'm putting the confetti back in.`,
      `Oh, ${color}! The engraver's asking for an eraser.`,
      `${color} came so close. Who's chopping onions up here?`,
    ],
  }
  // Rotate the pair of jokes so a change of winner also changes the material.
  for (const [award, jokes] of Object.entries(awards)) {
    packs.awards[`award/${award}/${id}`] = [jokes[id % jokes.length], jokes[(id + 1) % jokes.length]]
  }
  packs.grandprix['cupLeader/' + id] = [
    `${color} leads the championship coming into this race!`,
    `And they're away! ${color} starts this round on top of the points table.`,
  ]
  packs.grandprix['cupProjection/' + id] = [
    `As it stands, ${color} would take the title!`,
    `If they finish like this, the trophy goes to ${color}!`,
  ]
  packs.grandprix['champion/' + id] = [
    `And your Grand Prix champion is ${color}!`,
    `The title goes to ${color}! What a championship!`,
  ]
  packs.session['defend/' + id] = [
    `And they're off! Can ${color} repeat that last win?`,
    `${color} won the last race. Who's got an answer?`,
  ]
  packs.session['runnerUp/' + id] = [
    `Last race, ${color} finished second. Can they go one better?`,
    `${color} took second last race. One more place to climb!`,
  ]
  packs.session['double/' + id] = [
    `${color}'s won the last two races. Can they make it three in a row?`,
    `Two straight wins for ${color}. Can they pull off the hat trick?`,
  ]
  packs.session['streak/' + id] = [
    `Another race, another chance to break ${color}'s winning streak!`,
    `${color} has swept the last three. Who can stop them?`,
  ]
  packs.broadcast['win/' + id] = [
    `${color} wins it!`, `First across the line, it's ${color}!`,
    `Victory for ${color}! What a race!`, `${color} takes the checkered flag!`,
    `Give it up for ${color}, today's winner!`, `${color} gets the win! Beautiful finish!`,
  ]
  packs.broadcast['narrow/' + id] = [
    `${color} takes it by a whisker!`, `Oh, it's ${color}! Just barely!`,
    `What a finish! ${color} edges it!`,
  ]
  packs.racing['early/' + id] = [
    `${color} takes the early lead!`, `A quick start from ${color}!`,
    `Out in front early, it's ${color}!`, `${color} sets the pace off the start!`,
  ]
  packs.racing['lead/' + id] = [
    `${color} hits the front!`, `Through goes ${color} into first!`,
    `A new leader! It's ${color}!`, `${color} grabs the lead!`,
    `What a move by ${color} to take over!`, `And now it's ${color} in front!`,
  ]
  packs.racing['clear/' + id] = [
    `${color} has opened up a gap!`, `Look at the daylight behind ${color}!`,
    `${color} has room to breathe now!`, `It's clear track ahead for ${color}!`,
    `Look how far ahead ${color} is!`,
  ]
  packs.racing['retake/' + id] = [
    `${color} takes the lead back!`, `It's ${color} back in front!`,
    `A fightback from ${color} to reclaim first!`,
  ]
  packs.racing['chase/' + id] = [
    `${color} is reeling in the leader!`, `Watch out for ${color} closing in!`,
    `Here comes ${color}, eating into that lead!`, `${color} is making up ground fast!`,
    `That gap is shrinking! Here comes ${color}!`,
  ]
  packs.racing['surge/' + id] = [
    `What a charge through the field by ${color}!`, `${color} is picking them off!`,
    `Two places gained by ${color}!`, `Look who's on the move! It's ${color}!`,
  ]
  packs.racing['hold/' + id] = [
    `${color} is still out in front.`, `Can anyone catch ${color}?`,
    `${color} continues to set the pace.`, `It's still ${color} leading the way.`,
  ]
  packs.checkpoints['cut/' + id] = [
    `${color} misses the cut!`, `That's the end of the race for ${color}.`,
    `And we say goodbye to ${color}!`, `${color} is knocked out at the gate!`,
  ]
  packs.checkpoints['split/' + id] = [
    `${color} is first through the checkpoint!`, `First to the split, it's ${color}!`,
    `It's ${color} at the timing beam, first to arrive!`,
  ]
  const hits = {
    liftGate: [`${color} taps the steel bar!`, `${color} hits the lift gate!`],
    bobbin: [`The bobbin catches ${color}!`, `${color} takes a knock from the spool!`],
    fan: [`Contact for ${color} on the carousel!`, `That spinning fan catches ${color}!`],
    pinwheel: [`Oh! ${color} catches the peppermint pinwheel!`, `That candy rotor clips ${color}!`],
    parcel: [`${color} hits a pop-up parcel!`, `Oh, a present for ${color}! What a bump!`],
    stone: [`The curling stone catches ${color}!`, `Oh! ${color} collides with a stone!`],
    car: [`${color} gets caught in traffic!`, `Oh! A car clips ${color}!`],
    puck: [`The crossfader catches ${color}!`, `${color} takes a hit from the puck!`],
    pendulum: [`That swinging pendulum catches ${color}!`, `Oh! ${color} runs into the pendulum!`],
  }
  for (const [kind, lines] of Object.entries(hits)) packs.obstacles[`hit/${kind}/${id}`] = lines
  const railHits = {
    points: [`${color} clips the switch!`, `Those moving points catch ${color}!`],
    train: [`Oh! ${color} bumps the freight train!`, `Contact with the train for ${color}!`],
    // The deck and its two rails share a contact event, so both takes cover all three colliders.
    turntable: [`A knock on the turntable for ${color}!`, `The turntable catches ${color}!`],
    suitcase: [`${color} hits a suitcase!`, `Oh! Someone’s luggage just caught ${color}!`],
  }
  for (const [kind, lines] of Object.entries(railHits)) packs.mail[`hit/${kind}/${id}`] = lines
  packs.mail['express/' + id] = [
    `${color} takes the express line!`, `It’s the outside bank for ${color}!`,
  ]
  packs.mail['siding/' + id] = [
    `${color}’s gone the short way around!`, `Down the siding goes ${color}!`,
  ]
  packs.mail['merge/' + id] = [
    `Oh, it’s ${color} by a whisker at the merge!`, `${color} just edges it where the tracks meet!`,
  ]
  packs.cyber['hit/skyCab/' + id] = [
    `A flying taxi clips ${color}!`, `Oh! ${color} tangles with a cab!`,
  ]
  packs.cyber['pulse/' + id] = [
    `${color} catches the boost!`, `A burst of power for ${color}!`,
  ]
  const pinballHits = {
    bumper: [`Oh! ${color} clips a bumper!`, `A jolt for ${color} off the bumper!`],
    target: [`${color} knocks a target down!`, `Down goes the target! A hit for ${color}!`],
    sling: [`${color} trips the slingshot!`, `What a kick from the slingshot for ${color}!`],
    flipper: [`Oh! The flipper catches ${color}!`, `${color} takes a whack from the flipper!`],
  }
  for (const [kind, lines] of Object.entries(pinballHits)) packs.tilt[`hit/${kind}/${id}`] = lines
  packs.tilt['jackpot/' + id] = [
    `Jackpot! ${color} takes the high road!`, `${color} is up on the jackpot ramp!`,
  ]
  packs.tilt['comeback/' + id] = [
    `From last to first! What a comeback by ${color}!`, `${color} leads! And to think, that marble was dead last!`,
  ]
  const kitchenHits = {
    toaster: [`Up pops ${color}!`, `The toaster gives ${color} a lift!`],
    eggbeater: [`Oh no! ${color}'s been scrambled by the eggbeater!`, `The eggbeater catches ${color}!`],
    rollingPin: [`The rolling pin clips ${color}!`, `Oh! ${color} runs into the rolling pin!`],
    spatula: [`The spatula flips ${color}!`, `Up goes ${color} off the spatula!`],
  }
  for (const [kind, lines] of Object.entries(kitchenHits)) packs.breakfast[`hit/${kind}/${id}`] = lines
  packs.breakfast['advantage/' + id] = [
    `${color} takes advantage! We've got a new leader!`, `Through goes ${color} to snatch the lead!`,
  ]
  for (const [other, rival] of colors.entries()) {
    if (id === other) continue
    packs.passes[`pass/${id}/${other}`] = [
      `${color} slips past ${rival}!`, `Look at ${color} go by ${rival}!`,
      `A change at the front! ${color} gets the better of ${rival}!`,
    ]
    if (id < other) packs.passes[`duel/${id}/${other}`] = [
      `${color} and ${rival}, neck and neck!`, `There's nothing between ${rival} and ${color}!`,
      `What a battle between ${color} and ${rival}!`,
    ]
  }
}
for (const [id, sections] of Object.entries(courseCalls)) {
  const pack = packs[id] ?? packs.courses
  for (const [section, lines] of Object.entries(sections)) pack[`course/${id}/${section}`] = lines
}
