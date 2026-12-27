// VERTEX

attribute vec3 position;
attribute vec4 texcoords;
attribute vec4 vertexColor;
attribute vec4 vertexColor1;

uniform mat4 transform;
uniform vec4 lighting;
uniform float textureSize;

varying vec4 textureCoord;
varying vec4 vColor;
varying vec4 vColor1;
#ifdef ENHANCED
varying vec3 material;
varying vec2 world;
#endif

void main() {
	textureCoord = vec4(texcoords.xy * textureSize, texcoords.zw);
	vColor = vertexColor * lighting;
	vColor1 = vertexColor1;
	float depth = position.z;
	#ifdef DEPTH_BUFFERED
		if (depth < 0.0) {
			depth = -depth;
		}
		else if (vColor.a < 0.975) {
			depth = 0.0;
		}
	#endif
	#ifdef ENHANCED
		world = position.xy;
		material = vec3(0.0);
		float tag = floor(vertexColor1.r * 255.0 + .5);
		if (tag > 0.0 && tag < 255.0) {
			float channel = mod(tag, 4.0);
			vColor1.rgb = vec3(channel == 0.0, channel == 1.0, channel == 2.0);
			material = vec3(vertexColor1.gb, floor(tag * .25));
		}
		if (position.z < -1.5) {
			material.z = -1.0;
			depth = .999;
		}
	#endif
	gl_Position = transform * vec4(position.xy, depth, 1);
}

// FRAGMENT

#if defined(ENHANCED) && defined(GL_FRAGMENT_PRECISION_HIGH)
precision highp float;
#else
precision mediump float;
#endif

uniform sampler2D sampler1; // sprite
uniform sampler2D sampler2; // palette
uniform float pixelSize;
#ifdef ENHANCED
#ifdef GL_FRAGMENT_PRECISION_HIGH
uniform float textureSize;
#endif
uniform vec4 sun; // horizontal direction, elevation, signed intensity, daylight
uniform vec4 scene; // map size in art pixels, water seconds, season

// Stable, pixel-aligned variation across tiles. No extra noise texture or camera phase.
float grain(vec2 cell) {
	vec2 p = fract(cell * vec2(.1031, .11369));
	p += dot(p, p.yx + 19.19);
	return fract((p.x + p.y) * p.x);
}

vec3 water(vec3 base, vec2 px, float slot) {
	// Only the blue entries of the water atlas. Shore rocks share the same quads.
	if (!(slot == 1.0 || slot == 2.0 || slot == 3.0 || slot == 5.0 || slot == 8.0)) return base;
	float low = (1.0 - sun.y) * max(sun.z, 0.0);
	vec2 cell = floor(px / vec2(31.0, 7.0));
	float seed = grain(cell);
	float phase = seed * 52.0 + scene.z * 1.4;
	float wave = sin(phase);
	float x = mod(px.x, 31.0) - floor(6.0 + seed * 18.0 + wave * 2.0);
	float y = mod(px.y, 7.0) - floor(1.0 + fract(seed * 11.0) * 4.0);
	float spread = 1.0 + fract(seed * 17.0) * 4.0;
	float streak = (y == 0.0 && abs(x) <= spread) ? 1.0 : 0.0;
	if (y == 2.0 && abs(x - 3.0) < spread * .5) streak = .55;
	streak *= smoothstep(.14, .65, fract(seed * 23.0));
	float ripple = (.5 + .5 * sin(phase * .5)) * (.55 + .45 * wave);
	vec3 sky = mix(vec3(.58, 1.32, 1.06), vec3(.6, .85, 1.0), sun.w);
	sky = mix(sky, vec3(1.0, .78, .67), low);
	if (scene.w == 1.0) base *= vec3(.82, 1.06, .98);
	if (scene.w == 2.0) base *= vec3(.93, .97, 1.05);
	base *= vec3(.88, .95, .99) + .022 * sin(px.y * .095 + px.x * .014 + scene.z * .7);
	base = mix(base, vec3(1.03, .76, .92), low * (.31 + .23 * ripple));
	base *= mix(vec3(.83, .83, .75), vec3(1.0), sun.w);
	return base + sky * streak * (.13 + .65 * ripple);
}

