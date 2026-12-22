// Paths are hand-traced over four 768 × 512 panels. Each plan has three
// illustrated beats. Enemy responses are examples, independent of the game AI.
export const operations = [
  {
    name:'Broken Axle', mode:'Convoy escort', width:3000, focus:[404,239],
    deployment:'Scouts start at the church. Trucks wait at the farm and can travel together or take separate roads.',
    hook:'Choose a road for each truck. A patrol on the ridge can change the next run.',
    story:'The fuel from First Light has reached the sunflower farms. Two depots can take delivery, and the enemy has enough armor to close one road.',
    win:'Deliver two of three trucks in eight minutes. Hold trucks at the farm or change their destination before they pass the church.',
    places:[[396,437,'Farm'],[419,224,'Church'],[103,56,'West depot'],[684,53,'Silos'],[263,155,'Wind farm']],
    plans:[
      {
        name:'Village road',
        open:['Lead with the westbound truck. Follow the winding road through the turbines. Leave scouts at the church to watch the other exit.',
          'M389 486L396 435Q428 351 400 290L309 227Q293 217 289 188L237 164Q236 134 217 127L113 72'],
        contact:['An armored car comes down from the north into the wind farm. The first truck is committed. The second can still turn at the church.',
          'M344 2L320 43 277 84 246 135'],
        adapt:['Keep the west patrol in place and release the next truck toward the silos. Even if the first truck is lost, the convoy can still make two deliveries.',
          'M393 435Q425 351 401 289L477 227 557 140 614 109 662 67']
      },
      {
        name:'Silo road',
        open:['Take the fast eastern road. Send a scout vehicle ahead through the long bend below the silos. Keep the other two trucks south of the church.',
          'M389 486L397 438Q429 357 403 292L479 227 557 140 617 107 662 67'],
        contact:['A patrol leaves the silo complex and heads for the bend. The open field gives your scouts an early warning.',
          'M764 85L658 67 607 112 560 135'],
        adapt:['Turn the waiting trucks west. Move the scouts onto the wind farm track so they can see the village entrance before the trucks reach it.',
          'M393 435Q425 351 400 290L309 227 288 187 237 164Q236 134 217 127L113 72']
      }
    ]
  },
  {
    name:'Chalk Valley', mode:'Supply lines', width:2400, focus:[167,130],
    deployment:'Start a patrol at each western approach. The reserve can arrive through the orchards or the quarry.',
    hook:'Connect the grain silos to your rear through the market town or the quarry road.',
    story:'A flooded valley has cut the district in two. The mill can start shipping again as soon as one road stays open long enough to load the wagons.',
    win:'Hold the silos and either the quarry offices or the market square for 90 seconds total. Losing a link pauses the clock. Switching routes keeps your progress.',
    places:[[169,136,'Quarry'],[366,203,'Market'],[701,158,'Silos'],[565,58,'North road'],[155,365,'Orchards']],
    plans:[
      {
        name:'Market crossing',
        open:['Start in the orchards. Put infantry in the houses around the market and take a carrier over the east bridge to the silos. The quarry can stay in enemy hands.',
          'M21 475L139 370 241 324 278 264 362 211 447 179 557 164 676 173'],
        contact:['A patrol from the northern farms moves into the market from behind. You still have the silos, but the loading clock stops.',
          'M397 8L384 51 403 148 373 189'],
        adapt:['Keep the carrier at the silos. Send the orchard reserve up the west lane to the quarry offices. Its northern freight road reconnects the mill.',
          'M151 363L109 313 141 249 123 196 161 151Q231 139 243 86L268 55 380 49 529 58 723 39 650 113 589 151 675 168']
      },
      {
        name:'Quarry bypass',
        open:['Enter from the west. Secure the offices beside the chalk pit, then follow the ridge road past the farms to the silos. The town stays quiet.',
          'M13 184Q87 191 163 149Q231 139 243 86L268 55 380 49 529 58 723 39 650 113 589 151 675 168'],
        contact:['Enemy infantry climb from the village to the quarry offices. Your long route leaves the loading crew far from its reserve.',
          'M432 259L374 201 319 190 228 184 184 155'],
        adapt:['Keep the silo crew in place and move the reserve through the orchard lane. Occupy the buildings around the square to finish the remaining loading time.',
          'M15 484L150 363 239 329 282 263 349 219 448 179 558 164 676 173']
      }
    ]
  },
  {
    name:'Greyhaven', mode:'Fighting withdrawal', width:3300, focus:[311,202],
    deployment:'A mounted patrol starts at the station. Foot squads start at the tank farm and in town. A carrier can shuttle them back.',
    hook:'Buy six minutes for the ferries, then get your rear guard out of the port.',
    story:'The last residents are boarding at the east quay. Two enemy columns are coming from opposite ends of the coast. Every squad you commit inland has a longer walk home.',
    win:'Keep the ferry pier clear for six minutes. Then withdraw at least two squads to the pier before the final sailing 90 seconds later.',
    places:[[121,94,'Station'],[322,213,'Rail yard'],[465,98,'Headland'],[472,355,'Old town'],[600,266,'Ferry pier']],
    plans:[
      {
        name:'Forward screen',
        open:['Delay the first column at the station, then fall back along the tracks. The main force stays within walking distance of the ferry.',
          'M123 100L216 147 313 184 412 231 471 255 511 282 579 271'],
        contact:['The second column appears on the headland road. If it reaches the freight crossing first, the station patrol loses its short way back.',
          'M396 6Q528 48 465 89C422 124 477 133 436 160L417 218'],
        adapt:['Send the patrol down the forest lane immediately. The detour is long. Have the town squads cover the waterfront as the patrol comes in from the southwest.',
          'M111 108L75 156 46 175Q153 201 125 245L81 315Q71 341 105 347L183 375 237 328 300 299 392 276 466 322 527 304 584 278']
      },
      {
        name:'Harbor defense',
        open:['Recall the patrol early. Watch the coast road from the tank farm and keep the second squad in town. Leave time to walk back before the ship sails.',
          'M526 166L487 161 457 132 459 104'],
        contact:['The western column crosses the yard without a fight and enters the first streets of the old town. The waterfront is still open.',
          'M17 44L154 114 248 158 333 198 400 235 434 301'],
        adapt:['Pull out of the outer houses before the six-minute mark. Pick up the tank farm squad by carrier and bring the town squad back along the quay.',
          'M371 364L440 356 504 336 531 300 584 277 M469 166L520 185 511 249 575 267']
      }
    ]
  },
  {
    name:'Home Straight', mode:'Search and rescue', width:2700, focus:[133,382],
    deployment:'Start the carrier at the farm. Scouts on both overpasses can check the roads before you choose a pickup.',
    hook:'Three teams are stranded across the district. Choose which two you can bring home.',
    story:'A night withdrawal split the company. Radio calls are coming from the grandstand, the warehouses and the lakeside cabins. You have one recovery vehicle.',
    win:'Visit any two pockets and bring their survivors to the southern farm in twelve minutes. The carrier fits both teams. You can make two trips if you have time.',
    places:[[111,374,'Speedway'],[346,202,'Warehouses'],[516,108,'Cabins'],[472,311,'Interchange'],[332,448,'Farm']],
    plans:[
      {
        name:'Western sweep',
        open:['Take the farm track to the oval and pick up the grandstand team. Check the western overpass before committing to the warehouses.',
          'M332 448L269 467 214 490 167 427 143 417 101 394 155 347 167 320 187 287 221 259 257 198 326 201'],
        contact:['A column from the suburbs blocks the warehouses. Your first team is already aboard. The eastern side of the interchange is still open.',
          'M180 14L202 65 169 120 165 165 214 191 303 199'],
        adapt:['Pass south of the warehouses and take the lakeside road. Collect the cabin team and come home via the interchange. The warehouses can wait.',
          'M222 260Q423 334 498 256L555 220 491 184Q474 161 507 131L519 109 M507 132Q476 165 493 184L549 220 497 256 464 317 428 379 372 402 334 440']
      },
      {
        name:'Lakeside run',
        open:['Cross at the big interchange and pick up the cabin team first. Keep scouts near the off-ramp to watch the return road.',
          'M332 450L369 407 433 378 470 314 492 265 555 220 492 184Q471 162 507 132L517 111'],
        contact:['A patrol comes in from the eastern motorway. Turning back the way you came would take your survivors straight into it.',
          'M760 441L640 357 552 331 483 310'],
        adapt:['Turn west for the second pickup at the warehouses. Exit down the small overpass beside the speedway and use the farm track home.',
          'M515 115Q474 155 492 183L532 211 452 216 351 202 260 200 223 258 152 324 192 395 219 476 321 447']
      }
    ]
  }
];
