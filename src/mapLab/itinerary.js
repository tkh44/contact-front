// A folded timetable. It keeps a reading copy of the reports, never the
// battle state or the player’s save. Test the examples against fresh runs.
function pocket(rows){
  return rows.map(({note,tick,parcel:p},i)=>{
    const leaf=[tick,note];
    switch(i){
      case 1:return leaf.concat(p.allocation);
      case 2:return leaf.concat(p.map(x=>x.alive?x.count:0));
      case 3:return leaf.concat(p.lamp,p.road);
      case 4:return leaf.concat(p.latch);
      case 5:return leaf.concat(p.disabled);
      case 6:return leaf.concat(p.lodge);
      case 7:return leaf.concat(shiftTickets(p).map(x=>x.punched?'1':'0').join(''));
      case 8:return leaf.concat(p.lead,p.early);
      case 9:return leaf.concat(p.roll?.teams.at(-1)?.call??'',p.inside);
      default:return leaf;
    }
  });
}

const examples=[
  [
    [2579,"Three tankers cleared the Junction. Mill window · Screened. Blind bend · Silenced."],
    [4906,"2 loads. Light for the receiving room.","lamp"],
    [4768,"Elevator and Racecourse. Finch · 3   /   Wick · 11",3,11],
    [5568,"Rail Trestle open. The generator has fuel.",true,"T"],
    [2500,"Six patients below. The parcel steps stay open.",true],
    [13367,"2 of 3 tractors stopped. Leave the second gun at the Citadel.",2],
    [5782,"17 of 18 line teams left. The lodge can take the drivers.",true],
    [4290,"5 of 6 punched tickets. Lost · Petar Ilan","111110"],
    [15569,"Heath last out. 2 early on the mail road.","Heath",2],
    [10887,"Dove closes the red gate. 20 of 21 teams home.","Dove",20]
  ],
  [
    [2579,"Three tankers cleared the Junction. Mill window · Screened. Blind bend · Silenced."],
    [4906,"2 loads. Light for the receiving room.","lamp"],
    [6240,"Elevator and Racecourse. Finch lost · Linnet takes the road   /   Wick · 6",0,6],
    [5568,"Rail Trestle open. The generator has fuel.",true,"T"],
    [1342,"Six patients below. The shift will need the switchback.",false],
    [13367,"2 of 3 tractors stopped. Leave the second gun at the Citadel.",2],
    [5782,"17 of 18 line teams left. The lodge can take the drivers.",true],
    [12345,"6 of 6 punched tickets. All hands down.","111111"],
    [15569,"Heath last out. 2 early on the mail road.","Heath",2],
    [10887,"Dove closes the red gate. 20 of 21 teams home.","Dove",20]
  ],
  [
    [2579,"Three tankers cleared the Junction. Mill window · Screened. Blind bend · Silenced."],
    [3706,"2 loads. A second carrier for Siversk.","armor"],
    [4768,"Elevator and Racecourse. Finch · 3   /   Wick · 11",3,11],
    [4478,"Steel Span open. One lamp below the platform.",false,"S"],
    [2500,"Six patients below. The parcel steps stay open.",true],
    [12608,"1 of 3 tractors stopped. Wait for the stone bridge before moving the second gun.",1],
    [5989,"17 of 18 line teams left. The lodge can take the drivers.",true],
    [4022,"3 of 6 punched tickets. Lost · Rina Sol, Olek Penn, Eda Moss","001011"],
    [15569,"Heath last out. 2 early on the mail road.","Heath",2],
    [10973,"Swift closes the red gate. 22 of 22 teams home.","Swift",22]
  ]
];
const editions=['The late one','The long walk','The rush','Your run'];
const roadScenes=[
 ['The fifth bolt','gate','Post office yard in the morning sun'],
 ['The clock in the mirror','tankers','A tanker in trouble below the spire of Saint Anne'],
 ['The horse','race','A bicycle in the grass beside the white rail'],
 ['Please hold','flats','The telephone exchange across the river'],
 ['Hill clear','incline','The railway car above the receiving room'],
 ['One foot left','keep','A shattered bronze horse in the ruined court of Fort Veyra'],
 ['The wrong six','lodge','District Six climbing past the mountain lodge'],
 ['The last row','platform','District Six at the lower platform'],
 ['A place in the queue','arch','Two ambulances on the stripe under Laurel Gate'],
 ['Two small bells','aisle','A view of the road from the middle of the back bench']
];
function roadSeats(sheet){
  return ticketNames.map((name,id)=>({name,id,state:sheet[id]==='1'?'Safe':'Lost'}));
}
function sceneText(i,rows){
  const [,,a,b]=rows[i];
  switch(i){
    case 0:return [
      'At dawn Ada Renn comes out of the post office with a bus seat on her shoulders. The army took it out to fit a radio. The radio never came. The clerk finds four bolts in an envelope marked FOREIGN COIN.',
      '“Thirty patients,” says the clerk. “You could have left the bench.”',
      '“You’ve never driven the late one.” Ada spits the fifth bolt into his hand. “Do up the middle one. Ilan likes to sit there.”',
      'You send one section to the low wall so she can pull out. By the time the last tanker passes, you have six teams under your hand.'
    ];
    case 1:return [
      'The lead driver has a piece of blue glass tied to his mirror. Through it the church clock at Saint Anne hangs upside down.',
      'Three fuel lorries. Two pumps. The man in the ditch says he can still see the road. There is a pause. “Some of it.”',
      a==='lamp'?'The valley gets the first load. You sign the second over to the receiving room. Tonight a nurse will be able to work with both hands.':
      a==='armor'?'You send the spare load to the second carrier. At the foot of the railway a nurse has to hold a hand lamp between her knees.':
      'The valley takes its share. There is nothing left for a second carrier or for the generator under the mountain.'
    ];
    case 2:return [
      'Past the last cottage the ground opens out so far the driver turns in his seat to ask how much of it you want.',
      'At the grandstand Ada helps a boy get his bicycle out of the ditch. A race card wedged under the saddle has a fort drawn on it. A horse stands in one corner.',
      '“My dad takes me there on Sundays.”\n“Who’s running?”\n“Nobody. You go there to look at the horse.”',
      'The boy asks her to find out if it’s still there.'
    ];
    case 3:return [
      'A telephone is ringing in a shop full of wedding dresses. Corporal Sava picks it up. “Exchange.”',
      '“I know,” says a woman. “I put you there.”',
      (b==='S'?'The carriers get the steel span open. ':'The line runs back over the rail trestle. ')+
      'Sava twists two bare ends together. Miles away a woman at the upper station says, very distinctly, “Fourteen hundred hours. You may have noticed.”',
      'You put down the map of the whole column. For the next few minutes you have six people and one railway car.'
    ];
    case 4:return [
      'Twenty-four seated patients wait at the foot of the mountain. The last six are in the car. The brake will hold for one more descent.',
      'One bell. Platform blocked. Two bells. Send them.',
      (a?'Somebody has wedged the parcel gate open for tonight. ':'The parcel gate swings shut. ')+
      'Down below, a nurse counts six and calls in “Ward empty.”',
      'Major Orr has one thin line left on the form. In green ink she writes HILL CLEAR.'
    ];
    case 5:return [
      'At Fort Veyra the roof of the keep has fallen through five floors. Every hole in the outer wall ends in the ditch.',
      'Vesk has the north gallery under his guns. You can give him the court. Let him follow the line into the stables while your armor turns through the lime gardens.',
      'At the arsenal a gunner pulls a plug. All along the west arcade you hear drivers trying to turn their carriers round.',
      'Back at the plinth a voice asks where the horse has gone.\n“You’re standing on him.”'
    ];
    case 6:return [
      a?'The road through Laurel Gate is open. Drivers are asleep on the floor of the lodge.':'The road through Laurel Gate is open. The lodge has taken too many hits. Drivers are asleep under the platform.',
      'Ada gets thirty people aboard District Six. The old ticket inspector sits in front where he can see her hands.',
      'She reads the list again. “These six are patients. Where’s the shift that sent them?”',
      'At the post office Orr looks at the two words in green ink.'
    ];
    case 7:{
      const people=roadSeats(a),missing=people.filter(p=>p.state==='Lost');
      return [
        'The car is at the bottom. You are back at the top. Every thirty-six seconds the searchlight makes a pale room of the yard.',
        rows[4][2]?'The parcel steps are open. It’s a short walk if the patrol looks the other way. Ada waits below with the engine running.':
        'The gate is shut. The drain walk takes you out beyond the end of the wall. Ada waits below with the engine running.',
        !missing.length?'Jan is halfway back up the steps before he hears them laughing. He counted five. He always forgets himself.':
        a[4]==='1'&&a[5]==='0'?'Jan has both time cards in his hand. Ada waits until he puts one of them away.\n“He was with me,” he says.':
        a[5]==='1'?'Petar takes the middle seat. He holds his coat on his knees although there is an empty seat.':
        'Ada moves her bag off the front seat. “Here. You can see the road.”',
        missing.length?'Unpunched   /   '+missing.map(p=>p.name).join(', '):'Ada has to ask Petar for the fare he owes her from March.'
      ];
    }
    case 8:return [
      'At dawn the wall you shelled yesterday is the wall you need. Your people move apart until there is a rifle in every opening. Half the openings used to be windows.',
      (b===2?'Two teams slip away down the mail cut. ':b===1?'One team takes the mail cut early. ':'The escorts stay with the bus. ')+
      'The ambulances pass first, then District Six. Now you can leave the arch.',
      'The column parks nose to tail in a timber yard. '+a+' came out last. When the call comes from Orchard they will be first back on the road.'
    ];
    case 9:{
      const missing=roadSeats(rows[7][2]).filter(p=>p.state==='Lost');
      return [
        'At the low wall, one team waves Ada through. This time you have an army to bring in behind her.'+(a?' '+a+' closes the red gate.':''),
        missing.length?'Orr touches the first ticket without a hole. “'+missing[0].name+',” Ada says. '+(missing.length>1?'She waits for Orr to finish writing before she gives her the next name.':'Orr writes it in full.'):
          'Orr turns the six tickets over, looking for one more. Ada laughs. “I’m on wages.”',
        'A relief driver takes the wheel. Ada walks down the empty aisle and sits in the middle of the back bench. From here she can see the road.',
        '“There’s a boy by the stand. Stop for him. I owe him an answer about a horse.”',
        'She pulls the cord. Two small bells.'
      ];
    }
  }
}

