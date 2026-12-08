'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = process.cwd();
const SOURCE_DIR = path.join(ROOT_DIR, 'source');
const POSTS_DIR = path.join(SOURCE_DIR, '_posts');
const CACHE_FILE = path.join(ROOT_DIR, 'ai-summaries.json');
const PROMPT_FILE = path.join(ROOT_DIR, 'docs', 'ai-summary-prompt.md');
const ELOG_ENV_FILE = path.join(ROOT_DIR, '.elog.env');

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const normalized = line.startsWith('export ') ? line.slice(7).trim() : line;
    const sepIndex = normalized.indexOf('=');
    if (sepIndex <= 0) continue;

    const key = normalized.slice(0, sepIndex).trim();
    let value = normalized.slice(sepIndex + 1).trim();
    if (!key) continue;

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith('\'') && value.endsWith('\''))
    ) {
      value = value.slice(1, -1);
    }

    if (process.env[key] === undefined || process.env[key] === '') {
      process.env[key] = value;
    }
  }
}

loadEnvFile(ELOG_ENV_FILE);

// DeepSeek 兼容 OpenAI 接口，deepseek-flash 同时支持图像理解与 1M 上下文
const API_URL = (process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
const MODEL = process.env.DEEPSEEK_MODEL || 'deepseek-flash';
const THINKING_ENABLED = (process.env.DEEPSEEK_THINKING || 'disabled').trim().toLowerCase() === 'enabled';
const REASONING_EFFORT = process.env.DEEPSEEK_REASONING_EFFORT || 'high';
const MAX_INPUT_CHARS = Number(process.env.DEEPSEEK_MAX_INPUT_CHARS || 400000);
const MAX_OUTPUT_TOKENS = Number(process.env.DEEPSEEK_MAX_OUTPUT_TOKENS || 1000);
// 与提示词中的字数要求保持一致
const MIN_SUMMARY_CHARS = Number(process.env.DEEPSEEK_MIN_SUMMARY_CHARS || 120);
const MAX_SUMMARY_CHARS = Number(process.env.DEEPSEEK_MAX_SUMMARY_CHARS || 220);
const MAX_IMAGES = Number(process.env.DEEPSEEK_MAX_IMAGES || 20);
const MAX_CODE_CHARS = 2000;
const MAX_IMAGE_BYTES = 16 * 1024 * 1024;
const MAX_IMAGE_TOTAL_BYTES = 24 * 1024 * 1024;
const REQUEST_TIMEOUT_MS = Number(
  process.env.DEEPSEEK_TIMEOUT_MS || (THINKING_ENABLED ? 180000 : 60000)
);
const MAX_ATTEMPTS = 3;
const SCHEMA_VERSION = 2;

const IMAGE_MIME_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp'
};

