(function(){
  const $=id=>document.getElementById(id);
  const m=location.pathname.match(/\/s\/([\w-]{12})\/?$/)||location.search.match(/[?&]id=([\w-]{12})/);
  const id=m&&m[1];
  const show=(el)=>{['loading','gone','ready'].forEach(n=>$(n).hidden=n!==el)};

  function gone(title,text){$('goneTitle').textContent=title;$('goneText').textContent=text;show('gone')}
  if(!id){gone('Hmm, we can’t find these.','This link looks incomplete. Try scanning the code at the booth again.');return}

  // On phones, hand the file to the share sheet so it can go straight to Photos.
  // Everywhere else (and if sharing fails) it's a normal download.
  const phone=matchMedia('(pointer:coarse)').matches;
  function wire(a,name,type){
    a.onclick=async e=>{
      if(!phone||!navigator.canShare)return;
      e.preventDefault();
      try{
        const r=await fetch(a.dataset.src),f=new File([await r.blob()],name,{type});
        if(navigator.canShare({files:[f]})){await navigator.share({files:[f]});return}
      }catch(err){if(err&&err.name==='AbortError')return}
      location.href=a.dataset.dl;
    };
  }

  fetch('/api/photos?id='+id).then(async r=>{
    if(r.status===410)return gone('These photos have expired.','Photos stay online for 7 days, and that time is up. Come say hi again and take some new ones!');
    if(!r.ok)return gone('Hmm, we can’t find these.','The link might be mistyped, or the photos have been taken down. Ask the staff at the booth and we’ll sort you out.');
    const d=await r.json();
    $('stripImg').src=d.strip;$('gifImg').src=d.gif;
    [['stripDl',d.strip,'ryolli-photo-strip.jpg','image/jpeg'],['gifDl',d.gif,'ryolli-photos.gif','image/gif']].forEach(([el,src,name,type])=>{
      const a=$(el);a.dataset.src=src;a.dataset.dl=src+'&dl=1';a.href=src+'&dl=1';a.setAttribute('download',name);wire(a,name,type)});
    const left=Math.max(1,Math.ceil((d.expires-Date.now())/864e5));
    $('foot').textContent='These stay online for '+left+(left===1?' more day':' more days')+', so save them before then.';
    show('ready');
  }).catch(()=>gone('No connection?','We couldn’t reach the photos. Check your signal and refresh the page.'));
})();
