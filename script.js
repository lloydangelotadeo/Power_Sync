const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* mark one button of a group as pressed */
function press(buttons, chosen) {
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === chosen)));
}

/* ---------- navigation: mobile menu, active link, progress, back to top ---------- */
const nav = $('.site-nav');
const toggle = $('.nav-toggle');
const links = $('.nav-links');
const navTargets = $$('.nav-links a').map((a) => ({ a, section: $(a.getAttribute('href')) }));

function closeMenu() {
    links.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
}
toggle.addEventListener('click', () => {
    const open = links.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
});
links.addEventListener('click', (e) => { if (e.target.closest('a')) closeMenu(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

function onScroll() {
    const max = document.documentElement.scrollHeight - innerHeight;
    $('.progress').style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
    $('.to-top').classList.toggle('show', scrollY > 600);

    let current = null;
    navTargets.forEach((t) => {
        if (t.section.getBoundingClientRect().top <= nav.offsetHeight + 120) current = t;
    });
    if (max > 0 && scrollY >= max - 2) current = navTargets[navTargets.length - 1];
    navTargets.forEach((t) => t.a.classList.toggle('active', t === current));
}
addEventListener('scroll', onScroll, { passive: true });
addEventListener('resize', onScroll);
onScroll();

/* ---------- reveal sections and count up the hero numbers ---------- */
if ('IntersectionObserver' in window) {
    const reveal = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            entry.target.classList.add('visible');
            reveal.unobserve(entry.target);
        });
    }, { rootMargin: '0px 0px -60px 0px' });
    $$('.reveal').forEach((el) => reveal.observe(el));
}

if (!reducedMotion) {
    $$('[data-count]').forEach((el) => {
        const target = Number(el.dataset.count);
        const suffix = el.dataset.suffix || '';
        const start = performance.now();
        (function step(now) {
            const t = Math.min(Math.max((now - start) / 1200, 0), 1);
            el.textContent = Math.round(target * (1 - Math.pow(1 - t, 3))) + suffix;
            if (t < 1) requestAnimationFrame(step);
        })(start);
    });
}

/* ---------- simulated control panel ---------- */
const VOLTS = 230;
const SAMPLES = 60;
const bulbs = $$('.bulb');
const canvas = $('#chart');
const isOn = (b) => b.getAttribute('aria-pressed') === 'true';
const watts = () => bulbs.filter(isOn).reduce((sum, b) => sum + Number(b.dataset.watts), 0);
const maxAmps = Math.ceil(bulbs.reduce((sum, b) => sum + Number(b.dataset.watts), 0) / VOLTS);
/* a little noise, so the line looks like a meter reading */
const reading = () => (watts() / VOLTS) * (1 + (Math.random() - 0.5) * 0.04);
const history = Array.from({ length: SAMPLES }, reading);

function drawChart() {
    const ratio = window.devicePixelRatio || 1;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    const ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);

    const left = 34;
    const top = 10;
    const bottom = h - 10;
    const x = (i) => left + (i / (SAMPLES - 1)) * (w - left - 8);
    const y = (amps) => bottom - (amps / maxAmps) * (bottom - top);

    ctx.font = '11px Segoe UI, Arial';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    for (let a = 0; a <= maxAmps; a++) {
        ctx.beginPath();
        ctx.moveTo(left, y(a));
        ctx.lineTo(w - 8, y(a));
        ctx.stroke();
        ctx.fillText(`${a} A`, 8, y(a) + 4);
    }

    ctx.beginPath();
    history.forEach((amps, i) => (i ? ctx.lineTo(x(i), y(amps)) : ctx.moveTo(x(i), y(amps))));
    ctx.strokeStyle = '#f5b942';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.lineTo(x(SAMPLES - 1), bottom);
    ctx.lineTo(x(0), bottom);
    ctx.closePath();
    ctx.fillStyle = 'rgba(245,185,66,0.16)';
    ctx.fill();
}

function sample() {
    history.push(reading());
    history.shift();
    $('#r-active').textContent = `${bulbs.filter(isOn).length} / ${bulbs.length}`;
    $('#r-power').textContent = `${watts()} W`;
    $('#r-current').textContent = `${history[SAMPLES - 1].toFixed(2)} A`;
    $('#s-avg').textContent = `${(history.reduce((s, a) => s + a, 0) / SAMPLES).toFixed(2)} A`;
    $('#s-min').textContent = `${Math.min(...history).toFixed(2)} A`;
    $('#s-max').textContent = `${Math.max(...history).toFixed(2)} A`;
    drawChart();
}

