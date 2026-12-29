export const GAME_CONCEPT = {
  title: 'CONTACT FRONT: THE LAST SPAN',
  subtitle: 'Modern Real-Time Tactical Wargame',
  tagline: 'Platoon-scale modern combined arms. Every soldier has a pulse, a breaking point, and a finite magazine.',
  pillars: [
    {
      code: 'RECON',
      title: 'Read the ground',
      summary: 'Right-click a house to occupy it. Right-drag to face the windows. Two teams fit regardless of floor count.',
      specs: ['O · Command map', 'V · Change view', 'T · Follow', 'C · Cutaway', 'Shift+N · North up', 'Shift+L · Fewer friendly labels']
    },
    {
      code: 'MOVEMENT',
      title: 'Leave room to turn',
      summary: 'Right-click to move. Sneak behind a gun team and stop 9–18 m away. Scouts hold fire until arrival, then can throw their one frag. Press X on exposed infantry to close to 16 m. The nearest ready squad leads. Selected teams with a clear shot cover it. Shift queues only the lead. Press X with two teams on a defended house. One fires as the other advances. A lone team can call on an idle squad nearby.',
      specs: ['U · Sneak', 'K · Seek cover', 'Q · Advance', 'J · Rush', 'X · Assault', 'H · Halt', 'R · Fall back', 'N · Board or dismount']
    },
    {
      code: 'CONTACT',
      title: 'Break the sightline',
      summary: 'Press F on ground for 12 seconds of suppression. Use Mortar HE or Mortar smoke on the command bar to aim an idle mortar without changing selection. Airstrike and Strafe share air calls. Strafe sweeps the same line twice. Drag from the target toward the exit or rotate with R and click. Screen uses separate smoke calls. With a mortar selected, F fires HE and G lays smoke. Across one smoke screen, use F on spotted infantry. Rifles and MGs need a dismounted command team or recon car within 55 m with a clear view. They suppress that spot for 4 seconds at half strength, without damage or tracking.',
      specs: ['Shift+E · Mortar HE', 'Shift+B · Mortar smoke', 'G · Unit or selected mortar smoke', 'B · Screen', 'E · Airstrike', 'Shift+J · Strafe', 'F · Fire', 'Shift+F · Hold fire']
    },
    {
      code: 'COMMAND',
      title: 'Plan the next bound',
      summary: 'Each team opens one reserve at 15% ammo. On the command map, right-click a green crate to resupply. Commanders rally infantry within 55 m. Click a missile warning to select the vehicle. Press G to screen the threat and move. A missile can still hit the last position. Halt engineers within 14 m to service damaged equipment.',
      specs: ['Y · Rally', 'I · Next idle', 'P · Opening plans', 'Space · Pause', 'Backspace · Undo order', 'Shift · Queue', 'Z · Select all']
    }
  ],
  controlsComparison: [
    {
      area: 'Movement',
      cc1997: 'Choose a squad and select a move order from its menu.',
      modern: 'Drag to select several units. Right-click to move and hold Shift to add a waypoint.'
    },
    {
      area: 'Facing',
      cc1997: 'Position a squad and choose its defensive arc.',
      modern: 'Drag with the right mouse button to preview nearby cover and set the final facing.'
    },
    {
      area: 'Tempo',
      cc1997: 'Give individual orders as the engagement develops.',
      modern: 'Pause to coordinate moves or slow the battle to half speed while you watch an approach.'
    },
    {
      area: 'Fire and smoke',
      cc1997: 'Select smoke or ambush from the squad menu.',
      modern: 'Press F to fire from position, Shift+F to hold fire or G for squad or mortar smoke.'
    }
  ],
  vfxSpecs: [
    {
      name: '120mm Mortar / Artillery Detonation',
      shader: 'Custom GLSL Volumetric Fireball + Rising Soot Plume',
      details: '0.08s blinding white-amber core flash → dynamic point-light pulse across nearby concrete walls & steel bridge girders → 90+ gravity-arcing incandescent sparks → expanding ground shockwave ring → persistent scorched crater & drifting dark smoke column.'
    },
    {
      name: '125mm Tank Cannon & ERA Impact',
      shader: 'Directional Muzzle Shockcone + Reactive Armor Spark Burst',
      details: 'Overpressure dust kickup around tank hull, blazing tracer streak, reactive-armor block detonation with violent white-orange sparks and metallic flash pulsing off neighboring facades.'
    },
    {
      name: '30mm Autocannon & MG Suppression',
      shader: 'Instanced Additive Tracer Ribbons + Concrete Chip Sparks',
      details: 'High-rate muzzle flicker illuminating infantry/turrets, glowing ballistic tracer trails, concrete dust puffs & ricochet sparks where rounds chew into apartment walls and Jersey barriers.'
    }
  ]
};

