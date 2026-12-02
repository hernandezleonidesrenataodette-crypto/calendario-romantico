const SUPABASE_URL = "https://mfmmeoficnklbozlopyq.supabase.co";
const SUPABASE_KEY = "sb_publishable_EpQ7jywjnQlIUtGvPvtxNw_e8tSf77m";
const ADMIN_UID = "f2caad89-0a5e-473b-819c-3fd4d2829147";

const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = id => document.getElementById(id);

const calendar = $("calendar"), modal = $("modal"), closeModal = $("closeModal");
const adminAccessButton = $("adminAccessButton"), loginPanel = $("loginPanel");
const loginForm = $("loginForm"), loginStatus = $("loginStatus");
const adminPanel = $("adminPanel"), adminLogoutButton = $("adminLogoutButton");
const giftTitle = $("giftTitle"), giftMessage = $("giftMessage");
const giftFile = $("giftFile"), musicFile = $("musicFile");
const musicStart = $("musicStart"), musicEnd = $("musicEnd");
const preview = $("preview"), modalDay = $("modalDay");
const saveGift = $("saveGift"), saveStatus = $("saveStatus");
const viewerGift = $("viewerGift"), viewTitle = $("viewTitle"), viewMessage = $("viewMessage");
const musicPlayer = $("musicPlayer"), musicAudio = $("musicAudio"), adminEditor = $("adminEditor");

let gifts = {}, isAdmin = false, currentDay = null, currentFileURL = null;
let musicStopAt = null, musicStartAt = 0;
let songUrlCache = {};
let coverDesign = {background:"#fff0f3",objects:[]};
let dayDesign = {background:"#fffaf9",objects:[]};
let selectedObjectId = null;
let activeDesignKind = "day";
let dragState = null;

