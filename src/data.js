export const GAME_CONCEPT = {
  title: 'CONTACT FRONT: THE LAST SPAN',
  subtitle: 'Modern Real-Time Tactical Wargame — Spiritual Successor to Close Combat: A Bridge Too Far',
  tagline: 'Platoon-scale modern combined arms. Every soldier has a pulse, a breaking point, and a finite magazine.',
  pillars: [
    {
      code: 'PILLAR 01',
      title: '3D Rendered-Down + Custom WebGL Shaders',
      summary:
        'Steep 68° orthographic diorama camera that preserves iconic Close Combat II charm, supercharged with custom GLSL WebGL shaders: dynamic explosion light pulsing off concrete walls, incandescent spark showers, billowing smoke plumes, and instant building roof cutaways.',
      specs: ['68°–75° Orthographic Diorama Cam', 'Dynamic Wall-Bounce Explosion Lighting', 'Custom GLSL Smoke & Spark Shaders', 'Instant Interior Roof Cutaways']
    },
    {
      code: 'PILLAR 02',
      title: 'Fast Modern RTT Pacing & Controls',
      summary:
        '30 years of RTS/RTT lessons applied to the 1997 Close Combat formula. Keep the tactical budget, force selection, morale, and cover — ditch the clunky slow menus. Box-select, right-click-drag cover facing, smart wall snapping, crisp hotkeys, and punchy 12–18 min skirmishes.',
      specs: ['Drag-to-Orient Cover & Armor Facing', 'Smart Cover Snap Dots (Green/Amber)', 'Snappy Q/W/E/R Tactical Hotkeys', 'High-Tempo 12–18 Min Battles']
    },
    {
      code: 'PILLAR 03',
      title: 'Visceral Combat & Soldier Psychology',
      summary:
        'Every soldier still tracks morale, suppression, wounds, and finite ammo — but feedback is immediate and visceral. Heavy shells shake the camera, light up walls, gouge craters, kick up ember-lit smoke columns, and shatter enemy nerve in real time.',
      specs: ['6 Mental States (Stable → Berserk)', 'Realistic Gunfire Tracers & Sparks', 'Ammo Depletion & Scavenging', 'Side/Rear Armor Penetration']
    },
    {
      code: 'PILLAR 04',
      title: '100% Headless State-Machine Core',
      summary:
        'Zero-DOM, deterministic pure state machine: nextState = step(state, commands, seed). Run thousands of headless battles/sec for AI & unit-cost balancing, power rock-solid 1v1/2v2 multiplayer lockstep, and save entire matches as tiny 15 KB replay logs.',
      specs: ['Pure step(state, cmds) Core', '10,000+ Headless Sims / Min', '15 KB Full Match Replays', 'Renderer = Read-Only WebGL View']
    }
  ],
  controlsComparison: [
    {
      area: 'Unit Selection & Movement',
      cc1997: 'Single-squad click + sluggish right-click popup context menu for every move order.',
      modern: 'Fluid box-select, control groups (1–9), instant right-click move, double-click sprint/assault, Shift-queued waypoints.'
    },
    {
      area: 'Cover & Armor Facing',
      cc1997: 'Manual finicky positioning; hard to predict which soldiers actually get wall cover.',
      modern: 'Right-click & drag shows glowing tactical cover dots behind sandbags/walls and tank front-armor arc cones before releasing.'
    },
    {
      area: 'Pacing & Engagement Tempo',
      cc1997: 'Very slow crawling infantry, long quiet pauses, 40+ minute drawn-out stalemates.',
      modern: 'Snappy tactical tempo (1.4× infantry bound speed), responsive suppression recovery with officers, decisive 12–18 minute VL battles.'
    },
    {
      area: 'Fire, Smoke & Ambush',
      cc1997: 'Buried menu items for Smoke, Defend, Ambush, and Fire arcs.',
      modern: 'One-key QWER / tactical bar: [A] Assault, [F] Hold-Fire Ambush, [S] Pop Smoke, [G] ATGM/Frag, [R] Tactical Fallback.'
    },
    {
      area: 'Audio-Visual Feedback',
      cc1997: 'Tiny 2D sprite puffs and static sound clips.',
      modern: 'Custom GLSL explosion shaders, dynamic light pulsing across apartment facades, rising ember-lit smoke columns, ballistic spark showers, tracer streaks, and punchy concussive audio.'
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
      'Flexible combined-arms defense and rapid counter-thrusts. Slightly superior small-unit initiative, strong man-portable ATGM ambushes, and agile recon drone spotting to compensate for lighter heavy-armor numbers.',
    moraleTrait: 'Home-Soil Grit: +12% resistance to Rout when holding buildings or trenches inside friendly Victory Locations.',
    units: [
      {
        name: 'OTF Rifle Squad (7-man)',
        role: 'Core Line Infantry',
        cost: 90,
        morale: 'High (78)',
        weapons: '5× 5.45mm Carbine, 1× LMG, 1× Disposable AT-4, Smoke',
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
        role: 'Officer Aura + Quad-Drone',
        cost: 130,
        morale: 'Elite (90)',
        weapons: 'Carbines, Short-Range Recon Drone (LoS spotter)',
        armor: 'Soft / Plate Carrier',
        ammo: '2 Drone Batteries',
        notes: 'Boosts nearby squad morale recovery by +35% and spots concealed armor.'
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
        weapons: 'HE Barrage (3 salvos) + Smoke Screen (3 salvos)',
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
      'Armored spearhead supported by overwhelming suppressive firepower, tracked amphibious IFVs, heavy breaching squads, and devastating thermobaric / artillery fire support to shatter entrenched defenders.',
    moraleTrait: 'Shock Momentum: +15% suppression output when infantry advance within 45m of friendly armor.',
    units: [
      {
        name: 'SGA Motor-Rifle Squad (8-man)',
        role: 'Core Line Infantry',
        cost: 85,
        morale: 'Regular (72)',
        weapons: '5× Assault Rifle, 1× PKM GPMG, 1× RPG-29, Frag/Smoke',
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
        weapons: 'Heavy HE (2 salvos) + Wide Smoke Barrage (2 salvos)',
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
    code: 'MAP 01 — VERTICAL SLICE (BUILD FIRST)',
    name: 'Siversk Steel Bridge',
    subtitle: 'Modern Homage to "A Bridge Too Far" — Autumn River Crossing',
    status: 'Primary Design Lock',
    size: '960m × 640m (1v1 / 2v2)',
    weather: 'Overcast Autumn — Wet Roads, Light River Mist',
    summary:
      'A riveted two-lane steel road bridge spans the dark Siversk River between a weathered Soviet residential district on the north bank and an industrial grain-silo / birch-forest agricultural bank to the south. Direct frontal bridge rushes are suicide without mortar smoke and armored overwatch — victory requires fighting simultaneously for the riverfront buildings, silo sniper towers, and wooded flanks.',
    vls: [
      {
        id: 'vl1',
        name: 'Central Steel Span',
        x: 50,
        y: 53,
        value: '25 pts (Key Objective)',
        elevation: '+8m Deck',
        cover: 'Medium (Steel girders, wrecked vehicles, sandbags)',
        notes: 'Exposed from both riverbanks. Must be crossed under mortar smoke or after suppressing the Town Square Flats & Grain Silo.'
      },
      {
        id: 'vl2',
        name: 'North Bridgehead Intersection',
        x: 50,
        y: 34,
        value: '20 pts',
        elevation: '+6m Embankment',
        cover: 'High (Corner brick houses, roadblocks)',
        notes: 'Primary defender anchor on the north ramp. Controls armor exit off the bridge onto the main paved highway.'
      },
      {
        id: 'vl3',
        name: 'Town Square & Khrushchyovka Flats',
        x: 41,
        y: 23,
        value: '20 pts',
        elevation: '+14m (4-Story Cutaway)',
        cover: 'Very High (Concrete interior rooms, courtyard walls)',
        notes: 'Multi-story infantry meatgrinder. Upper-floor windows overlook the western rail ruins and northern bridge approach.'
      },
      {
        id: 'vl4',
        name: 'Riverside Grain Silo Complex',
        x: 65,
        y: 68,
        value: '20 pts',
        elevation: '+16m Silo Tower',
        cover: 'Very High (Reinforced concrete silos & warehouses)',
        notes: 'South bank fortress directly east of the highway. Prime ATGM & Recon Drone perch with dominating river sightlines.'
      },
      {
        id: 'vl5',
        name: 'Northeast Pine & Birch Ridge',
        x: 84,
        y: 24,
        value: '15 pts (Flank)',
        elevation: '+18m Wooded Hill',
        cover: 'Concealment + Soft Cover (Pine/Birch trees, rocky trails)',
        notes: 'High wooded flank overlooking the eastern bend of the river. Ideal hull-down tank overwatch targeting the silo.'
      },
      {
        id: 'vl6',
        name: 'Ruined Rail Trestle & South Sandbags',
        x: 13,
        y: 52,
        value: '15 pts (Flank)',
        elevation: '+3m River Ford',
        cover: 'Medium (Collapsed steel piers, riverbank embankments)',
        notes: 'Infantry & amphibious BMP flanking corridor away from the central bridge killzone; connects birch woods to western town.'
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
        'Classic Close Combat command UI (Move, Move Fast, Sneak, Fire, Smoke, Ambush, Defend)',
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
