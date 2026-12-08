var __scrollHandlers = []
var __scrollListenerBound = false
var __scrollTicking = false
var __scrollToTopFrame = null
var __themeAssets = window.__themeAssets || {}
var __live2dOptions = __themeAssets.live2d || {}
var __postTocCleanup = null
var __pjaxBound = false
var __pjaxLoading = false
var __pjaxNavigationId = 0
var __pjaxCurrentPath = null
var __pjaxCache = new Map()
var __pjaxCacheLimit = 24
var __pjaxCacheTtlMs = 30 * 60 * 1000
var __pjaxWarmLimit = 6
var __pjaxNavigationTimeoutMs = 12000
var __pjaxLoadingTimer = null
var __pjaxPrefetchBound = false
var __pjaxInFlight = {}
var __vercountScriptId = 'vercount-script'
var __vercountScriptSrc = 'https://events.vercount.one/js'
var __vercountPvObserver = null
var __vercountPvTimers = []
var __declareTooltipInstances = []
var __wxQrcodeTooltipInstances = []

function shouldPrefetchPjax() {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return false
    if (typeof navigator === 'undefined') return true
    if (navigator.onLine === false) return false

    var connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection
    if (!connection) return true
    if (connection.saveData) return false

    var effectiveType = (connection.effectiveType || '').toLowerCase()
    if (effectiveType === 'slow-2g' || effectiveType === '2g') return false

    if (typeof navigator.deviceMemory === 'number' && navigator.deviceMemory > 0 && navigator.deviceMemory < 2) {
        return false
    }

    return true
}

function initVercount() {
    var hasCounter = document.getElementById('vercount_value_page_pv') ||
        document.getElementById('vercount_value_site_pv') ||
        document.getElementById('vercount_value_site_uv')
    if (!hasCounter) return

    var existed = document.getElementById(__vercountScriptId)
    if (existed && existed.parentNode) {
        existed.parentNode.removeChild(existed)
    }

    var script = document.createElement('script')
    script.id = __vercountScriptId
    script.defer = true
    script.src = __vercountScriptSrc
    document.head.appendChild(script)
}

function clearVercountPvTimers() {
    if (!__vercountPvTimers || !__vercountPvTimers.length) return
    for (var i = 0; i < __vercountPvTimers.length; i += 1) {
        window.clearTimeout(__vercountPvTimers[i])
    }
    __vercountPvTimers = []
}

function parseVercountPvValue(raw) {
    var text = (raw || '').trim()
    if (!text) return NaN
    var normalized = text.replace(/,/g, '')
    if (!/^\d+$/.test(normalized)) return NaN
    return parseInt(normalized, 10)
}

function initVercountVisibility() {
    var counter = document.getElementById('vercount_value_page_pv')
    var container = counter ? counter.closest('.post-pv') : null

    if (__vercountPvObserver && typeof __vercountPvObserver.disconnect === 'function') {
        __vercountPvObserver.disconnect()
        __vercountPvObserver = null
    }
    clearVercountPvTimers()

    if (!counter || !container) return

    var updateVisibility = function() {
        var value = parseVercountPvValue(counter.textContent)
        var hasData = Number.isFinite(value) && value > 0
        container.classList.toggle('is-ready', hasData)
    }

    updateVisibility()

    if (typeof window.MutationObserver === 'function') {
        __vercountPvObserver = new MutationObserver(function() {
            updateVisibility()
        })
        __vercountPvObserver.observe(counter, { childList: true, characterData: true, subtree: true })
    }

    var delays = [200, 600, 1200, 2000]
    for (var i = 0; i < delays.length; i += 1) {
        __vercountPvTimers.push(window.setTimeout(updateVisibility, delays[i]))
    }
}

function destroyDeclareTooltips() {
    if (!__declareTooltipInstances || !__declareTooltipInstances.length) return
    for (var i = 0; i < __declareTooltipInstances.length; i += 1) {
        var instance = __declareTooltipInstances[i]
        if (instance && typeof instance.destroy === 'function') {
            instance.destroy()
        }
    }
    __declareTooltipInstances = []
}

function initDeclareTooltips() {
    destroyDeclareTooltips()
    if (typeof window.tippy !== 'function') return
    var targets = document.querySelectorAll('.post-declare-badge[data-declare-tooltip]')
    if (!targets || !targets.length) return

    var instances = window.tippy(targets, {
        theme: 'post-declare',
        placement: 'top',
        maxWidth: 240,
        delay: [0, 0],
        content: function(reference) {
            return reference.getAttribute('data-declare-tooltip') || ''
        }
    })

    if (Array.isArray(instances)) {
        __declareTooltipInstances = instances
        return
    }
    __declareTooltipInstances = instances ? [instances] : []
}

function destroyWxQrcodeTooltips() {
    if (!__wxQrcodeTooltipInstances || !__wxQrcodeTooltipInstances.length) return
    for (var i = 0; i < __wxQrcodeTooltipInstances.length; i += 1) {
        var instance = __wxQrcodeTooltipInstances[i]
        if (instance && typeof instance.destroy === 'function') {
            instance.destroy()
        }
    }
    __wxQrcodeTooltipInstances = []
}

function initWxQrcodeTooltips() {
    destroyWxQrcodeTooltips()
    if (typeof window.tippy !== 'function') return
    var targets = document.querySelectorAll('.wx-tooltip-trigger[data-wx-qrcode]')
    if (!targets || !targets.length) return

    var instances = window.tippy(targets, {
        theme: 'wx-qrcode',
        placement: 'top',
        delay: [0, 0],
        maxWidth: 'none',
        interactive: true,
        content: function(reference) {
            var src = reference.getAttribute('data-wx-qrcode') || ''
            if (!src) return ''
            var image = document.createElement('img')
            image.src = src
            image.alt = '微信公众号二维码'
            image.loading = 'lazy'
            image.className = 'wx-qrcode-tooltip-image'
            return image
        }
    })

    if (Array.isArray(instances)) {
        __wxQrcodeTooltipInstances = instances
        return
    }
    __wxQrcodeTooltipInstances = instances ? [instances] : []
}

function registerScrollHandler(handler) {
    if (typeof handler !== 'function') return function() {}
    __scrollHandlers.push(handler)
    if (!__scrollListenerBound) {
        window.addEventListener('scroll', function() {
            if (__scrollTicking) return
            __scrollTicking = true
            window.requestAnimationFrame(function() {
                __scrollTicking = false
                for (var i = 0; i < __scrollHandlers.length; i += 1) {
                    try {
                        __scrollHandlers[i]()
                    } catch (err) {
                    }
                }
            })
        }, { passive: true })
        __scrollListenerBound = true
    }

    return function unregisterScrollHandler() {
        var index = __scrollHandlers.indexOf(handler)
        if (index === -1) return
        __scrollHandlers.splice(index, 1)
    }
}

