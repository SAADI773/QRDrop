import { FileArchive, FileAudio, FileImage, FileText, FileVideo, File } from 'lucide-react';

interface Props {
  mimeType: string;
  fileName: string;
  size?: 'sm' | 'md' | 'lg';
}

export function FileTypeIcon({ mimeType, fileName, size = 'md' }: Props) {
  const lower = fileName.toLowerCase();
  const isPdf = mimeType === 'application/pdf' || lower.endsWith('.pdf');
  const isImage = mimeType.startsWith('image/');
  const isVideo = mimeType.startsWith('video/');
  const isAudio = mimeType.startsWith('audio/');
  const isArchive =
    mimeType.includes('zip') ||
    mimeType.includes('rar') ||
    mimeType.includes('tar') ||
    /\.(zip|rar|7z|tar|gz)$/.test(lower);
  const isDoc =
    isPdf ||
    mimeType.includes('word') ||
    mimeType.includes('text') ||
    mimeType.includes('sheet') ||
    mimeType.includes('presentation') ||
    /\.(doc|docx|txt|csv|xls|xlsx|ppt|pptx)$/.test(lower);

  const boxClass =
    size === 'sm'
      ? 'h-10 w-10 rounded-xl'
      : size === 'lg'
        ? 'h-14 w-14 rounded-2xl'
        : 'h-12 w-12 rounded-xl';
  const iconClass = size === 'sm' ? 'h-5 w-5' : size === 'lg' ? 'h-7 w-7' : 'h-6 w-6';

  if (isPdf) {
    return (
      <div className={`${boxClass} flex shrink-0 items-center justify-center bg-[#DC2626]/10 text-[#B91C1C] dark:bg-[#EF4444]/15 dark:text-[#FCA5A5]`}>
        <FileText className={iconClass} />
      </div>
    );
  }
  if (isImage) {
    return (
      <div className={`${boxClass} flex shrink-0 items-center justify-center bg-[#1D4ED8]/10 text-[#1D4ED8] dark:bg-[#3B82F6]/15 dark:text-[#93C5FD]`}>
        <FileImage className={iconClass} />
      </div>
    );
  }
  if (isVideo) {
    return (
      <div className={`${boxClass} flex shrink-0 items-center justify-center bg-[#0F766E]/10 text-[#0F766E] dark:bg-[#14B8A6]/15 dark:text-[#5EEAD4]`}>
        <FileVideo className={iconClass} />
      </div>
    );
  }
  if (isAudio) {
    return (
      <div className={`${boxClass} flex shrink-0 items-center justify-center bg-[#B45309]/10 text-[#B45309] dark:bg-[#F59E0B]/15 dark:text-[#FCD34D]`}>
        <FileAudio className={iconClass} />
      </div>
    );
  }
  if (isArchive) {
    return (
      <div className={`${boxClass} flex shrink-0 items-center justify-center bg-[#475569]/12 text-[#334155] dark:bg-[#94A3B8]/15 dark:text-[#CBD5E1]`}>
        <FileArchive className={iconClass} />
      </div>
    );
  }
  if (isDoc) {
    return (
      <div className={`${boxClass} flex shrink-0 items-center justify-center bg-[#1D4ED8]/10 text-[#1D4ED8] dark:bg-[#3B82F6]/15 dark:text-[#93C5FD]`}>
        <FileText className={iconClass} />
      </div>
    );
  }
  return (
    <div className={`${boxClass} flex shrink-0 items-center justify-center bg-[#64748B]/12 text-[#475569] dark:bg-[#94A3B8]/15 dark:text-[#CBD5E1]`}>
      <File className={iconClass} />
    </div>
  );
}
