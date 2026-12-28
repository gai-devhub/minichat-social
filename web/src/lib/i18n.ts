/**
 * Web & Desktop 58-Language i18n Engine + Reversible DOM Auto-Translator
 * Mirrors mobile/i18n/translations.ts & mobile/i18n/uiPhrasebook.ts so web and
 * mobile share the exact same 58 languages (Ghanaian local, African, and global).
 */

export interface AppLanguageItem {
  id: string;
  label: string;
  native: string;
  region: 'Global' | 'Ghana' | 'Africa' | 'Europe' | 'Asia' | 'Middle East';
}

export const APP_LANGUAGES: AppLanguageItem[] = [
  // Global / UN Official
  { id: 'en', label: 'English (US)', native: 'English', region: 'Global' },
  { id: 'en-gb', label: 'English (UK)', native: 'English (UK)', region: 'Global' },
  { id: 'zh', label: 'Chinese (Mandarin)', native: '中文', region: 'Asia' },
  { id: 'es', label: 'Spanish', native: 'Español', region: 'Global' },
  { id: 'fr', label: 'French', native: 'Français', region: 'Global' },
  { id: 'ar', label: 'Arabic', native: 'العربية', region: 'Middle East' },
  { id: 'ru', label: 'Russian', native: 'Русский', region: 'Europe' },

  // Ghanaian Local Languages
  { id: 'tw', label: 'Twi (Asante / Akuapem)', native: 'Akan Twi', region: 'Ghana' },
  { id: 'fat', label: 'Fante', native: 'Mfantse', region: 'Ghana' },
  { id: 'ee', label: 'Ewe', native: 'Eʋegbe', region: 'Ghana' },
  { id: 'gaa', label: 'Ga', native: 'Gã', region: 'Ghana' },
  { id: 'dag', label: 'Dagbani', native: 'Dagbanli', region: 'Ghana' },
  { id: 'nzi', label: 'Nzema', native: 'Nzema', region: 'Ghana' },
  { id: 'gur', label: 'Frafra (Gurene)', native: 'Gurenɛ', region: 'Ghana' },

  // Major African Languages
  { id: 'sw', label: 'Swahili', native: 'Kiswahili', region: 'Africa' },
  { id: 'ha', label: 'Hausa', native: 'Hausa', region: 'Africa' },
  { id: 'yo', label: 'Yoruba', native: 'Yorùbá', region: 'Africa' },
  { id: 'ig', label: 'Igbo', native: 'Asụsụ Igbo', region: 'Africa' },
  { id: 'am', label: 'Amharic', native: 'አማርኛ', region: 'Africa' },
  { id: 'zu', label: 'Zulu', native: 'isiZulu', region: 'Africa' },
  { id: 'xh', label: 'Xhosa', native: 'isiXhosa', region: 'Africa' },
  { id: 'af', label: 'Afrikaans', native: 'Afrikaans', region: 'Africa' },
  { id: 'so', label: 'Somali', native: 'Soomaali', region: 'Africa' },
  { id: 'sn', label: 'Shona', native: 'chiShona', region: 'Africa' },
  { id: 'wo', label: 'Wolof', native: 'Wolof', region: 'Africa' },
  { id: 'rw', label: 'Kinyarwanda', native: 'Ikinyarwanda', region: 'Africa' },

  // Major Global & Asian Languages
  { id: 'hi', label: 'Hindi', native: 'हिन्दी', region: 'Asia' },
  { id: 'pt', label: 'Portuguese', native: 'Português', region: 'Global' },
  { id: 'bn', label: 'Bengali', native: 'বাংলা', region: 'Asia' },
  { id: 'ur', label: 'Urdu', native: 'اردو', region: 'Asia' },
  { id: 'id', label: 'Indonesian', native: 'Bahasa Indonesia', region: 'Asia' },
  { id: 'de', label: 'German', native: 'Deutsch', region: 'Europe' },
  { id: 'ja', label: 'Japanese', native: '日本語', region: 'Asia' },
  { id: 'ko', label: 'Korean', native: '한국어', region: 'Asia' },
  { id: 'it', label: 'Italian', native: 'Italiano', region: 'Europe' },
  { id: 'tr', label: 'Turkish', native: 'Türkçe', region: 'Middle East' },
  { id: 'vi', label: 'Vietnamese', native: 'Tiếng Việt', region: 'Asia' },
  { id: 'th', label: 'Thai', native: 'ไทย', region: 'Asia' },
  { id: 'fa', label: 'Persian (Farsi)', native: 'فارسی', region: 'Middle East' },
  { id: 'ms', label: 'Malay', native: 'Bahasa Melayu', region: 'Asia' },
  { id: 'fil', label: 'Filipino (Tagalog)', native: 'Filipino', region: 'Asia' },

  // Major European & Middle East Languages
  { id: 'nl', label: 'Dutch', native: 'Nederlands', region: 'Europe' },
  { id: 'pl', label: 'Polish', native: 'Polski', region: 'Europe' },
  { id: 'uk', label: 'Ukrainian', native: 'Українська', region: 'Europe' },
  { id: 'sv', label: 'Swedish', native: 'Svenska', region: 'Europe' },
  { id: 'no', label: 'Norwegian', native: 'Norsk', region: 'Europe' },
  { id: 'da', label: 'Danish', native: 'Dansk', region: 'Europe' },
  { id: 'fi', label: 'Finnish', native: 'Suomi', region: 'Europe' },
  { id: 'el', label: 'Greek', native: 'Ελληνικά', region: 'Europe' },
  { id: 'cs', label: 'Czech', native: 'Čeština', region: 'Europe' },
  { id: 'ro', label: 'Romanian', native: 'Română', region: 'Europe' },
  { id: 'hu', label: 'Hungarian', native: 'Magyar', region: 'Europe' },
  { id: 'he', label: 'Hebrew', native: 'עברית', region: 'Middle East' },

  // South Asian Languages
  { id: 'ta', label: 'Tamil', native: 'தமிழ்', region: 'Asia' },
  { id: 'te', label: 'Telugu', native: 'తెలుగు', region: 'Asia' },
  { id: 'mr', label: 'Marathi', native: 'मराठी', region: 'Asia' },
  { id: 'gu', label: 'Gujarati', native: 'ગુજરાતી', region: 'Asia' },
  { id: 'pa', label: 'Punjabi', native: 'ਪੰਜਾਬੀ', region: 'Asia' },
];