function localDateString(){
  const parts = new Intl.DateTimeFormat("en-CA",{timeZone:"America/Mexico_City",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const v = Object.fromEntries(parts.map(p=>[p.type,p.value]));
  return `${v.year}-${v.month}-${v.day}`;
}

function parseTime(value){
  const s=String(value||"").trim();
  if(!s)return null;
  if(!/^\d{1,3}:[0-5]\d$/.test(s))return NaN;
  const [m,sec]=s.split(":").map(Number);
  return m*60+sec;
}

function formatTime(total){
  const n=Math.max(0,Number(total)||0);
  return `${String(Math.floor(n/60)).padStart(2,"0")}:${String(Math.floor(n%60)).padStart(2,"0")}`;
}

function showStatus(message){$("calendarStatus").textContent=message}
function safeName(name){return name.replace(/[^a-zA-Z0-9._-]/g,"_")}

adminAccessButton.addEventListener("click",()=>{
  loginPanel.hidden=!loginPanel.hidden;
  if(!loginPanel.hidden){
    loginStatus.textContent="";
    $("adminEmail").focus();
  }
});

loginForm.addEventListener("submit",async event=>{
  event.preventDefault();
  loginStatus.textContent="Iniciando sesión... ♡";

  try{
    const {data,error}=await db.auth.signInWithPassword({
      email:$("adminEmail").value.trim(),
      password:$("adminPassword").value
    });

    if(error)throw error;

    if(data.user.id!==ADMIN_UID){
      await db.auth.signOut();
      throw new Error("Esta cuenta no tiene permisos de administración.");
    }

    loginForm.reset();
    loginStatus.textContent="";
    await loadGifts();
  }catch(error){
    loginStatus.textContent=error.message||"No se pudo iniciar sesión.";
  }
});

adminLogoutButton.addEventListener("click",async()=>{
  const {error}=await db.auth.signOut();

  if(error){
    showStatus("No se pudo cerrar sesión: "+error.message);
    return;
  }

  isAdmin=false;
  loginPanel.hidden=true;
  closeGift();
  await loadGifts();
});

async function loadGifts(){
  showStatus("Cargando nuestras sorpresas... ♡");

  try{
    const {data:sessionData,error:sessionError}=await db.auth.getSession();
    if(sessionError)throw sessionError;

    isAdmin=!!sessionData.session&&sessionData.session.user.id===ADMIN_UID;
    updateAdminView();

    const {data,error}=await db.from("sorpresas").select("*").order("dia");
    if(error)throw error;

    gifts={};
    (data||[]).forEach(g=>gifts[g.dia]=g);

    createCalendar();
    showStatus("");
    preloadSongs();
    await loadDesign(0,"cover");

  }catch(error){
    console.error(error);
    showStatus("Error al cargar las sorpresas: "+error.message);
    calendar.innerHTML="";
  }
}

function updateAdminView(){
  adminPanel.hidden=!isAdmin;
  adminAccessButton.hidden=isAdmin;
  loginPanel.hidden=true;
  $("coverStage").classList.toggle("editing",isAdmin);
}

function createCalendar(){
  calendar.innerHTML="";
  const today=localDateString();

  for(let day=1;day<=24;day++){
    const button=document.createElement("button");
    button.className="day";
    button.type="button";
    button.innerHTML=`<span>${day}</span><span class="tiny-heart">♡</span>`;

    const gift=gifts[day];
    const unlocked=!!(gift&&gift.fecha_desbloqueo&&gift.fecha_desbloqueo<=today);

    if(isAdmin||(gift&&unlocked)){
      button.classList.add("has-gift");
      button.addEventListener("click",()=>openGift(day));
    }else{
      button.disabled=true;
      button.title="Esta sorpresa todavía no está disponible";
    }

    calendar.appendChild(button);
  }
}

async function preloadSongs(){
  songUrlCache={};

  const allowed=Object.values(gifts).filter(g=>
    g.musica_url&&(isAdmin||g.fecha_desbloqueo<=localDateString())
  );

  await Promise.all(allowed.map(async gift=>{
    try{
      const {data,error}=await db.storage.from("sorpresas").createSignedUrl(gift.musica_url,3600);
      if(!error&&data?.signedUrl)songUrlCache[gift.dia]=data.signedUrl;
    }catch(e){
      console.warn("No se pudo precargar canción",gift.dia,e);
    }
  }));
}

async function openGift(day){
  const gift=gifts[day]||{};
  if(!isAdmin&&!gift.fecha_desbloqueo)return;

  currentDay=day;
  modalDay.textContent=`Día ${day}`;
  saveStatus.textContent="";

  viewerGift.hidden=isAdmin;
  adminEditor.hidden=!isAdmin;

  giftTitle.value=gift.titulo||"";
  giftMessage.value=gift.mensaje||"";
  giftFile.value="";
  musicFile.value="";

  musicStart.value=formatTime(gift.musica_inicio??0);
  musicEnd.value=gift.musica_fin==null?"":formatTime(gift.musica_fin);

  stopAndClearMusic();

  if(currentFileURL){
    URL.revokeObjectURL(currentFileURL);
    currentFileURL=null;
  }

  preview.innerHTML="<span>♡ Tu sorpresa aparecerá aquí ♡</span>";

  if(!isAdmin){
    viewTitle.textContent=gift.titulo||"";
    viewMessage.textContent=gift.mensaje||"";
  }

  modal.classList.add("show");
  modal.setAttribute("aria-hidden","false");

  // Intentar iniciar la canción inmediatamente al hacer clic en el día.
  const songTask=gift.musica_url?loadSong(gift,true):Promise.resolve();

  const mediaPath=gift.imagen_url||gift.video_url||gift.audio_url;
  if(mediaPath)await showStoredMedia(mediaPath,gift);

  await songTask;
  await loadDesign(day,"day");
}

async function loadSong(gift,autoPlay=false){
  let url=songUrlCache[gift.dia];

  if(!url){
    const {data,error}=await db.storage.from("sorpresas").createSignedUrl(gift.musica_url,3600);

    if(error||!data?.signedUrl){
      console.error(error);
      saveStatus.textContent="No se pudo cargar la canción.";
      return;
    }

    url=data.signedUrl;
    songUrlCache[gift.dia]=url;
  }

  musicStartAt=Math.max(0,Number(gift.musica_inicio)||0);
  musicStopAt=gift.musica_fin==null?null:Number(gift.musica_fin);

  musicAudio.src=url;
  musicAudio.load();
  musicPlayer.hidden=false;

  if(autoPlay){
    const playPromise=musicAudio.play();

    if(playPromise&&typeof playPromise.catch==="function"){
      playPromise.catch(()=>{
        saveStatus.textContent="Toca reproducir en el control de audio si tu navegador bloqueó el inicio automático ♡";
      });
    }
  }
}

function stopAndClearMusic(){
  musicAudio.pause();
  musicAudio.removeAttribute("src");
  musicAudio.load();
  musicPlayer.hidden=true;
  musicStopAt=null;
  musicStartAt=0;
}

musicAudio.addEventListener("loadedmetadata",()=>{
  if(musicStartAt>0&&Number.isFinite(musicAudio.duration)){
    musicAudio.currentTime=Math.min(musicStartAt,Math.max(0,musicAudio.duration-.1));
  }
});

musicAudio.addEventListener("play",()=>{
  if(musicAudio.currentTime<musicStartAt||
    (musicStopAt!==null&&musicAudio.currentTime>=musicStopAt)){
    musicAudio.currentTime=musicStartAt;
  }
});

musicAudio.addEventListener("timeupdate",()=>{
  if(musicStopAt!==null&&musicAudio.currentTime>=musicStopAt){
    musicAudio.pause();
    musicAudio.currentTime=musicStartAt;
  }
});

async function showStoredMedia(path,gift){
  preview.innerHTML="<span>Cargando recuerdo... ♡</span>";

  const {data,error}=await db.storage.from("sorpresas").createSignedUrl(path,3600);

  if(error||!data?.signedUrl){
    preview.textContent="No se pudo cargar el archivo.";
    console.error(error);
    return;
  }

  showMedia(data.signedUrl,gift.video_url?"video":gift.audio_url?"audio":"image");
}

function showMedia(url,type){
  preview.innerHTML="";
  let el;

  if(type==="image")el=document.createElement("img");
  else if(type==="video"){
    el=document.createElement("video");
    el.controls=true;
  }
  else if(type==="audio"){
    el=document.createElement("audio");
    el.controls=true;
  }
  else{
    preview.textContent="Archivo no compatible.";
    return;
  }

  el.src=url;
  preview.appendChild(el);
}

giftFile.addEventListener("change",()=>{
  const file=giftFile.files[0];
  if(!file)return;

  if(currentFileURL)URL.revokeObjectURL(currentFileURL);

  currentFileURL=URL.createObjectURL(file);

  showMedia(
    currentFileURL,
    file.type.startsWith("video/")?"video":
    file.type.startsWith("audio/")?"audio":"image"
  );
});

saveGift.addEventListener("click",async()=>{
  if(!isAdmin||!currentDay)return;

  const start=parseTime(musicStart.value);
  const end=parseTime(musicEnd.value);

  if(Number.isNaN(start)||Number.isNaN(end)){
    saveStatus.textContent="Escribe los tiempos como mm:ss. Ejemplo: 01:15.";
    return;
  }

  if(end!==null&&end<=start){
    saveStatus.textContent="El final debe ser mayor que el inicio de la canción.";
    return;
  }

  saveGift.disabled=true;
  saveStatus.textContent="Guardando tu sorpresa... ♡";

  try{
    const prev=gifts[currentDay]||{};

    const updated={
      dia:currentDay,
      titulo:giftTitle.value,
      mensaje:giftMessage.value,
      imagen_url:prev.imagen_url||null,
      video_url:prev.video_url||null,
      audio_url:prev.audio_url||null,
      musica_url:prev.musica_url||null,
      musica_inicio:start??0,
      musica_fin:end
    };

    const file=giftFile.files[0];

    if(file){
      if(!file.type.startsWith("image/")&&
        !file.type.startsWith("video/")&&
        !file.type.startsWith("audio/")){
        throw new Error("El archivo del recuerdo no es compatible.");
      }

      const path=`${currentDay}/${Date.now()}-${safeName(file.name)}`;

      const {error}=await db.storage.from("sorpresas").upload(path,file);
      if(error)throw new Error("Error al subir el recuerdo: "+error.message);

      updated.imagen_url=updated.video_url=updated.audio_url=null;

      if(file.type.startsWith("image/"))updated.imagen_url=path;
      else if(file.type.startsWith("video/"))updated.video_url=path;
      else updated.audio_url=path;
    }

    const song=musicFile.files[0];

    if(song){
      if(!song.type.startsWith("audio/")){
        throw new Error("El archivo de música debe ser un audio.");
      }

      const path=`${currentDay}/music-${Date.now()}-${safeName(song.name)}`;

      const {error}=await db.storage.from("sorpresas").upload(path,song);
      if(error)throw new Error("Error al subir la canción: "+error.message);

      updated.musica_url=path;
    }

    if(!updated.musica_url){
      updated.musica_inicio=0;
      updated.musica_fin=null;
    }

    const {data,error}=await db.from("sorpresas").update({
      titulo:updated.titulo,
      mensaje:updated.mensaje,
      imagen_url:updated.imagen_url,
      video_url:updated.video_url,
      audio_url:updated.audio_url,
      musica_url:updated.musica_url,
      musica_inicio:updated.musica_inicio,
      musica_fin:updated.musica_fin
    }).eq("dia",currentDay).select().single();

    if(error)throw new Error("No se pudo guardar: "+error.message);

    gifts[currentDay]=data;
    createCalendar();
    saveStatus.textContent="¡Tu sorpresa quedó guardada! ♡";

    songUrlCache[currentDay]=null;

    if(data.musica_url)await loadSong(data,false);
    else stopAndClearMusic();

    preloadSongs();

  }catch(error){
    console.error(error);
    saveStatus.textContent=error.message||"Ocurrió un error al guardar.";
  }finally{
    saveGift.disabled=false;
  }
});

function closeGift(){
  modal.classList.remove("show");
  modal.setAttribute("aria-hidden","true");
  stopAndClearMusic();

  if(currentFileURL){
    URL.revokeObjectURL(currentFileURL);
    currentFileURL=null;
  }
}

closeModal.addEventListener("click",closeGift);

modal.addEventListener("click",e=>{
  if(e.target===modal)closeGift();
});

document.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&modal.classList.contains("show"))closeGift();
});

