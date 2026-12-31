import type { Language } from '../types.ts';

export interface Copy {
  appName: string;
  tagline: string;
  navHome: string;
  navSend: string;
  navScan: string;
  navHistory: string;
  navDashboard: string;
  installApp: string;
  installIOS: string;
  // Bootloader
  bootCalibrating: string;
  bootReady: string;
  bootSkip: string;
  // Landing page
  heroHeadline: string;
  heroSubheadline: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  heroSpecLine: string;
  demoSenderLabel: string;
  demoReceiverLabel: string;
  demoPdfName: string;
  demoTransferred: string;
  demoTriggerLabel: string;
  photoShowcaseCaption: string;
  specMaxSizeLabel: string;
  specExpiryLabel: string;
  specAccountsLabel: string;
  specSyncLabel: string;
  bentoTitle: string;
  bentoSubtitle: string;
  cap1Title: string;
  cap1Desc: string;
  cap1Replay: string;
  cap2Title: string;
  cap2Desc: string;
  cap3Title: string;
  cap3Desc: string;
  cap4Title: string;
  cap4Desc: string;
  ctaHeading: string;
  ctaSubheading: string;
  replayIntro: string;
  footerPrivacy: string;
  iosTitle: string;
  iosStep1: string;
  iosStep2: string;
  close: string;
  offlineBanner: string;
  // Send view
  sendHeading: string;
  sendSubheading: string;
  dropTitle: string;
  dropHint: string;
  chooseFile: string;
  choosePdfQuick: string;
  maxSizeNote: string;
  oneTimeLabel: string;
  oneTimeDesc: string;
  pinLockLabel: string;
  pinLockDesc: string;
  pinPlaceholder: string;
  pinInvalid: string;
  pinBadge: string;
  pinShareNote: string;
  bundleTitle: string;
  bundleNameLabel: string;
  bundleNamePlaceholder: string;
  bundleAddMore: string;
  bundleClearAll: string;
  bundleUploadBtn: string;
  bundleZipping: string;
  bundleMaxFilesError: string;
  bundleFilesLabel: string;
  bundleContentsTitle: string;
  e2eeLabel: string;
  e2eeDesc: string;
  e2eeBadge: string;
  e2eeEncrypting: string;
  e2eeShareNote: string;
  e2eeCopyKey: string;
  e2eeKeyRequiredTitle: string;
  e2eeKeyRequiredDesc: string;
  e2eeKeyPlaceholder: string;
  e2eeKeyInvalid: string;
  e2eeDecrypting: string;
  e2eeDecryptFailed: string;
  e2eeDecryptedSuccess: string;
  e2eeDecryptBtn: string;
  e2eeServerBlindLabel: string;
  e2eeUnavailable: string;
  airGapLabel: string;
  airGapDesc: string;
  airGapBadge: string;
  airGapPinRequired: string;
  airGapStartBtn: string;
  airGapFallbackNote: string;
  airGapReadyTitle: string;
  airGapZeroServerNote: string;
  airGapReceivingTitle: string;
  airGapAllFramesCaptured: string;
  fileRevokedDesc: string;
  blurProtectLabel: string;
  blurProtectDesc: string;
  blurProtectBadge: string;
  blurOverlayTitle: string;
  blurOverlayDesc: string;
  blurToggleBtn: string;
  resumeAvailableTitle: string;
  resumeAvailableDesc: string;
  resumeBtn: string;
  startOverBtn: string;
  pauseDownloadBtn: string;
  downloadPausedDesc: string;
  readReceiptOpened: string;
  readReceiptDestroyed: string;
  readReceiptWaiting: string;
  recipientProgressLabel: string;
  remainingLabel: string;
  calculatingEta: string;
  selfDestructTimerLabel: string;
  expiryLabel: string;
  expiryOneDownload: string;
  expiry10m: string;
  expiry1h: string;
  expiry24h: string;
  expiryOneDownloadNote: string;
  minutes: string;
  uploadingLabel: string;
  uploadFailed: string;
  fileTooLarge: string;
  // QR Active card
  qrReadyTitle: string;
  qrInstruction: string;
  manualCodeLabel: string;
  copyCode: string;
  copied: string;
  copyLink: string;
  shareLink: string;
  newTransfer: string;
  deleteNow: string;
  deleting: string;
  expiresIn: string;
  expired: string;
  deleted: string;
  downloads: string;
  scans: string;
  oneTimeBadge: string;
  // Live statuses
  statusWaiting: string;
  statusScanned: string;
  statusDownloading: string;
  statusCompleted: string;
  statusDeleted: string;
  statusExpired: string;
  liveActivity: string;
  eventCreated: string;
  eventScanned: string;
  eventUnlocked: string;
  eventDownloading: string;
  eventCompleted: string;
  eventDeleted: string;
  eventExpired: string;
  // Scan view
  scanHeading: string;
  scanSubheading: string;
  startCamera: string;
  stopCamera: string;
  switchCamera: string;
  torchToggle: string;
  uploadQrImage: string;
  cameraPermissionDenied: string;
  cameraUnavailable: string;
  qrImageNotFound: string;
  scanningHint: string;
  orEnterCode: string;
  codePlaceholder: string;
  openFile: string;
  lookingUp: string;
  codeNotFound: string;
  invalidCode: string;
  // Receive card
  incomingTitle: string;
  fromDevice: string;
  previewFile: string;
  hidePreview: string;
  downloadFile: string;
  downloadingFile: string;
  savedSuccess: string;
  downloadAgain: string;
  scanAnother: string;
  fileExpiredDesc: string;
  fileDeletedDesc: string;
  oneTimeWarning: string;
  pinRequiredTitle: string;
  pinRequiredDesc: string;
  pinUnlockBtn: string;
  pinUnlocking: string;
  pinWrong: string;
  pinAttemptsLeft: string;
  pinCooldown: string;
  pinPermanentlyLocked: string;
  pinUnlockedMsg: string;
  // History view
  historyHeading: string;
  historySubheading: string;
  historyEmptyTitle: string;
  historyEmptyDesc: string;
  filterAll: string;
  filterSent: string;
  filterReceived: string;
  sentLabel: string;
  receivedLabel: string;
  clearHistory: string;
  openQr: string;
  // Desktop sidebar
  howItWorksTitle: string;
  step1Title: string;
  step1Desc: string;
  step2Title: string;
  step2Desc: string;
  step3Title: string;
  step3Desc: string;
  recentSidebarTitle: string;
  viewAllHistory: string;
  privacyNote: string;
  // Misc
  switchLangLabel: string;
  darkMode: string;
  lightMode: string;
}