export function getLanguageById(code?: string): AppLanguageItem {
  return APP_LANGUAGES.find((l) => l.id === code) || APP_LANGUAGES[0];
}

export function getLanguageLabel(code?: string): string {
  return getLanguageById(code).label;
}

type LangMap = Record<string, string>;

const PHRASES: Record<string, LangMap> = {
  'chats': { fr: 'Discussions', es: 'Chats', de: 'Chats', pt: 'Conversas', it: 'Chat', ru: 'Чаты', ar: 'الدردشات', zh: '聊天', ja: 'チャット', ko: '채팅', hi: 'चैट', tr: 'Sohbetler', nl: 'Chats', tw: 'Nkɔmmɔ', fat: 'Nkɔmbɔ', ee: 'Dzeɖoɖowo', gaa: 'Sanegbaa', sw: 'Soga', ha: 'Hira', yo: 'Ifọrọwerọ' },
  'messages': { fr: 'Messages', es: 'Mensajes', de: 'Nachrichten', pt: 'Mensagens', it: 'Messaggi', ru: 'Сообщения', ar: 'الرسائل', zh: '消息', ja: 'メッセージ', ko: '메시지', hi: 'संदेश', tr: 'Mesajlar', nl: 'Berichten', tw: 'Nkrataa', ee: 'Gbedeasiwo', gaa: 'Saji', sw: 'Ujumbe', ha: 'Saƙonni', yo: 'Ifiranṣẹ' },
  'stories': { fr: 'Stories', es: 'Historias', de: 'Stories', pt: 'Stories', it: 'Storie', ru: 'Истории', ar: 'القصص', zh: '动态', ja: 'ストーリー', ko: '스토리', hi: 'स्टोरीज़', tr: 'Hikayeler', nl: 'Verhalen', tw: 'Nsɛm', ee: 'Ŋutinyawo', gaa: 'Saji', sw: 'Hadithi', ha: 'Labarai', yo: 'Itan' },
  'channels': { fr: 'Chaînes', es: 'Canales', de: 'Kanäle', pt: 'Canais', it: 'Canali', ru: 'Каналы', ar: 'القنوات', zh: '频道', ja: 'チャンネル', ko: '채널', hi: 'चैनल', tr: 'Kanallar', nl: 'Kanalen', tw: 'Akwan', ee: 'Mɔwo', gaa: 'Gbɛi', sw: 'Vituo', ha: 'Tashoshi', yo: 'Awọn ikanni' },
  'contacts': { fr: 'Contacts', es: 'Contactos', de: 'Kontakte', pt: 'Contatos', it: 'Contatti', ru: 'Контакты', ar: 'جهات الاتصال', zh: '联系人', ja: '連絡先', ko: '연락처', hi: 'संपर्क', tr: 'Kişiler', nl: 'Contacten', tw: 'Nnamfo', ee: 'Xɔlɔ̃wo', gaa: 'Nanemɛi', sw: 'Anwani', ha: 'Abokai', yo: 'Awọn olubasọrọ' },
  'groups': { fr: 'Groupes', es: 'Grupos', de: 'Gruppen', pt: 'Grupos', it: 'Gruppi', ru: 'Группы', ar: 'المجموعات', zh: '群组', ja: 'グループ', ko: '그룹', tw: 'Akuw', sw: 'Vikundi', ha: 'Ƙungiyoyi' },
  'settings': { fr: 'Paramètres', es: 'Ajustes', de: 'Einstellungen', pt: 'Configurações', it: 'Impostazioni', ru: 'Настройки', ar: 'الإعدادات', zh: '设置', ja: '設定', ko: '설정', hi: 'सेटिंग्स', tr: 'Ayarlar', nl: 'Instellingen', tw: 'Nhyehyɛe', sw: 'Mipangilio', ha: 'Saituna' },
  'appearance': { fr: 'Apparence', es: 'Apariencia', de: 'Darstellung', pt: 'Aparência', it: 'Aspetto', ru: 'Оформление', ar: 'المظهر', zh: '外观', ja: '外観', ko: '화면 및 테마', tw: 'Ahosiesie', sw: 'Mwonekano', ha: 'Kamanni' },
  'notifications': { fr: 'Notifications', es: 'Notificaciones', de: 'Benachrichtigungen', pt: 'Notificações', it: 'Notifiche', ru: 'Уведомления', ar: 'الإشعارات', zh: '通知', ja: '通知', ko: '알림', tw: 'Amanneɛbɔ', sw: 'Arifa', ha: 'Sanarwa' },
  'language': { fr: 'Langue', es: 'Idioma', de: 'Sprache', pt: 'Idioma', it: 'Lingua', ru: 'Язык', ar: 'اللغة', zh: '语言', ja: '言語', ko: '언어', hi: 'भाषा', tr: 'Dil', nl: 'Taal', tw: 'Kasa', ee: 'Gbe', gaa: 'Wiemɔ', sw: 'Lugha', ha: 'Harshe', yo: 'Ede' },
  'display language': { fr: 'Langue d’affichage', es: 'Idioma de visualización', de: 'Anzeigesprache', pt: 'Idioma de exibição', ar: 'لغة العرض', zh: '显示语言', tw: 'Kasa a Ɛda Adi', sw: 'Lugha ya kuonyesha' },
  'privacy': { fr: 'Confidentialité', es: 'Privacidad', de: 'Datenschutz', pt: 'Privacidade', it: 'Privacy', ru: 'Конфиденциальность', ar: 'الخصوصية', zh: '隐私', tw: 'Kokoam', sw: 'Faragha' },
  'privacy settings': { fr: 'Confidentialité', es: 'Privacidad', de: 'Datenschutz', pt: 'Privacidade', ar: 'إعدادات الخصوصية', zh: '隐私设置', tw: 'Kokoam Nhyehyɛe', sw: 'Mipangilio ya faragha' },
  'chat backup': { fr: 'Sauvegarde des chats', es: 'Copia de seguridad', de: 'Chat-Backup', pt: 'Backup de conversas', ar: 'نسخ احتياطي للدردشة', zh: '聊天备份', tw: 'Nkɔmmɔ Sie' },
  'connected accounts': { fr: 'Comptes connectés', es: 'Cuentas conectadas', de: 'Verbundene Konten', pt: 'Contas conectadas', ar: 'الحسابات المرتبطة', zh: '已关联账号', tw: 'Akawnt a Wɔabata Ho' },
  'linked devices': { fr: 'Appareils connectés', es: 'Dispositivos vinculados', de: 'Verknüpfte Geräte', pt: 'Dispositivos conectados', ar: 'الأجهزة المرتبطة', zh: '已关联设备', tw: 'Afiri a Wɔabata Ho' },
  'active sessions': { fr: 'Sessions actives', es: 'Sesiones activas', de: 'Aktive Sitzungen', pt: 'Sessões ativas', ar: 'الجلسات النشطة', zh: '活跃会话' },
  'my profile': { fr: 'Mon profil', es: 'Mi perfil', de: 'Mein Profil', pt: 'Meu perfil', ar: 'ملفي الشخصي', zh: '个人资料', tw: 'Me Ho Nsɛm', sw: 'Wasifu Wangu' },
  'edit profile': { fr: 'Modifier le profil', es: 'Editar perfil', de: 'Profil bearbeiten', pt: 'Editar perfil', ar: 'تعديل الملف الشخصي', zh: '编辑资料', tw: 'Sesa wo ho nsɛm', sw: 'Hariri wasifu' },
  'sign out': { fr: 'Se déconnecter', es: 'Cerrar sesión', de: 'Abmelden', pt: 'Sair', ar: 'تسجيل الخروج', zh: '退出登录', tw: 'Pue fi mu', sw: 'Ondoka', ha: 'Fita' },
  'sign in': { fr: 'Se connecter', es: 'Iniciar sesión', de: 'Anmelden', pt: 'Entrar', ar: 'تسجيل الدخول', zh: '登录', tw: 'Wura mu', sw: 'Ingia', ha: 'Shiga' },
  'welcome to minichat': { fr: 'Bienvenue sur MiniChat', es: 'Bienvenido a MiniChat', de: 'Willkommen bei MiniChat', pt: 'Bem-vindo ao MiniChat', ar: 'مرحبًا بك في MiniChat', zh: '欢迎使用 MiniChat', tw: 'Akwaaba ba MiniChat', ee: 'Woezɔ va MiniChat', gaa: 'Ojekoo kɛba MiniChat', sw: 'Karibu MiniChat', ha: 'Barka da zuwa MiniChat', yo: 'Kaabọ si MiniChat' },
  'new channel': { fr: 'Nouvelle chaîne', es: 'Nuevo canal', de: 'Neuer Kanal', pt: 'Novo canal', ar: 'قناة جديدة', zh: '新建频道', tw: 'Kwan Foforo', sw: 'Kituo Kipya' },
  'new group': { fr: 'Nouveau groupe', es: 'Nuevo grupo', de: 'Neue Gruppe', pt: 'Novo grupo', ar: 'مجموعة جديدة', zh: '新建群组', tw: 'Kuw Foforo', sw: 'Kikundi Kipya' },
  'cancel': { fr: 'Annuler', es: 'Cancelar', de: 'Abbrechen', pt: 'Cancelar', ar: 'إلغاء', zh: '取消', tw: 'Twam', sw: 'Ghairi' },
  'save': { fr: 'Enregistrer', es: 'Guardar', de: 'Speichern', pt: 'Salvar', ar: 'حفظ', zh: '保存', tw: 'Sie', sw: 'Hifadhi' },
  'done': { fr: 'Terminé', es: 'Listo', de: 'Fertig', pt: 'Concluir', ar: 'تم', zh: '完成', tw: 'Awie', sw: 'Imekamilika' },
  'connect': { fr: 'Connecter', es: 'Conectar', de: 'Verbinden', pt: 'Conectar', ar: 'ربط', zh: '连接', tw: 'Bata ho', sw: 'Unganisha' },
  'disconnect': { fr: 'Déconnecter', es: 'Desconectar', de: 'Trennen', pt: 'Desconectar', ar: 'فصل', zh: '断开', tw: 'Twa mu', sw: 'Tenganisha' },
  'not connected': { fr: 'Non connecté', es: 'No conectado', de: 'Nicht verbunden', pt: 'Não conectado', ar: 'غير متصل', zh: '未连接', tw: 'Ɛmmataa ho' },
  'all': { fr: 'Tous', es: 'Todos', de: 'Alle', pt: 'Todos', ar: 'الكل', zh: '全部', tw: 'Nyinaa', sw: 'Zote' },
  'unread': { fr: 'Non lus', es: 'No leídos', de: 'Ungelesen', pt: 'Não lidas', ar: 'غير مقروء', zh: '未读', tw: 'Wɔnkanee', sw: 'Hazijasomwa' },
  'display': { fr: 'Affichage', es: 'Pantalla', de: 'Anzeige', pt: 'Tela', ar: 'العرض', zh: '显示', tw: 'Animu', sw: 'Onyesho' },
  'performance': { fr: 'Performance', es: 'Rendimiento', de: 'Leistung', pt: 'Desempenho', ar: 'الأداء', zh: '性能' },
  'accessibility': { fr: 'Accessibilité', es: 'Accesibilidad', de: 'Barrierefreiheit', pt: 'Acessibilidade', ar: 'إمكانية الوصول', zh: '辅助功能' },
  'storage': { fr: 'Stockage', es: 'Almacenamiento', de: 'Speicher', pt: 'Armazenamento', ar: 'التخزين', zh: '存储' },
  'shared media': { fr: 'Médias partagés', es: 'Archivos compartidos', de: 'Geteilte Medien', pt: 'Mídia compartilhada', ar: 'الوسائط المشتركة', zh: '共享媒体', tw: 'Mfonini a Wɔakyɛ' },
  'permissions': { fr: 'Autorisations', es: 'Permisos', de: 'Berechtigungen', pt: 'Permissões', ar: 'الأذونات', zh: '权限', tw: 'Tumi', sw: 'Ruhusa' },
  'invite link': { fr: 'Lien d’invitation', es: 'Enlace de invitación', de: 'Einladungslink', pt: 'Link de convite', ar: 'رابط الدعوة', zh: '邀请链接', tw: 'Nsafrɛ Kwan' },
  'write a message...': { fr: 'Écrire un message...', es: 'Escribe un mensaje...', de: 'Nachricht schreiben...', pt: 'Escreva uma mensagem...', ar: 'اكتب رسالة...', zh: '输入消息...', tw: 'Kyerɛw asɛm...', sw: 'Andika ujumbe...' },
  'search...': { fr: 'Rechercher...', es: 'Buscar...', de: 'Suchen...', pt: 'Pesquisar...', ar: 'بحث...', zh: '搜索...', tw: 'Hwehwɛ...', sw: 'Tafuta...' },
  'search languages...': { fr: 'Rechercher une langue...', es: 'Buscar idiomas...', de: 'Sprachen suchen...', pt: 'Pesquisar idiomas...', ar: 'البحث عن اللغات...', zh: '搜索语言...', tw: 'Hwehwɛ kasa...' },
  'private chats': { fr: 'Discussions privées', es: 'Chats privados', de: 'Private Chats', pt: 'Conversas privadas', ar: 'الدردشات الخاصة', zh: '私聊' },
  'in-app sounds': { fr: 'Sons dans l’app', es: 'Sonidos en la app', de: 'In-App-Töne', pt: 'Sons no app', ar: 'أصوات التطبيق', zh: '应用内提示音' },
  'in-app preview': { fr: 'Aperçu dans l’app', es: 'Vista previa en la app', de: 'In-App-Vorschau', pt: 'Prévia no app', ar: 'معاينة داخل التطبيق', zh: '应用内预览' },
  'reset all notifications': { fr: 'Réinitialiser les notifications', es: 'Restablecer notificaciones', de: 'Benachrichtigungen zurücksetzen', pt: 'Redefinir notificações', ar: 'إعادة تعيين الإشعارات', zh: '重置所有通知' },
};

