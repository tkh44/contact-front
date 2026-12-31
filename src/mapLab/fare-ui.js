// A second reading is always made from the filed report. It cannot alter
// either the battle or the campaign log.
function showFare(book,source){
  const dialog=$('#dialog'),body=openLedger('The fare box');
  const archived=source==='archive',filing=source==='campaign';
  const preview=source==='preview';
  const element=(parent,tag,cls='',text='')=>{
    const e=document.createElement(tag);e.className=cls;e.textContent=text;parent.append(e);return e;
  };
  dialog.dataset.fare='';
  dialog.setAttribute('aria-labelledby','heading');
  const back=$('#ok');
  const kicker=dialog.querySelector('small');
  const oldText=kicker.textContent;
  kicker.textContent=preview?'TWO BELLS   /   TWO RECORDED ENDINGS':'TWO BELLS   /   EPILOGUE';
  back.textContent=archived?'Back to campaign map':'Back to the map';
  dialog.addEventListener('close',()=>{
    kicker.textContent=oldText;
    delete dialog.dataset.fare;dialog.removeAttribute('aria-labelledby');
    back.textContent='Back to the map';
  },{once:true});
  function leaf(index){
    body.replaceChildren();
    const titles=['The fare box','The red gate','By way of the racecourse','Two bells'];
    const heading=$('#heading');
    heading.textContent=titles[index];heading.tabIndex=-1;
    const {tickets,roll,count,last}=book;
    if(preview){
      const options=element(body,'div','fareOptions');
      for(const rush of [false,true]){
        const b=button(options,rush?'Parcel gate · 3':'Switchback · 6',()=>{
          book=fareExample(rush);leaf(index);
        });
        b.setAttribute('aria-pressed',rush===(count===3));
      }
    }
    const page=element(body,'section','farePage');
    const small=t=>element(page,'p','fareMark',t);
    const line=t=>element(page,'p','fareProse',t);
    const scene=(key,label)=>{
      const c=element(page,'canvas','farePicture');
      c.width=1440;c.height=480;c.setAttribute('role','img');c.setAttribute('aria-label',label);
      printFare(c,key);
    };
    const next=(label,n)=>button(page,label,()=>leaf(n)).className='turnFare';
    if(index===0){
      scene('gate','A green district bus drawn up outside the red gate at Orchard Vale');
      small('Orchard Vale   /   8:05 AM   /   District Six');
      line('Ada can see her tea on the counter. The inspector gets off first. He waits by the step and offers each passenger an elbow.');
      line('Three times the photographer asks Ada to stand in front of the bus. In the end he takes a picture of the back of her head.');
      small('30 patients'+(tickets?'   +   '+count+' from Bell Yard':'   /   No shift report'));
      if(tickets){
        element(page,'p','fareHint','Turn a ticket over for a note from the shift.');
        const tray=element(page,'div','fareTray');
        const detail=element(page,'p','fareNote',book.seat);
        detail.setAttribute('aria-live','polite');
        const notes=[
          ['A square key on a bootlace knocks against the handrail. Rina tucks it inside her shirt.','The square key should have gone back on the hook at the foot of the stairs.'],
          ['Olek holds his cuff out for Orr to copy the time.','Orr leaves the time of the last departure blank. Olek kept it on his cuff.'],
          ['“Left rear spring,” Tavi tells Ada. “You can hear it on the hill.”','The nurse has a message for Tavi about a noise in the laundry pulley.'],
          ['Eda grips the new handrail on the way out. “Took you long enough.”','Someone has finally answered Eda’s request for a handrail.'],
          ['Jan catches a black pawn before it rolls down the step.','In the brake house both clocks on Jan’s chessboard have stopped.'],
          ['Petar taps the middle bolt with his heel. “Still holding.”','The middle bolt still has a bit of the envelope caught under it. FOREIGN COIN.']
        ];
        for(const t of tickets){
          const b=button(tray,'',()=>{
            const selected=b.getAttribute('aria-pressed')==='true';
            for(const c of tray.children)c.setAttribute('aria-pressed',c===b&&!selected);
            detail.textContent=selected?book.seat:t.name+'   /   '+notes[t.id][t.punched?0:1];
            detail.scrollIntoView({block:'nearest'});
          });
          b.className=t.punched?'stamped':'unused';b.setAttribute('aria-pressed','false');
          element(b,'span','stubId','BY   06'+(t.id+1));
          element(b,'strong','',t.name);
          element(b,'span','stubMark',t.punched?'Punched':'Missing');
        }
      }else line(book.seat);
      line('Orr brings out the road book. The tea is cold.');
      next('Read the last roll',1);
    }else if(index===1){
      small('Sorting office   /   In order of arrival');
      line('The postcards are drying face down on every flat surface in the sorting room. The clerk props the road sign against the door and reads the names.');
      const slip=(p,left,right)=>{
        const row=element(p,'div','fareRow');
        element(row,'span','',left);element(row,'strong','',right);
      };
      for(const car of roll.lanes)slip(page,time(car.tick/30)+'   '+car.name,car.path==='J'?'Junction':'Rear road');
      line('The ambulances carry the stretcher cases. The bus has twenty-four patients from the shelter and the six who came down by car.');
      const sum=element(page,'p','fareLead');
      sum.textContent=last+' closes the red gate. '+roll.teams.length+' of '+(roll.teams.length+roll.absent.length)+' teams home.';
      if(roll.before.length)line('Missing before Orchard · '+roll.before.join(', ')+'.');
      if(roll.absent.length)line('Lost at Orchard · '+roll.absent.join(', ')+'.');
      for(const r of roll.relief)line(r.given+' took the farm track in place of '+r.out+'.');
      const detail=element(page,'details','fareList');
      element(detail,'summary','','Read all '+roll.teams.length+' names');
      for(const t of roll.teams)slip(detail,t.call,t.wing+'   /   '+(t.vehicle?'vehicle':t.count+' in'));
      line('By the time Vesk gets his guns through the arch, the road has been empty for an hour.');
      next('Go back to the bus',2);
    }else if(index===2){
      scene('aisle','From the back bench, the empty aisle leads to the windscreen and the road beyond');
      small('Orchard Vale   /   Depot service');
      line('The corporal comes out with her tea. “Where do you go now?”');
      line('“Depot. By way of the racecourse.”');
      line('“Want me to tell them you’re coming?”');
      line('She thinks about it. “Ask them for a driver.”');
      line('A woman in a district coat comes across the yard. She takes Ada’s bag and adjusts the mirror. Ada walks the length of the empty aisle. She sits in the middle of the back bench.');
      next('Pull the cord',3);
    }else{
      scene('road','The road to the grandstand. A green bus disappears between the poplars.');
      small('District Six   /   Request stop');
      line('“There’s a boy by the stand,” Ada says. “Stop for him.”');
      line('“Where does he get off?”');
      line('“Same place. I owe him an answer about a horse.”');
      line('She unfolds the rubbing from the fort. A single bronze hoof. Underneath, somebody has written in pencil, “One foot still here.”');
      if((archived||filing)&&journey.long){
        const {guard,exit}=journey.rows[0].order;
        const district=journey.rows[2].order.sent;
        line('Inside the fold is a signal slip in the corporal’s hand. “'+guard+', '+(exit==='P'?'grain platform':'north road')+'. Three loads clear.”');
        line(district.every(Boolean)?
          'The driver asks which of the two bicycles is his. “The one without the brakes,” Ada says. “He’ll know.”':
          '“If you see a bicycle under the apple tree,” Ada says, “we’ve a rack for it on the back.”');
      }
      line('The woman at the wheel looks up into the mirror.');
      element(page,'p','fareLead','Two small bells.');
      line('The bus leaves the yard.');
    }
    const controls=element(body,'div','fareEnd');
    if(index)button(controls,'Previous page',()=>leaf(index-1));
    if(filing)button(controls,'Close the roll · Campaign report',closeBook);
    else if(preview)button(controls,'Campaign map',()=>{dialog.close();showAtlas()});
    else button(controls,archived?'Campaign map':'Return to the field',()=>dialog.close());
    dialog.scrollTop=0;heading.focus({preventScroll:true});
  }
  leaf(0);
}
