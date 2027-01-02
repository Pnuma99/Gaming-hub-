// Requires a project-owned STEAM_WEB_API_KEY; never expose or accept it in the browser.
const originAllowed = "https://pnuma99.github.io";
const headers = {"Access-Control-Allow-Origin":originAllowed,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version","Content-Type":"application/json","Cache-Control":"no-store","Vary":"Origin"};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
Deno.serve(async (req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply({error:"Nur POST erlaubt."},405);
 const origin=req.headers.get("origin");if(origin&&origin!==originAllowed)return reply({error:"Nicht erlaubte Herkunft."},403);
 const token=req.headers.get("authorization")||"";
 if(!token.startsWith("Bearer "))return reply({error:"Bitte im Gaming Hub anmelden."},401);
 const base=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),key=Deno.env.get("STEAM_WEB_API_KEY");
 if(!base||!anon||!service)return reply({error:"Serverkonfiguration unvollständig."},503);
 try{
  const verified=await fetch(base+"/auth/v1/user",{headers:{apikey:anon,Authorization:token},signal:AbortSignal.timeout(8000)});
  if(!verified.ok)return reply({error:"Bitte erneut anmelden."},401);
  const user=await verified.json();if(typeof user.id!=="string")return reply({error:"Keine gültige Anmeldung."},401);
  if(!key)return reply({error:"Der Steam-Web-API-Schlüssel ist serverseitig noch nicht eingerichtet. Der Dateiimport ist bereits verfügbar."},503);
  const raw=await req.text();if(raw.length>1024)return reply({error:"Anfrage zu groß."},413);
  let body;try{body=JSON.parse(raw);}catch{return reply({error:"Ungültige Anfrage."},400);}
  const id=body?.steamId;if(typeof id!=="string"||!/^\d{17}$/.test(id))return reply({error:"Ungültige SteamID64."},400);
  const allowed=await fetch(base+"/rest/v1/rpc/gaming_steam_allow",{method:"POST",headers:{apikey:service,Authorization:"Bearer "+service,"Content-Type":"application/json"},body:JSON.stringify({p_user:user.id}),signal:AbortSignal.timeout(8000)});
  if(!allowed.ok)return reply({error:"Dienst vorübergehend nicht verfügbar."},503);
  if(await allowed.json()!==true)return reply({error:"Bitte warte 60 Sekunden bis zum nächsten Abruf."},429);
  const url=new URL("https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/");
  url.searchParams.set("key",key);url.searchParams.set("steamid",id);url.searchParams.set("include_appinfo","true");url.searchParams.set("include_played_free_games","true");
  const res=await fetch(url,{signal:AbortSignal.timeout(12000)});if(!res.ok)return reply({error:"Steam konnte nicht abgefragt werden. Prüfe die Serverkonfiguration."},502);
  const data=await res.json();const games=data?.response?.games;
  if(!Array.isArray(games)){if(data?.response?.game_count===0)return reply({error:"Keine Spiele gefunden. Prüfe die Sichtbarkeit deiner Spieldetails."},422);return reply({error:"Keine sichtbaren Spieldetails. Prüfe deine Steam-Privatsphäre."},422);}
  if(games.length>1500)return reply({error:"Diese Bibliothek enthält über 1.500 Spiele. Bitte in Teilmengen per Datei importieren."},422);
  return reply({games:games.filter((g:any)=>Number.isInteger(g.appid)&&typeof g.name==="string"&&Number.isFinite(g.playtime_forever)).map((g:any)=>({appid:g.appid,name:g.name.slice(0,160),playtime_forever:g.playtime_forever}))});
 }catch{return reply({error:"Steam-Abruf vorübergehend nicht erreichbar."},502);}
});
