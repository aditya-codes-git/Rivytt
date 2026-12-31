(() => {
  const dialog = document.createElement('dialog');
  dialog.className = 'rivytt-confirmation';
  dialog.setAttribute('aria-labelledby', 'rivytt-confirmation-title');
  dialog.setAttribute('aria-describedby', 'rivytt-confirmation-detail');
  const title = document.createElement('h2');
  title.id = 'rivytt-confirmation-title';
  const detail = document.createElement('p');
  detail.id = 'rivytt-confirmation-detail';
  const actions = document.createElement('div');
  actions.className = 'rivytt-confirmation-actions';
  dialog.append(title, detail, actions);
  document.body.append(dialog);

  let remote, local, shown, previousFocus;
  function render() {
    const next = remote || local;
    if (next === shown) return;
    shown = next;
    if (!next) {
      dialog.close();
      previousFocus?.focus({preventScroll:true});
      previousFocus = undefined;
      return;
    }
    const {message, detail:text, buttons, cancelId, danger} = next.prompt;
    title.textContent = message;
    detail.textContent = text || '';
    detail.hidden = !text;
    actions.replaceChildren(...buttons.map((label,index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      const destructive = typeof danger === 'number' ? index === danger : danger && index === 0;
      if (index !== cancelId && (index === 0 || destructive)) button.dataset.emphasis = destructive ? 'danger' : 'primary';
      button.addEventListener('click', () => { if (shown === next) next.answer(index); });
      return button;
    }));
    if (!dialog.open) {
      previousFocus = document.activeElement;
      dialog.showModal();
    }
    actions.children[cancelId]?.focus({preventScroll:true});
  }
  function cancel(event) {
    if (!shown) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    shown.answer(shown.prompt.cancelId);
  }
  dialog.addEventListener('cancel', cancel);
  window.addEventListener('keydown', event => { if (event.key === 'Escape') cancel(event); }, true);

  const bridge = window.rivyttDesktop;
  bridge?.onDialog?.(prompt => {
    if (remote?.prompt.id === prompt?.id) return;
    remote = prompt && {prompt, answer:response => bridge.answerDialog({id:prompt.id,response})};
    render();
  });
  window.rivyttConfirm = message => {
    if (local || remote) return Promise.resolve(false);
    return new Promise(resolve => {
      local = {prompt:{message, buttons:['Cancel run','Keep run'], cancelId:1,danger:true},
        answer:index => { local = undefined; render(); resolve(index === 0); }};
      render();
    });
  };
})();