/* =============== EDITOR VISUAL =============== */

const coverStage=$("coverStage");
const dayStage=$("dayDesignStage");

function activeDesign(){
  return activeDesignKind==="cover"?coverDesign:dayDesign;
}

function activeStage(){
  return activeDesignKind==="cover"?coverStage:dayStage;
}

function newId(){
  return "obj-"+Date.now()+"-"+Math.random().toString(36).slice(2,8);
}

async function loadDesign(day,kind){
  if(kind==="cover"){
    coverDesign={background:"#fff0f3",objects:[]};
  }else{
    dayDesign={background:"#fffaf9",objects:[]};
  }

  const {data,error}=await db.from("disenos_calendario")
    .select("elementos")
    .eq("dia",day)
    .maybeSingle();

  if(error){
    console.warn("No se pudo leer el diseño",error);
    return;
  }

  const raw=data?.elementos||{};

  const design={
    background:raw.background||(kind==="cover"?"#fff0f3":"#fffaf9"),
    objects:Array.isArray(raw.objects)?raw.objects:[]
  };

  if(kind==="cover")coverDesign=design;
  else dayDesign=design;

  await refreshDesignUrls(kind);
  renderDesign(kind);
}

function renderDesign(kind){
  const stage=kind==="cover"?coverStage:dayStage;
  const design=kind==="cover"?coverDesign:dayDesign;

  stage.querySelectorAll(".design-object").forEach(el=>el.remove());
  stage.style.background=design.background||"transparent";

  design.objects.forEach(obj=>{
    const el=document.createElement("div");
    el.className="design-object";
    el.dataset.id=obj.id;

    el.style.left=(obj.x??10)+"%";
    el.style.top=(obj.y??10)+"%";
    el.style.width=(obj.w??25)+"%";
    el.style.height=(obj.h??18)+"%";
    el.style.transform=`rotate(${obj.rotation||0}deg)`;
    el.style.zIndex=obj.z||1;

    if(obj.type==="image"){
      const img=document.createElement("img");
      img.alt="Foto decorativa";
      img.draggable=false;
      if(obj.url)img.src=obj.url;
      el.appendChild(img);

    }else if(obj.type==="sticker"){
      const span=document.createElement("span");
      span.className="sticker";
      span.textContent=obj.text||"♡";
      el.appendChild(span);

    }else{
      const span=document.createElement("span");
      span.className="object-text";
      span.textContent=obj.text||"Escribe aquí";
      span.style.color=obj.color||"#bd687e";
      span.style.fontSize=(obj.fontSize||28)+"px";
      span.style.fontFamily=obj.fontFamily||"Playfair Display, serif";
      el.appendChild(span);
    }

    if(isAdmin&&(
      (kind==="cover"&&activeDesignKind==="cover")||
      (kind==="day"&&activeDesignKind==="day")
    )){
      el.addEventListener("pointerdown",e=>startDrag(e,obj,kind));

      el.addEventListener("click",e=>{
        e.stopPropagation();
        selectObject(obj.id,kind);
      });

      if(selectedObjectId===obj.id){
        el.classList.add("selected");

        const handle=document.createElement("span");
        handle.className="resize-handle";
        handle.addEventListener("pointerdown",e=>startResize(e,obj,kind));
        el.appendChild(handle);
      }
    }

    stage.appendChild(el);
  });

  if(kind==="day"&&$("objectControls")){
    $("objectControls").hidden=!isAdmin||!selectedObjectId;
  }
}