function normalizePathname(pathname) {
    if (!pathname) return '/'
    var normalized = pathname
    normalized = normalized.replace(/\/index\.html$/, '/')
    if (normalized.length > 1 && normalized.charAt(normalized.length - 1) === '/') {
        normalized = normalized.slice(0, -1)
    }
    return normalized || '/'
}

function extractPathname(href) {
    try {
        return new URL(href, window.location.origin).pathname || '/'
    } catch (err) {
        return href || '/'
    }
}

function createPjaxUrl(href) {
    var nextUrl = null
    try {
        nextUrl = new URL(href, window.location.href)
    } catch (err) {
        return null
    }
    if (!nextUrl) return null
    if (nextUrl.origin !== window.location.origin) return null
    if (nextUrl.protocol !== 'http:' && nextUrl.protocol !== 'https:') return null
    return nextUrl
}

function getRouteKeyFromUrl(url) {
    if (!url) return '/'
    return normalizePathname(url.pathname || '/') + (url.search || '')
}

function getPjaxCacheKey(url) {
    if (!url) return ''
    return url.origin + getRouteKeyFromUrl(url)
}

function setPjaxCache(key, entry) {
    if (!key || !entry || !entry.html) return
    entry.at = Date.now()
    if (__pjaxCache.has(key)) {
        __pjaxCache.delete(key)
    }
    __pjaxCache.set(key, entry)
    if (__pjaxCache.size <= __pjaxCacheLimit) return
    var firstKey = __pjaxCache.keys().next().value
    if (firstKey) {
        __pjaxCache.delete(firstKey)
    }
}

function getCachedPjaxEntry(url) {
    var key = getPjaxCacheKey(url)
    if (!key || !__pjaxCache.has(key)) return null
    var entry = __pjaxCache.get(key)
    if (!entry || !entry.html || Date.now() - entry.at > __pjaxCacheTtlMs) {
        __pjaxCache.delete(key)
        return null
    }
    // LRU bump
    __pjaxCache.delete(key)
    __pjaxCache.set(key, entry)
    return entry
}

function parsePjaxDocument(html) {
    try {
        // 解析出的文档只用来取正文和 meta。去掉 link/script，否则浏览器会把样式和脚本再请求一遍
        var clean = html
            .replace(/<link\b[^>]*>/gi, '')
            .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
        return new DOMParser().parseFromString(clean, 'text/html')
    } catch (err) {
        return null
    }
}

// 预取到的页面在空闲时先解析好，点击时直接换内容
function preparePjaxEntry(key) {
    var parse = function() {
        var entry = __pjaxCache.get(key)
        if (entry && entry.html && !entry.doc) {
            entry.doc = parsePjaxDocument(entry.html)
        }
    }

    if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(parse, { timeout: 2000 })
        return
    }
    window.setTimeout(parse, 80)
}

// 预取和点击共用同一个请求，hover 后马上点击不会重复下载
function requestPjaxHtml(url) {
    var key = getPjaxCacheKey(url)
    if (__pjaxInFlight[key]) return __pjaxInFlight[key]

    var request = fetch(url.href, { credentials: 'same-origin' }).then(function(response) {
        if (!response.ok) {
            throw new Error('PJAX request failed: ' + response.status)
        }
        return response.text()
    }).then(function(html) {
        setPjaxCache(key, { html: html, doc: null })
        // 响应到了再安排解析，请求刚发出时就安排会扑空
        preparePjaxEntry(key)
        return html
    }).finally(function() {
        delete __pjaxInFlight[key]
    })

    __pjaxInFlight[key] = request
    return request
}

function isPjaxEligibleLink(link) {
    if (!link) return false
    if (link.hasAttribute('download')) return false

    var target = link.getAttribute('target')
    if (target && target !== '_self') return false
    if (link.hasAttribute('data-no-pjax')) return false

    var href = link.getAttribute('href')
    if (!href) return false
    if (href.indexOf('mailto:') === 0 || href.indexOf('tel:') === 0 || href.indexOf('javascript:') === 0) return false

    var nextUrl = createPjaxUrl(href)
    if (!nextUrl) return false

    var currentRouteKey = getRouteKeyFromUrl(new URL(window.location.href))
    var nextRouteKey = getRouteKeyFromUrl(nextUrl)
    if (currentRouteKey === nextRouteKey && nextUrl.hash) {
        return false
    }
    return true
}

function prefetchPjaxUrl(href) {
    if (!shouldPrefetchPjax()) return
    var url = typeof href === 'string' ? createPjaxUrl(href) : href
    if (!url) return
    var key = getPjaxCacheKey(url)
    if (!key || __pjaxCache.has(key) || __pjaxInFlight[key]) return

    requestPjaxHtml(url).catch(function() {})
}

function updateNavActiveState() {
    var current = normalizePathname(window.location.pathname || '/')
    var links = document.querySelectorAll('.site-header .nav-list-link')
    if (!links || !links.length) return

    Array.prototype.forEach.call(links, function(link) {
        var href = link.getAttribute('href') || '/'
        var path = normalizePathname(extractPathname(href))
        var isActive = false

        if (path === '/') {
            isActive = current === '/'
        } else if (path.indexOf('/archives') === 0) {
            isActive = current.indexOf('/archives') === 0
        } else {
            isActive = current.indexOf(path) === 0
        }

        link.classList.toggle('is-active', isActive)
    })
}

function syncMetaContent(nextDoc, selector, removeIfMissing) {
    var nextMeta = nextDoc.head.querySelector(selector)
    var currentMeta = document.head.querySelector(selector)

    if (!nextMeta) {
        if (removeIfMissing && currentMeta && currentMeta.parentNode) {
            currentMeta.parentNode.removeChild(currentMeta)
        }
        return
    }

    if (!currentMeta) {
        document.head.appendChild(nextMeta.cloneNode(true))
        return
    }

    var content = nextMeta.getAttribute('content')
    if (content !== null) {
        currentMeta.setAttribute('content', content)
    }
}

function syncDocumentHead(nextDoc) {
    if (!nextDoc || !nextDoc.head) return
    if (nextDoc.title) {
        document.title = nextDoc.title
    }

    syncMetaContent(nextDoc, 'meta[name="description"]', false)
    syncMetaContent(nextDoc, 'meta[property="og:title"]', false)
    syncMetaContent(nextDoc, 'meta[property="og:description"]', false)
    syncMetaContent(nextDoc, 'meta[property="og:url"]', false)
    syncMetaContent(nextDoc, 'meta[property="article:published_time"]', true)
    syncMetaContent(nextDoc, 'meta[property="article:modified_time"]', true)
}

