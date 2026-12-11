'use strict';

hexo.extend.filter.register('before_generate', () => {
  for (const post of hexo.model('Post').toArray()) {
    if (post.show_on_home !== undefined && typeof post.show_on_home !== 'boolean') {
      throw new Error(`${post.source} 的 show_on_home 必须填写 true 或 false。`);
    }
    if (post.password === undefined) continue;
    if (typeof post.password !== 'string' || !post.password.trim()) {
      throw new Error(`${post.source} 的 password 必须填写非空字符串。`);
    }
    if (post.layout !== 'post') {
      throw new Error(`${post.source} 的 password 需要使用 post 布局。`);
    }
  }
}, 5);

const generateIndex = hexo.extend.generator.get('index');
hexo.extend.generator.register('index', function (locals) {
  const posts = locals.posts.filter(post => post.show_on_home !== false);
  if (posts.length) return generateIndex.call(this, {...locals, posts});

  const {path, layout} = this.config.index_generator;
  const base = path && !path.endsWith('/') ? path + '/' : path;
  return {path:base, layout, data:{base, posts, total:1, current:1, current_url:base, __index:true}};
});

hexo.extend.helper.register('ff_locked_body', post =>
  JSON.stringify({password:post.password, html:post.content}).replace(/</g, '\\u003c'));
