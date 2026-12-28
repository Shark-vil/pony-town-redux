// VERTEX

attribute vec2 position;
attribute vec2 texcoords;

uniform mat4 transform;
uniform vec2 textureSize;

varying vec2 textureCoord;

void main() {
	textureCoord = texcoords / textureSize;
	gl_Position = transform * vec4(position, 0, 1);
}

// FRAGMENT

precision mediump float;

uniform sampler2D sampler1;
uniform sampler2D sampler2;
#ifdef ENHANCED
uniform vec3 ambient;
#endif

varying vec2 textureCoord;

void main() {
	vec3 color1 = texture2D(sampler1, textureCoord).rgb;
	vec3 color2 = texture2D(sampler2, textureCoord).rgb;
	#ifdef ENHANCED
		// Both world and light targets use half exposure. Keep light sources additive.
		color1 *= 2.0;
		vec3 direct = max(2.0 * color2 - ambient, vec3(0.0));
		// A little warm scattered light keeps gold lamps gold on blue or green materials.
		float warm = clamp((direct.r - direct.b) * 2.5, 0.0, 1.0);
		float value = dot(color1, vec3(.29, .55, .16));
		vec3 reflected = mix(color1, vec3(value * 1.30, value * 1.04, value * .39), .88 * warm);
		// Silver light on wooden floors needs enough blue to show the opening.
		float cool = clamp((direct.b - direct.r) * 4.0, 0.0, 1.0);
		reflected = mix(reflected, vec3(.72, 1.0, 1.45) * value, .73 * cool);
		vec3 lit = color1 * ambient + reflected * direct;
		vec3 peak = max(lit - .84, 0.0);
		lit = min(lit, vec3(.84)) + peak / (1.0 + 5.5 * peak);
		gl_FragColor = vec4(lit, 1.0);
	#else
		gl_FragColor = vec4(color1 * color2, 1.0);
	#endif
}
