import { createRole } from './engine.mjs';

let role;
let queue = Promise.resolve();
self.addEventListener('message', ({ data }) => {
  queue = queue.then(async () => {
    const { id, method, payload } = data;
    try {
      let result;
      if (method === 'init') {
        if (role || !['owner', 'contributor', 'evaluator'].includes(payload)) {
          throw Error('Invalid worker role.');
        }
        const response = await fetch(new URL('./wasm/' + payload + '.wasm', import.meta.url));
        if (!response.ok) throw Error('Could not load the Primus WASM module.');
        role = await createRole(payload, await response.arrayBuffer());
        const { actions, ...runtime } = role;
        result = runtime;
      } else {
        if (!role || !Object.hasOwn(role.actions, method)) throw Error('This browser role cannot perform that operation.');
        result = await role.actions[method](payload);
      }
      self.postMessage({ id, result });
    } catch (error) {
      self.postMessage({ id, error: error.message || 'The worker could not complete the operation.' });
    }
  });
});