function selectObject(id,kind){
  activeDesignKind=kind;
  selectedObjectId=id;

  const obj=activeDesign().objects.find(o=>o.id===id);

  $("objectControls").hidden=!isAdmin||!obj;

  if(obj){
    $("objectColor").value=obj.color||"#bd687e";
    $("objectSize").value=obj.fontSize||28;
    $("objectRotation").value=obj.rotation||0;
  }

  renderDesign(kind);
}

function startDrag(event,obj,kind){
  if(!isAdmin)return;
  if(event.target.classList.contains("resize-handle"))return;

  event.preventDefault();
  event.stopPropagation();

  selectObject(obj.id,kind);

  const stage=activeStage();
  const rect=stage.getBoundingClientRect();

  dragState={
    mode:"move",
    id:obj.id,
    kind,
    startX:event.clientX,
    startY:event.clientY,
    startLeft:obj.x??10,
    startTop:obj.y??10,
    rect
  };

  window.addEventListener("pointermove",onPointerMove);
  window.addEventListener("pointerup",endPointer,{once:true});
}

function startResize(event,obj,kind){
  if(!isAdmin)return;

  event.preventDefault();
  event.stopPropagation();

  const rect=activeStage().getBoundingClientRect();

  dragState={
    mode:"resize",
    id:obj.id,
    kind,
    startX:event.clientX,
    startY:event.clientY,
    startW:obj.w??25,
    startH:obj.h??18,
    rect
  };

  window.addEventListener("pointermove",onPointerMove);
  window.addEventListener("pointerup",endPointer,{once:true});
}