function log(text) {
    const list = $('#log');
    const empty = list.querySelector('.empty');
    if (empty) empty.remove();
    const item = document.createElement('li');
    item.textContent = `${new Date().toLocaleTimeString('en-GB')}  App → Pi → Arduino: ${text}`;
    list.prepend(item);
    while (list.children.length > 5) list.lastElementChild.remove();
}

bulbs.forEach((bulb) => {
    bulb.addEventListener('click', () => {
        bulb.setAttribute('aria-pressed', String(!isOn(bulb)));
        log(`${bulb.dataset.room} relay ${bulb.dataset.relay} ${isOn(bulb) ? 'ON' : 'OFF'}`);
        sample();
    });
});

$$('[data-state]').forEach((button) => {
    button.addEventListener('click', () => {
        const on = button.dataset.state === 'on';
        bulbs.filter((b) => b.dataset.panel === button.dataset.panel)
            .forEach((b) => b.setAttribute('aria-pressed', String(on)));
        log(`Panel ${button.dataset.panel} all ${on ? 'ON' : 'OFF'}`);
        sample();
    });
});

sample();
setInterval(() => {
    const box = canvas.getBoundingClientRect();
    if (!document.hidden && box.bottom > 0 && box.top < innerHeight) sample();
}, 1000);
addEventListener('resize', drawChart);

/* ---------- system diagram ---------- */
const parts = {
    app: ['Windows App', 'Built in C#. University administrators and security guards sign in, see the active loads and switch them on or off.'],
    web: ['Website', 'A private dashboard for administrators, the SEAIT Dean and department heads, with peak hours and 24-hour and 7-day graphs.'],
    pi: ['Raspberry Pi 4', 'The central server. It runs the MQTT broker, Node-RED and the Apache, MySQL and PHP stack. The prototype used generated test data in place of live sensor readings.'],
    arduino: ['Arduino Uno + Wiznet 5100', 'Connects to the network by Ethernet as an MQTT client, receives switching commands and reports status back.'],
    relay: ['8-channel relay board', 'Acts as the panelboard, switching each electrical load as the Arduino directs.'],
    loads: ['Electrical loads', 'LED bulbs wired into a scale model of the TTBDO stand in for the building’s loads.'],
};
const nodes = $$('.node');
let traceTimers = [];

function show(id) {
    $('#node-title').textContent = parts[id][0];
    $('#node-text').textContent = parts[id][1];
    nodes.forEach((n) => n.classList.toggle('selected', n.dataset.node === id));
}
function stopTrace() {
    traceTimers.forEach(clearTimeout);
    traceTimers = [];
    nodes.forEach((n) => n.classList.remove('lit'));
}
nodes.forEach((n) => n.addEventListener('click', () => { stopTrace(); show(n.dataset.node); }));

$$('[data-trace]').forEach((button) => {
    button.addEventListener('click', () => {
        stopTrace();
        const path = button.dataset.trace.split(',');
        path.forEach((id, i) => {
            traceTimers.push(setTimeout(() => {
                nodes.forEach((n) => n.classList.toggle('lit', n.dataset.node === id));
                show(id);
            }, i * 1600));
        });
        traceTimers.push(setTimeout(stopTrace, path.length * 1600));
    });
});
show('pi');

/* ---------- videos: load YouTube only when asked ---------- */
const videoTabs = $$('#video-tabs button');

function poster(tab) {
    const { video, title } = tab.dataset;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'poster';
    button.style.backgroundImage = `url(https://i.ytimg.com/vi/${video}/hqdefault.jpg)`;
    button.setAttribute('aria-label', `Play video: ${title}`);
    button.innerHTML = '<span class="play">▶</span><span></span>';
    button.lastElementChild.textContent = title;
    button.addEventListener('click', () => {
        const frame = document.createElement('iframe');
        frame.src = `https://www.youtube.com/embed/${video}?autoplay=1`;
        frame.title = title;
        frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
        frame.allowFullscreen = true;
        $('#player').replaceChildren(frame);
    });
    $('#player').replaceChildren(button);
}
videoTabs.forEach((tab) => tab.addEventListener('click', () => { press(videoTabs, tab); poster(tab); }));
poster(videoTabs[0]);

/* ---------- technology stack ---------- */
const techTags = $$('#tech-tags button');
techTags.forEach((tag) => {
    tag.addEventListener('click', () => {
        press(techTags, tag);
        $('#tech-name').textContent = tag.textContent;
        $('#tech-text').textContent = tag.dataset.info;
    });
});

/* ---------- survey results ---------- */
const surveyTabs = $$('#survey-tabs button');
surveyTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
        press(surveyTabs, tab);
        tab.dataset.scores.split(',').forEach((score, i) => {
            const row = $$('.bars li')[i];
            row.querySelector('.fill').style.width = `${score}%`;
            row.querySelector('b').textContent = `${score}%`;
        });
    });
});