function isAllCaps(text: string): boolean {
  const letters = text.replace(/[^A-Za-z]/g, '');
  return letters.length >= 2 && letters === letters.toUpperCase();
}

export function translateUiText(language: string, raw: string): string {
  if (!raw || !language) return raw;
  const lang = language.toLowerCase();
  if (lang === 'en' || lang === 'en-gb') return raw;

  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 140) return raw;
  if (
    trimmed.startsWith('@') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('+') ||
    /^[\d\s:./%-]+$/.test(trimmed)
  ) {
    return raw;
  }

  let core = trimmed;
  let suffix = '';
  if (core.endsWith(' *')) {
    core = core.slice(0, -2).trim();
    suffix = ' *';
  } else if (core.endsWith('*') && core.length > 1) {
    core = core.slice(0, -1).trim();
    suffix = ' *';
  } else if (core.endsWith(':') && core.length > 1) {
    core = core.slice(0, -1).trim();
    suffix = ':';
  }

  const key = core.replace(/\s+/g, ' ').toLowerCase();
  const entry = PHRASES[key];
  if (!entry) return raw;
  const translated = entry[lang];
  if (!translated) return raw;

  const formatted = isAllCaps(core) ? translated.toUpperCase() : translated;
  const lead = raw.slice(0, raw.indexOf(trimmed));
  const trail = raw.slice(raw.indexOf(trimmed) + trimmed.length);
  return `${lead}${formatted}${suffix}${trail}`;
}