function shouldHandlePjaxLink(link, event) {
    if (!link) return false
    if (event.defaultPrevented) return false
    if (event.button !== 0) return false
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false
    if (!isPjaxEligibleLink(link)) return false

    var href = link.getAttribute('href')
    var nextUrl = createPjaxUrl(href)
    if (!nextUrl) return false

    var currentPath = normalizePathname(window.location.pathname || '/')
    var nextPath = normalizePathname(nextUrl.pathname || '/')
    if (currentPath === nextPath && nextUrl.hash) {
        return false
    }

    return true
}

function scrollToHash(hash) {
    if (!hash) return false
    var raw = hash.charAt(0) === '#' ? hash.slice(1) : hash
    if (!raw) return false

    var id = raw
    try {
        id = decodeURIComponent(raw)
    } catch (err) {
    }

    var target = document.getElementById(id)
    if (!target) return false

    var header = document.querySelector('.site-header')
    var offset = header ? header.getBoundingClientRect().height : 0
    var top = target.getBoundingClientRect().top + (window.scrollY || document.documentElement.scrollTop || 0) - offset
    window.scrollTo(0, Math.max(0, Math.round(top)))
    return true
}

function setPjaxLoading(isLoading) {
    __pjaxLoading = !!isLoading
    var root = document.getElementById('swup')
    if (!root) return
    if (__pjaxLoadingTimer) {
        window.clearTimeout(__pjaxLoadingTimer)
        __pjaxLoadingTimer = null
    }

    if (__pjaxLoading) {
        __pjaxLoadingTimer = window.setTimeout(function() {
            root.classList.add('is-pjax-loading')
        }, 120)
        return
    }

    root.classList.remove('is-pjax-loading')
}

function scrollToTop(duration) {
    var start = window.scrollY || document.documentElement.scrollTop || 0
    if (start <= 0) return
    if (__scrollToTopFrame) {
        window.cancelAnimationFrame(__scrollToTopFrame)
        __scrollToTopFrame = null
    }
    window.__isProgrammaticScroll = true
    window.scrollTo(0, 0)
    window.__isProgrammaticScroll = false
}

function initBackToTop() {
    var button = document.getElementById('back-to-top')
    if (!button) return

    if (button.__backToTopBound && typeof button.__toggleBackToTop === 'function') {
        button.__toggleBackToTop()
        return
    }

    button.__toggleBackToTop = function() {
        if (window.scrollY > 300) {
            button.classList.add('show')
        } else {
            button.classList.remove('show')
        }
    }

    registerScrollHandler(button.__toggleBackToTop)
    button.addEventListener('click', function() {
        scrollToTop(700)
    })

    button.__backToTopBound = true
    button.__toggleBackToTop()
}

function scrollToComments() {
    var container = document.getElementById('giscus-container')
    if (!container) return false

    var header = document.querySelector('.site-header')
    var offset = header ? header.getBoundingClientRect().height : 0
    var scrollTop = window.scrollY || document.documentElement.scrollTop || 0
    var top = container.getBoundingClientRect().top + scrollTop - offset - 12
    window.scrollTo(0, Math.max(0, Math.round(top)))
    return true
}

function initScrollToComment() {
    var button = document.getElementById('scroll-to-comment')
    if (!button) return

    if (button.__scrollToCommentBound && typeof button.__toggleScrollToComment === 'function') {
        button.__toggleScrollToComment()
        return
    }

    button.__toggleScrollToComment = function() {
        var hasComment = !!document.getElementById('giscus-container')
        if (hasComment) {
            button.classList.add('show')
        } else {
            button.classList.remove('show')
        }
    }

    button.addEventListener('click', function() {
        scrollToComments()
    })

    button.__scrollToCommentBound = true
    button.__toggleScrollToComment()
}

function initLogoScrollTop() {
    var logoLink = document.querySelector('.site-header .branding a')
    if (!logoLink || logoLink.__logoTopBound) return

    logoLink.addEventListener('click', function(event) {
        if (event.defaultPrevented) return
        if (event.button !== 0) return
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

        event.preventDefault()
        var href = logoLink.getAttribute('href') || '/'
        var target = href
        try {
            target = new URL(href, window.location.origin).pathname
        } catch (err) {
        }
        var current = window.location.pathname
        if (current === target) {
            window.scrollTo(0, 0)
            return
        }
        if (typeof window.__navigateWithPjax === 'function') {
            window.__navigateWithPjax(href, { push: true })
            return
        }
        window.location.href = href
    })

    logoLink.__logoTopBound = true
}

function loadGiscus(container) {
    if (!container) return
    if (container.getAttribute('data-loaded') === '1') return

    var repo = container.getAttribute('data-repo')
    if (!repo) return

    var script = document.createElement('script')
    script.src = 'https://giscus.app/client.js'
    script.async = true

    var attrs = [
        'data-repo',
        'data-repo-id',
        'data-category',
        'data-category-id',
        'data-mapping',
        'data-strict',
        'data-reactions-enabled',
        'data-emit-metadata',
        'data-input-position',
        'data-theme',
        'data-lang',
        'data-loading'
    ]

    for (var i = 0; i < attrs.length; i += 1) {
        var key = attrs[i]
        var value = container.getAttribute(key)
        if (value) {
            script.setAttribute(key, value)
        }
    }

    container.innerHTML = ''
    container.appendChild(script)
    container.setAttribute('data-loaded', '1')
}

function initGiscus() {
    var container = document.getElementById('giscus-container')
    if (!container) return

    var loading = (container.getAttribute('data-loading') || 'lazy').toLowerCase()
    if (loading !== 'lazy') {
        loadGiscus(container)
        return
    }

    if (typeof window.IntersectionObserver !== 'function') {
        loadGiscus(container)
        return
    }

    if (container.__giscusObserverBound) return

    var observer = new IntersectionObserver(function(entries) {
        if (!entries || !entries.length) return
        for (var i = 0; i < entries.length; i += 1) {
            if (!entries[i].isIntersecting) continue
            loadGiscus(container)
            observer.disconnect()
            return
        }
    }, { rootMargin: '300px 0px' })

    observer.observe(container)
    container.__giscusObserverBound = true
}


function ensureScriptOnce(id, src) {
    return new Promise(function(resolve, reject) {
        var existed = document.getElementById(id)
        if (existed) {
            if (existed.getAttribute('data-loaded') === '1') {
                resolve()
                return
            }
            existed.addEventListener('load', function() { resolve() }, { once: true })
            existed.addEventListener('error', reject, { once: true })
            return
        }

        var script = document.createElement('script')
        script.id = id
        script.src = src
        script.defer = true
        script.addEventListener('load', function() {
            script.setAttribute('data-loaded', '1')
            resolve()
        }, { once: true })
        script.addEventListener('error', reject, { once: true })
        document.head.appendChild(script)
    })
}

