'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Keep the browser builds and their licenses on this site, separate from article assets.
const files = {
  marked: ['marked.min.js','LICENSE.md'],
  dompurify: ['dist/purify.min.js','LICENSE'],
  diff: ['dist/diff.min.js','LICENSE'],
  temml: ['dist/temml.min.js','dist/Temml-Local.css','dist/Temml.woff2','LICENSE']
};
const paths = {}, assets = [];
for (const [name, items] of Object.entries(files)) {
  const folder = path.join(hexo.base_dir, 'node_modules', name);
  const {version} = JSON.parse(fs.readFileSync(path.join(folder, 'package.json'), 'utf8'));
  for (const file of items) {
    const route = 'toolbox/vendor/' + name + '-' + version + '/' + path.basename(file);
    assets.push({path:route, data:() => fs.createReadStream(path.join(folder, file))});
    if (file.endsWith('.js')) paths[name] = route;
    if (file.endsWith('.css')) paths.mathStyle = route;
  }
}
hexo.extend.generator.register('toolbox-assets', () => assets);
hexo.extend.helper.register('ff_toolbox_assets', function () {
  return Object.fromEntries(Object.entries(paths).map(([name,route])=>[name,this.url_for('/'+route)]));
});
