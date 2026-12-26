// Embedded in each standalone HTML report, including when opened from file://.
async function copyParagraph() {
  const target = document.getElementById('copy').getAttribute('aria-controls');
  const paragraph = document.getElementById(target);
  const status = document.getElementById('copyState');
  status.textContent = '';
  let copied = false;
  try {
    await navigator.clipboard.writeText(paragraph.textContent);
    copied = true;
  } catch {
    try {
      const selection = document.getSelection();
      selection?.selectAllChildren(paragraph);
      copied = selection?.toString() === paragraph.textContent && document.execCommand('copy');
      if (copied) selection.removeAllRanges();
    } catch { /* Leave the paragraph selected for manual copying. */ }
  }
  status.textContent = copied ? 'Текст скопирован' : 'Скопируйте текст вручную с помощью Ctrl+C или ⌘C.';
}

export const copyHandler = copyParagraph.toString();
