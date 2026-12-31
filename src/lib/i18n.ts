import type { Language } from '../types.ts';

export interface Copy {
  appName: string;
  tagline: string;
  navSend: string;
  navScan: string;
  navHistory: string;
  installApp: string;
  installIOS: string;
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
  expiryLabel: string;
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
    navSend: 'بھیجیں',
    navScan: 'سکین کریں',
    navHistory: 'ہسٹری',
    installApp: 'ایپ انسٹال',
    installIOS: 'آئی فون ایپ',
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
    expiryLabel: 'معیاد',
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
    navSend: 'Send',
    navScan: 'Scan',
    navHistory: 'History',
    installApp: 'Install App',
    installIOS: 'iOS App',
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
    expiryLabel: 'Expires in',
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