export const FACTIONS = [
  {
    id: 'orelia',
    name: 'Republic of Orelia',
    shortName: 'OTF',
    fullMilitary: 'Orelian Territorial & Mechanized Forces',
    iffColor: 'Amber-Yellow IFF Bands & Chevrons',
    accentVar: 'var(--faction-orelia)',
    camo: 'Olive-drab / autumn woodland digital multicam with high-visibility amber-yellow sleeve & helmet IFF tape.',
    doctrine:
      'Use drone scouts to find armor, then set up anti-tank teams in cover.',
    moraleTrait: 'Home-Soil Grit: +12% resistance to Rout when holding buildings or trenches inside friendly Victory Locations.',
    units: [
      {
        name: 'OTF Rifle Squad (12-man)',
        role: 'Core Line Infantry',
        cost: 90,
        morale: 'High (78)',
        weapons: '10× rifle, 2× LMG, 2× AT-4, smoke',
        armor: 'Soft / Plate Carrier',
        ammo: '7 mags / soldier',
        notes: 'High urban tenacity; shines in apartment cutaways and hedgerow ambushes.'
      },
      {
        name: 'Spear-2 ATGM Team (2-man)',
        role: 'Anti-Armor Ambush',
        cost: 115,
        morale: 'Veteran (84)',
        weapons: 'Guided Top-Attack ATGM (3 missiles), 2× PDW',
        armor: 'Unarmored (Stealthy)',
        ammo: '3 Missiles',
        notes: 'Devastating from 2nd-story windows or birch ridges; backblast reveals position.'
      },
      {
        name: 'Command & Recon Section (4-man)',
        role: 'Morale support and drone spotting',
        cost: 130,
        morale: 'Elite (90)',
        weapons: 'Carbines, Short-Range Recon Drone (LoS spotter)',
        armor: 'Soft / Plate Carrier',
        ammo: '116 rounds',
        notes: 'Allies within 55 m recover morale and shed suppression 35% faster. The drone spots automatically. Press Y to rally shaken infantry once per minute.'
      },
      {
        name: 'BTR-V4 "Korsar" IFV',
        role: 'Fast Wheeled Fire Support',
        cost: 185,
        morale: 'Regular (75)',
        weapons: '30mm Autocannon, 7.62mm Coax, Smoke Dischargers',
        armor: 'Front 35mm / Side 18mm / Rear 12mm',
        ammo: '180× 30mm AP/HE',
        notes: 'Rapid road flanking on asphalt & cobblestone; vulnerable to mud and side AT.'
      },
      {
        name: 'O-72M "Volk" MBT',
        role: 'Modernized Main Battle Tank',
        cost: 340,
        morale: 'Veteran (82)',
        weapons: '125mm Smoothbore (APFSDS/HE), 12.7mm HMG, ERA Bricks',
        armor: 'Front 580mm eq / Side 110mm / Rear 45mm',
        ammo: '28 Main Shells',
        notes: 'Frontal reactive armor shrugs off light AT; deadly in hull-down bridgehead duels.'
      },
      {
        name: '82mm Mortar Team (Off-Map)',
        role: 'Indirect Fire & Smoke',
        cost: 140,
        morale: 'N/A (Support)',
        weapons: 'Air support (3 calls) + Smoke Screen (3 salvos)',
        armor: 'Off-Map Battery',
        ammo: '6 Missions Total',
        notes: 'Essential for blinding bridge killzones before infantry push across.'
      }
    ]
  },
  {
    id: 'severia',
    name: 'Severian Federation',
    shortName: 'SGA',
    fullMilitary: 'Severian Guards Assault Group',
    iffColor: 'Crimson-Red & White Tactical Stripes',
    accentVar: 'var(--faction-severia)',
    camo: 'Deep pine-green EMR micro-pixel camo with crimson-red armbands and crisp white painted hull stripes.',
    doctrine:
      'Keep infantry near the armor. Send a breach team ahead to clear buildings.',
    moraleTrait: 'Shock Momentum: +15% suppression output when infantry advance within 45m of friendly armor.',
    units: [
      {
        name: 'SGA Motor-Rifle Squad (12-man)',
        role: 'Core Line Infantry',
        cost: 85,
        morale: 'Regular (72)',
        weapons: '10× rifle, 2× PKM, 2× RPG-29, smoke',
        armor: 'Soft / Kevlar',
        ammo: '8 mags / soldier',
        notes: 'Heavy organic volume of fire; relies on officers to prevent pinning in the open.'
      },
      {
        name: 'Guards Breach Team (5-man)',
        role: 'Close-Quarters Assault',
        cost: 125,
        morale: 'Elite (88)',
        weapons: 'SMGs, Thermobaric Rocket Launcher, Satchel Charges',
        armor: 'Heavy Assault Vest',
        ammo: '2 Thermobaric Rounds',
        notes: 'Clears fortified apartments rapidly; inflicts massive morale shock indoors.'
      },
      {
        name: 'Rubezh-M Heavy ATGM (3-man)',
        role: 'Long-Range Anti-Armor',
        cost: 120,
        morale: 'Regular (76)',
        weapons: 'Laser-Guided Tandem ATGM (4 missiles), Rifles',
        armor: 'Unarmored',
        ammo: '4 Missiles',
        notes: 'High penetration capable of defeating frontal ERA at long bridge sightlines.'
      },
      {
        name: 'BMP-9 "Viper" IFV',
        role: 'Tracked Mechanized Assault',
        cost: 210,
        morale: 'Regular (75)',
        weapons: '30mm Twin-Feed Autocannon, Mounted ATGM, 7.62mm Coax',
        armor: 'Front 48mm / Side 22mm / Rear 14mm',
        ammo: '220× 30mm + 2 ATGMs',
        notes: 'Tracked suspension cuts through autumn mud fields where wheeled IFVs bog down.'
      },
      {
        name: 'T-88B "Molot" MBT',
        role: 'Heavy Breakthrough Tank',
        cost: 360,
        morale: 'Veteran (80)',
        weapons: '125mm High-Velocity Cannon, Heavy ERA, Thermal Optics',
        armor: 'Front 620mm eq / Side 130mm / Rear 45mm',
        ammo: '30 Main Shells',
        notes: 'King of frontal engagements, but slow turret traverse invites close-range flank ambushes.'
      },
      {
        name: '120mm Heavy Mortar (Off-Map)',
        role: 'Heavy Suppression & Rubble',
        cost: 165,
        morale: 'N/A (Support)',
        weapons: 'Air support (2 calls) + Wide Smoke Barrage (2 salvos)',
        armor: 'Off-Map Battery',
        ammo: '4 Missions Total',
        notes: 'Can collapse intact apartment floors into rubble, crushing defenders or creating cover.'
      }
    ]
  }
];