export const COPY: Record<Language, Copy> = {
  ur: {
    appName: 'کیو آر ڈراپ',
    tagline: 'کیو آر کوڈ سے ایک موبائل سے دوسرے موبائل میں فوری فائل منتقلی',
    navHome: 'ہوم',
    navSend: 'بھیجیں',
    navScan: 'سکین کریں',
    navHistory: 'ہسٹری',
    navDashboard: 'ڈیش بورڈ',
    installApp: 'ایپ انسٹال',
    installIOS: 'آئی فون ایپ',
    bootCalibrating: 'میٹرکس کی تیاری جاری ہے',
    bootReady: 'تیار ہے',
    bootSkip: 'چھوڑیں',
    heroHeadline: 'ایک موبائل سے دوسرے موبائل میں فائلیں کیو آر کوڈ سے بھیجیں۔',
    heroSubheadline: 'پی ڈی ایف، تصویر یا کوئی بھی فائل اپلوڈ کریں۔ دوسرے فون سے کیمرہ یا اسی ایپ سے سکین کریں اور فائل فوراً محفوظ کریں۔',
    heroPrimaryCta: 'فائل بھیجنا شروع کریں',
    heroSecondaryCta: 'کیو آر سکین کریں',
    heroSpecLine: '50 MB تک · پی ڈی ایف اور تمام فائلیں · خودکار معیاد ختم',
    demoSenderLabel: 'بھیجنے والا فون',
    demoReceiverLabel: 'وصول کرنے والا فون',
    demoPdfName: 'Invoice_2026.pdf',
    demoTransferred: 'فائل محفوظ ہو گئی',
    demoTriggerLabel: 'دوبارہ دیکھیں',
    photoShowcaseCaption: 'کوئی اکاؤنٹ، کیبل یا اضافی ایپ نہیں — بس کیو آر کوڈ سکین کریں اور فائل چند سیکنڈ میں دوسرے موبائل پر منتقل کریں۔',
    specMaxSizeLabel: 'زیادہ سے زیادہ فائل سائز',
    specExpiryLabel: 'خودکار حذف ہونے کی معیاد',
    specAccountsLabel: 'اکاؤنٹ یا لاگ ان درکار',
    specSyncLabel: 'دونوں فونوں پر لائیو سٹیٹس',
    bentoTitle: 'تیز، سادہ اور محفوظ فائل منتقلی',
    bentoSubtitle: 'ہر مرحلہ واضح فیڈبیک اور خودکار رازداری کے ساتھ بنایا گیا ہے۔',
    cap1Title: '01. منفرد کیو آر میٹرکس لوڈر',
    cap1Desc: 'اپلوڈ اور ڈاؤنلوڈ کے دوران اصل بائٹ پراگریس کے ساتھ کیو آر میٹرکس کا ہر خانہ لائیو بھرتا ہے۔ سلائیڈر گھما کر دیکھیں۔',
    cap1Replay: 'لوڈر چلائیں',
    cap2Title: '02. لائیو ترسیل کی رسید',
    cap2Desc: 'اپلوڈ ہوتے ہی جب دوسرا موبائل سکین اور ڈاؤنلوڈ کرتا ہے تو آپ کے فون پر اسی وقت سٹیٹس بدل جاتا ہے۔',
    cap3Title: '03. خودکار معیاد اور رازداری',
    cap3Desc: '1 ڈاؤنلوڈ (خودکار حذف)، 10 منٹ، 1 گھنٹہ یا 24 گھنٹے کی معیاد منتخب کریں۔',
    cap4Title: '04. کسی بھی دو موبائلوں میں کام کرے',
    cap4Desc: 'اینڈرائیڈ، آئی فون یا کمپیوٹر — بلٹ ان سکینر، فون کیمرے یا 6 حروف والے کوڈ سے فوراً فائل کھولیں۔',
    ctaHeading: 'فائل بھیجنے کے لیے تیار ہیں؟',
    ctaSubheading: 'ابھی پہلی پی ڈی ایف اپلوڈ کریں اور کیو آر کوڈ کے ذریعے دوسرے موبائل میں منتقل کریں۔',
    replayIntro: 'انٹرو دوبارہ دیکھیں',
    footerPrivacy: 'فائلیں معیاد ختم ہونے پر خودکار حذف ہو جاتی ہیں',
    iosTitle: 'آئی فون پر انسٹال کریں',
    iosStep1: 'سفاری کے نیچے شیئر بٹن پر ٹیپ کریں۔',
    iosStep2: 'نیچے سکرول کر کے Add to Home Screen منتخب کریں۔',
    close: 'بند کریں',
    offlineBanner: 'انٹرنیٹ منقطع ہے — فائل بھیجنے یا لینے کے لیے کنکشن بحال کریں۔',

    sendHeading: 'فائل اپلوڈ کریں',
    sendSubheading: 'پی ڈی ایف، تصویر یا کوئی بھی فائل چنیں، فوری کیو آر کوڈ بن جائے گا۔',
    dropTitle: 'فائل منتخب کریں یا یہاں رکھیں',
    dropHint: 'پی ڈی ایف، تصاویر، ڈاکومنٹس، زپ اور ویڈیو (زیادہ سے زیادہ 50 MB)',
    chooseFile: 'فائل منتخب کریں',
    choosePdfQuick: 'صرف پی ڈی ایف',
    maxSizeNote: 'زیادہ سے زیادہ 50 MB',
    oneTimeLabel: 'ایک بار ڈاؤنلوڈ',
    oneTimeDesc: 'پہلی ڈاؤنلوڈ مکمل ہوتے ہی سرور سے خود بخود حذف ہو جائے گی۔',
    pinLockLabel: 'پن کوڈ لاک (4–6 ہندسے)',
    pinLockDesc: 'صرف پن کوڈ رکھنے والا شخص ہی سکین کے بعد فائل دیکھ یا ڈاؤنلوڈ کر سکے گا۔',
    pinPlaceholder: '4 سے 6 ہندسوں کا پن',
    pinInvalid: 'براہ کرم صرف 4 سے 6 ہندسوں (0-9) کا پن درج کریں۔',
    pinBadge: 'پن محفوظ',
    pinShareNote: 'یہ پن کوڈ کیو آر لنک میں شامل نہیں — اسے وصول کنندہ کو الگ سے بتائیں۔',
    bundleTitle: 'منتخب فائلیں (ZIP بنڈل)',
    bundleNameLabel: 'ZIP آرکائیو کا نام (اختیاری)',
    bundleNamePlaceholder: 'QRDrop-Bundle',
    bundleAddMore: 'مزید فائلیں شامل کریں',
    bundleClearAll: 'سب صاف کریں',
    bundleUploadBtn: 'ZIP بنائیں اور کیو آر جنریٹ کریں',
    bundleZipping: 'فائلیں اپلوڈ اور ZIP ہو رہی ہیں…',
    bundleMaxFilesError: 'ایک بنڈل میں زیادہ سے زیادہ 20 فائلیں شامل کی جا سکتی ہیں۔',
    bundleFilesLabel: 'فائلیں',
    bundleContentsTitle: 'اس ZIP آرکائیو میں شامل فائلیں',
    e2eeLabel: 'اینڈ ٹو اینڈ انکرپشن (E2EE)',
    e2eeDesc: 'اپلوڈ سے پہلے آپ کے فون پر فائل لاک ہوتی ہے — چابی صرف کیو آر لنک میں رہتی ہے۔',
    e2eeBadge: 'E2EE محفوظ',
    e2eeEncrypting: 'آپ کے فون میں انکرپٹ ہو رہی ہے…',
    e2eeShareNote: 'ڈکرپشن چابی صرف اس کیو آر کوڈ اور لنک کے اندر ہے — سرور کو فائل یا نام نظر نہیں آتا۔',
    e2eeCopyKey: 'چابی کاپی کریں',
    e2eeKeyRequiredTitle: 'ڈکرپشن چابی درکار ہے',
    e2eeKeyRequiredDesc: 'یہ فائل اینکرپٹڈ ہے۔ براہ کرم مکمل کیو آر کوڈ سکین کریں یا نیچے چابی / لنک پیسٹ کریں۔',
    e2eeKeyPlaceholder: 'کیو آر لنک یا چابی پیسٹ کریں',
    e2eeKeyInvalid: 'براہ کرم درست ڈکرپشن چابی یا پورا کیو آر لنک درج کریں۔',
    e2eeDecrypting: 'فائل آپ کے فون میں کھولی جا رہی ہے…',
    e2eeDecryptFailed: 'فائل نہیں کھل سکی — چابی غلط ہے یا ڈیٹا تبدیل ہو چکا ہے۔',
    e2eeDecryptedSuccess: 'فائل کامیابی سے ڈکرپٹ اور محفوظ ہو گئی!',
    e2eeDecryptBtn: 'ڈکرپٹ اور کھولیں',
    e2eeServerBlindLabel: 'انکرپٹڈ فائل (نام اور مواد سرور سے مخفی)',
    e2eeUnavailable: 'اس براؤزر میں انکرپشن دستیاب نہیں۔',
    airGapLabel: 'زیرو سرور اینیمیٹڈ کیو آر',
    airGapDesc: 'چھوٹی PDF (~3 KB تک کمپریسڈ) کو سیدھا اینیمیٹڈ کیو آر فریمز میں بھیجیں — سرور اپلوڈ بالکل نہیں۔',
    airGapBadge: 'زیرو سرور · آف لائن',
    airGapPinRequired: 'اینیمیٹڈ کیو آر انکرپٹ کرنے کے لیے 4–6 ہندسوں کا پن کوڈ ضروری ہے۔',
    airGapStartBtn: 'اینیمیٹڈ کیو آر شروع کریں',
    airGapFallbackNote: 'کمپریس ہونے کے بعد فائل ~3 KB سے بڑی ہے — خودکار طور پر سرور اپلوڈ پر سوئچ ہو گئی۔',
    airGapReadyTitle: 'اینیمیٹڈ کیو آر چل رہا ہے',
    airGapZeroServerNote: '0 بائٹس سرور پر بھیجے گئے — ڈیٹا صرف کیو آر فریمز میں ہے۔',
    airGapReceivingTitle: 'اینیمیٹڈ کیو آر فریمز وصول ہو رہے ہیں',
    airGapAllFramesCaptured: 'تمام فریمز موصول ہو گئے! فائل کھولنے کے لیے پن کوڈ درج کریں۔',
    fileRevokedDesc: 'بھیجنے والے نے یہ لنک منسوخ کر دیا ہے۔',
    blurProtectLabel: 'سکرین شاٹ تحفظ (بلر اوورلے)',
    blurProtectDesc: 'ونڈو یا ایپ چھوڑتے ہی حساس دستاویز کا پریویو فوراً بلر ہو جائے گا۔',
    blurProtectBadge: 'پریویو شیلڈ',
    blurOverlayTitle: 'سکرین غیر فعال ہونے پر مواد چھپا دیا گیا',
    blurOverlayDesc: 'دستاویز دیکھنے کے لیے ایپ پر واپس آئیں یا یہاں ٹیپ کریں۔',
    blurToggleBtn: 'بلر شیلڈ',
    resumeAvailableTitle: 'ادھورا ڈاؤنلوڈ ملا',
    resumeAvailableDesc: 'اس ڈیوائس پر محفوظ — جہاں سے رکا وہیں سے جاری رکھیں۔',
    resumeBtn: 'دوبارہ شروع کریں',
    startOverBtn: 'شروع سے کریں',
    pauseDownloadBtn: 'روکیں',
    downloadPausedDesc: 'کنکشن رک گیا یا موقوف کیا گیا — پیش رفت محفوظ ہے، دوبارہ جاری رکھیں۔',
    readReceiptOpened: 'وصول کنندہ نے آپ کی فائل کھولی',
    readReceiptDestroyed: 'آپ کی فائل کھلنے کے بعد حذف ہو گئی',
    readReceiptWaiting: 'لائیو ریڈ رسید فعال ہے',
    recipientProgressLabel: 'وصول کنندہ ڈاؤنلوڈ کر رہا ہے',
    remainingLabel: 'باقی',
    calculatingEta: 'وقت کا اندازہ لگایا جا رہا ہے…',
    selfDestructTimerLabel: 'خودکار حذف کا وقت',
    expiryLabel: 'لنک کب ختم ہو',
    expiryOneDownload: '1 ڈاؤنلوڈ',
    expiry10m: '10 منٹ',
    expiry1h: '1 گھنٹہ',
    expiry24h: '24 گھنٹے',
    expiryOneDownloadNote: 'پہلا ڈاؤنلوڈ مکمل ہوتے ہی سرور سے خود بخود حذف ہو جائے گی (یا 24 گھنٹے بعد)۔',
    minutes: 'منٹ',
    uploadingLabel: 'فائل اپلوڈ ہو رہی ہے…',
    uploadFailed: 'اپلوڈ ناکام ہو گیا۔ دوبارہ کوشش کریں۔',
    fileTooLarge: 'فائل 50 MB سے بڑی ہے۔ براہ کرم چھوٹی فائل منتخب کریں۔',

    qrReadyTitle: 'کیو آر کوڈ تیار ہے',
    qrInstruction: 'دوسرے موبائل سے اسی ایپ یا فون کیمرے کے ساتھ سکین کریں۔',
    manualCodeLabel: 'یا یہ 6 حروف والا کوڈ لکھیں',
    copyCode: 'کوڈ کاپی',
    copied: 'کاپی ہو گیا',
    copyLink: 'لنک کاپی',
    shareLink: 'شیئر کریں',
    newTransfer: 'نئی فائل بھیجیں',
    deleteNow: 'فوری حذف کریں',
    deleting: 'حذف ہو رہی ہے…',
    expiresIn: 'باقی وقت',
    expired: 'معیاد ختم',
    deleted: 'حذف شدہ',
    downloads: 'ڈاؤنلوڈ',
    scans: 'سکین',
    oneTimeBadge: 'ایک بار منتقل',

    statusWaiting: 'سکین کا انتظار ہے',
    statusScanned: 'کیو آر سکین ہو گیا',
    statusDownloading: 'فائل منتقل ہو رہی ہے…',
    statusCompleted: 'فائل کامیابی سے منتقل ہو گئی',
    statusDeleted: 'فائل حذف کر دی گئی',
    statusExpired: 'لنک کی معیاد ختم ہو گئی',
    liveActivity: 'لائیو ٹرانسفر تفصیل',
    eventCreated: 'فائل اپلوڈ کر دی گئی',
    eventScanned: 'دوسرے موبائل نے کیو آر سکین کیا',
    eventUnlocked: 'درست پن کوڈ سے فائل ان لاک ہوئی',
    eventDownloading: 'ڈاؤنلوڈ شروع ہو گیا',
    eventCompleted: 'فائل مکمل محفوظ ہو گئی',
    eventDeleted: 'فائل سرور سے حذف کر دی گئی',
    eventExpired: 'ٹرانسفر کی معیاد ختم ہو گئی',

    scanHeading: 'کیو آر کوڈ سکین کریں',
    scanSubheading: 'بھیجنے والے موبائل کا کیو آر کوڈ کیمرے کے سامنے رکھیں۔',
    startCamera: 'کیمرہ آن کریں',
    stopCamera: 'کیمرہ بند کریں',
    switchCamera: 'کیمرہ بدلیں',
    torchToggle: 'فلیش',
    uploadQrImage: 'گیلری سے کیو آر تصویر',
    cameraPermissionDenied: 'کیمرہ کی اجازت نہیں ملی۔ گیلری سے کیو آر تصویر منتخب کریں یا کوڈ درج کریں۔',
    cameraUnavailable: 'اس ڈیوائس پر کیمرہ دستیاب نہیں ہے۔ نیچے 6 حروف والا کوڈ درج کریں۔',
    qrImageNotFound: 'اس تصویر میں کوئی درست کیو آر کوڈ نہیں ملا۔',
    scanningHint: 'کیو آر کوڈ کو فریم کے اندر رکھیں',
    orEnterCode: 'یا 6 حروف والا کوڈ درج کریں',
    codePlaceholder: 'مثال: K7M4PX',
    openFile: 'فائل کھولیں',
    lookingUp: 'تلاش جاری ہے…',
    codeNotFound: 'اس کوڈ کی کوئی فائل موجود نہیں یا معیاد ختم ہو چکی ہے۔',
    invalidCode: 'براہ کرم 6 حروف یا ہندسوں کا درست کوڈ لکھیں۔',

    incomingTitle: 'آنے والی فائل',
    fromDevice: 'بھیجنے والی ڈیوائس',
    previewFile: 'فائل دیکھیں',
    hidePreview: 'پریویو چھپائیں',
    downloadFile: 'فائل محفوظ کریں',
    downloadingFile: 'محفوظ ہو رہی ہے…',
    savedSuccess: 'فائل آپ کے موبائل میں محفوظ ہو گئی!',
    downloadAgain: 'دوبارہ ڈاؤنلوڈ کریں',
    scanAnother: 'دوسری فائل سکین کریں',
    fileExpiredDesc: 'اس فائل کی معیاد ختم ہو چکی ہے اور یہ سرور سے ہٹا دی گئی ہے۔',
    fileDeletedDesc: 'بھیجنے والے نے یا ایک بار ڈاؤنلوڈ کی وجہ سے یہ فائل حذف ہو چکی ہے۔',
    oneTimeWarning: 'یہ ایک بار ڈاؤنلوڈ ہونے والی فائل ہے، محفوظ ہوتے ہی حذف ہو جائے گی۔',
    pinRequiredTitle: 'یہ فائل پن کوڈ سے محفوظ ہے',
    pinRequiredDesc: 'فائل دیکھنے یا محفوظ کرنے کے لیے بھیجنے والے کا 4 سے 6 ہندسوں کا پن درج کریں۔',
    pinUnlockBtn: 'ان لاک کریں',
    pinUnlocking: 'تصدیق جاری ہے…',
    pinWrong: 'غلط پن کوڈ۔ دوبارہ کوشش کریں۔',
    pinAttemptsLeft: 'باقی کوششیں',
    pinCooldown: 'بہت زیادہ غلط کوششیں۔ براہ کرم کچھ سیکنڈ بعد دوبارہ کوشش کریں:',
    pinPermanentlyLocked: 'بہت زیادہ غلط کوششوں کی وجہ سے یہ فائل لاک کر دی گئی ہے۔',
    pinUnlockedMsg: 'فائل ان لاک ہو گئی — اب آپ اسے محفوظ کر سکتے ہیں۔',

    historyHeading: 'حالیہ ٹرانسفرز',
    historySubheading: 'اس موبائل سے بھیجی اور موصول کی گئی فائلوں کی فہرست۔',
    historyEmptyTitle: 'ابھی کوئی ریکارڈ نہیں',
    historyEmptyDesc: 'جب آپ پہلی فائل بھیجیں یا سکین کریں گے تو وہ یہاں نظر آئے گی۔',
    filterAll: 'تمام',
    filterSent: 'بھیجی گئی',
    filterReceived: 'موصولہ',
    sentLabel: 'بھیجی گئی',
    receivedLabel: 'موصولہ',
    clearHistory: 'ہسٹری صاف کریں',
    openQr: 'کیو آر کھولیں',

    howItWorksTitle: 'یہ کیسے کام کرتا ہے؟',
    step1Title: '1. فائل اپلوڈ کریں',
    step1Desc: 'پہلے موبائل سے پی ڈی ایف یا کوئی بھی فائل منتخب کریں۔',
    step2Title: '2. کیو آر کوڈ سکین کریں',
    step2Desc: 'دوسرے موبائل کے کیمرے یا اسی ایپ کے سکینر سے سکین کریں۔',
    step3Title: '3. فوری منتقلی',
    step3Desc: 'فائل براہ راست دوسرے موبائل میں ڈاؤنلوڈ اور محفوظ ہو جائے گی۔',
    recentSidebarTitle: 'حالیہ سرگرمی',
    viewAllHistory: 'سب دیکھیں',
    privacyNote: 'فائلیں عارضی طور پر محفوظ رہتی ہیں اور معیاد ختم ہوتے ہی خود بخود حذف ہو جاتی ہیں۔',

    switchLangLabel: 'EN',
    darkMode: 'ڈارک موڈ',
    lightMode: 'لائٹ موڈ',
  },
  en: {
    appName: 'QR Drop',
    tagline: 'Instant phone-to-phone file transfer via QR code',
    navHome: 'Home',
    navSend: 'Send',
    navScan: 'Scan',
    navHistory: 'History',
    navDashboard: 'Dashboard',
    installApp: 'Install App',
    installIOS: 'iOS App',
    bootCalibrating: 'Calibrating QR matrix',
    bootReady: 'Ready to transfer',
    bootSkip: 'Skip',
    heroHeadline: 'Move files from one phone to another with a single scan.',
    heroSubheadline: 'Upload a PDF, image, or document to generate a live QR code. Scan it from the second phone to save the file directly in real time.',
    heroPrimaryCta: 'Start Sending Files',
    heroSecondaryCta: 'Scan a QR Code',
    heroSpecLine: 'Up to 50 MB · PDF & any file · Auto-expiring transfers',
    demoSenderLabel: 'Sender phone',
    demoReceiverLabel: 'Receiver phone',
    demoPdfName: 'Invoice_2026.pdf',
    demoTransferred: 'Saved on device',
    demoTriggerLabel: 'Replay beam',
    photoShowcaseCaption: 'No accounts, no cables, and no email attachments. Point one phone at the QR code and the transfer finishes directly in the browser.',
    specMaxSizeLabel: 'Max file size',
    specExpiryLabel: 'Auto-expiry options',
    specAccountsLabel: 'Accounts required',
    specSyncLabel: 'Real-time status sync',
    bentoTitle: 'Built for quick handoffs between two phones',
    bentoSubtitle: 'Every upload and download displays clear visual feedback and removes itself automatically after expiry.',
    cap1Title: '01. Live QR matrix loader',
    cap1Desc: 'Uploads and downloads assemble a real geometric QR matrix cell by cell as bytes move across. Drag the slider or press play to preview it.',
    cap1Replay: 'Run loader',
    cap2Title: '02. Live delivery receipt',
    cap2Desc: 'Watch the sender screen update automatically the moment the other phone scans the code and completes the download.',
    cap3Title: '03. Auto-expiring privacy',
    cap3Desc: 'Choose whether a link self-destructs after 1 download, 10 minutes, 1 hour, or 24 hours.',
    cap4Title: '04. Works on any phone pair',
    cap4Desc: 'Android, iPhone, or desktop. Scan with the built-in camera reader, your phone camera app, or enter the 6-character pairing code.',
    ctaHeading: 'Ready to move your first file?',
    ctaSubheading: 'Upload a PDF or photo and scan the generated QR code from your other phone.',
    replayIntro: 'Replay intro',
    footerPrivacy: 'Temporary transfers delete automatically',
    iosTitle: 'Install on iPhone',
    iosStep1: 'Tap the Share button in the Safari toolbar.',
    iosStep2: 'Scroll down and choose Add to Home Screen.',
    close: 'Close',
    offlineBanner: 'You are offline — reconnect to send or receive files.',

    sendHeading: 'Upload a file',
    sendSubheading: 'Pick a PDF, image, or document to generate an instant QR code.',
    dropTitle: 'Select a file or drop it here',
    dropHint: 'PDF, images, docs, ZIP, audio, or video (up to 50 MB)',
    chooseFile: 'Choose file',
    choosePdfQuick: 'Pick PDF',
    maxSizeNote: 'Up to 50 MB',
    oneTimeLabel: 'One-time transfer',
    oneTimeDesc: 'Automatically deletes the file from the server after the first download.',
    pinLockLabel: 'PIN lock (4–6 digits)',
    pinLockDesc: 'Require a numeric PIN before anyone can preview or download after scanning.',
    pinPlaceholder: 'Enter 4–6 digit PIN',
    pinInvalid: 'Please enter a valid 4 to 6 digit numeric PIN.',
    pinBadge: 'PIN locked',
    pinShareNote: 'This PIN is never stored in the QR code — share it separately with the receiver.',
    bundleTitle: 'Files to bundle (ZIP)',
    bundleNameLabel: 'ZIP archive name (optional)',
    bundleNamePlaceholder: 'QRDrop-Bundle',
    bundleAddMore: 'Add more files',
    bundleClearAll: 'Clear all',
    bundleUploadBtn: 'Create ZIP & Generate QR',
    bundleZipping: 'Uploading & bundling ZIP…',
    bundleMaxFilesError: 'You can bundle up to 20 files at once.',
    bundleFilesLabel: 'files',
    bundleContentsTitle: 'Included in this ZIP archive',
    e2eeLabel: 'End-to-end encryption (E2EE)',
    e2eeDesc: 'Encrypts files right inside your browser before upload. The key stays only in the QR link.',
    e2eeBadge: 'E2EE',
    e2eeEncrypting: 'Encrypting on your device…',
    e2eeShareNote: 'The decryption key lives only in this QR code link — the server never sees your file or filename.',
    e2eeCopyKey: 'Copy key',
    e2eeKeyRequiredTitle: 'Decryption key required',
    e2eeKeyRequiredDesc: 'This transfer is end-to-end encrypted. Scan the full QR code or paste the key/share link below.',
    e2eeKeyPlaceholder: 'Paste decryption key or full QR link',
    e2eeKeyInvalid: 'Please enter a valid decryption key or full QR share link.',
    e2eeDecrypting: 'Decrypting on your device…',
    e2eeDecryptFailed: 'Could not decrypt — wrong key or the file was tampered with.',
    e2eeDecryptedSuccess: 'Decrypted & verified on your device!',
    e2eeDecryptBtn: 'Decrypt & unlock',
    e2eeServerBlindLabel: 'Encrypted file (contents & name hidden from server)',
    e2eeUnavailable: 'Encryption is not supported in this browser.',
    airGapLabel: 'Zero-server animated QR',
    airGapDesc: 'Embed small PDFs (~3 KB compressed) directly inside cycling QR frames with zero server upload.',
    airGapBadge: 'Zero-server · Offline',
    airGapPinRequired: 'Enter a 4–6 digit PIN to encrypt the animated QR sequence.',
    airGapStartBtn: 'Start Animated QR',
    airGapFallbackNote: 'Compressed size exceeded ~3 KB — switching to encrypted server upload instead.',
    airGapReadyTitle: 'Animated QR playing',
    airGapZeroServerNote: '0 bytes uploaded to server — data lives solely in the QR frames.',
    airGapReceivingTitle: 'Capturing animated QR frames',
    airGapAllFramesCaptured: 'All frames captured! Enter the sender PIN to decrypt and save.',
    fileRevokedDesc: 'This transfer link has been revoked by the sender.',
    blurProtectLabel: 'Screenshot shield (blur on focus loss)',
    blurProtectDesc: 'Blurs document previews instantly whenever the recipient switches apps or blurs the window.',
    blurProtectBadge: 'Blur shield',
    blurOverlayTitle: 'Content hidden while unfocused',
    blurOverlayDesc: 'Return to this window or tap below to reveal the sensitive preview.',
    blurToggleBtn: 'Blur shield',
    resumeAvailableTitle: 'Paused download found',
    resumeAvailableDesc: 'Saved locally — pick up right where your connection left off.',
    resumeBtn: 'Resume download',
    startOverBtn: 'Start over',
    pauseDownloadBtn: 'Pause',
    downloadPausedDesc: 'Connection paused or dropped — progress is saved in browser storage and ready to resume.',
    readReceiptOpened: 'Your file was opened at',
    readReceiptDestroyed: 'and destroyed.',
    readReceiptWaiting: 'Live read receipt armed',
    recipientProgressLabel: 'Recipient is',
    remainingLabel: 'remaining',
    calculatingEta: 'estimating time…',
    selfDestructTimerLabel: 'Self-destruct countdown',
    expiryLabel: 'Link expires after',
    expiryOneDownload: '1 download',
    expiry10m: '10 min',
    expiry1h: '1 hour',
    expiry24h: '24 hours',
    expiryOneDownloadNote: 'Self-destructs immediately after the first download completes (or after 24 hours if unused).',
    minutes: 'min',
    uploadingLabel: 'Uploading file…',
    uploadFailed: 'Upload failed. Please try again.',
    fileTooLarge: 'File exceeds the 50 MB limit. Please choose a smaller file.',

    qrReadyTitle: 'QR code ready',
    qrInstruction: 'Scan from the other phone using this app or your phone camera.',
    manualCodeLabel: 'Or enter this 6-character code',
    copyCode: 'Copy code',
    copied: 'Copied',
    copyLink: 'Copy link',
    shareLink: 'Share',
    newTransfer: 'Send another',
    deleteNow: 'Delete now',
    deleting: 'Deleting…',
    expiresIn: 'Expires in',
    expired: 'Expired',
    deleted: 'Deleted',
    downloads: 'downloads',
    scans: 'scans',
    oneTimeBadge: 'One-time',

    statusWaiting: 'Waiting for scan',
    statusScanned: 'QR code scanned',
    statusDownloading: 'Transferring file…',
    statusCompleted: 'File transferred',
    statusDeleted: 'File deleted',
    statusExpired: 'Link expired',
    liveActivity: 'Live transfer log',
    eventCreated: 'File uploaded and ready',
    eventScanned: 'Receiver scanned the QR code',
    eventUnlocked: 'Transfer unlocked with PIN',
    eventDownloading: 'Download started',
    eventCompleted: 'File saved on receiver',
    eventDeleted: 'File removed from server',
    eventExpired: 'Transfer expired',

    scanHeading: 'Scan a QR code',
    scanSubheading: 'Point your camera at the QR code shown on the sender phone.',
    startCamera: 'Start camera',
    stopCamera: 'Stop camera',
    switchCamera: 'Switch camera',
    torchToggle: 'Flash',
    uploadQrImage: 'QR from gallery',
    cameraPermissionDenied: 'Camera access was blocked. Pick a QR screenshot from gallery or type the 6-character code.',
    cameraUnavailable: 'Camera is unavailable on this device. Enter the 6-character code below.',
    qrImageNotFound: 'No valid QR code was found in that image.',
    scanningHint: 'Align the QR code inside the frame',
    orEnterCode: 'Or enter 6-character code',
    codePlaceholder: 'e.g. K7M4PX',
    openFile: 'Open file',
    lookingUp: 'Looking up…',
    codeNotFound: 'No active file found for this code. It may have expired.',
    invalidCode: 'Please enter a valid 6-character code.',

    incomingTitle: 'Incoming file',
    fromDevice: 'From device',
    previewFile: 'Preview file',
    hidePreview: 'Hide preview',
    downloadFile: 'Save file',
    downloadingFile: 'Saving…',
    savedSuccess: 'File saved to your device!',
    downloadAgain: 'Download again',
    scanAnother: 'Scan another file',
    fileExpiredDesc: 'This transfer has expired and the file has been removed.',
    fileDeletedDesc: 'This file was deleted by the sender or after a one-time download.',
    oneTimeWarning: 'One-time transfer — this file will be removed after download completes.',
    pinRequiredTitle: 'This file is PIN protected',
    pinRequiredDesc: 'Enter the 4–6 digit PIN shared by the sender to preview or download.',
    pinUnlockBtn: 'Unlock file',
    pinUnlocking: 'Verifying…',
    pinWrong: 'Incorrect PIN. Please try again.',
    pinAttemptsLeft: 'attempts remaining',
    pinCooldown: 'Too many wrong attempts. Try again in',
    pinPermanentlyLocked: 'This transfer is locked after too many incorrect PIN attempts.',
    pinUnlockedMsg: 'Unlocked — you can now preview or save this file.',

    historyHeading: 'Recent transfers',
    historySubheading: 'Files sent and received from this device.',
    historyEmptyTitle: 'No transfers yet',
    historyEmptyDesc: 'Files you send or receive will appear here for quick reference.',
    filterAll: 'All',
    filterSent: 'Sent',
    filterReceived: 'Received',
    sentLabel: 'Sent',
    receivedLabel: 'Received',
    clearHistory: 'Clear history',
    openQr: 'Open QR',

    howItWorksTitle: 'How it works',
    step1Title: '1. Upload a file',
    step1Desc: 'Select a PDF or any file on the first phone.',
    step2Title: '2. Scan the QR code',
    step2Desc: 'Use this app scanner or the second phone camera.',
    step3Title: '3. Instant save',
    step3Desc: 'The file transfers directly to the second phone in real time.',
    recentSidebarTitle: 'Recent activity',
    viewAllHistory: 'View all',
    privacyNote: 'Files are stored temporarily and deleted automatically once they expire.',

    switchLangLabel: 'اردو',
    darkMode: 'Dark mode',
    lightMode: 'Light mode',
  },
};
