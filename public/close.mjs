import { slots } from './model.mjs';

export function matchingRevisions(snapshot, notices) {
  return Array.isArray(snapshot) && snapshot.length === slots.length &&
    slots.every(({ id }, index) => {
      const notice = notices.get(id);
      const row = snapshot[index];
      return notice && row?.[0] === id && row[1] === notice.revision && row[2] === notice.cipherDigest;
    });
}

export function activePool(state) {
  return state.pool && matchingRevisions(state.pool.snapshot, state.accept) ? state.pool : null;
}

export function currentResult(state) {
  const pool = activePool(state);
  const last = state.results.at(-1);
  return pool && last?.digest === pool.cipherDigest && matchingRevisions(last.snapshot, state.accept) ? last : null;
}

export function closeMilestones(state) {
  const pool = activePool(state);
  const current = currentResult(state);
  const received = Boolean(pool || (state.demo && slots.every(({id}) => state.accept.has(id))));
  const reviewed = Boolean(current && state.reviewed);
  const resolved = Boolean(reviewed && current.exceptions.length === 0);
  return [
    { name: 'Session created', done: Boolean(state.draft || state.setup) },
    { name: 'Manifest locked', done: Boolean(state.setup) },
    { name: 'Reports received', done: received },
    { name: 'Encrypted pool ready', done: Boolean(pool) },
    { name: 'Result reviewed', done: reviewed },
    { name: 'Exceptions resolved', done: resolved },
    { name: 'Ready for sign-off', done: resolved && state.signoff },
  ];
}

export function receiptState(count, original) {
  if (count === 0) return 'missing';
  if (count > 1) return 'duplicate';
  if (count === 1) return original !== undefined && original !== 1 ? 'resolved' : 'matched';
  return 'pending';
}

export function matchesReceiptFilter(filter, count, original) {
  return filter === 'all' || filter === receiptState(count, original);
}