export const SIMULATION_SYSTEMS = [
  {
    name: 'Psychological Morale Model',
    ccHeritage: 'Dr. Steven Silver trauma model from CC1/CC2',
    states: ['Stable', 'Cowering', 'Pinned', 'Panicked', 'Routed', 'Berserk'],
    mechanics:
      'Every soldier ticks morale at 4 Hz. Incoming near-miss rounds generate suppression spikes; casualties inside the squad trigger shock; nearby officers stabilize recovery. Panicked soldiers ignore Move/Attack orders and seek nearest cover or flee.'
  },
  {
    name: 'Physical State & Stamina',
    ccHeritage: 'Individual soldier health & fatigue',
    states: ['Healthy → Injured → Incapacitated → KIA', 'Rested → Winded → Fatigued'],
    mechanics:
      'Injured troops suffer -40% move speed and accuracy. Sprinting across mud or cobblestone drains stamina quickly; once Fatigued, a soldier stays slower for the remainder of the match — punishing reckless long flanks.'
  },
  {
    name: 'Ammunition & Battlefield Scavenging',
    ccHeritage: 'Strict finite magazines + CC3 scavenging',
    states: ['Green (>50%)', 'Low (<25%)', 'Dry (Bayonet / Surrender)'],
    mechanics:
      'Fire discipline matters. Hold-Fire ambushes preserve AT rockets and machine-gun belts. Soldiers out of ammo can scavenge clips from fallen teammates or pick up an enemy rifle/RPG if standing adjacent.'
  },
  {
    name: 'Ballistics, Cover & Armor Facing',
    ccHeritage: 'Directional penetration + multi-story LOS',
    states: ['Front Arc (60°)', 'Side Flanks (120°)', 'Rear Engine Deck (60°)'],
    mechanics:
      'Every projectile raycasts against terrain elevation, building stories, craters, and armor obliquity. A hidden ATGM or tank waiting in a birch grove for a side-armor shot kills an MBT that would bounce five frontal hits.'
  }
];