function onPointerMove(event){
  if(!dragState)return;

  const design=dragState.kind==="cover"?coverDesign:dayDesign;
  const obj=design.objects.find(o=>o.id===dragState.id);
  if(!obj)return;

  const dx=(event.clientX-dragState.startX)/dragState.rect.width*100;
  const dy=(event.clientY-dragState.startY)/dragState.rect.height*100;

  if(dragState.mode==="move"){
    obj.x=Math.max(0,Math.min(95,dragState.startLeft+dx));
    obj.y=Math.max(0,Math.min(95,dragState.startTop+dy));
  }else{
    obj.w=Math.max(8,Math.min(95,dragState.startW+dx));
    obj.h=Math.max(6,Math.min(90,dragState.startH+dy));
  }

  renderDesign(dragState.kind);
}

function endPointer(){
  dragState=null;
  window.removeEventListener("pointermove",onPointerMove);
}

function addText(kind){
  const text=prompt("¿Qué frase quieres agregar?");
  if(!text)return;

  const design=kind==="cover"?coverDesign:dayDesign;

  const obj={
    id:newId(),
    type:"text",
    text,
    x:12,
    y:18,
    w:42,
    h:18,
    color:"#bd687e",
    fontSize:28,
    rotation:0,
    z:design.objects.length+1
  };

  design.objects.push(obj);
  activeDesignKind=kind;
  selectedObjectId=obj.id;
  renderDesign(kind);
}

