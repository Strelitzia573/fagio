// 行内代码里的文字像不像文件路径。像的话可以点开预览。
const EXT = 'md|markdown|txt|mjs|cjs|jsx?|tsx?|json|jsonl|py|ipynb|css|scss|html?|cs|cpp|hpp|java|kt|go|rs|rb|php|swift|sh|ps1|cmd|bat|sql|ya?ml|toml|ini|csv|tsv|xlsx?|docx?|pptx?|pdf|png|jpe?g|gif|webp|svg|mp4|webm|mp3|wav|xml|zip|vue|svelte|tex|bib|srt|log|rmd|epub';
const NAME = new RegExp(`\\.(${EXT})(:\\d+)?$`, 'i');
export function isPath(s) {
  if (s.length > 400 || /[<>"|?*\n\r{}]|^\w+:\/\/(?!\/)|^[\\/]{2}|\.\.\./.test(s)) return false;
  if (/^[A-Za-z]:[\\/]./.test(s) || /^file:\/\/\//i.test(s) || /^~[\\/]./.test(s)) return true;      // 绝对路径，文件夹也算
  if (/\s/.test(s) || !NAME.test(s) || /^(console|Math|window|process|document)\./.test(s) || /^@|^\.\w+$|[()=;,]/.test(s)) return false;
  return true;
}
