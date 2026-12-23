export function displaySummary(target, summary) {
  target.textContent = summary.queued + ' queued / ' + summary.dispatched + ' dispatched'
    + (summary.next === null ? '' : ' / Next: ' + summary.next);
}

if (typeof document !== 'undefined') {
  const summary = document.getElementById('manifest-summary');
  fetch('/manifest').then(response => {
    if (!response.ok) throw new Error('Manifest unavailable');
    return response.json();
  }).then(data => displaySummary(summary, data))
    .catch(() => { summary.textContent = 'Manifest unavailable'; });
}
