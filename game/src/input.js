export function bindInput(root, dispatch) {
  root.addEventListener('click', event => {
    const button = event.target.closest('button[data-action]');
    if (button && !button.disabled) dispatch(button.dataset.action, button.dataset.value);
  });

  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    const actions = { Backspace: 'undo', Escape: 'clear', Enter: 'serve' };
    const action = actions[event.key] ?? (/^[a-z]$/i.test(event.key) ? 'letter' : null);
    if (action && dispatch(action, event.key)) event.preventDefault();
  });
}