// 依次匹配：围栏代码块（保护其中的图片语法不被误识别）、Markdown 图片、HTML 图片
const ARTICLE_TOKEN_PATTERN = /(`{3,}|~{3,})[^\n]*\n[\s\S]*?\n[ \t]*\1[ \t]*(?=\n|$)|!\[([^\]]*)\]\(\s*([^)\s]+)(?:\s+"[^"]*")?\s*\)|<img\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/g;

function parseArgs(argv) {
  const args = Array.isArray(argv) ? argv : [];
  return {
    force: args.includes('--force') || args.includes('-f')
  };
}

const DEFAULT_SYSTEM_PROMPT = [
  '你是一个技术博客摘要助手。请基于给定文章生成高质量中文摘要，严格遵守以下规则：',
  '1. 只根据文章内容总结，不补充未出现的事实，不编造结论。',
  '2. 输出 1 段摘要，长度控制在 120-220 字。',
  '3. 重点覆盖：文章核心问题或背景、关键方案/观点、结果或结论。',
  '4. 保持客观、清晰、可读，不使用套话。',
  '5. 不输出标题、不输出列表、不输出 Markdown 标记。'
].join('\n');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sha1(value) {
  return crypto.createHash('sha1').update(value).digest('hex');
}

function createRequestError(status, message) {
  return Object.assign(new Error(message), { status });
}

function normalizePath(value) {
  return (value || '').replace(/\\/g, '/');
}

function readJson(filePath, fallbackValue) {
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(content);
  } catch (error) {
    return fallbackValue;
  }
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function readPrompt() {
  if (!fs.existsSync(PROMPT_FILE)) {
    return DEFAULT_SYSTEM_PROMPT;
  }

  const prompt = fs.readFileSync(PROMPT_FILE, 'utf8').trim();
  return prompt || DEFAULT_SYSTEM_PROMPT;
}

function listMarkdownFiles(dirPath) {
  if (!fs.existsSync(dirPath)) return [];

  const results = [];
  const stack = [dirPath];

  while (stack.length > 0) {
    const currentDir = stack.pop();
    const entries = fs.readdirSync(currentDir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(currentDir, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
        continue;
      }

      if (!entry.isFile()) continue;
      if (!entry.name.toLowerCase().endsWith('.md')) continue;
      results.push(fullPath);
    }
  }

  results.sort();
  return results;
}

function splitFrontMatter(rawContent) {
  const text = rawContent.replace(/^\uFEFF/, '');
  const matched = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!matched) {
    return {
      frontMatter: '',
      body: text
    };
  }

  return {
    frontMatter: matched[1],
    body: matched[2]
  };
}

function readFrontMatterScalar(frontMatter, key) {
  if (!frontMatter) return '';

  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matched = frontMatter.match(new RegExp(`^${escaped}:\\s*(.+)$`, 'im'));
  if (!matched) return '';

  const value = matched[1].trim();
  if (!value) return '';

  if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith('\'') && value.endsWith('\''))) {
    return value.slice(1, -1).trim();
  }

  return value;
}

function getImageExtension(src) {
  const cleanPath = src.split('?')[0].split('#')[0];
  return path.extname(cleanPath).toLowerCase();
}

function resolveImage(src, postDir) {
  const extension = getImageExtension(src);
  const mimeType = IMAGE_MIME_TYPES[extension];

  if (/^data:image\//i.test(src)) {
    if (!mimeType && !Object.values(IMAGE_MIME_TYPES).some((type) => src.startsWith(`data:${type}`))) return null;
    return { url: src, bytes: 0, sig: sha1(src) };
  }

  if (/^https?:\/\//i.test(src)) {
    if (!mimeType) return null;
    return { url: src, bytes: 0, sig: sha1(src) };
  }

  if (!mimeType) return null;

  let relativePath = src;
  try {
    relativePath = decodeURIComponent(src);
  } catch (error) {
  }

  const candidates = relativePath.startsWith('/')
    ? [path.join(SOURCE_DIR, relativePath)]
    : [path.resolve(postDir, relativePath), path.join(SOURCE_DIR, relativePath)];
  const filePath = candidates.find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
  if (!filePath) return null;

  const stat = fs.statSync(filePath);
  if (stat.size > MAX_IMAGE_BYTES) return null;

  const buffer = fs.readFileSync(filePath);
  return {
    url: `data:${mimeType};base64,${buffer.toString('base64')}`,
    bytes: buffer.length,
    sig: sha1(buffer)
  };
}

function cleanArticleText(text) {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s{0,3}>\s?/gm, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\r/g, '')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function clipCodeBlock(block) {
  if (block.length <= MAX_CODE_CHARS) return block;
  return `${block.slice(0, MAX_CODE_CHARS)}\n…（代码块已截断）`;
}

function prepareArticle(rawBody, title, postDir) {
  const images = [];
  const parts = [];
  let totalImageBytes = 0;
  let cursor = 0;
  let match;

  parts.push({ type: 'text', text: `文章标题：${title || '未命名文章'}\n\n文章正文（图片按原文位置穿插）：\n\n` });

  ARTICLE_TOKEN_PATTERN.lastIndex = 0;
  while ((match = ARTICLE_TOKEN_PATTERN.exec(rawBody)) !== null) {
    const textBetween = cleanArticleText(rawBody.slice(cursor, match.index));
    if (textBetween) parts.push({ type: 'text', text: textBetween });
    cursor = ARTICLE_TOKEN_PATTERN.lastIndex;

    if (match[1]) {
      parts.push({ type: 'text', text: `\n${clipCodeBlock(match[0])}\n` });
      continue;
    }

    const src = (match[3] || match[4] || '').trim();
    const alt = (match[2] || '').trim();
    const image = resolveImage(src, postDir);
    if (!image) continue;

    if (images.length >= MAX_IMAGES || totalImageBytes + image.bytes > MAX_IMAGE_TOTAL_BYTES) {
      console.log(`  图片超过数量或体积上限，已跳过: ${src}`);
      continue;
    }

    totalImageBytes += image.bytes;
    images.push(image);
    const label = alt || path.posix.basename(src.split('?')[0]);
    parts.push({ type: 'text', text: `\n[图片 ${images.length}：${label}]\n` });
    parts.push({ type: 'image_url', image_url: { url: image.url } });
  }

  const tailText = cleanArticleText(rawBody.slice(cursor));
  if (tailText) parts.push({ type: 'text', text: tailText });
  parts.push({ type: 'text', text: '\n\n请直接输出摘要正文。' });

  // 命中上限时退回纯文本，避免截断后图片与正文错位
  const truncation = `\n\n[内容已截断，共 ${rawBody.length} 字]`;
  const textContent = parts
    .filter((part) => part.type === 'text')
    .map((part) => part.text)
    .join('');
  if (textContent.length > MAX_INPUT_CHARS) {
    return {
      parts: null,
      imageSignature: '',
      imageCount: 0,
      text: `${textContent.slice(0, MAX_INPUT_CHARS)}${truncation}`
    };
  }

  return {
    parts,
    imageSignature: sha1(images.map((image) => image.sig).join('\n')),
    imageCount: images.length,
    text: textContent
  };
}

function computeHash(title, article, prompt) {
  return sha1(`${SCHEMA_VERSION}\n${title}\n${article.text}\n${article.imageSignature}\n${MODEL}\n${prompt}`);
}

function normalizeSummary(text) {
  if (typeof text !== 'string') return '';

  return text
    .replace(/^\s*摘要[:：]\s*/i, '')
    .replace(/^["“”]+|["“”]+$/g, '')
    .replace(/\r/g, '')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

function getResponseText(data) {
  const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  if (typeof content === 'string') return content;
  if (content && typeof content === 'object') {
    if (typeof content.text === 'string') return content.text;
    if (typeof content.content === 'string') return content.content;
  }
  if (!Array.isArray(content)) {
    const fallbackText =
      (data && data.choices && data.choices[0] && data.choices[0].text) ||
      data.output_text ||
      (data && data.output && data.output.text);
    return typeof fallbackText === 'string' ? fallbackText : '';
  }

  return content
    .map((part) => {
      if (typeof part === 'string') return part;
      if (part && typeof part.text === 'string') return part.text;
      return '';
    })
    .join('\n');
}

function buildPayload(prompt, article, options) {
  const useImages = options.images && article.parts && article.imageCount > 0;
  const hint = article.hint ? `\n\n${article.hint}` : '';
  const content = useImages
    ? (hint ? article.parts.concat([{ type: 'text', text: hint }]) : article.parts)
    : article.text + hint;

  const payload = {
    model: MODEL,
    max_tokens: options.maxTokens,
    messages: [
      { role: 'system', content: prompt },
      { role: 'user', content }
    ],
    thinking: { type: THINKING_ENABLED ? 'enabled' : 'disabled' }
  };

  // 思考模式下 temperature 不生效
  if (THINKING_ENABLED) {
    if (REASONING_EFFORT) payload.reasoning_effort = REASONING_EFFORT;
  } else {
    payload.temperature = 0.3;
  }

  return payload;
}

function getLengthHint(summary) {
  const length = summary.length;
  const range = `${MIN_SUMMARY_CHARS}-${MAX_SUMMARY_CHARS} 字`;
  if (length > MAX_SUMMARY_CHARS) {
    return `注意：上一次输出的摘要共 ${length} 个字符，超过 ${MAX_SUMMARY_CHARS} 字的上限。请重新输出，删减次要信息，严格控制在 ${range}以内。`;
  }
  if (length < MIN_SUMMARY_CHARS) {
    return `注意：上一次输出的摘要只有 ${length} 个字符，信息不足。请重新输出，补充正文中的关键信息，严格控制在 ${range}之间。`;
  }
  return '';
}

async function generateSummary(apiKey, prompt, article) {
  let summary = await requestSummary(apiKey, prompt, article);
  const hint = getLengthHint(summary);
  if (!hint) return summary;

  console.log(`  摘要 ${summary.length} 字，不符合字数要求，重新生成`);
  const hintedArticle = Object.assign({}, article, { hint });
  summary = await requestSummary(apiKey, prompt, hintedArticle);
  if (getLengthHint(summary)) {
    console.log(`  提示：重新生成后仍为 ${summary.length} 字`);
  }
  return summary;
}

async function postChatCompletion(apiKey, payload) {
  if (typeof fetch !== 'function') {
    throw new Error('当前 Node 版本不支持 fetch，请升级到 Node 18+。');
  }

  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timeout = setTimeout(() => {
    if (controller) controller.abort();
  }, REQUEST_TIMEOUT_MS);

  let response;
  let networkError = null;
  try {
    response = await fetch(`${API_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify(payload),
      signal: controller ? controller.signal : undefined
    });
  } catch (error) {
    networkError = error;
  } finally {
    clearTimeout(timeout);
  }

  if (!response) {
    const isTimeout = networkError && (networkError.name === 'AbortError' || networkError.name === 'TimeoutError');
    throw createRequestError(0, isTimeout ? `请求超时（${Math.round(REQUEST_TIMEOUT_MS / 1000)}s）` : `网络错误：${networkError.message}`);
  }

  const text = await response.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch (error) {
    if (!response.ok) {
      throw createRequestError(response.status, `请求失败(${response.status})，返回非 JSON：${text.slice(0, 200)}`);
    }
    throw createRequestError(response.status, `接口返回非 JSON：${text.slice(0, 200)}`);
  }

  if (!response.ok) {
    const message = (data && data.error && data.error.message) || JSON.stringify(data).slice(0, 240);
    throw createRequestError(response.status, `请求失败(${response.status})：${message}`);
  }

  const finishReason = data && data.choices && data.choices[0] && data.choices[0].finish_reason;
  const summary = normalizeSummary(getResponseText(data));

  const usage = (data && data.usage) || {};
  const reasoningTokens = (usage.completion_tokens_details && usage.completion_tokens_details.reasoning_tokens) || 0;
  console.log(
    `  tokens: 输入 ${usage.prompt_tokens || '-'}，输出 ${usage.completion_tokens || '-'}` +
    `${reasoningTokens ? `（含思考 ${reasoningTokens}）` : ''}`
  );

  return { summary, finishReason };
}

