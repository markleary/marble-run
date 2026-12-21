// The lead marble has just entered the named section. Keep the calls true
// for a runaway leader as well as a pack, in either race format.
export const courseCalls = {
  mail: {
    'Flying Switch': [
      'Watch those points! A flick can send you down a different track!',
      'Here comes the flying switch!',
    ],
    'Semaphore Bend': [
      'Around Semaphore Bend we go!',
      'Next stop, the freight crossing!',
    ],
    'Railroad Crossing': [
      'Keep an eye on the signal lamps!',
      'Mind the train! There’s room to slip past on the side!',
    ],
    Turntable: [
      'Now for a spin on the turntable!',
      'Which exit will that turntable give us?',
    ],
    'Sorting Loop': [
      'Here comes the long sweep of the sorting loop!',
      'Round the yard and on towards the express line!',
    ],
    'Express Line': [
      'Two routes here! The fast bank or the short siding?',
      'It’s a race to the merge!',
    ],
    'Baggage Claim': [
      'Watch the luggage on those belts!',
      'Here we are at baggage claim! Mind the suitcases!',
    ],
    'Platform Sprint': [
      'All aboard for the platform sprint!',
      'One last dash down the platform!',
    ],
  },
  cyber: {
    'Pulse Boulevard': [
      'Watch the lights! The boost switches lanes!',
      'We’re on Pulse Boulevard! Catch the glow for a burst of speed!',
    ],
    'Neon Narrows': [
      'Into the twists of the Neon Narrows!',
      'Look how quickly those bends change direction!',
    ],
    'Skycab Slalom': [
      'Here come the flying taxis! Find a gap!',
      'Time to dodge the cabs in the sky!',
    ],
    'Reactor Loop': [
      'Hold on for the reactor loop!',
      'A sweeping turn above the city!',
    ],
    'Wind Tunnel': [
      'Those jets can blow you right off the boost!',
      'Watch for a crosswind in the tunnel!',
    ],
    'Circuit Switchbacks': [
      'Here come the switchbacks!',
      'One bend feeds straight into the next!',
    ],
    'Rush Hour': [
      'Rush hour! And there’s a boost in the middle of the traffic!',
      'Back among the flying taxis!',
    ],
    Overdrive: [
      'Into overdrive! Watch the boost lanes!',
      'Catch a pulse here and the finish is in reach!',
    ],
  },
  prism: {
    'Prism Rollers': [
      'Here come the first ripples in the track!',
      'Up and over the Prism Rollers!',
    ],
    'Spectrum Hairpin': [
      'Into that rainbow hairpin we go!',
      'Look at the banking on the Spectrum Hairpin!',
      'The shortest way around is right down low.',
    ],
    'Return Straight': [
      'Back down the return straight!',
      'A chance to build speed before the timber!',
    ],
    'Timber Merge': [
      'Onto the timber, and the banking switches sides!',
      'Watch those lane dividers disappear!',
      'How much speed can they carry through the merge?',
    ],
    'Finish Straight': [
      'One last dash down the wooden straight!',
      'All the bends are behind us now!',
    ],
  },
  timber: {
    'High Spiral': [
      'Round the drum we go!',
      'Straight into the corkscrew!',
      'The inside line saves precious distance here.',
      'Look at that wooden spiral drop away!',
    ],
    'Lower Spiral': [
      'Still winding down around that drum!',
      'Into the lower half of the spiral!',
      'The wide line offers speed, but costs distance.',
      'How tight can they take this lower turn?',
    ],
    'Trestle Switchbacks': [
      'Hang on, here come the switchbacks!',
      'Two quick changes of direction on the trestle!',
      'From one bank straight into the other!',
      'Watch the high sides through these bends!',
    ],
    'Seesaw Bridge': [
      'The leader gets first crack at the seesaw!',
      'Watch the deck tip as they roll across!',
    ],
  },
  wireworks: {
    'Wire Drop': [
      'Down those twin rails!',
      'Listen to that rattle on the wire!',
      'Two slender rails under each marble!',
    ],
    'Catch Deck': [
      'Back on solid wood!',
      'Off the wire, onto the catch deck!',
    ],
    'Tower Fork': [
      'Which way around the tower?',
      'Two routes here, and only one finish line!',
      'The short route dips below the wide one!',
      'Watch both sides of that tower!',
    ],
    'Banked Reunion': [
      'Both routes feed into the same bank!',
      'Back to a single track at the bend!',
      'Here comes the reunion at the bottom!',
    ],
    'Freight Elevator': [
      'Just three places on the elevator!',
      'Miss this lift and you’ll have to wait!',
      'The lift winds a spring on the way down!',
    ],
    'High Wire': [
      'Back on the wire, high above the workshop!',
      'Down from the top floor on twin rails!',
    ],
    'Bobbin Run': [
      'Back on wood, with two bobbins to dodge!',
      'Can they slip past both bobbins?',
    ],
  },
  frostline: {
    'Glacier Esses': [
      'Onto the ice and into the first bends!',
      'Look at those icy banks!',
    ],
    'Timber Rollers': [
      'Three wooden rollers coming up!',
      'Off the ice and over the timber!',
    ],
    'Snowcap Slalom': [
      'Ten posts to dodge in Snowcap Slalom!',
      'Thread the needle through those posts!',
      'Look for daylight in the slalom!',
    ],
    'Skating Turn': [
      'Round Skating Turn, with the curling stones ahead!',
      'One sweeping bend before the curling rink!',
    ],
    'Curling Run': [
      'Watch out for those curling stones!',
      'Two sliding stones between here and the bridge!',
      'Is there a way past both stones?',
    ],
  },
  orrery: {
    'Transit S-Bend': [
      'A quick twist through the opening bends!',
      'Here comes the first change of direction!',
    ],
    'Solar Orbit': [
      'Around the sun in a matter of seconds!',
      'Into the long sweep of Solar Orbit!',
    ],
    'Escapement Gallery': [
      'Three swinging pendulums to get past!',
      'Watch the timing of those pendulums!',
      'Each pendulum swings to a different beat!',
    ],
    'Ecliptic Underpass': [
      'Right underneath those pendulums now!',
      'Under the gallery and on towards the jumps!',
    ],
    'Comet Skips': [
      'Here come the Comet Skips!',
      'Two jumps in quick succession!',
      'Keep an eye on that second landing!',
    ],
  },
  tideglass: {
    'Propagation Esses': [
      'From the wooden chutes onto glass!',
      'A twisting run through the glasshouse!',
    ],
    'Lily Basin': [
      'Around the rim of Lily Basin!',
      'A big sweeping turn before the waves!',
    ],
    'Standing Wave Gallery': [
      'Time to ride those glass waves!',
      'The low line swings from side to side!',
      'Look at the shape of that half pipe!',
    ],
    'Fernbank Turn': [
      'Around Fernbank Turn towards the split!',
      'This bank sets up the run into the sluice.',
    ],
    'Twin Frond Sluice': [
      'A ridge of glass divides the track!',
      'Which channel has the quicker line?',
      'Two ways through the sluice!',
    ],
  },
  kepler: {
    'Solar Array Esses': [
      'Past the solar panels and into the bends!',
      'The first turns of this orbital adventure!',
    ],
    'Telemetry Straight': [
      'This straight tilts one way, then the other!',
      'Watch the track lean across Telemetry Straight!',
    ],
    'Far Side Turn': [
      'Around the far side, with the big drop ahead!',
      'One last bend before the dive!',
    ],
    'Gravity Dive': [
      'Down we go into Gravity Dive!',
      'Look at the drop before that launch ramp!',
    ],
    'Vacuum Transfer': [
      'Time for liftoff!',
      'Look at that gap!',
    ],
    'Orbital Return': [
      'Two big banks on the way home!',
      'Through the glass flume towards the beacon!',
    ],
  },
  santa: {
    'Peppermint Pinwheels': [
      'Watch those peppermint pinwheels!',
      'Can they dodge all three candy spinners?',
    ],
    'Tannenbaum Turn': [
      'Round the Christmas tree we go!',
      'Into Tannenbaum Turn, alongside the toy train!',
    ],
    'Pop-Up Parcel Works': [
      'Watch out for those pop-up presents!',
      'Six parcels, and they rise in pairs!',
      'Who ordered presents in the middle of the track?',
    ],
    'Ribbon Curl': [
      'A big banked turn at Ribbon Curl!',
      'Around the bend and back towards the ice!',
    ],
    'Sleighbell Run': [
      'Onto the ice at Sleighbell Run!',
      'Past the bells, with two bends ahead!',
      'Look at that rippling sheet of ice!',
    ],
  },
  afterglow: {
    'Crossfader Alley': [
      'Three sliding pucks in Crossfader Alley!',
      'Look for a gap between those crossfaders!',
      'Here come the faders, sweeping across the track!',
    ],
    'Carrier Spiral': [
      'Three quarters of a turn around the spiral!',
      'Into that long, banked spiral!',
    ],
    'Mono Bridge': [
      'Look how narrow the track gets here!',
      'Single span, tight squeeze on Mono Bridge!',
      'Very little room to pass on this bridge!',
    ],
    'Stereo Return': [
      'Back underneath the opening stretch!',
      'Watch for the underside of Mono Bridge!',
    ],
    'Sign-Off Sprint': [
      'Two more crossfaders before the line!',
      'Watch for that last pair of sliders!',
    ],
  },
  motorway: {
    'Stunt Launcher': [
      'Here comes the jump over the transporter!',
      'Time for a boost at the stunt ramp!',
    ],
    'Cross Traffic': [
      'Watch out for cross traffic!',
      'Three cars crossing the track here!',
      'Keep an eye on those traffic lights!',
    ],
    'Redline U-Turn': [
      'A full about-face at the Redline turn!',
      'Around the bend towards the second booster!',
    ],
    'Skyway Jump': [
      'A double-decker bus under the next jump!',
      'Can you believe the size of that bus?',
      'Here comes the launch over the double-decker!',
    ],
    'Tire Wall Bend': [
      'Around the tire wall towards pit lane!',
      'One last big bend on the motorway!',
    ],
  },
  crux: {
    'Headwall Launch': [
      'Watch those raised pads before the first jump!',
      'Past the climbing holds towards Headwall Gap!',
    ],
    'Blade Slalom': [
      'Four blades split the track into channels!',
      'Pick a line through Blade Slalom!',
    ],
    'Highball Bend': [
      'Just look at the height of that bank!',
      'Into the great sweep of Highball Bend!',
    ],
    'Volume Traverse': [
      'Seven climbing holds to weave through!',
      'A tricky route between those climbing holds!',
    ],
    'Double-Apex Hook': [
      'Two sharp turns with a rail between them!',
      'Watch for the elbow in the middle!',
    ],
    'Summit Runout': [
      'One last jump over Summit Gap!',
      'The fourth and final leap is coming up!',
    ],
  },
  breakfast: {
    'The Toaster': [
      'Here comes the toaster! Which slot will pop?',
      'Time it right and the toaster gives you a lift!',
    ],
    'Pancake Stack': [
      'Round and round the pancake stack we go!',
      'Careful on the butter! It gets slippery here!',
    ],
    'Eggbeater Alley': [
      'Here come the eggbeaters!',
      'Watch the gaps in Eggbeater Alley!',
    ],
    'Maple Bend': [
      'The race swings round Maple Bend!',
      'How tight can they take Maple Bend?',
    ],
    'The Rolling Pin': [
      'Look for daylight at either end of the rolling pin!',
      'Which way round the rolling pin?',
    ],
    'Milk Run': [
      'Here we go on the Milk Run!',
      'The race spills onto the Milk Run!',
    ],
    'Cereal Bowl Chaos': [
      'Hold on to your spoons! Here comes the cereal bowl!',
      'High or low? Pick an exit from the bowl!',
    ],
    'The Spatula': [
      'Can anyone catch a flip off the spatula?',
      'One flip could save a trip round the handle!',
    ],
    'Serving Tray': [
      'Breakfast is served! Now for the finish!',
      'Out onto the serving tray for the run home!',
    ],
  },
  tilt: {
    'Bumper Alley': [
      'Welcome to Bumper Alley! Hang on!',
      'Look at those mushroom bumpers!',
      'First test in Tilt City! Can they dodge the bumpers?',
    ],
    'Neon Bend': [
      'Round the bright lights of Neon Bend!',
      'A chance to breathe before the drop targets!',
    ],
    'Drop Target Gauntlet': [
      'Knock a target down and you open the door!',
      'Here come the drop targets! Who gets through?',
      'Watch for a gap as those targets drop!',
    ],
    'Slingshot Row': [
      'Here comes Slingshot Row!',
      'Watch those slingshots on the wings!',
    ],
    'High Score Hairpin': [
      'All the way around the High Score Hairpin!',
      'One big turn before the jackpot!',
    ],
    'Jackpot Ramp': [
      'Right up the middle for a shot at the jackpot!',
      'Take the ramp or brave the bumpers?',
    ],
    'Bonus Bank': [
      'Slingshots, targets, bumpers! Take your pick!',
      'Into the Bonus Bank! Trouble on both sides!',
    ],
    'Skyline Turn': [
      'Round Skyline Turn and the flippers await!',
      'Last turn in Tilt City!',
    ],
    'Flipper Finale': [
      'Two flippers stand between here and the finish!',
      'Watch the timing on those flippers!',
      'One flick could change everything!',
    ],
    'Cash Out': [
      'Time to cash out in Tilt City!',
      'Clear track all the way to the stripe!',
    ],
  },
  spectral: {
    'Halo Carousel': [
      'Eight spinning pockets on the carousel!',
      'Look for the exit on the far side!',
      'Time to catch a ride on that fan!',
    ],
    'Induction Gallery': [
      'Here comes the pull of the magnets!',
      'Watch those coils along the gallery!',
    ],
    'Chromatic Viaduct': [
      'Out onto the Chromatic Viaduct!',
      'Across the viaduct towards Flywheel Bend!',
    ],
    'Polarity Inverter': [
      'The magnetic pull keeps changing sides!',
      'Watch the lights chase along those coils!',
      'How about that magnetic tug of war?',
    ],
    'Phase Return': [
      'Two steep banks left to negotiate!',
      'Look at the pitch of that first bank!',
    ],
  },
}