vec3 shadeSurface(vec3 base, vec2 uv, float kind, float slot, vec2 px, float skyEdge) {
	vec2 p = uv * 2.0 - 1.0;
	float day = sun.w;
	float power = abs(sun.z);
	float low = 1.0 - sun.y;
	float moon = max(-sun.z, 0.0) * 4.0;
	vec3 warm = mix(vec3(.53, .85, 1.0), vec3(1.0, .85, .42), day);
	float facing = -.72 * sun.x * p.x - .70 * p.y;
	float diffuse = facing * power;
	if (kind < 1.5) { // Crown. Break up the dome with clusters of leaves.
		float tuft = grain(floor((px + mod(px.yx, 3.0) * .6) / vec2(5.0, 4.0))) - .5;
		float leaf = grain(floor((px + tuft * 3.0) / vec2(3.0, 2.0))) - .5;
		float dome = max(0.0, 1.0 - dot(p, p));
		float wrap = .56 * dome + facing + .36 * tuft + .23 * leaf;
		float lit = floor(clamp((wrap - .16) * 1.46, 0.0, 1.0) * 4.0 + .5) * .25;
		float edge = -p.y - sun.x * p.x * .39 + .16 * leaf + .25 * p.x * p.x;
		float rim = .24 * smoothstep(.48, .93, edge) + .81 * skyEdge * smoothstep(.06, .66, facing);
		base *= mix(vec3(.72, .86, 1.03), vec3(.96, 1.0, .98), day);
		base *= 1.0 + power * (lit * vec3(.49, .23, .08) - .13);
		base += warm * (lit * (.12 + .25 * low) * power + rim * (.22 * power + .95 * moon));
	} else if (kind < 2.5) { // Trunk
		base *= 1.0 + .38 * diffuse;
		base += warm * .17 * max(diffuse, 0.0);
	} else if (kind < 3.5) { // Gable. Keep the timber frame and plaster out of the thatch.
		if (slot == 18.0 || slot == 21.0 || slot == 25.0 || slot == 27.0 || slot == 28.0) {
			float slope = -sun.x * sign(p.x);
			float crest = 1.0 - smoothstep(0.0, .045, abs(p.x));
			float straw = floor(px.x - sign(p.x) * px.y * .36);
			float fiber = grain(vec2(straw, floor((px.y + 9.0 * grain(vec2(straw, 1.0))) / 8.0)));
			float glint = step(.83, fiber) - .56 * step(fiber, .2);
			base *= 1.0 + power * (.14 * slope + .1 * diffuse + .135 * glint - .06);
			base += warm * (power * (.07 * max(0.0, slope) + .10 * crest) + moon * (.42 * crest + .31 * max(0.0, glint)));
		} else {
			base *= 1.0 + .12 * diffuse;
		}
	} else if (kind < 6.5) { // Wood, fabric, pony
		base *= 1.0 + diffuse * (kind > 5.5 ? .11 : .19);
		if (kind > 5.5) base *= 1.0 + .47 * (1.0 - day);
	} else if (kind < 8.5) {
		return water(base, px, slot);
	} else if (kind < 9.5) { // Ice facets stay still, even where the water atlas animates.
		if ((slot >= 7.0 && slot <= 10.0) || slot == 12.0 || slot == 14.0) {
			float facet = grain(vec2(floor((px.x + px.y * .93) * .086), 2.0));
			base *= vec3(.91, .98, 1.0) + (facet - .5) * .08;
			base += warm * power * .08 * step(.91, facet);
		}
	} else if (kind < 11.5) { // Flooring and walls
		base *= 1.0 + .05 * diffuse;
	} else if (scene.w == 4.0) { // Winter has its own ground palette.
		if (slot == 3.0 || slot == 5.0 || slot >= 7.0) base *= vec3(.95, .98, 1.0);
	} else if (slot < 6.0 && slot != 2.0) { // Ground
		if (scene.w == 2.0) base *= vec3(.89, .89, .77);
		if (scene.w == 1.0) base *= vec3(.87, .98, .85);
	}
	return base;
}
#endif

varying vec4 textureCoord;
varying vec4 vColor;
varying vec4 vColor1;
#ifdef ENHANCED
varying vec3 material;
varying vec2 world;
#endif

void main() {
	vec4 sprite = texture2D(sampler1, textureCoord.xy);

	float shade = clamp(sprite.g + vColor1.a, 0.0, 1.0);

	vec4 mask = vec4(vColor1.rgb, 1.0 - (vColor1.r + vColor1.g + vColor1.b));
	float paletteIndex = dot(mask, sprite);

	vec2 paletteCoord = textureCoord.zw;
	vec4 palette = texture2D(sampler2, vec2(paletteCoord.x + paletteIndex * pixelSize, paletteCoord.y));

	gl_FragColor = vec4(palette.xyz * shade, palette.w) * vColor;

	#ifdef ENHANCED
		float kind = material.z;
		if (kind < -.5) {
			if (world.x < 0.0 || world.y < 0.0 || world.x >= scene.x || world.y >= scene.y) discard;
			gl_FragColor.rgb = vec3(.085, .09, .19);
		} else if (abs(kind - 7.0) < .5) {
			vec2 p = material.xy * 2.0 - 1.0;
			gl_FragColor.a *= 1.0 - smoothstep(.14, 1.0, dot(p, p));
		} else if (kind > .5) {
			float skyEdge = 0.0;
			#ifdef GL_FRAGMENT_PRECISION_HIGH
				if (kind < 1.5 && material.y < .6) {
					// Crowns are upright and at least 60px tall. Never sample the sprite above.
					skyEdge = 1.0;
					if (material.y > .04) {
						vec2 above = textureCoord.xy - vec2(0.0, 2.0 * textureSize);
						skyEdge = 1.0 - step(.5 / 255.0, dot(mask, texture2D(sampler1, above)));
					}
				}
			#endif
			gl_FragColor.rgb = shadeSurface(gl_FragColor.rgb, material.xy, kind, floor(paletteIndex * 255.0 + .5), floor(world), skyEdge);
		}
		// The RGB8 world buffer needs a stop of headroom for reflected sky and moonlight.
		gl_FragColor.rgb *= .5;
	#endif

	#ifdef DEPTH_BUFFERED
		if (gl_FragColor.a < 0.01) {
			discard;
		}
	#endif
}
