// _tools/build-site.mjs
//
// Strona aplikacji Spokojny Rodzic / Calm Parent i poradnik w 5 językach:
//   pl: /spokojny-rodzic/  + /poradnik/{slug}/
//   en: /en/               + /en/guide/{slug}/
//   de: /de/               + /de/ratgeber/{slug}/
//   fr: /fr/               + /fr/guide/{slug}/
//   es: /es/               + /es/guia/{slug}/
// Treść w _tools/content/{lang}.mjs. Artykuły łączy wspólne `id`, z niego
// powstają znaczniki hreflang i przełącznik języka.
//
// Mapa tych stron trafia do osobnego pliku sitemap-spokojny-rodzic.xml
// (sitemap.xml prowadzimy ręcznie dla reszty skudev.pl), robots.txt wskazuje oba.
//
// Katalog zaczyna się od "_", więc GitHub Pages (Jekyll) go nie publikuje.
// Run: node _tools/build-site.mjs

import fs from 'fs'
import crypto from 'crypto'
import path from 'path'
import { fileURLToPath } from 'url'
import pl from './content/pl.mjs'
import en from './content/en.mjs'
import de from './content/de.mjs'
import fr from './content/fr.mjs'
import es from './content/es.mjs'
import { VIDEOS, VIDEO_UI } from './content/videos.mjs'
import PREGNANCY from './content/pregnancy.mjs'
import { EXAM_PERIODS, EXAM_VISITS_NOTE } from './content/exams-pl.mjs'
import { RULES as BENEFIT_RULES, WIZARD_ITEMS, benefitsCalc, benefitsWizard } from './content/benefits-pl.mjs'
import { LEAVE_RULES, leaveCalc } from './content/leave-pl.mjs'
import { ULGA_RULES, ulgaCalc } from './content/ulga-pl.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SITE = 'https://skudev.pl'
const UPDATED = '2026-09-27'
// Artykuł z własną datą (pole published, ISO) pokazuje ją w języku strony.
const articleDate = (L, a) => (a.published
  ? new Intl.DateTimeFormat(L.lang, { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(`${a.published}T12:00:00`))
  : L.ui.date)
const LANGS = [pl, en, de, fr, es]
// Ciąża (paź 2026): narzędzia i artykuły ciążowe przed artykułami o niemowlęciu.
for (const L of LANGS) {
  const P = PREGNANCY[L.lang]
  L.pui = P.ui
  // Kalkulator zasiłku i kreator świadczeń: polskie przepisy, tylko PL.
  L.tools = L.lang === 'pl' ? [...P.tools, benefitsCalc, leaveCalc, benefitsWizard, ulgaCalc] : P.tools
  L.articles = [...P.articles, ...L.articles.filter(a => !P.articles.some(x => x.id === a.id))]
}
const X_DEFAULT = 'en'
const SITEMAP = 'sitemap-spokojny-rodzic.xml'

// Wersja w adresie arkusza stylów: po każdej zmianie sr.css przeglądarki
// pobierają nowy plik zamiast trzymać stary w pamięci (GitHub Pages: 10 min).
const CSS_VERSION = crypto.createHash('md5').update(fs.readFileSync(path.join(ROOT, 'assets', 'sr.css'))).digest('hex').slice(0, 8)

const play = (medium, campaign) =>
  `https://play.google.com/store/apps/details?id=pl.skudev.spokojnyrodzic&amp;referrer=utm_source%3Dskudev%26utm_medium%3D${medium}%26utm_campaign%3D${campaign}`

const PLAY_ICON = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 2.5v19l10-9.5L4 2.5zm11.4 10.8l2.6 2.5-11.2 6.3 8.6-8.8zm0-2.6L6.8 1.9 18 8.2l-2.6 2.5zm4.3-1.5l3 1.7c.8.5.8 1.7 0 2.2l-3 1.7-2.8-2.8 2.8-2.8z"/></svg>'

const attr = s => String(s).replace(/&(?!amp;)/g, '&amp;').replace(/"/g, '&quot;')
const plain = s => String(s).replace(/<[^>]+>/g, '')

// ─── Adresy i odpowiedniki w innych językach ─────────────────────────────────

const landingUrl = L => L.appPath
const indexUrl = L => L.guidePath
const articleUrl = (L, id) => `${L.guidePath}${L.articles.find(a => a.id === id).slug}/`
const articleUrlOrNull = (L, id) => (hasArticle(L, id) ? articleUrl(L, id) : null)
const toolUrl = (L, id) => `${L.guidePath}${L.tools.find(t => t.id === id).slug}/`
const toolUrlOrNull = (L, id) => (L.tools.some(t => t.id === id) ? toolUrl(L, id) : null)

function alternates(urlFor) {
  return LANGS.map(L => {
    const rel = urlFor(L)
    return rel ? { lang: L.lang, href: SITE + rel } : { lang: L.lang, href: SITE + L.guidePath, missing: true }
  })
}
const hasArticle = (L, id) => L.articles.some(a => a.id === id)

// ─── Wspólne kawałki HTML ────────────────────────────────────────────────────

function head({ L, title, description, url, image, alts, jsonLd, type = 'article' }) {
  const real = alts.filter(a => !a.missing)
  const xdef = real.find(a => a.lang === X_DEFAULT) || real[0]
  return `<!DOCTYPE html>
<html lang="${L.lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${plain(title)}</title>
  <meta name="description" content="${attr(description)}">
  <link rel="canonical" href="${SITE}${url}">
${real.map(a => `  <link rel="alternate" hreflang="${a.lang}" href="${a.href}">`).join('\n')}
  <link rel="alternate" hreflang="x-default" href="${xdef.href}">
  <meta property="og:title" content="${attr(plain(title))}">
  <meta property="og:description" content="${attr(description)}">
  <meta property="og:type" content="${type}">
  <meta property="og:url" content="${SITE}${url}">
  <meta property="og:image" content="${SITE}${image}">
  <meta property="og:locale" content="${L.ogLocale}">
  <meta name="twitter:card" content="summary_large_image">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,500;0,9..144,600;1,9..144,400;1,9..144,500&family=JetBrains+Mono:wght@400;500;600;700&family=Manrope:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
  <link rel="icon" type="image/png" href="/spokojny-rodzic/icon-192.png">
  <link rel="stylesheet" href="/assets/sr.css?v=${CSS_VERSION}">
  <script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
</head>
<body>`
}

function header(L, section, alts) {
  const switcher = LANGS.map(X => {
    const href = alts.find(a => a.lang === X.lang).href.replace(SITE, '')
    return X.lang === L.lang
      ? `<span class="lang-current" aria-current="true">${X.lang.toUpperCase()}</span>`
      : `<a href="${href}" hreflang="${X.lang}" lang="${X.lang}">${X.lang.toUpperCase()}</a>`
  }).join('')
  return `
  <header>
    <div class="container">
      <nav class="nav">
        <a href="${L.lang === 'pl' ? '/' : L.appPath}" class="logo">
          <div class="logo-mark">S</div>
          <div class="logo-text">${section}</div>
        </a>
        <div class="nav-links">
          <a href="${L.guidePath}" class="nav-back">${L.ui.navGuide}</a>
          <a href="${L.appPath}" class="nav-back">${L.ui.navApp}</a>
          <div class="lang-switch">${switcher}</div>
        </div>
      </nav>
    </div>
  </header>
  <main>`
}

function footer(L) {
  return `
  </main>
  <footer>
    <div class="container">
      <div class="footer-grid">
        <div>${L.ui.footer}</div>
        <ul class="footer-links">
          <li><a href="${L.guidePath}">${L.ui.navGuide}</a></li>
          <li><a href="mailto:skudev6@gmail.com">email</a></li>
          <li><a href="https://matiseekk-dot.github.io/babylog/privacy.html" target="_blank" rel="noopener">${L.ui.privacy}</a></li>
        </ul>
      </div>
    </div>
  </footer>
</body>
</html>
`
}

// Ściągawka do druku (PDF w assets/sr/{lang}/), na stronie poradnika i przy gorączce/objawach.
const cheatsheetBox = L => (L.cheatsheet
  ? `<div class="callout"><div class="callout-title">${L.cheatsheet.title}</div><p>${L.cheatsheet.text} <a href="/assets/sr/${L.lang}/sciagawka.pdf" download>${L.cheatsheet.link}</a></p></div>`
  : '')
const CHEATSHEET_ARTICLES = new Set(['fever', 'warning', 'thermometer', 'glass'])
// Ściągawka ciążowa (na razie tylko PL): babylog/scripts/build-pregnancy-cheatsheet.mjs
const pregSheetBox = L => (L.pui.sheet
  ? `<div class="callout"><div class="callout-title">${L.pui.sheet.title}</div><p>${L.pui.sheet.text} <a href="${L.pui.sheet.href}" download>${L.pui.sheet.link}</a></p></div>`
  : '')

// Film z YouTube (content/videos.mjs): na stronie najpierw nasza okładka,
// odtwarzacz youtube-nocookie ładuje się dopiero po kliknięciu.
const videoFor = (L, a) => VIDEOS[L.lang]?.[a.id]
const videoBlock = (L, a, v) => `<figure class="video">
          <a class="video-link" href="https://www.youtube.com/shorts/${v.id}" data-yt="${v.id}" aria-label="${attr(`${VIDEO_UI[L.lang].play}: ${v.title}`)}">
            <img src="/assets/sr/${L.lang}/video/${a.id}.jpg" alt="" width="360" height="640">
            <span class="video-play" aria-hidden="true"></span>
          </a>
          <figcaption>${VIDEO_UI[L.lang].note(v.sec)}</figcaption>
        </figure>
        <script>
          document.addEventListener('click', function (e) {
            var a = e.target.closest && e.target.closest('a[data-yt]')
            if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return
            e.preventDefault()
            var f = document.createElement('iframe')
            f.src = 'https://www.youtube-nocookie.com/embed/' + a.getAttribute('data-yt') + '?autoplay=1&playsinline=1&rel=0'
            f.title = a.getAttribute('aria-label')
            f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'
            f.allowFullscreen = true
            f.className = 'video-frame'
            a.replaceWith(f)
          })
        </script>`
const videoLd = (L, a, v) => ({
  '@type': 'VideoObject',
  name: v.title,
  description: a.description,
  thumbnailUrl: `${SITE}/assets/sr/${L.lang}/video/${a.id}.jpg`,
  uploadDate: v.date,
  duration: `PT${v.sec}S`,
  embedUrl: `https://www.youtube.com/embed/${v.id}`,
  url: `https://www.youtube.com/shorts/${v.id}`,
  inLanguage: L.lang,
})

const guideCard = (L, a) => {
  const v = videoFor(L, a)
  const badge = v ? `<span class="guide-video" aria-hidden="true">▶ ${v.sec} s</span>` : ''
  return `<a class="guide-card" href="${L.guidePath}${a.slug}/"><span class="guide-emoji">${a.emoji}</span>${badge}<h3>${a.title}</h3><p>${a.teaser}</p></a>`
}

const toolCard = (L, tool) =>
  `<a class="guide-card tool-card" href="${toolUrl(L, tool.id)}"><span class="guide-emoji">${tool.emoji}</span><span class="guide-video" aria-hidden="true">${L.pui.tools}</span><h3>${tool.title}</h3><p>${tool.teaser}</p></a>`

// Odnośnik z artykułu do narzędzia (np. torba do szpitala → kalkulator terminu).
const toolBox = (L, id) => {
  const tool = L.tools.find(t => t.id === id)
  return tool ? `<a class="tool-box" href="${toolUrl(L, id)}"><span class="tool-box-emoji">${tool.emoji}</span><span>${L.pui.toolCta}</span><span aria-hidden="true">›</span></a>` : ''
}

// Sekcje poradnika: ciąża i niemowlę osobno.
const sectionGrid = (L, section) => {
  const list = L.articles.filter(a => (a.section || 'baby') === section)
  return list.length ? `<h2 class="guide-section-title">${L.pui[section]}</h2>
        <div class="guide-grid">
          ${list.map(a => guideCard(L, a)).join('\n          ')}
        </div>` : ''
}

function block(b) {
  if (b.h2) return `<h2>${b.h2}</h2>`
  if (b.p) return `<p>${b.p}</p>`
  if (b.ul) return `<ul>${b.ul.map(li => `<li>${li}</li>`).join('')}</ul>`
  if (b.ol) return `<ol>${b.ol.map(li => `<li>${li}</li>`).join('')}</ol>`
  if (b.callout) return `<div class="callout"><div class="callout-title">${b.callout.title}</div><p>${b.callout.text}</p></div>`
  if (b.table) {
    const n = b.table.head.length
    return `<div class="table-wrap"><table><thead><tr>${b.table.head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${
      b.table.rows.map(r => `<tr${r[n] ? ' class="urgent"' : ''}>${r.slice(0, n).map((c, i) =>
        `<td${i === 1 ? ' class="num"' : ''}>${i === 0 ? `<strong>${c}</strong>` : c}</td>`).join('')}</tr>`).join('')
    }</tbody></table></div>`
  }
  throw new Error('Nieznany blok: ' + JSON.stringify(b))
}

// ─── Strony ──────────────────────────────────────────────────────────────────

function landingPage(L) {
  const T = L.landing
  const url = landingUrl(L)
  const alts = alternates(landingUrl)
  const img = `/assets/sr/${L.lang}`
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'MobileApplication',
    name: L.appName,
    alternateName: L.lang === 'pl' ? 'Calm Parent' : 'Spokojny Rodzic',
    operatingSystem: 'Android',
    applicationCategory: 'HealthApplication',
    inLanguage: L.lang,
    description: T.description,
    url: SITE + url,
    installUrl: 'https://play.google.com/store/apps/details?id=pl.skudev.spokojnyrodzic',
    image: `${SITE}${img}/og.jpg`,
    offers: { '@type': 'Offer', price: '0', priceCurrency: L.currency },
    author: { '@type': 'Person', name: 'Mateusz', url: `${SITE}/` },
  }
  return `${head({ L, title: T.title, description: T.description, url, image: `${img}/og.jpg`, alts, jsonLd, type: 'website' })}
${header(L, `skudev · <em>${L.appName.toLowerCase()}</em>`, alts)}

    <section class="hero">
      <div class="container">
        <div class="hero-eyebrow">${T.eyebrow}</div>
        <h1>${T.h1}</h1>
        <p class="hero-lead">${T.lead}</p>
        <div class="hero-ctas">
          <a class="btn btn-play" href="${play('web', `${L.lang}-hero`)}" rel="noopener">${PLAY_ICON}${L.ui.cta}</a>
          <a class="btn btn-ghost" href="${L.guidePath}">${T.guideButton}</a>
        </div>
        <div class="hero-status">${T.status}</div>
      </div>
    </section>

    <section class="story">
      <div class="container">
        <div class="story-inner">
          <div class="story-label">${T.storyLabel}</div>
          <p class="story-quote">${T.story}</p>
          <div class="story-author">${T.storyAuthor}</div>
        </div>
      </div>
    </section>

    <section class="features">
      <div class="container">
        <div class="section-label">${T.featuresLabel}</div>
        <h2 class="section-title">${T.featuresTitle}</h2>
        <div class="features-grid">
          ${T.features.map((f, i) => `<div class="feature">
            <div class="feature-num">${String(i + 1).padStart(2, '0')}</div>
            <span class="feature-emoji">${f.emoji}</span>
            <h3>${f.title}</h3>
            <p>${f.text}</p>
          </div>`).join('\n          ')}
        </div>
      </div>
    </section>

    <section class="preview">
      <div class="container">
        <div class="section-label">${T.previewLabel}</div>
        <h2 class="section-title">${T.previewTitle}</h2>
        <div class="phones-row">
          ${T.phones.map(p => `<div class="phone">
            <div class="phone-frame">
              <div class="phone-screen">
                <img src="${img}/${p.img}.webp" width="600" height="1200" alt="${attr(p.alt)}">
              </div>
            </div>
            <div class="phone-meta">
              <div class="phone-label">${p.label}</div>
              <div class="phone-title">${p.title}</div>
              <div class="phone-desc">${p.desc}</div>
            </div>
          </div>`).join('\n          ')}
        </div>
      </div>
    </section>

    <section class="guides">
      <div class="container">
        <div class="section-label">${T.guidesLabel}</div>
        <h2 class="section-title">${L.index.h1}</h2>
        <div class="guide-grid">
          ${L.tools.map(tool => toolCard(L, tool)).join('\n          ')}
          ${L.articles.map(a => guideCard(L, a)).join('\n          ')}
        </div>
      </div>
    </section>

    <section class="cta">
      <div class="container">
        <div class="cta-inner">
          <div class="section-label">${T.ctaLabel}</div>
          <h2 class="cta-title">${T.ctaTitle}</h2>
          <p class="cta-lead">${T.ctaLead}</p>
          <a class="btn btn-play" href="${play('web', `${L.lang}-cta`)}" rel="noopener">${PLAY_ICON}${L.ui.cta}</a>
          <p class="disclaimer">${T.disclaimer}</p>
        </div>
      </div>
    </section>
${footer(L)}`
}

function articlePage(L, a) {
  const url = articleUrl(L, a.id)
  const alts = alternates(X => articleUrlOrNull(X, a.id))
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        headline: a.title,
        description: a.description,
        inLanguage: L.lang,
        datePublished: a.published || UPDATED,
        dateModified: a.published || UPDATED,
        mainEntityOfPage: SITE + url,
        image: `${SITE}/assets/sr/${L.lang}/og.jpg`,
        author: { '@type': 'Person', name: 'Mateusz', url: `${SITE}/` },
        publisher: { '@type': 'Organization', name: 'skudev', url: `${SITE}/` },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: L.ui.guideName, item: SITE + L.guidePath },
          { '@type': 'ListItem', position: 2, name: a.title, item: SITE + url },
        ],
      },
    ],
  }
  const video = videoFor(L, a)
  if (video) jsonLd['@graph'].push(videoLd(L, a, video))
  const related = a.related.map(id => L.articles.find(x => x.id === id))
  return `${head({ L, title: `${a.metaTitle} | ${L.appName}`, description: a.description, url, image: `/assets/sr/${L.lang}/og.jpg`, alts, jsonLd })}
${header(L, `skudev · <em>${L.ui.guideName.toLowerCase()}</em>`, alts)}
    <article class="article">
      <div class="container">
        <div class="crumbs"><a href="${L.guidePath}">${L.ui.guideName}</a> / ${a.title}</div>
        <h1>${a.title}</h1>
        <div class="article-meta">${L.ui.updated}: ${articleDate(L, a)} · ${L.ui.basedOn}: ${a.basedOn}</div>

        <div class="answer">
          <div class="answer-label">${L.ui.answer}</div>
          <p>${a.answer}</p>
        </div>

        ${video ? videoBlock(L, a, video) : ''}
        ${a.tool ? toolBox(L, a.tool) : ''}
        ${a.blocks.map(b => articleBlock(L, b)).join('\n        ')}
        ${CHEATSHEET_ARTICLES.has(a.id) ? cheatsheetBox(L) : ''}
        ${a.section === 'pregnancy' ? pregSheetBox(L) : ''}

        <div class="app-card">
          <img src="/spokojny-rodzic/icon-192.png" alt="" width="64" height="64">
          <div>
            <h3>${L.appName}</h3>
            <p>${a.app} ${L.ui.appSuffix}</p>
            <a class="btn btn-play" href="${play('poradnik', `${L.lang}-${a.id}`)}" rel="noopener">${L.ui.cta}</a>
          </div>
        </div>

        <div class="sources">
          <h2>${L.ui.sources}</h2>
          <ul>${a.sources.map(s => `<li>${s}</li>`).join('')}</ul>
          <p style="margin-top:14px">${L.ui.articleDisclaimer}</p>
        </div>

        <div class="related">
          <h2>${L.ui.related}</h2>
          <div class="guide-grid">
            ${related.map(r => guideCard(L, r)).join('\n            ')}
          </div>
        </div>
      </div>
    </article>
${footer(L)}`
}