function revealLive2DWidget(displayOptions) {
    var expectedWidth = displayOptions && Number.isFinite(displayOptions.width) ? displayOptions.width : 150
    var expectedHeight = displayOptions && Number.isFinite(displayOptions.height) ? displayOptions.height : 300

    var applyWidgetBounds = function(widget) {
        if (!widget) return
        widget.style.maxWidth = expectedWidth + 'px'
        widget.style.maxHeight = expectedHeight + 'px'
        widget.style.overflow = 'hidden'

        var canvas = widget.querySelector('canvas')
        if (!canvas) return
        canvas.style.width = '100%'
        canvas.style.height = '100%'
        canvas.style.maxWidth = '100%'
        canvas.style.maxHeight = '100%'
    }

    var shouldWaitForStableSize = function(widget) {
        if (!widget) return false
        var rect = widget.getBoundingClientRect()
        if (!rect || !rect.width || !rect.height) return true
        if (rect.width > expectedWidth * 2.5 || rect.height > expectedHeight * 2.5) return true
        if (rect.width > window.innerWidth * 0.95 || rect.height > window.innerHeight * 0.95) return true
        return false
    }

    var markReady = function(widget, retries) {
        if (!widget) return
        if (widget.getAttribute('data-live2d-ready') === '1') return

        applyWidgetBounds(widget)

        var currentRetries = Number.isFinite(retries) ? retries : 0
        if (currentRetries < 12 && shouldWaitForStableSize(widget)) {
            window.setTimeout(function() {
                markReady(widget, currentRetries + 1)
            }, 50)
            return
        }

        window.requestAnimationFrame(function() {
            applyWidgetBounds(widget)
            widget.classList.add('live2d-ready')
            widget.setAttribute('data-live2d-ready', '1')
        })
    }

    var existed = document.getElementById('live2d-widget')
    if (existed) {
        markReady(existed, 0)
        return
    }

    if (!document.body || typeof window.MutationObserver !== 'function') return

    var observer = new MutationObserver(function() {
        var widget = document.getElementById('live2d-widget')
        if (!widget) return
        markReady(widget, 0)
        observer.disconnect()
    })

    observer.observe(document.body, { childList: true, subtree: true })
    window.setTimeout(function() {
        observer.disconnect()
        markReady(document.getElementById('live2d-widget'), 0)
    }, 6000)
}

    // <head> 里预加载的模型文件（live2d 自己请求时才能直接命中，不再下载第二遍）
    function waitForModelPreloads(timeoutMs) {
        var links = document.querySelectorAll('link[rel="preload"][as="fetch"], link[rel="preload"][as="image"]')
        if (!links || !links.length || !window.performance || typeof performance.getEntriesByName !== 'function') {
            return Promise.resolve()
        }

        var pending = Array.prototype.filter.call(links, function(link) {
            if (link.media && window.matchMedia && !window.matchMedia(link.media).matches) return false
            return performance.getEntriesByName(link.href).length === 0
        })
        if (!pending.length) return Promise.resolve()

        return new Promise(function(resolve) {
            var remaining = pending.length
            var timer = window.setTimeout(resolve, timeoutMs)

            var done = function() {
                remaining -= 1
                if (remaining <= 0) {
                    window.clearTimeout(timer)
                    resolve()
                }
            }
            pending.forEach(function(link) {
                link.addEventListener('load', done, { once: true })
                link.addEventListener('error', done, { once: true })
            })
        })
    }

    function initLive2D() {
    if (!__live2dOptions || !__live2dOptions.enable) return
    var scriptSrc = __live2dOptions.script || ''
    var modelPath = __live2dOptions.model || ''
    if (!scriptSrc || !modelPath) return
    var width = parseInt(__live2dOptions.width, 10)
    var height = parseInt(__live2dOptions.height, 10)
    var resolvedWidth = Number.isFinite(width) ? width : 150
    var resolvedHeight = Number.isFinite(height) ? height : 300
    var displayOptions = {
        width: resolvedWidth,
        height: resolvedHeight
    }
    if (document.documentElement && document.documentElement.style) {
        document.documentElement.style.setProperty('--live2d-widget-width', resolvedWidth + 'px')
        document.documentElement.style.setProperty('--live2d-widget-height', resolvedHeight + 'px')
    }
    var onlyOnce = __live2dOptions.once !== false
    var existingWidget = document.getElementById('live2d-widget')
    if (onlyOnce && window.__live2dInitialized && existingWidget) {
        revealLive2DWidget(displayOptions)
        return
    }

    ensureScriptOnce('live2d-widget-script', scriptSrc).then(function() {
        if (!window.L2Dwidget || typeof window.L2Dwidget.init !== 'function') return

        var widget = document.getElementById('live2d-widget')
        if (widget) {
            window.__live2dInitialized = true
            revealLive2DWidget(displayOptions)
            return
        }

        revealLive2DWidget(displayOptions)

        var hOffset = parseInt(__live2dOptions.hOffset, 10)
        var vOffset = parseInt(__live2dOptions.vOffset, 10)
        var scale = typeof __live2dOptions.scale === 'number' ? __live2dOptions.scale : parseFloat(__live2dOptions.scale)

            // 等模型预加载完成再初始化，慢网络下最多等 3 秒
            waitForModelPreloads(3000).then(function() {
                window.L2Dwidget.init({
                    model: { jsonPath: modelPath },
                    display: {
                        position: __live2dOptions.position || 'right',
                        width: resolvedWidth,
                        height: resolvedHeight,
                        hOffset: Number.isFinite(hOffset) ? hOffset : 0,
                        vOffset: Number.isFinite(vOffset) ? vOffset : -20
                    },
                    mobile: {
                        show: __live2dOptions.mobile !== false,
                        scale: Number.isFinite(scale) ? scale : 0.8
                    },
                    react: {
                        opacityDefault: Number.isFinite(__live2dOptions.opacityDefault) ? __live2dOptions.opacityDefault : 0.7,
                        opacityOnHover: Number.isFinite(__live2dOptions.opacityOnHover) ? __live2dOptions.opacityOnHover : 0.2
                    }
                })
                window.__live2dInitialized = true
            })

        // The widget element is injected asynchronously by the library.
        window.setTimeout(function() { revealLive2DWidget(displayOptions) }, 120)
        window.setTimeout(function() { revealLive2DWidget(displayOptions) }, 420)
    }).catch(function() {
    })
}

