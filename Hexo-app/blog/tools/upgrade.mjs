#!/usr/bin/env node
/**
 * 依赖自动升级脚本（Hexo / Butterfly / md-editor-rt / 其余 npm 依赖）
 *
 * 用法（在 Hexo-app/blog 目录下）：
 *   npm run upgrade             # 升级 + 验证，任一步失败自动回滚
 *   npm run upgrade:check       # 只检查可升级项，不改任何文件
 *   node tools/upgrade.mjs --major   # 允许 md-editor-rt 跨主版本升级
 *   node tools/upgrade.mjs --no-rt   # 跳过 md-editor-rt
 *   node tools/upgrade.mjs --force   # git 工作区不干净时也继续
 *
 * 不自动升级（脚本只提示）：
 *   - source/md_editor：经典 Editor.md，上游已长期停更，按项目约定保持原样
 *   - vendor/hexo-renderer-markdown-it-plus：本地补丁版渲染器（file: 依赖），上游有新版时仅告警
 *
 * 升级流程：
 *   1. 检查 git 工作区是否干净（仅当 blog 位于 git 仓库内时）
 *   2. 备份 package.json / package-lock.json / md-editor-rt index.html 到 .upgrade-backup/<时间>/
 *   3. 查询 npm registry 最新版本，执行 npm install <pkg>@latest
 *   4. 更新 source/md-editor-rt/index.html importmap 中的 md-editor-rt 版本（默认只升同主版本，--major 才跨主版本）
 *   5. 验证：npm audit、hexo clean + generate 产物数量与关键文件、媒体相对路径渲染探针、md-editor-rt 导出符号检查
 *   6. 失败则回滚备份并 npm ci 恢复；成功保留最近 5 份备份
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BLOG_DIR = path.resolve(__dirname, '..');
const REGISTRY = (process.env.NPM_REGISTRY || 'https://registry.npmjs.org').replace(/\/+$/, '');
const BACKUP_ROOT = path.join(BLOG_DIR, '.upgrade-backup');

const argv = process.argv.slice(2);
const HAS = (flag) => argv.includes(flag);
const CHECK_ONLY = HAS('--check');
const ALLOW_RT_MAJOR = HAS('--major');
const FORCE = HAS('--force');
const SKIP_RT = HAS('--no-rt');

const RT_INDEX = path.join(BLOG_DIR, 'source/md-editor-rt/index.html');
const RT_IMPORT_RE = /(["']md-editor-rt["']\s*:\s*["']https:\/\/esm\.sh\/md-editor-rt@)([^"']+)(["'])/;
const SKIP_SPEC_RE = /^(?:file:|link:|git\+|git:|github:|https?:|workspace:|npm:)/i;
const KEEP_BACKUPS = 5;

const log = (...a) => console.log(...a);
const warn = (...a) => console.warn('⚠️ ', ...a);

// ───────────────────────── semver ─────────────────────────
function parseVer(v) {
    const m = String(v || '').trim().replace(/^v/, '').match(/^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/);
    return m ? { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] || null } : null;
}
function cmpVer(a, b) {
    const x = parseVer(a), y = parseVer(b);
    if (!x || !y) return 0;
    for (const k of ['major', 'minor', 'patch']) {
        if (x[k] !== y[k]) return x[k] - y[k];
    }
    if (x.pre && !y.pre) return -1;
    if (!x.pre && y.pre) return 1;
    if (x.pre && y.pre) return x.pre === y.pre ? 0 : (x.pre < y.pre ? -1 : 1);
    return 0;
}

// ───────────────────────── 网络 ─────────────────────────
async function fetchText(url, timeoutMs = 20000, headers = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
        const res = await fetch(url, {
            signal: ctrl.signal,
            headers: { 'user-agent': 'zoyo-hexo-upgrade-script', ...headers }
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.text();
    } finally {
        clearTimeout(timer);
    }
}
async function fetchJson(url, timeoutMs = 20000, headers = {}) {
    return JSON.parse(await fetchText(url, timeoutMs, headers));
}
function registryLatestUrl(name) {
    const enc = name.startsWith('@') ? name.replace('/', '%2F') : name;
    return `${REGISTRY}/${enc}/latest`;
}
async function getLatestVersion(name) {
    const j = await fetchJson(registryLatestUrl(name));
    if (!j || !j.version) throw new Error('registry 未返回版本号');
    return j.version;
}
async function getVersions(name) {
    const enc = name.startsWith('@') ? name.replace('/', '%2F') : name;
    const j = await fetchJson(`${REGISTRY}/${enc}`, 30000, { accept: 'application/vnd.npm.install-v1+json' });
    return Object.keys(j.versions || {});
}

// ───────────────────────── 工具 ─────────────────────────
function readJson(file) {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}
function walkFiles(dir) {
    let out = [];
    if (!fs.existsSync(dir)) return out;
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, ent.name);
        if (ent.isDirectory()) out = out.concat(walkFiles(p));
        else out.push(p);
    }
    return out;
}
function countPublicFiles() {
    return walkFiles(path.join(BLOG_DIR, 'public')).length;
}
function installedVersion(name, lock) {
    const fromLock = lock?.packages?.[`node_modules/${name}`]?.version;
    if (fromLock) return fromLock;
    const pkg = path.join(BLOG_DIR, 'node_modules', name, 'package.json');
    if (fs.existsSync(pkg)) {
        try { return JSON.parse(fs.readFileSync(pkg, 'utf8')).version || null; } catch { /* ignore */ }
    }
    return null;
}
function run(cmd, cmdArgs, { timeout = 300000, capture = true } = {}) {
    const r = spawnSync(cmd, cmdArgs, {
        cwd: BLOG_DIR,
        encoding: 'utf8',
        timeout,
        maxBuffer: 32 * 1024 * 1024,
        env: { ...process.env, npm_config_registry: REGISTRY },
        stdio: capture ? ['ignore', 'pipe', 'pipe'] : 'inherit'
    });
    return r;
}
function tail(text, n = 15) {
    return String(text || '').trim().split(/\r?\n/).slice(-n).join('\n');
}
function findGitRoot(startDir) {
    let dir = startDir;
    // eslint-disable-next-line no-constant-condition
    while (true) {
        if (fs.existsSync(path.join(dir, '.git'))) return dir;
        const parent = path.dirname(dir);
        if (parent === dir) return null;
        dir = parent;
    }
}