function indexPage(L) {
  const url = indexUrl(L)
  const alts = alternates(indexUrl)
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: L.index.title,
    url: SITE + url,
    inLanguage: L.lang,
    hasPart: [
      ...L.tools.map(tool => ({ '@type': 'WebApplication', name: tool.title, url: SITE + toolUrl(L, tool.id) })),
      ...L.articles.map(a => ({ '@type': 'Article', headline: a.title, url: SITE + articleUrl(L, a.id) })),
    ],
  }
  return `${head({ L, title: `${L.index.title} | ${L.appName}`, description: L.index.description, url, image: `/assets/sr/${L.lang}/og.jpg`, alts, jsonLd, type: 'website' })}
${header(L, `skudev · <em>${L.ui.guideName.toLowerCase()}</em>`, alts)}
    <section class="hero">
      <div class="container">
        <div class="hero-eyebrow">${L.index.eyebrow}</div>
        <h1>${L.index.h1}</h1>
        <p class="hero-lead">${L.index.lead}</p>
      </div>
    </section>
    <section class="guides" style="border-top:none;padding-top:0">
      <div class="container">
        <h2 class="guide-section-title">${L.pui.tools}</h2>
        <div class="guide-grid">
          ${L.tools.map(tool => toolCard(L, tool)).join('\n          ')}
        </div>
        ${sectionGrid(L, 'pregnancy')}
        ${pregSheetBox(L)}
        ${sectionGrid(L, 'baby')}
        ${cheatsheetBox(L)}
        <p class="disclaimer">${L.index.disclaimer}</p>
      </div>
    </section>
${footer(L)}`
}