async function requestSummary(apiKey, prompt, article) {
  let withImages = article.imageCount > 0;
  let maxTokens = THINKING_ENABLED ? Math.max(MAX_OUTPUT_TOKENS, 8192) : MAX_OUTPUT_TOKENS;
  let lastError = null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
    try {
      const result = await postChatCompletion(apiKey, buildPayload(prompt, article, { images: withImages, maxTokens }));
      if (result.finishReason === 'length') {
        throw createRequestError(200, `输出被截断（max_tokens=${maxTokens}）`);
      }
      if (!result.summary) {
        throw createRequestError(200, `接口返回成功，但摘要内容为空。finish_reason=${result.finishReason}`);
      }
      return result.summary;
    } catch (error) {
      lastError = error;
      let reason = '';

      if (withImages && error.status === 400) {
        withImages = false;
        reason = '图片不被接口支持，改为纯文本重试';
      } else if (/输出被截断/.test(error.message) && maxTokens < MAX_OUTPUT_TOKENS * 8) {
        maxTokens *= 2;
        reason = `提高 max_tokens 至 ${maxTokens} 后重试`;
      } else if (error.status === 0 || error.status === 429 || error.status >= 500) {
        reason = '接口或网络异常，稍后重试';
      }

      if (!reason || attempt >= MAX_ATTEMPTS) throw error;
      console.log(`  ${reason}：${error.message}`);
      await sleep(1000 * attempt);
    }
  }

  throw lastError;
}

