export function createEventDispatcher({events,programs,handlers}) {
 const byEvent=new Map(),byProgram=new Map();
 for(const p of programs??[]){if(!p.id||byProgram.has(p.id))throw Error("Duplicate/invalid program ID");byProgram.set(p.id,p);}
 for(const e of events??[]){if(!e.id||byEvent.has(e.id))throw Error("Duplicate/invalid event ID");if(!byProgram.has(e.programId))throw Error("Unknown program ID: "+e.programId);byEvent.set(e.id,e);}
 return async function dispatch(eventId,payload={}){
  const event=byEvent.get(eventId);if(!event)throw Error("Unknown event ID: "+eventId);
  const program=byProgram.get(event.programId);
  const handler=Object.hasOwn(handlers??{},program.handlerKey)?handlers[program.handlerKey]:null;if(typeof handler!=="function")throw Error("Unregistered handler: "+program.handlerKey);
  return handler({eventId,programId:program.id,parameters:{...program.defaults,...event.parameters},payload});
 };
}
