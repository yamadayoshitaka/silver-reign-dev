export function createScreenRegistry(master) {
  if (!master || !Array.isArray(master.screens)) throw new TypeError('screen master required');
  const byId = new Map(); const byPath = new Map();
  for (const screen of master.screens) {
    const id=screen.externalScreenId, path=screen.route?.path;
    if (!id || !path || byId.has(id) || byPath.has(path)) throw new Error('Duplicate or missing screen ID/route: '+id);
    byId.set(id,screen);byPath.set(path,screen);
  }
  return Object.freeze({
    resolveId(id){return byId.get(id)??null;},
    resolvePath(path){return byPath.get(path)??null;},
    navigate(fromId,eventBindingId){
      const from=byId.get(fromId);
      if(!from)throw new Error('Unknown screen: '+fromId);
      const event=from.events.find(e=>e.eventBindingId===eventBindingId);
      if(!event?.nextScreenId)throw new Error('Unregistered navigation event: '+eventBindingId);
      const target=byId.get(event.nextScreenId);
      if(!target)throw new Error('Unknown target: '+event.nextScreenId);
      return target.route.path;
    },
    back(id){const from=byId.get(id);if(!from)throw new Error('Unknown screen: '+id);const target=byId.get(from.navigation.back.targetScreenId);if(!target)throw new Error('Unknown back target');return target.route.path;},
    count:byId.size
  });
}
