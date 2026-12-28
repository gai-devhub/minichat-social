/**
 * Global UI Phrasebook Translator
 * Automatically translates known UI labels, modal headers, buttons, section titles,
 * and input placeholders across the entire app via ThemedText & ThemedTextInput,
 * while leaving user-generated content (messages, names, @handles, URLs) untouched.
 */

type LangMap = Record<string, string>;

// Phrase dictionary keyed by normalized lowercase English text (without trailing * or :)
const PHRASES: Record<string, LangMap> = {
  // ── Common Buttons & Actions ─────────────────────────────────────────
  'cancel': { fr: 'Annuler', es: 'Cancelar', de: 'Abbrechen', pt: 'Cancelar', it: 'Annulla', ru: 'Отмена', ar: 'إلغاء', zh: '取消', ja: 'キャンセル', ko: '취소', hi: 'रद्द करें', tr: 'İptal', nl: 'Annuleren', tw: 'Twam', sw: 'Ghairi', ha: 'Soke', yo: 'Fagilee' },
  'save': { fr: 'Enregistrer', es: 'Guardar', de: 'Speichern', pt: 'Salvar', it: 'Salva', ru: 'Сохранить', ar: 'حفظ', zh: '保存', ja: '保存', ko: '저장', hi: 'सहेजें', tr: 'Kaydet', nl: 'Opslaan', tw: 'Sie', sw: 'Hifadhi', ha: 'Ajiye', yo: 'Fipamọ' },
  'done': { fr: 'Terminé', es: 'Listo', de: 'Fertig', pt: 'Concluir', it: 'Fatto', ru: 'Готово', ar: 'تم', zh: '完成', ja: '完了', ko: '완료', hi: 'हो गया', tr: 'Bitti', nl: 'Klaar', tw: 'Awie', sw: 'Imekamilika', ha: 'An gama', yo: 'Ti pari' },
  'add': { fr: 'Ajouter', es: 'Añadir', de: 'Hinzufügen', pt: 'Adicionar', it: 'Aggiungi', ru: 'Добавить', ar: 'إضافة', zh: '添加', ja: '追加', ko: '추가', hi: 'जोड़ें', tr: 'Ekle', nl: 'Toevoegen', tw: 'Fa ka ho', sw: 'Ongeza', ha: 'Ƙara', yo: 'Fi kun' },
  'remove': { fr: 'Retirer', es: 'Eliminar', de: 'Entfernen', pt: 'Remover', it: 'Rimuovi', ru: 'Удалить', ar: 'إزالة', zh: '移除', ja: '削除', ko: '제거', hi: 'हटाएं', tr: 'Kaldır', nl: 'Verwijderen', tw: 'Yi fi hɔ', sw: 'Ondoa', ha: 'Cire', yo: 'Yọ kuro' },
  'delete': { fr: 'Supprimer', es: 'Eliminar', de: 'Löschen', pt: 'Excluir', it: 'Elimina', ru: 'Удалить', ar: 'حذف', zh: '删除', ja: '削除', ko: '삭제', hi: 'हटाएं', tr: 'Sil', nl: 'Verwijderen', tw: 'Pepa', sw: 'Futa', ha: 'Share', yo: 'Paarẹ' },
  'update': { fr: 'Mettre à jour', es: 'Actualizar', de: 'Aktualisieren', pt: 'Atualizar', it: 'Aggiorna', ru: 'Обновить', ar: 'تحديث', zh: '更新', ja: '更新', ko: '업데이트', hi: 'अपडेट करें', tr: 'Güncelle', nl: 'Bijwerken', tw: 'Sesa', sw: 'Sasisha', ha: 'Sabunta' },
  'share': { fr: 'Partager', es: 'Compartir', de: 'Teilen', pt: 'Compartilhar', it: 'Condividi', ru: 'Поделиться', ar: 'مشاركة', zh: '分享', ja: '共有', ko: '공유', hi: 'शेयर करें', tr: 'Paylaş', nl: 'Delen', tw: 'Kyɛ', sw: 'Shiriki', ha: 'Raba', yo: 'Pin' },
  'copy': { fr: 'Copier', es: 'Copiar', de: 'Kopieren', pt: 'Copiar', it: 'Copia', ru: 'Копировать', ar: 'نسخ', zh: '复制', ja: 'コピー', ko: '복사', hi: 'कॉपी करें', tr: 'Kopyala', nl: 'Kopiëren', tw: 'Fa', sw: 'Nakili', ha: 'Kwafa' },
  'copied': { fr: 'Copié', es: 'Copiado', de: 'Kopiert', pt: 'Copiado', it: 'Copiato', ru: 'Скопировано', ar: 'تم النسخ', zh: '已复制', ja: 'コピー済み', ko: '복사됨', tw: 'Afa', sw: 'Imenakiliwa' },
  'generate': { fr: 'Générer', es: 'Generar', de: 'Erstellen', pt: 'Gerar', it: 'Genera', ru: 'Создать', ar: 'إنشاء', zh: '生成', ja: '生成', ko: '생성', tw: 'Yɛ foforo', sw: 'Tengeneza' },
  'regenerate': { fr: 'Régénérer', es: 'Regenerar', de: 'Neu erstellen', pt: 'Regerar', it: 'Rigenera', ru: 'Обновить', ar: 'إعادة إنشاء', zh: '重新生成', ja: '再生成', ko: '재생성', tw: 'San yɛ', sw: 'Tengeneza upya' },
  'invite': { fr: 'Inviter', es: 'Invitar', de: 'Einladen', pt: 'Convidar', it: 'Invita', ru: 'Пригласить', ar: 'دعوة', zh: '邀请', ja: '招待', ko: '초대', hi: 'आमंत्रित करें', tr: 'Davet et', nl: 'Uitnodigen', tw: 'To nsa frɛ', sw: 'Alika', ha: 'Gayyata' },
  'yes': { fr: 'Oui', es: 'Sí', de: 'Ja', pt: 'Sim', it: 'Sì', ru: 'Да', ar: 'نعم', zh: '是', ja: 'はい', ko: '예', tw: 'Aane', sw: 'Ndiyo', ha: 'Ee' },
  'no': { fr: 'Non', es: 'No', de: 'Nein', pt: 'Não', it: 'No', ru: 'Нет', ar: 'لا', zh: '否', ja: 'いいえ', ko: '아니요', tw: 'Daabi', sw: 'Hapana', ha: 'A’a' },
  'close': { fr: 'Fermer', es: 'Cerrar', de: 'Schließen', pt: 'Fechar', it: 'Chiudi', ru: 'Закрыть', ar: 'إغلاق', zh: '关闭', ja: '閉じる', ko: '닫기', tw: 'To mu', sw: 'Funga' },
  'next': { fr: 'Suivant', es: 'Siguiente', de: 'Weiter', pt: 'Próximo', it: 'Avanti', ru: 'Далее', ar: 'التالي', zh: '下一步', ja: '次へ', ko: '다음', tw: 'Toa so', sw: 'Inayofuata' },
  'back': { fr: 'Retour', es: 'Atrás', de: 'Zurück', pt: 'Voltar', it: 'Indietro', ru: 'Назад', ar: 'رجوع', zh: '返回', ja: '戻る', ko: '뒤로', tw: 'San akyi', sw: 'Rudi' },
  'skip': { fr: 'Ignorer', es: 'Omitir', de: 'Überspringen', pt: 'Pular', it: 'Salta', ru: 'Пропустить', ar: 'تخطي', zh: '跳过', ja: 'スキップ', ko: '건너뛰기', tw: 'Tra', sw: 'Ruka' },
  'continue': { fr: 'Continuer', es: 'Continuar', de: 'Fortfahren', pt: 'Continuar', it: 'Continua', ru: 'Продолжить', ar: 'متابعة', zh: '继续', ja: '続行', ko: '계속', tw: 'Toa so', sw: 'Endelea' },
  'clear': { fr: 'Effacer', es: 'Limpiar', de: 'Leeren', pt: 'Limpar', it: 'Cancella', ru: 'Очистить', ar: 'مسح', zh: '清除', ja: '消去', ko: '지우기', tw: 'Pepa', sw: 'Futa' },
  'reset': { fr: 'Réinitialiser', es: 'Restablecer', de: 'Zurücksetzen', pt: 'Redefinir', it: 'Ripristina', ru: 'Сбросить', ar: 'إعادة تعيين', zh: '重置', ja: 'リセット', ko: '초기화', tw: 'San hyɛ ase', sw: 'Weka upya' },
  'connect': { fr: 'Connecter', es: 'Conectar', de: 'Verbinden', pt: 'Conectar', it: 'Connetti', ru: 'Подключить', ar: 'ربط', zh: '连接', ja: '接続', ko: '연결', tw: 'Bata ho', sw: 'Unganisha' },
  'disconnect': { fr: 'Déconnecter', es: 'Desconectar', de: 'Trennen', pt: 'Desconectar', it: 'Disconnetti', ru: 'Отключить', ar: 'فصل', zh: '断开', ja: '切断', ko: '연결 해제', tw: 'Twa mu', sw: 'Tenganisha' },
  'mute': { fr: 'Muet', es: 'Silenciar', de: 'Stumm', pt: 'Silenciar', it: 'Silenzia', ru: 'Без звука', ar: 'كتم', zh: '静音', ja: 'ミュート', ko: '음소거', tw: 'Mua ano', sw: 'Nyamazisha' },
  'unmute': { fr: 'Réactiver', es: 'Activar sonido', de: 'Ton an', pt: 'Ativar som', it: 'Riattiva', ru: 'Вкл. звук', ar: 'إلغاء الكتم', zh: '取消静音', ja: 'ミュート解除', ko: '음소거 해제', tw: 'Bue ano', sw: 'Washa sauti' },
  'see all': { fr: 'Tout voir', es: 'Ver todo', de: 'Alle ansehen', pt: 'Ver tudo', it: 'Vedi tutto', ru: 'Все', ar: 'عرض الكل', zh: '查看全部', ja: 'すべて見る', ko: '모두 보기', tw: 'Hwɛ nyinaa', sw: 'Ona zote' },
  'browse all': { fr: 'Tout parcourir', es: 'Explorar todo', de: 'Alle durchsuchen', pt: 'Explorar tudo', it: 'Sfoglia tutto', ru: 'Обзор', ar: 'تصفح الكل', zh: '浏览全部', ja: 'すべて表示', ko: '모두 탐색', tw: 'Hwehwɛ nyinaa', sw: 'Vinjari zote' },
  'explore': { fr: 'Explorer', es: 'Explorar', de: 'Entdecken', pt: 'Explorar', it: 'Esplora', ru: 'Обзор', ar: 'استكشاف', zh: '探索', ja: '探索', ko: '탐색', tw: 'Hwehwɛ', sw: 'Gundua' },
  '+ new': { fr: '+ Nouveau', es: '+ Nuevo', de: '+ Neu', pt: '+ Novo', it: '+ Nuovo', ru: '+ Новый', ar: '+ جديد', zh: '+ 新建', ja: '+ 新規', ko: '+ 새로 만들기', tw: '+ Foforo', sw: '+ Mpya' },
  'settings': { fr: 'Paramètres', es: 'Ajustes', de: 'Einstellungen', pt: 'Configurações', it: 'Impostazioni', ru: 'Настройки', ar: 'الإعدادات', zh: '设置', ja: '設定', ko: '설정', hi: 'सेटिंग्स', tr: 'Ayarlar', nl: 'Instellingen', tw: 'Nhyehyɛe', sw: 'Mipangilio', ha: 'Saituna' },
  'optional': { fr: 'optionnel', es: 'opcional', de: 'optional', pt: 'opcional', it: 'opzionale', ru: 'необязательно', ar: 'اختياري', zh: '可选', ja: '任意', ko: '선택', tw: 'ɛnyɛ nhyɛ', sw: 'hiari' },
  '(optional)': { fr: '(optionnel)', es: '(opcional)', de: '(optional)', pt: '(opcional)', it: '(opzionale)', ru: '(необязательно)', ar: '(اختياري)', zh: '(可选)', ja: '(任意)', ko: '(선택)', tw: '(ɛnyɛ nhyɛ)', sw: '(hiari)' },

  // ── New Channel & New Group Modals ───────────────────────────────────
  'new channel': { fr: 'Nouvelle chaîne', es: 'Nuevo canal', de: 'Neuer Kanal', pt: 'Novo canal', it: 'Nuovo canale', ru: 'Новый канал', ar: 'قناة جديدة', zh: '新建频道', ja: '新しいチャンネル', ko: '새 채널', hi: 'नया चैनल', tr: 'Yeni Kanal', nl: 'Nieuw kanaal', tw: 'Kwan Foforo', sw: 'Kituo Kipya', ha: 'Sabuwar Tasha' },
  'new group': { fr: 'Nouveau groupe', es: 'Nuevo grupo', de: 'Neue Gruppe', pt: 'Novo grupo', it: 'Nuovo gruppo', ru: 'Новая группа', ar: 'مجموعة جديدة', zh: '新建群组', ja: '新しいグループ', ko: '새 그룹', hi: 'नया ग्रुप', tr: 'Yeni Grup', nl: 'Nieuwe groep', tw: 'Kuw Foforo', sw: 'Kikundi Kipya', ha: 'Sabuwar Ƙungiya' },
  'add cover': { fr: 'Ajouter couverture', es: 'Añadir portada', de: 'Titelbild', pt: 'Adicionar capa', it: 'Aggiungi copertina', ru: 'Обложка', ar: 'إضافة غلاف', zh: '添加封面', ja: 'カバーを追加', ko: '커버 추가', tw: 'Fa akyi mfonini ka ho', sw: 'Ongeza jalada', ha: 'Ƙara murfi' },
  'change cover': { fr: 'Changer couverture', es: 'Cambiar portada', de: 'Titelbild ändern', pt: 'Alterar capa', it: 'Cambia copertina', ru: 'Сменить обложку', ar: 'تغيير الغلاف', zh: '更换封面', ja: 'カバーを変更', ko: '커버 변경', tw: 'Sesa akyi mfonini', sw: 'Badilisha jalada' },
  'channel name': { fr: 'Nom de la chaîne', es: 'Nombre del canal', de: 'Kanalname', pt: 'Nome do canal', it: 'Nome del canale', ru: 'Название канала', ar: 'اسم القناة', zh: '频道名称', ja: 'チャンネル名', ko: '채널 이름', tw: 'Kwan Din', sw: 'Jina la kituo', ha: 'Sunan tasha' },
  'group name': { fr: 'Nom du groupe', es: 'Nombre del grupo', de: 'Gruppenname', pt: 'Nome do grupo', it: 'Nome del gruppo', ru: 'Название группы', ar: 'اسم المجموعة', zh: '群组名称', ja: 'グループ名', ko: '그룹 이름', tw: 'Kuw Din', sw: 'Jina la kikundi', ha: 'Sunan ƙungiya' },
  'public @handle (optional)': { fr: '@Identifiant public (optionnel)', es: '@Usuario público (opcional)', de: 'Öffentliches @Handle (optional)', pt: '@Usuário público (opcional)', it: '@Handle pubblico (opzionale)', ru: 'Публичный @ник (необяз.)', ar: 'المعرّف العام @ (اختياري)', zh: '公开 @用户名 (可选)', ja: '公開 @ハンドル (任意)', ko: '공개 @핸들 (선택)', tw: 'Amansan @din (ɛnyɛ nhyɛ)', sw: '@Jina la umma (hiari)' },
  'public @handle': { fr: '@Identifiant public', es: '@Usuario público', de: 'Öffentliches @Handle', pt: '@Usuário público', it: '@Handle pubblico', ru: 'Публичный @ник', ar: 'المعرّف العام @', zh: '公开 @用户名', ja: '公開 @ハンドル', ko: '공개 @핸들', tw: 'Amansan @din', sw: '@Jina la umma' },
  'category': { fr: 'Catégorie', es: 'Categoría', de: 'Kategorie', pt: 'Categoria', it: 'Categoria', ru: 'Категория', ar: 'الفئة', zh: '分类', ja: 'カテゴリー', ko: '카테고리', tw: 'Akuw', sw: 'Kategoria', ha: 'Rukuni' },
  'description (optional)': { fr: 'Description (optionnel)', es: 'Descripción (opcional)', de: 'Beschreibung (optional)', pt: 'Descrição (opcional)', it: 'Descrizione (opzionale)', ru: 'Описание (необязательно)', ar: 'الوصف (اختياري)', zh: '简介 (可选)', ja: '説明 (任意)', ko: '설명 (선택)', tw: 'Nkyerɛkyerɛmu (ɛnyɛ nhyɛ)', sw: 'Maelezo (hiari)' },
  'description': { fr: 'Description', es: 'Descripción', de: 'Beschreibung', pt: 'Descrição', it: 'Descrizione', ru: 'Описание', ar: 'الوصف', zh: '简介', ja: '説明', ko: '설명', tw: 'Nkyerɛkyerɛmu', sw: 'Maelezo' },
  'what will you broadcast here? add a short description...': { fr: 'Que diffuserez-vous ici ? Ajoutez une courte description...', es: '¿Qué transmitirás aquí? Añade una breve descripción...', de: 'Was möchtest du hier teilen? Füge eine kurze Beschreibung hinzu...', pt: 'O que você vai transmitir aqui? Adicione uma breve descrição...', ar: 'ماذا ستبث هنا؟ أضف وصفًا قصيرًا...', zh: '你打算在这里发布什么？添加简短描述...', tw: 'Dɛn na wobɛbɔ dawuru wɔ ha? Kyerɛw ho asɛm tiawa...', sw: 'Utatangaza nini hapa? Ongeza maelezo mafupi...' },
  'what is this group about? add a short description...': { fr: 'De quoi parle ce groupe ? Ajoutez une courte description...', es: '¿De qué trata este grupo? Añade una breve descripción...', de: 'Worum geht es in dieser Gruppe? Füge eine Beschreibung hinzu...', pt: 'Sobre o que é este grupo? Adicione uma breve descrição...', ar: 'ما موضوع هذه المجموعة؟ أضف وصفًا قصيرًا...', zh: '这个群组是关于什么的？添加简短描述...', tw: 'Kuw yi fa dɛn ho? Kyerɛw ho asɛm tiawa...', sw: 'Kikundi hiki kinahusu nini? Ongeza maelezo mafupi...' },
  'you will be the group admin and can manage members, invite links, and permissions.': { fr: 'Vous serez administrateur du groupe et pourrez gérer les membres, liens d’invitation et autorisations.', es: 'Serás el administrador del grupo y podrás gestionar miembros, enlaces de invitación y permisos.', de: 'Du wirst Gruppenadmin und kannst Mitglieder, Einladungslinks und Berechtigungen verwalten.', pt: 'Você será o administrador do grupo e poderá gerenciar membros, links e permissões.', ar: 'ستكون مسؤول المجموعة ويمكنك إدارة الأعضاء وروابط الدعوة والأذونات.', zh: '你将成为群组管理员，可管理成员、邀请链接和权限。', tw: 'Wobɛyɛ kuw yi sohwɛfo na wobetumi ahwɛ emufo, nsafrɛ kwan ne tumi so.', sw: 'Utakuwa msimamizi wa kikundi na unaweza kudhibiti wanachama, viungo na ruhusa.' },
  'e.g. design updates': { fr: 'ex. Actualités Design', es: 'ej. Novedades de Diseño', de: 'z. B. Design-Updates', pt: 'ex. Novidades de Design', ar: 'مثال: أخبار التصميم', zh: '例如：设计更新', tw: 'nhwɛso: Mfonini Nsɛm' },
  'e.g. weekend squad': { fr: 'ex. Équipe du week-end', es: 'ej. Grupo del fin de semana', de: 'z. B. Wochenend-Crew', pt: 'ex. Turma do fim de semana', ar: 'مثال: أصدقاء العطلة', zh: '例如：周末小队', tw: 'nhwɛso: Nnamfo Kuw' },
  'tech': { fr: 'Tech', es: 'Tecnología', de: 'Technik', pt: 'Tecnologia', ru: 'Технологии', ar: 'تقنية', zh: '科技', ja: 'テック', ko: '테크', tw: 'Mfididwuma' },
  'news': { fr: 'Actualités', es: 'Noticias', de: 'Nachrichten', pt: 'Notícias', it: 'Notizie', ru: 'Новости', ar: 'أخبار', zh: '新闻', ja: 'ニュース', ko: '뉴스', tw: 'Amanneɛbɔ', sw: 'Habari' },
  'lifestyle': { fr: 'Style de vie', es: 'Estilo de vida', de: 'Lifestyle', pt: 'Estilo de vida', ru: 'Стиль жизни', ar: 'أسلوب حياة', zh: '生活', ja: 'ライフスタイル', ko: '라이프스타일', tw: 'Asetena' },
  'music': { fr: 'Musique', es: 'Música', de: 'Musik', pt: 'Música', it: 'Musica', ru: 'Музыка', ar: 'موسيقى', zh: '音乐', ja: '音楽', ko: '음악', tw: 'Nnwom', sw: 'Muziki' },
  'education': { fr: 'Éducation', es: 'Educación', de: 'Bildung', pt: 'Educação', it: 'Istruzione', ru: 'Образование', ar: 'تعليم', zh: '教育', ja: '教育', ko: '교육', tw: 'Nhomasua', sw: 'Elimu' },
  'business': { fr: 'Affaires', es: 'Negocios', de: 'Wirtschaft', pt: 'Negócios', it: 'Affari', ru: 'Бизнес', ar: 'أعمال', zh: '商业', ja: 'ビジネス', ko: '비즈니스', tw: 'Adwuma', sw: 'Biashara' },
  'sports': { fr: 'Sports', es: 'Deportes', de: 'Sport', pt: 'Esportes', it: 'Sport', ru: 'Спорт', ar: 'رياضة', zh: '体育', ja: 'スポーツ', ko: '스포츠', tw: 'Agumadi', sw: 'Michezo' },
  'gaming': { fr: 'Jeux vidéo', es: 'Videojuegos', de: 'Gaming', pt: 'Jogos', ru: 'Игры', ar: 'ألعاب', zh: '游戏', ja: 'ゲーム', ko: '게임', tw: 'Agorudi', sw: 'Michezo' },

  // ── Channel / Group Settings, Permissions & Invite Links ─────────────
  'channel settings': { fr: 'Paramètres de la chaîne', es: 'Ajustes del canal', de: 'Kanaleinstellungen', pt: 'Configurações do canal', ar: 'إعدادات القناة', zh: '频道设置', tw: 'Kwan Nhyehyɛe' },
  'permissions': { fr: 'Autorisations', es: 'Permisos', de: 'Berechtigungen', pt: 'Permissões', it: 'Permessi', ru: 'Права', ar: 'الأذونات', zh: '权限', ja: '権限', ko: '권한', tw: 'Tumi', sw: 'Ruhusa' },
  'invite link': { fr: 'Lien d’invitation', es: 'Enlace de invitación', de: 'Einladungslink', pt: 'Link de convite', it: 'Link di invito', ru: 'Ссылка-приглашение', ar: 'رابط الدعوة', zh: '邀请链接', ja: '招待リンク', ko: '초대 링크', tw: 'Nsafrɛ Kwan', sw: 'Kiungo cha mwaliko' },
  'join via invite link': { fr: 'Rejoindre via un lien', es: 'Unirse mediante enlace', de: 'Per Einladungslink beitreten', pt: 'Entrar via link', ar: 'الانضمام عبر رابط دعوة', zh: '通过邀请链接加入', tw: 'Fa nsafrɛ kwan bra mu', sw: 'Jiunge kwa kiungo' },
  'invite code or @handle': { fr: 'Code d’invitation ou @identifiant', es: 'Código de invitación o @usuario', de: 'Einladungscode oder @Handle', pt: 'Código de convite ou @usuário', ar: 'رمز الدعوة أو @المعرف', zh: '邀请码或 @用户名', tw: 'Nsafrɛ nɔmba anaa @din' },
  'enter invite code or @handle': { fr: 'Entrez le code d’invitation ou @identifiant', es: 'Ingresa el código o @usuario', de: 'Einladungscode oder @Handle eingeben', ar: 'أدخل رمز الدعوة أو @المعرف', zh: '输入邀请码或 @用户名' },
  'publicly discoverable': { fr: 'Visible publiquement', es: 'Visible públicamente', de: 'Öffentlich auffindbar', pt: 'Público na busca', ar: 'قابل للاكتشاف علنًا', zh: '公开可见', tw: 'Obiara betumi ahu' },
  'anyone can find and subscribe via search': { fr: 'Tout le monde peut trouver et s’abonner via la recherche', es: 'Cualquiera puede encontrarlo y suscribirse', de: 'Jeder kann ihn über die Suche finden und abonnieren', ar: 'يمكن لأي شخص العثور عليه والاشتراك', zh: '任何人都可以通过搜索找到并订阅' },
  'allow subscriber comments': { fr: 'Autoriser les commentaires', es: 'Permitir comentarios', de: 'Kommentare erlauben', pt: 'Permitir comentários', ar: 'السماح بتعليقات المشتركين', zh: '允许订阅者评论', tw: 'Ma adwenkyerɛ ho kwan' },
  'subscribers can reply and react to broadcasts': { fr: 'Les abonnés peuvent répondre et réagir aux publications', es: 'Los suscriptores pueden responder y reaccionar', de: 'Abonnenten können antworten und reagieren', ar: 'يمكن للمشتركين الرد والتفاعل', zh: '订阅者可以回复和回应' },
  'members can send messages': { fr: 'Les membres peuvent envoyer des messages', es: 'Los miembros pueden enviar mensajes', de: 'Mitglieder können Nachrichten senden', pt: 'Membros podem enviar mensagens', ar: 'يمكن للأعضاء إرسال رسائل', zh: '成员可以发送消息', tw: 'Emufo betumi amena nkrataa' },
  'allow media & file sharing': { fr: 'Autoriser le partage de médias et fichiers', es: 'Permitir compartir medios y archivos', de: 'Medien- & Dateifreigabe erlauben', pt: 'Permitir envio de mídia e arquivos', ar: 'السماح بمشاركة الوسائط والملفات', zh: '允许分享媒体和文件' },
  'admin approval to join': { fr: 'Approbation admin pour rejoindre', es: 'Aprobación de admin para unirse', de: 'Admin-Genehmigung zum Beitreten', pt: 'Aprovação de admin para entrar', ar: 'موافقة المشرف للانضمام', zh: '加入需管理员批准' },
  'members': { fr: 'Membres', es: 'Miembros', de: 'Mitglieder', pt: 'Membros', it: 'Membri', ru: 'Участники', ar: 'الأعضاء', zh: '成员', ja: 'メンバー', ko: '멤버', tw: 'Emufo', sw: 'Wanachama' },
  'make admin': { fr: 'Nommer admin', es: 'Hacer admin', de: 'Zum Admin machen', pt: 'Tornar admin', ar: 'تعيين كمشرف', zh: '设为管理员', tw: 'Yɛ no sohwɛfo' },

  // ── Profile, Edit Profile, & Availability ────────────────────────────
  'edit profile': { fr: 'Modifier le profil', es: 'Editar perfil', de: 'Profil bearbeiten', pt: 'Editar perfil', it: 'Modifica profilo', ru: 'Редактировать профиль', ar: 'تعديل الملف الشخصي', zh: '编辑资料', ja: 'プロフィールを編集', ko: '프로필 편집', tw: 'Sesa wo ho nsɛm', sw: 'Hariri wasifu' },
  'view profile': { fr: 'Voir le profil', es: 'Ver perfil', de: 'Profil ansehen', pt: 'Ver perfil', it: 'Vedi profilo', ru: 'Профиль', ar: 'عرض الملف الشخصي', zh: '查看资料', ja: 'プロフィールを見る', ko: '프로필 보기', tw: 'Hwɛ ho nsɛm', sw: 'Tazama wasifu' },
  'about': { fr: 'À propos', es: 'Acerca de', de: 'Über', pt: 'Sobre', it: 'Info', ru: 'О себе', ar: 'حول', zh: '关于', ja: '概要', ko: '소개', tw: 'Ho nsɛm', sw: 'Kuhusu' },
  'bio': { fr: 'Bio', es: 'Biografía', de: 'Biografie', pt: 'Biografia', ru: 'О себе', ar: 'نبذة', zh: '个人简介', ja: '自己紹介', ko: '소개', tw: 'Wo ho asɛm' },
  'full name': { fr: 'Nom complet', es: 'Nombre completo', de: 'Vollständiger Name', pt: 'Nome completo', it: 'Nome completo', ru: 'Полное имя', ar: 'الاسم الكامل', zh: '全名', ja: '氏名', ko: '이름', tw: 'Din nyinaa', sw: 'Jina kamili' },
  'username': { fr: 'Nom d’utilisateur', es: 'Nombre de usuario', de: 'Benutzername', pt: 'Nome de usuário', it: 'Nome utente', ru: 'Имя пользователя', ar: 'اسم المستخدم', zh: '用户名', ja: 'ユーザー名', ko: '사용자 이름', tw: 'Din a wɔde frɛ wo' },
  'email': { fr: 'E-mail', es: 'Correo electrónico', de: 'E-Mail', pt: 'E-mail', ru: 'Эл. почта', ar: 'البريد الإلكتروني', zh: '邮箱', ja: 'メール', ko: '이메일', tw: 'Emel' },
  'phone number': { fr: 'Numéro de téléphone', es: 'Número de teléfono', de: 'Telefonnummer', pt: 'Número de telefone', it: 'Numero di telefono', ru: 'Номер телефона', ar: 'رقم الهاتف', zh: '电话号码', ja: '電話番号', ko: '전화번호', tw: 'Fon nɔmba', sw: 'Nambari ya simu' },
  'location': { fr: 'Localisation', es: 'Ubicación', de: 'Standort', pt: 'Localização', it: 'Posizione', ru: 'Местоположение', ar: 'الموقع', zh: '位置', ja: '場所', ko: '위치', tw: 'Baabi a wowɔ', sw: 'Eneo' },
  'website': { fr: 'Site web', es: 'Sitio web', de: 'Webseite', pt: 'Site', it: 'Sito web', ru: 'Веб-сайт', ar: 'الموقع الإلكتروني', zh: '网站', ja: 'ウェブサイト', ko: '웹사이트' },
  'availability': { fr: 'Disponibilité', es: 'Disponibilidad', de: 'Verfügbarkeit', pt: 'Disponibilidade', it: 'Disponibilità', ru: 'Статус', ar: 'التوفر', zh: '在线状态', ja: 'ステータス', ko: '활동 상태', tw: 'Wɔ hɔ anaa', sw: 'Upatikanaji' },
  'show active': { fr: 'Actif', es: 'Activo', de: 'Aktiv', pt: 'Ativo', it: 'Attivo', ru: 'В сети', ar: 'نشط', zh: '在线', ja: 'オンライン', ko: '활동 중', tw: 'Wɔ hɔ', sw: 'Mtandaoni' },
  'do not disturb': { fr: 'Ne pas déranger', es: 'No molestar', de: 'Nicht stören', pt: 'Não perturbe', it: 'Non disturbare', ru: 'Не беспокоить', ar: 'عدم الإزعاج', zh: '请勿打扰', ja: '通知オフ', ko: '방해 금지', tw: 'Mma obiara nhaw me', sw: 'Usisumbue' },
  'away': { fr: 'Absent', es: 'Ausente', de: 'Abwesend', pt: 'Ausente', it: 'Assente', ru: 'Отошёл', ar: 'بالخارج', zh: '离开', ja: '退席中', ko: '자리 비움', tw: 'Nkɔɔ fie', sw: 'Hayupo' },
  'busy': { fr: 'Occupé', es: 'Ocupado', de: 'Beschäftigt', pt: 'Ocupado', it: 'Occupato', ru: 'Занят', ar: 'مشغول', zh: '忙碌', ja: '取り込み中', ko: '바쁨', tw: 'Adwuma dɔɔso', sw: 'Shughuli nyingi' },
  'appear offline': { fr: 'Hors ligne', es: 'Desconectado', de: 'Offline erscheinen', pt: 'Aparecer offline', it: 'Invisibile', ru: 'Невидимка', ar: 'الظهور غير متصل', zh: '隐身', ja: 'オフライン表示', ko: '오프라인 표시', tw: 'Da hɔ sɛ menni hɔ', sw: 'Onekana nje ya mtandao' },
  'personal info': { fr: 'Infos personnelles', es: 'Información personal', de: 'Persönliche Infos', pt: 'Informações pessoais', ar: 'المعلومات الشخصية', zh: '个人信息', tw: 'Wo Ho Nsɛm' },
  'profile details': { fr: 'Détails du profil', es: 'Detalles del perfil', de: 'Profildetails', pt: 'Detalhes do perfil', ar: 'تفاصيل الملف الشخصي', zh: '资料详情' },
  'interests & topics': { fr: 'Centres d’intérêt', es: 'Intereses y temas', de: 'Interessen & Themen', pt: 'Interesses e tópicos', ar: 'الاهتمامات والمواضيع', zh: '兴趣与话题' },
  'topics & interests': { fr: 'Thèmes et intérêts', es: 'Temas e intereses', de: 'Themen & Interessen', pt: 'Tópicos e interesses', ar: 'المواضيع والاهتمامات', zh: '话题与兴趣' },
  'social accounts': { fr: 'Réseaux sociaux', es: 'Redes sociales', de: 'Soziale Konten', pt: 'Redes sociais', ar: 'الحسابات الاجتماعية', zh: '社交账号' },
  'socials': { fr: 'Réseaux', es: 'Redes', de: 'Soziales', pt: 'Sociais', ar: 'التواصل', zh: '社交' },
  'story highlights': { fr: 'À la une', es: 'Historias destacadas', de: 'Story-Highlights', pt: 'Destaques', ar: 'أبرز القصص', zh: '精选动态' },
  'show qr code': { fr: 'Afficher le code QR', es: 'Mostrar código QR', de: 'QR-Code anzeigen', pt: 'Mostrar código QR', ar: 'عرض رمز QR', zh: '显示二维码', tw: 'Kyerɛ QR Koodu' },
  'my qr code': { fr: 'Mon code QR', es: 'Mi código QR', de: 'Mein QR-Code', pt: 'Meu código QR', ar: 'رمز QR الخاص بي', zh: '我的二维码', tw: 'Me QR Koodu' },

  // ── Shared Media & Attach Modals ─────────────────────────────────────
  'shared media': { fr: 'Médias partagés', es: 'Archivos compartidos', de: 'Geteilte Medien', pt: 'Mídia compartilhada', it: 'Media condivisi', ru: 'Медиафайлы', ar: 'الوسائط المشتركة', zh: '共享媒体', ja: '共有メディア', ko: '공유된 미디어', tw: 'Mfonini a Wɔakyɛ', sw: 'Media zilizoshirikiwa' },
  'photos & videos': { fr: 'Photos et vidéos', es: 'Fotos y videos', de: 'Fotos & Videos', pt: 'Fotos e vídeos', it: 'Foto e video', ru: 'Фото и видео', ar: 'الصور والفيديو', zh: '照片和视频', ja: '写真と動画', ko: '사진 및 동영상', tw: 'Mfonini ne Video' },
  'attach': { fr: 'Joindre', es: 'Adjuntar', de: 'Anhängen', pt: 'Anexar', it: 'Allega', ru: 'Прикрепить', ar: 'إرفاق', zh: '附件', ja: '添付', ko: '첨부', tw: 'Fa ka ho' },
  'quick gallery': { fr: 'Galerie rapide', es: 'Galería rápida', de: 'Schnellgalerie', pt: 'Galeria rápida', ar: 'المعرض السريع', zh: '快速相册' },
  'open photo library': { fr: 'Ouvrir la galerie', es: 'Abrir galería', de: 'Fotomediathek öffnen', pt: 'Abrir galeria', ar: 'فتح مكتبة الصور', zh: '打开相册' },
  'no media found': { fr: 'Aucun média trouvé', es: 'No se encontraron medios', de: 'Keine Medien gefunden', pt: 'Nenhuma mídia encontrada', ar: 'لا توجد وسائط', zh: '未找到媒体' },
  'no files found': { fr: 'Aucun fichier trouvé', es: 'No se encontraron archivos', de: 'Keine Dateien gefunden', pt: 'Nenhum arquivo encontrado', ar: 'لا توجد ملفات', zh: '未找到文件' },
  'no links found': { fr: 'Aucun lien trouvé', es: 'No se encontraron enlaces', de: 'Keine Links gefunden', pt: 'Nenhum link encontrado', ar: 'لا توجد روابط', zh: '未找到链接' },
  'block and remove': { fr: 'Bloquer et supprimer', es: 'Bloquear y eliminar', de: 'Blockieren & entfernen', pt: 'Bloquear e remover', ar: 'حظر وإزالة', zh: '拉黑并移除' },

  // ── Privacy, Security, Backup & Settings Subpages ────────────────────
  'privacy settings': { fr: 'Confidentialité', es: 'Privacidad', de: 'Datenschutz', pt: 'Privacidade', it: 'Privacy', ru: 'Конфиденциальность', ar: 'إعدادات الخصوصية', zh: '隐私设置', tw: 'Kokoam Nhyehyɛe', sw: 'Faragha' },
  'everybody': { fr: 'Tout le monde', es: 'Todos', de: 'Jeder', pt: 'Todos', it: 'Tutti', ru: 'Все', ar: 'الجميع', zh: '所有人', ja: '全員', ko: '모두', tw: 'Obiara', sw: 'Kila mtu' },
  'my contacts': { fr: 'Mes contacts', es: 'Mis contactos', de: 'Meine Kontakte', pt: 'Meus contatos', it: 'I miei contatti', ru: 'Мои контакты', ar: 'جهات اتصالي', zh: '我的联系人', ja: '連絡先', ko: '내 연락처', tw: 'Me nnamfo', sw: 'Anwani zangu' },
  'nobody': { fr: 'Personne', es: 'Nadie', de: 'Niemand', pt: 'Ninguém', it: 'Nessuno', ru: 'Никто', ar: 'لا أحد', zh: '没有人', ja: '誰にも公開しない', ko: '아무도 없음', tw: 'Obiara nni hɔ', sw: 'Hakuna mtu' },
  'chat backup': { fr: 'Sauvegarde des chats', es: 'Copia de seguridad', de: 'Chat-Backup', pt: 'Backup de conversas', ar: 'نسخ احتياطي للدردشة', zh: '聊天备份', tw: 'Nkɔmmɔ Sie' },
  'linked devices': { fr: 'Appareils connectés', es: 'Dispositivos vinculados', de: 'Verknüpfte Geräte', pt: 'Dispositivos conectados', ar: 'الأجهزة المرتبطة', zh: '已关联设备', tw: 'Afiri a Wɔabata Ho' },
  'active sessions': { fr: 'Sessions actives', es: 'Sesiones activas', de: 'Aktive Sitzungen', pt: 'Sessões ativas', ar: 'الجلسات النشطة', zh: '活跃会话' },
  'connected accounts': { fr: 'Comptes connectés', es: 'Cuentas conectadas', de: 'Verbundene Konten', pt: 'Contas conectadas', ar: 'الحسابات المرتبطة', zh: '已关联账号', tw: 'Akawnt a Wɔabata Ho' },
  'not connected': { fr: 'Non connecté', es: 'No conectado', de: 'Nicht verbunden', pt: 'Não conectado', ar: 'غير متصل', zh: '未连接', tw: 'Ɛmmataa ho' },
  'chat style': { fr: 'Style de chat', es: 'Estilo de chat', de: 'Chat-Stil', pt: 'Estilo do chat', ar: 'نمط الدردشة', zh: '聊天样式' },
  'app icon': { fr: 'Icône de l’application', es: 'Icono de la app', de: 'App-Symbol', pt: 'Ícone do app', ar: 'أيقونة التطبيق', zh: '应用图标' },
  'color theme': { fr: 'Thème de couleur', es: 'Tema de color', de: 'Farbthema', pt: 'Tema de cores', ar: 'سمة الألوان', zh: '颜色主题' },
  'light mode': { fr: 'Mode clair', es: 'Modo claro', de: 'Heller Modus', pt: 'Modo claro', ar: 'الوضع الفاتح', zh: '浅色模式', tw: 'Hann' },
  'dark mode': { fr: 'Mode sombre', es: 'Modo oscuro', de: 'Dunkler Modus', pt: 'Modo escuro', ar: 'الوضع الداكن', zh: '深色模式', tw: 'Sum' },
  'system default': { fr: 'Par défaut du système', es: 'Predeterminado del sistema', de: 'Systemstandard', pt: 'Padrão do sistema', ar: 'افتراضي النظام', zh: '跟随系统' },
  'search contacts...': { fr: 'Rechercher des contacts...', es: 'Buscar contactos...', de: 'Kontakte suchen...', pt: 'Pesquisar contatos...', ar: 'البحث عن جهات الاتصال...', zh: '搜索联系人...', tw: 'Hwehwɛ nnamfo...' },
  'add a caption...': { fr: 'Ajouter une légende...', es: 'Añadir un subtítulo...', de: 'Bildunterschrift hinzufügen...', pt: 'Adicionar legenda...', ar: 'إضافة تعليق...', zh: '添加说明...' },
  'type a status...': { fr: 'Écrire un statut...', es: 'Escribe un estado...', de: 'Status eingeben...', pt: 'Digite um status...', ar: 'اكتب حالة...', zh: '输入状态...' },
  'your full name': { fr: 'Votre nom complet', es: 'Tu nombre completo', de: 'Dein vollständiger Name', pt: 'Seu nome completo', ar: 'اسمك الكامل', zh: '你的全名', tw: 'Wo din nyinaa' },
  'city, country': { fr: 'Ville, Pays', es: 'Ciudad, País', de: 'Stadt, Land', pt: 'Cidade, País', ar: 'المدينة، الدولة', zh: '城市，国家', tw: 'Kurow, Ɔman' },

  // ── Auth & Onboarding Screens ────────────────────────────────────────
  'sign in': { fr: 'Se connecter', es: 'Iniciar sesión', de: 'Anmelden', pt: 'Entrar', it: 'Accedi', ru: 'Войти', ar: 'تسجيل الدخول', zh: '登录', ja: 'ログイン', ko: '로그인', hi: 'साइन इन करें', tr: 'Giriş Yap', nl: 'Inloggen', tw: 'Wura mu', sw: 'Ingia', ha: 'Shiga' },
  'sign up': { fr: 'S’inscrire', es: 'Registrarse', de: 'Registrieren', pt: 'Cadastrar', it: 'Registrati', ru: 'Регистрация', ar: 'إنشاء حساب', zh: '注册', ja: '登録', ko: '가입하기', tw: 'Kyerɛw wo din', sw: 'Jisajili' },
  'create one': { fr: 'Créer un compte', es: 'Crear una', de: 'Konto erstellen', pt: 'Criar conta', ar: 'إنشاء حساب', zh: '立即创建', tw: 'Yɛ baako', sw: 'Unda akaunti' },
  'password': { fr: 'Mot de passe', es: 'Contraseña', de: 'Passwort', pt: 'Senha', it: 'Password', ru: 'Пароль', ar: 'كلمة المرور', zh: '密码', ja: 'パスワード', ko: '비밀번호', hi: 'पासवर्ड', tr: 'Şifre', nl: 'Wachtwoord', tw: 'Asɛmfua kokoam', sw: 'Nenosiri', ha: 'Kalmar sirri' },
  'new password': { fr: 'Nouveau mot de passe', es: 'Nueva contraseña', de: 'Neues Passwort', pt: 'Nova senha', ar: 'كلمة المرور الجديدة', zh: '新密码', tw: 'Asɛmfua kokoam foforo', sw: 'Nenosiri jipya' },
  'confirm new password': { fr: 'Confirmer le mot de passe', es: 'Confirmar nueva contraseña', de: 'Neues Passwort bestätigen', pt: 'Confirmar nova senha', ar: 'تأكيد كلمة المرور الجديدة', zh: '确认新密码', tw: 'Si asɛmfua kokoam so dua' },
  'confirm password': { fr: 'Confirmer le mot de passe', es: 'Confirmar contraseña', de: 'Passwort bestätigen', pt: 'Confirmar senha', ar: 'تأكيد كلمة المرور', zh: '确认密码' },
  'current password': { fr: 'Mot de passe actuel', es: 'Contraseña actual', de: 'Aktuelles Passwort', pt: 'Senha atual', ar: 'كلمة المرور الحالية', zh: '当前密码' },
  'forgot password?': { fr: 'Mot de passe oublié ?', es: '¿Olvidaste tu contraseña?', de: 'Passwort vergessen?', pt: 'Esqueceu a senha?', it: 'Password dimenticata?', ru: 'Забыли пароль?', ar: 'هل نسيت كلمة المرور؟', zh: '忘记密码？', ja: 'パスワードをお忘れですか？', ko: '비밀번호를 잊으셨나요?', tw: 'Wo werɛ afi asɛmfua kokoam?', sw: 'Umesahau nenosiri?' },
  'reset password': { fr: 'Réinitialiser le mot de passe', es: 'Restablecer contraseña', de: 'Passwort zurücksetzen', pt: 'Redefinir senha', ar: 'إعادة تعيين كلمة المرور', zh: '重置密码', tw: 'Sesa asɛmfua kokoam' },
  'create new password': { fr: 'Créer un nouveau mot de passe', es: 'Crear nueva contraseña', de: 'Neues Passwort erstellen', pt: 'Criar nova senha', ar: 'إنشاء كلمة مرور جديدة', zh: '创建新密码' },
  'password updated': { fr: 'Mot de passe mis à jour', es: 'Contraseña actualizada', de: 'Passwort aktualisiert', pt: 'Senha atualizada', ar: 'تم تحديث كلمة المرور', zh: '密码已更新' },
  'sign in with new password': { fr: 'Se connecter avec le nouveau mot de passe', es: 'Iniciar sesión con la nueva contraseña', de: 'Mit neuem Passwort anmelden', pt: 'Entrar com a nova senha', ar: 'تسجيل الدخول بكلمة المرور الجديدة', zh: '使用新密码登录' },
  'keep me signed in': { fr: 'Rester connecté', es: 'Mantener sesión iniciada', de: 'Angemeldet bleiben', pt: 'Manter conectado', ar: 'إبقائي مسجلاً للدخول', zh: '保持登录状态', tw: 'Ma me ntena mu' },
  'email address': { fr: 'Adresse e-mail', es: 'Correo electrónico', de: 'E-Mail-Adresse', pt: 'Endereço de e-mail', ar: 'عنوان البريد الإلكتروني', zh: '电子邮箱', tw: 'Emel' },
  'email, phone or username': { fr: 'E-mail, téléphone ou nom d’utilisateur', es: 'Correo, teléfono o usuario', de: 'E-Mail, Telefon oder Benutzername', pt: 'E-mail, telefone ou usuário', ar: 'البريد الإلكتروني أو الهاتف أو اسم المستخدم', zh: '邮箱、手机号或用户名', tw: 'Emel, fon anaa din' },
  'email (backups)': { fr: 'E-mail (sauvegardes)', es: 'Correo (copias)', de: 'E-Mail (Backups)', pt: 'E-mail (backups)', ar: 'البريد الإلكتروني (النسخ الاحتياطي)', zh: '邮箱（备份）' },
  'phone (optional)': { fr: 'Téléphone (optionnel)', es: 'Teléfono (opcional)', de: 'Telefon (optional)', pt: 'Telefone (opcional)', ar: 'الهاتف (اختياري)', zh: '手机号（可选）' },
  'country': { fr: 'Pays', es: 'País', de: 'Land', pt: 'País', it: 'Paese', ru: 'Страна', ar: 'الدولة', zh: '国家/地区', tw: 'Ɔman', sw: 'Nchi' },
  'choose country': { fr: 'Choisir le pays', es: 'Elegir país', de: 'Land auswählen', pt: 'Escolher país', ar: 'اختر الدولة', zh: '选择国家/地区', tw: 'Yi Ɔman', sw: 'Chagua Nchi' },
  'verification code': { fr: 'Code de vérification', es: 'Código de verificación', de: 'Bestätigungscode', pt: 'Código de verificação', ar: 'رمز التحقق', zh: '验证码', tw: 'Nɔmba a wɔde hwehwɛ mu' },
  'enter 6-digit code': { fr: 'Entrez le code à 6 chiffres', es: 'Ingresa el código de 6 dígitos', de: '6-stelligen Code eingeben', pt: 'Digite o código de 6 dígitos', ar: 'أدخل الرمز المكون من 6 أرقام', zh: '输入 6 位验证码' },
  'verify': { fr: 'Vérifier', es: 'Verificar', de: 'Bestätigen', pt: 'Verificar', it: 'Verifica', ru: 'Подтвердить', ar: 'تحقق', zh: '验证', ja: '確認', ko: '확인', tw: 'Hwehwɛ mu', sw: 'Thibitisha' },
  'verifying...': { fr: 'Vérification...', es: 'Verificando...', de: 'Wird überprüft...', pt: 'Verificando...', ar: 'جارٍ التحقق...', zh: '正在验证...' },
  'sending code...': { fr: 'Envoi du code...', es: 'Enviando código...', de: 'Code wird gesendet...', pt: 'Enviando código...', ar: 'جارٍ إرسال الرمز...', zh: '正在发送验证码...' },
  'two-step verification': { fr: 'Vérification en deux étapes', es: 'Verificación en dos pasos', de: 'Zweistufige Verifizierung', pt: 'Verificação em duas etapas', ar: 'التحقق بخطوتين', zh: '两步验证', tw: 'Ahobammɔ Afa Abien' },
  'verification pin / password': { fr: 'Code PIN / Mot de passe', es: 'PIN / Contraseña de verificación', de: 'PIN / Passwort', pt: 'PIN / Senha de verificação', ar: 'رمز PIN / كلمة المرور', zh: '验证 PIN / 密码' },
  'profile info': { fr: 'Infos du profil', es: 'Información del perfil', de: 'Profilinfos', pt: 'Informações do perfil', ar: 'معلومات الملف الشخصي', zh: '个人资料', tw: 'Wo Ho Nsɛm' },
  'your name': { fr: 'Votre nom', es: 'Tu nombre', de: 'Dein Name', pt: 'Seu nome', ar: 'اسمك', zh: '你的名字', tw: 'Wo din' },
  'add your name, profile photo & cover': { fr: 'Ajoutez votre nom, photo de profil et couverture', es: 'Añade tu nombre, foto de perfil y portada', de: 'Füge deinen Namen, Profilbild & Titelbild hinzu', pt: 'Adicione seu nome, foto de perfil e capa', ar: 'أضف اسمك وصورة ملفك الشخصي والغلاف', zh: '添加你的姓名、头像和封面' },
  'social links': { fr: 'Liens sociaux', es: 'Enlaces sociales', de: 'Soziale Links', pt: 'Links sociais', ar: 'الروابط الاجتماعية', zh: '社交链接' },
  'add your social links': { fr: 'Ajoutez vos liens sociaux', es: 'Añade tus enlaces sociales', de: 'Füge deine sozialen Links hinzu', pt: 'Adicione seus links sociais', ar: 'أضف روابطك الاجتماعية', zh: '添加你的社交链接' },
  'add your school or university': { fr: 'Ajoutez votre école ou université', es: 'Añade tu escuela o universidad', de: 'Füge deine Schule oder Universität hinzu', pt: 'Adicione sua escola ou universidade', ar: 'أضف مدرستك أو جامعتك', zh: '添加你的学校或大学' },
  'checking account backup status...': { fr: 'Vérification de la sauvegarde du compte...', es: 'Comprobando copia de seguridad...', de: 'Backup-Status wird geprüft...', pt: 'Verificando status do backup...', ar: 'جارٍ التحقق من حالة النسخ الاحتياطي...', zh: '正在检查账号备份状态...' },
  'initializing...': { fr: 'Initialisation...', es: 'Iniciando...', de: 'Wird initialisiert...', pt: 'Inicializando...', ar: 'جارٍ التهيئة...', zh: '正在初始化...' },
  'please wait a moment while we set up your chats': { fr: 'Veuillez patienter pendant la préparation de vos discussions', es: 'Espera un momento mientras preparamos tus chats', de: 'Bitte warte kurz, während wir deine Chats einrichten', pt: 'Aguarde um momento enquanto configuramos suas conversas', ar: 'يرجى الانتظار لحظة بينما نجهز دردشاتك', zh: '请稍候，正在准备你的聊天' },
  'reset passcode': { fr: 'Réinitialiser le code', es: 'Restablecer código', de: 'Code zurücksetzen', pt: 'Redefinir senha', ar: 'إعادة تعيين رمز المرور', zh: '重置密码锁' },
  'search country or dial code': { fr: 'Rechercher un pays ou indicatif', es: 'Buscar país o código', de: 'Land oder Vorwahl suchen', pt: 'Pesquisar país ou DDI', ar: 'ابحث عن الدولة أو رمز الاتصال', zh: '搜索国家或区号' },
  'enter your new password': { fr: 'Entrez votre nouveau mot de passe', es: 'Ingresa tu nueva contraseña', de: 'Neues Passwort eingeben', pt: 'Digite sua nova senha', ar: 'أدخل كلمة المرور الجديدة', zh: '输入新密码' },
  'confirm your new password': { fr: 'Confirmez votre nouveau mot de passe', es: 'Confirma tu nueva contraseña', de: 'Neues Passwort bestätigen', pt: 'Confirme sua nova senha', ar: 'أكد كلمة المرور الجديدة', zh: '确认新密码' },
  'type your name here': { fr: 'Tapez votre nom ici', es: 'Escribe tu nombre aquí', de: 'Gib hier deinen Namen ein', pt: 'Digite seu nome aqui', ar: 'اكتب اسمك هنا', zh: '在此输入你的名字' },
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

  // Never touch user handles, URLs, emails, or pure numbers
  if (
    trimmed.startsWith('@') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('+') ||
    /^[\d\s:./%-]+$/.test(trimmed)
  ) {
    return raw;
  }

  // Extract optional trailing asterisk / colon (e.g. "CHANNEL NAME *")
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
  // Preserve leading/trailing whitespace if any
  const lead = raw.slice(0, raw.indexOf(trimmed));
  const trail = raw.slice(raw.indexOf(trimmed) + trimmed.length);
  return `${lead}${formatted}${suffix}${trail}`;
}