// ─── Harmonogram badań (PL) i plik .ics ─────────────────────────────────────
// Dane: content/exams-pl.mjs (kopia babylog/src/data/pregnancyExamsPl.js).
// Plik .ics powstaje w przeglądarce z terminu porodu: jedno wydarzenie całodniowe
// na początek każdego okresu badań, z przypomnieniem dzień wcześniej.

const scheduleHtml = () => `<div class="exam-list">
          ${EXAM_PERIODS.map(p => `<div class="exam-period"><div class="exam-when">${p.when}</div><ul>${p.tests.map(x => `<li>${x}</li>`).join('')}</ul></div>`).join('\n          ')}
        </div>
        <p>${EXAM_VISITS_NOTE}</p>`

const ICS_JS = String.raw`(function () {
  var C = JSON.parse(document.getElementById('ics-data').textContent)
  var $ = function (id) { return document.getElementById(id) }
  var DAY = 864e5
  function pad(n) { return (n < 10 ? '0' : '') + n }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) }
  function noon(s) { var d = new Date(s + 'T12:00:00'); return isNaN(d.getTime()) ? null : d }
  function add(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x }
  function diff(a, b) { return Math.round((noon(ymd(b)) - noon(ymd(a))) / DAY) }
  function icsDate(d) { return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) }
  function esc(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n') }
  // Linie .ics najwyżej 75 bajtów: dłuższe łamiemy (kontynuacja od spacji).
  function fold(line) {
    var out = [], cur = '', bytes = 0
    for (var i = 0; i < line.length; i++) {
      var ch = line[i], b = unescape(encodeURIComponent(ch)).length
      if (bytes + b > 73) { out.push(cur); cur = ' '; bytes = 1 }
      cur += ch; bytes += b
    }
    out.push(cur)
    return out.join('\r\n')
  }
  var today = noon(ymd(new Date()))
  var input = $('ics-due')
  input.min = ymd(add(today, -14))
  input.max = ymd(add(today, 280))
  $('ics-form').addEventListener('submit', function (e) {
    e.preventDefault()
    var due = noon(input.value)
    $('ics-msg').textContent = ''
    if (!due || diff(today, due) < -14 || diff(today, due) > 280) { $('ics-msg').textContent = C.error; return }
    var lmp = add(due, -280)
    var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
    var lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//skudev.pl//Spokojny Rodzic//PL', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + esc(C.eventPrefix)]
    C.periods.forEach(function (p) {
      var start = add(lmp, p.startWeek * 7)
      var end = add(lmp, p.endWeek * 7 + 6)
      if (diff(end, today) > 0) return
      if (diff(start, today) > 0) start = today
      lines.push('BEGIN:VEVENT', 'UID:' + p.id + '-' + ymd(due) + '@skudev.pl', 'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + icsDate(start), 'DTEND;VALUE=DATE:' + icsDate(add(start, 1)),
        'SUMMARY:' + esc(C.eventPrefix + ': ' + p.when),
        'DESCRIPTION:' + esc(p.tests.map(function (x) { return '• ' + x }).join('\n')),
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(C.eventPrefix), 'TRIGGER:-PT15H', 'END:VALARM',
        'END:VEVENT')
    })
    lines.push('END:VCALENDAR')
    var blob = new Blob([lines.map(fold).join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' })
    var a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = C.fileName
    document.body.appendChild(a)
    a.click()
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove() }, 1000)
    $('ics-msg').textContent = C.done
  })
})()`