function initImagePreview() {
    var images = document.querySelectorAll('.post-content img')
    if (!images || !images.length) return

    Array.prototype.forEach.call(images, function(image, index) {
        image.classList.add('previewable-image')
        image.style.cursor = 'zoom-in'
        if (!image.hasAttribute('loading')) {
            image.setAttribute('loading', 'lazy')
        }
        if (!image.hasAttribute('decoding')) {
            image.setAttribute('decoding', 'async')
        }
        if (index === 0 && !image.hasAttribute('fetchpriority')) {
            image.setAttribute('fetchpriority', 'high')
        }
    })

    var applyMediumZoom = function() {
        if (!window.mediumZoom) return

        if (!window.__mediumZoomInstance) {
            window.__mediumZoomInstance = window.mediumZoom('.post-content img.previewable-image', {
                margin: 24,
                background: 'rgba(0, 0, 0, 0.9)',
                scrollOffset: 40
            })

            window.__mediumZoomInstance.on('open', function() {
                document.body.classList.add('zoom-preview-open')
            })

            window.__mediumZoomInstance.on('closed', function() {
                document.body.classList.remove('zoom-preview-open')
            })

            return
        }

        if (typeof window.__mediumZoomInstance.detach === 'function') {
            window.__mediumZoomInstance.detach()
        }

        window.__mediumZoomInstance.attach(document.querySelectorAll('.post-content img.previewable-image'))
    }

    if (window.mediumZoom) {
        applyMediumZoom()
        return
    }

        if (window.__mediumZoomLoading || !__themeAssets.mediumZoom) return
        window.__mediumZoomLoading = true

        ensureScriptOnce('medium-zoom-script', __themeAssets.mediumZoom).then(function() {
        applyMediumZoom()
    }).catch(function() {
    }).finally(function() {
        window.__mediumZoomLoading = false
    })
}

function initHeadingAnchors() {
    var content = document.querySelector('.post-content')
    if (!content) return

    var headings = content.querySelectorAll('h2, h3, h4, h5, h6')
    if (!headings.length) return

    var usedIds = {}
    var slugify = function(text) {
        return text
            .trim()
            .toLowerCase()
            .replace(/\s+/g, '-')
            .replace(/[^\w\-]/g, '')
    }

    Array.prototype.forEach.call(headings, function(heading) {
        if (heading.querySelector('.header-anchor')) return

        var existingLink = heading.querySelector('.headerlink')
        var text = (heading.textContent || '').trim()
        if (!text) return

        var id = heading.id
        if (!id) {
            var base = slugify(text)
            if (!base) base = 'section'
            var candidate = base
            var count = 1
            while (document.getElementById(candidate) || usedIds[candidate]) {
                count += 1
                candidate = base + '-' + count
            }
            heading.id = candidate
            id = candidate
        }

        usedIds[id] = true

        if (existingLink) {
            var linkText = (existingLink.textContent || '').trim()
            if (!linkText || linkText === '#') {
                existingLink.textContent = '#'
                existingLink.classList.add('header-anchor')
                existingLink.setAttribute('aria-label', '跳转到 ' + text)
                existingLink.href = '#' + id
                return
            }
        }

        var anchor = document.createElement('a')
        anchor.className = 'header-anchor'
        anchor.href = '#' + id
        anchor.setAttribute('aria-label', '跳转到 ' + text)
        anchor.textContent = '#'
        heading.insertBefore(anchor, heading.firstChild)
    })
}