function addSticker(kind){
  const text=prompt("Escribe un sticker o emoji: ♡ ✨ 🌷 🦋 💌","♡");
  if(!text)return;

  const design=kind==="cover"?coverDesign:dayDesign;

  const obj={
    id:newId(),
    type:"sticker",
    text,
    x:65,
    y:18,
    w:18,
    h:18,
    rotation:0,
    z:design.objects.length+1
  };

  design.objects.push(obj);
  activeDesignKind=kind;
  selectedObjectId=obj.id;
  renderDesign(kind);
}

async function addImages(files,kind){
  if(!files?.length)return;

  const design=kind==="cover"?coverDesign:dayDesign;
  const day=kind==="cover"?0:currentDay;

  if(!isAdmin||(kind!=="cover"&&!day))return;

  const status=$(kind==="cover"?"coverStatus":"dayDesignStatus");
  status.textContent="Subiendo tus fotos... ♡";

  try{
    for(const file of Array.from(files)){
      if(!file.type.startsWith("image/"))continue;

      const path=`${day}/${Date.now()}-${safeName(file.name)}`;

      const {error:uploadError}=await db.storage.from("disenos").upload(path,file);
      if(uploadError)throw uploadError;

      const {data,error}=await db.storage.from("disenos").createSignedUrl(path,3600);
      if(error)throw error;

      design.objects.push({
        id:newId(),
        type:"image",
        path,
        url:data.signedUrl,
        x:8+(design.objects.length%3)*8,
        y:10+(design.objects.length%4)*7,
        w:36,
        h:30,
        rotation:(design.objects.length%2?3:-2),
        z:design.objects.length+1
      });
    }

    activeDesignKind=kind;
    selectedObjectId=null;
    renderDesign(kind);
    status.textContent="Fotos añadidas. Recuerda guardar el diseño ♡";

  }catch(error){
    console.error(error);
    status.textContent="No se pudieron subir las fotos: "+error.message;
  }
}

