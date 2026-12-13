/* ============================================
   alexgilabert.xyz · Web3 Lab (/web3)
   Datos en vivo desde APIs públicas sin clave (CoinGecko, DefiLlama) y herramienta de custodia. Los textos y el cuestionario
   llegan ya localizados desde el servidor (#lab-data). Caché de 10 min en localStorage.
   Los datos se piden al cargar; los gráficos, el ranking y el cuestionario se pintan
   cuando su sección está a punto de verse.
   ============================================ */
(function () {
    'use strict';

    var DATA = {};
    try { DATA = JSON.parse(document.getElementById('lab-data').textContent); } catch (e) { return; }
    var UI = DATA.ui, QUIZ = DATA.quiz, ISS = DATA.issuers || {};
    var EN = document.documentElement.lang === 'en';
    var LOC = EN ? 'en-US' : 'es-ES';
    var IMG = window.W3_IMG || '/static/images/lab/';
    var NB = ' ';

    var $ = function (s, r) { return (r || document).querySelector(s); };
    var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

    function esc(s) {
        return String(s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    /* ---------- Formato: ES con coma decimal y punto de miles; EN con punto decimal ---------- */
    function nf(n, d) {
        return new Intl.NumberFormat(LOC, { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: 'always' }).format(n);
    }
    function bn(v, d) { return nf(v / 1e9, d == null ? 1 : d); }          // miles de millones, sin unidad
    function mn(v, d) { return nf(v / 1e6, d == null ? 1 : d); }          // millones, sin unidad
    // Importe con la unidad completa: "300,6 mil millones $" / "$300.6B"
    function money(v, cur) {
        var a = Math.abs(v);
        if (EN) return cur + (a >= 1e9 ? nf(v / 1e9, 1) + 'B' : a >= 1e6 ? nf(v / 1e6, 1) + 'M' : nf(v, 0));
        return a >= 1e9 ? nf(v / 1e9, 1) + ' mil millones ' + cur : a >= 1e6 ? nf(v / 1e6, 1) + ' millones ' + cur : nf(v, 0) + ' ' + cur;
    }
    // Para tarjetas KPI: cifra grande y unidad más pequeña a su lado
    function kpiMoney(v, cur) {
        if (EN) return esc(money(v, cur));
        var a = Math.abs(v);
        return '<span class="kn">' + nf(a >= 1e9 ? v / 1e9 : v / 1e6, 1) + '</span> <small>' + (a >= 1e9 ? 'mil millones ' : 'millones ') + cur + '</small>';
    }
    function pct(v, d) {
        var sign = v > 0 ? '+' : (v < 0 ? '−' : '');
        return sign + nf(Math.abs(v), d == null ? 1 : d) + (EN ? '%' : NB + '%');
    }
    function plainPct(v, d) { return nf(v, d == null ? 2 : d) + (EN ? '%' : NB + '%'); }
    // Importe en millones de euros con unidad: "503,2 M€" / "€503.2M"
    function eurM(v) { return EN ? '\u20ac' + nf(v / 1e6, 1) + 'M' : nf(v / 1e6, 1) + '\u00a0M\u20ac'; }
    function price(v) {
        return '$' + (v >= 1000 ? nf(v, 0) : v >= 1 ? nf(v, 2) : nf(v, 4));
    }
    function cls(v) { return v > 0 ? 'up' : (v < 0 ? 'down' : ''); }
    // *palabra* -> serif itálica
    function emph(s) { return esc(s).replace(/\*([^*]+)\*/g, '<em class="serif">$1</em>'); }

    /* ---------- Red y caché (10 min) ---------- */
    var TTL = 10 * 60 * 1000, STALE = 6 * 3600 * 1000, pending = {};

    function cget(k) {
        try { var r = JSON.parse(localStorage.getItem('w3lab:' + k)); return r && r.t ? r : null; } catch (e) { return null; }
    }
    function cset(k, v) {
        try { localStorage.setItem('w3lab:' + k, JSON.stringify({ t: Date.now(), v: v })); } catch (e) { }
    }
    function getJSON(url) {
        var ctl = window.AbortController ? new AbortController() : null;
        var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 20000);
        return fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (r) {
            clearTimeout(timer);
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        });
    }
    // Devuelve {t, v}. Se reutiliza la caché fresca; si la red falla, se admite una caché de hasta 6 h.
    function load(key, fn) {
        if (pending[key]) return pending[key];
        var c = cget(key);
        if (c && Date.now() - c.t < TTL) return (pending[key] = Promise.resolve(c));
        return (pending[key] = fn().then(function (v) {
            cset(key, v);
            return { t: Date.now(), v: v };
        }).catch(function (e) {
            if (c && Date.now() - c.t < STALE) return c;
            throw e;
        }));
    }
    var safe = function (p) { return p.then(function (r) { return r; }, function () { return null; }); };

    // Pinta un bloque solo cuando está a punto de verse (o enseguida si el navegador no soporta el observador)
    function whenVisible(el, fn) {
        if (!el) return;
        if (!('IntersectionObserver' in window)) { fn(); return; }
        var io = new IntersectionObserver(function (entries) {
            if (entries.some(function (e) { return e.isIntersecting; })) { io.disconnect(); fn(); }
        }, { rootMargin: '300px 0px' });
        io.observe(el);
    }

    /* ---------- Hora de última actualización ---------- */
    var stamps = {}, updated = $('#w3Updated');
    function stamp(name, t) {
        stamps[name] = t;
        var min = Math.min.apply(null, Object.keys(stamps).map(function (k) { return stamps[k]; }));
        var h = new Date(min).toLocaleTimeString(LOC, { hour: '2-digit', minute: '2-digit' });
        if (updated) updated.textContent = UI.updated.replace('{t}', h);
    }

    function fail(el) {
        if (el) el.innerHTML = '<p class="w3-err">' + esc(UI.unavailable) + '</p>';
    }

    /* ---------- Resumen de cabecera ---------- */
    function hk(name, html, sub) {
        var v = $('[data-hk="' + name + '"]');
        if (v) v.innerHTML = html;
        var s = $('[data-hk-s="' + name + '"]');
        if (s && sub != null) s.textContent = sub;
    }
    function hkStatic() {
        var banks = (DATA.tl && DATA.tl.banks_active) || [];
        hk('banks', String(banks.length), UI.hk.bankNames.replace('{names}', banks.join(', ')));
    }

    /* ---------- 1. Tira de precios (CoinGecko) ---------- */
    var COINS = [
        { id: 'bitcoin', sym: 'BTC', img: 'btc.png' },
        { id: 'ethereum', sym: 'ETH', img: 'eth.png', light: 1 },
        { id: 'solana', sym: 'SOL', img: 'sol.png' },
        { id: 'ripple', sym: 'XRP', img: 'xrp.png', light: 1 },
        { id: 'chainlink', sym: 'LINK', img: 'link.png' },
        { id: 'avalanche-2', sym: 'AVAX', img: 'avax.png' },
        { id: 'hyperliquid', sym: 'HYPE', img: 'hype.png' }
    ];

    function initTicker() {
        var el = $('#ticker');
        if (!el) return;
        load('prices:v2', function () {
            var ids = COINS.map(function (c) { return c.id; }).join(',');
            return getJSON('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=' + ids +
                '&price_change_percentage=24h').then(function (rows) {
                    var out = {};
                    rows.forEach(function (r) { out[r.id] = { p: r.current_price, c: r.price_change_percentage_24h }; });
                    return out;
                });
        }).then(function (r) {
            stamp('prices', r.t);
            el.innerHTML = COINS.filter(function (c) { return r.v[c.id] && r.v[c.id].p != null; }).map(function (c) {
                var d = r.v[c.id], chg = d.c;
                return '<div class="tk"><img class="tk-logo' + (c.light ? ' on-light' : '') + '" src="' + IMG + 'coins/' + c.img +
                    '" alt="" width="28" height="28" loading="lazy">' +
                    '<div class="tk-main"><div class="tk-top"><span class="tk-sym">' + c.sym + '</span>' +
                    (chg == null ? '' : '<span class="' + cls(chg) + '">' + pct(chg) + '</span>') +
                    '</div><div class="tk-px">' + price(d.p) + '</div></div></div>';
            }).join('') || '';
            if (!el.children.length) fail(el);
        }).catch(function () { fail(el); });
    }

    /* ---------- 2. Stablecoins (DefiLlama) ---------- */
    var ST_LOGOS = ['USDT', 'USDC', 'USDS', 'DAI', 'USDE', 'USD1', 'USDG', 'PYUSD', 'FDUSD', 'RLUSD',
        'EURC', 'EURCV', 'EURI', 'EURE', 'EURR', 'EURQ'];
    function stLogo(sym) {
        var k = String(sym).toUpperCase();
        if (ST_LOGOS.indexOf(k) > -1) return '<img class="st-logo" src="' + IMG + 'stable/' + k.toLowerCase() + '.png" alt="" width="28" height="28" loading="lazy">';
        return '<span class="st-logo st-fb" aria-hidden="true">' + esc(k.charAt(0)) + '</span>';
    }

    function procStable(chart, list) {
        var rows = chart.map(function (r) {
            var u = r.totalCirculatingUSD || {}, s = 0;
            Object.keys(u).forEach(function (k) { s += u[k] || 0; });
            return { t: +r.date * 1000, total: s, eur: u.peggedEUR || 0, usd: u.peggedUSD || 0 };
        }).filter(function (r) { return r.total > 0; });
        var last = rows[rows.length - 1], DAY = 864e5;
        var prev = null;
        for (var i = rows.length - 1; i >= 0; i--) { if (rows[i].t <= last.t - 30 * DAY) { prev = rows[i]; break; } }
        var pts = [];
        for (var j = rows.length - 1; j >= 0 && rows[j].t >= last.t - 365 * DAY; j -= 7) pts.unshift([rows[j].t, rows[j].total]);
        var lastChart = chart[chart.length - 1].totalCirculating || {};

        var assets = list.map(function (a) {
            var pt = a.pegType, c = (a.circulating || {})[pt], p = (a.circulatingPrevMonth || {})[pt];
            if (!c) return null;
            return {
                name: a.name, sym: a.symbol, peg: String(pt).replace('pegged', ''), cap: c,
                usd: pt === 'peggedUSD' ? c : (a.price ? c * a.price : null),
                chg: p ? (c / p - 1) * 100 : null
            };
        }).filter(Boolean);
        return {
            supply: last.total,
            change: prev ? (last.total / prev.total - 1) * 100 : null,
            change12: pts.length > 1 ? (last.total / pts[0][1] - 1) * 100 : null,
            eurPct: last.eur / last.total * 100,
            usdPct: last.usd / last.total * 100,
            pts: pts,
            top: assets.filter(function (a) { return a.usd; }).sort(function (a, b) { return b.usd - a.usd; }).slice(0, 5),
            eur: assets.filter(function (a) { return a.peg === 'EUR'; }).sort(function (a, b) { return b.cap - a.cap; }).slice(0, 5),
            eurTotal: lastChart.peggedEUR || 0
        };
    }

    // Eje Y legible: base sin exagerar la variación (queda ~25 % por debajo del mínimo) y referencias de mínimo y máximo
    function niceStep(range) {
        var raw = range / 4, mag = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / mag;
        return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
    }
    function chartSVG(host, pts) {
        var W = Math.max(host.clientWidth, 260), H = W < 460 ? 250 : 310;
        var pl = 46, pr = 14, pt = 18, pb = 28;
        var ys = pts.map(function (p) { return p[1]; });
        var min = Math.min.apply(null, ys), max = Math.max.apply(null, ys);
        var step = niceStep((max - min) * 4 || max * 0.2);
        var lo = Math.max(0, Math.floor((min - (max - min) * 1.2) / step) * step), hi = Math.ceil((max + (max - min) * 0.25) / step) * step;
        var t0 = pts[0][0], t1 = pts[pts.length - 1][0];
        var X = function (t) { return pl + (W - pl - pr) * (t - t0) / (t1 - t0); };
        var Y = function (v) { return pt + (H - pt - pb) * (1 - (v - lo) / (hi - lo)); };
        var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1); }).join('');
        var area = d + 'L' + X(t1).toFixed(1) + ' ' + (H - pb) + 'L' + X(t0).toFixed(1) + ' ' + (H - pb) + 'Z';
        var grid = '';
        for (var v = lo; v <= hi + 1; v += step) {
            var y = Y(v).toFixed(1);
            grid += '<line class="ch-grid" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y + '" y2="' + y + '"/>' +
                '<text class="ch-axis" x="' + (pl - 8) + '" y="' + (+y + 4) + '" text-anchor="end">' + bn(v, 0) + '</text>';
        }
        var iMin = ys.indexOf(min), iMax = ys.indexOf(max);
        function mark(i, label, above) {
            var x = X(pts[i][0]), y = Y(pts[i][1]);
            var anchor = x > W - 90 ? 'end' : (x < pl + 60 ? 'start' : 'middle');
            return '<circle class="ch-ref" cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" r="3.5"/>' +
                '<text class="ch-reft" x="' + x.toFixed(1) + '" y="' + (above ? y - 9 : y + 17).toFixed(1) + '" text-anchor="' + anchor + '">' + esc(label + ' ' + (EN ? '$' + bn(pts[i][1], 1) + 'B' : bn(pts[i][1], 1) + ' mil M$')) + '</text>';
        }
        var xl = '', n = W < 460 ? 3 : 5;
        for (var k = 0; k < n; k++) {
            var t = t0 + (t1 - t0) * k / (n - 1);
            var lbl = new Date(t).toLocaleDateString(LOC, { month: 'short', year: '2-digit' });
            xl += '<text class="ch-axis" x="' + X(t).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="' + (k === 0 ? 'start' : k === n - 1 ? 'end' : 'middle') + '">' + esc(lbl) + '</text>';
        }
        host.innerHTML = '<div class="chart-wrap"><svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(UI.stable.chart) + '">' +
            grid + xl + '<path class="ch-area" d="' + area + '"/><path class="ch-line" d="' + d + '"/>' +
            mark(iMax, UI.stable.max, true) + mark(iMin, UI.stable.min, false) +
            '<line class="ch-cursor" y1="' + pt + '" y2="' + (H - pb) + '" style="display:none"/>' +
            '<circle class="ch-dot" r="4.5" style="display:none"/>' +
            '<rect x="' + pl + '" y="0" width="' + (W - pl - pr) + '" height="' + H + '" fill="transparent"/></svg>' +
            '<div class="ch-tip" hidden></div></div>';
        var svg = $('svg', host), cur = $('.ch-cursor', svg), dot = $('.ch-dot', svg), tip = $('.ch-tip', host);
        function show(ev) {
            var b = svg.getBoundingClientRect(), x = ev.clientX - b.left;
            var best = 0, bd = 1e9;
            pts.forEach(function (p, i) { var dd = Math.abs(X(p[0]) - x); if (dd < bd) { bd = dd; best = i; } });
            var p = pts[best], px = X(p[0]), py = Y(p[1]);
            cur.setAttribute('x1', px); cur.setAttribute('x2', px); cur.style.display = '';
            dot.setAttribute('cx', px); dot.setAttribute('cy', py); dot.style.display = '';
            tip.hidden = false;
            tip.textContent = new Date(p[0]).toLocaleDateString(LOC, { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + money(p[1], '$');
            tip.style.left = Math.min(Math.max(px, 90), W - 90) + 'px';
        }
        function hide() { cur.style.display = 'none'; dot.style.display = 'none'; tip.hidden = true; }
        svg.addEventListener('pointermove', show);
        svg.addEventListener('pointerdown', show);
        svg.addEventListener('pointerleave', hide);
    }

    function initStable() {
        var chartEl = $('#stableChart'), topEl = $('#stableTop'), eurEl = $('#stableEur'), hlEl = $('#euroHl');
        return load('stable:v2', function () {
            return Promise.all([
                getJSON('https://stablecoins.llama.fi/stablecoincharts/all'),
                getJSON('https://stablecoins.llama.fi/stablecoins?includePrices=true')
            ]).then(function (r) { return procStable(r[0], r[1].peggedAssets); });
        }).then(function (r) {
            var s = r.v;
            stamp('stable', r.t);
            hk('stable', kpiMoney(s.supply, '$'));
            hk('euro', esc(plainPct(s.eurPct, 2)), UI.hk.euroSub.replace('{v}', eurM(s.eurTotal)));

            // Cuota del euro
            $('[data-eur-phrase]', hlEl).innerHTML = emph(UI.stable.euroHl.replace('{p}', plainPct(s.eurPct, 2)));
            $('[data-eur-bar]', hlEl).style.width = Math.max(s.eurPct, 0.5) + '%';
            $('[data-eur-legend]', hlEl).textContent = UI.stable.barEuro + ' ' + plainPct(s.eurPct, 2) + ' · ' + UI.stable.barUsd + ' ' + plainPct(s.usdPct, 2);
            $('[data-eur-total]', hlEl).textContent = UI.stable.euroTotalLbl + ': ' + eurM(s.eurTotal);

            // Gráfico: variaciones junto al título; se pinta al acercarse
            var chg = '';
            if (s.change12 != null) chg += '<span>' + esc(UI.stable.d12) + ' <b class="' + cls(s.change12) + '">' + esc(pct(s.change12)) + '</b></span>';
            if (s.change != null) chg += '<span>' + esc(UI.stable.d30) + ' <b class="' + cls(s.change) + '">' + esc(pct(s.change)) + '</b></span>';
            $('[data-chg]', chartEl).innerHTML = chg;
            var body = $('.chart-body', chartEl), drawn = false, rt;
            whenVisible(chartEl, function () {
                drawn = true; chartSVG(body, s.pts);
                window.addEventListener('resize', function () {
                    clearTimeout(rt);
                    rt = setTimeout(function () { if (drawn) chartSVG(body, s.pts); }, 150);
                });
            });

            // Tabla: unidad en la cabecera, cifras limpias (miles de millones con 1 decimal)
            $('[data-rows]', topEl).innerHTML = s.top.map(function (a) {
                var iss = ISS[String(a.sym).toUpperCase()];
                return '<div class="trow" role="row"><span role="cell" class="st-cell">' + stLogo(a.sym) + '<span><span class="nm">' + esc(a.name) +
                    (a.name.toLowerCase().indexOf(String(a.sym).toLowerCase()) > -1 ? '' : ' <span class="mono muted">' + esc(a.sym) + '</span>') + '</span>' +
                    (iss ? '<span class="is">' + esc(iss) + '</span>' : '') + '</span></span>' +
                    '<span role="cell" class="cur">' + esc(a.peg) + '</span>' +
                    '<span role="cell" class="num">' + esc(bn(a.usd, 1)) + '</span>' +
                    '<span role="cell" class="num ' + (a.chg == null ? '' : cls(a.chg)) + '">' + (a.chg == null ? '—' : esc(pct(a.chg))) + '</span></div>';
            }).join('');

            // Euro: importe con su unidad ("503,2 M€" / "€503.2M") y variación a 30 días con su etiqueta
            $('[data-eur-sum]', eurEl).textContent = UI.stable.euroTotalLbl + ': ' + eurM(s.eurTotal);
            $('[data-rows]', eurEl).innerHTML = s.eur.map(function (a) {
                var iss = ISS[String(a.sym).toUpperCase()];
                return '<div class="eur-item"><div class="nm-row">' + stLogo(a.sym) + '<span><span class="nm">' + esc(a.name) + '</span><span class="is">' + esc(iss || a.sym) + '</span></span></div>' +
                    '<div class="cap">' + esc(eurM(a.cap)) + (a.chg == null ? '' : '<span class="chg30"><i class="mono">' + esc(UI.stable.d30lbl) + '</i> <b class="' + cls(a.chg) + '">' + esc(pct(a.chg)) + '</b></span>') + '</div></div>';
            }).join('');
        }).catch(function () {
            hk('stable', '—'); hk('euro', '—');
            [chartEl, topEl, eurEl, hlEl].forEach(function (e) { fail(e); });
        });
    }

    /* ---------- Info (ⓘ) del comparador: tooltip táctil y accesible ---------- */
    function initInfo() {
        var open = null;
        function close() { if (open) { open.classList.remove('is-open'); open = null; } }
        document.addEventListener('click', function (e) {
            var b = e.target.closest('.info');
            if (!b) { close(); return; }
            e.preventDefault();
            if (open === b) { close(); return; }
            close(); b.classList.add('is-open'); open = b;
        });
        document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
    }

    /* ---------- Navegación: chips fijos con sección activa, enlaces de ancla ---------- */
    function initNav() {
        var chips = $$('.w3-jump a'), map = {};
        chips.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
        function setActive(id) {
            chips.forEach(function (a) {
                var on = a === map[id];
                a.classList.toggle('is-active', on);
                if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
                if (on && a.scrollIntoView && a.parentNode.scrollWidth > a.parentNode.clientWidth) {
                    var nav = a.parentNode;
                    nav.scrollTo({ left: a.offsetLeft - nav.clientWidth / 2 + a.clientWidth / 2, behavior: 'smooth' });
                }
            });
        }
        // La sección activa es la última cuya cabecera ya ha pasado bajo el header y la barra fija
        function pick() {
            var cur = null;
            Object.keys(map).forEach(function (id) {
                var s = document.getElementById(id);
                if (s && s.getBoundingClientRect().top <= 260) cur = id;
            });
            var ids = Object.keys(map);
            // al final de la página, la última sección no llega a subir hasta la barra
            if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 140) cur = ids[ids.length - 1];
            setActive(cur);
        }
        if ('IntersectionObserver' in window) {
            var io = new IntersectionObserver(pick, { rootMargin: '-250px 0px 0px 0px', threshold: [0, 0.02, 0.1, 0.5, 1] });
            Object.keys(map).forEach(function (id) { var s = document.getElementById(id); if (s) io.observe(s); });
        }
        var rafId;
        window.addEventListener('scroll', function () {
            if (rafId) return;
            rafId = requestAnimationFrame(function () { rafId = 0; pick(); });
        }, { passive: true });
        pick();

        $$('.anchor').forEach(function (b) {
            b.addEventListener('click', function () {
                var id = b.getAttribute('data-anchor'), url = location.origin + location.pathname + '#' + id;
                function done() {
                    var ok = $('.anchor-ok', b);
                    ok.textContent = UI.anchor.copied;
                    b.classList.add('is-ok');
                    setTimeout(function () { ok.textContent = ''; b.classList.remove('is-ok'); }, 1800);
                    try { history.replaceState(null, '', '#' + id); } catch (e) { }
                }
                if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(url).then(done, done);
                else {
                    var ta = document.createElement('textarea');
                    ta.value = url; ta.style.position = 'fixed'; ta.style.opacity = '0';
                    document.body.appendChild(ta); ta.select();
                    try { document.execCommand('copy'); } catch (e) { }
                    document.body.removeChild(ta); done();
                }
            });
        });
    }

    /* ---------- 4. Herramienta de custodia ---------- */
    var quiz = $('#quiz');

    var IC = {
        bank: 'M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18',
        fund: 'M12 3a9 9 0 1 0 9 9M12 3v9h9M15.5 3.7A9 9 0 0 1 20.3 8.5',
        wallet: 'M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11M16 14h2',
        exchange: 'M7 8h12l-3-3M17 16H5l3 3',
        briefcase: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
        users: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-3 2.7-5 6-5s6 2 6 5M16 5.5a3 3 0 0 1 0 5.5M18 14c2 .6 3 2.3 3 5',
        shield: 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6zM9 12l2 2 4-4',
        clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
        ban: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM5.7 5.7l12.6 12.6',
        key: 'M8 11a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM10.8 12.2L20 3M16 7l3 3M14 9l2 2',
        vault: 'M4 5h16v14H4zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM7 19v2M17 19v2',
        user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.6-3.6 3.6-6 7.5-6s6.9 2.4 7.5 6',
        coins: 'M12 4c4.4 0 8 1.3 8 3s-3.6 3-8 3-8-1.3-8-3 3.6-3 8-3zM4 7v5c0 1.7 3.6 3 8 3s8-1.3 8-3V7M4 12v5c0 1.7 3.6 3 8 3s8-1.3 8-3v-5',
        dollar: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM14.6 9.2c-.5-.9-1.5-1.4-2.6-1.4-1.5 0-2.6.8-2.6 2s1 1.6 2.6 2 2.6.8 2.6 2-1.1 2-2.6 2c-1.2 0-2.2-.5-2.7-1.4M12 6.5v1.3M12 16.2v1.3',
        file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6',
        lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 15v2',
        candles: 'M7 4v16M5 8h4v7H5zM17 3v17M15 6h4v8h-4z',
        layers: 'M12 3l9 5-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5',
        link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
        send: 'M21 3L3 10.5l7 3 3 7zM10 13.5L21 3',
        server: 'M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01',
        code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16',
        spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 17l.8 2.2L22 20l-2.2.8L19 23l-.8-2.2L16 20l2.2-.8z',
        bars1: 'M12 20v-6',
        bars2: 'M9 20v-6M15 20V9',
        bars3: 'M6 20v-5M12 20v-9M18 20V4',
        zap: 'M13 3L5 13h6l-1 8 8-10h-6z',
        sliders: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M8 14v6',
        coin: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9 12h6',
        target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 11.6v.8',
        scale: 'M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z',
        check: 'M5 12.5l4.5 4.5L19 7.5',
        cloud: 'M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9.5a4.25 4.25 0 0 1-.5 8.5z'
    };
    function icon(name, cls) {
        return '<svg class="' + (cls || 'qz-i') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + (IC[name] || IC.spark) + '"/></svg>';
    }
    function plain(s) { return String(s).replace(/\*/g, ''); }

    function initQuiz() {
        if (!quiz || !QUIZ) return;
        var Q = QUIZ.questions, QU = QUIZ.ui, N = Q.length;
        var st = { i: -1, ans: {}, result: null, lock: false };
        var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };

        quiz.innerHTML =
            '<div class="qz-shell">' +
            '<div class="qz-strip mono" role="status" aria-label="' + esc(QU.cfgAria) + '"><span class="qz-strip-name"><i class="live" aria-hidden="true"></i>' + esc(QU.cfgName) + '</span>' +
            '<ul class="qz-chips" id="qzChips"></ul></div>' +
            '<div class="card qz-main" id="qzMain"></div></div>';

        var main = $('#qzMain', quiz), chips = $('#qzChips', quiz);

        /* ---- Tira custody.config: respuestas como chips de una línea ---- */
        function optOf(q, id) { return q.options.filter(function (o) { return o.id === id; })[0]; }
        function syncSide() {
            var html = '';
            Q.forEach(function (q, idx) {
                var ids = st.ans[q.id] || [];
                if (!ids.length) return;
                html += '<li class="is-done' + (st.i === idx ? ' is-current' : '') + '"><span class="k">' + esc(q.cfg) + '</span><span class="v">' +
                    esc(ids.map(function (id) { return optOf(q, id).short; }).join(', ')) + '</span></li>';
            });
            chips.innerHTML = html || '<li class="is-empty">' + esc(QU.cfgEmpty) + '</li>';
            if (st.result) chips.insertAdjacentHTML('beforeend', '<li class="qz-ok">✓ ' + esc(QU.cfgDone) + '</li>');
            // En móvil la tira se desplaza en horizontal: se deja a la vista lo último respondido
            chips.scrollLeft = chips.scrollWidth;
        }

        function paint(html, focusSel) {
            main.innerHTML = '<div class="qz-view is-in">' + html + '</div>';
            var f = focusSel && $(focusSel, main);
            if (f) { try { f.focus({ preventScroll: true }); } catch (e) { f.focus(); } }
            syncSide();
        }

        /* ---- Pantalla inicial ---- */
        function viewStart() {
            st.i = -1;
            paint('<p class="qz-tool mono">' + esc(QU.tool) + '</p>' +
                '<h3 class="qz-start-text disp" id="qzStart" tabindex="-1">' + esc(QU.startText) + '</h3>' +
                '<p class="qz-gets mono">' + esc(QU.startGets) + '</p>' +
                '<div class="qz-mini">' + QU.startCards.map(function (c, k) {
                    return '<div class="qz-mini-c"><span class="qz-ico">' + icon(c.icon) + '</span><span><i class="mono">0' + (k + 1) + '</i>' + esc(c.title) + '</span></div>';
                }).join('') + '</div>' +
                '<div class="qz-start-cta"><button type="button" class="btn btn-primary" data-act="start">' + esc(QU.startBtn) + '</button>' +
                '<p class="mono qz-priv">' + esc(QU.privacy) + '</p></div>');
        }

        /* ---- Preguntas ---- */
        function viewQuestion() {
            var q = Q[st.i], multi = q.type === 'multi', sel = st.ans[q.id] || [], n = q.options.length;
            var segs = Q.map(function (_, k) { return '<i class="' + (k < st.i ? 'is-done' : (k === st.i ? 'is-now' : '')) + '"></i>'; }).join('');
            paint('<div class="qz-top"><button type="button" class="qz-back" data-act="back"' + (st.i === 0 ? ' hidden' : '') + '>' + esc(QU.backLink) + '</button>' +
                '<div class="qz-prog"><span class="qz-segs" role="progressbar" aria-valuemin="1" aria-valuemax="' + N + '" aria-valuenow="' + (st.i + 1) + '">' + segs + '</span>' +
                '<span class="mono qz-count">' + pad2(st.i + 1) + ' / ' + pad2(N) + '</span></div></div>' +
                '<h3 class="qz-title disp" id="qTitle" tabindex="-1">' + esc(q.title) + '</h3>' +
                '<div class="qz-why"><button type="button" class="qz-why-btn" aria-expanded="false" aria-controls="qWhy" data-act="why">' + esc(QU.whyBtn) + ' <span aria-hidden="true">ⓘ</span></button>' +
                '<p id="qWhy" hidden>' + esc(q.why) + '</p></div>' +
                (multi ? '<p class="qz-multi mono">' + esc(QU.multiHint) + '</p>' : '') +
                '<div class="qz-opts n' + n + '" role="' + (multi ? 'group' : 'radiogroup') + '" aria-labelledby="qTitle">' +
                q.options.map(function (o, k) {
                    var on = sel.indexOf(o.id) > -1;
                    return '<button type="button" class="qz-opt' + (on ? ' is-on' : '') + '" role="' + (multi ? 'checkbox' : 'radio') + '" aria-checked="' + on + '" data-id="' + o.id + '">' +
                        '<span class="qz-ico">' + icon(o.icon) + '</span><span class="qz-txt"><b>' + esc(o.label) + '</b><small>' + esc(o.desc) + '</small></span>' +
                        '<span class="qz-k mono" aria-hidden="true">' + (k + 1) + '</span><span class="qz-check" aria-hidden="true">' + icon('check', 'qz-ci') + '</span></button>';
                }).join('') + '</div>' +
                (multi ? '<div class="qz-foot"><button type="button" class="btn btn-primary" data-act="cont"' + (sel.length ? '' : ' disabled') + '>' + esc(st.i === N - 1 ? QU.result : QU.cont) + '</button></div>' : ''),
                '#qTitle');
        }

        function advance() {
            if (st.i === N - 1) viewResult(); else { st.i++; viewQuestion(); }
        }

        function choose(id) {
            var q = Q[st.i], multi = q.type === 'multi', cur = st.ans[q.id] || [];
            if (multi) {
                st.ans[q.id] = cur.indexOf(id) > -1 ? cur.filter(function (x) { return x !== id; }) : cur.concat(id);
            } else {
                if (st.lock) return;
                st.ans[q.id] = [id];
            }
            $$('.qz-opt', main).forEach(function (b) {
                var on = st.ans[q.id].indexOf(b.getAttribute('data-id')) > -1;
                b.classList.toggle('is-on', on); b.setAttribute('aria-checked', on);
            });
            syncSide();
            if (multi) {
                var c = $('[data-act="cont"]', main);
                if (c) c.disabled = !st.ans[q.id].length;
            } else {
                st.lock = true;
                setTimeout(function () { st.lock = false; advance(); }, reduce ? 120 : 300);
            }
        }

        /* ---- Resultado ---- */
        function compute() {
            var tot = { self: 0, delegated: 0, noncustodial: 0 }, flags = {}, timeAdd = 0, contrib = [];
            Q.forEach(function (q) {
                (st.ans[q.id] || []).forEach(function (id) {
                    var o = optOf(q, id);
                    Object.keys(o.score || {}).forEach(function (k) { tot[k] += o.score[k]; });
                    if (o.flag) flags[o.flag] = 1;
                    timeAdd += o.timeAdd || 0;
                    contrib.push({ q: q, o: o, s: o.score || {} });
                });
            });
            var order = Object.keys(tot).sort(function (a, b) { return tot[b] - tot[a]; });
            var model = tot[order[0]] - tot[order[1]] <= QUIZ.hybridMargin ? 'hybrid' : order[0], forced = false;
            (QUIZ.overrides || []).forEach(function (o) {
                if ((st.ans[o.question] || []).indexOf(o.option) > -1) { model = o.model; forced = true; }
            });
            var one = function (id) { return (st.ans[id] || [])[0]; };
            var licence = one('licence'), ent = one('entity'), vol = one('volume'), ops = one('ops'), dep = one('deployment');
            var ownsService = model === 'self' || model === 'hybrid';
            var t = QUIZ.models[model].timeBase + timeAdd + (ownsService && licence === 'none' ? 1 : 0);
            var tl = t < QUIZ.timeThresholds.weeks ? 'weeks' : (t < QUIZ.timeThresholds.months ? 'months' : 'long');
            var notes = [];
            if (ownsService && licence === 'none') notes.push(QUIZ.regulatoryNotes.unlicensed);
            if (ownsService && licence === 'applying') notes.push(QUIZ.regulatoryNotes.applying);
            var order2 = ['custody', 'trading', 'staking', 'collateral', 'security_tokens', 'tokenized_deposits', 'payments'];

            // Por qué: las respuestas que más empujan al modelo ganador
            var reasons = [], reasonText = '';
            if (forced) reasonText = QU.overrideWhy;
            else if (model === 'hybrid') reasonText = QU.hybridWhy.replace('{a}', tot.self).replace('{b}', tot.delegated);
            else reasons = contrib.filter(function (c) { return (c.s[model] || 0) > 0; })
                .sort(function (a, b) { return b.s[model] - a.s[model]; }).slice(0, 4)
                .map(function (c) { return { k: c.q.cfg.charAt(0).toUpperCase() + c.q.cfg.slice(1), v: c.o.label, p: c.s[model] }; });

            // Despliegue: el elegido o uno propuesto según el modelo y el perfil
            var depChosen = !!dep && dep !== 'unsure', depId = depChosen ? dep : QUIZ.deploymentDefaults[model];
            if (!depChosen && ownsService && ent === 'bank' && vol === 'high') depId = 'onprem';
            var DN = QUIZ.deploymentNotes, depNotes = [];
            if (model === 'delegated' && depId === 'onprem') depNotes.push(DN.delegated_onprem);
            if (model === 'noncustodial' && depId === 'onprem') depNotes.push(DN.noncustodial_onprem);
            if (model === 'self' && depId === 'saas') depNotes.push(DN.self_saas);
            if (ownsService && ops === 'none') depNotes.push(DN.ops_none_self);
            if (ownsService && ent === 'bank' && vol === 'high' && !depChosen) depNotes.push(DN.bank_high);

            var W = QUIZ.wallets, RC = QUIZ.raci;
            return {
                model: model, m: QUIZ.models[model], timeline: QUIZ.timelines[tl], notes: notes, tot: tot,
                reasons: reasons, reasonText: reasonText,
                dep: QUIZ.deployments[depId], depChosen: depChosen, depNotes: depNotes,
                entityNote: ent && QUIZ.entityNotes ? QUIZ.entityNotes[ent] : '',
                walletUses: ['custody', 'trading', 'staking', 'collateral', 'payments'].filter(function (k) { return flags[k] && W.byUse[k]; }).map(function (k) { return W.byUse[k]; }),
                raci: RC.rows.map(function (row) { var w = RC.models[model][row.id]; return { label: row.label, k: w, who: RC.who[w] }; }),
                roadmap: QUIZ.roadmap[model],
                refs: QUIZ.refs.filter(function (x) { return !x.flag || flags[x.flag]; }),
                profile: Q.map(function (q) { return { k: q.cfg, v: (st.ans[q.id] || []).map(function (id) { return optOf(q, id).label; }).join(', ') }; }),
                watch: order2.filter(function (k) { return flags[k] && QUIZ.watchouts[k]; }).map(function (k) { return QUIZ.watchouts[k]; })
            };
        }

        function list(items) {
            return '<ul>' + items.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
        }
        function secTitle(t) { return '<h4 class="res-h">' + esc(t) + '</h4>'; }

        function viewResult() {
            var r = st.result = compute(), m = r.m, MS = QU.modelShort;
            st.i = N;
            var max = Math.max(r.tot.self, r.tot.delegated, r.tot.noncustodial, 1);
            var bars = ['self', 'delegated', 'noncustodial'].map(function (k) {
                var on = r.model === k || (r.model === 'hybrid' && k !== 'noncustodial');
                return '<li class="' + (on ? 'is-on' : '') + '"><span>' + esc(MS[k]) + '</span><i><b style="width:' + Math.round(r.tot[k] / max * 100) + '%"></b></i><em class="mono">' + r.tot[k] + '</em></li>';
            }).join('');
            var why = r.reasonText ? '<p>' + esc(r.reasonText) + '</p>' :
                '<ul class="res-why">' + r.reasons.map(function (x) { return '<li><b class="mono">+' + x.p + '</b><span>' + esc(x.k) + ': ' + esc(x.v) + '</span></li>'; }).join('') + '</ul>';
            paint('<p class="qz-tool mono">' + esc(QU.resKicker) + '</p>' +
                '<h3 class="res-name disp" id="resName" tabindex="-1">' + emph(m.title) + '</h3><p class="res-sum">' + esc(m.summary) + '</p>' +
                '<div class="res3">' +
                '<div class="res-box"><h4>' + esc(QU.keys) + '</h4><p class="big">' + esc(m.tech.name) + '</p><p>' + esc(m.tech.why) + '</p></div>' +
                '<div class="res-box"><h4>' + esc(QU.deployment) + '</h4><p class="big">' + esc(r.dep.short) + '</p><p>' + esc(r.depChosen ? QU.depChosen : QU.depSuggested) + '</p></div>' +
                '<div class="res-box"><h4>' + esc(QU.timeline) + '</h4><p class="big">' + esc(r.timeline) + '</p></div></div>' +

                '<div class="res-box wide res-whybox"><h4>' + esc(QU.why_model) + '</h4><div class="res-why-grid"><ul class="res-bars" aria-label="' + esc(QU.scores) + '">' + bars + '</ul>' + why + '</div></div>' +

                secTitle(QU.deployment) +
                '<div class="res-box wide"><p class="big">' + esc(r.dep.name) + '</p><p>' + esc(r.dep.summary) + '</p>' +
                '<div class="res-pcs in"><div class="res-pc pros">' + list(r.dep.pros) + '</div><div class="res-pc cons">' + list(r.dep.cons) + '</div></div>' +
                r.depNotes.map(function (n) { return '<p class="res-note">' + esc(n) + '</p>'; }).join('') + '</div>' +

                secTitle(QU.wallets) +
                '<p class="res-lede">' + esc(QUIZ.wallets.intro) + '</p><div class="res-tiers">' + QUIZ.wallets.tiers.map(function (tr) {
                    return '<div class="res-box tier-' + tr.id + '"><h4>' + esc(tr.name) + '</h4><p>' + esc(tr.text) + '</p></div>';
                }).join('') + '</div>' + (r.walletUses.length ? '<ul class="res-uses">' + r.walletUses.map(function (u) { return '<li>' + esc(u) + '</li>'; }).join('') + '</ul>' : '') +

                secTitle(QU.raci) +
                '<div class="res-raci" role="table">' + r.raci.map(function (x) {
                    return '<div role="row"><span role="cell">' + esc(x.label) + '</span><span role="cell" class="who who-' + x.k + '">' + esc(x.who) + '</span></div>';
                }).join('') + '</div><p class="res-small">' + esc(QU.raciNote) + '</p>' +

                secTitle(QU.regulatory) +
                '<div class="res-box wide"><p>' + esc(m.regulatory) + '</p>' + (r.entityNote ? '<p>' + esc(r.entityNote) + '</p>' : '') +
                r.notes.map(function (n) { return '<p>' + esc(n) + '</p>'; }).join('') + '</div>' +

                (r.watch.length ? '<div class="res-box wide"><h4>' + esc(QU.watch) + '</h4><ul class="res-watch">' + r.watch.map(function (w) {
                    return '<li>' + icon('check', 'qz-ci') + '<span><b>' + esc(w.title) + '</b>' + esc(w.text) + '</span></li>';
                }).join('') + '</ul></div>' : '') +

                secTitle(QU.roadmap) +
                '<ol class="res-road">' + r.roadmap.map(function (p) { return '<li><b>' + esc(p.name) + '</b><span>' + esc(p.text) + '</span></li>'; }).join('') + '</ol>' +

                '<details class="res-det"><summary>' + esc(QU.checklist) + '</summary>' + list(QUIZ.checklist) + '</details>' +
                '<details class="res-det"><summary>' + esc(QU.refs) + '</summary><ul>' + r.refs.map(function (x) { return '<li><b>' + esc(x.name) + '.</b> ' + esc(x.text) + '</li>'; }).join('') + '</ul></details>' +

                '<div class="res-pcs"><div class="res-box res-pc pros"><h4>' + esc(QU.pros) + '</h4>' + list(m.pros) + '</div>' +
                '<div class="res-box res-pc cons"><h4>' + esc(QU.cons) + '</h4>' + list(m.cons) + '</div></div>' +
                '<div class="res-actions"><a class="btn btn-primary" href="' + esc(quiz.getAttribute('data-contact') || '#') + '">' + esc(QU.talkBtn) + '</a>' +
                '<button type="button" class="btn btn-ghost" data-act="pdf">' + esc(QU.download) + '</button>' +
                '<button type="button" class="btn btn-ghost" data-act="restart">' + esc(QU.restart) + '</button></div>' +
                '<p class="res-disc mono">' + esc(QU.disclaimer) + '</p>', '#resName');
        }

        /* ---- Eventos ---- */
        quiz.addEventListener('click', function (e) {
            var o = e.target.closest('.qz-opt');
            if (o) { choose(o.getAttribute('data-id')); return; }
            var b = e.target.closest('[data-act]');
            if (!b) return;
            var act = b.getAttribute('data-act');
            if (act === 'start') { st.i = 0; viewQuestion(); }
            else if (act === 'back') goBack();
            else if (act === 'cont') { if ((st.ans[Q[st.i].id] || []).length) advance(); }
            else if (act === 'why') {
                var p = $('#qWhy', main), open = p.hidden;
                p.hidden = !open; b.setAttribute('aria-expanded', open);
            }
            else if (act === 'restart') { st = { i: -1, ans: {}, result: null, lock: false }; viewStart(); }
            else if (act === 'pdf') makePdf(b);
        });
        function goBack() {
            if (st.i > 0 && st.i < N) { st.i--; viewQuestion(); }
        }

        function inView() {
            var r = quiz.getBoundingClientRect();
            return r.top < window.innerHeight * 0.75 && r.bottom > window.innerHeight * 0.25;
        }
        document.addEventListener('keydown', function (e) {
            if (e.ctrlKey || e.metaKey || e.altKey || st.i < 0 || st.i >= N || !inView()) return;
            var tg = e.target, tag = tg && tg.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (tg && tg.isContentEditable)) return;
            var q = Q[st.i];
            if (/^[1-9]$/.test(e.key)) {
                var o = q.options[+e.key - 1];
                if (o) { e.preventDefault(); choose(o.id); }
            } else if (e.key === 'Enter' && q.type === 'multi' && tag !== 'BUTTON' && tag !== 'A' && (st.ans[q.id] || []).length) {
                e.preventDefault(); advance();
            } else if (e.key === 'ArrowLeft' && st.i > 0) {
                e.preventDefault(); goBack();
            }
        });

        viewStart();

        /* ---- PDF generado en el navegador (jsPDF, servido desde /static) ---- */
        function loadPdfLib() {
            if (window.jspdf) return Promise.resolve();
            return new Promise(function (ok, ko) {
                var s = document.createElement('script');
                s.src = quiz.getAttribute('data-jspdf');
                s.onload = ok; s.onerror = ko;
                document.head.appendChild(s);
            });
        }
        // Las fuentes estándar del PDF solo cubren Latin-1: se sustituyen los símbolos que no caben
        function pdfText(s) {
            return String(s).replace(/…/g, '...').replace(/[−–—]/g, '-').replace(/→/g, '->')
                .replace(/≈/g, '~').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/ /g, ' ');
        }

        function makePdf(btn) {
            var label = btn.textContent;
            btn.disabled = true; btn.textContent = QU.downloading;
            loadPdfLib().then(function () {
                var r = st.result, m = r.m, jsPDF = window.jspdf.jsPDF;
                var doc = new jsPDF({ unit: 'pt', format: 'a4' });
                var W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
                var ML = 50, MW = W - ML * 2, TOP = 56, BOTTOM = H - 64, y = TOP, secN = 0;
                var C = {
                    ink: [11, 18, 32], body: [58, 66, 84], muted: [104, 112, 130], line: [221, 226, 233], soft: [245, 247, 250],
                    accent: [61, 73, 201], accentSoft: [236, 238, 255], navy: [10, 14, 23], lilac: [154, 165, 255], white: [255, 255, 255],
                    good: [31, 122, 85], goodSoft: [227, 245, 236], bad: [176, 72, 40], badSoft: [251, 236, 230], amberSoft: [253, 244, 225]
                };

                /* -- utilidades de maquetación (y = borde superior de lo que se dibuja) -- */
                function font(size, style, color) {
                    doc.setFont('helvetica', style || 'normal'); doc.setFontSize(size); doc.setTextColor.apply(doc, color || C.body);
                }
                function lines(text, w, size, style) { font(size, style); return doc.splitTextToSize(pdfText(text), w); }
                function lh(size) { return size * 1.38; }
                function blockH(text, w, size, style) { return lines(text, w, size, style).length * lh(size); }
                function draw(text, x, yy, w, size, style, color) {
                    var ls = lines(text, w, size, style); font(size, style, color);
                    ls.forEach(function (ln, i) { doc.text(ln, x, yy + i * lh(size), { baseline: 'top' }); });
                    return ls.length * lh(size);
                }
                function fill(c) { doc.setFillColor.apply(doc, c); }
                function stroke(c) { doc.setDrawColor.apply(doc, c); }
                function box(x, yy, w, h, bg, border, rad) {
                    if (bg) fill(bg); if (border) { stroke(border); doc.setLineWidth(0.8); }
                    doc.roundedRect(x, yy, w, h, rad == null ? 8 : rad, rad == null ? 8 : rad, bg && border ? 'FD' : (bg ? 'F' : 'S'));
                }
                function newPage() { doc.addPage(); y = TOP; }
                function need(h) { if (y + h > BOTTOM) newPage(); }
                function para(text, size, style, color, gap) { var h = blockH(text, MW, size || 10.5, style); need(h); y += draw(text, ML, y, MW, size || 10.5, style, color); y += gap == null ? 8 : gap; }
                function section(title, minNext) {
                    secN++; need(56 + (minNext || 60)); y += 14;
                    fill(C.accent); doc.circle(ML + 9, y + 9, 9, 'F');
                    font(9, 'bold', C.white); doc.text(String(secN), ML + 9, y + 9, { align: 'center', baseline: 'middle' });
                    draw(title, ML + 26, y + 1, MW - 26, 14.5, 'bold', C.ink);
                    y += 26; stroke(C.line); doc.setLineWidth(0.8); doc.line(ML, y, ML + MW, y); y += 12;
                }
                function smallLabel(t, x, yy, color) { font(7.5, 'bold', color || C.muted); doc.text(pdfText(t).toUpperCase(), x, yy, { baseline: 'top', charSpace: 0.6 }); }
                // Lista con viñeta; devuelve la altura (dry = solo medir)
                function bulletList(items, x, yy, w, mark, color, dry) {
                    var h = 0;
                    items.forEach(function (it) {
                        var bh = blockH(it, w - 14, 9.5);
                        if (!dry) { font(9.5, 'bold', color || C.accent); doc.text(mark, x, yy + h, { baseline: 'top' }); draw(it, x + 14, yy + h, w - 14, 9.5, 'normal', C.body); }
                        h += bh + 5;
                    });
                    return h;
                }
                // Dos columnas con caja: devuelve nada, avanza y
                function twoCols(a, b) {
                    var gap = 14, cw = (MW - gap) / 2, pad = 14;
                    var ha = 30 + bulletList(a.items, 0, 0, cw - pad * 2, a.mark, a.color, true);
                    var hb = 30 + bulletList(b.items, 0, 0, cw - pad * 2, b.mark, b.color, true);
                    var h = Math.max(ha, hb) + 6; need(h);
                    [a, b].forEach(function (c, i) {
                        var x = ML + i * (cw + gap);
                        box(x, y, cw, h, c.bg, null, 8);
                        smallLabel(c.title, x + pad, y + 12, c.color);
                        bulletList(c.items, x + pad, y + 28, cw - pad * 2, c.mark, c.color);
                    });
                    y += h + 12;
                }

                var dateStr = new Date().toLocaleDateString(LOC, { day: 'numeric', month: 'long', year: 'numeric' });

                /* ---------- Portada ---------- */
                fill(C.navy); doc.rect(0, 0, W, 168, 'F');
                fill(C.accent); doc.rect(0, 168, W, 3, 'F');
                smallLabel(QU.pdfKicker, ML, 44, C.lilac);
                draw(QU.pdfTitle, ML, 62, MW, 22, 'bold', C.white);
                font(9.5, 'normal', [185, 194, 211]);
                doc.text(pdfText(QU.pdfDate.replace('{d}', dateStr)), ML, 128, { baseline: 'top' });
                doc.text('alexgilabert.xyz', W - ML, 128, { baseline: 'top', align: 'right' });
                y = 196;

                // Recomendación
                var pad = 20, recoH = 26 + blockH(m.name, MW - pad * 2, 19, 'bold') + 8 + blockH(m.summary, MW - pad * 2, 11) + 18;
                box(ML, y, MW, recoH, C.accentSoft, null, 10);
                fill(C.accent); doc.rect(ML, y + 14, 3, recoH - 28, 'F');
                smallLabel(QU.pdfReco, ML + pad, y + 16, C.accent);
                var yy = y + 30;
                yy += draw(m.name, ML + pad, yy, MW - pad * 2, 19, 'bold', C.ink) + 6;
                draw(m.summary, ML + pad, yy, MW - pad * 2, 11, 'normal', C.body);
                y += recoH + 14;

                // Tres cifras clave
                var kp = [[QU.keys, m.tech.name], [QU.deployment, r.dep.name], [QU.timeline, r.timeline]];
                var kw = (MW - 20) / 3, kh = 0;
                var labH = 0;
                kp.forEach(function (k) { labH = Math.max(labH, blockH(k[0].toUpperCase(), kw - 24, 7.5, 'bold')); });
                kp.forEach(function (k) { kh = Math.max(kh, labH + 20 + blockH(k[1], kw - 24, 10.5, 'bold')); });
                kp.forEach(function (k, i) {
                    var x = ML + i * (kw + 10);
                    box(x, y, kw, kh + 10, C.white, C.line, 8);
                    draw(k[0].toUpperCase(), x + 12, y + 12, kw - 24, 7.5, 'bold', C.muted);
                    draw(k[1], x + 12, y + labH + 18, kw - 24, 10.5, 'bold', C.ink);
                });
                y += kh + 26;

                // Por qué este modelo: barras y razones
                smallLabel(QU.why_model, ML, y); y += 16;
                var max = Math.max(r.tot.self, r.tot.delegated, r.tot.noncustodial, 1), bw = 150;
                ['self', 'delegated', 'noncustodial'].forEach(function (k) {
                    var on = r.model === k || (r.model === 'hybrid' && k !== 'noncustodial');
                    font(9.5, on ? 'bold' : 'normal', on ? C.ink : C.muted); doc.text(pdfText(QU.modelShort[k]), ML, y, { baseline: 'top' });
                    fill(C.soft); doc.roundedRect(ML + 92, y + 1, bw, 9, 4.5, 4.5, 'F');
                    var fw = Math.max(r.tot[k] / max * bw, 4); fill(on ? C.accent : [190, 197, 210]); doc.roundedRect(ML + 92, y + 1, fw, 9, 4.5, 4.5, 'F');
                    font(9, 'bold', on ? C.ink : C.muted); doc.text(String(r.tot[k]), ML + 92 + bw + 8, y, { baseline: 'top' });
                    y += 17;
                });
                var rx = ML + 290, rw = MW - 290, ry = y - 51;
                if (r.reasonText) draw(r.reasonText, rx, ry, rw, 9.5, 'normal', C.body);
                else r.reasons.forEach(function (x) {
                    font(9, 'bold', C.good); doc.text('+' + x.p, rx, ry, { baseline: 'top' });
                    ry += draw(x.k + ': ' + x.v, rx + 22, ry, rw - 22, 9.5, 'normal', C.body) + 4;
                });
                y = Math.max(y, ry) + 18;

                // Perfil
                smallLabel(QU.profile, ML, y); y += 14;
                var pw = (MW - 16) / 2;
                for (var i = 0; i < r.profile.length; i += 2) {
                    var row = r.profile.slice(i, i + 2), rh = 0;
                    row.forEach(function (p) { rh = Math.max(rh, 13 + blockH(p.v, pw - 12, 9.5, 'bold')); });
                    need(rh + 6);
                    row.forEach(function (p, j) {
                        var x = ML + j * (pw + 16);
                        stroke(C.line); doc.setLineWidth(0.6); doc.line(x, y, x + pw, y);
                        font(8, 'normal', C.muted); doc.text(pdfText(p.k), x, y + 5, { baseline: 'top' });
                        draw(p.v, x, y + 16, pw - 12, 9.5, 'bold', C.ink);
                    });
                    y += rh + 10;
                }

                /* ---------- Secciones ---------- */
                newPage();
                section(QU.deployment);
                para(r.dep.name, 13, 'bold', C.ink, 2);
                para(r.depChosen ? QU.depChosen : QU.depSuggested, 9, 'normal', C.muted, 6);
                para(r.dep.summary, 10.5);
                twoCols({ title: QU.pros, items: r.dep.pros, mark: '+', color: C.good, bg: C.goodSoft },
                    { title: QU.cons, items: r.dep.cons, mark: '-', color: C.bad, bg: C.badSoft });
                r.depNotes.forEach(function (n) {
                    var h = blockH(n, MW - 28, 9.5) + 18; need(h);
                    box(ML, y, MW, h, C.amberSoft, null, 8); draw(n, ML + 14, y + 9, MW - 28, 9.5, 'normal', C.body); y += h + 8;
                });

                section(QU.keys);
                para(m.tech.name, 12, 'bold', C.ink, 4);
                para(m.tech.why, 10.5);

                section(QU.wallets, 120);
                para(QUIZ.wallets.intro, 10.5, 'normal', null, 10);
                var tw = (MW - 20) / 3, th = 0, tcol = [[47, 99, 179], [196, 138, 31], [196, 84, 60]];
                QUIZ.wallets.tiers.forEach(function (t) { th = Math.max(th, 34 + blockH(t.text, tw - 24, 9.5)); });
                need(th);
                QUIZ.wallets.tiers.forEach(function (t, i) {
                    var x = ML + i * (tw + 10);
                    box(x, y, tw, th, C.soft, null, 8);
                    fill(tcol[i]); doc.rect(x, y, tw, 3, 'F');
                    draw(t.name, x + 12, y + 12, tw - 24, 11, 'bold', C.ink);
                    draw(t.text, x + 12, y + 30, tw - 24, 9.5, 'normal', C.body);
                });
                y += th + 12;
                if (r.walletUses.length) { var uh = bulletList(r.walletUses, ML, 0, MW, '>', C.accent, true); need(uh); y += bulletList(r.walletUses, ML, y, MW, '>', C.accent) + 4; }

                section(QU.raci, 140);
                var c1 = MW * 0.62, rowH = 24;
                need(rowH * (r.raci.length + 1));
                fill(C.navy); doc.roundedRect(ML, y, MW, rowH, 6, 6, 'F'); doc.rect(ML, y + rowH - 6, MW, 6, 'F');
                font(8.5, 'bold', C.white);
                doc.text(pdfText(QU.raci), ML + 12, y + rowH / 2, { baseline: 'middle' });
                doc.text(pdfText(QU.raciCol), ML + c1 + 12, y + rowH / 2, { baseline: 'middle' });
                y += rowH;
                var WHO = { you: [C.accentSoft, C.accent], provider: [C.goodSoft, C.good], shared: [C.amberSoft, [150, 100, 10]], client: [C.badSoft, C.bad] };
                r.raci.forEach(function (x, i) {
                    if (i % 2) { fill(C.soft); doc.rect(ML, y, MW, rowH, 'F'); }
                    font(9.5, 'normal', C.ink); doc.text(pdfText(x.label), ML + 12, y + rowH / 2, { baseline: 'middle' });
                    var tw2 = doc.getTextWidth(pdfText(x.who)) + 18, c = WHO[x.k] || WHO.you;
                    font(8.5, 'bold', c[1]); tw2 = doc.getTextWidth(pdfText(x.who)) + 18;
                    fill(c[0]); doc.roundedRect(ML + c1 + 10, y + 5, tw2, rowH - 10, 7, 7, 'F');
                    doc.text(pdfText(x.who), ML + c1 + 19, y + rowH / 2, { baseline: 'middle' });
                    y += rowH;
                });
                stroke(C.line); doc.setLineWidth(0.6); doc.line(ML, y, ML + MW, y); y += 8;
                para(QU.raciNote, 8.5, 'normal', C.muted, 4);

                section(QU.regulatory);
                para(m.regulatory, 10.5);
                if (r.entityNote) para(r.entityNote, 10.5);
                r.notes.forEach(function (n) { para(n, 10.5); });
                y += 4; smallLabel(QU.refs, ML, y); y += 14;
                r.refs.forEach(function (x) {
                    var h = blockH(x.name, MW, 9.5, 'bold') + blockH(x.text, MW, 9.5) + 6; need(h);
                    y += draw(x.name, ML, y, MW, 9.5, 'bold', C.ink); y += draw(x.text, ML, y, MW, 9.5, 'normal', C.body) + 6;
                });

                if (r.watch.length) {
                    section(QU.watch);
                    r.watch.forEach(function (w) {
                        var h = blockH(w.title, MW - 30, 10.5, 'bold') + blockH(w.text, MW - 30, 9.5) + 20; need(h);
                        box(ML, y, MW, h, C.soft, null, 8); fill(C.accent); doc.rect(ML, y + 10, 3, h - 20, 'F');
                        var hh = draw(w.title, ML + 16, y + 9, MW - 30, 10.5, 'bold', C.ink);
                        draw(w.text, ML + 16, y + 11 + hh, MW - 30, 9.5, 'normal', C.body);
                        y += h + 8;
                    });
                }

                section(QU.roadmap, 120);
                para(QU.timeline + ': ' + r.timeline, 10.5, 'bold', C.ink, 10);
                r.roadmap.forEach(function (p, i) {
                    var h = blockH(p.name, MW - 40, 10.5, 'bold') + blockH(p.text, MW - 40, 9.5) + 16; need(h);
                    if (i < r.roadmap.length - 1) { stroke(C.line); doc.setLineWidth(1.2); doc.line(ML + 11, y + 22, ML + 11, y + h + 2); }
                    fill(C.accent); doc.circle(ML + 11, y + 10, 10, 'F');
                    font(9, 'bold', C.white); doc.text(String(i + 1), ML + 11, y + 10, { align: 'center', baseline: 'middle' });
                    var hh = draw(p.name, ML + 34, y + 3, MW - 40, 10.5, 'bold', C.ink);
                    draw(p.text, ML + 34, y + 5 + hh, MW - 40, 9.5, 'normal', C.body);
                    y += h;
                });

                section(QU.checklist);
                QUIZ.checklist.forEach(function (c) {
                    var h = blockH(c, MW - 24, 9.5) + 8; need(h);
                    stroke(C.muted); doc.setLineWidth(0.8); doc.roundedRect(ML, y + 1, 10, 10, 2, 2, 'S');
                    draw(c, ML + 22, y, MW - 24, 9.5, 'normal', C.body); y += h;
                });

                section(QU.riskBen, 150);
                twoCols({ title: QU.pros, items: m.pros, mark: '+', color: C.good, bg: C.goodSoft },
                    { title: QU.cons, items: m.cons, mark: '-', color: C.bad, bg: C.badSoft });

                // Llamada a la acción
                var ctaH = 34 + blockH(QU.pdfCtaText, MW - 48, 10.5) + 40; need(ctaH + 10); y += 6;
                box(ML, y, MW, ctaH, C.navy, null, 12);
                draw(QU.pdfCtaTitle, ML + 24, y + 20, MW - 48, 15, 'bold', C.white);
                var ch = draw(QU.pdfCtaText, ML + 24, y + 44, MW - 48, 10.5, 'normal', [185, 194, 211]);
                font(10.5, 'bold', C.lilac);
                doc.textWithLink(pdfText(QU.pdfCtaLink), ML + 24, y + 52 + ch, { url: QU.pdfCtaUrl, baseline: 'top' });
                y += ctaH + 14;
                para(QU.pdfBy, 8.5, 'normal', C.muted, 2);
                para(QU.disclaimer, 8.5, 'bold', C.muted, 0);

                /* ---------- Pie en todas las páginas ---------- */
                var n = doc.internal.getNumberOfPages();
                for (var p = 1; p <= n; p++) {
                    doc.setPage(p);
                    stroke(C.line); doc.setLineWidth(0.6); doc.line(ML, H - 44, W - ML, H - 44);
                    font(8, 'normal', C.muted);
                    doc.text(pdfText('Alex Gilabert · ' + QU.pdfSite), ML, H - 34, { baseline: 'top' });
                    doc.text(p + ' / ' + n, W - ML, H - 34, { baseline: 'top', align: 'right' });
                }
                doc.save(QU.pdfFile);
            }).catch(function (e) {
                if (window.console) console.error(e);
                var er = document.createElement('p');
                er.className = 'q-err'; er.setAttribute('role', 'alert'); er.textContent = QU.downloadError;
                btn.parentNode.appendChild(er);
            }).then(function () { btn.disabled = false; btn.textContent = label; });
        }
    }

    hkStatic();
    initTicker();
    initStable();
    initInfo();
    initNav();
    whenVisible($('#quiz'), initQuiz);
})();