const originalTextMap = new WeakMap<Text, string>();
const originalPlaceholderMap = new WeakMap<Element, string>();

const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'NOSCRIPT', 'TEXTAREA']);

function shouldSkipElement(el: Element | null): boolean {
  if (!el) return true;
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (el.closest('[data-no-translate], .msg-body, .msg-text, .bubble-text')) return true;
  return false;
}

function applyTranslationToSubtree(root: Node, language: string) {
  const isEnglish = !language || language === 'en' || language === 'en-gb';

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let node: Text | null = walker.nextNode() as Text | null;
  while (node) {
    const parent = node.parentElement;
    if (!shouldSkipElement(parent)) {
      let base = originalTextMap.get(node);
      if (base === undefined) {
        base = node.nodeValue || '';
        originalTextMap.set(node, base);
      }
      const next = isEnglish ? base : translateUiText(language, base);
      if (node.nodeValue !== next) {
        node.nodeValue = next;
      }
    }
    node = walker.nextNode() as Text | null;
  }

  if (root instanceof Element || root instanceof Document) {
    const inputs = root.querySelectorAll('input[placeholder], textarea[placeholder]');
    inputs.forEach((el) => {
      if (el.closest('[data-no-translate]')) return;
      let base = originalPlaceholderMap.get(el);
      if (base === undefined) {
        base = el.getAttribute('placeholder') || '';
        originalPlaceholderMap.set(el, base);
      }
      const next = isEnglish ? base : translateUiText(language, base);
      if (el.getAttribute('placeholder') !== next) {
        el.setAttribute('placeholder', next);
      }
    });
  }
}