export const MAPS = [
  {
    id: 'map01',
    code: 'Map 01',
    name: 'Siversk Steel Bridge',
    subtitle: 'Modern Homage to "A Bridge Too Far" — Autumn River Crossing',
    status: 'Primary Design Lock',
    size: '960 × 640 m',
    weather: 'Overcast Autumn — Wet Roads, Light River Mist',
    summary:
      'A riveted two-lane steel road bridge spans the dark Siversk River between a weathered Soviet residential district on the north bank and an industrial grain-silo / birch-forest agricultural bank to the south. Direct frontal bridge rushes are suicide without mortar smoke and armored overwatch — victory requires fighting simultaneously for the riverfront buildings, silo sniper towers, and wooded flanks.',
    vls: [
      {
        id: 'vl1',
        name: 'Central Steel Span',
        x: 50,
        y: 51.8,
        value: '25 pts',
        elevation: '+4.5 m deck',
        cover: 'Girders and sandbags',
        notes: 'Both banks overlook the deck. Screen the bridge with smoke before crossing.'
      },
      {
        id: 'vl2',
        name: 'North Bridgehead',
        x: 50,
        y: 31.2,
        value: '20 pts',
        elevation: '+6m Embankment',
        cover: 'Brick houses and roadblocks',
        notes: 'Hold this junction to control the route from the bridge into town.'
      },
      {
        id: 'vl3',
        name: 'Town Square Flats',
        x: 33.94,
        y: 21.2,
        value: '20 pts',
        elevation: '+14m (4-Story Cutaway)',
        cover: 'Concrete and courtyard walls',
        notes: 'Upper windows overlook the rail ruins to the west and the northern approach.'
      },
      {
        id: 'vl4',
        name: 'Riverside Grain Silo',
        x: 67,
        y: 70.2,
        value: '20 pts',
        elevation: '+16m Silo Tower',
        cover: 'Silos and warehouses',
        notes: 'The silo overlooks the south bank. Watch for anti-tank teams beside the warehouses.'
      },
      {
        id: 'vl5',
        name: 'Northeast Pine Ridge',
        x: 84,
        y: 26.8,
        value: '15 pts',
        elevation: '+18m Wooded Hill',
        cover: 'Pines and rocks',
        notes: 'The trees conceal units watching the eastern bend and the silo.'
      },
      {
        id: 'vl6',
        name: 'Western Ford',
        x: 11.5,
        y: 49.7,
        value: '20 pts',
        elevation: '+0.2m River Ford',
        cover: 'Piers and embankments',
        notes: 'Infantry and amphibious vehicles can ford the river beneath the ruined trestle. Tanks and wheeled carriers use the steel span or the eastern pontoon.'
      },
      {
        id: 'vl7',
        name: 'Birch Lane Farm',
        x: 35.1,
        y: 74.8,
        value: '25 pts',
        elevation: 'South bank',
        cover: 'Farmhouse, hedges and outbuildings',
        notes: 'Hold the farm to cover the road from the western ford.'
      },
      {
        id: 'vl7',
        name: 'Birch Lane Farm',
        x: 32.3,
        y: 71.8,
        value: '25 pts',
        elevation: '+2m Terrace',
        cover: 'Farmhouse and field hedges',
        notes: 'The western ford leads to the fuel road through this farm.'
      }
    ]
  },
  {
    id: 'map02',
    code: 'MAP 02 — PLANNED EXPANSION',
    name: 'Zavod-14 Industrial Rail Yard',
    subtitle: 'Ultra-Close Quarters Steelworks & Freight Cars',
    status: 'Concept Blockout',
    size: '840m × 640m (1v1 / 2v2)',
    weather: 'Cold Drizzle — Heavy Industrial Puddles & Rust',
    summary:
      'A sprawling post-Soviet locomotive and steel depot bisected by four parallel freight tracks. Rows of boxcars create razor-thin 40m alleyways where tanks become death traps without infantry screening, while overhead gantry walkways and cavernous turbine halls reward breaching squads.',
    highlights: [
      '5 Victory Locations: Central Freight Crossing, Turbine Hall, Switch Tower, Coal Yard, Loading Docks',
      'Signature Mechanic: Train cars block LOS & fire, forcing infantry room-to-room and alley-to-alley bounds',
      'Armor Doctrine: High risk of point-blank RPG/ATGM side-shots unless walls are rubbled first'
    ]
  },
  {
    id: 'map03',
    code: 'MAP 03 — PLANNED EXPANSION',
    name: 'Berezina Orchard & Crossroads',
    subtitle: 'Open-Flank Village, Sunken Hedgerows & Mud Fields',
    status: 'Concept Blockout',
    size: '1100m × 720m (1v1 / 2v2)',
    weather: 'Golden Late Autumn — Deep Mud & Low Sun Shadows',
    summary:
      'A classic tactical maneuver map inspired by Normandy hedgerows meets Eastern European steppe hamlets. A paved 4-way crossroads sits in a shallow valley surrounded by brick farmhouses, apple orchards, dense birch windbreaks, and deep mud fields that punish wheeled vehicles.',
    highlights: [
      '5 Victory Locations: Highway Crossroads, Hilltop Chapel, Orchard Barn, Sunken Lane, Farm Courtyard',
      'Signature Mechanic: Long-range tank duels (450m+) combined with stealthy hedgerow infantry infiltration',
      'Terrain Trap: Mud fields slow wheeled BTRs by 60% — making road control life-or-death'
    ]
  },
  {
    id: 'laurelgate',
    code: 'Map 04',
    name: 'Laurel Gate',
    subtitle: 'Breakthrough at the Smoky Mountain Gateway',
    status: 'Playable Scenario',
    size: '960 × 640 m',
    weather: 'Appalachian Autumn Dawn — Golden Sunrise & Blue-Ridge Valley Mist',
    summary:
      'An asymmetric entrenched breakthrough from a mountain resort town edge through a 140 m granite gorge throat into Sugarlands Visitor Lodge Citadel. Steep Ocoee cliffs and the downhill West Prong boulder river channel forces into three tactical lanes: the concealed +22 m North Highline Bypass, the heavily bunkered US-441 Park Gateway & CCC Stone Arch Bridge kill-box, and the wooded Mynatt Ravine infantry flank.',
    highlights: [
      '5 Victory Locations (120 pts): Riverfront Bridgehead (Neutral), Highline Overlook (+22 m), Laurel Gate Arch, East Shoulder Bastion (+16.5 m), Sugarlands Citadel (+9.5 m)',
      'Asymmetric Breakthrough: Orelia (320 tickets, smoke + thermobaric breachers + 82mm mortar) vs. Severia entrenched garrison (280 tickets, 4 pillboxes B1–B4, 12 trenches, 100mm AT gun, seed-adaptive counterattack reserve)',
      '3-Chapter Elastic Defense: Forward screen smoke-withdraws from VL-1 → Hold-fire kill-box at Park Gate → Triggered Mobile Reserve counterattack under smoke'
    ]
  }
];

