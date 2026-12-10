'use strict';
const PAGE_SIZE = 8;
function pageSlice(items, page, size = PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, Number.isInteger(page) ? page : 1), pages);
  return {pages, current, items:items.slice((current - 1) * size, current * size)};
}
function prLabel(url) {
  const match = typeof url === 'string' && /^https:\/\/github\.com\/khanhlegood2\/giochi-playcombo\/pull\/([1-9]\d*)$/.exec(url);
  return match ? `Xem PR #${match[1]}` : 'Xem PR';
}
module.exports = { PAGE_SIZE, pageSlice, prLabel };

// Supabase can cap responses at 1000 rows; request bounded batches so later
// UI pages do not silently omit records. Ordering must be stable across batches.
async function fetchAllPages(makeQuery, batchSize = 500, signal, maxRows = 100000) {
  if (typeof makeQuery !== 'function' || !Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 1000 || !Number.isSafeInteger(maxRows) || maxRows < 1 || maxRows > 100000) throw Error('Invalid pagination limits');
  const {waitForAbortable} = require('./progress-abort-wait');
  const rows = [];
  for (let start = 0; ; start += batchSize) {
    const request = () => {
      const query=makeQuery(start, start + batchSize - 1);
      return signal && typeof query?.abortSignal === 'function' ? query.abortSignal(signal) : query;
    };
    const {data,error} = signal ? await waitForAbortable(signal,request) : await request();
    if (error) return {data:null,error};
    if (!Array.isArray(data) || data.length > batchSize) return {data:null,error:{message:'Invalid list response'}};
    // Never display a truncated list as complete if a service ignores ranges
    // or a collection grows beyond the local memory budget.
    if (rows.length + data.length > maxRows) return {data:null,error:{message:'List exceeds safe limit'}};
    rows.push(...data);
    if (data.length < batchSize) return {data:rows,error:null};
  }
}
module.exports.fetchAllPages = fetchAllPages;