const icsHtml = c => `<form class="calc" id="ics-form" novalidate>
          <h2 style="margin:0">${c.title}</h2>
          <div class="calc-row">
            <label for="ics-due">${c.label}</label>
            <input type="date" id="ics-due" required>
            <p class="calc-hint">${c.noDue}</p>
          </div>
          <button type="submit" class="btn btn-play calc-btn">${c.button}</button>
          <p class="calc-hint" id="ics-msg" role="status" aria-live="polite"></p>
          <p class="calc-hint">${c.note}</p>
        </form>
        <script type="application/json" id="ics-data">${jsonForScript({ ...c, periods: EXAM_PERIODS })}</script>
        <script>${ICS_JS}</script>`

function articleBlock(L, b) {
  if (b.schedule) return scheduleHtml()
  if (b.ics) return icsHtml(b.ics)
  return block(b)
}

// ─── Kalkulator terminu porodu ──────────────────────────────────────────────
// Liczy w przeglądarce, daty nigdzie nie wychodzą. Teksty z content/pregnancy.mjs
// lecą w <script type="application/json">, logika w DUE_DATE_JS.

const jsonForScript = obj => JSON.stringify(obj).replace(/</g, '\\u003c')

const DUE_DATE_JS = String.raw`(function () {
  var C = JSON.parse(document.getElementById('calc-data').textContent)
  var $ = function (id) { return document.getElementById(id) }
  var DAY = 864e5
  function pad(n) { return (n < 10 ? '0' : '') + n }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) }
  function noon(s) { var d = new Date(s + 'T12:00:00'); return isNaN(d.getTime()) ? null : d }
  function add(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x }
  function diff(a, b) { return Math.round((noon(ymd(b)) - noon(ymd(a))) / DAY) }
  function tpl(s, v) { return s.replace(/\{(\w+)\}/g, function (m, k) { return v[k] }) }
  function plural(arr, n) { return tpl(n === 1 ? arr[0] : arr[1], { n: n }) }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] }) }
  var fmt = new Intl.DateTimeFormat(C.lang, { day: 'numeric', month: 'long', year: 'numeric' })
  var today = noon(ymd(new Date()))
  var method = $('calc-method'), date = $('calc-date'), res = $('calc-res'), err = $('calc-err')
  function sync() {
    var m = method.value
    $('calc-date-label').textContent = C.form.dateLabels[m]
    $('calc-cycle-row').hidden = m !== 'lmp'
    date.max = ymd(m === 'due' ? add(today, C.termDays) : today)
    date.min = ymd(m === 'due' ? add(today, -28) : add(today, -44 * 7))
  }
  method.addEventListener('change', function () { sync(); res.hidden = true; err.textContent = '' })
  sync()
  $('calc-form').addEventListener('submit', function (e) {
    e.preventDefault()
    err.textContent = ''
    var m = method.value, d = noon(date.value)
    if (!d) { err.textContent = C.errors.empty; res.hidden = true; return }
    var cycle = Math.min(45, Math.max(21, parseInt($('calc-cycle').value, 10) || 28))
    var lmp = m === 'lmp' ? add(d, cycle - 28) : m === 'conception' ? add(d, -14) : add(d, -C.termDays)
    var elapsed = diff(lmp, today)
    if (elapsed < 0 || elapsed > 44 * 7) { err.textContent = C.errors.range; res.hidden = true; return }
    var due = add(lmp, C.termDays)
    var w = Math.floor(elapsed / 7), v = { week: w + 1, w: w, d: elapsed % 7 }
    var left = diff(today, due)
    var tri = w < 14 ? 1 : w < 28 ? 2 : 3
    $('r-due').textContent = fmt.format(due)
    $('r-week').textContent = tpl(C.fmt.weekBig, v)
    $('r-week-small').textContent = tpl(C.fmt.weekSmall, v)
    $('r-tri').textContent = Array.isArray(C.fmt.trimester) ? C.fmt.trimester[tri - 1] : tpl(C.fmt.trimester, { n: tri })
    $('r-left').textContent = left > 0 ? plural(C.fmt.days, left) : left === 0 ? C.fmt.today : plural(C.fmt.overdue, -left)
    var at = { t1: 13 * 7 + 6, t2: 27 * 7 + 6, term: 37 * 7, due: C.termDays, post: 42 * 7 }
    $('r-ms').innerHTML = C.milestones.map(function (k) {
      var dt = add(lmp, at[k])
      return '<li' + (diff(dt, today) > 0 ? ' class="past"' : '') + '><span>' + esc(C.result.ms[k]) + '</span><strong>' + esc(fmt.format(dt)) + '</strong></li>'
    }).join('')
    res.hidden = false
    res.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
})()`

function dueDatePage(L, tool) {
  const url = toolUrl(L, tool.id)
  const alts = alternates(X => toolUrl(X, tool.id))
  const F = tool.form
  const R = tool.result
  const milestones = tool.milestones || ['t1', 't2', 'term', 'due', 'post']
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebApplication',
        name: tool.title,
        description: tool.description,
        url: SITE + url,
        inLanguage: L.lang,
        applicationCategory: 'HealthApplication',
        operatingSystem: 'Any',
        offers: { '@type': 'Offer', price: '0', priceCurrency: L.currency },
      },
      {
        '@type': 'FAQPage',
        mainEntity: tool.faq.map(x => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })),
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: L.ui.guideName, item: SITE + L.guidePath },
          { '@type': 'ListItem', position: 2, name: tool.title, item: SITE + url },
        ],
      },
    ],
  }
  const data = { lang: L.lang, termDays: tool.termDays, form: F, result: R, fmt: tool.fmt, errors: tool.errors, milestones }
  const related = tool.related.map(id => L.articles.find(x => x.id === id))
  return `${head({ L, title: `${tool.metaTitle} | ${L.appName}`, description: tool.description, url, image: `/assets/sr/${L.lang}/og.jpg`, alts, jsonLd, type: 'website' })}
${header(L, `skudev · <em>${L.ui.guideName.toLowerCase()}</em>`, alts)}
    <article class="article">
      <div class="container">
        <div class="crumbs"><a href="${L.guidePath}">${L.ui.guideName}</a> / ${tool.title}</div>
        <h1>${tool.title}</h1>
        <div class="answer">
          <div class="answer-label">${L.ui.answer}</div>
          <p>${tool.answer}</p>
        </div>

        <form class="calc" id="calc-form" novalidate>
          <div class="calc-row">
            <label for="calc-method">${F.method}</label>
            <select id="calc-method">
              ${['lmp', 'conception', 'due'].map(m => `<option value="${m}">${F.methods[m]}</option>`).join('')}
            </select>
          </div>
          <div class="calc-row">
            <label for="calc-date" id="calc-date-label">${F.dateLabels.lmp}</label>
            <input type="date" id="calc-date" required>
          </div>
          <div class="calc-row" id="calc-cycle-row">
            <label for="calc-cycle">${F.cycle}</label>
            <input type="number" id="calc-cycle" min="21" max="45" value="28" inputmode="numeric">
            <p class="calc-hint">${F.cycleHint}</p>
          </div>
          <button type="submit" class="btn btn-play calc-btn">${F.button}</button>
          <p class="calc-error" id="calc-err" role="alert"></p>
        </form>

        <section class="calc-result" id="calc-res" hidden aria-live="polite">
          <div class="calc-due"><span>${R.due}</span><strong id="r-due"></strong></div>
          <div class="calc-stats">
            <div><strong id="r-week"></strong><span id="r-week-small"></span></div>
            <div><strong id="r-tri"></strong><span>${R.trimester}</span></div>
            <div><strong id="r-left"></strong><span>${R.left}</span></div>
          </div>
          <h2>${R.milestones}</h2>
          <ul class="calc-ms" id="r-ms"></ul>
          <div class="app-card">
            <img src="/spokojny-rodzic/icon-192.png" alt="" width="64" height="64">
            <div>
              <h3>${R.saveTitle}</h3>
              <p>${R.saveText}</p>
              <a class="btn btn-play" href="${play('narzedzie', `${L.lang}-termin`)}" rel="noopener">${L.ui.cta}</a>
            </div>
          </div>
        </section>

        ${tool.blocks.map(block).join('\n        ')}
        ${pregSheetBox(L)}

        <h2>${L.pui.faq}</h2>
        <div class="faq">
          ${tool.faq.map(x => `<details><summary>${x.q}</summary><p>${x.a}</p></details>`).join('\n          ')}
        </div>

        <div class="sources">
          <h2>${L.ui.sources}</h2>
          <ul>${tool.sources.map(src => `<li>${src}</li>`).join('')}</ul>
          <p style="margin-top:14px">${L.ui.articleDisclaimer}</p>
        </div>

        <div class="related">
          <h2>${L.ui.related}</h2>
          <div class="guide-grid">
            ${related.map(r => guideCard(L, r)).join('\n            ')}
          </div>
        </div>
      </div>
    </article>
    <script type="application/json" id="calc-data">${jsonForScript(data)}</script>
    <script>${DUE_DATE_JS}</script>
${footer(L)}`
}