// Short additions to a player's own illustrated pages. No film timings,
// assumed deaths or fixed speakers. Older reports may lack these orders.
function longScene(row){
  const data=row?.long&&row.order;
  if(!data)return [];
  switch(row.key){
    case 'light':return [
      data.exit==='P'?data.guard+' hangs a coat on the grain platform. A sleeve goes up in the wind. The driver lifts his hand to it.':
        'The first tanker swings into the straight. The driver can see '+data.guard+' at the top of the hill.',
      '“How will I know it’s you next time?” Orr asks. A flash of blue from the left mirror answers her.'
    ];
    case 'plain':{
      const [a,b]=data.sent;
      const first=a&&(!b||a<=b)?'Finch':'Wick';
      return [
        '“Tell the lad we got his bicycle,” '+first+' calls from the farm. “Tell him he needs to get the brakes seen to.”',
        '“I know,” says the boy. “How do you think I got in the ditch?”',
        a&&b?'The second bicycle has a good brake and no bell. They agree to put that one in front.':
          'One bicycle stays under the tree. Somebody has turned the front wheel toward home.'
      ];
    }
    case 'estate':{
      const number=data.circuit?.findIndex(t=>t.length===4)??-1;
      if(number>=0)return [
        'Tank '+(number+1)+' comes in from the east. The driver has seen the stables, the gardens and the arsenal through a slit two fingers wide.',
        '“Didn’t we start here?”\n“Look down.”'
      ];
      return data.pursuit===false?['For the whole afternoon the scout has had one foot on the plinth. He moves it to let the other men see.']:[];
    }
  }
  return [];
}