// ───────────────────────── 主流程 ─────────────────────────
async function main() {
    log(`📦 目录: ${BLOG_DIR}`);
    log(`🌐 registry: ${REGISTRY}`);
    log('');

    const pkgPath = path.join(BLOG_DIR, 'package.json');
    const lockPath = path.join(BLOG_DIR, 'package-lock.json');
    const pkg = readJson(pkgPath);
    const lock = fs.existsSync(lockPath) ? readJson(lockPath) : null;

    // 1. git 干净检查
    const gitRoot = findGitRoot(BLOG_DIR);
    let gitClean = true;
    if (gitRoot) {
        const st = spawnSync('git', ['status', '--porcelain'], { cwd: gitRoot, encoding: 'utf8' });
        if (st.status === 0 && st.stdout.trim()) {
            gitClean = false;
            if (!CHECK_ONLY && !FORCE) {
                console.error('❌ git 工作区不干净，为避免升级后无法区分改动，已中止。');
                console.error('   请先提交/暂存改动，或加 --force 忽略。当前改动：');
                console.error(st.stdout.trim().split('\n').slice(0, 10).map((l) => '   ' + l).join('\n'));
                process.exit(1);
            }
        }
    }
    if (!gitRoot) log('ℹ️  当前目录不在 git 仓库内，跳过工作区检查');

    // 2. 计算 npm 依赖可升级项
    const depGroups = [pkg.dependencies, pkg.devDependencies, pkg.optionalDependencies].filter(Boolean);
    const depNames = [...new Set(depGroups.flatMap((g) => Object.keys(g)))].sort();
    const npmUpdates = [];
    const skippedSpecs = [];
    const upstreamNotes = [];

    for (const name of depNames) {
        const spec = depGroups.map((g) => g[name]).find((s) => s != null);
        if (SKIP_SPEC_RE.test(String(spec))) {
            skippedSpecs.push({ name, spec });
            continue;
        }
        try {
            const latest = await getLatestVersion(name);
            const cur = installedVersion(name, lock);
            if (!cur || cmpVer(latest, cur) > 0) npmUpdates.push({ name, from: cur || '未安装', to: latest, spec });
        } catch (e) {
            warn(`查询 ${name} 最新版本失败: ${e.message}`);
        }
    }

    // vendor 渲染器上游提示（不自动替换）
    const vendorPkgPath = path.join(BLOG_DIR, 'vendor/hexo-renderer-markdown-it-plus/package.json');
    if (fs.existsSync(vendorPkgPath)) {
        const vp = readJson(vendorPkgPath);
        const base = parseVer(vp.version);
        if (base) {
            try {
                const upstream = await getLatestVersion(vp.name);
                if (cmpVer(upstream, `${base.major}.${base.minor}.${base.patch}`) > 0) {
                    upstreamNotes.push(
                        `vendor 渲染器 ${vp.name}: 本地 ${vp.version}，上游最新 ${upstream}（本地有补丁，不自动替换；需要时手动合并后更新 vendor/ 与 package-lock）`
                    );
                }
            } catch (e) {
                warn(`查询 ${vp.name} 上游版本失败: ${e.message}`);
            }
        }
    }

    // 3. md-editor-rt importmap 版本
    let rtPlan = null;
    if (!SKIP_RT && fs.existsSync(RT_INDEX)) {
        const html = await fsp.readFile(RT_INDEX, 'utf8');
        const m = html.match(RT_IMPORT_RE);
        if (!m) {
            warn('未在 source/md-editor-rt/index.html 的 importmap 中找到 md-editor-rt@版本，跳过 RT 升级');
        } else {
            const current = m[2];
            try {
                const latest = await getLatestVersion('md-editor-rt');
                const curV = parseVer(current);
                const latV = parseVer(latest);
                let target = latest;
                let majorNote = '';
                if (curV && latV && latV.major > curV.major) {
                    if (ALLOW_RT_MAJOR) {
                        majorNote = `跨主版本 ${curV.major} → ${latV.major}（--major 已允许）`;
                    } else {
                        const versions = await getVersions('md-editor-rt');
                        const sameMajor = versions
                            .filter((v) => { const p = parseVer(v); return p && p.major === curV.major && !p.pre; })
                            .sort(cmpVer);
                        target = sameMajor.length ? sameMajor[sameMajor.length - 1] : current;
                        majorNote = `最新为 ${latest}（主版本 ${latV.major}），默认只升同主版本；跨主版本请加 --major`;
                    }
                }
                if (cmpVer(target, current) > 0) {
                    rtPlan = { current, target, latest, majorNote, html, match: m };
                } else {
                    log(`ℹ️  md-editor-rt 已是最新可用版本（当前 ${current}，registry 最新 ${latest}）${majorNote ? ' — ' + majorNote : ''}`);
                }
            } catch (e) {
                warn(`查询 md-editor-rt 版本失败: ${e.message}`);
            }
        }
    }

    // 4. 输出计划
    log('── 升级计划 ──────────────────────────────────────────');
    if (npmUpdates.length) {
        for (const u of npmUpdates) log(`  npm  ${u.name.padEnd(38)} ${u.from}  →  ${u.to}`);
    } else {
        log('  npm 依赖已全部为最新版本');
    }
    if (rtPlan) {
        log(`  rt   md-editor-rt (esm.sh)                    ${rtPlan.current}  →  ${rtPlan.target}`);
        if (rtPlan.majorNote) log(`       说明: ${rtPlan.majorNote}`);
    }
    for (const s of skippedSpecs) log(`  跳过 ${s.name}（${s.spec}）`);
    log('  跳过 md_editor（经典 Editor.md，上游停更，按约定不升级）');
    for (const n of upstreamNotes) log(`  提示 ${n}`);
    log('──────────────────────────────────────────────────────');
    log('');

    if (CHECK_ONLY) {
        if (!npmUpdates.length && !rtPlan) log('✅ 没有可升级项');
        process.exit(0);
    }
    if (!npmUpdates.length && !rtPlan) {
        log('✅ 所有可升级项均为最新，无需改动');
        process.exit(0);
    }

    // 5. 备份
    const beforePublicFiles = countPublicFiles();
    const stamp = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
    const backupDir = path.join(BACKUP_ROOT, stamp);
    await fsp.mkdir(backupDir, { recursive: true });
    for (const rel of ['package.json', 'package-lock.json', 'source/md-editor-rt/index.html']) {
        const src = path.join(BLOG_DIR, rel);
        if (fs.existsSync(src)) await fsp.copyFile(src, path.join(backupDir, rel.replace(/\//g, '__')));
    }
    await fsp.writeFile(path.join(backupDir, 'manifest.json'), JSON.stringify({
        startedAt: new Date().toISOString(),
        before: {
            npm: Object.fromEntries(npmUpdates.map((u) => [u.name, u.from])),
            rt: rtPlan ? rtPlan.current : null,
            publicFiles: beforePublicFiles
        }
    }, null, 2));
    log(`🗂️  已备份到 ${backupDir}`);

    // 6. 应用
    let npmChanged = false;
    let rtChanged = false;
    try {
        if (npmUpdates.length) {
            log('⬆️  执行 npm install <pkg>@latest ...');
            const specs = npmUpdates.map((u) => `${u.name}@${u.to}`);
            const r = run('npm', ['install', ...specs, '--no-audit', '--no-fund', `--registry=${REGISTRY}`]);
            if (r.status !== 0) throw new Error(`npm install 失败（exit ${r.status}）\n${tail(r.stderr || r.stdout, 25)}`);
            npmChanged = true;
            log('   npm install 完成');
            // 同步 package.json 顶层的 hexo.version 字段
            try {
                const newPkg = readJson(pkgPath);
                const hexoInstalled = installedVersion('hexo', readJson(lockPath));
                if (newPkg.hexo && hexoInstalled && newPkg.hexo.version !== hexoInstalled) {
                    newPkg.hexo.version = hexoInstalled;
                    await fsp.writeFile(pkgPath, JSON.stringify(newPkg, null, 2) + '\n');
                }
            } catch { /* 非关键 */ }
        }

        if (rtPlan) {
            const updated = rtPlan.html.replace(RT_IMPORT_RE, (_s, p1, _v, p3) => `${p1}${rtPlan.target}${p3}`);
            await fsp.writeFile(RT_INDEX, updated);
            rtChanged = true;
            log(`⬆️  md-editor-rt importmap: ${rtPlan.current} → ${rtPlan.target}`);
        }

        // 7. 验证
        log('');
        log('🔍 开始验证 ...');

        // 7.1 md-editor-rt 导出符号与 esm.sh 可达性
        if (rtChanged) {
            const ver = rtPlan.target;
            const typeUrls = [
                `https://cdn.jsdelivr.net/npm/md-editor-rt@${ver}/lib/types/index.d.ts`,
                `https://unpkg.com/md-editor-rt@${ver}/lib/types/index.d.ts`
            ];
            let typesText = '';
            let lastErr = null;
            for (const u of typeUrls) {
                try { typesText = await fetchText(u); break; } catch (e) { lastErr = e; }
            }
            if (!typesText) throw new Error(`无法获取 md-editor-rt@${ver} 类型定义，无法确认导出 API: ${lastErr?.message}`);
            if (!/\bMdEditor\b/.test(typesText) || !/\bDropdownToolbar\b/.test(typesText)) {
                throw new Error(`md-editor-rt@${ver} 缺少本项目使用的导出（MdEditor / DropdownToolbar）`);
            }
            // esm.sh 必须能正常构建该版本
            const esmRes = await fetch(`https://esm.sh/md-editor-rt@${ver}`, { redirect: 'follow' });
            if (!esmRes.ok) throw new Error(`esm.sh md-editor-rt@${ver} 返回 HTTP ${esmRes.status}`);
            log(`   ✓ md-editor-rt@${ver} 导出 MdEditor / DropdownToolbar，esm.sh 可用`);
        }

        // 7.2 构建 + 产物检查
        log('   · 执行 npm run check（hexo clean + hexo generate）...');
        const build = run('npm', ['run', 'check']);
        if (build.status !== 0) throw new Error(`hexo 构建失败（exit ${build.status}）\n${tail(build.stderr || build.stdout, 25)}`);
        const publicFiles = countPublicFiles();
        if (publicFiles < 50) throw new Error(`构建产物数量异常: ${publicFiles} 个文件`);
        if (beforePublicFiles >= 50 && publicFiles < Math.floor(beforePublicFiles * 0.8)) {
            warn(`构建产物数量明显减少（${beforePublicFiles} → ${publicFiles}），请确认是否有页面缺失`);
        }
        const mustExist = [
            'public/index.html',
            'public/md_editor/index.html',
            'public/md-editor-rt/index.html',
            'public/md_editor/public/uploads/hello-world.md',
            'public/md-editor-rt/public/uploads/hello-world.md',
            'public/md_editor/js/common-utils.js',
            'public/md-editor-rt/js/main.js'
        ];
        for (const rel of mustExist) {
            if (!fs.existsSync(path.join(BLOG_DIR, rel))) throw new Error(`构建缺少关键产物: ${rel}`);
        }
        log(`   ✓ 构建成功，public/ 共 ${publicFiles} 个文件，关键页面与上传映射均在`);

        // 7.3 媒体相对路径渲染探针（验证 scripts/media-relative-path.js 仍生效）
        await verifyMediaProbe();

        // 7.4 漏洞审计
        let auditTotal = null;
        let auditRemaining = null;
        try {
            auditTotal = readAuditTotal();
            if (auditTotal > 0) {
                log(`   · npm audit 发现 ${auditTotal} 个漏洞，尝试 npm audit fix ...`);
                run('npm', ['audit', 'fix', '--no-fund', `--registry=${REGISTRY}`]);
                auditRemaining = readAuditTotal();
            }
            if (auditRemaining === null) auditRemaining = auditTotal;
            if (auditRemaining > 0) warn(`升级后仍有 ${auditRemaining} 个漏洞无法自动修复，请手动检查（未回滚）`);
            else log('   ✓ npm audit 0 漏洞');
        } catch (e) {
            warn(`npm audit 检查失败（忽略）: ${e.message}`);
        }

        // 8. 收尾
        const afterDeps = {};
        for (const u of npmUpdates) afterDeps[u.name] = installedVersion(u.name, readJson(lockPath)) || u.to;
        await fsp.writeFile(path.join(backupDir, 'manifest.json'), JSON.stringify({
            startedAt: new Date().toISOString(),
            finishedAt: new Date().toISOString(),
            status: 'success',
            before: { npm: Object.fromEntries(npmUpdates.map((u) => [u.name, u.from])), rt: rtPlan ? rtPlan.current : null, publicFiles: beforePublicFiles },
            after: { npm: afterDeps, rt: rtPlan ? rtPlan.target : null, publicFiles },
            auditRemaining
        }, null, 2));
        await pruneBackups();

        log('');
        log('🎉 升级完成');
        if (npmUpdates.length) {
            log('   变更：');
            for (const u of npmUpdates) log(`   - ${u.name}: ${u.from} → ${afterDeps[u.name]}`);
        }
        if (rtPlan) log(`   - md-editor-rt: ${rtPlan.current} → ${rtPlan.target}`);
        log(`   备份保留在: ${backupDir}`);
        log('   如确认无问题，请在仓库中提交 package.json / package-lock.json / source/md-editor-rt/index.html');
    } catch (err) {
        warn(`升级失败: ${err.message}`);
        log('');
        log('↩️  开始回滚 ...');
        await rollback(backupDir, { npmChanged });
        console.error('❌ 升级已回滚，仓库保持在升级前状态。');
        process.exit(1);
    }
}

// ───────────────────────── 验证辅助 ─────────────────────────
async function verifyMediaProbe() {
    const probeMd = path.join(BLOG_DIR, 'source/_posts/zz-upgrade-probe.md');
    const probeDir = path.join(BLOG_DIR, 'public/zz-upgrade-probe');
    const content = [
        '---',
        'title: zz-upgrade-probe',
        'date: 2020-01-01 00:00:00',
        '---',
        '![probe](zz-upgrade-probe/p.png)',
        '',
        '<video src="zz-upgrade-probe/v.mp4" controls="controls"></video>',
        '',
        '![ext](https://example.com/ext.png)',
        ''
    ].join('\n');
    try {
        await fsp.writeFile(probeMd, content, 'utf8');
        const gen = run('npm', ['run', 'build']);
        if (gen.status !== 0) throw new Error(`探针构建失败:\n${tail(gen.stderr || gen.stdout, 20)}`);
        const page = path.join(probeDir, 'index.html');
        if (!fs.existsSync(page)) throw new Error('探针文章页面未生成: public/zz-upgrade-probe/index.html');
        const html = await fsp.readFile(page, 'utf8');
        const imgOk = /<img[^>]+src="\/zz-upgrade-probe\/p\.png"/.test(html);
        const videoOk = /<video[^>]+src="\/zz-upgrade-probe\/v\.mp4"/.test(html);
        const extOk = html.includes('src="https://example.com/ext.png"');
        if (!imgOk || !videoOk) {
            throw new Error(`媒体相对路径渲染探针失败（img=${imgOk}, video=${videoOk}）：scripts/media-relative-path.js 可能失效或渲染器行为改变`);
        }
        if (!extOk) throw new Error('外链图片被错误改写，渲染过滤器异常');
        log('   ✓ 媒体相对路径渲染探针通过（图片/视频 → 根绝对路径，外链未改动）');
    } finally {
        try { await fsp.rm(probeMd, { force: true }); } catch { /* ignore */ }
    }
    // 清掉探针产物，恢复干净构建
    const clean = run('npm', ['run', 'check']);
    if (clean.status !== 0) throw new Error(`探针清理后重建失败:\n${tail(clean.stderr || clean.stdout, 20)}`);
    if (fs.existsSync(probeDir)) throw new Error('探针产物未被清理: public/zz-upgrade-probe');
}

function readAuditTotal() {
    const r = run('npm', ['audit', '--json', `--registry=${REGISTRY}`]);
    const text = r.stdout || '';
    const start = text.indexOf('{');
    if (start === -1) throw new Error(tail(text || r.stderr, 5));
    const json = JSON.parse(text.slice(start));
    const total = json?.metadata?.vulnerabilities?.total;
    if (typeof total !== 'number') throw new Error('audit 输出缺少 metadata.vulnerabilities.total');
    return total;
}

async function rollback(backupDir, { npmChanged }) {
    try {
        for (const rel of ['package.json', 'package-lock.json', 'source/md-editor-rt/index.html']) {
            const bak = path.join(backupDir, rel.replace(/\//g, '__'));
            if (fs.existsSync(bak)) await fsp.copyFile(bak, path.join(BLOG_DIR, rel));
        }
        if (npmChanged) {
            const r = run('npm', ['ci', '--no-audit', '--no-fund', `--registry=${REGISTRY}`], { timeout: 600000 });
            if (r.status !== 0) warn(`回滚时 npm ci 失败，请手动执行 npm ci：\n${tail(r.stderr, 10)}`);
        }
        run('npm', ['run', 'check'], { timeout: 300000 });
        log('   已恢复 package.json / package-lock.json / index.html 并重新构建');
    } catch (e) {
        warn(`回滚过程异常: ${e.message}，请手动检查 ${backupDir}`);
    }
}

async function pruneBackups() {
    try {
        if (!fs.existsSync(BACKUP_ROOT)) return;
        const dirs = (await fsp.readdir(BACKUP_ROOT, { withFileTypes: true }))
            .filter((d) => d.isDirectory())
            .map((d) => d.name)
            .sort()
            .reverse();
        for (const old of dirs.slice(KEEP_BACKUPS)) {
            await fsp.rm(path.join(BACKUP_ROOT, old), { recursive: true, force: true });
        }
    } catch { /* ignore */ }
}

main().catch((e) => {
    console.error('❌ 脚本异常:', e?.stack || e);
    process.exit(1);
});