// ─── Kalkulator zasiłku i kreator świadczeń (PL) ────────────────────────────
// Dane i progi: content/benefits-pl.mjs (RULES, WIZARD_ITEMS). Liczy przeglądarka.

// Wspólna rama strony narzędzia: okruszki, odpowiedź, środek, bloki, FAQ, źródła.
function toolShell(L, tool, inner) {
  const url = toolUrl(L, tool.id)
  const alts = alternates(X => toolUrlOrNull(X, tool.id))
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebApplication', name: tool.title, description: tool.description, url: SITE + url, inLanguage: L.lang,
        applicationCategory: 'FinanceApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: '0', priceCurrency: L.currency } },
      { '@type': 'FAQPage', mainEntity: tool.faq.map(x => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })) },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: L.ui.guideName, item: SITE + L.guidePath },
        { '@type': 'ListItem', position: 2, name: tool.title, item: SITE + url },
      ] },
    ],
  }
  const related = tool.related.map(id => L.articles.find(x => x.id === id)).filter(Boolean)
  return `${head({ L, title: `${tool.metaTitle} | ${L.appName}`, description: tool.description, url, image: `/assets/sr/${L.lang}/og.jpg`, alts, jsonLd, type: 'website' })}
${header(L, `skudev · <em>${L.ui.guideName.toLowerCase()}</em>`, alts)}
    <article class="article">
      <div class="container">
        <div class="crumbs"><a href="${L.guidePath}">${L.ui.guideName}</a> / ${tool.title}</div>
        <h1>${tool.title}</h1>
        <div class="answer">
          <div class="answer-label">${L.ui.answer}</div>
          <p>${tool.answer}</p>
        </div>
        ${inner}
        ${tool.blocks.map(block).join('\n        ')}
        <h2>${L.pui.faq}</h2>
        <div class="faq">
          ${tool.faq.map(x => `<details><summary>${x.q}</summary><p>${x.a}</p></details>`).join('\n          ')}
        </div>
        <div class="app-card">
          <img src="/spokojny-rodzic/icon-192.png" alt="" width="64" height="64">
          <div>
            <h3>${L.appName}</h3>
            <p>${L.pui.toolApp || ''} ${L.ui.appSuffix}</p>
            <a class="btn btn-play" href="${play('narzedzie', `${L.lang}-${tool.id}`)}" rel="noopener">${L.ui.cta}</a>
          </div>
        </div>
        <div class="sources">
          <h2>${L.ui.sources}</h2>
          <ul>${tool.sources.map(src => `<li>${src}</li>`).join('')}</ul>
          <p style="margin-top:14px">${tool.disclaimer}</p>
        </div>
        ${related.length ? `<div class="related">
          <h2>${L.ui.related}</h2>
          <div class="guide-grid">
            ${related.map(r => guideCard(L, r)).join('\n            ')}
          </div>
        </div>` : ''}
      </div>
    </article>
${footer(L)}`
}

const BENEFITS_CALC_JS = String.raw`(function () {
  var C = JSON.parse(document.getElementById('bc-data').textContent)
  var R = C.rules, $ = function (id) { return document.getElementById(id) }
  var zl = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN', maximumFractionDigits: 0 })
  function money(n) { return zl.format(Math.round(n)) }
  function monthly(base, rate) { return Math.max(R.minMonthly, base * rate) }
  function net(g) { return g - Math.round(g * R.pitRate) }
  function total(m, weeks) { return m / 30 * weeks * 7 }
  // 1 tydzień, 2 do 4 tygodnie (bez 12 do 14), reszta tygodni
  function weeksWord(n) {
    var f = C.result.weekForms
    if (n === 1) return f[0]
    return n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? f[1] : f[2]
  }
  // taxFree: świadczenie rodzicielskie jest wolne od podatku (1000 zł na rękę)
  function row(label, m, weeks, taxFree) {
    return '<li><span>' + label + ' · ' + weeks + ' ' + weeksWord(weeks) + '</span><strong>' + money(m) + '</strong><em>' +
      (taxFree ? '' : C.result.net + ' ' + money(net(m)) + ' · ') + C.result.total + ' ' + money(total(m, weeks)) + '</em></li>'
  }
  function sync() {
    var s = $('bc-status').value
    $('bc-amount-row').hidden = s === 'none'
    $('bc-partner-row').hidden = s === 'none'
    if (s !== 'none') $('bc-amount-label').textContent = C.form.amount[s]
  }
  $('bc-status').addEventListener('change', function () { sync(); $('bc-res').hidden = true })
  sync()
  $('bc-form').addEventListener('submit', function (e) {
    e.preventDefault()
    var s = $('bc-status').value, kids = $('bc-kids').value === '2' ? 2 : 1, res = $('bc-res'), html = ''
    $('bc-err').textContent = ''
    if (s === 'none') {
      var w = R.parentalBenefitWeeks[kids]
      html = '<div class="calc-due"><span>' + C.result.benefit + '</span><strong>' + money(R.parentalBenefit) + ' / mies.</strong></div>' +
        '<p class="calc-hint">' + C.result.benefitHint + '</p><ul class="calc-ms">' + row(C.result.benefit, R.parentalBenefit, w, true) + '</ul>'
    } else {
      var gross = parseFloat(String($('bc-amount').value).replace(',', '.'))
      if (!(gross > 0)) { $('bc-err').textContent = C.result.error; res.hidden = true; return }
      var base = gross * (1 - R.contributions), wk = R.weeks[kids]
      var long = monthly(base, R.rateLong), full = monthly(base, R.rateMaternity), part = monthly(base, R.rateParental)
      html = '<div class="calc-due"><span>' + C.result.base + '</span><strong>' + money(base) + '</strong></div>' +
        '<h2>' + C.result.optionLong + '</h2><p class="calc-hint">' + C.result.optionLongHint + '</p><ul class="calc-ms">' +
        row(C.result.maternity + ' + ' + C.result.parental, long, wk[0] + wk[1]) + '</ul>' +
        '<h2>' + C.result.optionSplit + '</h2><p class="calc-hint">' + C.result.optionSplitHint + '</p><ul class="calc-ms">' +
        row(C.result.maternity, full, wk[0]) + row(C.result.parental, part, wk[1]) + '</ul>'
      var pg = parseFloat(String($('bc-partner').value).replace(',', '.'))
      if (pg > 0) html += '<ul class="calc-ms">' + row(C.result.other, monthly(pg * (1 - R.contributions), R.rateParental), R.otherParentWeeks) + '</ul>'
      html += '<p class="calc-hint">' + C.result.netNote + ' ' + C.result.minNote + '</p>'
    }
    res.innerHTML = html
    res.hidden = false
    res.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
})()`