function createDefaultCache() {
  return {
    version: 1,
    updatedAt: null,
    items: {}
  };
}

function loadCache() {
  const cache = readJson(CACHE_FILE, createDefaultCache());
  if (!cache || typeof cache !== 'object') return createDefaultCache();
  if (!cache.items || typeof cache.items !== 'object') {
    cache.items = {};
  }
  return cache;
}

async function main() {
  const cli = parseArgs(process.argv.slice(2));
  const apiKey = (process.env.DEEPSEEK_API_KEY || '').trim();
  const prompt = readPrompt();
  const cache = loadCache();
  const files = listMarkdownFiles(POSTS_DIR);

  const activeKeys = new Set();
  let generated = 0;
  let reused = 0;
  let skipped = 0;
  let failed = 0;
  let removed = 0;
  let changed = false;

  if (files.length === 0) {
    console.log('[ai-summary] 未发现文章文件，跳过。');
    return;
  }

  console.log(`[ai-summary] 模型: ${MODEL}，接口: ${API_URL}，思考模式: ${THINKING_ENABLED ? `开启（${REASONING_EFFORT}）` : '关闭'}`);

  for (const filePath of files) {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = splitFrontMatter(raw);
    const title = readFrontMatterScalar(parsed.frontMatter, 'title') || path.basename(filePath, path.extname(filePath));
    const article = prepareArticle(parsed.body || '', title, path.dirname(filePath));
    if (!article.text) {
      skipped += 1;
      continue;
    }

    const key = normalizePath(path.relative(SOURCE_DIR, filePath));
    activeKeys.add(key);
    const hash = computeHash(title, article, prompt);
    const existed = cache.items[key];

    if (!cli.force && existed && existed.hash === hash && typeof existed.summary === 'string' && existed.summary.trim()) {
      reused += 1;
      continue;
    }

    if (!apiKey) {
      skipped += 1;
      continue;
    }

    try {
      console.log(`[ai-summary] 生成中: ${key}${article.imageCount ? `（含 ${article.imageCount} 张图片）` : ''}`);
      const summary = await generateSummary(apiKey, prompt, article);
      cache.items[key] = {
        title,
        hash,
        summary,
        model: MODEL,
        imageCount: article.imageCount,
        generatedAt: new Date().toISOString()
      };
      changed = true;
      generated += 1;
      console.log('[ai-summary] 已生成');
      await sleep(250);
    } catch (error) {
      failed += 1;
      console.error(`[ai-summary] 生成失败: ${key}`);
      console.error(`  ${error.message}`);
    }
  }

  for (const key of Object.keys(cache.items)) {
    if (activeKeys.has(key)) continue;
    delete cache.items[key];
    removed += 1;
    changed = true;
  }

  if (changed) {
    cache.updatedAt = new Date().toISOString();
    writeJson(CACHE_FILE, cache);
    console.log(`[ai-summary] 缓存已更新: ${normalizePath(path.relative(ROOT_DIR, CACHE_FILE))}`);
  }

  if (!apiKey) {
    console.log('[ai-summary] 未设置 DEEPSEEK_API_KEY，本次仅复用本地缓存。');
  }
  if (cli.force) {
    console.log('[ai-summary] 已启用 --force，忽略缓存哈希并强制重算。');
  }

  console.log(
    `[ai-summary] 完成 reused=${reused} generated=${generated} skipped=${skipped} removed=${removed} failed=${failed}`
  );
}

main().catch((error) => {
  console.error('[ai-summary] 执行失败:', error.message);
  process.exitCode = 1;
});
