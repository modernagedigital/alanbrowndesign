import {
	AdditiveBlending,
	BufferAttribute,
	BufferGeometry,
	Clock,
	PerspectiveCamera,
	Points,
	Scene,
	ShaderMaterial,
	WebGLRenderer,
} from 'three';

const VERTEX = /* glsl */ `
	uniform float uTime;
	uniform vec2 uPointer;
	uniform float uPointerStrength;
	uniform float uPixelRatio;

	attribute float aScale;

	varying float vIntensity;

	void main() {
		vec3 pos = position;

		// Layered travelling waves give the field its swell.
		float wave =
			sin(pos.x * 0.55 + uTime * 0.6) * 0.45 +
			sin(pos.y * 0.7 + uTime * 0.45) * 0.35 +
			sin((pos.x + pos.y) * 0.3 + uTime * 0.8) * 0.25;

		// Pointer raises a soft hill around the cursor.
		float dist = distance(pos.xy, uPointer);
		float ripple = exp(-dist * 0.55) * uPointerStrength;
		wave += ripple * 1.6;

		pos.z += wave;

		vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
		gl_Position = projectionMatrix * mvPosition;
		gl_PointSize = aScale * uPixelRatio * (28.0 / -mvPosition.z) * (1.0 + ripple * 1.5);

		vIntensity = smoothstep(-1.0, 1.4, wave);
	}
`;

const FRAGMENT = /* glsl */ `
	uniform vec3 uColorA;
	uniform vec3 uColorB;

	varying float vIntensity;

	void main() {
		vec2 uv = gl_PointCoord - 0.5;
		float d = length(uv);
		float alpha = smoothstep(0.5, 0.05, d);
		vec3 color = mix(uColorA, uColorB, vIntensity);
		gl_FragColor = vec4(color, alpha * (0.25 + vIntensity * 0.75));
	}
`;

function hexToRgb(hex: number): [number, number, number] {
	return [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
}

export function createHeroScene(container: HTMLElement): () => void {
	const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const isCoarse = window.matchMedia('(pointer: coarse)').matches;

	const renderer = new WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' });
	const pixelRatio = Math.min(window.devicePixelRatio, 2);
	renderer.setPixelRatio(pixelRatio);
	renderer.setSize(container.clientWidth, container.clientHeight);
	container.appendChild(renderer.domElement);

	const scene = new Scene();
	const camera = new PerspectiveCamera(50, container.clientWidth / container.clientHeight, 0.1, 100);
	camera.position.set(0, -6.5, 7);
	camera.lookAt(0, 0, 0);

	// Grid of points; smaller on touch devices to keep frame times low.
	const cols = isCoarse ? 80 : 130;
	const rows = isCoarse ? 50 : 80;
	const spread = 24;
	const count = cols * rows;
	const positions = new Float32Array(count * 3);
	const scales = new Float32Array(count);

	let i = 0;
	for (let x = 0; x < cols; x++) {
		for (let y = 0; y < rows; y++) {
			positions[i * 3] = (x / (cols - 1) - 0.5) * spread * (container.clientWidth / container.clientHeight) * 0.9;
			positions[i * 3 + 1] = (y / (rows - 1) - 0.5) * spread * 0.7;
			positions[i * 3 + 2] = 0;
			scales[i] = 0.5 + Math.random() * 0.9;
			i++;
		}
	}

	const geometry = new BufferGeometry();
	geometry.setAttribute('position', new BufferAttribute(positions, 3));
	geometry.setAttribute('aScale', new BufferAttribute(scales, 1));

	const material = new ShaderMaterial({
		vertexShader: VERTEX,
		fragmentShader: FRAGMENT,
		transparent: true,
		depthWrite: false,
		blending: AdditiveBlending,
		uniforms: {
			uTime: { value: 0 },
			uPointer: { value: { x: 0, y: -30 } },
			uPointerStrength: { value: 0 },
			uPixelRatio: { value: pixelRatio },
			uColorA: { value: hexToRgb(0x3a3f33) },
			uColorB: { value: hexToRgb(0xccf655) },
		},
	});

	const points = new Points(geometry, material);
	scene.add(points);

	const clock = new Clock();
	const pointerTarget = { x: 0, y: -30, strength: 0 };
	let rafId = 0;
	let visible = true;

	function onPointerMove(event: PointerEvent) {
		const rect = container.getBoundingClientRect();
		const ndcX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
		const ndcY = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
		// Project NDC onto the z=0 plane the points live on.
		const aspect = rect.width / rect.height;
		pointerTarget.x = ndcX * spread * aspect * 0.45;
		pointerTarget.y = ndcY * spread * 0.35 - 3;
		pointerTarget.strength = 1;
	}

	function onPointerLeave() {
		pointerTarget.strength = 0;
	}

	function render() {
		const elapsed = clock.getElapsedTime();
		material.uniforms.uTime.value = elapsed;

		const pointer = material.uniforms.uPointer.value as { x: number; y: number };
		pointer.x += (pointerTarget.x - pointer.x) * 0.08;
		pointer.y += (pointerTarget.y - pointer.y) * 0.08;
		material.uniforms.uPointerStrength.value +=
			(pointerTarget.strength - material.uniforms.uPointerStrength.value) * 0.05;

		renderer.render(scene, camera);
	}

	function loop() {
		render();
		rafId = requestAnimationFrame(loop);
	}

	function onResize() {
		const { clientWidth, clientHeight } = container;
		camera.aspect = clientWidth / clientHeight;
		camera.updateProjectionMatrix();
		renderer.setSize(clientWidth, clientHeight);
		if (reducedMotion) render();
	}

	// Pause rendering while the hero is offscreen.
	const observer = new IntersectionObserver(([entry]) => {
		visible = entry.isIntersecting;
		if (reducedMotion) return;
		if (visible && !rafId) {
			clock.start();
			loop();
		} else if (!visible && rafId) {
			cancelAnimationFrame(rafId);
			rafId = 0;
		}
	});
	observer.observe(container);

	window.addEventListener('resize', onResize);
	if (!isCoarse && !reducedMotion) {
		window.addEventListener('pointermove', onPointerMove, { passive: true });
		container.addEventListener('pointerleave', onPointerLeave);
	}

	if (reducedMotion) {
		material.uniforms.uTime.value = 4;
		render();
	} else {
		loop();
	}

	return () => {
		cancelAnimationFrame(rafId);
		observer.disconnect();
		window.removeEventListener('resize', onResize);
		window.removeEventListener('pointermove', onPointerMove);
		container.removeEventListener('pointerleave', onPointerLeave);
		geometry.dispose();
		material.dispose();
		renderer.dispose();
		renderer.domElement.remove();
	};
}
