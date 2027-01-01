// DEV2 source parameters are imported from ERD_ENVIRONMENT_MASTER and the exact
// pinned walk prototype; the new renderer does not replace the saved environment.
const finite=Number.isFinite, clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mod=(a,n)=>((a%n)+n)%n;
const smooth=(x,a,b)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)};
const need=(ok,msg)=>{if(!ok)throw Error('DEV2 environment: '+msg)};
export function createDev2Environment(master,profile,overrides={}){
 need(master?.id===profile?.sourceEnvironmentId&&master.status==='test-prototype','unregistered environment');
 need(Array.isArray(master.animationBindings)&&master.animationBindings.length&&master.seasons&&master.weathers&&master.backgrounds,'incomplete source master');
 need(new Set(master.animationBindings.map(b=>b.id)).size===master.animationBindings.length,'duplicate animation binding ID');
 need(new Set(master.animationBindings.map(b=>b.trigger)).size===master.animationBindings.length,'duplicate animation trigger');
 const c=profile.calendar;
 const sky=profile.sky;
 need(sky&&typeof sky==='object'&&c&&typeof c==='object','missing environment configuration');
 need(['solarDaylightStart','solarDaylightEnd','solarTwilightStart','solarTwilightEnd','safeWeatherLight','fogNear','fogFar'].every(k=>finite(sky[k]))&&sky.solarDaylightStart<sky.solarDaylightEnd&&sky.solarTwilightStart<sky.solarTwilightEnd&&sky.fogNear>0&&sky.fogFar>sky.fogNear,'invalid sky profile');
 need(Number.isSafeInteger(sky.cloudCount)&&sky.cloudCount>0&&sky.cloudCount<=64&&finite(sky.cloudRotationPerSecond)&&sky.cloudRotationPerSecond>=0&&sky.cloudRotationPerSecond<0.01,'cloud instance budget or drift invalid');
 need(c.daysPerYear===360&&c.daysPerWeek===6&&c.hoursPerDay===24&&c.stepMinutes===5&&finite(c.minutesPerSecond)&&c.minutesPerSecond>0,'calendar policy mismatch');
 const known=(kind,value)=>typeof value==='string'&&Object.prototype.hasOwnProperty.call(master[kind],value);
 function validate(s){need(Number.isSafeInteger(s.day)&&s.day>=1&&s.day<=Number.MAX_SAFE_INTEGER-1&&finite(s.hour)&&s.hour>=0&&s.hour<c.hoursPerDay&&known('weathers',s.weather)&&known('seasons',s.season)&&known('backgrounds',s.background),'invalid environment state');return s}
 let state=validate({day:overrides.day??1,hour:overrides.hour??master.hour,weather:overrides.weather??master.weather,season:overrides.season??master.season,background:overrides.background??master.background});
 let elapsed=0;
 function frame(events=[]){
  const sky=profile.sky,phase=state.hour/c.hoursPerDay*Math.PI*2,solarHeight=Math.sin((state.hour-6)/c.hoursPerDay*Math.PI*2);
  const daylight=state.background==='night'?0:smooth(solarHeight,sky.solarDaylightStart,sky.solarDaylightEnd),twilight=state.background==='night'?0:(1-daylight)*smooth(solarHeight,sky.solarTwilightStart,sky.solarTwilightEnd);
  const weather=master.weathers[state.weather],season=master.seasons[state.season],stormy=state.weather==='storm'||state.background==='overcast',safeWeatherLight=Math.max(sky.safeWeatherLight,weather.light);
  const minute=Math.floor((state.hour+1e-9)*60/c.stepMinutes)*c.stepMinutes;
  return {environmentId:master.id,profileId:profile.id,...state,year:Math.floor((state.day-1)/c.daysPerYear)+1,dayOfYear:mod(state.day-1,c.daysPerYear)+1,dayOfWeek:mod(state.day-1,c.daysPerWeek)+1,displayHour:Math.floor(minute/60)%c.hoursPerDay,displayMinute:minute%60,elapsed,events,phase,solarHeight,daylight,twilight,stormy,weatherDef:weather,seasonDef:season,
   fogNear:sky.fogNear*(1-weather.fog*sky.fogNearCoefficient),fogFar:sky.fogFar*(1-weather.fog*sky.fogFarCoefficient),
   sunIntensity:Math.max((sky.sunBaseIntensity+daylight*sky.sunDayIntensity)*weather.light,(1-daylight)*sky.sunNightIntensity*safeWeatherLight),
   ambientIntensity:Math.max((sky.ambientBaseIntensity+daylight*sky.ambientDayIntensity)*weather.light,(1-daylight)*sky.ambientNightIntensity*safeWeatherLight),
   sunDirection:[Math.cos(phase),solarHeight,Math.sin(phase)],moonVisible:solarHeight<sky.moonVisibleBelow||state.background==='night',starVisible:daylight<sky.starVisibleBelow&&!stormy&&state.weather==='clear'};
 }
 function clockKey(s){return s.day+':'+Math.floor((s.hour+1e-9)*60/c.stepMinutes)}
 function trigger(name){const binding=master.animationBindings.find(x=>x.trigger===name);return binding?{id:binding.id,eventId:binding.id,effect:binding.effect,sourceEnvironmentId:master.id}:null}
 function changed(previous,next){
  const events=[];
  if(clockKey(previous)!==clockKey(next)||previous.background!==next.background)events.push(trigger('hour:change'));
  if(previous.season!==next.season)events.push(trigger('season:change'));
  if(previous.weather!==next.weather)events.push(trigger('weather:'+next.weather));
  return events.filter(Boolean);
 }
 function set(patch){need(patch&&typeof patch==='object'&&!Array.isArray(patch),'invalid state patch');const previous=state;const next=validate({...state,...patch});state=next;return frame(changed(previous,next))}
 function advance(dt){
  need(finite(dt)&&dt>=0&&dt<=60,'invalid update duration');
  need(finite(elapsed+dt),'elapsed clock overflow');
  const previous=state,hour=state.hour+dt*c.minutesPerSecond/60;
  need(finite(hour)&&state.day+Math.floor(hour/c.hoursPerDay)<=Number.MAX_SAFE_INTEGER-1,'calendar overflow');
  const next={...state,day:state.day+Math.floor(hour/c.hoursPerDay),hour:mod(hour,c.hoursPerDay)};
  validate(next);
  state=next;elapsed+=dt;
  return frame(changed(previous,state));
 }
 return {getState:()=>frame(),set,advance};
}
export function terrainWeatherFrame(id,frame,policy){
 if(typeof id!=='string'||!id.trim())throw Error('DEV2 environment: invalid terrain material ID');
 const tokens=id.toUpperCase().split(/[^A-Z0-9]+/);
 const has=(names)=>tokens.some(token=>names.some(name=>token===name||token.startsWith(name)&&token.length>name.length&&/^\d/.test(token.slice(name.length))));
 const water=has(['WATER','RIVER','OCEAN','SEA'])||/[川海水]/.test(id),road=has(['ROAD','GRAVEL','PAVEMENT','STONE'])||/道|砂利|石畳/.test(id),snow=has(['SNOW','ICE'])||/雪/.test(id);
 need(frame&&typeof frame.weather==='string'&&typeof frame.season==='string'&&policy&&typeof policy==='object','invalid surface weather input');
 need(['snowWeatherCoverage','winterCoverage','roadSnowFactor','roadWetnessFactor','otherWetnessFactor'].every(k=>finite(policy[k])&&policy[k]>=0&&policy[k]<=1),'invalid surface weather coefficients');
 const coverage=frame.weather==='snow'?policy.snowWeatherCoverage:frame.season==='winter'?policy.winterCoverage:0,wet=['rain','storm'].includes(frame.weather);
 return {water,snow,coverage:water?0:snow?1:road?coverage*policy.roadSnowFactor:coverage,wetness:water||!wet?0:road?policy.roadWetnessFactor:policy.otherWetnessFactor};
}
