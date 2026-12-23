export function actor(role) {
  const worker = new Worker(new URL('./role-worker.mjs', import.meta.url), { type: 'module', name: 'gasdocket-' + role });
  const awaiting = new Map();
  let number = 0;
  function terminate(message = 'The browser session was closed.') {
    worker.terminate();
    for (const pending of awaiting.values()) {
      clearTimeout(pending.deadline);
      pending.reject(Error(message));
    }
    awaiting.clear();
  }
  worker.addEventListener('message', ({data}) => {
    const pending = awaiting.get(data.id);
    if (!pending) return;
    awaiting.delete(data.id);
    clearTimeout(pending.deadline);
    if (data.error) pending.reject(Error(data.error));
    else pending.resolve(data.result);
  });
  worker.addEventListener('error', () => terminate('The cryptographic worker stopped. Start a new session.'));
  function call(method, payload) {
    return new Promise((resolve, reject) => {
      const id = ++number;
      const deadline = setTimeout(() => terminate('The worker timed out. Start a new session.'), 18000);
      awaiting.set(id, { resolve, reject, deadline });
      worker.postMessage({ id, method, payload });
    });
  }
  return { ready: call('init', role), call, terminate };
}