function benefitsCalcPage(L, tool) {
  const F = tool.form
  const inner = `<form class="calc" id="bc-form" novalidate>
          <div class="calc-row">
            <label for="bc-status">${F.status}</label>
            <select id="bc-status">${Object.entries(F.statuses).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
          </div>
          <div class="calc-row" id="bc-amount-row">
            <label for="bc-amount" id="bc-amount-label">${F.amount.employee}</label>
            <input type="number" id="bc-amount" min="0" step="100" inputmode="decimal" placeholder="np. 7000">
          </div>
          <div class="calc-row">
            <label for="bc-kids">${F.kids}</label>
            <select id="bc-kids">${Object.entries(F.kidsOptions).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
          </div>
          <div class="calc-row" id="bc-partner-row">
            <label for="bc-partner">${F.partner}</label>
            <input type="number" id="bc-partner" min="0" step="100" inputmode="decimal">
            <p class="calc-hint">${F.partnerHint}</p>
          </div>
          <button type="submit" class="btn btn-play calc-btn">${F.button}</button>
          <p class="calc-error" id="bc-err" role="alert"></p>
        </form>
        <section class="calc-result" id="bc-res" hidden aria-live="polite"></section>
        <script type="application/json" id="bc-data">${jsonForScript({ rules: BENEFIT_RULES, form: F, result: tool.result })}</script>
        <script>${BENEFITS_CALC_JS}</script>`
  return toolShell(L, tool, inner)
}

const BENEFITS_WIZARD_JS = String.raw`(function () {
  var C = JSON.parse(document.getElementById('bw-data').textContent)
  var $ = function (id) { return document.getElementById(id) }
  function pad(n) { return (n < 10 ? '0' : '') + n }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) }
  function noon(s) { var d = new Date(s + 'T12:00:00'); return isNaN(d.getTime()) ? null : d }
  function addD(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x }
  function addM(d, n) { var x = new Date(d.getTime()); var day = x.getDate(); x.setDate(1); x.setMonth(x.getMonth() + n); var last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(); x.setDate(Math.min(day, last)); return x }
  function shift(d, o) { return o.d ? addD(d, o.d) : addM(d, o.m) }
  var fmt = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' })
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] }) }
  function tpl(s, v) { return s.replace(/\{(\w+)\}/g, function (m, k) { return v[k] }) }
  var today = noon(ymd(new Date())), lastEvents = []
  function radio(name) { var r = document.querySelector('input[name="' + name + '"]:checked'); return r ? r.value : '' }
  $('bw-form').addEventListener('submit', function (e) {
    e.preventDefault()
    var born = noon($('bw-date').value), res = $('bw-res')
    $('bw-err').textContent = ''
    if (!born) { $('bw-err').textContent = C.result.error; res.hidden = true; return }
    var insured = radio('bw-insured') === 'yes', partner = radio('bw-partner') === 'yes'
    var inc = parseFloat(String($('bw-income').value).replace(',', '.'))
    var hasInc = inc >= 0 && $('bw-income').value !== ''
    var rows = [], events = []
    C.items.forEach(function (it) {
      var check = false
      if (it.when === 'insured' && !insured) return
      if (it.when === 'uninsured' && insured) return
      if (it.when === 'partner' && !partner) return
      if (it.when === 'income1922' || it.when === 'income674') {
        var limit = it.when === 'income1922' ? 1922 : 674
        if (hasInc && inc > limit) return
        check = !hasInc
      }
      var dateText = '', sort = 0
      if (it.due && it.due.taxYear) { dateText = tpl(C.result.taxYear, { year: born.getFullYear() }); sort = 9e15 }
      else if (it.due) {
        var d = shift(born, it.due); sort = d.getTime()
        dateText = tpl(d < today ? C.result.passed : C.result.until, { date: fmt.format(d) })
        if (d >= today) events.push({ id: it.id, date: d, title: it.title, text: it.text })
      } else if (it.from) { var f = shift(born, it.from); sort = f.getTime(); dateText = tpl(C.result.from, { date: fmt.format(f) }) }
      rows.push({ sort: sort, html: '<li class="bw-item"><div class="bw-head"><strong>' + esc(it.title) + '</strong><span>' + esc(dateText) + '</span></div>' +
        '<div class="bw-amount">' + esc(it.amount) + (check ? ' · ' + esc(C.result.check) : '') + '</div><p>' + esc(it.text) +
        (it.link ? ' <a href="' + it.link.href + '">' + esc(it.link.text) + '</a>' : '') + '</p></li>' })
    })
    rows.sort(function (a, b) { return a.sort - b.sort })
    lastEvents = events
    res.innerHTML = '<h2>' + C.result.title + '</h2>' + (born > today ? '<p class="calc-hint">' + C.result.fromDue + '</p>' : '') +
      '<ul class="bw-list">' + rows.map(function (r) { return r.html }).join('') + '</ul>' +
      (events.length ? '<button type="button" class="btn btn-ghost calc-btn" id="bw-ics">' + C.result.ics + '</button>' : '')
    res.hidden = false
    var btn = $('bw-ics'); if (btn) btn.addEventListener('click', ics)
    res.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
  function icsEsc(s) { return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n') }
  function fold(line) {
    var out = [], cur = '', bytes = 0
    for (var i = 0; i < line.length; i++) { var ch = line[i], b = unescape(encodeURIComponent(ch)).length
      if (bytes + b > 73) { out.push(cur); cur = ' '; bytes = 1 } cur += ch; bytes += b }
    out.push(cur); return out.join('\r\n')
  }
  function d8(d) { return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) }
  function ics() {
    var stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z')
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//skudev.pl//Spokojny Rodzic//PL', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' + icsEsc(C.result.icsName)]
    lastEvents.forEach(function (ev) {
      L.push('BEGIN:VEVENT', 'UID:' + ev.id + '-' + d8(ev.date) + '@skudev.pl', 'DTSTAMP:' + stamp,
        'DTSTART;VALUE=DATE:' + d8(addD(ev.date, -3)), 'DTEND;VALUE=DATE:' + d8(addD(ev.date, -2)),
        'SUMMARY:' + icsEsc(ev.title + ' (termin ' + fmt.format(ev.date) + ')'), 'DESCRIPTION:' + icsEsc(ev.text),
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(ev.title), 'TRIGGER:-PT15H', 'END:VALARM', 'END:VEVENT')
    })
    L.push('END:VCALENDAR')
    var a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([L.map(fold).join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' }))
    a.download = C.result.icsFile
    document.body.appendChild(a); a.click()
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove() }, 1000)
  }
})()`

function benefitsWizardPage(L, tool) {
  const F = tool.form
  const yesNo = name => `<div class="bw-radios"><label><input type="radio" name="${name}" value="yes" checked> ${F.yes}</label><label><input type="radio" name="${name}" value="no"> ${F.no}</label></div>`
  const inner = `<form class="calc" id="bw-form" novalidate>
          <div class="calc-row">
            <label for="bw-date">${F.date}</label>
            <input type="date" id="bw-date" required>
          </div>
          <div class="calc-row">
            <div class="calc-label">${F.insured}</div>
            ${yesNo('bw-insured')}
            <p class="calc-hint">${F.insuredHint}</p>
          </div>
          <div class="calc-row">
            <div class="calc-label">${F.partner}</div>
            ${yesNo('bw-partner')}
          </div>
          <div class="calc-row">
            <label for="bw-income">${F.income}</label>
            <input type="number" id="bw-income" min="0" step="50" inputmode="decimal">
            <p class="calc-hint">${F.incomeHint}</p>
          </div>
          <button type="submit" class="btn btn-play calc-btn">${F.button}</button>
          <p class="calc-error" id="bw-err" role="alert"></p>
        </form>
        <section class="calc-result" id="bw-res" hidden aria-live="polite"></section>
        <script type="application/json" id="bw-data">${jsonForScript({ items: WIZARD_ITEMS, result: tool.result })}</script>
        <script>${BENEFITS_WIZARD_JS}</script>`
  return toolShell(L, tool, inner)
}

