// ============================================================
// CONFIGURAÇÃO DA API DO ABR-FGG
// ============================================================
// Produção: https://abr-fgg.vercel.app
// Desenvolvimento local: http://localhost:3000
// ============================================================

const APP_URL = 'https://abr-fgg.vercel.app';

function appUrl(path) {
  return `${APP_URL.replace(/\/+$/, '')}${path}`;
}

// ============================================================
// AUTH / SESSÃO
// ============================================================

async function login(email, password) {
  if (!email || !password) {
    throw new Error('Informe email e senha.');
  }

  const res = await fetch(appUrl('/api/collector/login'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password })
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || 'Login falhou.');
  }

  const session = {
    token: data.token,
    user_id: data.user.id,
    email: data.user.email
  };

  await chrome.storage.local.set({ session });
  return session.email;
}

async function getToken() {
  const { session } = await chrome.storage.local.get('session');

  if (!session?.token) {
    throw new Error('Conecte sua conta primeiro.');
  }

  return session.token;
}

async function logout() {
  try {
    const token = await getToken();
    await fetch(appUrl('/api/collector/logout'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` }
    });
  } finally {
    await chrome.storage.local.remove('session');
  }
}

// ============================================================
// SALVAR COLEÇÃO
// ============================================================

async function saveCollection(data) {
  if (!data) {
    throw new Error('Nenhum dado para salvar.');
  }

  const saved = [];

  if (data.driver && Object.keys(data.driver).length > 0) saved.push('piloto');
  if (data.car && Object.keys(data.car).length > 0) saved.push('carro');

  const raceParts = [];
  if (data.race && Object.keys(data.race).length > 0) raceParts.push('corrida');
  if (data.pha) raceParts.push('PHA');
  if (data.test && (data.test.temp != null || data.test.weather)) raceParts.push('teste');
  if (raceParts.length) saved.push(raceParts.join('+'));

  if (saved.length === 0) return { saved };

  const token = await getToken();
  const res = await fetch(appUrl('/api/collector/data'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`
    },
    body: JSON.stringify({ data })
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) await chrome.storage.local.remove('session');
    throw new Error(body.error || `Falha ao salvar (HTTP ${res.status}).`);
  }

  return { saved };
}

// ============================================================
// MENSAGENS
// ============================================================

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return false;

  // Retorna sessão atual
  if (msg.type === 'GET_SESSION') {
    chrome.storage.local
      .get('session')
      .then(({ session }) => {
        sendResponse({ session: session || null });
      })
      .catch((err) => {
        sendResponse({ error: err.message });
      });

    return true;
  }

  // Login
  if (msg.type === 'AUTH_LOGIN') {
    login(msg.email, msg.password)
      .then((email) => {
        sendResponse({ email });
      })
      .catch((err) => {
        sendResponse({ error: err.message });
      });

    return true;
  }

  // Logout
  if (msg.type === 'LOGOUT') {
    logout()
      .then(() => {
        sendResponse({ ok: true });
      })
      .catch((err) => {
        sendResponse({ error: err.message });
      });

    return true;
  }

  // Coleta dados da aba ativa
  if (msg.type === 'COLLECT_DATA') {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs?.[0];

      if (!tab) {
        sendResponse({ error: 'Nenhuma aba ativa.' });
        return;
      }

      chrome.tabs.sendMessage(tab.id, { type: 'COLLECT' }, (response) => {
        if (chrome.runtime.lastError) {
          sendResponse({
            error: 'Recarregue o gpro.net para ativar a extensão.'
          });
          return;
        }

        sendResponse(response);
      });
    });

    return true;
  }

  // Salva no Supabase
  if (msg.type === 'SAVE_COLLECTION') {
    saveCollection(msg.data)
      .then((result) => {
        sendResponse(result);
      })
      .catch((err) => {
        sendResponse({ error: err.message });
      });

    return true;
  }

  // Content script pronto
  if (msg.type === 'CONTENT_READY') {
    try {
      chrome.action.setBadgeText({ text: '✓' });
      chrome.action.setBadgeBackgroundColor({ color: '#22c55e' });

      setTimeout(() => {
        chrome.action.setBadgeText({ text: '' });
      }, 3000);
    } catch {
      // Ignora erro de badge
    }

    return false;
  }

  return false;
});