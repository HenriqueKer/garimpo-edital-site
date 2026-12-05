// Builds the public site: copies site/ and generates one page per niche (and niche × state)
// listing tenders still open for proposals, from the catalogue the daily job publishes.
//   node _build/build-pages.mjs --data <open.json path or URL> --out _site [--base https://garimpoedital.com.br]
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NICHES, UF_NAMES, inUf } from './niches.js';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(`--${n}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const SITE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(opt('out', '_site'));
const BASE = opt('base', 'https://garimpoedital.com.br').replace(/\/$/, '');
const DATA = opt('data', null);
const MAX_LIST = 60;
const MIN_INDEX = 3;   // pages with fewer open tenders are noindex (thin content)

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brTime = (s) => (s ? Date.parse(`${s.slice(0, 19)}-03:00`) : NaN);
const money = (v) => (v == null ? null : v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi`
    : `R$ ${Math.round(v).toLocaleString('pt-BR')}`);
const ddmm = (ms) => new Date(ms - 3 * 3600e3).toISOString().slice(5, 10).split('-').reverse().join('/');
const hhmm = (ms) => new Date(ms - 3 * 3600e3).toISOString().slice(11, 16);
const titleCase = (s) => String(s ?? '').toLowerCase().replace(/(^|[\s/(-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
    .replace(/\b(De|Da|Do|Das|Dos|E|Em|Para|Com)\b/g, (w) => w.toLowerCase());
const cap = (s) => String(s ?? '').charAt(0).toUpperCase() + String(s ?? '').slice(1);
const sentence = (s) => { const t = String(s ?? '').trim(); return t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t; };

async function loadData(src) {
    if (!src) throw new Error('--data is required');
    if (/^https?:/.test(src)) {
        const r = await fetch(src, { headers: { 'cache-control': 'no-cache' } });
        if (!r.ok) throw new Error(`data ${r.status}`);
        return r.json();
    }
    return JSON.parse(await fs.readFile(src, 'utf8'));
}

async function copySite(from, to) {
    await fs.rm(to, { recursive: true, force: true });
    await fs.mkdir(to, { recursive: true });
    for (const e of await fs.readdir(from, { withFileTypes: true })) {
        if (['_build', '.github', '.git', 'licitacoes', '_site', 'node_modules'].includes(e.name)) continue;
        await fs.cp(path.join(from, e.name), path.join(to, e.name), { recursive: true });
    }
}

async function write(rel, html) {
    const file = path.join(OUT, rel);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, html);
}

// ---------- page parts ----------
function shell({ title, description, canonical, noindex, crumbs, body, kw, uf }) {
    const ld = {
        '@context': 'https://schema.org', '@type': 'BreadcrumbList',
        itemListElement: crumbs.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${BASE}${url}` })),
    };
    const signup = `/?${new URLSearchParams({ ...(kw ? { kw } : {}), ...(uf ? { uf } : {}), utm_source: 'nicho' })}#cadastro`;
    return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${BASE}${canonical}">
${noindex ? '<meta name="robots" content="noindex,follow">\n' : ''}<meta name="theme-color" content="#0b1220">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${BASE}${canonical}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/style.css">
<link rel="stylesheet" href="/nicho.css">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
</head>
<body class="np">
<header class="hdr solid"><div class="wrap">
  <a class="brand" href="/"><img src="/favicon.svg" alt="">Garimpo Edital</a>
  <nav class="nav"><a class="l" href="/licitacoes/">Licitações por ramo</a><a class="btn sm" href="${esc(signup)}">Receber no e-mail</a></nav>
</div></header>
<main class="wrap">
<nav class="crumbs" aria-label="Você está em">${crumbs.map(([n, u], i) => (i < crumbs.length - 1 ? `<a href="${u}">${esc(n)}</a>` : `<span>${esc(n)}</span>`)).join(' <i>›</i> ')}</nav>
${body}
</main>
<footer class="nfoot"><div class="wrap">
  <p><b>Garimpo Edital</b> · Licitações do seu ramo, toda manhã no seu e-mail. Dados públicos do <a href="https://pncp.gov.br" rel="nofollow noopener">Portal Nacional de Contratações Públicas (PNCP)</a>, Lei 14.133/2021.</p>
  <p class="muted">Lista informativa, atualizada diariamente. Confira sempre o edital oficial antes de participar.</p>
  <p><a href="/privacidade.html">Política de privacidade</a> · <a href="/acessibilidade.html">Acessibilidade</a></p>
</div></footer>
</body>
</html>
`;
}

function card(r, slug, now) {
    const close = brTime(r.e);
    let dl = '';
    if (!Number.isNaN(close)) {
        const days = Math.floor((close - now) / 86_400_000);
        const cls = days <= 2 ? 'r' : days <= 6 ? 'a' : 'g';
        const when = days <= 0 ? 'Encerra hoje' : days === 1 ? 'Encerra amanhã' : `Encerra em ${days} dias`;
        dl = `<span class="dl ${cls}">⏰ ${when} · ${ddmm(close)} às ${hhmm(close)}</span>`;
    }
    const items = (r.i?.[slug] ?? []);
    const itemsLine = items.length ? `<div class="its">Itens: ${items.map((x) => esc(sentence(x))).join(' · ')}</div>` : '';
    const meta = [r.v ? `<b>${money(r.v)}</b>` : '<b>Valor sigiloso</b>', esc(r.m), `${esc(r.c)}/${esc(r.s)}`].filter(Boolean).join(' · ');
    return `<article class="mcard">${dl}<h3 class="ob">${esc(sentence(r.o))}</h3>${itemsLine}<div class="meta">${meta}</div><div class="ag">${esc(titleCase(r.a))}</div><a class="lk" href="${esc(r.u)}" rel="nofollow noopener" target="_blank">Ver edital no PNCP →</a></article>`;
}

function statsLine(rows, now) {
    const total = rows.reduce((t, r) => t + (r.v ?? 0), 0);
    const week = rows.filter((r) => { const c = brTime(r.e); return !Number.isNaN(c) && c - now < 7 * 86_400_000; }).length;
    return `<div class="stats"><div><b>${rows.length.toLocaleString('pt-BR')}</b><span>abertas agora</span></div>`
        + `<div><b>${total ? money(total) : '—'}</b><span>em valor estimado</span></div>`
        + `<div><b>${week.toLocaleString('pt-BR')}</b><span>encerram em 7 dias</span></div></div>`;
}

function cta(n, uf, extra = '') {
    const kw = n.keywords.filter((k) => !k.endsWith('*')).slice(0, 4).join(', ');
    const href = `/?${new URLSearchParams({ kw, ...(uf ? { uf } : {}), utm_source: 'nicho' })}#cadastro`;
    return `<aside class="ncta"><div><h2>Receba as novas licitações de ${esc(n.short)}${uf ? ` ${esc(inUf(uf))}` : ''} toda manhã</h2>
<p>${extra}Lemos as ~5 mil compras públicas publicadas por dia no PNCP, item por item, e mandamos só as do seu ramo. <b>14 dias grátis</b>, sem cartão.</p></div>
<a class="btn" href="${esc(href)}">Testar grátis <span class="arr">→</span></a></aside>`;
}

function faq(n, uf) {
    const where = uf ? ` ${inUf(uf)}` : '';
    const q = [
        ['De onde vêm essas licitações?', `Do Portal Nacional de Contratações Públicas (PNCP), onde prefeituras, estados e órgãos federais são obrigados a publicar suas compras pela Lei 14.133/2021. Aqui aparecem só as de ${n.name}${where} com prazo de proposta ainda aberto.`],
        [`Como participar de uma licitação de ${n.short}?`, 'Abra o edital no PNCP, confira os documentos de habilitação e o prazo, e envie a proposta pela plataforma indicada (Compras.gov.br, BLL, Licitanet, Portal de Compras Públicas e outras). Muitas compras de menor valor são exclusivas para ME/EPP.'],
        ['Com que frequência a página é atualizada?', 'Todos os dias pela manhã. Licitações encerradas saem da lista automaticamente.'],
    ];
    return `<section class="nfaq"><h2>Perguntas frequentes</h2>${q.map(([a, b]) => `<details><summary>${esc(a)}</summary><p>${esc(b)}</p></details>`).join('')}</section>`;
}

const sortRows = (rows) => rows.sort((a, b) => {
    const ca = brTime(a.e), cb = brTime(b.e);
    const da = Number.isNaN(ca) ? Infinity : ca, db = Number.isNaN(cb) ? Infinity : cb;
    return da - db || (b.v ?? 0) - (a.v ?? 0);
});

// ---------- build ----------
const data = await loadData(DATA);
const now = Date.now();
// Some objects name a patient or other private person (judicial orders for medicines etc.): never republish those.
const PRIVATE = /\b(pacientes?|residente|portador[a]? de|cpf|crian[cç]a [a-z]\.|processo judicial|mandado judicial|ordem judicial|decis[aã]o judicial|demanda judicial|a[cç][aã]o judicial)\b/i;
const all = (data.items ?? []).filter((r) => { const c = brTime(r.e); return (Number.isNaN(c) || c > now) && !PRIVATE.test(r.o); });
const updated = data.updated ?? new Date().toISOString().slice(0, 10);
const updatedBr = updated.split('-').reverse().join('/');
await copySite(SITE, OUT);

const sitemap = [['/', updated]];
const hub = [];
for (const n of NICHES) {
    const rows = sortRows(all.filter((r) => r.n.includes(n.slug)));
    const byUf = {};
    for (const r of rows) if (r.s) (byUf[r.s] ??= []).push(r);
    hub.push({ n, count: rows.length, ufs: Object.keys(byUf).length });
    const related = NICHES.filter((x) => x !== n).slice(0, 40);

    const ufChips = (cur) => `<div class="ufchips">${cur ? `<a href="/licitacoes/${n.slug}/">Brasil todo <small>${rows.length}</small></a>` : ''}${Object.keys(UF_NAMES).map((uf) => {
        const c = byUf[uf]?.length ?? 0;
        if (!c) return `<span class="off">${uf}</span>`;
        return uf === cur ? `<span class="on">${uf} <small>${c}</small></span>` : `<a href="/licitacoes/${n.slug}/${uf.toLowerCase()}/">${uf} <small>${c}</small></a>`;
    }).join('')}</div>`;
    const list = (rs, uf) => {
        if (!rs.length) return `<p class="empty">Nenhuma licitação de ${esc(n.short)} aberta${uf ? ` ${esc(inUf(uf))}` : ''} neste momento. Novas são publicadas todos os dias. Cadastre-se para receber assim que sair.</p>`;
        const more = rs.length - MAX_LIST;
        return `<div class="nlist">${rs.slice(0, MAX_LIST).map((r) => card(r, n.slug, now)).join('')}</div>${more > 0 ? cta(n, uf, `Esta página mostra as ${MAX_LIST} que encerram primeiro; há mais <b>${more}</b> abertas. `) : ''}`;
    };
    const relatedLinks = `<section class="nrel"><h2>Outros ramos</h2><div>${related.map((x) => `<a href="/licitacoes/${x.slug}/">${esc(x.name)}</a>`).join('')}</div></section>`;

    // national page
    const kw = n.keywords.filter((k) => !k.endsWith('*')).slice(0, 4).join(', ');
    await write(`licitacoes/${n.slug}/index.html`, shell({
        title: `Licitações de ${n.name} abertas hoje (${rows.length}) | Garimpo Edital`,
        description: `${rows.length} licitações de ${n.name} com proposta aberta em todo o Brasil, direto do PNCP. Prazos, valores e links dos editais, atualizados em ${updatedBr}.`,
        canonical: `/licitacoes/${n.slug}/`, noindex: rows.length < MIN_INDEX, kw,
        crumbs: [['Início', '/'], ['Licitações', '/licitacoes/'], [cap(n.name), `/licitacoes/${n.slug}/`]],
        body: `<h1>Licitações de ${esc(n.name)} abertas</h1>
<p class="lead">Compras públicas de ${esc(n.name)} com prazo de proposta aberto em todo o Brasil, publicadas no PNCP. <span class="upd">Atualizado em ${updatedBr}.</span></p>
${statsLine(rows, now)}${cta(n, null)}<h2 class="sub">Por estado</h2>${ufChips(null)}<h2 class="sub">Encerram primeiro</h2>${list(rows, null)}${faq(n, null)}${relatedLinks}`,
    }));
    sitemap.push([`/licitacoes/${n.slug}/`, updated, rows.length >= MIN_INDEX]);

    // state pages
    for (const uf of Object.keys(UF_NAMES)) {
        const rs = byUf[uf] ?? [];
        if (!rs.length) continue;
        await write(`licitacoes/${n.slug}/${uf.toLowerCase()}/index.html`, shell({
            title: `Licitações de ${n.name} ${inUf(uf)} abertas hoje (${rs.length}) | Garimpo Edital`,
            description: `${rs.length} licitações de ${n.name} ${inUf(uf)} com proposta aberta, direto do PNCP: prefeituras e órgãos de ${UF_NAMES[uf]}. Atualizado em ${updatedBr}.`,
            canonical: `/licitacoes/${n.slug}/${uf.toLowerCase()}/`, noindex: rs.length < MIN_INDEX, kw, uf,
            crumbs: [['Início', '/'], ['Licitações', '/licitacoes/'], [cap(n.name), `/licitacoes/${n.slug}/`], [UF_NAMES[uf], `/licitacoes/${n.slug}/${uf.toLowerCase()}/`]],
            body: `<h1>Licitações de ${esc(n.name)} ${esc(inUf(uf))}</h1>
<p class="lead">Compras públicas de ${esc(n.name)} de prefeituras e órgãos de ${esc(UF_NAMES[uf])} com prazo de proposta aberto, publicadas no PNCP. <span class="upd">Atualizado em ${updatedBr}.</span></p>
${statsLine(rs, now)}${cta(n, uf)}<h2 class="sub">Outros estados</h2>${ufChips(uf)}<h2 class="sub">Encerram primeiro</h2>${list(rs, uf)}${faq(n, uf)}${relatedLinks}`,
        }));
        sitemap.push([`/licitacoes/${n.slug}/${uf.toLowerCase()}/`, updated, rs.length >= MIN_INDEX]);
    }
}

// hub
hub.sort((a, b) => b.count - a.count);
await write('licitacoes/index.html', shell({
    title: 'Licitações abertas por ramo de atividade | Garimpo Edital',
    description: `Licitações abertas hoje em ${NICHES.length} ramos: limpeza, alimentos, medicamentos, informática, obras e mais. Dados do PNCP atualizados em ${updatedBr}.`,
    canonical: '/licitacoes/', crumbs: [['Início', '/'], ['Licitações', '/licitacoes/']],
    body: `<h1>Licitações abertas por ramo</h1>
<p class="lead">${all.length.toLocaleString('pt-BR')} compras públicas com proposta aberta, separadas por ramo e estado. Dados oficiais do PNCP. <span class="upd">Atualizado em ${updatedBr}.</span></p>
<div class="hub">${hub.map(({ n, count, ufs }) => `<a href="/licitacoes/${n.slug}/"><b>${esc(cap(n.name))}</b><span>${count.toLocaleString('pt-BR')} abertas · ${ufs} estados</span></a>`).join('')}</div>
<aside class="ncta"><div><h2>Não achou o seu ramo?</h2><p>No Garimpo Edital você escreve o que vende, com as suas palavras, e recebe toda manhã só as licitações que servem para você. <b>14 dias grátis.</b></p></div><a class="btn" href="/?utm_source=nicho#cadastro">Testar grátis <span class="arr">→</span></a></aside>`,
}));
sitemap.push(['/licitacoes/', updated, true]);

await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap
    .filter(([, , ok]) => ok !== false).map(([u, d]) => `<url><loc>${BASE}${u}</loc><lastmod>${d}</lastmod></url>`).join('\n')}\n</urlset>\n`);
await write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${BASE}/sitemap.xml\n`);
console.log(`[pages] ${all.length} open tenders → ${sitemap.length} pages (${sitemap.filter(([, , ok]) => ok !== false).length} indexable) in ${OUT}`);