function initPostToc() {
    if (typeof __postTocCleanup === 'function') {
        __postTocCleanup()
        __postTocCleanup = null
    }

    var tocRegion = document.querySelector('.post-toc-region')
    if (!tocRegion) return

    var tocSystem = tocRegion.querySelector('.post-toc-system')
    var railList = tocRegion.querySelector('.post-toc-rail-list')
    var panel = tocRegion.querySelector('.post-toc-panel')
    var listWrap = tocRegion.querySelector('.post-toc-list-wrap')
    var indicator = tocRegion.querySelector('.post-toc-indicator')
    var list = tocRegion.querySelector('.post-toc-list')
    var content = document.querySelector('.post-main .post-content') || document.querySelector('.post-content')
    if (!tocSystem || !railList || !panel || !listWrap || !list || !content) return

    var headings = content.querySelectorAll('h2, h3, h4')
    if (!headings.length) {
        tocRegion.style.display = 'none'
        return
    }

    railList.innerHTML = ''
    list.innerHTML = ''

    var usedIds = {}
    var items = []

    var slugify = function(text) {
        return text
            .trim()
            .toLowerCase()
            .replace(/\s+/g, '-')
            .replace(/[^\w\-]/g, '')
    }

    Array.prototype.forEach.call(headings, function(heading) {
        var text = (heading.textContent || '').trim()
        if (!text) return

        var id = heading.id
        if (!id) {
            var base = slugify(text)
            if (!base) base = 'section'
            var candidate = base
            var count = 1
            while (document.getElementById(candidate) || usedIds[candidate]) {
                count += 1
                candidate = base + '-' + count
            }
            heading.id = candidate
            id = candidate
        }

        usedIds[id] = true

        var level = parseInt(heading.tagName.replace('H', ''), 10) || 2
        var panelLi = document.createElement('li')
        panelLi.className = 'post-toc-item level-' + level

        var panelLink = document.createElement('a')
        panelLink.className = 'post-toc-link'
        panelLink.href = '#' + id
        panelLink.textContent = text
        panelLink.setAttribute('data-toc-target', id)

        panelLi.appendChild(panelLink)
        list.appendChild(panelLi)

        var railLi = document.createElement('li')
        railLi.className = 'post-toc-rail-item level-' + level

        var railLink = document.createElement('a')
        railLink.className = 'post-toc-rail-link'
        railLink.href = '#' + id
        railLink.setAttribute('data-toc-target', id)
        railLink.setAttribute('aria-label', text)
        railLink.setAttribute('title', text)

        railLi.appendChild(railLink)
        railList.appendChild(railLi)

        items.push({
            id: id,
            panelLi: panelLi,
            panelLink: panelLink,
            railLi: railLi,
            railLink: railLink,
            heading: heading
        })
    })

    if (!items.length) {
        tocRegion.style.display = 'none'
        return
    }

    var prefersReducedMotion = false
    if (window.matchMedia) {
        prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    }

    var getHeaderOffset = function() {
        var header = document.querySelector('.site-header')
        return header ? header.getBoundingClientRect().height : 0
    }

    var smoothScrollTo = function(targetY, duration) {
        var start = window.scrollY || document.documentElement.scrollTop || 0
        var distance = targetY - start
        if (Math.abs(distance) < 1) return

        var startTime = null
        var step = function(timestamp) {
            if (!startTime) startTime = timestamp
            var progress = Math.min((timestamp - startTime) / duration, 1)
            var eased = 1 - Math.pow(1 - progress, 3)
            window.scrollTo(0, Math.round(start + distance * eased))
            if (progress < 1) {
                window.requestAnimationFrame(step)
            }
        }

        window.requestAnimationFrame(step)
    }

    var alignToHash = function() {
        if (!window.location || !window.location.hash) return

        var rawId = window.location.hash.slice(1)
        if (!rawId) return

        var id = rawId
        try {
            id = decodeURIComponent(rawId)
        } catch (err) {
        }

        var targetEl = document.getElementById(id)
        if (!targetEl) return

        var headerOffset = getHeaderOffset()
        var rect = targetEl.getBoundingClientRect()
        var target = rect.top + (window.scrollY || document.documentElement.scrollTop || 0) - headerOffset
        if (target < 0) target = 0
        window.scrollTo(0, Math.round(target))
    }

    var headingTops = []
    var refreshHeadingTops = function() {
        headingTops = []
        var scrollTop = window.scrollY || document.documentElement.scrollTop || 0
        for (var i = 0; i < items.length; i += 1) {
            var rect = items[i].heading.getBoundingClientRect()
            headingTops.push(rect.top + scrollTop)
        }
    }

    var updateIndicator = function(activeItem) {
        if (!indicator || !activeItem) return
        var offset = activeItem.panelLi.offsetTop - list.scrollTop
        indicator.style.transform = 'translateY(' + offset + 'px)'
        indicator.style.height = Math.max(activeItem.panelLi.offsetHeight - 4, 10) + 'px'
    }

    var ensureVisible = function(activeItem) {
        var top = activeItem.panelLi.offsetTop
        var bottom = top + activeItem.panelLi.offsetHeight
        if (top < list.scrollTop + 6) {
            list.scrollTop = Math.max(top - 6, 0)
            return
        }
        if (bottom > list.scrollTop + list.clientHeight - 6) {
            list.scrollTop = bottom - list.clientHeight + 6
        }
    }

    var updateActive = function() {
        if (window.__isProgrammaticScroll) return
        if (!headingTops.length) {
            refreshHeadingTops()
        }
        var scrollTop = window.scrollY || document.documentElement.scrollTop || 0
        var threshold = scrollTop + 140
        var activeIndex = 0
        for (var i = 0; i < headingTops.length; i += 1) {
            if (headingTops[i] <= threshold) {
                activeIndex = i
            } else {
                break
            }
        }
        var active = items[activeIndex] || items[0]

        items.forEach(function(item) {
            item.panelLi.classList.toggle('is-active', item === active)
            item.railLi.classList.toggle('is-active', item === active)
        })

        ensureVisible(active)
        updateIndicator(active)
    }

    refreshHeadingTops()
    var unregisterScroll = registerScrollHandler(updateActive)
    var onResize = function() {
        refreshHeadingTops()
        updateActive()
        refreshRailGeometry()
    }
    var onLoad = function() {
        refreshHeadingTops()
        updateActive()
        alignToHash()
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('load', onLoad)
    window.addEventListener('hashchange', alignToHash)

    var contentImages = content.querySelectorAll('img')
    if (contentImages && contentImages.length) {
        Array.prototype.forEach.call(contentImages, function(image) {
            if (image.complete) return
            image.addEventListener('load', function() {
                refreshHeadingTops()
                updateActive()
            }, { once: true })
            image.addEventListener('error', function() {
                refreshHeadingTops()
                updateActive()
            }, { once: true })
        })
    }

    // ---- 鼠标监控（桌面端）：指针贴近右侧目录条时，离它最近的横条放大、相邻的依次减小，
    // 停一下后在旁边只显示这一条的标题。每帧最多处理一次，鼠标移动时不读布局 ----
    var HINT_OPEN_DELAY = 120
    var HINT_CLOSE_DELAY = 80
    var ENGAGE_PADDING = 40
    var railGeometry = null
    var pointerFrame = null
    var lastPointerEvent = null
    var hoverIndex = -1
    var hintLocked = false
    var hintOpenTimer = null
    var hintCloseTimer = null
    var lastEngageValue = -1
    var hint = tocRegion.querySelector('.post-toc-hint')

    var isRailMode = function() {
        if (!window.matchMedia) return false
        return !window.matchMedia('(max-width: 1200px)').matches
    }

    // 目录条固定在右侧，位置不随滚动变化，只在初始化和窗口变化时量一次
    var refreshRailGeometry = function() {
        railGeometry = null
        if (!isRailMode() || !hint || !items.length) return

        var bounds = railList.getBoundingClientRect()
        if (!bounds.height) return
        var centers = []
        for (var i = 0; i < items.length; i += 1) {
            var rect = items[i].railLi.getBoundingClientRect()
            centers.push(rect.top + rect.height / 2 - bounds.top)
        }
        railGeometry = { left: bounds.left, right: bounds.right, top: bounds.top, bottom: bounds.bottom, centers: centers }
    }

    var clearHintTimers = function() {
        if (hintOpenTimer) {
            window.clearTimeout(hintOpenTimer)
            hintOpenTimer = null
        }
        if (hintCloseTimer) {
            window.clearTimeout(hintCloseTimer)
            hintCloseTimer = null
        }
    }

    // 标题提示跟着当前横条走
    var syncHint = function() {
        if (hoverIndex < 0 || !railGeometry) return
        hint.textContent = items[hoverIndex].panelLink.textContent
        hint.style.setProperty('--hint-y', railGeometry.centers[hoverIndex] + 'px')
    }

    var openHint = function() {
        if (hoverIndex < 0) return
        syncHint()
        tocSystem.classList.remove('is-hint-locked')
        tocSystem.classList.add('is-hint-open')
    }

    var closeHint = function() {
        // 键盘焦点还在目录里时保留提示
        if (tocSystem.matches && tocSystem.matches(':focus-within')) return
        tocSystem.classList.remove('is-hint-open')
        tocSystem.classList.remove('is-hint-locked')
    }

    var scheduleHintOpen = function() {
        if (hintLocked || hoverIndex < 0 || hintOpenTimer || tocSystem.classList.contains('is-hint-open')) return
        hintOpenTimer = window.setTimeout(function() {
            hintOpenTimer = null
            openHint()
        }, HINT_OPEN_DELAY)
    }

    var scheduleHintClose = function() {
        hintLocked = false
        if (tocSystem.classList.contains('is-hint-open')) {
            if (!hintCloseTimer) {
                hintCloseTimer = window.setTimeout(function() {
                    hintCloseTimer = null
                    closeHint()
                }, HINT_CLOSE_DELAY)
            }
            return
        }
        // 提示没显示（比如点击后被锁住）：直接解锁，下次靠近可以再显示
        tocSystem.classList.remove('is-hint-locked')
    }

    var setHoverIndex = function(index) {
        if (index === hoverIndex) return
        hoverIndex = index

        for (var i = 0; i < items.length; i += 1) {
            var distance = index < 0 ? -1 : Math.abs(i - index)
            items[i].railLi.classList.toggle('is-peak', distance === 0)
            items[i].railLi.classList.toggle('is-near', distance === 1)
            items[i].railLi.classList.toggle('is-mid', distance === 2)
        }
        if (tocSystem.classList.contains('is-hint-open')) syncHint()
    }

    // 指针在监控范围内时返回离它最近的横条序号和贴近程度；不在范围内返回 null
    var locatePointer = function(event) {
        var x = event.clientX
        var y = event.clientY
        // 监控范围只在目录条左侧、朝正文方向外扩一点；上下和右侧不外扩
        var onRail = x >= railGeometry.left - ENGAGE_PADDING && x <= railGeometry.right &&
            y >= railGeometry.top && y <= railGeometry.bottom
        if (!onRail) return null

        var nearest = 0
        var nearestDistance = Infinity
        for (var i = 0; i < railGeometry.centers.length; i += 1) {
            var distance = Math.abs(railGeometry.centers[i] + railGeometry.top - y)
            if (distance < nearestDistance) {
                nearestDistance = distance
                nearest = i
            }
        }

        // 离目录条越近放大越明显，贴上去时最大
        var engage = 1 - Math.max(0, Math.min(1, (railGeometry.left - x) / ENGAGE_PADDING))
        return { index: nearest, engage: engage }
    }

    var updatePointerState = function() {
        pointerFrame = null
        var event = lastPointerEvent
        lastPointerEvent = null
        if (!event) return

        var zone = (document.visibilityState === 'hidden' || !railGeometry) ? null : locatePointer(event)
        if (!zone) {
            if (hintOpenTimer) {
                window.clearTimeout(hintOpenTimer)
                hintOpenTimer = null
            }
            tocSystem.classList.remove('is-engaged')
            setHoverIndex(-1)
            scheduleHintClose()
            return
        }

        tocSystem.classList.add('is-engaged')
        // 放大幅度做成 20 档，值没变就不写样式
        var engage = Math.round(zone.engage * 20) / 20
        if (engage !== lastEngageValue) {
            lastEngageValue = engage
            tocSystem.style.setProperty('--rail-engage', String(engage))
        }
        setHoverIndex(zone.index)
        scheduleHintOpen()
    }

    var onPointerMove = function(event) {
        if (!railGeometry) return
        if (event.pointerType && event.pointerType !== 'mouse' && event.pointerType !== 'pen') return
        // 每帧最多处理一次，事件先存起来
        lastPointerEvent = event
        if (!pointerFrame) {
            pointerFrame = window.requestAnimationFrame(updatePointerState)
        }
    }

    var onPointerLeave = function() {
        if (pointerFrame) {
            window.cancelAnimationFrame(pointerFrame)
            pointerFrame = null
        }
        lastPointerEvent = null
        clearHintTimers()
        tocSystem.classList.remove('is-engaged')
        setHoverIndex(-1)
        scheduleHintClose()
    }

    // 键盘操作：聚焦到某条横条上时直接显示它的标题
    var onFocusIn = function(event) {
        if (!isRailMode() || !hint) return
        clearHintTimers()
        hintLocked = false
        for (var i = 0; i < items.length; i += 1) {
            if (items[i].railLink === event.target) {
                setHoverIndex(i)
                tocSystem.classList.add('is-engaged')
                openHint()
                return
            }
        }
    }

    var onFocusOut = function() {
        window.setTimeout(closeHint, 0)
    }

    document.addEventListener('pointermove', onPointerMove, { passive: true })
    document.documentElement.addEventListener('mouseleave', onPointerLeave)
    window.addEventListener('blur', onPointerLeave)
    tocSystem.addEventListener('focusin', onFocusIn)
    tocSystem.addEventListener('focusout', onFocusOut)

    var navigateToItem = function(item, event) {
        if (event.defaultPrevented) return
        if (event.button !== 0) return
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return

        event.preventDefault()

        var headerOffset = getHeaderOffset()
        var rect = item.heading.getBoundingClientRect()
        var target = rect.top + (window.scrollY || document.documentElement.scrollTop || 0) - headerOffset
        if (target < 0) target = 0

        if (prefersReducedMotion) {
            window.scrollTo(0, target)
        } else {
            smoothScrollTo(target, 450)
        }

        if (typeof event.detail === 'number' ? event.detail > 0 : true) {
            if (event.currentTarget && typeof event.currentTarget.blur === 'function') {
                event.currentTarget.blur()
            }
        }

        if (item.id) {
            window.history.pushState(null, '', '#' + item.id)
        }

        var isDesktopTocMode = true
        if (window.matchMedia) {
            isDesktopTocMode = !window.matchMedia('(max-width: 1200px)').matches
        }
        if (isDesktopTocMode) {
            // 点击后立刻收起标题提示；指针还停在目录条上时不再显示，离开后再回来才会重新显示
            clearHintTimers()
            hintLocked = true
            tocSystem.classList.remove('is-hint-open')
            tocSystem.classList.add('is-hint-locked')
        }
    }

    items.forEach(function(item) {
        item.panelLink.addEventListener('click', function(event) {
            navigateToItem(item, event)
        })
        item.railLink.addEventListener('click', function(event) {
            navigateToItem(item, event)
        })
    })

    __postTocCleanup = function() {
        if (typeof unregisterScroll === 'function') {
            unregisterScroll()
        }
        window.removeEventListener('resize', onResize)
        window.removeEventListener('load', onLoad)
        window.removeEventListener('hashchange', alignToHash)
        if (pointerFrame) {
            window.cancelAnimationFrame(pointerFrame)
            pointerFrame = null
        }
        clearHintTimers()
        document.removeEventListener('pointermove', onPointerMove)
        document.documentElement.removeEventListener('mouseleave', onPointerLeave)
        window.removeEventListener('blur', onPointerLeave)
        tocSystem.removeEventListener('focusin', onFocusIn)
        tocSystem.removeEventListener('focusout', onFocusOut)
    }

    updateActive()
    refreshRailGeometry()
    window.setTimeout(alignToHash, 0)
    window.setTimeout(alignToHash, 120)
}

function initPageFeatures() {
    updateNavActiveState()
    initDeclareTooltips()
    initWxQrcodeTooltips()
    initScrollToComment()
    initGiscus()
    initImagePreview()
    initPostToc()
    initHeadingAnchors()
    initVercountVisibility()
    initVercount()
    if (!shouldPrefetchPjax()) return
        var runWarmCache = function() {
            warmPjaxLinkCache()
        }

    if (typeof window.requestIdleCallback === 'function') {
        window.requestIdleCallback(runWarmCache, { timeout: 1200 })
        return
    }

    window.setTimeout(runWarmCache, 220)
}

    function warmPjaxLinkCache(limit) {
        if (!shouldPrefetchPjax()) return
        // 导航栏的链接排在正文链接前面，最可能点的先预取
        var links = document.querySelectorAll('.site-header a, #swup a')
        if (!links || !links.length) return
        var max = Number.isFinite(limit) ? limit : __pjaxWarmLimit
        if (max <= 0) return

        var count = 0
        for (var i = 0; i < links.length && count < max; i += 1) {
            var link = links[i]
            if (!isPjaxEligibleLink(link)) continue
            prefetchPjaxUrl(link.getAttribute('href'))
            count += 1
        }
    }

function initPjaxPrefetch() {
    if (__pjaxPrefetchBound) return

    document.addEventListener('pointerenter', function(event) {
        if (!shouldPrefetchPjax()) return
        var pointerType = (event && event.pointerType ? event.pointerType : '').toLowerCase()
        if (pointerType && pointerType !== 'mouse') return
        var link = event.target && event.target.closest ? event.target.closest('a') : null
        if (!isPjaxEligibleLink(link)) return
        prefetchPjaxUrl(link.getAttribute('href'))
    }, true)

    document.addEventListener('focusin', function(event) {
        if (!shouldPrefetchPjax()) return
        var link = event.target && event.target.closest ? event.target.closest('a') : null
        if (!isPjaxEligibleLink(link)) return
        prefetchPjaxUrl(link.getAttribute('href'))
    }, true)

    __pjaxPrefetchBound = true
}

function applyPjaxDocument(nextDoc) {
    if (!nextDoc) return false
    var currentRoot = document.getElementById('swup')
    var nextRoot = nextDoc.getElementById('swup')
    if (!currentRoot || !nextRoot) return false

    destroyDeclareTooltips()
    destroyWxQrcodeTooltips()

    if (typeof __postTocCleanup === 'function') {
        __postTocCleanup()
        __postTocCleanup = null
    }

    var currentMain = currentRoot.querySelector('main.container')
    var currentFooter = currentRoot.querySelector('footer')
    var nextMain = nextRoot.querySelector('main.container')
    var nextFooter = nextRoot.querySelector('footer')
    if (!currentMain || !currentFooter || !nextMain || !nextFooter) return false

    currentMain.innerHTML = nextMain.innerHTML
    currentFooter.innerHTML = nextFooter.innerHTML
    syncDocumentHead(nextDoc)
    return true
}

    function applyPjaxNavigation(nextUrl, entry, navigationId, options) {
        // 等待期间又开始了一次新的导航，这次作废
        if (navigationId !== __pjaxNavigationId) return false

        if (!entry.doc) entry.doc = parsePjaxDocument(entry.html)
        var applied = entry.doc && applyPjaxDocument(entry.doc)
        if (!applied) {
            throw new Error('PJAX target not found')
        }

        if (options.push !== false) {
            window.history.pushState({}, '', nextUrl.href)
        }
        __pjaxCurrentPath = getRouteKeyFromUrl(nextUrl)

        initPageFeatures()

        var nextHash = nextUrl.hash || ''
        if (!scrollToHash(nextHash)) {
            window.scrollTo(0, 0)
        }

        return true
    }

    function navigateWithPjax(url, options) {
        options = options || {}

        var nextUrl = createPjaxUrl(url)
        if (!nextUrl) {
            window.location.href = url
            return Promise.resolve(false)
        }

        var navigationId = ++__pjaxNavigationId
        var cached = getCachedPjaxEntry(nextUrl)
        if (cached) {
            // 预取过的页面不请求网络，内容直接换上
            try {
                applyPjaxNavigation(nextUrl, cached, navigationId, options)
                return Promise.resolve(true)
            } catch (error) {
                window.location.href = nextUrl.href
                return Promise.resolve(false)
            }
        }

        setPjaxLoading(true)
        // 请求迟迟没有响应（比如本地开发服务器卡住）时，退回整页跳转
        var fallbackTimer = window.setTimeout(function() {
            __pjaxNavigationId += 1
            window.location.href = nextUrl.href
        }, __pjaxNavigationTimeoutMs)

        return requestPjaxHtml(nextUrl).then(function() {
            var entry = __pjaxCache.get(getPjaxCacheKey(nextUrl))
            return applyPjaxNavigation(nextUrl, entry, navigationId, options)
        }).catch(function(error) {
            if (navigationId !== __pjaxNavigationId) return false
            window.location.href = nextUrl.href
            return false
        }).finally(function() {
            window.clearTimeout(fallbackTimer)
            if (navigationId === __pjaxNavigationId) {
                setPjaxLoading(false)
            }
        })
    }

function initPjaxNavigation() {
    if (__pjaxBound) return
    if (!document.getElementById('swup')) return
    if (typeof window.fetch !== 'function') return
    if (!window.history || typeof window.history.pushState !== 'function') return
    __pjaxCurrentPath = getRouteKeyFromUrl(new URL(window.location.href))
    initPjaxPrefetch()

    document.addEventListener('click', function(event) {
        var link = event.target.closest('a')
        if (!shouldHandlePjaxLink(link, event)) return

        event.preventDefault()
        var href = link.getAttribute('href')
        navigateWithPjax(href, { push: true })
    })

    window.addEventListener('popstate', function() {
        var currentRouteKey = getRouteKeyFromUrl(new URL(window.location.href))
        if (__pjaxCurrentPath && currentRouteKey === __pjaxCurrentPath) {
            if (!scrollToHash(window.location.hash || '')) {
                window.scrollTo(0, 0)
            }
            return
        }
        navigateWithPjax(window.location.href, { push: false })
    })

    window.__navigateWithPjax = function(href, options) {
        return navigateWithPjax(href, options || { push: true })
    }

    __pjaxBound = true
}

    function initPage() {
        initBackToTop()
        initLogoScrollTop()
        initLive2D()
        initPjaxNavigation()
        initPageFeatures()
    }

    // 脚本以 defer 加载，执行到这里时 DOM 已经解析完；内联在文档流里时才需要等 DOMContentLoaded
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initPage)
    } else {
        initPage()
    }

