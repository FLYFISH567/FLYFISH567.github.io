(() => {
  'use strict';
  let current;

  function initialize() {
    const post = document.querySelector('[data-post-lock]');
    if (current?.post === post) return;
    current = null;
    if (!post) return;

    const dialog = post.querySelector('dialog');
    if (typeof dialog.showModal !== 'function') return;
    const form = dialog.querySelector('[data-post-lock-form]');
    const input = form.querySelector('input');
    const status = form.querySelector('[role="status"]');
    const notice = post.querySelector('[data-post-lock-notice]');
    const badge = post.querySelector('[data-post-lock-badge]');
    const reopen = notice.querySelector('button');
    const title = post.querySelector('.article-heading h1');
    const body = post.querySelector('.article-body');
    const payload = JSON.parse(post.querySelector('[data-post-lock-body]').textContent);
    let pendingHash = location.hash;

    const refreshArticle = () => post.dispatchEvent(new Event('flyfish:article-content', {bubbles:true}));
    function open() {
      if (!post.isConnected || !body.hidden || dialog.open) return;
      status.textContent = '';
      dialog.showModal();
      input.focus();
    }
    function reset() {
      if (dialog.open) dialog.close();
      pendingHash = location.hash;
      body.hidden = true;
      body.replaceChildren();
      notice.hidden = false;
      badge.hidden = false;
      refreshArticle();
    }

    reopen.addEventListener('click', open);
    dialog.querySelector('[data-post-lock-close]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      if (dialog.open) return;
      form.reset();
      if (body.hidden) reopen.focus({preventScroll:true});
    });
    post.closest('[data-page-content]').addEventListener('click', event => {
      const section = event.target.closest('[data-post-lock-toc] a[href^="#"]');
      if (!body.hidden || !section || event.defaultPrevented) return;
      event.preventDefault();
      pendingHash = section.hash;
      open();
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!dialog.open || !body.hidden) return;
      if (input.value !== payload.password) {
        status.textContent = input.value ? '密码不正确，请重试。' : '请输入文章密码。';
        input.focus();
        input.select();
        return;
      }
      form.reset();
      body.innerHTML = payload.html;
      body.hidden = false;
      notice.hidden = true;
      badge.hidden = true;
      dialog.close();
      refreshArticle();

      let target;
      try {
        target = document.getElementById(decodeURIComponent(pendingHash.slice(1)));
      } catch {
        // A malformed URL fragment still opens the article.
      }
      const focusTarget = target && body.contains(target) ? target : title;
      if (!focusTarget.hasAttribute('tabindex')) focusTarget.tabIndex = -1;
      focusTarget.dataset.postLockFocus = '';
      focusTarget.focus({preventScroll:true});
      if (focusTarget === target) target.scrollIntoView({block:'start'});
    });

    form.querySelector('[type="submit"]').disabled = false;
    reopen.hidden = false;
    current = {post, open, reset};
    // Let the site navigator place its initial focus before opening the modal.
    queueMicrotask(open);
  }

  document.addEventListener('flyfish:page', initialize);
  window.addEventListener('pagehide', event => { if (event.persisted) current?.reset(); });
  window.addEventListener('pageshow', event => { if (event.persisted) current?.open(); });
  initialize();
})();
