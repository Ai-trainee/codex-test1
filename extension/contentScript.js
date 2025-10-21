(function () {
  const BUTTON_ID = 'lmarena-export-button';
  const TOAST_ID = 'lmarena-export-toast';

  if (document.getElementById(BUTTON_ID)) {
    return;
  }

  const button = document.createElement('button');
  button.id = BUTTON_ID;
  button.type = 'button';
  button.textContent = '导出聊天记录';
  button.title = '导出当前对话为 Markdown 文件';

  button.addEventListener('click', async () => {
    try {
      const transcript = collectTranscript();
      if (!transcript || !transcript.messages.length) {
        showToast('没有找到可以导出的聊天内容', true);
        return;
      }

      const title = transcript.title || document.title || 'LmArena Conversation';
      const markdown = buildMarkdown(transcript.messages, title, transcript.metadata);
      const filename = createFilename(title);
      triggerDownload(markdown, filename);
      showToast(`聊天记录已导出：${filename}`);
    } catch (error) {
      console.error('[LmArena Chat Exporter] Failed to export conversation', error);
      showToast('导出聊天记录时出现错误，请查看控制台获取详情。', true);
    }
  });

  document.body.appendChild(button);

  function collectTranscript() {
    const fromNextData = collectFromNextData();
    if (fromNextData && fromNextData.messages.length) {
      return fromNextData;
    }

    const fromDom = collectFromDom();
    if (fromDom && fromDom.messages.length) {
      return fromDom;
    }
    return null;
  }

  function collectFromNextData() {
    const script = document.getElementById('__NEXT_DATA__');
    if (!script || !script.textContent) {
      return null;
    }

    try {
      const payload = JSON.parse(script.textContent);
      const store = payload && payload.props && payload.props.pageProps;
      if (!store) {
        return null;
      }

      const result = {
        messages: [],
        title: store.title || store.pageTitle || payload.page || document.title,
        metadata: {}
      };

      const messageList = findMessageList(store, new WeakSet());
      if (messageList && messageList.length) {
        result.messages = messageList
          .map((entry, index) => normaliseMessage(entry, index))
          .filter(Boolean);
      }

      const meta = findMetadata(store, new WeakSet());
      if (meta && Object.keys(meta).length) {
        result.metadata = meta;
      }

      if (result.messages.length) {
        return result;
      }
    } catch (error) {
      console.warn('[LmArena Chat Exporter] Unable to parse __NEXT_DATA__ payload', error);
    }

    return null;
  }

  function findMessageList(node, visited = new WeakSet()) {
    if (!node || typeof node !== 'object') {
      return null;
    }
    if (visited.has(node)) {
      return null;
    }
    visited.add(node);

    if (Array.isArray(node)) {
      if (node.every(isPotentialMessageObject)) {
        return node;
      }
      for (const item of node) {
        const found = findMessageList(item, visited);
        if (found && found.length) {
          return found;
        }
      }
      return null;
    }

    const values = Object.values(node);
    for (const value of values) {
      const found = findMessageList(value, visited);
      if (found && found.length) {
        return found;
      }
    }

    return null;
  }

  function findMetadata(node, visited = new WeakSet()) {
    const metadata = {};
    if (!node || typeof node !== 'object' || visited.has(node)) {
      return metadata;
    }
    visited.add(node);

    const keysToCapture = ['model', 'modelA', 'modelB', 'prompt', 'createdAt', 'updatedAt'];
    keysToCapture.forEach((key) => {
      if (node[key] && typeof metadata[key] === 'undefined' && typeof node[key] !== 'object') {
        metadata[key] = node[key];
      }
    });

    const values = Object.values(node);
    for (const value of values) {
      if (typeof value === 'object' && value !== null) {
        Object.assign(metadata, findMetadata(value, visited));
      }
    }
    return metadata;
  }

  function isPotentialMessageObject(entry) {
    if (!entry || typeof entry !== 'object') {
      return false;
    }

    const possibleRoleKeys = ['role', 'author', 'speaker', 'from', 'who'];
    const possibleContentKeys = ['content', 'text', 'message', 'value', 'turn', 'response'];

    const hasRole = possibleRoleKeys.some((key) => key in entry);
    const hasContent = possibleContentKeys.some((key) => key in entry);

    return hasRole && hasContent;
  }

  function normaliseMessage(entry, index) {
    if (!entry || typeof entry !== 'object') {
      return null;
    }

    const role = extractRole(entry, index);
    const content = extractContent(entry);
    if (!content) {
      return null;
    }

    return {
      role: role || `消息 ${index + 1}`,
      content: content
    };
  }

  function extractRole(entry, index) {
    const roleKeys = ['role', 'author', 'speaker', 'from', 'who', 'agent'];
    for (const key of roleKeys) {
      if (entry[key]) {
        return String(entry[key]);
      }
    }
    if (typeof entry.index === 'number') {
      return entry.index % 2 === 0 ? 'user' : 'assistant';
    }
    return index % 2 === 0 ? 'user' : 'assistant';
  }

  function extractContent(entry) {
    const contentKeys = ['content', 'text', 'message', 'value', 'response', 'turn'];
    for (const key of contentKeys) {
      if (key in entry && entry[key] != null) {
        return flattenContent(entry[key]);
      }
    }

    if (Array.isArray(entry.parts)) {
      return entry.parts.map(flattenContent).filter(Boolean).join('\n\n');
    }

    if (entry.delta && entry.delta.content) {
      return flattenContent(entry.delta.content);
    }

    return '';
  }

  function flattenContent(value) {
    if (value == null) {
      return '';
    }
    if (typeof value === 'string') {
      return value.trim();
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      return String(value);
    }
    if (Array.isArray(value)) {
      return value.map((item) => flattenContent(item)).filter(Boolean).join('\n\n');
    }
    if (typeof value === 'object') {
      if (typeof value.text === 'string') {
        return value.text.trim();
      }
      if (typeof value.value === 'string') {
        return value.value.trim();
      }
      if ('content' in value) {
        return flattenContent(value.content);
      }
      if (Array.isArray(value.parts)) {
        return value.parts.map((item) => flattenContent(item)).filter(Boolean).join('\n\n');
      }
    }
    return '';
  }

  function collectFromDom() {
    const selectors = [
      '[data-author]',
      '[data-speaker]',
      '[data-role]',
      '[data-message-author-role]',
      '[data-testid="chat-message"]',
      '[data-testid="message"]',
      '[data-testid="conversation-turn"]',
      '.conversation-turn',
      '.chat-message',
      '.message',
      'article'
    ];

    const candidateNodes = selectors
      .flatMap((selector) => Array.from(document.querySelectorAll(selector)))
      .filter((node) => node && node.textContent && node.textContent.trim().length > 0);

    if (!candidateNodes.length) {
      return null;
    }

    const uniqueNodes = candidateNodes.filter((node, index, array) => {
      return !array.some((other, otherIndex) => otherIndex !== index && other.contains(node));
    });

    const messages = [];
    const seen = new Set();
    uniqueNodes
      .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_PRECEDING ? 1 : -1))
      .forEach((node, index) => {
        const text = node.textContent.trim();
        if (!text) {
          return;
        }

        const role = inferRole(node, index);
        const key = `${role}::${text}`;
        if (seen.has(key)) {
          return;
        }
        seen.add(key);
        messages.push({ role, content: text });
      });

    return { messages, title: getPageTitleFromDom(), metadata: {} };
  }

  function inferRole(node, index) {
    const attributeRole =
      node.getAttribute('data-author') ||
      node.getAttribute('data-speaker') ||
      node.getAttribute('data-role') ||
      node.getAttribute('data-message-author-role');

    if (attributeRole) {
      return attributeRole;
    }

    const className = node.className || '';
    if (typeof className === 'string') {
      if (/assistant|bot|model/i.test(className)) {
        return 'assistant';
      }
      if (/user|human|you/i.test(className)) {
        return 'user';
      }
    }

    return index % 2 === 0 ? 'user' : 'assistant';
  }

  function getPageTitleFromDom() {
    const heading = document.querySelector('h1, h2');
    if (heading && heading.textContent) {
      return heading.textContent.trim();
    }
    return document.title;
  }

  function buildMarkdown(messages, title, metadata = {}) {
    const lines = [];
    lines.push(`# ${title || 'LmArena Conversation'}`);
    const timestamp = new Date().toISOString();
    lines.push(`导出时间：${timestamp}`);

    const metaEntries = Object.entries(metadata).filter(([, value]) => value && typeof value !== 'object');
    if (metaEntries.length) {
      lines.push('\n## 元数据');
      metaEntries.forEach(([key, value]) => {
        lines.push(`- **${key}**: ${value}`);
      });
      lines.push('');
    }

    lines.push('## 聊天记录');
    messages.forEach((message) => {
      const roleLabel = formatRole(message.role);
      const content = message.content.trim();
      lines.push(`\n### ${roleLabel}`);
      lines.push('');
      lines.push(content || '(无内容)');
    });

    lines.push('');
    lines.push('---');
    lines.push('导出自 LmArena Chat Exporter 浏览器扩展');

    return lines.join('\n');
  }

  function formatRole(role) {
    if (!role) {
      return '消息';
    }
    const normalised = String(role).trim();
    if (!normalised) {
      return '消息';
    }
    const lower = normalised.toLowerCase();
    if (lower === 'assistant' || lower === 'model') {
      return '助手';
    }
    if (lower === 'user' || lower === 'human') {
      return '用户';
    }
    return normalised;
  }

  function createFilename(title) {
    const cleanTitle = (title || 'conversation')
      .replace(/[\s]+/g, '-')
      .replace(/[^\u4e00-\u9fa5a-z0-9\-_.]/gi, '')
      .replace(/-+/g, '-')
      .replace(/^[-_.]+|[-_.]+$/g, '')
      .slice(0, 60) || 'conversation';
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    return `${cleanTitle || 'conversation'}-${timestamp}.md`;
  }

  function triggerDownload(content, filename) {
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      URL.revokeObjectURL(link.href);
      link.remove();
    }, 0);
  }

  function showToast(message, isError = false) {
    let toast = document.getElementById(TOAST_ID);
    if (!toast) {
      toast = document.createElement('div');
      toast.id = TOAST_ID;
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.toggle('error', Boolean(isError));
    toast.classList.add('visible');
    setTimeout(() => {
      toast.classList.remove('visible');
    }, 3200);
  }
})();
