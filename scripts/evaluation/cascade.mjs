// Historical MiniLM → Qwen experiment. The application does not load it.
export function cascade(local, qwen) {
  return { async interpret(text) {
    const proposal = await local.interpret(text);
    if (proposal.confidence === 'confident') return proposal;
    try { return await qwen.interpret(text); }
    catch { return proposal; }
  } };
}