export function installWebDomTranslator(language: string): () => void {
  if (typeof document === 'undefined' || !document.body) return () => {};
  document.documentElement.lang = language || 'en';
  document.documentElement.dir = language === 'ar' || language === 'he' || language === 'ur' || language === 'fa' ? 'rtl' : 'ltr';

  let applying = false;
  const run = (target: Node) => {
    if (applying) return;
    applying = true;
    try {
      applyTranslationToSubtree(target, language);
    } finally {
      applying = false;
    }
  };

  run(document.body);

  if (language === 'en' || language === 'en-gb') {
    return () => {};
  }

  let rafId: number | null = null;
  const pendingNodes = new Set<Node>();

  const flush = () => {
    rafId = null;
    if (pendingNodes.size === 0) return;
    const batch = Array.from(pendingNodes);
    pendingNodes.clear();
    for (const n of batch) {
      if (n.isConnected) run(n);
    }
  };

  const observer = new MutationObserver((mutations) => {
    if (applying) return;
    for (const m of mutations) {
      if (m.type === 'childList') {
        m.addedNodes.forEach((n) => pendingNodes.add(n));
      }
    }
    if (pendingNodes.size > 0 && rafId === null) {
      rafId = window.requestAnimationFrame(flush);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  return () => {
    observer.disconnect();
    if (rafId !== null) window.cancelAnimationFrame(rafId);
    pendingNodes.clear();
  };
}
