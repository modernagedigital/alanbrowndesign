import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

if (reducedMotion) document.documentElement.classList.add('reduced-motion');

/* ------------------------------------------------------------------ */
/*  WebGL hero                                                         */
/* ------------------------------------------------------------------ */
const heroCanvas = document.querySelector<HTMLElement>('.hero__canvas');
if (heroCanvas) {
	// Lazy chunk: three.js loads in parallel without blocking first paint.
	import('./scene')
		.then(({ createHeroScene }) => createHeroScene(heroCanvas))
		.catch(() => {
			// WebGL unavailable — the page works fine without the backdrop.
		});
}

/* ------------------------------------------------------------------ */
/*  Smooth scroll                                                      */
/* ------------------------------------------------------------------ */
if (!reducedMotion) {
	const lenis = new Lenis({ lerp: 0.12 });
	lenis.on('scroll', ScrollTrigger.update);
	gsap.ticker.add((time) => lenis.raf(time * 1000));
	gsap.ticker.lagSmoothing(0);

	document.querySelectorAll<HTMLAnchorElement>('a[href^="#"]').forEach((anchor) => {
		anchor.addEventListener('click', (event) => {
			const target = anchor.getAttribute('href');
			if (target && target.length > 1) {
				event.preventDefault();
				lenis.scrollTo(target, { offset: 0 });
			}
		});
	});
}

/* ------------------------------------------------------------------ */
/*  Split hero/contact titles into masked lines                        */
/* ------------------------------------------------------------------ */
function wrapLines(selector: string): HTMLElement[] {
	const targets: HTMLElement[] = [];
	document.querySelectorAll<HTMLElement>(selector).forEach((line) => {
		const mask = document.createElement('div');
		mask.className = 'line-mask';
		line.parentNode?.insertBefore(mask, line);
		mask.appendChild(line);
		targets.push(line);
	});
	return targets;
}

/* ------------------------------------------------------------------ */
/*  Preloader + hero intro                                             */
/* ------------------------------------------------------------------ */
const preloader = document.querySelector<HTMLElement>('.preloader');
const counter = document.querySelector<HTMLElement>('.preloader__count');
const heroLines = wrapLines('.hero__title-line');

function heroIntro() {
	if (reducedMotion) return;
	const tl = gsap.timeline({ defaults: { ease: 'power4.out' } });
	tl.from(heroLines, { yPercent: 110, duration: 1.3, stagger: 0.09 })
		.from('.hero__eyebrow', { y: 24, autoAlpha: 0, duration: 0.9 }, '-=0.9')
		.from('.hero__meta', { y: 24, autoAlpha: 0, duration: 0.9 }, '-=0.7')
		.from('.site-header__inner', { y: -24, autoAlpha: 0, duration: 0.9 }, '-=0.7');
}

if (preloader && counter && !reducedMotion) {
	document.documentElement.style.overflow = 'hidden';
	const progress = { value: 0 };
	gsap
		.timeline({
			onComplete: () => {
				preloader.remove();
				document.documentElement.style.overflow = '';
				heroIntro();
			},
		})
		.to(progress, {
			value: 100,
			duration: 1.6,
			ease: 'power2.inOut',
			onUpdate: () => {
				counter.textContent = String(Math.round(progress.value)).padStart(3, '0');
			},
		})
		.to(preloader, { yPercent: -100, duration: 0.9, ease: 'power4.inOut' }, '+=0.15');
} else {
	preloader?.remove();
	heroIntro();
}

