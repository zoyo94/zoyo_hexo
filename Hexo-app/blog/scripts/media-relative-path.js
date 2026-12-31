'use strict';

/**
 * 文章正文媒体相对路径修正（只影响渲染后的 HTML，不改 Markdown 源文件）
 *
 * 背景：后端保存时会把媒体路径改写为相对路径（如 `标题/文件.png`、`clip.mp4`）以便导出 tgz；
 * 但 Hexo 文章页 URL 是 `/<标题>/`，原始 HTML 的 <video src="标题/文件.mp4"> 会被浏览器解析成
 * `/<标题>/标题/文件.mp4` 导致 404。这里把“含 / 的相对路径”补成站点根绝对路径，
 * 裸文件名（clip.mp4）保持不变（相对 /<标题>/ 正好指向文章附件目录）。
 * 外链（http/https、协议相对 //、data:、blob:、锚点 #）与已以 / 开头的路径不动。
 */
const MEDIA_TAG_RE = /<(?:img|video|source|audio)\b[^>]*>/gi;
const MEDIA_ATTR_RE = /(\s)(src|poster)\s*=\s*(["'])(.*?)\3/gi;

function toRootAbsoluteForHexo(url) {
    const raw = String(url == null ? '' : url).trim();
    if (!raw) return url;
    if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|\/|#)/i.test(raw)) return url;
    const p = raw.replace(/^\.\//, '');
    if (p.indexOf('/') === -1) return url; // 裸文件名保持相对（文章页 /<标题>/ 下解析正确）
    return '/' + p.replace(/^\/+/, '');
}

hexo.extend.filter.register('after_post_render', function (data) {
    if (!data || typeof data.content !== 'string') return data;
    data.content = data.content
        .replace(MEDIA_TAG_RE, function (tag) {
            return tag.replace(MEDIA_ATTR_RE, function (m, sp, attr, q, val) {
                return sp + attr + '=' + q + toRootAbsoluteForHexo(val) + q;
            });
        })
        // Hexo post_asset 可能生成 /./标题/文件 这类路径，统一规范成 /标题/文件
        .replace(/(\s(?:src|poster)\s*=\s*["'])\/\.\//gi, '$1/');
    return data;
});
