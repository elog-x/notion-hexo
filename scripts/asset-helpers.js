'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const assetVersions = new Map();

function getThemeSourceDir() {
  return hexo.theme.source_dir || path.join(hexo.theme.base_dir || hexo.theme_dir, 'source');
}

// 主题里的静态资源地址带上内容哈希，内容变了地址才变，可以放心设置长缓存
hexo.extend.helper.register('asset_url', function(assetPath) {
  const publicPath = this.url_for(assetPath);
  const file = path.join(getThemeSourceDir(), assetPath.split('?')[0]);

  let stat;
  try {
    stat = fs.statSync(file);
  } catch (error) {
    return publicPath;
  }

  const cached = assetVersions.get(file);
  if (!cached || cached.mtimeMs !== stat.mtimeMs || cached.size !== stat.size) {
    assetVersions.set(file, {
      mtimeMs: stat.mtimeMs,
      size: stat.size,
      version: crypto
        .createHash('md5')
        .update(fs.readFileSync(file))
        .digest('hex')
        .slice(0, 8)
    });
  }

  return `${publicPath}?v=${assetVersions.get(file).version}`;
});

// 小猫咪（live2d）用到的脚本、分块和模型文件，由 <head> 里的 preload 并行加载。
// 这几项不带版本号：live2d-widget 按主脚本的目录拼接分块地址，预加载必须和它请求的地址完全一致，
// 升级 live2d-widget 时换目录名即可（如 vendor/live2d-widget-3.1.4）。
// 模型清单 source/live2d/**.model.json 里的路径是相对该文件的。
hexo.extend.helper.register('live2d_preloads', function() {
  const live2d = this.theme.live2d || {};
  if (!live2d.enable || !live2d.script) return [];

  const isLocal = (target) => /^\//.test(target);
  const toUrl = (target) => (isLocal(target) ? this.url_for(target.replace(/^\//, '')) : target);
  const items = [{ href: toUrl(live2d.script), as: 'script' }];

  if (path.posix.basename(live2d.script) === 'L2Dwidget.min.js') {
    // live2d-widget 运行时会到主脚本所在目录再加载一个分块
    items.push({ href: path.posix.join(path.posix.dirname(live2d.script), 'L2Dwidget.0.min.js'), as: 'script' });
  }

  if (live2d.model && isLocal(live2d.model)) {
    try {
      const modelDir = path.posix.dirname(live2d.model);
      const model = JSON.parse(fs.readFileSync(path.join(hexo.source_dir, live2d.model), 'utf8'));
      const modelUrl = (target) => this.url_for(path.posix.join(modelDir, target));

      items.push({ href: this.url_for(live2d.model), as: 'fetch' });
      if (model.model) items.push({ href: modelUrl(model.model), as: 'fetch' });
      (model.textures || []).forEach((texture) => items.push({ href: modelUrl(texture), as: 'image' }));
    } catch (error) {
      hexo.log.warn(`[live2d] 读取模型清单失败，跳过模型预加载: ${live2d.model}`);
    }
  }

  return items;
});