// ─── Kalkulator urlopu macierzyńskiego i rodzicielskiego (PL) ──────────────
// Dane: content/leave-pl.mjs (LEAVE_RULES). Liczy przeglądarka.

const LEAVE_CALC_JS = String.raw`(function () {
  var C = JSON.parse(document.getElementById('lc-data').textContent)
  var R = C.rules, $ = function (id) { return document.getElementById(id) }
  function pad(n) { return (n < 10 ? '0' : '') + n }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) }
  function noon(s) { var d = new Date(s + 'T12:00:00'); return isNaN(d.getTime()) ? null : d }
  function addD(d, n) { var x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x }
  function addM(d, n) { var x = new Date(d.getTime()); var day = x.getDate(); x.setDate(1); x.setMonth(x.getMonth() + n); var last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate(); x.setDate(Math.min(day, last)); return x }
  var fmt = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' })
  var today = noon(ymd(new Date()))
  function tpl(s, v) { return s.replace(/\{(\w+)\}/g, function (m, k) { return v[k] }) }
  function weeksWord(n) {
    var f = C.result.weekForms
    if (n === 1) return f[0]
    return n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? f[1] : f[2]
  }
  function head(label, weeks) {
    return '<div class="bw-head"><strong>' + label + '</strong><span>' + weeks + ' ' + weeksWord(weeks) + '</span></div>'
  }
  function period(label, from, weeks) {
    var to = addD(from, weeks * 7 - 1)
    return { to: to, html: '<li class="bw-item">' + head(label, weeks) + '<div class="bw-amount">' + fmt.format(from) + ' do ' + fmt.format(to) + '</div></li>' }
  }
  function deadline(label, d) {
    var past = d < today
    return '<li class="bw-item' + (past ? ' lc-past' : '') + '"><div class="bw-head"><strong>' + label + '</strong></div>' +
      '<div class="bw-amount">' + fmt.format(d) + (past ? ' (' + C.result.passed + ')' : '') + '</div></li>'
  }
  function sync() { $('lc-hweeks-row').hidden = $('lc-hospital').value === 'no' }
  $('lc-hospital').addEventListener('change', sync)
  sync()
  $('lc-form').addEventListener('submit', function (e) {
    e.preventDefault()
    var born = noon($('lc-date').value), res = $('lc-res')
    $('lc-err').textContent = ''
    if (!born) { $('lc-err').textContent = C.result.error; res.hidden = true; return }
    var kids = parseInt($('lc-kids').value, 10) || 1
    var before = Math.min(R.maxBeforeBirthWeeks, Math.max(0, parseInt($('lc-before').value, 10) || 0))
    var hosp = $('lc-hospital').value
    var hw = Math.ceil((parseInt($('lc-hweeks').value, 10) || 0) / 7)
    var otherNow = $('lc-other').checked
    var list = [], cur
    var mat = period(C.result.maternity, addD(born, -before * 7), R.maternity[kids])
    list.push(mat.html); cur = addD(mat.to, 1)
    var sup = hosp === 'no' ? 0 : Math.min(R.supplementCap[hosp] || 0, Math.max(0, hw))
    if (sup > 0) { var s = period(C.result.supplement, cur, sup); list.push(s.html); cur = addD(s.to, 1) }
    var parTotal = kids > 1 ? R.parental.multiple : R.parental.single
    var parStart = cur
    var par = period(C.result.parental, cur, parTotal - R.otherParentWeeks)
    list.push(par.html)
    var back = addD(par.to, 1)
    var limit = new Date(born.getFullYear() + R.parentalUntilAge, 11, 31, 12)
    var home = null
    if (otherNow) { var o = period(C.result.other, back, R.otherParentWeeks); list.push(o.html); home = o.to }
    else list.push('<li class="bw-item">' + head(C.result.other, R.otherParentWeeks) + '<p>' + tpl(C.result.otherLater, { date: fmt.format(limit) }) + '</p></li>')
    var dl = [deadline(C.result.dl81, addD(born, R.applicationDays)), deadline(C.result.dlParental, addD(parStart, -R.applicationDays))]
    if (sup > 0) dl.push(deadline(C.result.dlSupplement, addD(mat.to, -R.applicationDays)))
    dl.push(deadline(C.result.dlPaternity, addD(addM(born, R.paternityMonths), -1)))
    res.innerHTML = '<div class="calc-due"><span>' + C.result.back + '</span><strong>' + fmt.format(back) + '</strong></div>' +
      '<p class="calc-hint">' + C.result.backHint + '</p>' +
      (home ? '<p class="calc-hint">' + tpl(C.result.homeUntil, { date: fmt.format(home), next: fmt.format(addD(home, 1)) }) + '</p>' : '') + (born > today ? '<p class="calc-hint">' + C.result.planned + '</p>' : '') +
      '<h2>' + C.result.title + '</h2><ul class="bw-list">' + list.join('') + '</ul>' +
      '<h2>' + C.result.deadlines + '</h2><ul class="bw-list">' + dl.join('') + '</ul>' +
      '<p class="calc-hint"><a href="/poradnik/kalkulator-zasilku-macierzynskiego/">' + C.result.zasilek + '</a></p>'
    res.hidden = false
    res.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
})()`

function leaveCalcPage(L, tool) {
  const F = tool.form
  const opts = o => Object.entries(o).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')
  const inner = `<form class="calc" id="lc-form" novalidate>
          <div class="calc-row">
            <label for="lc-date">${F.date}</label>
            <input type="date" id="lc-date" required>
          </div>
          <div class="calc-row">
            <label for="lc-kids">${F.kids}</label>
            <select id="lc-kids">${opts(F.kidsOptions)}</select>
          </div>
          <div class="calc-row">
            <label for="lc-before">${F.before}</label>
            <select id="lc-before">${[0, 1, 2, 3, 4, 5, 6].map(n => `<option value="${n}">${n}</option>`).join('')}</select>
            <p class="calc-hint">${F.beforeHint}</p>
          </div>
          <div class="calc-row">
            <label for="lc-hospital">${F.hospital}</label>
            <select id="lc-hospital">${opts(F.hospitalOptions)}</select>
          </div>
          <div class="calc-row" id="lc-hweeks-row" hidden>
            <label for="lc-hweeks">${F.hospitalDays}</label>
            <input type="number" id="lc-hweeks" min="0" max="365" step="1" inputmode="numeric" placeholder="np. 17">
            <p class="calc-hint">${F.hospitalHint}</p>
          </div>
          <div class="calc-row">
            <label class="lc-check"><input type="checkbox" id="lc-other"> ${F.otherNow}</label>
          </div>
          <button type="submit" class="btn btn-play calc-btn">${F.button}</button>
          <p class="calc-error" id="lc-err" role="alert"></p>
        </form>
        <section class="calc-result" id="lc-res" hidden aria-live="polite"></section>
        <script type="application/json" id="lc-data">${jsonForScript({ rules: LEAVE_RULES, result: tool.result })}</script>
        <script>${LEAVE_CALC_JS}</script>`
  return toolShell(L, tool, inner)
}

// ─── Kalkulator ulgi na dziecko w PIT (PL) ──────────────────────────────────
// Dane: content/ulga-pl.mjs (ULGA_RULES). Liczy przeglądarka.