/* ------------------------------------------------------------------ */
/*  Scroll-driven animations                                           */
/* ------------------------------------------------------------------ */
if (!reducedMotion) {
	// Velocity-reactive marquee
	const track = document.querySelector<HTMLElement>('.marquee__track');
	if (track) {
		const tween = gsap.to(track, { xPercent: -50, duration: 24, ease: 'none', repeat: -1 });
		ScrollTrigger.create({
			onUpdate: (self) => {
				const boost = gsap.utils.clamp(0.5, 5, 1 + Math.abs(self.getVelocity()) / 900);
				gsap.to(tween, { timeScale: boost, duration: 0.4, overwrite: true });
			},
		});
	}

	// Generic rise-in reveals
	gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
		gsap.from(el, {
			y: 56,
			autoAlpha: 0,
			duration: 1.1,
			ease: 'power3.out',
			scrollTrigger: { trigger: el, start: 'top 86%' },
		});
	});

	// Project artwork parallax
	gsap.utils.toArray<HTMLElement>('.project__visual').forEach((visual) => {
		gsap.fromTo(
			visual,
			{ yPercent: -9 },
			{
				yPercent: 9,
				ease: 'none',
				scrollTrigger: { trigger: visual.parentElement, start: 'top bottom', end: 'bottom top', scrub: true },
			},
		);
	});

	// About statement: words brighten as you scroll through them
	const statement = document.querySelector<HTMLElement>('.about__statement');
	if (statement) {
		const words = statement.querySelectorAll('.word');
		gsap.to(words, {
			opacity: 1,
			stagger: 0.06,
			ease: 'none',
			scrollTrigger: { trigger: statement, start: 'top 78%', end: 'bottom 45%', scrub: true },
		});
	}

	// Stat counters
	gsap.utils.toArray<HTMLElement>('.stat__value [data-count]').forEach((el) => {
		const end = Number(el.dataset.count);
		const state = { value: 0 };
		gsap.to(state, {
			value: end,
			duration: 1.8,
			ease: 'power3.out',
			scrollTrigger: { trigger: el, start: 'top 88%' },
			onUpdate: () => {
				el.textContent = String(Math.round(state.value));
			},
		});
	});

	// Contact title lines
	const contactLines = wrapLines('.contact__title-line');
	if (contactLines.length) {
		gsap.from(contactLines, {
			yPercent: 110,
			duration: 1.2,
			stagger: 0.09,
			ease: 'power4.out',
			scrollTrigger: { trigger: '.contact', start: 'top 70%' },
		});
	}
}

/* ------------------------------------------------------------------ */
/*  About statement: split into words (visible by default)             */
/* ------------------------------------------------------------------ */
// Splitting happens in the Astro template so no-JS users still get text;
// nothing to do here.

/* ------------------------------------------------------------------ */
/*  Custom cursor + magnetic elements (desktop only)                   */
/* ------------------------------------------------------------------ */
if (finePointer && !reducedMotion) {
	const cursor = document.querySelector<HTMLElement>('.cursor');
	if (cursor) {
		const setX = gsap.quickTo(cursor, 'x', { duration: 0.35, ease: 'power3.out' });
		const setY = gsap.quickTo(cursor, 'y', { duration: 0.35, ease: 'power3.out' });

		window.addEventListener(
			'pointermove',
			(event) => {
				cursor.style.opacity = '1';
				setX(event.clientX);
				setY(event.clientY);
			},
			{ passive: true },
		);

		document.querySelectorAll('a, button').forEach((el) => {
			el.addEventListener('pointerenter', () => cursor.classList.add('is-active'));
			el.addEventListener('pointerleave', () => cursor.classList.remove('is-active'));
		});
	}

	document.querySelectorAll<HTMLElement>('[data-magnetic]').forEach((el) => {
		const strength = 0.35;
		el.addEventListener('pointermove', (event) => {
			const rect = el.getBoundingClientRect();
			const x = event.clientX - rect.left - rect.width / 2;
			const y = event.clientY - rect.top - rect.height / 2;
			gsap.to(el, { x: x * strength, y: y * strength, duration: 0.5, ease: 'power3.out' });
		});
		el.addEventListener('pointerleave', () => {
			gsap.to(el, { x: 0, y: 0, duration: 0.7, ease: 'elastic.out(1, 0.4)' });
		});
	});
}

/* ------------------------------------------------------------------ */
/*  Local time in footer                                               */
/* ------------------------------------------------------------------ */
const clockEl = document.querySelector<HTMLElement>('[data-clock]');
if (clockEl) {
	const tick = () => {
		clockEl.textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
	};
	tick();
	setInterval(tick, 30_000);
}