async function saveDesign(kind){
  if(!isAdmin)return;

  const design=kind==="cover"?coverDesign:dayDesign;
  const day=kind==="cover"?0:currentDay;
  const status=$(kind==="cover"?"coverStatus":"dayDesignStatus");

  if(day===null||day===undefined){
    status.textContent="Abre primero un día del calendario.";
    return;
  }

  status.textContent="Guardando diseño... ♡";

  try{
    const clean={
      background:design.background||"#fffaf9",
      objects:design.objects.map(({url,...obj})=>obj)
    };

    const {error}=await db.from("disenos_calendario").upsert({
      dia:day,
      elementos:clean,
      actualizado_en:new Date().toISOString()
    },{onConflict:"dia"});

    if(error)throw error;

    status.textContent="¡Diseño guardado correctamente! ♡";

  }catch(error){
    console.error(error);
    status.textContent="No se pudo guardar el diseño: "+error.message;
  }
}

async function refreshDesignUrls(kind){
  const design=kind==="cover"?coverDesign:dayDesign;

  for(const obj of design.objects){
    if(obj.type==="image"&&obj.path){
      const {data,error}=await db.storage.from("disenos").createSignedUrl(obj.path,3600);
      if(!error&&data?.signedUrl)obj.url=data.signedUrl;
    }
  }

  renderDesign(kind);
}

/* Botones de edición de portada */

$("coverAddText").addEventListener("click",()=>addText("cover"));
$("coverAddSticker").addEventListener("click",()=>addSticker("cover"));

$("coverImages").addEventListener("change",e=>{
  addImages(e.target.files,"cover");
  e.target.value="";
});

$("saveCoverDesign").addEventListener("click",()=>saveDesign("cover"));

$("coverBg").addEventListener("input",e=>{
  coverDesign.background=e.target.value;
  renderDesign("cover");
});

/* Botones de edición de cada día */

$("dayAddText").addEventListener("click",()=>addText("day"));
$("dayAddSticker").addEventListener("click",()=>addSticker("day"));

$("dayImages").addEventListener("change",e=>{
  addImages(e.target.files,"day");
  e.target.value="";
});

$("saveDayDesign").addEventListener("click",()=>saveDesign("day"));

$("dayBg").addEventListener("input",e=>{
  dayDesign.background=e.target.value;
  renderDesign("day");
});

/* Controles del elemento seleccionado */

$("objectColor").addEventListener("input",e=>{
  const obj=dayDesign.objects.find(o=>o.id===selectedObjectId);
  if(obj){
    obj.color=e.target.value;
    renderDesign("day");
  }
});

$("objectSize").addEventListener("input",e=>{
  const obj=dayDesign.objects.find(o=>o.id===selectedObjectId);
  if(obj){
    obj.fontSize=Number(e.target.value);
    renderDesign("day");
  }
});

$("objectRotation").addEventListener("input",e=>{
  const obj=dayDesign.objects.find(o=>o.id===selectedObjectId);
  if(obj){
    obj.rotation=Number(e.target.value);
    renderDesign("day");
  }
});

$("deleteObject").addEventListener("click",()=>{
  dayDesign.objects=dayDesign.objects.filter(o=>o.id!==selectedObjectId);
  selectedObjectId=null;
  renderDesign("day");
  $("objectControls").hidden=true;
});

coverStage.addEventListener("click",e=>{
  if(e.target===coverStage){
    selectedObjectId=null;
    renderDesign("cover");
  }
});

dayStage.addEventListener("click",e=>{
  if(e.target===dayStage){
    selectedObjectId=null;
    renderDesign("day");
  }
});

/* Personalización de colores */

const colorSettings=[
  ["bgColor","--bg"],
  ["cardColor","--card"],
  ["accentColor","--accent"],
  ["textColor","--text"]
];

colorSettings.forEach(([id,variable])=>{
  const input=$(id);
  if(!input)return;

  const saved=localStorage.getItem(variable);

  if(saved){
    input.value=saved;
    document.documentElement.style.setProperty(variable,saved);
  }

  input.addEventListener("input",()=>{
    document.documentElement.style.setProperty(variable,input.value);
    localStorage.setItem(variable,input.value);
  });
});

loadGifts();