const ULGA_CALC_JS = String.raw`(function () {
  var C = JSON.parse(document.getElementById('uc-data').textContent)
  var R = C.rules, $ = function (id) { return document.getElementById(id) }
  var zl = new Intl.NumberFormat('pl-PL', { style: 'currency', currency: 'PLN', minimumFractionDigits: 2, maximumFractionDigits: 2 })
  function money(n) { return zl.format(Math.round(n * 100) / 100) }
  function num(id) { var v = String($(id).value).replace(/\s/g, '').replace(',', '.'); return v === '' ? null : parseFloat(v) }
  function tpl(s, v) { return s.replace(/\{(\w+)\}/g, function (m, k) { return v[k] }) }
  function sync() { $('uc-single-rows').hidden = $('uc-kids').value !== '1' }
  $('uc-kids').addEventListener('change', sync)
  sync()
  $('uc-form').addEventListener('submit', function (e) {
    e.preventDefault()
    var res = $('uc-res'), kids = parseInt($('uc-kids').value, 10) || 1
    $('uc-err').textContent = ''
    var born = $('uc-born').value, lastMonths = born === 'no' ? 12 : 12 - parseInt(born, 10)
    var html = '', total = 0, rows = ''
    if (kids === 1 && !$('uc-disability').checked) {
      var income = num('uc-income')
      if (income === null || !(income >= 0)) { $('uc-err').textContent = C.result.error; res.hidden = true; return }
      var limit = R.limits[$('uc-status').value]
      if (income > limit) {
        res.innerHTML = '<div class="calc-due"><span>' + C.result.total + '</span><strong>' + money(0) + '</strong></div><p class="calc-hint">' +
          tpl(C.result.overLimit, { limit: money(limit) }) + '</p>'
        res.hidden = false; res.scrollIntoView({ behavior: 'smooth', block: 'start' }); return
      }
    }
    for (var i = 0; i < kids; i++) {
      var m = R.monthly[Math.min(i, R.monthly.length - 1)], months = i === kids - 1 ? lastMonths : 12
      var amount = m * months
      total += amount
      rows += '<li><span>' + tpl(C.result.child, { n: i + 1 }) + ' · ' + tpl(C.result.perMonth, { amount: money(m), months: months }) + '</span><strong>' + money(amount) + '</strong></li>'
    }
    html = '<div class="calc-due"><span>' + C.result.total + '</span><strong>' + money(total) + '</strong></div><ul class="calc-ms">' + rows + '</ul>'
    var tax = num('uc-tax'), contrib = num('uc-contrib')
    if (tax !== null && tax >= 0) {
      var deducted = Math.min(total, tax), rest = total - deducted
      html += '<ul class="calc-ms"><li><span>' + C.result.deducted + '</span><strong>' + money(deducted) + '</strong></li>'
      if (rest > 0 && contrib !== null && contrib >= 0) {
        var refund = Math.min(rest, contrib)
        html += '<li><span>' + C.result.refund + '</span><strong>' + money(refund) + '</strong></li>'
        if (rest - refund > 0.004) html += '<li><span>' + C.result.lost + '</span><strong>' + money(rest - refund) + '</strong></li>'
        html += '</ul>'
      } else {
        html += '</ul>' + (rest > 0 ? '<p class="calc-hint">' + tpl(C.result.refundMax, { amount: money(rest) }) + '</p>' : '')
      }
    }
    html += '<p class="calc-hint">' + C.result.split + ' ' + C.result.linear + '</p>'
    res.innerHTML = html
    res.hidden = false
    res.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
})()`

function ulgaCalcPage(L, tool) {
  const F = tool.form
  const opts = o => Object.entries(o).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')
  const inner = `<form class="calc" id="uc-form" novalidate>
          <div class="calc-row">
            <label for="uc-kids">${F.kids}</label>
            <select id="uc-kids">${[1, 2, 3, 4, 5, 6, 7, 8].map(n => `<option value="${n}">${n}</option>`).join('')}</select>
            <p class="calc-hint">${F.kidsHint}</p>
          </div>
          <div class="calc-row">
            <label for="uc-born">${F.born}</label>
            <select id="uc-born"><option value="no">${F.bornNo}</option>${F.months.map((m, i) => `<option value="${i}">${m}</option>`).join('')}</select>
          </div>
          <div id="uc-single-rows">
            <div class="calc-row">
              <label for="uc-status">${F.status}</label>
              <select id="uc-status">${opts(F.statuses)}</select>
            </div>
            <div class="calc-row">
              <label for="uc-income">${F.income}</label>
              <input type="text" id="uc-income" inputmode="decimal" placeholder="np. 95000">
              <p class="calc-hint">${F.incomeHint}</p>
            </div>
            <div class="calc-row">
              <label class="lc-check"><input type="checkbox" id="uc-disability"> ${F.disability}</label>
            </div>
          </div>
          <div class="calc-row">
            <label for="uc-tax">${F.tax}</label>
            <input type="text" id="uc-tax" inputmode="decimal">
            <p class="calc-hint">${F.taxHint}</p>
          </div>
          <div class="calc-row">
            <label for="uc-contrib">${F.contrib}</label>
            <input type="text" id="uc-contrib" inputmode="decimal">
            <p class="calc-hint">${F.contribHint}</p>
          </div>
          <button type="submit" class="btn btn-play calc-btn">${F.button}</button>
          <p class="calc-error" id="uc-err" role="alert"></p>
        </form>
        <section class="calc-result" id="uc-res" hidden aria-live="polite"></section>
        <script type="application/json" id="uc-data">${jsonForScript({ rules: ULGA_RULES, result: tool.result })}</script>
        <script>${ULGA_CALC_JS}</script>`
  return toolShell(L, tool, inner)
}

const TOOL_PAGES = { dueDate: (L, t) => dueDatePage(L, t), benefitsCalc: benefitsCalcPage, benefitsWizard: benefitsWizardPage, leaveCalc: leaveCalcPage, ulgaCalc: ulgaCalcPage }

// ─── Mapa stron ──────────────────────────────────────────────────────────────

function sitemap() {
  const groups = [
    alternates(landingUrl),
    alternates(indexUrl),
    ...pl.tools.map(tool => alternates(X => toolUrlOrNull(X, tool.id)).map(x => ({ ...x, updated: tool.updated }))),
    ...pl.articles.map(a => alternates(X => articleUrlOrNull(X, a.id)).filter(x => !x.missing)),
  ]
  const entries = groups.map(alts => alts.filter(x => !x.missing)).flatMap(alts => alts.map(a => `  <url>
    <loc>${a.href}</loc>
    <lastmod>${a.updated || UPDATED}</lastmod>
${alts.map(x => `    <xhtml:link rel="alternate" hreflang="${x.lang}" href="${x.href}"/>`).join('\n')}
  </url>`))
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries.join('\n')}
</urlset>
`
}

// ─── Zapis ───────────────────────────────────────────────────────────────────

// Po francusku spacja przed ? : ! ; ma się nie łamać (typografia francuska).
const NBSP = String.fromCharCode(160)
const frenchSpaces = html => html.replace(/ ([?:!;])/g, (m, p) => NBSP + p)

function write(L, rel, html) {
  const file = path.join(ROOT, rel, 'index.html')
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, L.lang === 'fr' ? frenchSpaces(html) : html)
}

for (const L of LANGS) {
  const missing = pl.articles.filter(x => !(x.onlyLangs && !x.onlyLangs.includes(L.lang)) && !hasArticle(L, x.id))
  if (missing.length) throw new Error(`${L.lang}: brak artykułów ${missing.map(x => x.id).join(", ")}`)
  write(L, L.appPath, landingPage(L))
  write(L, L.guidePath, indexPage(L))
  for (const a of L.articles) write(L, `${L.guidePath}${a.slug}/`, articlePage(L, a))
  for (const tool of L.tools) write(L, `${L.guidePath}${tool.slug}/`, TOOL_PAGES[tool.type || 'dueDate'](L, tool))
}
fs.writeFileSync(path.join(ROOT, SITEMAP), sitemap())

const robotsFile = path.join(ROOT, 'robots.txt')
const robots = fs.readFileSync(robotsFile, 'utf8')
if (!robots.includes(SITEMAP)) fs.writeFileSync(robotsFile, robots.trimEnd() + `\nSitemap: ${SITE}/${SITEMAP}\n`)

console.log(`${LANGS.length} języków: strona aplikacji, poradnik, ${pl.tools.length} narzędzie, artykuły: ${LANGS.map(L => L.lang + " " + L.articles.length).join(", ")}; ${SITEMAP}`)
