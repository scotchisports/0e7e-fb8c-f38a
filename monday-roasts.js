// The Monday card is opt-in. Keep the same jokes through score refreshes and
// rotate the four slots independently, including across visits to older weeks.
function createMondayRoasts({gbp,legShort}){
  const lines={
    headline:[
      'Two experts. One family group chat on mute.',
      'Mum says the clever one’s adopted',
      'The bookie has sent a hamper',
      'A minute’s silence for the deleted messages',
      'Two grown men arguing with a decimal point',
      'Your dad’s asked for a second DNA test',
      'The prosecution would like to play a voice note',
      'The two reasons Mum says she’s got a daughter',
      'Match of the Day for people who shout at receipts',
      'The family tree has requested a trim',
      'Your wives have compared screen time',
      'The dog’s taking himself for a walk',
      'Two arseholes, one very patient sofa',
      'The group chat has recovered some deleted footage',
      'Please stand for the national excuses',
      'The bookie’s kids would like to thank their sponsors'
    ],
    stu:[
      'You support the Raiders, the Bears and Man United. At what point did the dominatrix say, “Jesus, Stu, I do have limits”?',
      'Every time you say “my model”, I picture a wee woman in Glasgow telling her pals she did one catalogue shoot and now this cunt won’t leave her alone.',
      'You’ve put a dark mode on your betting history. Aye, that was the embarrassing bit. The glare.',
      'Your safe word’s “statistically”. No wonder the big bastard keeps going.',
      'You spent all Saturday polishing a website so your brother can watch you get fucked in high definition. Most folk just close the curtains.',
      'I love when you say “we’ve got a problem at quarterback”. You’re in your pants in Britain, Stu. Your problem’s the wee hole the bollock’s coming out of.',
      'You’ve given every pick a confidence rating. Give the next one to the fart you’re about to trust after six pints of lager.',
      'That wee pause before you say “hear me out” is the last chance anybody in the room has to go for a pish.',
      'You’ll watch twenty minutes of film on a tight end. The wife asks you to check a noise downstairs and suddenly you’re a heavy sleeper.',
      'I’ve heard you talk a lass out of her knickers in less time than it takes you to explain why a three-yard pass was actually quite encouraging.',
      'You call it a bad beat. In Glasgow a bad beat at least gets you a couple of days off work and a description of the man who did it.',
      'You’re one “small sample size” away from your ex turning up as an expert witness.',
      'You’ve got a graph for absolutely everything. Show us the one where the interest drains out of a woman’s face when you open the laptop.',
      'See when you shout “use your legs” at the telly? The empty cans beside your chair are a six-yard walk from the bin.',
      'You can explain a nickel defence but you still look at the washing machine like it’s just asked you a fucking riddle.',
      'You’re careful with money in a very Scottish way. Drove to three shops to save 12p on milk, then let a man called Chad decide the rest.',
      'You’ve said “on paper” so often the dog’s started shitting on the laptop.',
      'You say you build this site for fun. Aye, and the bloke in A&E slipped and landed on a perfectly upright bottle of HP Sauce.',
      'You put a little flame beside your hottest picks. My gran used to do the same thing with a match after my granda had a shite.',
      'A wee man in a striped shirt just turned his microphone on and you went quieter than a stag do at passport control.',
      'You keep saying “the numbers don’t lie”. Neither does the wee reflection of your face when the screen goes black between plays.',
      'You can spot a holding penalty from four thousand miles away. You’ve been walking past the same basket on the stairs since Thursday.',
      'The pub quiz asked what the spread was. Before the landlord could say “sandwiches”, you’d stood up and bored a table of strangers rigid.',
      'There’s a wee button on your own website that makes a Scottish man swear at you. Your dad used to do that for the price of a phone call.'
    ],
    bruce:[
      'You click the braai tongs twice before touching the meat. Do you do that in the bedroom as well or does she just hear the clicks and pretend she’s asleep?',
      'Your idea of foreplay is moving her car so the Hilux can get out early. You still give her the little thumbs up through the windscreen.',
      'I watched you send a steak back for being a minute over. Then you sat through four quarters of the Tennessee Titans and thanked the barman.',
      'You carry a knife, a torch, cable ties and a spare fan belt. The one time you actually need protection you just tick “accept all price changes”.',
      'You’re the only man who can say “let me just quickly explain” and give the rest of us time to marinate a whole fucking lamb.',
      'There’s a line of blokes at the braai agreeing with everything you say. Move away from the garlic bread and see how many stay.',
      'You wear those little rugby shorts like you’ve got something to prove. We can see both sides of the argument every time you sit down.',
      'You put your hand over the coals and count to five to check the heat. When did you stop using that same rigorous system for your picks?',
      'You’ve spent half the night screaming “hold the line”. Mate, your belt’s doing absolutely everything it can.',
      'You call everybody “my friend” in that lovely South African way that makes a man check whether he’s parked across your driveway.',
      'You insist on doing the meat yourself. Fair enough. With your search history I’d also be wary of handing the phone to somebody else for the recipe.',
      'You’re so full of shit the bloke who empties the portable toilets at Loftus has just reversed up to your chair.',
      'Your little victory dance looks like a man trying to shake a hot coal out of his shorts without admitting he braais in Crocs.',
      'You say the brandy’s for the flavour. What the fuck did you put the second half of the bottle in for, the acoustics?',
      'The dog understands two phrases. “Come here” means food. “I’ve done the maths” means it’s safe to climb on the good sofa and finish the steak.',
      'You shouted “come on, my boy” so tenderly at the telly your dad put his hand on your shoulder and asked who the lucky fella was.',
      'You’ll squeeze a lemon with one hand, open a beer with your teeth and then ask your wife to type the Wi-Fi password because it’s got a little line in it.',
      'You’ve got a special cooler for the meat and another for the beer. Where do you keep that ice-cold certainty when somebody asks to see the slip?',
      'At your funeral they’ll put a pair of tongs in the coffin. First bloke to turn the chops too early is getting the fright of his fucking life.',
      'You’ve been standing by that fire with your legs apart for two hours. At this point the biltong’s making itself.',
      'You know exactly when to pull out a piece of boerewors. A shame that’s the only time anybody’s ever described your timing as immaculate.',
      'You call it a man cave. Your wife calls it the first time in twelve years she’s finished a cup of tea while it’s hot.',
      'You started a sentence with “as a South African” and three people took their own meat off the fire and left.',
      'The last time you said “trust me” I got a mouthful of brandy, a splash of Coke and a lift home from a man I’d never fucking met.'
    ],
    closer:[
      'Mum’s read the group chat. She wants the family name off the shirts.',
      'The neighbours have stopped banging on the wall. They’ve put two chairs against it and opened a bottle.',
      'Whoever’s making the highlights, leave in the bit where the confident bastard checks whether his mic’s off.',
      'The bookie’s going to name a racehorse after you two. Neither of you will back it. You’ve seen the parents.',
      'Dad’s gone out to the shed. He’s measuring up for a bunk bed. Apparently you’re both coming home.',
      'Your wives have asked for a replay of the eight seconds when neither of you spoke.',
      'That’s enough analysis. One of you go and apologise to the dog for what you called him when he walked past the telly.',
      'Next week the loser has to ring Mum and explain what a tight end is. On speaker.',
      'The pub’s happy to have you back. The two deaf lads who can lip-read have asked for a different table.',
      'We’ll be back after the break. Somebody’s gone to get the receipt for the family brain cell.',
      'Keep the screenshots. In six months you’ll both be telling this story as the other brother.',
      'Your dad just Googled whether you can put grown men up for adoption separately. He reckons you’d shift quicker.',
      'You’ve both got work in the morning. Try to remember that when you’re arguing about a toe at two in the fucking morning.',
      'That’s all from the studio. Over to the kitchen, where two women have just discovered they married the same prick.',
      'The dog’s asleep, the kids are asleep and two grown men are watching a slow-motion close-up of another man’s arse to see where his knee was.',
      'For anyone watching on catch-up, the little red button skips straight to the bit where they blame the ref.'
    ]
  };
  function material(an,who){
    const p=an[who], out={};
    const lost=p.legs.filter(x=>x.settled==='lose');
    const half=lost.find(x=>['total','spread'].includes(x.leg.type) && !x.leg.props?.length && x.cushion===-.5 && x.game?.state==='post');
    const lead=lost.find(x=>x.maxLead>=17);
    const under=lost.find(x=>x.leg.type==='total' && x.leg.side==='under' && !x.leg.props?.length);
    const favourite=lost.find(x=>x.leg.odds>1 && x.leg.odds<1.35);
    const caught=lost.find(x=>x.leg.type==='prop' && x.leg.props?.length===1 && x.leg.props[0].stat==='receptions');
    const big=p.legs.find(x=>x.settled==='win' && x.leg.odds>=2.5);
    if(half)out.half=`“${legShort(half.leg)}” missed by half a point. You spent an hour zooming in on it like a bloke trying to get a decent dick pic in a cold bathroom.`;
    if(lead)out.lead=`A ${lead.maxLead}-point lead and “${legShort(lead.leg)}” still lost. That’s the longest anyone’s ever managed to keep you excited without taking their clothes off.`;
    if(under)out.under=`“${legShort(under.leg)}” lost. Your neighbours heard you screaming “STOP SCORING” through the wall. First time they’ve suspected you of having company.`;
    if(favourite)out.safe=`You got fucked by “${legShort(favourite.leg)}” at ${favourite.leg.odds.toFixed(2)}. You threw that in to sweeten the pot and somehow stirred it with the bog brush.`;
    if(caught)out.hands=`“${legShort(caught.leg)}” lost. Imagine meeting ${caught.leg.props[0].player} and having to explain why you know exactly how many balls he handled on Sunday.`;
    if(big)out.big=`“${legShort(big.leg)}” came in at ${big.leg.odds.toFixed(2)}. You’ve screenshotted it so many times your phone’s made a little holiday film and put it to music.`;
    if(p.won>=3 && p.lost===1 && !p.open)out.one=`${p.won} right and one wrong. I’d ask which one, but you’ve already got a photo of the bastard up on the dartboard.`;
    if(p.won && p.won===p.legs.length)out.perfect=`All ${p.won} right. Somebody fetch the butter. He’ll never get his head back through the front door.`;
    if(p.lost>=3 && !p.won && !p.open)out.none=`${p.lost} losses and no wins. I’ve seen a drunk man get more right trying to unlock his phone with his nose.`;
    if(p.legs.length && !p.open && !p.unloggedWeeks.length && p.staked>0){
      const net=p.returned-p.staked;
      if(net<-.005)out.net=`Down ${gbp(-net)}. Just tell the bank the truth. A man with access to all your passwords had a wank, a beer and an idea.`;
      if(net>.005)out.net=`Up ${gbp(net)}. The money’s lovely, but what’s it worth to your brother to get you to shut the fuck up about it?`;
    }
    if(an.weeks.length!==1)return out;
    const wk=an.weeks[0], tickets=wk.players[who].betItems;
    const rival=wk.players[who==='stu'?'bruce':'stu'].legItems;
    const beaten=lost.find(x=>x.leg.type==='total' && !x.leg.props?.length && rival.some(y=>
      y.settled==='win' && y.leg.gameKey===x.leg.gameKey && y.leg.type==='total' && !y.leg.props?.length &&
      y.leg.line===x.leg.line && y.leg.side!==x.leg.side));
    if(beaten)out.derby=`Your brother won the other side of “${legShort(beaten.leg)}”. He’s asking for your bank details so he can send you a penny with “as discussed” as the reference.`;
    const doubles=tickets.filter(t=>t.bet.folds===14 && t.totalLines===1);
    if(doubles.length===2){
      const shared=p.legs.find(x=>doubles.every(t=>t.bet.only?.includes(x.leg.idx)));
      if(shared)out.shared=`“${legShort(shared.leg)}” on both 14-folds. Two parachutes, and you’ve tied both ripcords to the same bloke’s fucking wrist.`;
      out.two='Two 14-folds. You did one, looked at the odds of it happening and thought, “Fuck me, I’d better have a spare.”';
    }
    const run=p.legs.find(x=>x.leg.type==='prop' && x.leg.props?.some(y=>y.player==='Sam Darnold' && y.stat==='rushingYards' && y.line===20 && y.op==='>='));
    if(run)out.run='You wanted Sam Darnold to run twenty yards. Five enormous men get paid to make sure he doesn’t have to. You’ve essentially bet against his entire fucking security detail.';
    const multis=tickets.filter(t=>t.totalLines>1 && t.bet.stake_per_line===.1);
    if(multis.length){
      const n=multis.reduce((sum,t)=>sum+t.totalLines,0).toLocaleString('en-GB');
      const cost=gbp(multis.reduce((sum,t)=>sum+t.staked,0));
      out.pence=`“It’s only ten pence.” Lovely, Boet. And if you say that ${n} times very quietly, she might not hear the bit where it comes to ${cost}.`;
      out.change=`${n} lines at ten pence each. That’s the first time I’ve seen somebody put ${cost} through a fruit machine using a fucking spreadsheet.`;
    }
    if(tickets.some(t=>t.bet.folds===15 && t.totalLines===1)){
      out.fifteen='Fifteen legs. If you told a Springbok he had to get fifteen things right in a row, he’d kick it into touch and make it somebody else’s problem.';
    }
    return out;
  }

  const storageKey='st.monday-roasts.1';
  let history={},unsaved=false,changed=false;
  function readHistory(){
    if(unsaved)return;
    try{
      const saved=JSON.parse(localStorage.getItem(storageKey));
      if(saved && typeof saved==='object')history=saved;
    }catch{}
  }
  const current={};
  function pick(slot,extra,scope,shuffle){
    const pool={...lines[slot],...extra};
    const ids=Object.keys(pool);
    const last=current[slot];
    if(!shuffle && last?.scope===scope && pool[last.id])return pool[last.id];
    const used=Array.isArray(history[slot])?history[slot]:[];
    const fresh=ids.filter(id=>!used.includes(id));
    const specific=fresh.filter(id=>Object.hasOwn(extra,id));
    const choices=specific.length?specific:fresh;
    const id=choices.length?choices[Math.floor(Math.random()*choices.length)]:used.find(id=>ids.includes(id));
    changed=true;
    history[slot]=[...used.filter(x=>x!==id),id];
    current[slot]={scope,id};
    return pool[id];
  }
  return function draw(an,shuffle=false){
    const scope=an.weeks.map(w=>w.id).join(',');
    readHistory();
    changed=false;
    const card={};
    for(const key of Object.keys(lines)){
      card[key]=pick(key,an[key]?.legs?material(an,key):{},scope,shuffle);
    }
    if(changed){
      try{localStorage.setItem(storageKey,JSON.stringify(history));unsaved=false}
      catch{unsaved=true}
    }
    return card;
  };
}