export const ARCHITECTURE_STACK = {
  pipeline: [
    {
      step: '01',
      title: 'High-Craft Low/Mid-Poly 3D Assets',
      detail:
        'Author clean 3D models (1.5k–6k tris for vehicles, 1.2k tris for soldiers, modular tileable buildings) with exaggerated silhouettes, crisp beveled armor edges, and high-readability IFF armbands so units stay unmistakable from 70 meters up.'
    },
    {
      step: '02',
      title: 'Steep Orthographic / Low-FOV Diorama Camera',
      detail:
        'Lock the camera pitch to 65°–72° with orthographic (or ultra-low 18° FOV telephoto) projection. Zero perspective distortion, tabletop scale feel, smooth zoom from tactical macro view down to squad-level close-up.'
    },
    {
      step: '03',
      title: 'The "Render-Down" Shader & Shadow Pass',
      detail:
        'Render to an optional crisp supersampled or slightly quantized internal buffer with hard-edged directional shadows, baked ambient occlusion decals under treads/walls, matte roughness response, and subtle film grain — reproducing that iconic 2D-painted-3D charm dynamically.'
    },
    {
      step: '04',
      title: 'Dynamic Cutaway & Destruction Layers',
      detail:
        'Buildings swap seamlessly between Intact Roof → Tactical Interior Cutaway (triggered automatically when units enter or hover) → Rubble Mesh when hit by heavy HE/mortars, updating the underlying navigation & cover grid in real time.'
    }
  ],
  headlessArchitecture: {
    formula: 'nextState = step(prevState, commands[], tick)  // Pure deterministic fixed-point state machine',
    principles: [
      {
        title: 'Strict Sim / View Split',
        detail:
          'packages/sim-core has ZERO imports from Three.js, WebGL, DOM, or audio. It runs identically in Node.js CLI clusters, Web Workers, browsers, or a compiled Rust/WASM native binary.'
      },
      {
        title: 'Millions of Headless Balance Runs',
        detail:
          'Spin up headless workers to run 100,000+ Siversk Bridge skirmishes overnight — sweeping requisition prices, armor thickness, morale decay curves, and AI doctrines to guarantee 50/50 near-peer balance.'
      },
      {
        title: 'Event Stream Drives WebGL Shaders',
        detail:
          'Each tick emits deterministic visual events (DETONATION, TRACER, WALL_RUBBLED, MORALE_BREAK). Headless mode ignores them; the WebGL renderer turns them into wall-pulsing blasts, sparks, and smoke columns.'
      },
      {
        title: '15 KB Replays & Instant Multiplayer',
        detail:
          'Because PRNG (Mulberry32 / PCG32) and fixed-point math produce bit-identical outcomes on every machine, multiplayer only broadcasts compact Command Logs + state checksums. Every match is automatically an exact replay.'
      }
    ],
    stateTree: `GameState (Serializable Snapshot)
├── tick: uint32                  // 30 Hz deterministic clock
├── rngState: uint64              // Seeded deterministic PRNG
├── mapGrid: TerrainCell[]        // Elevation, Cover, Rubble, Smoke density
├── victoryLocations: VLState[]   // Capture owner & progress (0..100)
├── squads: SquadState[]          // Orders, Waypoints, CoverArc, OfficerLink
│   └── soldiers: SoldierState[]  // Pos, HP, Morale, Suppression, Stamina, Ammo
├── vehicles: VehicleState[]      // HullFacing, TurretYaw, ERA[], Fuel, CrewMorale
├── projectiles: Ballistic[]      // Pos, Vel, PenMM, SplashRadius
└── eventsOut: SimEvent[]         // Consumed by WebGL VFX & Audio only`
  },
  techComparison: [
    {
      label: 'Headless Simulation Core',
      choice: 'Pure TypeScript / Rust-WASM Deterministic State Machine (Zero DOM/GPU)',
      why: 'Runs millions of headless Monte-Carlo balance battles & AI training games on CPU cores, and plugs straight into browser WebGL or native desktop builds.'
    },
    {
      label: 'Browser + Native Dual Target',
      choice: 'Three.js (Custom GLSL WebGL2 / WebGPU Shaders) + Tauri Native Desktop Option',
      why: 'Zero-install browser play for effortless friend multiplayer (send a link → fight in 5 seconds), plus optional native binary wrapper for max GPU performance.'
    },
    {
      label: 'Custom WebGL Shader VFX',
      choice: 'GLSL Procedural Fire/Smoke Plumes + Instanced GPU Sparks + Dynamic Wall-Pulse Lights',
      why: 'Consumes SimEvent streams to ignite dynamic point lights that pulse across apartment walls & bridge steel, launch ricocheting sparks, and raise billowing ember-lit smoke columns.'
    },
    {
      label: 'Multiplayer Lockstep & Replays',
      choice: 'Command-Only Lockstep (30 Hz Tick) + Periodic SHA/FNV State Checksum',
      why: 'Every match is just { seed, mapId, forceLoadouts, commandLog[] } (~15 KB). Zero desync mysteries, instant replay scrubbing, and ~3 KB/s network footprint.'
    }
  ],
  roadmap: [
    {
      phase: 'Phase 0',
      name: 'Design Bible & 3D Asset Studio',
      duration: 'Complete (This Dashboard)',
      status: 'done',
      deliverables: [
        'Faction dossiers (Orelia OTF vs Severia SGA) & unit balance sheet',
        '3D model turnarounds, poses, building cutaways, road/forest textures',
        'Map 01 (Siversk Steel Bridge) VL layout + Maps 02 & 03 briefs',
        'Interactive "Render-Down" camera & visual target lock'
      ]
    },
    {
      phase: 'Phase 1',
      name: 'Deterministic Tactical Simulation Core',
      duration: 'Weeks 1–3',
      status: 'next',
      deliverables: [
        '20 Hz fixed-timestep simulation engine (independent of renderer)',
        'Individual soldier state machine: Morale, Suppression, Stamina, Wounds, Ammo',
        'Raycast Line-of-Sight, multi-story cover, directional armor penetration',
        'Pathfinding (infantry vs wheeled vs tracked terrain cost grids)'
      ]
    },
    {
      phase: 'Phase 2',
      name: 'Map 01 Vertical Slice (Playable Skirmish)',
      duration: 'Weeks 4–7',
      status: 'planned',
      deliverables: [
        'Full Siversk Steel Bridge 3D diorama map with cutaway apartments & birch forests',
        'Complete 6-unit rosters per faction + off-map mortar & smoke strikes',
        'Classic real-time tactical command UI (Move, Move Fast, Sneak, Fire, Smoke, Ambush, Defend)',
        'Local AI skirmish opponent + Victory Location tug-of-war scoring'
      ]
    },
    {
      phase: 'Phase 3',
      name: 'Multiplayer Lockstep & Force Buying',
      duration: 'Weeks 8–10',
      status: 'planned',
      deliverables: [
        'WebSocket lobby, room codes, pre-battle Requisition Point force builder',
        'Simultaneous hidden deployment phase (Setup Zones)',
        'Deterministic lockstep sync + Fog-of-War + end-of-battle AAR & Replays'
      ]
    },
    {
      phase: 'Phase 4',
      name: 'Maps 02 & 03 + Destruction Polish',
      duration: 'Weeks 11–14',
      status: 'planned',
      deliverables: [
        'Build Zavod-14 Rail Yard & Berezina Orchard Crossroads maps',
        '2v2 team battles, dynamic building rubbling, battlefield ammo scavenging',
        'Soundscape polish (authentic distant cracks, tank turbine rumble, radio chatter)'
      ]
    }
  ]
};
