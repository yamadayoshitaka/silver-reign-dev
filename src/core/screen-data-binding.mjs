export function createScreenDataBindingResolver({screenRegistry, masters = {}, instances = {}}) {
  if (!screenRegistry?.resolveId) throw new TypeError('screen registry required');
  return Object.freeze({
    resolve(screenId, bindingId) {
      const screen=screenRegistry.resolveId(screenId);
      if(!screen)throw new Error('Unknown screen: '+screenId);
      const binding=screen.dataBindings.find(b=>b.bindingId===bindingId);
      if(!binding)throw new Error('Unknown binding: '+bindingId);
      if(!binding.masterId)return {status:'unbound',value:null,emptyStateId:binding.emptyStateId};
      if(!Object.hasOwn(masters,binding.masterId))return {status:'missing-master',value:null,emptyStateId:binding.emptyStateId};
      if(binding.instanceId){const value=instances[binding.instanceId];if(!value||value.masterId!==binding.masterId)return {status:'missing-instance',value:null,emptyStateId:binding.emptyStateId};return {status:'ready',value,readWrite:binding.readWrite};}
      return {status:'ready',value:masters[binding.masterId],readWrite:binding.readWrite};
    }
  });
}
